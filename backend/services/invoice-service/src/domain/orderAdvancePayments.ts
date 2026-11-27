import { allocateAdvanceReceipt, parseSameDayAdvanceEvidence, sameDayAdvanceEvidenceInOrder, validInvoiceServiceDate, type SameDayAdvanceEvidence } from '@bauplan/common';
import { Prisma } from '@bauplan/database';
import { ChainError, chainHash } from './customerOrderConfirmation';
import { paymentBalance, paymentLimit, refundBalance, refundBookingSelect } from './invoicePayments';

const advanceInvoiceSelect = {
  id: true, number: true, status: true, issueDate: true, subtotalAmount: true, taxAmount: true, totalAmount: true,
  currency: true, taxTreatment: true, items: { select: { taxRate: true }, take: 1 },
  payments: { take: paymentLimit + 1 },
  cancellationBooking: { select: refundBookingSelect },
  partialCancellationBooking: { select: { invoiceId: true } },
} as const;
type AdvanceInvoice = Prisma.InvoiceGetPayload<{ select: typeof advanceInvoiceSelect }>;
export type AdvancePaymentStatus = 'OPEN' | 'PARTIAL' | 'PAID' | 'REVIEW' | 'CANCELLED';
type Receipt = { id: string; date: string; amount: string };
type PaidAdvance = {
  invoiceId: string; number: string; issuedOn: string; lastPaidOn: string;
  netAmount: string; taxAmount: string; grossAmount: string; receiptIds: string[];
  afterService?: { netAmount: string; taxAmount: string; grossAmount: string; receipts: Receipt[]; sameDayReceiptIds: string[] };
};
export type AdvanceBalanceTransfer = { invoiceId: string; net: string; tax: string; gross: string };
export type UnpaidAdvance = { invoiceId: string; number: string; issuedOn: string; netAmount: string; taxAmount: string; grossAmount: string };
export type FinalAdvancePaymentBasis = { serviceCompletedOn: string; advances: PaidAdvance[]; sameDay?: SameDayAdvanceEvidence & { receiptIds: string[] }; transfers?: AdvanceBalanceTransfer[]; unpaidAdvances?: UnpaidAdvance[] };

function advancePayment(invoice: AdvanceInvoice) {
  const { id: invoiceId, number } = invoice;
  let receivedAmount = '0.00';
  const status = (state: AdvancePaymentStatus, paid?: PaidAdvance, receiptDates?: Array<{ id: string; date: string; amount: string }>) => ({ invoiceId, number, state, receivedAmount, paid, receiptDates,
    invoiceAmounts: { net: invoice.subtotalAmount.toFixed(2), tax: invoice.taxAmount.toFixed(2), gross: invoice.totalAmount.toFixed(2) },
    currency: invoice.currency, taxTreatment: invoice.taxTreatment, taxRate: invoice.items?.[0]?.taxRate.toFixed(2), issuedOn: invoice.issueDate.toISOString().slice(0, 10), invoiceStatus: invoice.status });
  try {
    if (invoice.partialCancellationBooking) return status('REVIEW');
    const balance = paymentBalance(invoice.totalAmount, invoice.payments);
    receivedAmount = balance.received.toFixed(2);
    if (invoice.status === 'CANCELLED') {
      const refund = invoice.cancellationBooking ? refundBalance(invoice.cancellationBooking) : null;
      return status(balance.received.eq(0) || refund?.refundedAmount === receivedAmount ? 'CANCELLED' : 'REVIEW');
    }
    if (invoice.cancellationBooking || (invoice.status === 'PAID' && !balance.balance.eq(0))) return status('REVIEW');
    if (balance.received.eq(0)) return status('OPEN', undefined, []);
    if (!['SENT','OVERDUE','PAID'].includes(invoice.status) || (invoice.status === 'PAID') !== balance.balance.eq(0)) return status('REVIEW');
    const receipts = invoice.payments.filter(row => row.kind === 'RECEIPT' && !balance.reversed.has(row.id));
    const receiptDates = receipts.map(row => ({ id: row.id, date: row.paymentDate.toISOString().slice(0, 10), amount: new Prisma.Decimal(row.amount.toString()).toFixed(2) })).sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const dates = receiptDates.map(row => row.date).sort();
    const issuedOn = invoice.issueDate.toISOString().slice(0, 10);
    if (!dates.length || dates[0] < issuedOn) return status('REVIEW');
    if (!balance.balance.eq(0)) return status('PARTIAL', undefined, receiptDates);
    return status('PAID', { invoiceId, number, issuedOn, lastPaidOn: dates[dates.length - 1],
      netAmount: invoice.subtotalAmount.toFixed(2), taxAmount: invoice.taxAmount.toFixed(2), grossAmount: receivedAmount,
      receiptIds: receipts.map(row => row.id).sort() }, receiptDates);
  } catch {
    return status('REVIEW');
  }
}

const sum = (values: string[]) => values.reduce((amount, value) => amount.plus(value), new Prisma.Decimal(0)).toFixed(2);
export function previewOrderAdvanceReceipts(order: { subtotalAmount: string; taxAmount: string; totalAmount: string; currency: string; taxTreatment: string; taxRate: string }, rows: Awaited<ReturnType<typeof loadOrderAdvancePayments>>, serviceCompletedOn: string) {
  let needsReview = false;
  const advances = rows.filter(row => row.state !== 'CANCELLED').map(row => {
    const receiptDates = row.receiptDates ?? [];
    const before = sum(receiptDates.filter(receipt => receipt.date < serviceCompletedOn).map(receipt => receipt.amount));
    const onDay = sum(receiptDates.filter(receipt => receipt.date === serviceCompletedOn).map(receipt => receipt.amount));
    const after = sum(receiptDates.filter(receipt => receipt.date > serviceCompletedOn).map(receipt => receipt.amount));
    const allocation = row.state !== 'REVIEW' && row.issuedOn <= serviceCompletedOn && (row.state !== 'OPEN' || ['SENT','OVERDUE'].includes(row.invoiceStatus))
      && row.currency === order.currency && row.taxTreatment === order.taxTreatment
      && row.taxRate && new Prisma.Decimal(row.taxRate).eq(order.taxRate)
      ? allocateAdvanceReceipt(row.invoiceAmounts, row.taxRate, before) : null;
    if (!allocation) needsReview = true;
    return { invoiceId: row.invoiceId, number: row.number, receivedGross: row.receivedAmount,
      outstandingGross: new Prisma.Decimal(row.invoiceAmounts.gross).minus(row.receivedAmount).toFixed(2),
      beforeService: allocation?.received ?? null, onServiceDayGross: onDay, afterServiceGross: after,
      ...(after !== '0.00' ? { lastReceivedOn: receiptDates.map(receipt => receipt.date).sort().at(-1) } : {}) };
  });
  if (needsReview) return { serviceCompletedOn, state: 'REVIEW' as const, advances, deducted: null, payable: null };
  const deducted = { net: sum(advances.map(row => row.beforeService!.net)), tax: sum(advances.map(row => row.beforeService!.tax)), gross: sum(advances.map(row => row.beforeService!.gross)) };
  const payable = { net: new Prisma.Decimal(order.subtotalAmount).minus(deducted.net).toFixed(2), tax: new Prisma.Decimal(order.taxAmount).minus(deducted.tax).toFixed(2), gross: new Prisma.Decimal(order.totalAmount).minus(deducted.gross).toFixed(2) };
  if (Object.values(payable).some(value => new Prisma.Decimal(value).lt(0))) return { serviceCompletedOn, state: 'REVIEW' as const, advances, deducted: null, payable: null };
  return { serviceCompletedOn, state: advances.some(row => row.onServiceDayGross !== '0.00') ? 'SAME_DAY_REVIEW' as const : 'READY' as const, advances, deducted, payable };
}

type BillingReader = Pick<Prisma.TransactionClient, '$queryRaw' | 'customerOrderBillingInvoice'>;
export function receivedAdvanceRows(rows: Awaited<ReturnType<typeof loadOrderAdvancePayments>>) {
  return rows.map(row => {
    if (row.state !== 'PARTIAL') return row;
    const dates = row.receiptDates ?? [];
    const allocation = row.taxRate ? allocateAdvanceReceipt(row.invoiceAmounts, row.taxRate, row.receivedAmount) : null;
    if (!allocation || !dates.length) throw new ChainError('order_billing_advance_payment_review');
    const sortedDates = dates.map(receipt => receipt.date).sort();
    return { ...row, state: 'PAID' as const, paid: { invoiceId: row.invoiceId, number: row.number,
      issuedOn: row.issuedOn, lastPaidOn: sortedDates[sortedDates.length - 1],
      netAmount: allocation.received.net, taxAmount: allocation.received.tax, grossAmount: allocation.received.gross,
      receiptIds: dates.map(receipt => receipt.id).sort() } };
  });
}

export function receivedFinalAdvancePaymentPlan(rows: Awaited<ReturnType<typeof loadOrderAdvancePayments>>, serviceCompletedOn?: string) {
  const relevant = rows.filter(row => row.state !== 'CANCELLED');
  if (relevant.some(row => row.state === 'REVIEW')) throw new ChainError('order_billing_advance_payment_review');
  if (!relevant.length) return null;
  if (!serviceCompletedOn) throw new ChainError('order_billing_service_date_required');
  const unpaid = relevant.filter(row => row.state === 'OPEN');
  if (unpaid.some(row => !['SENT','OVERDUE'].includes(row.invoiceStatus))) throw new ChainError('order_billing_advance_unissued');
  if (relevant.some(row => row.issuedOn > serviceCompletedOn)) throw new ChainError('order_billing_advance_payment_date');
  const sameDayReceiptIds: string[] = [];
  const advances = receivedAdvanceRows(relevant.filter(row => row.state !== 'OPEN')).map(row => {
    const paid = row.paid!;
    const dates = row.receiptDates ?? [];
    const sameDay = dates.filter(receipt => receipt.date === serviceCompletedOn).map(receipt => receipt.id).sort();
    sameDayReceiptIds.push(...sameDay);
    const late = dates.filter(receipt => receipt.date > serviceCompletedOn);
    if (!late.length) return paid;
    const grossAmount = sum(late.map(receipt => receipt.amount));
    const earlyGross = new Prisma.Decimal(paid.grossAmount).minus(grossAmount).toFixed(2);
    const early = row.taxRate ? allocateAdvanceReceipt(row.invoiceAmounts, row.taxRate, earlyGross)?.received : null;
    if (!early) throw new ChainError('order_billing_advance_payment_review');
    return { ...paid, afterService: {
      grossAmount, receipts: late, sameDayReceiptIds: sameDay,
      netAmount: new Prisma.Decimal(paid.netAmount).minus(early.net).toFixed(2),
      taxAmount: new Prisma.Decimal(paid.taxAmount).minus(early.tax).toFixed(2),
    } };
  });
  const plan = { serviceCompletedOn, advances, sameDayReceiptIds: sameDayReceiptIds.sort() };
  const transfers = relevant.filter(row => ['PARTIAL','OPEN'].includes(row.state)).map(row => {
    const allocation = row.taxRate ? allocateAdvanceReceipt(row.invoiceAmounts, row.taxRate, row.receivedAmount) : null;
    if (!allocation) throw new ChainError('order_billing_advance_payment_review');
    return { invoiceId: row.invoiceId, ...allocation.unpaid };
  });
  const unpaidAdvances = unpaid.map(row => ({ invoiceId: row.invoiceId, number: row.number, issuedOn: row.issuedOn,
    netAmount: row.invoiceAmounts.net, taxAmount: row.invoiceAmounts.tax, grossAmount: row.invoiceAmounts.gross }));
  return { ...plan, ...(transfers.length ? { transfers } : {}), ...(unpaidAdvances.length ? { unpaidAdvances } : {}) };
}

export function receivedFinalAdvancePaymentBasis(rows: Awaited<ReturnType<typeof loadOrderAdvancePayments>>, serviceCompletedOn?: string, evidence?: SameDayAdvanceEvidence): FinalAdvancePaymentBasis | null {
  const plan = receivedFinalAdvancePaymentPlan(rows, serviceCompletedOn);
  return completeAdvancePaymentPlan(plan, evidence);
}

export async function loadOrderAdvancePayments(db: BillingReader, organizationId: string, orderConfirmationId: string, lock: boolean) {
  if (lock) await db.$queryRaw(Prisma.sql`
    SELECT invoice."id" FROM "Invoice" invoice
    JOIN "CustomerOrderBillingInvoice" billing ON billing."organizationId" = invoice."organizationId" AND billing."invoiceId" = invoice."id"
    WHERE billing."organizationId" = ${organizationId} AND billing."orderConfirmationId" = ${orderConfirmationId} AND billing."billingType" = 'ADVANCE'
    ORDER BY invoice."id" FOR UPDATE OF invoice
  `);
  const rows = await db.customerOrderBillingInvoice.findMany({
    where: { organizationId, orderConfirmationId, billingType: 'ADVANCE' },
    select: { invoice: { select: advanceInvoiceSelect } }, orderBy: { sequenceNumber: 'asc' },
  });
  return rows.map(row => advancePayment(row.invoice));
}

export function finalAdvancePaymentPlan(rows: Awaited<ReturnType<typeof loadOrderAdvancePayments>>, serviceCompletedOn?: string) {
  const relevant = rows.filter(row => row.state !== 'CANCELLED');
  if (relevant.some(row => row.state === 'REVIEW')) throw new ChainError('order_billing_advance_payment_review');
  if (!relevant.length) return null;
  const advances = relevant.flatMap(row => row.paid ? [row.paid] : []);
  if (advances.length !== relevant.length) throw new ChainError('order_billing_advance_payment_open');
  if (!serviceCompletedOn) throw new ChainError('order_billing_service_date_required');
  if (advances.some(row => row.lastPaidOn > serviceCompletedOn)) throw new ChainError('order_billing_advance_payment_date');
  const sameDayRows = relevant.filter(row => row.paid?.lastPaidOn === serviceCompletedOn);
  if (sameDayRows.some(row => !row.receiptDates?.some(receipt => receipt.date === serviceCompletedOn))) throw new ChainError('order_billing_advance_payment_review');
  const sameDayReceiptIds = sameDayRows.flatMap(row => row.receiptDates!.filter(receipt => receipt.date === serviceCompletedOn).map(receipt => receipt.id)).sort();
  return { serviceCompletedOn, advances, sameDayReceiptIds };
}

export function finalAdvancePaymentBasis(rows: Awaited<ReturnType<typeof loadOrderAdvancePayments>>, serviceCompletedOn?: string, evidence?: SameDayAdvanceEvidence): FinalAdvancePaymentBasis | null {
  const plan = finalAdvancePaymentPlan(rows, serviceCompletedOn);
  return completeAdvancePaymentPlan(plan, evidence);
}

function completeAdvancePaymentPlan(plan: ReturnType<typeof receivedFinalAdvancePaymentPlan>, evidence?: SameDayAdvanceEvidence): FinalAdvancePaymentBasis | null {
  if (!plan?.sameDayReceiptIds.length && evidence) throw new ChainError('order_billing_same_day_evidence_unused');
  if (!plan) return null;
  const { sameDayReceiptIds, ...basis } = plan;
  if (!sameDayReceiptIds.length) return basis;
  if (!evidence) throw new ChainError('order_billing_same_day_evidence_required');
  if (!sameDayAdvanceEvidenceInOrder(plan.serviceCompletedOn, evidence)) throw new ChainError('order_billing_same_day_evidence_time');
  return { ...basis, sameDay: { ...evidence, receiptIds: sameDayReceiptIds } };
}

const obj = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const id = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(value);
const money = (value: unknown): value is string => typeof value === 'string' && /^\d{1,13}\.\d{2}$/.test(value);
export function readFinalAdvancePaymentBasis(value: unknown): FinalAdvancePaymentBasis | null {
  if (!obj(value) || !validInvoiceServiceDate(value.serviceCompletedOn) || !Array.isArray(value.advances)) return null;
  const completed = value.serviceCompletedOn;
  const seen = new Set<string>();
  const sameDayReceiptGroups: string[][] = [];
  for (const row of value.advances) {
    if (!obj(row) || !id(row.invoiceId) || !id(row.number) || seen.has(row.invoiceId) || !validInvoiceServiceDate(row.issuedOn)
      || !validInvoiceServiceDate(row.lastPaidOn) || row.lastPaidOn < row.issuedOn
      || !money(row.netAmount) || !money(row.taxAmount) || !money(row.grossAmount) || row.netAmount === '0.00'
      || !new Prisma.Decimal(row.netAmount).plus(row.taxAmount).eq(row.grossAmount)
      || !Array.isArray(row.receiptIds) || !row.receiptIds.length || row.receiptIds.length > paymentLimit
      || row.receiptIds.some(receipt => !id(receipt)) || new Set(row.receiptIds).size !== row.receiptIds.length) return null;
    seen.add(row.invoiceId);
    if (row.lastPaidOn > completed) {
      const late = row.afterService;
      const allReceiptIds = new Set(row.receiptIds);
      if (!obj(late) || row.issuedOn > completed || !money(late.grossAmount) || !money(late.netAmount) || !money(late.taxAmount)
        || new Prisma.Decimal(late.netAmount).gt(row.netAmount) || new Prisma.Decimal(late.taxAmount).gt(row.taxAmount)
        || !new Prisma.Decimal(late.netAmount).plus(late.taxAmount).eq(late.grossAmount)
        || !Array.isArray(late.receipts) || !late.receipts.length || late.receipts.length > row.receiptIds.length
        || !Array.isArray(late.sameDayReceiptIds)) return null;
      const lateIds = new Set<string>();
      const amounts: string[] = [];
      let latest = completed;
      for (const receipt of late.receipts) {
        if (!obj(receipt) || !id(receipt.id) || !allReceiptIds.has(receipt.id) || lateIds.has(receipt.id)
          || !validInvoiceServiceDate(receipt.date) || receipt.date <= completed || !money(receipt.amount) || receipt.amount === '0.00') return null;
        lateIds.add(receipt.id);
        amounts.push(receipt.amount);
        if (receipt.date > latest) latest = receipt.date;
      }
      if (latest !== row.lastPaidOn || sum(amounts) !== late.grossAmount
        || new Set(late.sameDayReceiptIds).size !== late.sameDayReceiptIds.length
        || late.sameDayReceiptIds.some(receipt => !allReceiptIds.has(receipt) || lateIds.has(receipt))) return null;
      if (late.sameDayReceiptIds.length) sameDayReceiptGroups.push(late.sameDayReceiptIds);
    } else {
      if (row.afterService !== undefined) return null;
      if (row.lastPaidOn === completed) sameDayReceiptGroups.push(row.receiptIds);
    }
  }
  if (value.unpaidAdvances !== undefined) {
    if (!Array.isArray(value.unpaidAdvances) || !value.unpaidAdvances.length || value.unpaidAdvances.length > 500) return null;
    for (const row of value.unpaidAdvances) {
      if (!obj(row) || !id(row.invoiceId) || !id(row.number) || seen.has(row.invoiceId) || !validInvoiceServiceDate(row.issuedOn) || row.issuedOn > completed
        || !money(row.netAmount) || row.netAmount === '0.00' || !money(row.taxAmount) || !money(row.grossAmount)
        || !new Prisma.Decimal(row.netAmount).plus(row.taxAmount).eq(row.grossAmount)) return null;
      seen.add(row.invoiceId);
    }
  }
  if (!seen.size) return null;
  if (sameDayReceiptGroups.length) {
    if (!obj(value.sameDay)) return null;
    const { receiptIds, ...proof } = value.sameDay;
    const evidence = parseSameDayAdvanceEvidence(proof);
    if (!evidence || !sameDayAdvanceEvidenceInOrder(completed, evidence) || !Array.isArray(receiptIds) || !receiptIds.length
      || new Set(receiptIds).size !== receiptIds.length || receiptIds.some(receiptId => !sameDayReceiptGroups.some(group => group.includes(receiptId)))
      || sameDayReceiptGroups.some(group => !group.some(receiptId => receiptIds.includes(receiptId)))) return null;
  } else if (value.sameDay !== undefined) return null;
  if (value.transfers !== undefined) {
    if (!Array.isArray(value.transfers) || !value.transfers.length) return null;
    const sources = new Set<string>();
    for (const transfer of value.transfers) {
      if (!obj(transfer) || !id(transfer.invoiceId) || !seen.has(transfer.invoiceId) || sources.has(transfer.invoiceId)
        || !money(transfer.net) || !money(transfer.tax) || !money(transfer.gross) || transfer.gross === '0.00'
        || !new Prisma.Decimal(transfer.net).plus(transfer.tax).eq(transfer.gross)) return null;
      sources.add(transfer.invoiceId);
    }
  }
  if (Array.isArray(value.unpaidAdvances) && value.unpaidAdvances.some(row => !Array.isArray(value.transfers)
    || !value.transfers.some(transfer => obj(transfer) && transfer.invoiceId === row.invoiceId
      && transfer.net === row.netAmount && transfer.tax === row.taxAmount && transfer.gross === row.grossAmount))) return null;
  return value as FinalAdvancePaymentBasis;
}

export function finalAdvanceBasisFromItems(items?: Array<{ metadata: unknown }>) {
  for (const { metadata } of items ?? []) {
    if (obj(metadata) && metadata.isAdvanceDeduction === true) return readFinalAdvancePaymentBasis(metadata.advancePaymentBasis);
  }
  return null;
}

export function finalAdvanceTotals(basis: FinalAdvancePaymentBasis) {
  return {
    netAmount: basis.advances.reduce((sum, row) => sum.plus(row.netAmount), new Prisma.Decimal(0)).toFixed(2),
    taxAmount: basis.advances.reduce((sum, row) => sum.plus(row.taxAmount), new Prisma.Decimal(0)).toFixed(2),
  };
}

export function lateAdvanceTotals(basis: FinalAdvancePaymentBasis) {
  const late = basis.advances.flatMap(row => row.afterService ? [row.afterService] : []);
  return {
    gross: sum(late.map(row => row.grossAmount)),
    net: sum(late.map(row => row.netAmount)),
    tax: sum(late.map(row => row.taxAmount)),
  };
}

export function usesAdvanceSettlement(basis?: FinalAdvancePaymentBasis | null) {
  return Boolean(basis?.transfers || basis?.advances.some(row => row.afterService));
}

export async function currentFinalAdvancePayments(db: BillingReader, organizationId: string, orderConfirmationId: string, basis: FinalAdvancePaymentBasis | null, lock = false) {
  const rows = await loadOrderAdvancePayments(db, organizationId, orderConfirmationId, lock);
  try {
    const calculate = usesAdvanceSettlement(basis) ? receivedFinalAdvancePaymentBasis : finalAdvancePaymentBasis;
    const current = calculate(rows, basis?.serviceCompletedOn, sameDayEvidenceForCurrentReceipts(rows, basis));
    return basis ? current !== null && chainHash(current) === chainHash(basis) : current === null;
  } catch (error) {
    if (error instanceof ChainError) return false;
    throw error;
  }
}

export function sameDayEvidenceForCurrentReceipts(rows: Awaited<ReturnType<typeof loadOrderAdvancePayments>>, basis: FinalAdvancePaymentBasis | null) {
  if (!basis?.sameDay) return undefined;
  const { receiptIds, ...evidence } = basis.sameDay;
  try {
    const plan = usesAdvanceSettlement(basis) ? receivedFinalAdvancePaymentPlan(rows, basis.serviceCompletedOn) : finalAdvancePaymentPlan(rows, basis.serviceCompletedOn);
    if (plan && chainHash(plan.sameDayReceiptIds) === chainHash(receiptIds)) return evidence;
    return undefined;
  } catch (error) {
    if (error instanceof ChainError) return undefined;
    throw error;
  }
}
