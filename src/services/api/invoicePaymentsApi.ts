import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

export const paymentMethods = ['BANK_TRANSFER', 'CASH', 'CARD', 'OTHER'] as const;
export const paymentReceiptLimit = 500;
export interface InvoicePaymentEntry {
  id: string; kind: 'RECEIPT' | 'REVERSAL'; amount: string; paymentDate: string; method: typeof paymentMethods[number]; reference: string;
  note: string | null; reversalOfId: string | null; recordedBy: string; createdAt: string; reversed: boolean;
  allocation?: InvoiceRefundAllocationLink;
}
export interface InvoiceRefundAllocationLink { id: string; entryId: string; bookingId: string }
type InvoiceRefundEntry = Omit<InvoicePaymentEntry, 'kind'> & {
  kind: 'REFUND' | 'REVERSAL';
  allocation?: InvoiceRefundAllocationLink;
};
export interface InvoicePayments {
  schemaVersion: 1; organizationId: string; invoiceId: string; number: string; currency: string;
  status: 'DRAFT' | 'RELEASED' | 'SENT' | 'OVERDUE' | 'PAID' | 'CANCELLED'; grossAmount: string; receivedAmount: string; balanceAmount: string;
  legacyPaid: boolean; cancellationBooked?:true; canRecord: boolean; entries: InvoicePaymentEntry[];
  partialCorrection?:InvoicePartialCorrection;
  transferToFinal?: { invoiceId: string; number: string; amount: string; active: boolean };
  receiptReversalLocked?: true;
  refundDueAmount?:string;
  refunds?: {originalAmount:string;refundedAmount:string;outstandingAmount:string;enabled:boolean;canRecord:boolean;entries:InvoiceRefundEntry[]};
}
export interface InvoicePartialCorrection {number:string;bookingDate:string;amount:string}
export interface RecordReceipt { amount: string; paymentDate: string; method: typeof paymentMethods[number]; reference: string; note?: string; idempotencyKey: string; confirmation: 'RECORD_MANUAL_PAYMENT' }
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const money = (value: unknown): value is string => typeof value === 'string' && /^-?(?:0|[1-9]\d{0,15})\.\d{2}$/.test(value);
const cents = (value: string) => BigInt(value.replace('.', ''));
const date = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
export const isInvoicePartialCorrection = (value:unknown):value is InvoicePartialCorrection =>
  record(value)&&typeof value.number==='string'&&/^ST-TEIL-[a-f0-9-]{36}$/.test(value.number)
  &&date(value.bookingDate)&&money(value.amount)&&cents(value.amount)>0n;
const id = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
const allocationLink = (value: unknown): value is InvoiceRefundAllocationLink =>
  record(value) && id(value.id) && id(value.entryId) && typeof value.bookingId === 'string'
  && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(value.bookingId);
export function validateInvoicePayments(value: unknown, organizationId: string, invoiceId: string): InvoicePayments {
  const invalid = () => { throw new Error('invoice_payments_invalid'); };
  if (!record(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || value.invoiceId !== invoiceId || typeof value.number !== 'string' || !value.number || typeof value.currency !== 'string' || !/^[A-Z]{3}$/.test(value.currency)
    || !['DRAFT', 'RELEASED', 'SENT', 'OVERDUE', 'PAID', 'CANCELLED'].includes(String(value.status)) || !money(value.grossAmount) || !money(value.receivedAmount) || !money(value.balanceAmount)
    || typeof value.legacyPaid !== 'boolean' || typeof value.canRecord !== 'boolean' || !Array.isArray(value.entries) || value.entries.length > 1000) return invalid();
  const entries = value.entries;
  if (!entries.every(row => record(row) && typeof row.id === 'string' && Boolean(row.id) && ['RECEIPT', 'REVERSAL'].includes(String(row.kind)) && money(row.amount) && cents(row.amount) > 0n && date(row.paymentDate)
    && paymentMethods.includes(row.method as typeof paymentMethods[number]) && typeof row.reference === 'string' && row.reference.trim().length >= 3 && row.reference.length <= 200
    && (row.note === null || typeof row.note === 'string') && (row.reversalOfId === null || typeof row.reversalOfId === 'string') && typeof row.recordedBy === 'string' && Boolean(row.recordedBy)
    && typeof row.createdAt === 'string' && Number.isFinite(Date.parse(row.createdAt)) && typeof row.reversed === 'boolean'
    && (row.allocation === undefined || allocationLink(row.allocation) && row.method === 'BANK_TRANSFER'))) return invalid();
  if (new Set(entries.map(row => row.id)).size !== entries.length) return invalid();
  let received = 0n; const reversed = new Set<string>();
  for (const row of entries) {
    if (row.kind === 'RECEIPT' && row.reversalOfId === null) received += cents(row.amount);
    else if (row.kind === 'REVERSAL' && row.reversalOfId) {
      const original = entries.find(other => other.id === row.reversalOfId && other.kind === 'RECEIPT');
      if (!original || reversed.has(original.id) || original.amount !== row.amount || original.paymentDate !== row.paymentDate || original.method !== row.method || original.reference !== row.reference
        || row.allocation?.id !== original.allocation?.id || row.allocation?.entryId !== original.allocation?.entryId || row.allocation?.bookingId !== original.allocation?.bookingId) return invalid();
      reversed.add(original.id); received -= cents(row.amount);
    } else return invalid();
  }
  const legacyPaid = value.status === 'PAID' && entries.length === 0;
  const cancellationBooked=value.cancellationBooked===true;
  const refundDue=value.refundDueAmount??'0.00';
  if(!money(refundDue)||cents(refundDue)<0n||(!cancellationBooked&&value.refundDueAmount!==undefined))return invalid();
  if((value.cancellationBooked!==undefined&&!cancellationBooked)
    ||(cancellationBooked&&(value.status!=='CANCELLED'||value.currency!=='EUR'||received!==cents(refundDue)||cents(value.grossAmount)<=0n)))return invalid();
  const correction=value.partialCorrection;
  if(correction!==undefined&&(!isInvoicePartialCorrection(correction)||cancellationBooked||legacyPaid||value.currency!=='EUR'
    ||!['SENT','OVERDUE','PAID'].includes(String(value.status))||cents(correction.amount)>=cents(value.grossAmount)))return invalid();
  const collectible=cents(value.grossAmount)-(isInvoicePartialCorrection(correction)?cents(correction.amount):0n);
  const transfer=value.transferToFinal;
  if(value.receiptReversalLocked!==undefined&&(value.receiptReversalLocked!==true || value.status!=='PAID' || legacyPaid || transfer!==undefined))return invalid();
  if(transfer!==undefined&&(!record(transfer)||!id(transfer.invoiceId)||transfer.invoiceId===invoiceId||typeof transfer.number!=='string'||!transfer.number.trim()
    ||!money(transfer.amount)||cents(transfer.amount)<=0n||cents(transfer.amount)!==collectible-received||typeof transfer.active!=='boolean'
    ||!['SENT','OVERDUE'].includes(String(value.status))||legacyPaid||cancellationBooked||correction!==undefined))return invalid();
  const transferred=record(transfer)&&transfer.active===true;
  const remaining = legacyPaid || cancellationBooked || transferred ? 0n : collectible - received;
  if (received < 0n || received !== cents(value.receivedAmount) || remaining !== cents(value.balanceAmount) || value.legacyPaid !== legacyPaid
    || entries.some(row => row.reversed !== reversed.has(row.id)) || (entries.length && (value.currency !== 'EUR' || remaining < 0n || !cancellationBooked&&(!['SENT', 'OVERDUE', 'PAID'].includes(String(value.status)) || (value.status === 'PAID') !== (collectible-received === 0n))))
    || value.canRecord !== (transfer===undefined && value.currency === 'EUR' && ['SENT', 'OVERDUE'].includes(String(value.status)) && collectible > 0n && remaining > 0n && entries.filter(row => row.kind === 'RECEIPT').length < paymentReceiptLimit)) return invalid();
  if(value.refunds!==undefined){
    const refunds=value.refunds;
    if(!cancellationBooked||!record(refunds)||refunds.originalAmount!==refundDue||!money(refunds.refundedAmount)||!money(refunds.outstandingAmount)||typeof refunds.enabled!=='boolean'||typeof refunds.canRecord!=='boolean'||!Array.isArray(refunds.entries))return invalid();
    if(!refunds.entries.every(row=>record(row)&&['REFUND','REVERSAL'].includes(String(row.kind))&&(row.kind!=='REVERSAL'||typeof row.note==='string'&&row.note.trim().length>=5)))return invalid();
    const mapped=refunds.entries.map(row=>({...row,kind:row.kind==='REFUND'?'RECEIPT':row.kind}));
    const canRecord=cents(refunds.outstandingAmount)>0n&&mapped.filter(row=>row.kind==='RECEIPT').length<paymentReceiptLimit;
    validateInvoicePayments({schemaVersion:1,organizationId,invoiceId,number:value.number,currency:'EUR',status:refunds.outstandingAmount==='0.00'&&refunds.entries.length?'PAID':'SENT',grossAmount:refundDue,receivedAmount:refunds.refundedAmount,balanceAmount:refunds.outstandingAmount,legacyPaid:false,canRecord,entries:mapped},organizationId,invoiceId);
    if(refunds.canRecord!==(refunds.enabled&&canRecord))return invalid();
  }
  return value as unknown as InvoicePayments;
}
const path = (id: string) => `/invoices/${encodeURIComponent(id)}/payments`;
export async function getInvoicePayments(organizationId: string, id: string, options?: ApiRequestOptions) {
  const response = await apiClient.get<{ data: unknown }>(path(id), { ...options, retries: 0 });
  return validateInvoicePayments(response.data, organizationId, id);
}
export async function recordInvoiceReceipt(organizationId: string, id: string, input: RecordReceipt) {
  const response = await apiClient.post<{ data: unknown }>(path(id), input, { retries: 0 });
  return validateInvoicePayments(response.data, organizationId, id);
}
export async function reverseInvoiceReceipt(organizationId: string, id: string, paymentId: string, reason: string, idempotencyKey: string) {
  const response = await apiClient.post<{ data: unknown }>(`${path(id)}/${encodeURIComponent(paymentId)}/reversals`, { reason, idempotencyKey, confirmation: 'REVERSE_MANUAL_PAYMENT' }, { retries: 0 });
  return validateInvoicePayments(response.data, organizationId, id);
}
export type RecordRefund=Omit<RecordReceipt,'confirmation'>&{confirmation:'RECORD_MANUAL_REFUND';expectedOutstandingAmount:string};
export async function recordInvoiceRefund(organizationId:string,id:string,input:RecordRefund){
  const response=await apiClient.post<{data:unknown}>(`/invoices/${encodeURIComponent(id)}/refunds`,input,{retries:0});
  return validateInvoicePayments(response.data,organizationId,id);
}
export async function reverseInvoiceRefund(organizationId:string,id:string,refundId:string,reason:string,idempotencyKey:string,expectedOutstandingAmount:string){
  const response=await apiClient.post<{data:unknown}>(`/invoices/${encodeURIComponent(id)}/refunds/${encodeURIComponent(refundId)}/reversals`,{reason,idempotencyKey,expectedOutstandingAmount,confirmation:'REVERSE_MANUAL_REFUND'},{retries:0});
  return validateInvoicePayments(response.data,organizationId,id);
}
// Accept decimal input in either German or API notation, never silently round a third decimal.
export function parseReceiptAmount(value: string): string | null {
  const normalized = value.trim().replace(',', '.');
  if (!/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.'); const amount = `${whole}.${fraction.padEnd(2, '0')}`;
  return cents(amount) > 0n ? amount : null;
}
