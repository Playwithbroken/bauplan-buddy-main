import { createHash } from 'node:crypto';
import { Prisma } from '@bauplan/database';
import { activeAdvanceTransfer, advanceTransferSelect, type AdvanceTransfer } from './orderAdvanceTransfer';

export const paymentLimit = 1000;
export const receiptLimit = 500; // Reserve room for a reversal of every receipt.
export const paymentMethods = ['BANK_TRANSFER', 'CASH', 'CARD', 'OTHER'] as const;
export type PaymentEntry = { id: string; kind: string; amount: { toString(): string } | string; paymentDate: Date; method: string; reference: string; note: string | null; reversalOfId: string | null; recordedBy: string; createdAt: Date;
  allocation?: { id: string; reversalOfId: string | null; entry: { id: string; bookingId: string } } | null;
};
export type RefundEntry = PaymentEntry;
type CancellationBooking={bookingDate?:Date;refundDueAmount?:{toString():string}|string;refunds?:PaymentEntry[]};
export const refundBookingSelect={bookingDate:true,refundDueAmount:true,refunds:{orderBy:[{createdAt:'asc' as const},{id:'asc' as const}],take:paymentLimit+1}};
export const partialBookingSelect={bookingDate:true,grossAmount:true,approval:{select:{number:true}}} as const;
export const receiptInvoiceInclude = {
  customer: true,
  payments: { orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }], take: paymentLimit + 1 },
  cancellationBooking: { select: { refundDueAmount: true } },
  partialCancellationBooking: { select: partialBookingSelect },
  finalTransfer: { select: advanceTransferSelect },
};
export type PartialBooking={bookingDate:Date;grossAmount:{toString():string}|string;approval:{number:string}};
export const refundPilotEnabled=()=>process.env.INVOICE_REFUND_PILOT_ENABLED==='true';
type Receivable = { totalAmount:{toString():string}|string; partialCancellationBooking?:PartialBooking|null; finalTransfer?:AdvanceTransfer|null };
type Invoice = Receivable & { id: string; organizationId: string; number: string; status: string; currency: string; issueDate: Date; dueDate: Date; payments: PaymentEntry[]; cancellationBooking?: CancellationBooking|null };
export class PaymentError extends Error {
  constructor(public code: string, public status = 409) { super(code); }
}
const decimal = (value: { toString(): string } | string) => {
  const parsed = new Prisma.Decimal(value.toString());
  if (!parsed.isFinite()) throw new PaymentError('invoice_payment_ledger_invalid', 503);
  return parsed.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
};
export const berlinToday = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export function paymentBalance(total: Invoice['totalAmount'], payments: PaymentEntry[]) {
  if (payments.length > paymentLimit) throw new PaymentError('invoice_payment_limit', 503);
  const receipts = new Map(payments.filter(row => row.kind === 'RECEIPT').map(row => [row.id, row]));
  const reversed = new Set<string>(); let received = new Prisma.Decimal(0);
  for (const row of payments) {
    const amount = decimal(row.amount);
    if (!amount.gt(0)) throw new PaymentError('invoice_payment_ledger_invalid', 503);
    if (row.kind === 'RECEIPT' && row.reversalOfId === null) received = received.plus(amount);
    else if (row.kind === 'REVERSAL' && row.reversalOfId) {
      const original = receipts.get(row.reversalOfId);
      if (!original || reversed.has(original.id) || !decimal(original.amount).eq(amount) || original.paymentDate.getTime() !== row.paymentDate.getTime() || original.method !== row.method || original.reference !== row.reference) throw new PaymentError('invoice_payment_ledger_invalid', 503);
      reversed.add(original.id); received = received.minus(amount);
    } else throw new PaymentError('invoice_payment_ledger_invalid', 503);
  }
  const gross = decimal(total); const balance = gross.minus(received);
  if (received.lt(0) || (payments.length && (balance.lt(0) || gross.lte(0)))) throw new PaymentError('invoice_payment_ledger_invalid', 503);
  return { gross, received, balance, reversed };
}
export function invoicePaymentBalance(invoice:Receivable,payments:PaymentEntry[]){
  const original=decimal(invoice.totalAmount);
  const correction=decimal(invoice.partialCancellationBooking?.grossAmount??'0');
  if(invoice.partialCancellationBooking&&(!correction.lt(0)||!original.plus(correction).gt(0))){
    throw new PaymentError('invoice_partial_booking_invalid',503);
  }
  return paymentBalance(original.plus(correction),payments);
}
export function presentPartialCorrection(booking:PartialBooking){
  return {number:booking.approval.number,bookingDate:booking.bookingDate.toISOString().slice(0,10),amount:decimal(booking.grossAmount).negated().toFixed(2)};
}
const presentAllocation = (allocation: PaymentEntry['allocation']) => allocation ? { allocation: {
  id: allocation.reversalOfId ?? allocation.id, entryId: allocation.entry.id, bookingId: allocation.entry.bookingId,
} } : {};
export function refundBalance(booking:CancellationBooking) {
  const entries=booking.refunds??[];
  if(new Set(entries.map(row=>row.id)).size!==entries.length||entries.some(row=>!['REFUND','REVERSAL'].includes(row.kind)||booking.bookingDate&&row.paymentDate<booking.bookingDate||row.kind==='REVERSAL'&&(row.note??'').trim().length<5))throw new PaymentError('invoice_refund_ledger_invalid',503);
  const totals=paymentBalance(booking.refundDueAmount??'0',entries.map(row=>({...row,kind:row.kind==='REFUND'?'RECEIPT':row.kind})));
  return {originalAmount:totals.gross.toFixed(2),refundedAmount:totals.received.toFixed(2),outstandingAmount:totals.balance.toFixed(2),
    entries: entries.map(row => ({
      id: row.id, kind: row.kind, amount: decimal(row.amount).toFixed(2),
      paymentDate: row.paymentDate.toISOString().slice(0, 10), method: row.method, reference: row.reference,
      note: row.note, reversalOfId: row.reversalOfId, recordedBy: row.recordedBy,
      createdAt: row.createdAt.toISOString(), reversed: totals.reversed.has(row.id),
      ...presentAllocation(row.allocation),
    })) };
}
export function presentPayments(invoice: Invoice, refundsEnabled=false) {
  const totals = invoicePaymentBalance(invoice, invoice.payments);
  const legacyPaid = invoice.status === 'PAID' && !invoice.payments.length;
  const transfer = invoice.finalTransfer;
  const transferLocked = Boolean(transfer && ['RELEASED','SENT','OVERDUE','PAID'].includes(transfer.finalInvoice.status));
  if (transferLocked && !totals.balance.eq(transfer!.grossAmount)) throw new PaymentError('order_advance_transfer_balance_changed',503);
  if(invoice.partialCancellationBooking&&(legacyPaid||invoice.cancellationBooking||invoice.currency!=='EUR'||!['SENT','OVERDUE','PAID'].includes(invoice.status))){
    throw new PaymentError('invoice_partial_booking_invalid',503);
  }
  const refundDue=decimal(invoice.cancellationBooking?.refundDueAmount??'0');
  const cancelled=Boolean(invoice.cancellationBooking&&invoice.status==='CANCELLED'&&invoice.currency==='EUR'&&totals.gross.gt(0)&&totals.received.eq(refundDue));
  const refunds=invoice.cancellationBooking?refundBalance(invoice.cancellationBooking):null;
  if(invoice.cancellationBooking&&!cancelled)throw new PaymentError('invoice_payment_status_inconsistent',503);
  if (invoice.payments.length && (invoice.currency !== 'EUR' || !cancelled&&(!['SENT', 'OVERDUE', 'PAID'].includes(invoice.status) || (invoice.status === 'PAID') !== totals.balance.eq(0)))) throw new PaymentError('invoice_payment_status_inconsistent', 503);
  return { schemaVersion: 1, organizationId: invoice.organizationId, invoiceId: invoice.id, number: invoice.number, currency: invoice.currency,
    status: invoice.status, grossAmount: decimal(invoice.totalAmount).toFixed(2), receivedAmount: totals.received.toFixed(2), balanceAmount: (legacyPaid || invoice.cancellationBooking || activeAdvanceTransfer(transfer) ? new Prisma.Decimal(0) : totals.balance).toFixed(2), legacyPaid,
    ...(transferLocked ? { transferToFinal:{invoiceId:transfer!.finalInvoice.id,number:transfer!.finalInvoice.number,amount:transfer!.grossAmount.toFixed(2),active:activeAdvanceTransfer(transfer)} } : {}),
    ...(invoice.partialCancellationBooking?{partialCorrection:presentPartialCorrection(invoice.partialCancellationBooking)}:{}),
    ...(invoice.cancellationBooking?{cancellationBooked:true}:{}),
    ...(refunds?{refundDueAmount:refundDue.toFixed(2),refunds:{...refunds,enabled:refundsEnabled,canRecord:refundsEnabled&&new Prisma.Decimal(refunds.outstandingAmount).gt(0)&&refunds.entries.filter(row=>row.kind==='REFUND').length<receiptLimit}}:{}),
    canRecord: !transferLocked && invoice.currency === 'EUR' && ['SENT', 'OVERDUE'].includes(invoice.status) && totals.gross.gt(0) && totals.balance.gt(0) && invoice.payments.filter(row => row.kind === 'RECEIPT').length < receiptLimit,
    entries: invoice.payments.map(row => ({ id: row.id, kind: row.kind, amount: decimal(row.amount).toFixed(2), paymentDate: row.paymentDate.toISOString().slice(0, 10), method: row.method, reference: row.reference, note: row.note, reversalOfId: row.reversalOfId, recordedBy: row.recordedBy, createdAt: row.createdAt.toISOString(), reversed: totals.reversed.has(row.id), ...presentAllocation(row.allocation) })) };
}
export function outstandingAmount(invoice: Receivable & { status: string; payments?: PaymentEntry[]; cancellationBooking?: CancellationBooking|null }) {
  const payments = invoice.payments ?? [];
  const totals = invoicePaymentBalance(invoice, payments);
  if(activeAdvanceTransfer(invoice.finalTransfer)){
    if(!totals.balance.eq(invoice.finalTransfer!.grossAmount))throw new PaymentError('order_advance_transfer_balance_changed',503);
    return new Prisma.Decimal(0);
  }
  if(invoice.partialCancellationBooking&&(invoice.cancellationBooking||!['SENT','OVERDUE','PAID'].includes(invoice.status)
    ||(invoice.status==='PAID')!==totals.balance.eq(0)))throw new PaymentError('invoice_partial_booking_invalid',503);
  const refundDue=decimal(invoice.cancellationBooking?.refundDueAmount??'0');
  const cancelled=Boolean(invoice.cancellationBooking&&invoice.status==='CANCELLED'&&totals.gross.gt(0)&&totals.received.eq(refundDue));
  if(invoice.cancellationBooking&&!cancelled)throw new PaymentError('invoice_payment_status_inconsistent',503);
  if (payments.length && !cancelled&&(!['SENT', 'OVERDUE', 'PAID'].includes(invoice.status) || (invoice.status === 'PAID') !== totals.balance.eq(0))) throw new PaymentError('invoice_payment_status_inconsistent', 503);
  return invoice.status === 'PAID' || invoice.cancellationBooking ? new Prisma.Decimal(0) : totals.balance;
}
const keyValid = (key: unknown): key is string => typeof key === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(key);
const text = (value: unknown, max: number, min = 0) => typeof value === 'string' && value.trim().length >= min && value.trim().length <= max && !/[\u0000-\u001f\u007f]/.test(value) ? value.trim() : null;
export function parseReceipt(body: unknown, now = new Date()) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const row = body as Record<string, unknown>;
  if (Object.keys(row).some(key => !['amount', 'paymentDate', 'method', 'reference', 'note', 'idempotencyKey', 'confirmation'].includes(key)) || row.confirmation !== 'RECORD_MANUAL_PAYMENT' || !keyValid(row.idempotencyKey)) return null;
  if (typeof row.amount !== 'string' || !/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(row.amount) || !new Prisma.Decimal(row.amount).gt(0)) return null;
  if (typeof row.paymentDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(row.paymentDate) || row.paymentDate < '1900-01-01' || row.paymentDate > berlinToday(now)) return null;
  const date = new Date(row.paymentDate + 'T00:00:00Z'); if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== row.paymentDate) return null;
  if (typeof row.method !== 'string' || !paymentMethods.includes(row.method as typeof paymentMethods[number])) return null;
  const reference = text(row.reference, 200, 3);
  const note = row.note === undefined ? null : typeof row.note === 'string' && row.note.trim().length <= 1000 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(row.note) ? row.note.trim().replace(/\r\n?/g, '\n') : null;
  if (!reference || (row.note !== undefined && note === null)) return null;
  return { amount: row.amount, paymentDate: row.paymentDate, method: row.method, reference, note: note || null, idempotencyKey: row.idempotencyKey };
}
export function parseReversal(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const row = body as Record<string, unknown>; const reason = text(row.reason, 1000, 5);
  if (Object.keys(row).some(key => !['reason', 'idempotencyKey', 'confirmation'].includes(key)) || row.confirmation !== 'REVERSE_MANUAL_PAYMENT' || !keyValid(row.idempotencyKey) || !reason) return null;
  return { reason, idempotencyKey: row.idempotencyKey };
}
export function parseRefund(body:unknown,reversal=false,now=new Date()) {
  if(!body||typeof body!=='object'||Array.isArray(body))return null;
  const row=body as Record<string,unknown>;
  if(typeof row.expectedOutstandingAmount!=='string'||!/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(row.expectedOutstandingAmount))return null;
  const {expectedOutstandingAmount,...fields}=row;
  if(fields.confirmation!==(reversal?'REVERSE_MANUAL_REFUND':'RECORD_MANUAL_REFUND'))return null;
  const input=reversal?parseReversal({...fields,confirmation:'REVERSE_MANUAL_PAYMENT'}):parseReceipt({...fields,confirmation:'RECORD_MANUAL_PAYMENT'},now);
  return input?{...input,expectedOutstandingAmount}:null;
}
export function paymentRequestHash(invoiceId: string, action: string, input: object) { return createHash('sha256').update(JSON.stringify({ invoiceId, action, ...input })).digest('hex'); }
