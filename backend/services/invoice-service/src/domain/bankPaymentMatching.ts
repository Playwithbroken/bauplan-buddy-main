import { BankStatementError, sha256 } from './bankStatement';
export const bankMatchLinkLimit = 100;
export const bankMatchEventLimit = 200;
export const bankCandidateLimit = 50;
export const bankDateReviewDays = 7;
export const bankDayMs = 86_400_000;
export const bankReceiptDateMatchEnabled = () => process.env.BANK_RECEIPT_DATE_MATCH_PILOT_ENABLED === 'true';
export const bankDateDistance = (a: string, b: string) => Math.abs(Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / bankDayMs;
export const bankMatchIdValid = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
export function parseBankMatchInput(body: unknown, unlink: boolean) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BankStatementError('bank_match_input_invalid');
  const row = body as Record<string, unknown>; const allowed = ['reason', 'confirmation', 'idempotencyKey', ...(unlink ? [] : ['invoiceId', 'paymentId', 'reviewedPaymentDate'])];
  if (Object.keys(row).some(key => !allowed.includes(key)) || typeof row.reason !== 'string' || row.reason.trim().length < 5 || row.reason.trim().length > 1000 || /[\x00-\x1f\x7f]/.test(row.reason)
    || typeof row.idempotencyKey !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(row.idempotencyKey) || row.confirmation !== (unlink ? 'UNLINK_BANK_RECEIPT' : 'LINK_EXISTING_BANK_RECEIPT')
    || (!unlink && (!bankMatchIdValid(row.invoiceId) || !bankMatchIdValid(row.paymentId)))) throw new BankStatementError('bank_match_input_invalid');
  const reviewedPaymentDate = row.reviewedPaymentDate;
  if (reviewedPaymentDate !== undefined) {
    if (typeof reviewedPaymentDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(reviewedPaymentDate)) throw new BankStatementError('bank_match_input_invalid');
    const parsed = new Date(reviewedPaymentDate + 'T00:00:00Z');
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== reviewedPaymentDate) throw new BankStatementError('bank_match_input_invalid');
  }
  return { reason: row.reason.trim(), idempotencyKey: row.idempotencyKey, invoiceId: unlink ? null : row.invoiceId as string, paymentId: unlink ? null : row.paymentId as string, reviewedPaymentDate };
}
export const bankMatchRequestHash = (entryId: string, reversalId: string | null, input: ReturnType<typeof parseBankMatchInput>) => sha256(JSON.stringify({ entryId, reversalId, ...input }));
export const bankRefundMatchEnabled=()=>process.env.BANK_REFUND_MATCH_PILOT_ENABLED==='true';
export function parseBankRefundMatchInput(body:unknown,unlink:boolean){
  if(!body||typeof body!=='object'||Array.isArray(body))throw new BankStatementError('bank_match_input_invalid');
  const row=body as Record<string,unknown>;
  if('paymentId' in row||'reviewedPaymentDate' in row||row.confirmation!==(unlink?'UNLINK_BANK_REFUND':'LINK_EXISTING_BANK_REFUND'))throw new BankStatementError('bank_match_input_invalid');
  const {refundId,...fields}=row;
  if(unlink&&'refundId' in row)throw new BankStatementError('bank_match_input_invalid');
  return parseBankMatchInput({...fields,...(!unlink?{paymentId:refundId}:{}),confirmation:unlink?'UNLINK_BANK_RECEIPT':'LINK_EXISTING_BANK_RECEIPT'},unlink);
}
export const bankRefundMatchRequestHash=(entryId:string,reversalId:string|null,input:ReturnType<typeof parseBankRefundMatchInput>)=>sha256(JSON.stringify({type:'EXISTING_REFUND',entryId,reversalId,...input}));
export type MatchEvent = { id: string; kind: string; entryId: string; invoiceId: string; paymentId: string; invoiceNumber: string; customerName: string; paymentReference: string; reason: string; reversalOfId: string | null; recordedBy: string; createdAt: Date };
export function inspectBankMatches(events: MatchEvent[]) {
  if (events.length > bankMatchEventLimit || new Set(events.map(row => row.id)).size !== events.length) throw new BankStatementError('bank_match_history_invalid', 503);
  const reversed = new Set<string>(); const links = events.filter(row => row.kind === 'LINK');
  for (const event of events) {
    if (event.kind === 'LINK' && event.reversalOfId === null) continue;
    if (event.kind !== 'UNLINK' || !event.reversalOfId || reversed.has(event.reversalOfId)) throw new BankStatementError('bank_match_history_invalid', 503);
    const original = links.find(row => row.id === event.reversalOfId);
    if (!original || original.entryId !== event.entryId || original.invoiceId !== event.invoiceId || original.paymentId !== event.paymentId || original.invoiceNumber !== event.invoiceNumber || original.customerName !== event.customerName || original.paymentReference !== event.paymentReference) throw new BankStatementError('bank_match_history_invalid', 503);
    reversed.add(original.id);
  }
  const active = links.filter(row => !reversed.has(row.id));
  if (active.length > 1 || links.length > bankMatchLinkLimit) throw new BankStatementError('bank_match_history_invalid', 503);
  return { active: active[0] ?? null, reversed, canAdd: links.length < bankMatchLinkLimit && events.length < bankMatchEventLimit };
}
