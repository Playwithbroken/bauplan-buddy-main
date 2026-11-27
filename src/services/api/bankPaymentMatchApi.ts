import { apiClient } from '@/services/apiClient';
import { validateInvoicePayments, type InvoicePayments } from './invoicePaymentsApi';
export interface BankMatchEvent { id: string; kind: 'LINK' | 'UNLINK'; invoiceId: string; paymentId: string; invoiceNumber: string; customerName: string; paymentReference: string; reason: string; reversalOfId: string | null; recordedBy: string; createdAt: string; reviewedPaymentDate?: string }
export interface BankMatchCandidate { invoiceId: string; paymentId: string; invoiceNumber: string; customerName: string; paymentReference: string; paymentDate: string; amount: string }
export interface BankRefundAllocation {id:string;fingerprint:string;sourceSha256:string;reason:string;recordedBy:string;createdAt:string;totalAmount:string;reversed:boolean;reversal:{id:string;reason:string;recordedBy:string;createdAt:string}|null;rows:{invoiceId:string;invoiceNumber:string;customerName:string;refundId:string;amount:string}[]}
export type BankReceiptAllocation = Omit<BankRefundAllocation, 'rows'> & { rows: (Omit<BankRefundAllocation['rows'][number], 'refundId'> & { paymentId: string; customerId?: string })[] };
export interface BankPaymentMatches {
  schemaVersion: 1; organizationId: string; matchKind?:'REFUND'; enabled?:boolean;
  nearDateEnabled?: boolean; canReviewReceiptAllocation?: boolean;
  originRefundId?:string|null;creationEnabled?:boolean;canCreateRefund?:boolean;allocationReviewEnabled?:boolean;canReviewAllocation?:boolean;
  occupiedBySupplierPayment?: boolean;
  allocations?:BankRefundAllocation[];activeAllocationId?:string|null;
  receiptAllocations?:BankReceiptAllocation[];activeReceiptAllocationId?:string|null;receiptRemainingAmount?:string;
  entry: { id: string; accountIban: string; bookingId: string; bookingDate: string; name: string; purpose: string; amount: string; currency: 'EUR'; sourceImportId: string; sourceFileName: string; sourceSha256: string };
  canLink: boolean; canCreateReceipt: boolean; originReceiptId: string | null; activeMatchId: string | null; linkLimitReached: boolean; candidatesTruncated: boolean; candidates: BankMatchCandidate[]; events: BankMatchEvent[];
}
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, max = 128, min = 1): value is string => typeof value === 'string' && value.trim().length >= min && value.length <= max && Array.from(value).every(char => char.charCodeAt(0) > 31 && char.charCodeAt(0) !== 127);
const money = (value: unknown): value is string => typeof value === 'string' && /^-?(?:0|[1-9]\d{0,15})\.\d{2}$/.test(value) && value !== '0.00' && value !== '-0.00';
const date = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01' && Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
const nearbyDate = (value: unknown, bookingDate: string) => date(value) && value !== bookingDate
  && Math.abs(Date.parse(value + 'T00:00:00Z') - Date.parse(bookingDate + 'T00:00:00Z')) <= 7 * 86_400_000;
const invalid = (): never => { throw new Error('bank_match_response_invalid'); };
export function validateBankPaymentMatches(value: unknown, organizationId: string, entryId: string, refundMode=false): BankPaymentMatches {
  if (!record(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || !record(value.entry)) return invalid();
  if(refundMode?value.matchKind!=='REFUND'||typeof value.enabled!=='boolean':value.matchKind!==undefined||value.enabled!==undefined)return invalid();
  if (value.nearDateEnabled !== undefined && (refundMode || typeof value.nearDateEnabled !== 'boolean')) return invalid();
  const entry = value.entry;
  if (entry.id !== entryId || !text(entry.bookingId) || !date(entry.bookingDate) || !text(entry.accountIban, 34) || !/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(entry.accountIban)
    || !text(entry.name, 200, 0) || typeof entry.purpose !== 'string' || entry.purpose.length > 1000 || !money(entry.amount) || entry.currency !== 'EUR' || !text(entry.sourceImportId) || !text(entry.sourceFileName, 150)
    || typeof entry.sourceSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sourceSha256) || typeof value.canLink !== 'boolean' || typeof value.linkLimitReached !== 'boolean' || typeof value.candidatesTruncated !== 'boolean'
    || typeof value.canCreateReceipt !== 'boolean' || (value.originReceiptId !== null && !text(value.originReceiptId)) || (value.activeMatchId !== null && !text(value.activeMatchId)) || !Array.isArray(value.events) || value.events.length > 200 || !Array.isArray(value.candidates) || value.candidates.length > 50) return invalid();
  const events = value.events;
  if (!events.every(row => record(row) && text(row.id) && ['LINK', 'UNLINK'].includes(String(row.kind)) && text(row.invoiceId) && text(row.paymentId) && text(row.invoiceNumber, 128)
    && text(row.customerName, 300, 0) && text(row.paymentReference, 200, 3) && text(row.reason, 1000, 5) && text(row.recordedBy) && typeof row.createdAt === 'string' && Number.isFinite(Date.parse(row.createdAt))
    && (row.reviewedPaymentDate === undefined || (!refundMode && nearbyDate(row.reviewedPaymentDate, entry.bookingDate as string)))
    && (row.reversalOfId === null || text(row.reversalOfId))) || new Set(events.map(row => row.id)).size !== events.length) return invalid();
  const reversed = new Set<string>(); const links = events.filter(row => row.kind === 'LINK');
  for (const row of events) {
    if (row.kind === 'LINK' && row.reversalOfId === null) continue;
    const original = links.find(other => other.id === row.reversalOfId);
    if (row.kind !== 'UNLINK' || !original || reversed.has(original.id) || ['invoiceId', 'paymentId', 'invoiceNumber', 'customerName', 'paymentReference', 'reviewedPaymentDate'].some(field => row[field] !== original[field])) return invalid();
    reversed.add(original.id);
  }
  const active = links.filter(row => !reversed.has(row.id)); const limitReached = links.length >= 100 || events.length >= 200;
  const groups=validateAllocations(value.allocations,value.activeAllocationId,entry,refundMode,'refundId');
  const receipts=validateAllocations(value.receiptAllocations,value.activeReceiptAllocationId,entry,!refundMode,'paymentId');
  const directionMatches=refundMode?entry.amount.startsWith('-'):!entry.amount.startsWith('-');
  const activeReceipts = (receipts as BankReceiptAllocation[]).filter(row=>!row.reversed);
  const receiptActive = activeReceipts.length > 0;
  const activeRows = activeReceipts.flatMap(row => row.rows);
  const activeAmount = activeReceipts.reduce((sum, group) => sum + cents(group.totalAmount), 0n);
  const remainder = cents(entry.amount) - activeAmount;
  const needsRemainder = receiptActive && activeAmount !== cents(entry.amount) || activeReceipts.length > 1;
  if (receiptActive && (remainder < 0n || new Set(activeRows.map(row => row.invoiceId)).size !== activeRows.length
    || needsRemainder && (activeRows.some(row => !row.customerId) || new Set(activeRows.map(row => row.customerId)).size !== 1 || value.receiptRemainingAmount === undefined))) return invalid();
  if (value.receiptRemainingAmount !== undefined && (refundMode || !directionMatches || active.length > 0 || value.originReceiptId !== null
    || !nonnegativeMoney(value.receiptRemainingAmount) || cents(value.receiptRemainingAmount) !== remainder)) return invalid();
  const activeRefundAllocation = groups.some(row => !row.reversed);
  if (value.occupiedBySupplierPayment !== undefined && (!refundMode || typeof value.occupiedBySupplierPayment !== 'boolean'
    || value.occupiedBySupplierPayment && (!directionMatches || active.length > 0 || activeRefundAllocation || value.originRefundId))) return invalid();
  const canLink = directionMatches && (!refundMode||value.enabled===true) && active.length === 0 && !limitReached && !activeRefundAllocation && groups.length<50 && !receiptActive && !value.occupiedBySupplierPayment;
  if(groups.some(row=>!row.reversed)&&(active.length||value.originRefundId))return invalid();
  if(receiptActive&&(active.length||value.originReceiptId))return invalid();
  if (links.length > 100 || active.length > 1 || value.activeMatchId !== (active[0]?.id ?? null) || value.linkLimitReached !== limitReached || value.canLink !== canLink || (active.length && !directionMatches)
    || value.canCreateReceipt !== (!refundMode && canLink && value.originReceiptId === null) || (value.originReceiptId && (refundMode || entry.amount.startsWith('-') || (active.length && active[0].paymentId !== value.originReceiptId)))
    || (!canLink && (value.candidates.length > 0 || value.candidatesTruncated)) || (value.candidatesTruncated && value.candidates.length !== 50)) return invalid();
  const candidateAmount=refundMode?entry.amount.slice(1):entry.amount;
  if(value.allocationReviewEnabled!==undefined||value.canReviewAllocation!==undefined){if(!refundMode||typeof value.allocationReviewEnabled!=='boolean'||typeof value.canReviewAllocation!=='boolean'||value.canReviewAllocation!==(value.allocationReviewEnabled&&value.canCreateRefund===true))return invalid();}
  if (value.canReviewReceiptAllocation !== undefined && (refundMode || typeof value.canReviewReceiptAllocation !== 'boolean'
    || value.canReviewReceiptAllocation && (!(value.canCreateReceipt || receiptActive && remainder > 0n && !limitReached) || receipts.length>=50))) return invalid();
  if(value.originRefundId!==undefined||value.creationEnabled!==undefined||value.canCreateRefund!==undefined){
    if(!refundMode||(value.originRefundId!==null&&!text(value.originRefundId))||typeof value.creationEnabled!=='boolean'||typeof value.canCreateRefund!=='boolean'||value.canCreateRefund!==(value.creationEnabled&&canLink&&value.originRefundId===null)||(value.originRefundId&&(!directionMatches||active.length&&active[0].paymentId!==value.originRefundId)))return invalid();
  }
  if (!value.candidates.every(row => record(row) && text(row.invoiceId) && text(row.paymentId) && text(row.invoiceNumber) && text(row.customerName, 300, 0) && text(row.paymentReference, 200, 3)
    && row.amount === candidateAmount && (row.paymentDate === entry.bookingDate || (!refundMode && value.nearDateEnabled === true && !value.originReceiptId && nearbyDate(row.paymentDate, entry.bookingDate as string)))
    && (!value.originReceiptId || row.paymentId === value.originReceiptId)&&(!value.originRefundId||row.paymentId===value.originRefundId)) || new Set(value.candidates.map(row => row.paymentId)).size !== value.candidates.length) return invalid();
  return value as unknown as BankPaymentMatches;
}
export interface BankReceiptTarget { schemaVersion: 1; organizationId: string; entryId: string; sourceSha256: string; bankAmount: string; paymentDate: string; invoiceId: string; invoiceNumber: string; customerName: string; currency: string; grossAmount: string; balanceAmount: string; balanceAfterAmount: string | null; existingReceiptCount: number; blockedReason: 'bank_unavailable' | 'existing_receipt' | 'invoice_not_recordable' | 'date_before_invoice' | 'exceeds_balance' | null; canRecord: boolean;
  nearDateReview?: { fingerprint: string; receipts: { id: string; paymentDate: string; reference: string }[] } | null;
}
const nonnegativeMoney = (value: unknown): value is string => typeof value === 'string' && /^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(value);
const cents = (value: string) => BigInt(value.replace('.', ''));
export function validateBankReceiptTarget(value: unknown, organizationId: string, entry: BankPaymentMatches['entry']): BankReceiptTarget {
  if (!record(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || value.entryId !== entry.id || value.sourceSha256 !== entry.sourceSha256 || value.bankAmount !== entry.amount || value.paymentDate !== entry.bookingDate || entry.amount.startsWith('-')
    || !text(value.invoiceId) || !text(value.invoiceNumber) || !text(value.customerName, 300, 0) || typeof value.currency !== 'string' || !/^[A-Z]{3}$/.test(value.currency)
    || !nonnegativeMoney(value.grossAmount) || !nonnegativeMoney(value.balanceAmount) || cents(value.balanceAmount) > cents(value.grossAmount) || !Number.isInteger(value.existingReceiptCount) || Number(value.existingReceiptCount) < 0 || Number(value.existingReceiptCount) > 500
    || typeof value.canRecord !== 'boolean' || ![null, 'bank_unavailable', 'existing_receipt', 'invoice_not_recordable', 'date_before_invoice', 'exceeds_balance'].includes(value.blockedReason as null)
    || value.canRecord !== (value.blockedReason === null) || (value.blockedReason === 'existing_receipt' && !value.existingReceiptCount)) return invalid();
  if (value.canRecord ? value.currency !== 'EUR' || value.existingReceiptCount !== 0 || !nonnegativeMoney(value.balanceAfterAmount) || cents(value.balanceAmount) - cents(entry.amount) !== cents(value.balanceAfterAmount) : value.balanceAfterAmount !== null) return invalid();
  const review = value.nearDateReview;
  if (review != null) {
    if (!value.canRecord || !record(review) || typeof review.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(review.fingerprint)
      || !Array.isArray(review.receipts) || !review.receipts.length || review.receipts.length > 500) return invalid();
    if (!review.receipts.every(row => record(row) && text(row.id) && nearbyDate(row.paymentDate, entry.bookingDate) && text(row.reference, 200, 3))
      || new Set(review.receipts.map(row => row.id)).size !== review.receipts.length) return invalid();
  }
  return value as unknown as BankReceiptTarget;
}
export async function getBankReceiptTarget(organizationId: string, entry: BankPaymentMatches['entry'], invoiceNumber: string) {
  const result = await apiClient.get<{ data: unknown }>(path(entry.id) + '/receipt-target', { params: { invoiceNumber }, retries: 0 });
  const target = validateBankReceiptTarget(result.data, organizationId, entry);
  if (target.invoiceNumber !== invoiceNumber.trim()) return invalid();
  return target;
}
export interface BankReceiptOperation { invoiceId: string; reason: string; idempotencyKey: string; expectedBalanceAmount: string; expectedSourceSha256: string; reviewedNearDateFingerprint?: string }
export interface BankReceiptResult { data: BankPaymentMatches; payment: InvoicePayments; entryId: string; replayed: boolean }
export async function recordBankReceipt(organizationId: string, entry: BankPaymentMatches['entry'], operation: BankReceiptOperation): Promise<BankReceiptResult> {
  const result = await apiClient.post<{ data: unknown; payment: unknown; entryId: unknown; replayed: unknown }>(path(entry.id) + '/receipts', { ...operation, confirmation: 'RECORD_AND_LINK_BANK_RECEIPT' }, { retries: 0 });
  if (typeof result.replayed !== 'boolean' || !text(result.entryId)) return invalid();
  const data = validateBankPaymentMatches(result.data, organizationId, entry.id); const payment = validateInvoicePayments(result.payment, organizationId, operation.invoiceId);
  const receipt = payment.entries.find(row => row.id === result.entryId); const link = data.events.find(row => row.kind === 'LINK' && row.paymentId === result.entryId);
  if (data.entry.sourceSha256 !== entry.sourceSha256 || !receipt || receipt.kind !== 'RECEIPT' || receipt.method !== 'BANK_TRANSFER' || receipt.amount !== entry.amount || receipt.paymentDate !== entry.bookingDate || receipt.reference !== 'Bankimport ' + entry.bookingId || !link || link.invoiceId !== payment.invoiceId || link.invoiceNumber !== payment.number || link.paymentReference !== receipt.reference
    || (!result.replayed && (receipt.reversed || data.originReceiptId !== receipt.id || data.activeMatchId !== link.id || cents(payment.balanceAmount) !== cents(operation.expectedBalanceAmount) - cents(entry.amount)))) return invalid();
  return { data, payment, entryId: result.entryId, replayed: result.replayed };
}
const path = (entryId: string) => `/invoices/bank-statement-entries/${encodeURIComponent(entryId)}/payment-matches`;
export async function getBankPaymentMatches(organizationId: string, entryId: string, invoiceNumber?: string) {
  const result = await apiClient.get<{ data: unknown }>(path(entryId), { retries: 0, ...(invoiceNumber ? { params: { invoiceNumber } } : {}) });
  const data = validateBankPaymentMatches(result.data, organizationId, entryId);
  if (data.candidates.some(row => row.paymentDate !== data.entry.bookingDate && row.invoiceNumber !== invoiceNumber?.trim())) return invalid();
  return data;
}
export type BankMatchOperation = { kind: 'LINK'; invoiceId: string; paymentId: string; reason: string; idempotencyKey: string; reviewedPaymentDate?: string } | { kind: 'UNLINK'; matchId: string; reason: string; idempotencyKey: string };
export async function writeBankPaymentMatch(organizationId: string, entryId: string, operation: BankMatchOperation) {
  const { reason, idempotencyKey } = operation;
  const url = operation.kind === 'LINK' ? path(entryId) : `${path(entryId)}/${encodeURIComponent(operation.matchId)}/reversals`;
  const body = operation.kind === 'LINK' ? { invoiceId: operation.invoiceId, paymentId: operation.paymentId, reason, idempotencyKey, confirmation: 'LINK_EXISTING_BANK_RECEIPT',
    ...(operation.reviewedPaymentDate ? { reviewedPaymentDate: operation.reviewedPaymentDate } : {}) } : { reason, idempotencyKey, confirmation: 'UNLINK_BANK_RECEIPT' };
  const result = await apiClient.post<{ data: unknown; replayed: unknown }>(url, body, { retries: 0 });
  if (typeof result.replayed !== 'boolean') return invalid();
  const data = validateBankPaymentMatches(result.data, organizationId, entryId);
  if (operation.kind === 'LINK' && operation.reviewedPaymentDate && !data.events.some(row => row.kind === 'LINK' && row.invoiceId === operation.invoiceId && row.paymentId === operation.paymentId
    && row.reviewedPaymentDate === operation.reviewedPaymentDate && row.reason === reason && (result.replayed || data.activeMatchId === row.id))) return invalid();
  return { data, replayed: result.replayed };
}

// The shared candidate view calls the selected record paymentId. Refund API
// requests and storage use refundId and a distinct confirmation namespace.
export function validateBankRefundMatches(value:unknown,organizationId:string,entryId:string){return validateBankPaymentMatches(value,organizationId,entryId,true);}
const refundPath=(entryId:string)=>`/invoices/bank-statement-entries/${encodeURIComponent(entryId)}/refund-matches`;
export async function getBankRefundMatches(organizationId:string,entryId:string,invoiceNumber?:string){
  const result=await apiClient.get<{data:unknown}>(refundPath(entryId),{retries:0,...(invoiceNumber?{params:{invoiceNumber}}:{})});
  return validateBankRefundMatches(result.data,organizationId,entryId);
}
export async function writeBankRefundMatch(organizationId:string,entryId:string,operation:BankMatchOperation){
  const {reason,idempotencyKey}=operation;
  const url=operation.kind==='LINK'?refundPath(entryId):`${refundPath(entryId)}/${encodeURIComponent(operation.matchId)}/reversals`;
  const body=operation.kind==='LINK'?{invoiceId:operation.invoiceId,refundId:operation.paymentId,reason,idempotencyKey,confirmation:'LINK_EXISTING_BANK_REFUND'}:{reason,idempotencyKey,confirmation:'UNLINK_BANK_REFUND'};
  const result=await apiClient.post<{data:unknown;replayed:unknown}>(url,body,{retries:0});
  if(typeof result.replayed!=='boolean')return invalid();
  return {data:validateBankRefundMatches(result.data,organizationId,entryId),replayed:result.replayed};
}

export interface BankRefundTarget {schemaVersion:1;organizationId:string;entryId:string;sourceSha256:string;bankAmount:string;paymentDate:string;invoiceId:string;invoiceNumber:string;customerName:string;currency:string;originalAmount:string;outstandingAmount:string;outstandingAfterAmount:string|null;existingRefundCount:number;blockedReason:'bank_unavailable'|'existing_refund'|'invoice_not_refundable'|'date_before_cancellation'|'exceeds_credit'|null;canRecord:boolean}
export function validateBankRefundTarget(value:unknown,organizationId:string,entry:BankPaymentMatches['entry']):BankRefundTarget{
  if(!record(value)||value.schemaVersion!==1||value.organizationId!==organizationId||value.entryId!==entry.id||value.sourceSha256!==entry.sourceSha256||value.bankAmount!==entry.amount||value.paymentDate!==entry.bookingDate||!entry.amount.startsWith('-')||!text(value.invoiceId)||!text(value.invoiceNumber)||!text(value.customerName,300,0)||typeof value.currency!=='string'||!/^[A-Z]{3}$/.test(value.currency)||!nonnegativeMoney(value.originalAmount)||!nonnegativeMoney(value.outstandingAmount)||cents(value.outstandingAmount)>cents(value.originalAmount)||!Number.isInteger(value.existingRefundCount)||Number(value.existingRefundCount)<0||Number(value.existingRefundCount)>500||typeof value.canRecord!=='boolean'||![null,'bank_unavailable','existing_refund','invoice_not_refundable','date_before_cancellation','exceeds_credit'].includes(value.blockedReason as null)||value.canRecord!==(value.blockedReason===null)||(value.blockedReason==='existing_refund'&&!value.existingRefundCount))return invalid();
  if(value.canRecord?value.currency!=='EUR'||value.existingRefundCount!==0||!nonnegativeMoney(value.outstandingAfterAmount)||cents(value.outstandingAmount)+cents(entry.amount)!==cents(value.outstandingAfterAmount):value.outstandingAfterAmount!==null)return invalid();
  return value as unknown as BankRefundTarget;
}
export async function getBankRefundTarget(organizationId:string,entry:BankPaymentMatches['entry'],invoiceNumber:string){
  const result=await apiClient.get<{data:unknown}>(refundPath(entry.id)+'/refund-target',{params:{invoiceNumber},retries:0});
  const target=validateBankRefundTarget(result.data,organizationId,entry);if(target.invoiceNumber!==invoiceNumber.trim())return invalid();return target;
}
export interface BankRefundCreationOperation {invoiceId:string;reason:string;idempotencyKey:string;expectedOutstandingAmount:string;expectedSourceSha256:string}
export async function recordBankRefund(organizationId:string,entry:BankPaymentMatches['entry'],operation:BankRefundCreationOperation):Promise<BankReceiptResult>{
  const result=await apiClient.post<{data:unknown;payment:unknown;entryId:unknown;replayed:unknown}>(refundPath(entry.id)+'/refunds',{...operation,confirmation:'RECORD_AND_LINK_BANK_REFUND'},{retries:0});
  if(typeof result.replayed!=='boolean'||!text(result.entryId)||!entry.amount.startsWith('-'))return invalid();
  const data=validateBankRefundMatches(result.data,organizationId,entry.id),payment=validateInvoicePayments(result.payment,organizationId,operation.invoiceId);
  const refund=payment.refunds?.entries.find(row=>row.id===result.entryId),link=data.events.find(row=>row.kind==='LINK'&&row.paymentId===result.entryId);
  if(data.entry.sourceSha256!==entry.sourceSha256||!refund||refund.kind!=='REFUND'||refund.method!=='BANK_TRANSFER'||refund.amount!==entry.amount.slice(1)||refund.paymentDate!==entry.bookingDate||refund.reference!=='Bankimport '+entry.bookingId||!link||link.invoiceId!==payment.invoiceId||link.invoiceNumber!==payment.number||link.paymentReference!==refund.reference||(!result.replayed&&(refund.reversed||data.originRefundId!==refund.id||data.activeMatchId!==link.id||!payment.refunds||cents(payment.refunds.outstandingAmount)!==cents(operation.expectedOutstandingAmount)+cents(entry.amount))))return invalid();
  return {data,payment,entryId:result.entryId,replayed:result.replayed};
}

export interface BankAllocationInput {invoiceNumber:string;amount:string}
export interface BankRefundAllocationRow {invoiceId:string;invoiceNumber:string;customerId:string;customerName:string;status:string;currency:string;bookingDate:string|null;amount:string;originalAmount:string;outstandingAmount:string;existingRefundCount:number;blockedReason:BankRefundTarget['blockedReason'];canRecord:boolean;outstandingAfterAmount:string|null}
export interface BankRefundAllocationReview {schemaVersion:1;organizationId:string;entryId:string;sourceSha256:string;bankAmount:string;paymentDate:string;checkedAt:string;fingerprint:string;writesPerformed:false;bookAvailable:boolean;totalAllocatedAmount:string;differenceAmount:string;ready:boolean;blockedReason:'amount_mismatch'|'different_customers'|'invoice_blocked'|null;rows:BankRefundAllocationRow[]}
const aggregate=(v:unknown):v is string=>typeof v==='string'&&/^-?(?:0|[1-9]\d{0,17})\.\d{2}$/.test(v)&&v!=='-0.00';
export function validateBankRefundAllocationReview(value:unknown,organizationId:string,entry:BankPaymentMatches['entry'],allocations:BankAllocationInput[]):BankRefundAllocationReview{
  if(!record(value)||value.schemaVersion!==1||value.organizationId!==organizationId||value.entryId!==entry.id||value.sourceSha256!==entry.sourceSha256||value.bankAmount!==entry.amount||!entry.amount.startsWith('-')||value.paymentDate!==entry.bookingDate||typeof value.checkedAt!=='string'||!Number.isFinite(Date.parse(value.checkedAt))||typeof value.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(value.fingerprint)||value.writesPerformed!==false||typeof value.bookAvailable!=='boolean'||value.bookAvailable&&!value.ready||typeof value.ready!=='boolean'||!aggregate(value.totalAllocatedAmount)||!aggregate(value.differenceAmount)||!Array.isArray(value.rows)||value.rows.length!==allocations.length||value.rows.length<2||value.rows.length>20)return invalid();
  let total=0n;const ids=new Set<string>(),customers=new Set<string>();
  for(let i=0;i<value.rows.length;i++){
    const row=value.rows[i],requested=allocations[i];
    if(!record(row)||row.invoiceNumber!==requested.invoiceNumber.trim()||row.amount!==requested.amount||!nonnegativeMoney(row.amount)||cents(row.amount)<=0n||!text(row.invoiceId)||ids.has(row.invoiceId)||!text(row.customerId)||!text(row.customerName,300,0)||!['DRAFT','RELEASED','SENT','OVERDUE','PAID','CANCELLED'].includes(String(row.status))||typeof row.currency!=='string'||!/^[A-Z]{3}$/.test(row.currency)||!(row.bookingDate===null||date(row.bookingDate))||!nonnegativeMoney(row.originalAmount)||!nonnegativeMoney(row.outstandingAmount)||cents(row.outstandingAmount)>cents(row.originalAmount)||!Number.isInteger(row.existingRefundCount)||Number(row.existingRefundCount)<0||Number(row.existingRefundCount)>500||typeof row.canRecord!=='boolean'||![null,'existing_refund','invoice_not_refundable','date_before_cancellation','exceeds_credit'].includes(row.blockedReason as null)||row.canRecord!==(row.blockedReason===null))return invalid();
    if(row.canRecord?(row.currency!=='EUR'||row.status!=='CANCELLED'||row.existingRefundCount!==0||!date(row.bookingDate)||row.bookingDate>entry.bookingDate||!nonnegativeMoney(row.outstandingAfterAmount)||cents(row.outstandingAmount)-cents(row.amount)!==cents(row.outstandingAfterAmount)):row.outstandingAfterAmount!==null||(row.blockedReason==='existing_refund'&&!row.existingRefundCount))return invalid();
    total+=cents(row.amount);ids.add(row.invoiceId);customers.add(row.customerId);
  }
  const difference=-cents(entry.amount)-total,blocked=difference!==0n?'amount_mismatch':customers.size!==1?'different_customers':value.rows.some(row=>row.canRecord!==true)?'invoice_blocked':null;
  if(cents(value.totalAllocatedAmount)!==total||cents(value.differenceAmount)!==difference||value.blockedReason!==blocked||value.ready!==(blocked===null))return invalid();
  return value as unknown as BankRefundAllocationReview;
}
export async function checkBankRefundAllocation(organizationId:string,entry:BankPaymentMatches['entry'],allocations:BankAllocationInput[]){
  const response=await apiClient.post<{data:unknown}>(refundPath(entry.id)+'/allocation-review',{allocations,expectedSourceSha256:entry.sourceSha256,confirmation:'CHECK_BANK_REFUND_ALLOCATION'},{retries:0});
  return validateBankRefundAllocationReview(response.data,organizationId,entry,allocations);
}

type BankReceiptAllocationRow = Pick<BankRefundAllocationRow, 'invoiceId' | 'invoiceNumber' | 'customerId' | 'customerName' | 'currency' | 'amount' | 'outstandingAmount' | 'outstandingAfterAmount' | 'canRecord'> & {
  blockedReason: BankReceiptTarget['blockedReason'] | 'near_date_receipt' | 'invoice_already_allocated';
};
export type BankReceiptAllocationReview = Omit<BankRefundAllocationReview, 'rows' | 'bookAvailable' | 'blockedReason'> & {
  kind: 'RECEIPT_ALLOCATION'; bookAvailable: boolean; rows: BankReceiptAllocationRow[];
  blockedReason: BankRefundAllocationReview['blockedReason'] | 'single_invoice'; canSaveDraft: boolean; draftRevision: number | null;
  bankRemainingAmount: string; activeCustomerId: string | null; bookingMode: 'FULL' | 'PARTIAL' | null;
};

export function validateBankReceiptAllocationReview(value: unknown, organizationId: string, entry: BankPaymentMatches['entry'], allocations: BankAllocationInput[]): BankReceiptAllocationReview {
  if (!record(value) || value.kind !== 'RECEIPT_ALLOCATION' || value.schemaVersion !== 1 || value.organizationId !== organizationId || value.entryId !== entry.id
    || value.sourceSha256 !== entry.sourceSha256 || value.bankAmount !== entry.amount || !money(entry.amount) || entry.amount.startsWith('-') || value.paymentDate !== entry.bookingDate
    || typeof value.checkedAt !== 'string' || !Number.isFinite(Date.parse(value.checkedAt)) || typeof value.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(value.fingerprint)
    || value.writesPerformed !== false || typeof value.bookAvailable !== 'boolean' || !aggregate(value.totalAllocatedAmount) || !aggregate(value.differenceAmount)
    || !nonnegativeMoney(value.bankRemainingAmount) || cents(value.bankRemainingAmount) <= 0n || cents(value.bankRemainingAmount) > cents(entry.amount)
    || (value.bankRemainingAmount === entry.amount ? value.activeCustomerId !== null : !text(value.activeCustomerId))
    || (value.draftRevision !== null && (typeof value.draftRevision !== 'number' || !Number.isInteger(value.draftRevision) || value.draftRevision < 1 || value.draftRevision > 2_147_483_647))
    || !Array.isArray(value.rows) || value.rows.length !== allocations.length || value.rows.length < 1 || value.rows.length > 20) return invalid();
  let total = 0n;
  const ids = new Set<string>(), customers = new Set<string>();
  for (const [index, row] of value.rows.entries()) {
    const requested = allocations[index];
    if (!record(row) || row.invoiceNumber !== requested.invoiceNumber.trim() || row.amount !== requested.amount || !nonnegativeMoney(row.amount) || cents(row.amount) <= 0n
      || !text(row.invoiceId) || ids.has(row.invoiceId) || !text(row.customerId) || !text(row.customerName, 300, 0) || typeof row.currency !== 'string' || !/^[A-Z]{3}$/.test(row.currency)
      || !nonnegativeMoney(row.outstandingAmount) || ![null, 'existing_receipt', 'near_date_receipt', 'invoice_already_allocated', 'invoice_not_recordable', 'date_before_invoice', 'exceeds_balance'].includes(row.blockedReason as null)
      || row.canRecord !== (row.blockedReason === null)) return invalid();
    if (row.canRecord ? row.currency !== 'EUR' || !nonnegativeMoney(row.outstandingAfterAmount) || cents(row.outstandingAmount) - cents(row.amount) !== cents(row.outstandingAfterAmount) : row.outstandingAfterAmount !== null) return invalid();
    total += cents(row.amount); ids.add(row.invoiceId); customers.add(row.customerId);
  }
  if (typeof value.activeCustomerId === 'string') customers.add(value.activeCustomerId);
  const difference = cents(value.bankRemainingAmount) - total;
  const eligible = value.rows.every(row => row.canRecord === true);
  const blocked = customers.size !== 1 ? 'different_customers' : !eligible ? 'invoice_blocked' : difference !== 0n ? 'amount_mismatch'
    : value.rows.length === 1 && value.activeCustomerId === null ? 'single_invoice' : null;
  const canSaveDraft = customers.size === 1 && eligible && (difference > 0n || blocked === null);
  if (cents(value.totalAllocatedAmount) !== total || cents(value.differenceAmount) !== difference || value.blockedReason !== blocked
    || value.ready !== (blocked === null) || value.canSaveDraft !== canSaveDraft) return invalid();
  const partial = value.activeCustomerId !== null || difference > 0n;
  if (value.bookingMode !== null && (!canSaveDraft || value.bookingMode !== (partial ? 'PARTIAL' : 'FULL')) || value.bookAvailable !== (value.bookingMode !== null)) return invalid();
  return value as unknown as BankReceiptAllocationReview;
}

export async function checkBankReceiptAllocation(organizationId: string, entry: BankPaymentMatches['entry'], allocations: BankAllocationInput[]) {
  const response = await apiClient.post<{ data: unknown }>(path(entry.id) + '/allocation-review', { allocations, expectedSourceSha256: entry.sourceSha256, confirmation: 'CHECK_BANK_RECEIPT_ALLOCATION' }, { retries: 0 });
  return validateBankReceiptAllocationReview(response.data, organizationId, entry, allocations);
}

export interface BankReceiptAllocationDraft {
  organizationId: string; entryId: string; sourceSha256: string; revision: number; updatedAt: string; allocations: BankAllocationInput[];
}

function validateReceiptAllocationDraft(value: unknown, organizationId: string, entry: BankPaymentMatches['entry']): BankReceiptAllocationDraft {
  if (!record(value) || value.organizationId !== organizationId || value.entryId !== entry.id || value.sourceSha256 !== entry.sourceSha256
    || typeof value.revision !== 'number' || !Number.isInteger(value.revision) || value.revision < 1 || value.revision > 2_147_483_647
    || typeof value.updatedAt !== 'string' || !Number.isFinite(Date.parse(value.updatedAt)) || !Array.isArray(value.allocations) || !value.allocations.length || value.allocations.length > 20) return invalid();
  let total = 0n;
  const invoiceNumbers = new Set<string>();
  for (const row of value.allocations) {
    if (!record(row) || !text(row.invoiceNumber) || row.invoiceNumber.trim() !== row.invoiceNumber || !money(row.amount) || cents(row.amount) <= 0n) return invalid();
    total += cents(row.amount);
    invoiceNumbers.add(row.invoiceNumber.toUpperCase());
  }
  if (!money(entry.amount) || total > cents(entry.amount) || (total === cents(entry.amount) && value.allocations.length === 1) || invoiceNumbers.size !== value.allocations.length) return invalid();
  return value as unknown as BankReceiptAllocationDraft;
}

export async function getBankReceiptAllocationDraft(organizationId: string, entry: BankPaymentMatches['entry']) {
  const response = await apiClient.get<{ data: unknown }>(path(entry.id) + '/allocation-draft', { retries: 0 });
  return response.data === null ? null : validateReceiptAllocationDraft(response.data, organizationId, entry);
}

export async function saveBankReceiptAllocationDraft(organizationId: string, entry: BankPaymentMatches['entry'], preview: BankReceiptAllocationReview, expectedRevision: number | null) {
  const allocations = preview.rows.map(({ invoiceNumber, amount }) => ({ invoiceNumber, amount }));
  if (!preview.canSaveDraft || preview.organizationId !== organizationId || preview.entryId !== entry.id || preview.sourceSha256 !== entry.sourceSha256 || preview.draftRevision !== expectedRevision) return invalid();
  const response = await apiClient.put<{ data: unknown }>(path(entry.id) + '/allocation-draft', { allocations, expectedRevision, expectedFingerprint: preview.fingerprint,
    expectedSourceSha256: entry.sourceSha256, confirmation: 'SAVE_BANK_RECEIPT_ALLOCATION_DRAFT' }, { retries: 0 });
  const draft = validateReceiptAllocationDraft(response.data, organizationId, entry);
  if (draft.revision !== (expectedRevision ?? 0) + 1 || draft.allocations.length !== allocations.length
    || draft.allocations.some((row, index) => row.invoiceNumber !== allocations[index].invoiceNumber || row.amount !== allocations[index].amount)) return invalid();
  return draft;
}
function validateAllocations(value:unknown,activeId:unknown,entry:Record<string,unknown>,available:boolean,rowId:'refundId'|'paymentId'):(BankRefundAllocation|BankReceiptAllocation)[]{
  if(value===undefined&&activeId===undefined)return [];
  if(!available||!Array.isArray(value)||value.length>50||!(activeId===null||text(activeId))||!money(entry.amount))return invalid();
  const bankAmount=rowId==='refundId'?-cents(entry.amount):cents(entry.amount);
  const ids=new Set<string>(),payments=new Set<string>(),timestamp=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v)),hash=(v:unknown)=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
  for(const group of value){
    if(!record(group)||!text(group.id)||ids.has(group.id)||!hash(group.fingerprint)||group.sourceSha256!==entry.sourceSha256||!text(group.reason,1000,5)||!text(group.recordedBy)||!timestamp(group.createdAt)||!money(group.totalAmount)||group.totalAmount.startsWith('-')||typeof group.reversed!=='boolean'||!Array.isArray(group.rows)||!group.rows.length||group.rows.length>20)return invalid();
    const groupTotal = cents(group.totalAmount);
    if (rowId === 'refundId' ? groupTotal !== bankAmount || group.rows.length < 2 : groupTotal > bankAmount || groupTotal === bankAmount && group.rows.length === 1) return invalid();
    ids.add(group.id);let sum=0n;const invoices=new Set<string>();
    for(const row of group.rows){if(!record(row)||!text(row.invoiceId)||invoices.has(row.invoiceId)||!text(row.invoiceNumber)||!text(row.customerName,300,0)||!text(row[rowId])||payments.has(row[rowId])||!money(row.amount)||row.amount.startsWith('-')||rowId==='paymentId'&&row.customerId!==undefined&&!text(row.customerId))return invalid();invoices.add(row.invoiceId);payments.add(row[rowId]);sum+=cents(row.amount);}
    if(sum!==cents(group.totalAmount))return invalid();
    if(group.reversed){const r=group.reversal;if(!record(r)||!text(r.id)||ids.has(r.id)||!text(r.reason,1000,5)||!text(r.recordedBy)||!timestamp(r.createdAt))return invalid();ids.add(r.id);}else if(group.reversal!==null)return invalid();
  }
  const active=value.filter(group=>!group.reversed);if(rowId==='refundId'&&active.length>1||activeId!==(active[0]?.id??null))return invalid();
  return value as (BankRefundAllocation|BankReceiptAllocation)[];
}
export type BankRefundAllocationOperation={kind:'BOOK';allocations:BankAllocationInput[];expectedSourceSha256:string;expectedFingerprint:string;reason:string;idempotencyKey:string;partial?:true}|{kind:'REVERSAL';allocationId:string;expectedFingerprint:string;reason:string;idempotencyKey:string};
export interface BankRefundAllocationResult {data:BankPaymentMatches;allocationId:string;replayed:boolean}
export const writeBankRefundAllocation = (organizationId:string,entry:BankPaymentMatches['entry'],operation:BankRefundAllocationOperation) => writeBankAllocation(organizationId, entry, operation, false);
export const writeBankReceiptAllocation = (organizationId:string,entry:BankPaymentMatches['entry'],operation:BankRefundAllocationOperation) => writeBankAllocation(organizationId, entry, operation, true);
async function writeBankAllocation(organizationId:string,entry:BankPaymentMatches['entry'],operation:BankRefundAllocationOperation,receiptMode:boolean):Promise<BankRefundAllocationResult>{
  const groupType=receiptMode?'RECEIPT':'REFUND';
  const common={reason:operation.reason,idempotencyKey:operation.idempotencyKey,expectedFingerprint:operation.expectedFingerprint};
  if (!receiptMode && operation.kind==='BOOK' && operation.partial) return invalid();
  const body=operation.kind==='BOOK'?{...common,allocations:operation.allocations,expectedSourceSha256:operation.expectedSourceSha256,
    confirmation:operation.partial?'BOOK_BANK_RECEIPT_PARTIAL_ALLOCATION':`BOOK_BANK_${groupType}_ALLOCATION`}:{...common,confirmation:`REVERSE_BANK_${groupType}_ALLOCATION`};
  const endpoint=(receiptMode?path(entry.id):refundPath(entry.id))+'/allocations'+(operation.kind==='REVERSAL'?`/${encodeURIComponent(operation.allocationId)}/reversals`:'');
  const result=await apiClient.post<{data:unknown;allocationId:unknown;replayed:unknown}>(endpoint,body,{retries:0});
  if(typeof result.replayed!=='boolean'||!text(result.allocationId))return invalid();
  const data=validateBankPaymentMatches(result.data,organizationId,entry.id,!receiptMode);
  if(data.entry.sourceSha256!==entry.sourceSha256||data.entry.amount!==entry.amount||data.entry.bookingDate!==entry.bookingDate)return invalid();
  const groups=receiptMode?data.receiptAllocations:data.allocations;
  const activeId=receiptMode?data.activeReceiptAllocationId:data.activeAllocationId;
  const group=groups?.find(row=>operation.kind==='BOOK'?row.id===result.allocationId:row.id===operation.allocationId&&row.reversal?.id===result.allocationId);
  if(!group||group.fingerprint!==operation.expectedFingerprint)return invalid();
  if(receiptMode && operation.kind==='BOOK' && (operation.partial ? group.totalAmount===entry.amount : group.totalAmount!==entry.amount))return invalid();
  if(operation.kind==='BOOK'?(group.reason!==operation.reason||group.rows.length!==operation.allocations.length||group.rows.some(row=>!operation.allocations.some(item=>item.invoiceNumber===row.invoiceNumber&&item.amount===row.amount))||!result.replayed&&(group.reversed||!receiptMode&&activeId!==group.id)):!group.reversed||group.reversal?.reason!==operation.reason)return invalid();
  return {data,allocationId:result.allocationId,replayed:result.replayed};
}
