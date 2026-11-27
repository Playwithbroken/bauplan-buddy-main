import { Prisma } from '@bauplan/database';
import { BankStatementError, sha256 } from './bankStatement';
import { bankDateDistance, bankDateReviewDays, bankMatchIdValid } from './bankPaymentMatching';
import { presentPayments } from './invoicePayments';
import {refundPilotEnabled} from './invoicePayments';
export const bankRefundCreationEnabled=()=>process.env.BANK_REFUND_CREATION_PILOT_ENABLED==='true'&&refundPilotEnabled();
export const bankRefundAllocationReviewEnabled=()=>process.env.BANK_REFUND_ALLOCATION_REVIEW_PILOT_ENABLED==='true';
export const bankReceiptAllocationReviewEnabled=()=>process.env.BANK_RECEIPT_ALLOCATION_REVIEW_PILOT_ENABLED==='true';
export const bankReceiptAllocationBookingEnabled=()=>process.env.BANK_RECEIPT_ALLOCATION_BOOKING_PILOT_ENABLED==='true'&&bankReceiptAllocationReviewEnabled();
export const bankReceiptPartialBookingEnabled=()=>process.env.BANK_RECEIPT_PARTIAL_BOOKING_PILOT_ENABLED==='true'&&bankReceiptAllocationBookingEnabled();
export const bankRefundAllocationBookingEnabled=()=>process.env.BANK_REFUND_ALLOCATION_BOOKING_PILOT_ENABLED==='true'&&bankRefundAllocationReviewEnabled()&&bankRefundCreationEnabled();
export const parseBankRefundAllocationBooking = (body: unknown, reversal = false) => parseBankAllocationBooking(body, 'refund', reversal);
export const parseBankReceiptAllocationBooking = (body: unknown, reversal = false) => parseBankAllocationBooking(body, 'receipt', reversal);
function parseBankAllocationBooking(body:unknown,kind:'receipt'|'refund',reversal:boolean){
  const invalid = `bank_${kind}_allocation_input_invalid`;
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BankStatementError(invalid);
  const value=body as Record<string,unknown>,allowed=['reason','idempotencyKey','expectedFingerprint','confirmation',...(reversal?[]:['allocations','expectedSourceSha256'])];
  const partial = kind==='receipt' && !reversal && value.confirmation==='BOOK_BANK_RECEIPT_PARTIAL_ALLOCATION';
  if(Object.keys(value).some(key=>!allowed.includes(key))||typeof value.reason!=='string'||value.reason.trim().length<5||value.reason.length>1000||/[\x00-\x1f\x7f]/.test(value.reason)||typeof value.idempotencyKey!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(value.idempotencyKey)||typeof value.expectedFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(value.expectedFingerprint)||(!partial&&value.confirmation!==`${reversal?'REVERSE':'BOOK'}_BANK_${kind.toUpperCase()}_ALLOCATION`))throw new BankStatementError(invalid);
  const common={reason:value.reason.trim(),idempotencyKey:value.idempotencyKey,expectedFingerprint:value.expectedFingerprint};
  return {...common,...(!reversal?parseBankAllocationReview({allocations:value.allocations,expectedSourceSha256:value.expectedSourceSha256,confirmation:`CHECK_BANK_${kind.toUpperCase()}_ALLOCATION`},kind,partial?1:2):{allocations:[] as {invoiceNumber:string;amount:string}[],expectedSourceSha256:''}), ...(partial ? { partial: true as const } : {})};
}
export const bankRefundAllocationRequestHash=(entryId:string,reversalOfId:string|null,input:ReturnType<typeof parseBankRefundAllocationBooking>)=>sha256(JSON.stringify({action:'BANK_REFUND_ALLOCATION',entryId,reversalOfId,...input}));
export const bankReceiptAllocationRequestHash=(entryId:string,reversalOfId:string|null,input:ReturnType<typeof parseBankReceiptAllocationBooking>)=>sha256(JSON.stringify({action:'BANK_RECEIPT_ALLOCATION',entryId,reversalOfId,...input}));
export const parseBankRefundAllocationReview = (body: unknown) => parseBankAllocationReview(body, 'refund');
export const parseBankReceiptAllocationReview = (body: unknown) => parseBankAllocationReview(body, 'receipt', 1);
function parseBankAllocationReview(body:unknown, kind: 'receipt' | 'refund', minimumRows = 2){
  const invalid = `bank_${kind}_allocation_input_invalid`;
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BankStatementError(invalid);
  const row=body as Record<string,unknown>;
  if(Object.keys(row).some(key=>!['allocations','expectedSourceSha256','confirmation'].includes(key))||row.confirmation!==`CHECK_BANK_${kind.toUpperCase()}_ALLOCATION`||typeof row.expectedSourceSha256!=='string'||!/^[a-f0-9]{64}$/.test(row.expectedSourceSha256)||!Array.isArray(row.allocations)||row.allocations.length<minimumRows||row.allocations.length>20)throw new BankStatementError(invalid);
  const allocations=row.allocations.map(value=>{
    if(!value||typeof value!=='object'||Array.isArray(value))throw new BankStatementError(invalid);
    const entry=value as Record<string,unknown>;
    if(Object.keys(entry).some(key=>!['invoiceNumber','amount'].includes(key))||typeof entry.invoiceNumber!=='string'||!entry.invoiceNumber.trim()||entry.invoiceNumber.length>128||/[\x00-\x1f\x7f]/.test(entry.invoiceNumber)||typeof entry.amount!=='string'||!/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(entry.amount)||!new Prisma.Decimal(entry.amount).gt(0))throw new BankStatementError(invalid);
    return {invoiceNumber:entry.invoiceNumber.trim(),amount:entry.amount};
  });
  if(new Set(allocations.map(entry=>entry.invoiceNumber.toUpperCase())).size!==allocations.length)throw new BankStatementError(invalid);
  return {allocations,expectedSourceSha256:row.expectedSourceSha256};
}

export function parseBankReceiptAllocationDraft(body: unknown) {
  const invalid = 'bank_receipt_allocation_draft_invalid';
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BankStatementError(invalid);
  const row = body as Record<string, unknown>;
  const { expectedRevision, expectedFingerprint } = row;
  if (Object.keys(row).some(key => !['allocations', 'expectedSourceSha256', 'expectedRevision', 'expectedFingerprint', 'confirmation'].includes(key))
    || row.confirmation !== 'SAVE_BANK_RECEIPT_ALLOCATION_DRAFT' || typeof expectedFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(expectedFingerprint)
    || (expectedRevision !== null && (typeof expectedRevision !== 'number' || !Number.isInteger(expectedRevision) || expectedRevision < 1 || expectedRevision >= 2_147_483_647))) throw new BankStatementError(invalid);
  return { ...parseBankReceiptAllocationReview({ allocations: row.allocations, expectedSourceSha256: row.expectedSourceSha256, confirmation: 'CHECK_BANK_RECEIPT_ALLOCATION' }),
    expectedRevision: typeof expectedRevision === 'number' ? expectedRevision : null, expectedFingerprint };
}
export function reviewBankRefundAllocation(input:{organizationId:string;entryId:string;sourceSha256:string;bankHistoryHash:string;bankAmount:string;paymentDate:string;checkedAt:Date;rows:{invoiceId:string;invoiceNumber:string;customerId:string;customerName:string;status:string;currency:string;bookingDate:string|null;amount:string;summary:ReturnType<typeof presentPayments>;ledgerHash:string}[]},bookingEnabled=false){
  if(!new Prisma.Decimal(input.bankAmount).lt(0)||input.rows.length<2||input.rows.length>20||new Set(input.rows.map(row=>row.invoiceId)).size!==input.rows.length||input.rows.some(row=>!/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(row.amount)||!new Prisma.Decimal(row.amount).gt(0)))throw new BankStatementError('bank_refund_allocation_input_invalid');
  const total=input.rows.reduce((sum,row)=>sum.plus(row.amount),new Prisma.Decimal(0));
  const difference=new Prisma.Decimal(input.bankAmount).negated().minus(total);
  const rows=input.rows.map(row=>{
    const eligibility=bankRefundCreationEligibility(row.summary,row.bookingDate,{amount:new Prisma.Decimal(row.amount).negated().toFixed(2),bookingDate:input.paymentDate},true);
    return {invoiceId:row.invoiceId,invoiceNumber:row.invoiceNumber,customerId:row.customerId,customerName:row.customerName,status:row.status,currency:row.currency,bookingDate:row.bookingDate,amount:row.amount,originalAmount:row.summary.refunds?.originalAmount??'0.00',outstandingAmount:row.summary.refunds?.outstandingAmount??'0.00',...eligibility};
  });
  const blockedReason=!difference.eq(0)?'amount_mismatch':new Set(rows.map(row=>row.customerId)).size!==1?'different_customers':rows.some(row=>!row.canRecord)?'invoice_blocked':null;
  const fingerprint=sha256(JSON.stringify({policy:'BANK_REFUND_ALLOCATION_REVIEW_V1',organizationId:input.organizationId,entryId:input.entryId,sourceSha256:input.sourceSha256,bankHistoryHash:input.bankHistoryHash,bankAmount:input.bankAmount,paymentDate:input.paymentDate,rows:input.rows.map(row=>({invoiceId:row.invoiceId,amount:row.amount,ledgerHash:row.ledgerHash})),result:rows}));
  return {schemaVersion:1,organizationId:input.organizationId,entryId:input.entryId,sourceSha256:input.sourceSha256,bankAmount:input.bankAmount,paymentDate:input.paymentDate,checkedAt:input.checkedAt.toISOString(),fingerprint,writesPerformed:false,bookAvailable:bookingEnabled&&blockedReason===null,totalAllocatedAmount:total.toFixed(2),differenceAmount:difference.toFixed(2),ready:blockedReason===null,blockedReason,rows};
}
export function parseBankRefundCreationInput(body:unknown){
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BankStatementError('bank_refund_input_invalid');
  const row=body as Record<string,unknown>;
  if('expectedBalanceAmount' in row||'reviewedNearDateFingerprint' in row||row.confirmation!=='RECORD_AND_LINK_BANK_REFUND')throw new BankStatementError('bank_refund_input_invalid');
  const {expectedOutstandingAmount,...fields}=row;
  try{
    const parsed=parseBankReceiptInput({...fields,expectedBalanceAmount:expectedOutstandingAmount,confirmation:'RECORD_AND_LINK_BANK_RECEIPT'});
    const {expectedBalanceAmount,...rest}=parsed;
    return {...rest,expectedOutstandingAmount:expectedBalanceAmount};
  }catch{throw new BankStatementError('bank_refund_input_invalid');}
}
export const bankRefundCreationRequestHash=(entryId:string,input:ReturnType<typeof parseBankRefundCreationInput>)=>sha256(JSON.stringify({action:'record-and-link-bank-refund',entryId,...input}));
export function bankRefundCreationEligibility(summary:ReturnType<typeof presentPayments>,bookingDate:string|null,entry:{amount:string;bookingDate:string},bankAvailable:boolean){
  const amount=new Prisma.Decimal(entry.amount).negated(),refunds=summary.refunds;
  const existingRefundCount=refunds?.entries.filter(row=>row.kind==='REFUND'&&!row.reversed&&row.method==='BANK_TRANSFER'&&row.amount===amount.toFixed(2)&&row.paymentDate===entry.bookingDate).length??0;
  const blockedReason=!bankAvailable||amount.lte(0)?'bank_unavailable':existingRefundCount?'existing_refund':!bookingDate||!refunds?.canRecord?'invoice_not_refundable':entry.bookingDate<bookingDate?'date_before_cancellation':amount.gt(refunds.outstandingAmount)?'exceeds_credit':null;
  return {existingRefundCount,blockedReason,canRecord:blockedReason===null,outstandingAfterAmount:blockedReason===null?new Prisma.Decimal(refunds!.outstandingAmount).minus(amount).toFixed(2):null};
}
export function parseBankReceiptInput(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BankStatementError('bank_receipt_input_invalid');
  const row = body as Record<string, unknown>;
  if (Object.keys(row).some(key => !['invoiceId', 'reason', 'idempotencyKey', 'confirmation', 'expectedBalanceAmount', 'expectedSourceSha256', 'reviewedNearDateFingerprint'].includes(key)) || !bankMatchIdValid(row.invoiceId)
    || typeof row.reason !== 'string' || row.reason.trim().length < 5 || row.reason.length > 1000 || /[\x00-\x1f\x7f]/.test(row.reason)
    || typeof row.idempotencyKey !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(row.idempotencyKey) || row.confirmation !== 'RECORD_AND_LINK_BANK_RECEIPT'
    || typeof row.expectedBalanceAmount !== 'string' || !/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(row.expectedBalanceAmount) || !new Prisma.Decimal(row.expectedBalanceAmount).gt(0)
    || typeof row.expectedSourceSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(row.expectedSourceSha256)
    || (row.reviewedNearDateFingerprint !== undefined && (typeof row.reviewedNearDateFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(row.reviewedNearDateFingerprint)))) throw new BankStatementError('bank_receipt_input_invalid');
  return { invoiceId: row.invoiceId, reason: row.reason.trim(), idempotencyKey: row.idempotencyKey, expectedBalanceAmount: row.expectedBalanceAmount, expectedSourceSha256: row.expectedSourceSha256, reviewedNearDateFingerprint: row.reviewedNearDateFingerprint };
}
export const bankReceiptRequestHash = (entryId: string, input: ReturnType<typeof parseBankReceiptInput>) => sha256(JSON.stringify({ action: 'record-and-link-bank-receipt', entryId, ...input }));

export function reviewNearDateReceipts(summary: ReturnType<typeof presentPayments>, entry: { id: string; sourceSha256: string; amount: string; bookingDate: string }) {
  const receipts = summary.entries.filter(row => {
    if (row.kind !== 'RECEIPT' || row.reversed || row.method !== 'BANK_TRANSFER' || row.amount !== entry.amount) return false;
    const days = bankDateDistance(row.paymentDate, entry.bookingDate);
    return days >= 1 && days <= bankDateReviewDays;
  }).map(row => ({ id: row.id, paymentDate: row.paymentDate, reference: row.reference }));
  if (!receipts.length) return null;
  const fingerprint = sha256(JSON.stringify({ policy: 'BANK_RECEIPT_NEAR_DATE_V1', invoiceId: summary.invoiceId, entryId: entry.id, sourceSha256: entry.sourceSha256, amount: entry.amount, bookingDate: entry.bookingDate, receipts }));
  return { fingerprint, receipts };
}

export function bankReceiptEligibility(summary: ReturnType<typeof presentPayments>, issueDate: string, entry: { amount: string; bookingDate: string }, bankAvailable: boolean) {
  const existingReceiptCount = summary.entries.filter(row => row.kind === 'RECEIPT' && !row.reversed && row.method === 'BANK_TRANSFER' && row.amount === entry.amount && row.paymentDate === entry.bookingDate).length;
  const blockedReason = !bankAvailable ? 'bank_unavailable' : existingReceiptCount ? 'existing_receipt' : !summary.canRecord ? 'invoice_not_recordable' : entry.bookingDate < issueDate ? 'date_before_invoice' : new Prisma.Decimal(entry.amount).gt(summary.balanceAmount) ? 'exceeds_balance' : null;
  return { existingReceiptCount, blockedReason, canRecord: blockedReason === null, balanceAfterAmount: blockedReason === null ? new Prisma.Decimal(summary.balanceAmount).minus(entry.amount).toFixed(2) : null };
}

export function reviewBankReceiptAllocation(input: {
  organizationId: string; entryId: string; sourceSha256: string; bankHistoryHash: string; bankAmount: string; paymentDate: string; checkedAt: Date;
  bankRemainingAmount?: string; activeRows?: { invoiceId: string; customerId: string }[];
  rows: { summary: ReturnType<typeof presentPayments>; customerId: string; customerName: string; issueDate: string; amount: string; ledgerHash: string }[];
}, bookingEnabled = false, partialBookingEnabled = false) {
  const bankRemainingAmount = input.bankRemainingAmount ?? input.bankAmount;
  const activeRows = input.activeRows ?? [];
  const total = input.rows.reduce((sum, row) => sum.plus(row.amount), new Prisma.Decimal(0));
  const difference = new Prisma.Decimal(bankRemainingAmount).minus(total);
  const rows = input.rows.map(({ summary, customerId, customerName, issueDate, amount }) => {
    const entry = { id: input.entryId, sourceSha256: input.sourceSha256, amount, bookingDate: input.paymentDate };
    const eligibility = bankReceiptEligibility(summary, issueDate, entry, true);
    const possibleDuplicate = eligibility.canRecord && Boolean(reviewNearDateReceipts(summary, entry));
    const blockedReason = activeRows.some(row => row.invoiceId === summary.invoiceId) ? 'invoice_already_allocated' as const
      : possibleDuplicate ? 'near_date_receipt' as const : eligibility.blockedReason;
    return { invoiceId: summary.invoiceId, invoiceNumber: summary.number, customerId, customerName, currency: summary.currency,
      amount, outstandingAmount: summary.balanceAmount, outstandingAfterAmount: blockedReason === null ? eligibility.balanceAfterAmount : null,
      blockedReason, canRecord: blockedReason === null };
  });
  const activeCustomerId = activeRows[0]?.customerId ?? null;
  const sameCustomer = new Set([...activeRows, ...rows].map(row => row.customerId)).size === 1;
  const eligible = rows.every(row => row.canRecord);
  const blockedReason = !sameCustomer ? 'different_customers' : !eligible ? 'invoice_blocked' : !difference.eq(0) ? 'amount_mismatch'
    : rows.length === 1 && !activeRows.length ? 'single_invoice' : null;
  const canSaveDraft = sameCustomer && eligible && (difference.gt(0) || blockedReason === null);
  const partial = activeRows.length > 0 || difference.gt(0);
  const bookingMode = canSaveDraft && bookingEnabled && (!partial || partialBookingEnabled) ? (partial ? 'PARTIAL' : 'FULL') as 'PARTIAL' | 'FULL' : null;
  const fingerprint = sha256(JSON.stringify({ policy: 'BANK_RECEIPT_ALLOCATION_REVIEW_V1', organizationId: input.organizationId, entryId: input.entryId,
    sourceSha256: input.sourceSha256, bankHistoryHash: input.bankHistoryHash, bankAmount: input.bankAmount, bankRemainingAmount, activeCustomerId, paymentDate: input.paymentDate,
    ledgerHashes: input.rows.map(row => row.ledgerHash), rows }));
  return { schemaVersion: 1, kind: 'RECEIPT_ALLOCATION' as const, organizationId: input.organizationId, entryId: input.entryId, sourceSha256: input.sourceSha256,
    bankAmount: input.bankAmount, bankRemainingAmount, activeCustomerId, paymentDate: input.paymentDate, checkedAt: input.checkedAt.toISOString(), fingerprint, writesPerformed: false as const, bookAvailable: bookingMode !== null, bookingMode,
    totalAllocatedAmount: total.toFixed(2), differenceAmount: difference.toFixed(2), ready: blockedReason === null, blockedReason, canSaveDraft, rows };
}
