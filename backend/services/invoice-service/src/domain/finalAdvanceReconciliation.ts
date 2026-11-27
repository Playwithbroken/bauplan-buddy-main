import { validInvoiceServiceDate, type SameDayAdvanceEvidence } from '@bauplan/common';
import { Prisma } from '@bauplan/database';
import { ChainError, chainHash } from './customerOrderConfirmation';
import { readInvoiceEInvoiceDetails } from './invoiceEInvoiceDetails';
import { finalInvoicePaymentInclude } from './invoiceFinalPaymentOutput';
import { berlinToday } from './invoicePayments';
import { InvoiceXmlCalculationError, invoiceXmlCalculation } from './invoiceXmlCalculation';
import { finalAdvancePaymentBasis, finalAdvancePaymentPlan, finalAdvanceTotals, loadOrderAdvancePayments, receivedFinalAdvancePaymentPlan, receivedFinalAdvancePaymentBasis, sameDayEvidenceForCurrentReceipts, usesAdvanceSettlement, lateAdvanceTotals } from './orderAdvancePayments';

const include = {
  ...finalInvoicePaymentInclude,
  dispatches: { select: { id: true }, take: 1 },
  payments: { select: { id: true }, take: 1 },
  release: { select: { invoiceId: true } },
  customerOrderBillingInvoices: { where: { billingType: 'FINAL' }, take: 2 },
} as const;

export const reconciliationHash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

export async function readFinalAdvanceReconciliation(tx: Prisma.TransactionClient, organizationId: string, invoiceId: string, lock: boolean) {
  if (lock) {
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${invoiceId} AND "organizationId"=${organizationId} FOR UPDATE`);
    await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "CustomerOrderConfirmation" WHERE "invoiceId"=${invoiceId} AND "organizationId"=${organizationId} ORDER BY "id" FOR UPDATE`);
  }
  const invoice = await tx.invoice.findFirst({ where: { organizationId, id: invoiceId }, include });
  if (!invoice) throw new ChainError('invoice_not_found', 404);
  if (invoice.status !== 'DRAFT' || invoice.release || invoice.dispatches.length || invoice.payments.length) throw new ChainError('final_advance_reconciliation_locked');

  const [billing, otherBilling] = invoice.customerOrderBillingInvoices;
  const [order, otherOrder] = invoice.customerOrderConfirmations;
  const deductions = invoice.items.filter(item => (item.metadata as any)?.isAdvanceDeduction === true);
  const [deduction] = deductions;
  if (!order || otherOrder || !billing || otherBilling || billing.orderConfirmationId !== order.id || deductions.length !== 1) {
    throw new ChainError('final_advance_reconciliation_unavailable');
  }
  const metadata = deduction.metadata as Record<string, Prisma.JsonValue>;
  let verified: ReturnType<typeof invoiceXmlCalculation>;
  try { verified = invoiceXmlCalculation(invoice); }
  catch (error) {
    if (error instanceof InvoiceXmlCalculationError) throw new ChainError('final_advance_reconciliation_unavailable');
    throw error;
  }
  if (!verified.calculation?.prepaidAmount || !verified.basis || !Number.isSafeInteger(metadata.deductedAdvanceCount)
    || !billing.deductedAdvanceNet.eq(String(metadata.deductedAdvanceSubtotalAmount))
    || !billing.deductedAdvanceTax.eq(String(metadata.deductedAdvanceTaxAmount))
    || !billing.deductedAdvanceTotal.eq(verified.calculation.prepaidAmount)
    || !deduction.quantity.eq(1) || !deduction.unitPrice.negated().eq(billing.deductedAdvanceNet)
    || !deduction.taxRate.eq(verified.calculation.taxBreakdown[0].rate)) throw new ChainError('final_advance_reconciliation_unavailable');

  const details = readInvoiceEInvoiceDetails(invoice);
  const service = details?.details.service;
  const detailsDate = service ? (service.kind === 'date' ? service.date : service.to) : null;
  const previousBasis = verified.calculation.advancePaymentBasis ?? null;
  if (detailsDate && previousBasis && detailsDate !== previousBasis.serviceCompletedOn) throw new ChainError('final_service_date_mismatch');
  const serviceCompletedOn = previousBasis?.serviceCompletedOn ?? detailsDate;
  const issueDate = invoice.issueDate.toISOString().slice(0, 10);
  const maxServiceDate = issueDate < berlinToday() ? issueDate : berlinToday();
  const payments = await loadOrderAdvancePayments(tx, organizationId, order.id, lock);
  const reviewHash = chainHash({ organizationId, invoiceId, basis: verified.basis, deductionId: deduction.id, metadata, detailsHash: details?.hash ?? null, issueDate, payments });
  const orderAmounts = { net: verified.calculation.subtotalAmount, tax: verified.calculation.taxAmount, gross: verified.calculation.totalAmount };
  const taxRate = verified.calculation.taxBreakdown[0].rate;
  const draft = { invoice, billing, order, deduction, metadata, payments, previousBasis, serviceCompletedOn, maxServiceDate, reviewHash, orderAmounts, taxRate };
  return draft;
}

type Draft = Awaited<ReturnType<typeof readFinalAdvanceReconciliation>>;
function useSettlement(draft: Draft, serviceCompletedOn?: string) {
  return usesAdvanceSettlement(draft.previousBasis) || Boolean(serviceCompletedOn && draft.payments.some(row =>
    row.state !== 'CANCELLED' && row.receiptDates?.some(receipt => receipt.date > serviceCompletedOn)));
}

function readPaymentPlan(draft: Draft, serviceCompletedOn?: string) {
  if (serviceCompletedOn !== undefined && (!validInvoiceServiceDate(serviceCompletedOn) || serviceCompletedOn > draft.maxServiceDate)) throw new ChainError('order_billing_service_date_invalid');
  if (draft.serviceCompletedOn && serviceCompletedOn !== draft.serviceCompletedOn) throw new ChainError('final_service_date_mismatch');
  const plan = useSettlement(draft, serviceCompletedOn) ? receivedFinalAdvancePaymentPlan(draft.payments, serviceCompletedOn) : finalAdvancePaymentPlan(draft.payments, serviceCompletedOn);
  if (plan?.advances.some(row => row.lastPaidOn > draft.maxServiceDate)) throw new ChainError('order_billing_payment_after_invoice_date');
  if (draft.payments.some(payment => payment.state !== 'CANCELLED' && (payment.currency !== draft.invoice.currency || payment.taxTreatment !== draft.invoice.taxTreatment || payment.taxRate !== draft.taxRate))) {
    throw new ChainError('order_billing_tax_context_invalid');
  }
  return plan;
}

function currentEvidence(draft: Draft, serviceCompletedOn?: string) {
  return draft.previousBasis?.serviceCompletedOn === serviceCompletedOn ? sameDayEvidenceForCurrentReceipts(draft.payments, draft.previousBasis) : undefined;
}

export function reconcileFinalAdvanceBasis(draft: Draft, serviceCompletedOn?: string, evidence?: SameDayAdvanceEvidence) {
  readPaymentPlan(draft, serviceCompletedOn);
  const calculate = useSettlement(draft, serviceCompletedOn) ? receivedFinalAdvancePaymentBasis : finalAdvancePaymentBasis;
  const basis = calculate(draft.payments, serviceCompletedOn, evidence ?? currentEvidence(draft, serviceCompletedOn));
  if (!basis) throw new ChainError('final_advance_amounts_changed');
  const { netAmount, taxAmount } = finalAdvanceTotals(basis);
  if (basis.advances.length !== draft.metadata.deductedAdvanceCount || !draft.billing.deductedAdvanceNet.eq(netAmount) || !draft.billing.deductedAdvanceTax.eq(taxAmount)) {
    throw new ChainError('final_advance_amounts_changed');
  }
  return basis;
}

export function calculateFinalAdvanceRevision(draft: Draft, serviceCompletedOn?: string, evidence?: SameDayAdvanceEvidence, preview = false) {
  const plan = readPaymentPlan(draft, serviceCompletedOn);
  const recorded = currentEvidence(draft, serviceCompletedOn);
  const calculate = useSettlement(draft, serviceCompletedOn) ? receivedFinalAdvancePaymentBasis : finalAdvancePaymentBasis;
  const basis = preview ? null : calculate(draft.payments, serviceCompletedOn, evidence ?? recorded);
  const { netAmount, taxAmount } = plan ? finalAdvanceTotals(plan) : { netAmount: '0.00', taxAmount: '0.00' };
  const count = plan?.advances.length ?? 0;
  if (count === draft.metadata.deductedAdvanceCount && draft.billing.deductedAdvanceNet.eq(netAmount) && draft.billing.deductedAdvanceTax.eq(taxAmount)) return null;
  const deduction = { net: netAmount, tax: taxAmount, gross: new Prisma.Decimal(netAmount).plus(taxAmount).toFixed(2) };
  const net = new Prisma.Decimal(draft.orderAmounts.net).minus(netAmount);
  const tax = new Prisma.Decimal(draft.orderAmounts.tax).minus(taxAmount);
  const gross = new Prisma.Decimal(draft.orderAmounts.gross).minus(deduction.gross);
  if (net.lt(0) || tax.lt(0) || !net.plus(tax).eq(gross)) throw new ChainError('order_billing_final_negative_remainder');
  const payable = { net: net.toFixed(2), tax: tax.toFixed(2), gross: gross.toFixed(2) };
  const reviewHash = chainHash({ source: draft.reviewHash, serviceCompletedOn: serviceCompletedOn ?? null, deduction, payable, count });
  const afterServiceGross = plan ? lateAdvanceTotals(plan).gross : '0.00';
  return { basis, count, deduction, payable, reviewHash, afterServiceGross, serviceCompletedOn: serviceCompletedOn ?? null, sameDayEvidenceRequired: Boolean(plan?.sameDayReceiptIds.length && !recorded) };
}

export function finalAdvanceReconciliationView(draft: Draft, requestedDate?: string) {
  let issue: string | null = null;
  let current = false;
  let revision: ReturnType<typeof calculateFinalAdvanceRevision> = null;
  const serviceDate = requestedDate ?? draft.serviceCompletedOn ?? undefined;
  try {
    revision = calculateFinalAdvanceRevision(draft, serviceDate, undefined, true);
    if (revision) return {
      ...reconciliationData(draft), current: false, issue: null,
      revision: { deduction: revision.deduction, payable: revision.payable, reviewHash: revision.reviewHash, serviceCompletedOn: revision.serviceCompletedOn, afterServiceGross: revision.afterServiceGross },
      ...(revision.sameDayEvidenceRequired ? { sameDayEvidenceRequired: true } : {}),
    };
    const basis = reconcileFinalAdvanceBasis(draft, serviceDate);
    current = draft.previousBasis !== null && chainHash(basis) === chainHash(draft.previousBasis);
  } catch (error) {
    if (!(error instanceof ChainError)) throw error;
    issue = error.code;
  }
  return { ...reconciliationData(draft), current, issue, ...(issue === 'order_billing_same_day_evidence_required' ? { sameDayEvidenceRequired: true } : {}) };
}

function reconciliationData(draft: Draft) {
  return { invoiceId: draft.invoice.id, invoiceNumber: draft.invoice.number, reviewHash: draft.reviewHash,
    serviceCompletedOn: draft.serviceCompletedOn, maxServiceDate: draft.maxServiceDate,
    deduction: { net: draft.billing.deductedAdvanceNet.toFixed(2), tax: draft.billing.deductedAdvanceTax.toFixed(2), gross: draft.billing.deductedAdvanceTotal.toFixed(2) },
    payable: { net: draft.invoice.subtotalAmount.toFixed(2), tax: draft.invoice.taxAmount.toFixed(2), gross: draft.invoice.totalAmount.toFixed(2) },
    payments: draft.payments.map(({ invoiceId, number, state, receivedAmount, paid }) => ({ invoiceId, number, state, receivedAmount, lastPaidOn: paid?.lastPaidOn ?? null })) };
}
