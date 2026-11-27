import { Prisma } from '@bauplan/database';
import { BankStatementError } from './bankStatement';
import { bankMatchIdValid } from './bankPaymentMatching';

export const supplierPaymentHistoryLimit = 50;
export async function procurementPaymentEnabled(tx: Prisma.TransactionClient, organizationId: string) {
  return Boolean(await tx.procurementImportReceipt.findFirst({ where: { organizationId, rolloutAuthorizedAt: { not: null }, rolloutRevokedAt: null,
    writeAuthorizedAt: { not: null }, writeRevokedAt: null }, select: { id: true } }));
}
export const supplierPaymentInclude = {
  invoice: { select: { number: true, invoiceNumber: true } },
  entry: { select: { bookingId: true } },
  booker: { select: { firstName: true, lastName: true, email: true } },
  reverser: { select: { firstName: true, lastName: true, email: true } },
  camtDetailLink: { select: { detailNumber: true } },
} satisfies Prisma.SupplierBankPaymentInclude;

export const supplierPaymentOrder = [{ reversedAt: { sort: 'desc', nulls: 'first' } }, { bookedAt: 'desc' }, { id: 'asc' }] satisfies Prisma.SupplierBankPaymentOrderByWithRelationInput[];

function actorName(actor: { firstName: string | null; lastName: string | null; email: string }) {
  return [actor.firstName, actor.lastName].filter(Boolean).join(' ').trim() || actor.email;
}

export function presentSupplierPayment(row: Prisma.SupplierBankPaymentGetPayload<{ include: typeof supplierPaymentInclude }>) {
  return { id: row.id, invoiceId: row.supplierInvoiceId, invoiceNumber: row.invoice.number, supplierInvoiceNumber: row.invoice.invoiceNumber,
    entryId: row.entryId, bookingId: row.entry.bookingId, amount: row.amount.toFixed(2), paymentDate: row.paymentDate.toISOString().slice(0, 10),
    bookedAt: row.bookedAt.toISOString(), bookedBy: actorName(row.booker),
    ...(row.camtDetailLink ? { camtDetailNumber: row.camtDetailLink.detailNumber, bookingReason: row.camtReason } : {}),
    reversal: row.reversedAt && row.reverser && row.reversalReason ? { reversedAt: row.reversedAt.toISOString(), reversedBy: actorName(row.reverser), reason: row.reversalReason } : null };
}

const invalid = (): never => { throw new BankStatementError('supplier_bank_payment_input_invalid'); };
function readInput(value: unknown, fields: string[], confirmation: string) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
  const input = value as Record<string, unknown>;
  if (Object.keys(input).some(key => !fields.includes(key) && key !== 'confirmation' && key !== 'idempotencyKey')
    || input.confirmation !== confirmation || !bankMatchIdValid(input.idempotencyKey)) return invalid();
  return { input, idempotencyKey: input.idempotencyKey };
}

export function parseSupplierPayment(value: unknown) {
  const { input, idempotencyKey } = readInput(value, ['invoiceId', 'invoiceVersion', 'payableRevision', 'sourceSha256'], 'BOOK_SUPPLIER_BANK_PAYMENT');
  const { invoiceId, invoiceVersion, payableRevision, sourceSha256 } = input;
  if (!bankMatchIdValid(invoiceId) || typeof invoiceVersion !== 'number' || !Number.isInteger(invoiceVersion) || invoiceVersion < 1 || invoiceVersion >= 2147483647
    || typeof payableRevision !== 'number' || !Number.isInteger(payableRevision) || payableRevision < 1 || payableRevision > 2147483647
    || typeof sourceSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sourceSha256)) return invalid();
  return { idempotencyKey, invoiceId, invoiceVersion, payableRevision, sourceSha256 };
}

export function parseSupplierPaymentReversal(value: unknown) {
  const { input, idempotencyKey } = readInput(value, ['reason'], 'REVERSE_SUPPLIER_BANK_PAYMENT');
  if (typeof input.reason !== 'string' || /[\x00-\x1f\x7f]/.test(input.reason)) return invalid();
  const reason = input.reason.trim();
  if (reason.length < 5 || reason.length > 500) return invalid();
  return { idempotencyKey, reason };
}
