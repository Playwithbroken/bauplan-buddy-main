import type { Prisma } from '@bauplan/database';
import { latestEInvoiceDetails, readInvoiceEInvoiceDetails } from './invoiceEInvoiceDetails';
import { InvoiceXmlCalculationError, invoiceXmlCalculation, xmlOrderConfirmationInclude } from './invoiceXmlCalculation';
import { buildInvoiceXmlPreview } from './invoiceXmlPreview';
import { currentFinalAdvancePayments, readFinalAdvancePaymentBasis } from './orderAdvancePayments';
import { orderAdvanceTransfersMatch } from './orderAdvanceTransfer';

type BillingReader = Pick<Prisma.TransactionClient, '$queryRaw' | 'customerOrderBillingInvoice' | 'orderAdvanceTransfer'>;
const stale = { code: 'final_advance_payment_changed', message: 'Der Zahlungsstand hat sich geändert. Bitte den Abschlagsabzug vor der Ausgabe klären.' };
const cancelledAdvanceChanged = { code: 'final_advance_cancellation_payment_changed', message: 'Der Zahlungsstand eines aufgehobenen Abschlags hat sich geändert. Bitte Storno und Erstattung prüfen.' };
const missing = { code: 'final_advance_evidence_missing', message: 'Dieser Schlussrechnungsentwurf braucht einen nachvollziehbaren Abgleich der Zahlungseingänge.' };
const dateMismatch = { code: 'final_service_date_mismatch', message: 'Das Leistungsdatum muss dem beim Abschlagsabzug geprüften Datum entsprechen.' };
export const finalInvoicePaymentInclude = { items: true, eInvoiceDetails: latestEInvoiceDetails, customerOrderConfirmations: xmlOrderConfirmationInclude } as const;

async function advancePaymentIssue(db: BillingReader, invoice: any, lock: boolean) {
  const deduction = invoice.items.find((item: any) => item.metadata?.isAdvanceDeduction === true);
  const confirmation = invoice.customerOrderConfirmations?.[0];
  if (!deduction) {
    if (!invoice.items.some((item: any) => item.metadata?.orderBillingType === 'FINAL')) return null;
    if (!confirmation?.id) return missing;
    return await currentFinalAdvancePayments(db, invoice.organizationId, confirmation.id, null, lock) ? null : cancelledAdvanceChanged;
  }
  const basis = readFinalAdvancePaymentBasis(deduction.metadata.advancePaymentBasis);
  if (!basis || !confirmation?.id) return missing;
  if (!await orderAdvanceTransfersMatch(db, invoice.organizationId, invoice.id, basis)) return stale;
  const service = readInvoiceEInvoiceDetails(invoice)?.details.service;
  if (service && (service.kind === 'date' ? service.date : service.to) !== basis.serviceCompletedOn) return dateMismatch;
  return await currentFinalAdvancePayments(db, invoice.organizationId, confirmation.id, basis, lock) ? null : stale;
}

export async function currentInvoiceXmlPreview(db: BillingReader, invoice: any, lock = false) {
  const source = buildInvoiceXmlPreview(invoice);
  if (!source.ready && (invoice.status !== 'DRAFT' || !invoice.items?.some((item: any) => item.metadata?.isAdvanceDeduction === true && item.metadata.advancePaymentBasis)
    || source.issues.some(issue => ['details_invalid', 'final_service_date_mismatch'].includes(issue.code)))) return source;
  const issue = await advancePaymentIssue(db, invoice, lock);
  return issue ? { ready: false, fingerprint: null, detailsVersion: source.detailsVersion, issues: [...source.issues, issue], xml: undefined } : source;
}

export async function checkedFinalInvoicePdf(db: BillingReader, invoice: any, lock = false) {
  if (!invoice.items?.some((item: any) => item.metadata?.orderBillingType === 'FINAL' || item.metadata?.isAdvanceDeduction === true)) return {};
  try {
    const verified = invoiceXmlCalculation(invoice);
    if (!verified.calculation) return { issue: missing };
    const issue = await advancePaymentIssue(db, invoice, lock);
    return issue ? { issue } : { verified };
  } catch (error) {
    if (error instanceof InvoiceXmlCalculationError) return { issue: { code: error.code, message: error.message } };
    throw error;
  }
}
