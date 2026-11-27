import { apiClient } from '@/services/apiClient';
import { isSupplierDiscountTerms, matchesDiscountReview, type SupplierDiscountReview, type SupplierDiscountTerms } from './supplierBankReviewApi';

export interface CamtDetailScope {
  organizationId: string;
  entryId: string;
  detailNumber: number;
  contentSha256: string;
  documentType: 'CUSTOMER' | 'SUPPLIER';
}
export interface CamtDetailCandidate {
  id: string;
  invoiceNumber: string;
  partyName: string;
  date: string;
  amount: string;
  sha256: string;
  referenceInPurpose: boolean;
  nameMatches: boolean;
}
interface CamtDetailEvent {
  id: string;
  revision: number;
  kind: 'LINK' | 'UNLINK';
  documentId: string;
  invoiceNumber: string;
  partyName: string;
  reason: string;
  recordedBy: string;
  createdAt: string;
}
export interface CamtDetailReview extends CamtDetailScope {
  schemaVersion: 1;
  revision: number;
  candidates: CamtDetailCandidate[];
  candidatesTruncated: boolean;
  history: CamtDetailEvent[];
  receiptReview?: CamtReceiptReview;
  supplierReview?: CamtSupplierPaymentReview;
}
interface CamtReceiptReview {
  linkId: string;
  invoiceId: string;
  amount: string;
  bookingDate: string;
  balanceAmount: string;
  balanceAfterAmount: string | null;
  blockedReason: 'already_recorded' | 'near_date_receipt' | 'existing_receipt' | 'invoice_not_recordable' | 'date_before_invoice' | 'exceeds_balance' | null;
  fingerprint: string | null;
  activePaymentId: string | null;
  canReverse: boolean;
}
interface CamtSupplierPaymentReview {
  linkId: string;
  invoiceId: string;
  amount: string;
  bookingId: string;
  bookingDate: string;
  payableAmount: string | null;
  openAmount?: string | null;
  openAfterAmount?: string | null;
  discount?: SupplierDiscountReview | null;
  bookedDiscountAmount?: string | null;
  blockedReason: 'already_recorded' | 'admin_required' | 'invoice_not_recordable' | 'missing_evidence' | 'recipient_mismatch' | 'amount_mismatch' | 'invalid_date' | 'procurement_not_active' | 'discount_not_applicable' | null;
  fingerprint: string | null;
  activePaymentId: string | null;
  activeAllocationId?: string | null;
  canReverse: boolean;
}
export type CamtDetailDecision =
  | { confirmation: 'LINK_CAMT_DETAIL'; documentId: string; expectedTargetSha256: string; reason: string }
  | { confirmation: 'UNLINK_CAMT_DETAIL'; reason: string };

const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, max: number, min = 1) => typeof value === 'string' && value.trim().length >= min && value.length <= max
  && Array.from(value).every(character => character.charCodeAt(0) > 31 && character.charCodeAt(0) !== 127);
const hash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const date = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString().slice(0, 10) === value;
const invalid = (): never => { throw new Error('bank_camt_detail_response_invalid'); };
const limit = 20;
const money = (value: unknown): value is string => typeof value === 'string' && /^(0|[1-9]\d{0,18})\.\d{2}$/.test(value);
const cents = (value: string) => BigInt(value.replace('.', ''));

function validReceipt(value: unknown, link: unknown) {
  if (!record(value) || !record(link) || link.kind !== 'LINK' || value.linkId !== link.id || value.invoiceId !== link.documentId
    || !money(value.amount) || value.amount === '0.00' || !date(value.bookingDate) || !money(value.balanceAmount) || typeof value.canReverse !== 'boolean') return false;
  if (value.blockedReason === null) return hash(value.fingerprint) && value.activePaymentId === null && !value.canReverse
    && money(value.balanceAfterAmount) && cents(value.balanceAmount) - cents(value.amount) === cents(value.balanceAfterAmount);
  if (value.fingerprint !== null || value.balanceAfterAmount !== null) return false;
  if (value.blockedReason === 'already_recorded') return text(value.activePaymentId, 128);
  return value.activePaymentId === null && !value.canReverse && ['near_date_receipt', 'existing_receipt', 'invoice_not_recordable', 'date_before_invoice', 'exceeds_balance'].includes(String(value.blockedReason));
}
function validSupplierPayment(value: unknown, link: unknown) {
  if (!record(value) || !record(link) || link.kind !== 'LINK' || value.linkId !== link.id || value.invoiceId !== link.documentId
    || !money(value.amount) || value.amount === '0.00' || !date(value.bookingDate) || typeof value.bookingId !== 'string'
    || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(value.bookingId) || typeof value.canReverse !== 'boolean'
    || (value.payableAmount !== null && (!money(value.payableAmount) || value.payableAmount === '0.00'))
    || (value.openAmount != null && (!money(value.openAmount) || !money(value.payableAmount) || cents(value.openAmount) > cents(value.payableAmount)))) return false;
  const full = text(value.activePaymentId, 128);
  const allocation = text(value.activeAllocationId, 128);
  if ((!full && value.activePaymentId !== null) || (!allocation && value.activeAllocationId != null) || (full && allocation)) return false;
  if (value.bookedDiscountAmount != null && (!allocation || !money(value.bookedDiscountAmount) || value.bookedDiscountAmount === '0.00')) return false;
  let discount: SupplierDiscountReview | undefined;
  if (value.discount != null) {
    const checked = value.discount;
    if (!record(checked) || !isSupplierDiscountTerms(checked.terms)
      || !matchesDiscountReview(checked, checked.terms, value.amount, value.payableAmount, value.bookingDate)) return false;
    discount = checked;
  }
  if (value.blockedReason === null) {
    if (!hash(value.fingerprint) || full || allocation || value.canReverse || (discount && discount.status !== 'matches')) return false;
    if (value.openAmount === undefined) return value.openAfterAmount === undefined && discount == null && value.payableAmount === value.amount;
    const reduction = discount?.discountAmount ?? '0.00';
    return money(value.openAmount) && money(value.openAfterAmount) && money(reduction)
      && cents(value.openAmount) - cents(value.amount) - cents(reduction) === cents(value.openAfterAmount);
  }
  if (value.fingerprint !== null || value.openAfterAmount != null) return false;
  if (value.blockedReason === 'already_recorded') return (full || allocation) && discount == null;
  return !full && !allocation && !value.canReverse
    && ['admin_required', 'invoice_not_recordable', 'missing_evidence', 'recipient_mismatch', 'amount_mismatch', 'invalid_date', 'procurement_not_active', 'discount_not_applicable'].includes(String(value.blockedReason));
}

export function validateCamtDetailReview(value: unknown, scope: CamtDetailScope): CamtDetailReview {
  if (!record(value) || value.schemaVersion !== 1 || value.organizationId !== scope.organizationId || value.entryId !== scope.entryId
    || value.detailNumber !== scope.detailNumber || value.contentSha256 !== scope.contentSha256 || !hash(value.contentSha256) || value.documentType !== scope.documentType
    || typeof value.revision !== 'number' || !Number.isSafeInteger(value.revision) || value.revision < 0
    || !Array.isArray(value.history) || value.history.length !== Math.min(limit, value.revision)
    || !Array.isArray(value.candidates) || value.candidates.length > limit || typeof value.candidatesTruncated !== 'boolean') return invalid();

  for (const [index, event] of value.history.entries()) {
    const revision = value.revision - index;
    if (!record(event) || !text(event.id, 128) || event.revision !== revision || event.kind !== (revision % 2 === 1 ? 'LINK' : 'UNLINK')
      || !text(event.documentId, 128) || !text(event.invoiceNumber, 128) || !text(event.partyName, 300) || !text(event.reason, 1000, 5)
      || !text(event.recordedBy, 128) || typeof event.createdAt !== 'string' || !Number.isFinite(Date.parse(event.createdAt))) return invalid();
    const previous = value.history[index + 1];
    if (event.kind === 'UNLINK' && previous && (!record(previous) || previous.documentId !== event.documentId
      || previous.invoiceNumber !== event.invoiceNumber || previous.partyName !== event.partyName)) return invalid();
  }
  if (value.revision % 2 === 1 && (value.candidates.length || value.candidatesTruncated)) return invalid();
  if (value.receiptReview !== undefined && (scope.documentType !== 'CUSTOMER' || !validReceipt(value.receiptReview, value.history[0]))) return invalid();
  if (value.supplierReview !== undefined && (scope.documentType !== 'SUPPLIER' || !validSupplierPayment(value.supplierReview, value.history[0]))) return invalid();
  if (!value.candidates.every(row => record(row) && text(row.id, 128) && text(row.invoiceNumber, 128) && text(row.partyName, 300)
    && date(row.date) && money(row.amount)
    && hash(row.sha256) && typeof row.nameMatches === 'boolean' && typeof row.referenceInPurpose === 'boolean')
    || new Set(value.candidates.map(row => row.id)).size !== value.candidates.length
    || new Set(value.history.map(event => event.id)).size !== value.history.length) return invalid();
  return value as unknown as CamtDetailReview;
}

function path(scope: CamtDetailScope) {
  return `/invoices/bank-statement-entries/${encodeURIComponent(scope.entryId)}/camt-details/${scope.detailNumber}`;
}

export async function getCamtDetailReview(scope: CamtDetailScope, invoiceNumber = '') {
  const result = await apiClient.get<{ data: unknown }>(path(scope) + '/links', { params: invoiceNumber ? { invoiceNumber } : undefined, retries: 0 });
  return validateCamtDetailReview(result.data, scope);
}

export async function saveCamtDetailDecision(scope: CamtDetailScope, expectedRevision: number, decision: CamtDetailDecision) {
  const result = await apiClient.post<{ data: unknown }>(path(scope) + '/links', { ...decision, expectedRevision, expectedContentSha256: scope.contentSha256 }, { retries: 0 });
  const data = validateCamtDetailReview(result.data, scope);
  const event = data.history[0];
  const linking = decision.confirmation === 'LINK_CAMT_DETAIL';
  if (data.revision !== expectedRevision + 1 || !event || event.kind !== (linking ? 'LINK' : 'UNLINK') || event.reason !== decision.reason
    || (linking && event.documentId !== decision.documentId)) return invalid();
  return data;
}

export async function bookCamtCustomerReceipt(scope: CamtDetailScope, review: CamtReceiptReview, reason: string, idempotencyKey: string) {
  const result = await apiClient.post<{ data: unknown; replayed: unknown }>(path(scope) + '/receipts', {
    confirmation: 'BOOK_CAMT_CUSTOMER_RECEIPT', linkId: review.linkId, fingerprint: review.fingerprint, reason, idempotencyKey,
  }, { retries: 0 });
  const data = validateCamtDetailReview(result.data, scope);
  if (typeof result.replayed !== 'boolean' || !data.receiptReview?.activePaymentId || data.receiptReview.linkId !== review.linkId
    || data.receiptReview.invoiceId !== review.invoiceId || data.receiptReview.amount !== review.amount || data.receiptReview.bookingDate !== review.bookingDate
    || (!result.replayed && data.receiptReview.balanceAmount !== review.balanceAfterAmount)) return invalid();
  return data;
}

export async function bookCamtSupplierPayment(scope: CamtDetailScope, review: CamtSupplierPaymentReview, reason: string, idempotencyKey: string) {
  if (!review.fingerprint || review.blockedReason !== null) return invalid();
  const result = await apiClient.post<{ data: unknown; replayed: unknown }>(path(scope) + '/supplier-payments', {
    confirmation: 'BOOK_CAMT_SUPPLIER_PAYMENT', linkId: review.linkId, fingerprint: review.fingerprint, reason, idempotencyKey,
    ...(review.discount ? { discount: review.discount.terms } : {}),
  }, { retries: 0 });
  const data = validateCamtDetailReview(result.data, scope);
  const saved = data.supplierReview;
  if (typeof result.replayed !== 'boolean' || !saved || (!saved.activePaymentId && !saved.activeAllocationId) || saved.linkId !== review.linkId || saved.invoiceId !== review.invoiceId
    || saved.amount !== review.amount || saved.payableAmount !== review.payableAmount || saved.bookingId !== review.bookingId || saved.bookingDate !== review.bookingDate
    || (saved.bookedDiscountAmount ?? null) !== (review.discount?.discountAmount ?? null)
    || (!result.replayed && review.openAfterAmount !== undefined && saved.openAmount !== review.openAfterAmount)) return invalid();
  return data;
}

export async function checkCamtSupplierDiscount(scope: CamtDetailScope, review: CamtSupplierPaymentReview, terms: SupplierDiscountTerms) {
  const result = await apiClient.post<{ data: unknown }>(path(scope) + '/supplier-payment-review', { linkId: review.linkId, discount: terms }, { retries: 0 });
  const data = validateCamtDetailReview(result.data, scope);
  const saved = data.supplierReview;
  if (!saved?.discount || saved.linkId !== review.linkId || saved.invoiceId !== review.invoiceId || saved.amount !== review.amount
    || saved.bookingDate !== review.bookingDate || saved.bookingId !== review.bookingId || saved.discount.terms.percent !== terms.percent
    || saved.discount.terms.baseAmount !== terms.baseAmount || saved.discount.terms.deadline !== terms.deadline) return invalid();
  return data;
}
