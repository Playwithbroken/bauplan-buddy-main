import { createHash } from 'node:crypto';
import { parseInvoiceEInvoiceDetails, normalizedIban, type InvoiceEInvoiceDetails } from '@bauplan/common';
import { finalAdvanceBasisFromItems } from './orderAdvancePayments';
export class EInvoiceDetailsError extends Error { constructor(message: string, public status = 409) { super(message); } }
const canonical = (value: any): string => Array.isArray(value) ? `[${value.map(canonical).join(',')}]` : value && typeof value === 'object' ? `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}` : JSON.stringify(value);
export const eInvoiceDetailsHash = (value: unknown) => createHash('sha256').update(canonical(value)).digest('hex');
export const latestEInvoiceDetails = { orderBy: { version: 'desc' as const }, take: 1 };
export function assertEInvoiceDetailsTransition(current: InvoiceEInvoiceDetails | null, next: InvoiceEInvoiceDetails) {
  if (current?.schemaVersion===2 && next.schemaVersion===1) throw new EInvoiceDetailsError('invoice_einvoice_details_downgrade');
}
export function readEInvoiceDetails(row: any): { version: number; details: InvoiceEInvoiceDetails; hash: string } | null {
  if (!row) return null;
  const details = parseInvoiceEInvoiceDetails(row.details);
  if (!details || !Number.isSafeInteger(row.version) || row.version < 1 || row.version > 1000000 || row.detailsHash !== eInvoiceDetailsHash(details)) throw new EInvoiceDetailsError('invoice_einvoice_details_corrupt');
  return { version: row.version, details, hash: row.detailsHash };
}
export function eInvoiceDetailsView(invoice: any, row: any, hasDispatch: boolean) {
  const saved = readInvoiceEInvoiceDetails(invoice,row);
  const advanceBasis = finalAdvanceBasisFromItems(invoice.items);
  const reason = invoice.currency !== 'EUR' ? 'unsupported_currency' : invoice.status !== 'DRAFT' ? 'not_draft' : hasDispatch ? 'dispatch_exists' : null;
  return { schemaVersion: 1, invoiceId: invoice.id, invoiceNumber: invoice.number, version: saved?.version ?? 0, details: saved?.details ?? null,
    savedAt: row?.createdAt?.toISOString() ?? null, editable: !reason, lockedReason: reason, savedIban: normalizedIban(invoice.issuerSnapshot?.iban),
    ...(advanceBasis ? { serviceCompletedOn: advanceBasis.serviceCompletedOn } : {}) };
}
export function readInvoiceEInvoiceDetails(invoice: any, row = invoice.eInvoiceDetails?.[0]) {
  const saved = readEInvoiceDetails(row);
  if (saved && saved.details.payment.meansCode !== '10' && saved.details.payment.iban !== normalizedIban(invoice.issuerSnapshot?.iban)) throw new EInvoiceDetailsError('invoice_einvoice_account_mismatch');
  return saved;
}
