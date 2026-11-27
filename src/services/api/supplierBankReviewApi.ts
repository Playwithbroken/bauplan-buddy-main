import { apiClient } from '@/services/apiClient';

export interface SupplierBankEntry { id: string; bookingId: string; amount: string }
export interface SupplierBankReviewFilters { invoiceNumber?: string; supplierName?: string }
export interface SupplierBankPayment {
  id: string; invoiceId: string; invoiceNumber: string; supplierInvoiceNumber: string; entryId: string; bookingId: string;
  amount: string; paymentDate: string; bookedAt: string; bookedBy: string;
  reversal: { reversedAt: string; reversedBy: string; reason: string } | null;
  camtDetailNumber?: number;
  bookingReason?: string;
}
export interface SupplierBookingReview { invoiceVersion: number; payableRevision: number }
export type SupplierAllocationGroup = Omit<SupplierBankPayment, 'invoiceId' | 'invoiceNumber' | 'supplierInvoiceNumber'> & {
  lines: (Pick<SupplierBankPayment, 'invoiceId' | 'invoiceNumber' | 'supplierInvoiceNumber' | 'amount'> & {
    discount?: { amount: string; percent: string; baseAmount: string; deadline: string };
  })[];
};
export interface SupplierBankCandidate {
  id: string; number: string; invoiceNumber: string; supplierName: string; invoiceDate: string; dueDate: string;
  status: 'APPROVED' | 'PAID'; paidOn: string | null; netAmount: string; payableAmount?: string | null; originalAvailable: boolean;
  recipientMatches: boolean; referenceInPurpose: boolean;
  bookingReview?: SupplierBookingReview | null; openAmount?: string | null;
}
export interface SupplierBankReview {
  schemaVersion: 1; organizationId: string;
  entry: SupplierBankEntry & { bookingDate: string; name: string; purpose: string; sourceFileName: string; sourceSha256: string };
  filters: { invoiceNumber: string | null; supplierName: string | null };
  occupiedByCustomerRefund: boolean; candidatesTruncated: boolean; candidates: SupplierBankCandidate[];
  payments?: SupplierBankPayment[]; paymentsTruncated?: boolean; canReversePayment?: boolean; requiresProcurementWrite?: boolean;
  allocations?: SupplierAllocationGroup[]; allocationsTruncated?: boolean; canReverseAllocation?: boolean;
}

export interface SupplierDiscountTerms { percent: string; baseAmount: string; deadline: string; confirmedOnOriginal: true }
export type SupplierDiscountStatus = 'invoice_not_eligible' | 'previous_payment' | 'deadline_before_invoice' | 'base_exceeds_payable'
  | 'invalid_discount_amount' | 'expired' | 'matches' | 'amount_mismatch';
export interface SupplierDiscountReview {
  terms: SupplierDiscountTerms; status: SupplierDiscountStatus; discountAmount: string | null; expectedPayment: string | null; difference: string | null;
}
export interface SupplierAllocationInput { invoiceId: string; amount: string; discount?: SupplierDiscountTerms }
export type SupplierAllocationIssue = 'other_currency' | 'already_paid' | 'not_approved' | 'original_missing' | 'payable_unconfirmed' | 'recipient_mismatch' | 'before_invoice' | 'exceeds_open';
export interface SupplierAllocationReview {
  schemaVersion: 1; organizationId: string; entryId: string; sourceSha256: string; paymentDate: string;
  bankAmount: string; allocatedAmount: string; bankDifference: string; sameSupplier: boolean; openAfterAmount: string | null;
  fingerprint?: string; bookAvailable?: boolean;
  rows: (Omit<SupplierAllocationInput, 'discount'> & { invoiceNumber: string; supplierName: string; openAmount: string | null; openAfterAmount: string | null;
    issue: SupplierAllocationIssue | null; discount?: SupplierDiscountReview })[];
}

const object = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, max: number, empty = false): value is string => typeof value === 'string' && (empty || Boolean(value.trim())) && value.length <= max;
const date = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
const unsigned = (value: unknown): value is string => typeof value === 'string' && /^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(value) && value !== '0.00';
const invalid = (): never => { throw new Error('bank_supplier_review_invalid'); };
const equals = (left: string, right: string) => left.toLocaleLowerCase('de-DE') === right.toLocaleLowerCase('de-DE');
const revision = (value: unknown) => typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= 2147483647;
const instant = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value));
const asCents = (value: string) => BigInt(value.replace('.', ''));
const sumAmount = (value: unknown): value is string => typeof value === 'string' && /^(?:0|[1-9]\d{0,17})\.\d{2}$/.test(value);
const allocationIssues = new Set(['other_currency', 'already_paid', 'not_approved', 'original_missing', 'payable_unconfirmed', 'recipient_mismatch', 'before_invoice', 'exceeds_open']);
const discountBlocks = new Set(['invoice_not_eligible', 'previous_payment', 'deadline_before_invoice', 'base_exceeds_payable', 'invalid_discount_amount']);
const isDiscountPercent = (value: unknown): value is string => typeof value === 'string' && /^(?:0|[1-9]\d?)\.\d{2}$/.test(value) && value !== '0.00';
const calculateDiscount = (base: string, percent: string) => (asCents(base) * asCents(percent) + 5000n) / 10000n;

export function isSupplierDiscountTerms(value: unknown): value is SupplierDiscountTerms {
  return object(value) && value.confirmedOnOriginal === true && isDiscountPercent(value.percent) && unsigned(value.baseAmount)
    && date(value.deadline) && value.deadline >= '1900-01-01';
}
export function matchesDiscountReview(value: unknown, terms: SupplierDiscountTerms, amount: string, openAmount: unknown, paymentDate: string): value is SupplierDiscountReview {
  if (!object(value) || !object(value.terms) || value.terms.percent !== terms.percent || value.terms.baseAmount !== terms.baseAmount
    || value.terms.deadline !== terms.deadline || value.terms.confirmedOnOriginal !== true || typeof value.status !== 'string') return false;
  if (discountBlocks.has(value.status)) return value.discountAmount === null && value.expectedPayment === null && value.difference === null;
  if (!unsigned(value.discountAmount) || !unsigned(value.expectedPayment) || !unsigned(openAmount) || typeof value.difference !== 'string'
    || !sumAmount(value.difference.replace(/^-/, '')) || value.difference === '-0.00') return false;
  if (!isDiscountPercent(terms.percent) || !unsigned(terms.baseAmount) || !date(terms.deadline)) return false;
  const discount = calculateDiscount(terms.baseAmount, terms.percent);
  const difference = asCents(value.expectedPayment) - asCents(amount);
  const status = paymentDate > terms.deadline ? 'expired' : difference === 0n ? 'matches' : 'amount_mismatch';
  return asCents(terms.baseAmount) <= asCents(openAmount) && value.status === status && asCents(value.discountAmount) === discount
    && asCents(value.expectedPayment) + discount === asCents(openAmount) && asCents(value.difference) === difference;
}

function isBookedDiscount(value: unknown, amount: string, paymentDate: string) {
  if (!object(value) || !unsigned(value.amount) || !unsigned(value.baseAmount) || !isDiscountPercent(value.percent) || !date(value.deadline) || paymentDate > value.deadline) return false;
  const discount = asCents(value.amount);
  return discount === calculateDiscount(value.baseAmount, value.percent) && asCents(value.baseAmount) <= asCents(amount) + discount;
}
function isSupplierPayment(value: unknown): value is SupplierBankPayment {
  return object(value) && text(value.id, 128) && text(value.invoiceId, 128) && text(value.invoiceNumber, 128) && text(value.supplierInvoiceNumber, 128)
    && text(value.entryId, 128) && text(value.bookingId, 128) && unsigned(value.amount) && date(value.paymentDate) && instant(value.bookedAt) && text(value.bookedBy, 320)
    && (value.camtDetailNumber === undefined ? value.bookingReason === undefined
      : typeof value.camtDetailNumber === 'number' && Number.isInteger(value.camtDetailNumber) && value.camtDetailNumber >= 1 && value.camtDetailNumber <= 500
        && text(value.bookingReason, 500) && value.bookingReason.trim().length >= 5)
    && (value.reversal === null || (object(value.reversal) && instant(value.reversal.reversedAt) && value.reversal.reversedAt >= value.bookedAt
      && text(value.reversal.reversedBy, 320) && text(value.reversal.reason, 500) && value.reversal.reason.length >= 5));
}
export function isSupplierPaymentHistory(value: unknown, truncated: unknown): value is SupplierBankPayment[] {
  return typeof truncated === 'boolean' && Array.isArray(value) && value.length <= 50 && (!truncated || value.length === 50) && value.every(isSupplierPayment)
    && new Set(value.map(row => row.id)).size === value.length && value.filter(row => !row.reversal).length <= 1;
}

function isSupplierAllocationGroup(value: unknown): value is SupplierAllocationGroup {
  if (!object(value) || !Array.isArray(value.lines) || value.lines.length < 1 || value.lines.length > 20 || !object(value.lines[0])) return false;
  const { invoiceId, invoiceNumber, supplierInvoiceNumber } = value.lines[0];
  if ((value.camtDetailNumber !== undefined && value.lines.length !== 1) || !isSupplierPayment({ ...value, invoiceId, invoiceNumber, supplierInvoiceNumber })) return false;
  if (!value.lines.every(line => object(line) && text(line.invoiceId, 128) && text(line.invoiceNumber, 128) && text(line.supplierInvoiceNumber, 128) && unsigned(line.amount)
    && (line.discount === undefined || isBookedDiscount(line.discount, line.amount, String(value.paymentDate))))) return false;
  return new Set(value.lines.map(line => line.invoiceId)).size === value.lines.length
    && value.lines.reduce((sum, line) => sum + asCents(line.amount), 0n) === asCents(value.amount as string);
}

export function isSupplierAllocationHistory(value: unknown, truncated: unknown): value is SupplierAllocationGroup[] {
  return typeof truncated === 'boolean' && Array.isArray(value) && value.length <= 50 && (!truncated || value.length === 50)
    && value.every(isSupplierAllocationGroup) && new Set(value.map(group => group.id)).size === value.length;
}

export function validateSupplierBankReview(value: unknown, organizationId: string, expected: SupplierBankEntry, filters: SupplierBankReviewFilters): SupplierBankReview {
  if (!object(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || !object(value.entry) || !object(value.filters)) return invalid();
  const { entry, candidates } = value;
  const invoiceNumber = filters.invoiceNumber?.trim() || null, supplierName = filters.supplierName?.trim() || null;
  if (entry.id !== expected.id || entry.bookingId !== expected.bookingId || entry.amount !== expected.amount || typeof entry.amount !== 'string' || !entry.amount.startsWith('-')
    || !unsigned(entry.amount.slice(1)) || !date(entry.bookingDate) || !text(entry.name, 200, true) || !text(entry.purpose, 1000, true) || !text(entry.sourceFileName, 150)
    || typeof entry.sourceSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(entry.sourceSha256) || value.filters.invoiceNumber !== invoiceNumber || value.filters.supplierName !== supplierName
    || typeof value.occupiedByCustomerRefund !== 'boolean' || typeof value.candidatesTruncated !== 'boolean' || !Array.isArray(candidates) || candidates.length > 20
    || (value.candidatesTruncated && candidates.length !== 20) || (value.occupiedByCustomerRefund && candidates.length)) return invalid();
  const payments = value.payments;
  if (payments !== undefined && (!isSupplierPaymentHistory(payments, value.paymentsTruncated) || !payments.every(row => row.entryId === expected.id
    && row.bookingId === expected.bookingId && row.amount === expected.amount.slice(1) && row.paymentDate === entry.bookingDate))) return invalid();
  const groups = value.allocations;
  if (groups !== undefined && (!isSupplierAllocationHistory(groups, value.allocationsTruncated) || !groups.every(group => group.entryId === expected.id
    && group.bookingId === expected.bookingId && group.amount === expected.amount.slice(1) && group.paymentDate === entry.bookingDate)
    || groups.filter(group => !group.reversal).length > 1)) return invalid();
  const standaloneActive = Array.isArray(payments) && payments.some(row => !row.reversal);
  const groupActive = Array.isArray(groups) && groups.some(group => !group.reversal);
  const activePayment = standaloneActive || groupActive;
  if ((standaloneActive && groupActive) || (activePayment && value.occupiedByCustomerRefund)
    || (value.canReversePayment !== undefined && (typeof value.canReversePayment !== 'boolean' || value.canReversePayment && !standaloneActive))
    || (value.canReverseAllocation !== undefined && (typeof value.canReverseAllocation !== 'boolean' || value.canReverseAllocation && !groupActive))) return invalid();
  if (value.requiresProcurementWrite !== undefined && (typeof value.requiresProcurementWrite !== 'boolean' || value.requiresProcurementWrite && (activePayment || value.occupiedByCustomerRefund))) return invalid();
  if (!candidates.every(row => object(row) && text(row.id, 128) && text(row.number, 128) && text(row.invoiceNumber, 128) && text(row.supplierName, 300)
    && date(row.invoiceDate) && date(row.dueDate) && (row.status === 'APPROVED' || row.status === 'PAID') && (row.paidOn === null || row.status === 'PAID' && date(row.paidOn))
    && unsigned(row.netAmount) && typeof row.originalAvailable === 'boolean' && (row.payableAmount == null || row.originalAvailable && unsigned(row.payableAmount))
    && (row.openAmount == null || sumAmount(row.openAmount) && (row.status === 'PAID' ? row.openAmount === '0.00' : typeof row.payableAmount === 'string' && asCents(row.openAmount) <= asCents(row.payableAmount)))
    && typeof row.recipientMatches === 'boolean' && typeof row.referenceInPurpose === 'boolean'
    && (row.bookingReview == null || (object(row.bookingReview) && !activePayment && !value.requiresProcurementWrite && row.status === 'APPROVED' && row.recipientMatches
      && row.payableAmount === expected.amount.slice(1) && String(row.invoiceDate) <= String(entry.bookingDate)
      && revision(row.bookingReview.invoiceVersion) && revision(row.bookingReview.payableRevision)))
    && (!invoiceNumber || equals(row.number, invoiceNumber) || equals(row.invoiceNumber, invoiceNumber)) && (!supplierName || equals(row.supplierName, supplierName))
    && Boolean(invoiceNumber || supplierName || row.referenceInPurpose)) || new Set(candidates.map(row => row.id)).size !== candidates.length) return invalid();
  return value as unknown as SupplierBankReview;
}

export type SupplierPaymentOperation = { kind: 'book'; invoiceId: string; review: SupplierBookingReview; sourceSha256: string }
  | { kind: 'reverse'; payment: Pick<SupplierBankPayment, 'id' | 'invoiceId'>; reason: string };

export async function writeSupplierPayment(organizationId: string, entry: SupplierBankEntry & { bookingDate: string }, operation: SupplierPaymentOperation, idempotencyKey: string, signal?: AbortSignal) {
  const base = `/invoices/bank-statement-entries/${encodeURIComponent(entry.id)}/supplier-payments`;
  const path = operation.kind === 'book' ? base : `${base}/${encodeURIComponent(operation.payment.id)}/reversals`;
  const body = operation.kind === 'book' ? { invoiceId: operation.invoiceId, ...operation.review, sourceSha256: operation.sourceSha256, idempotencyKey, confirmation: 'BOOK_SUPPLIER_BANK_PAYMENT' }
    : { reason: operation.reason, idempotencyKey, confirmation: 'REVERSE_SUPPLIER_BANK_PAYMENT' };
  const response = await apiClient.post<unknown>(path, body, { retries: 0, signal });
  if (!object(response) || response.organizationId !== organizationId || typeof response.replayed !== 'boolean' || !isSupplierPayment(response.data)) return invalid();
  const payment = response.data;
  if (payment.entryId !== entry.id || payment.bookingId !== entry.bookingId || payment.paymentDate !== entry.bookingDate || payment.amount !== entry.amount.slice(1)
    || (operation.kind === 'book' ? payment.invoiceId !== operation.invoiceId || (!response.replayed && payment.reversal !== null)
      : payment.id !== operation.payment.id || payment.invoiceId !== operation.payment.invoiceId || payment.reversal?.reason !== operation.reason)) return invalid();
  return payment;
}

export async function getSupplierBankReview(organizationId: string, entry: SupplierBankEntry, filters: SupplierBankReviewFilters = {}, signal?: AbortSignal) {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value?.trim()).map(([key, value]) => [key, value.trim()]));
  const response = await apiClient.get<{ data: unknown }>(`/invoices/bank-statement-entries/${encodeURIComponent(entry.id)}/supplier-invoice-review`, { params, retries: 0, signal });
  return validateSupplierBankReview(response.data, organizationId, entry, filters);
}

export async function checkSupplierAllocation(organizationId: string, entry: SupplierBankReview['entry'], allocations: SupplierAllocationInput[], signal: AbortSignal) {
  const withDiscount = allocations.some(row => row.discount);
  const { data } = await apiClient.post<{ data: unknown }>(`/invoices/bank-statement-entries/${encodeURIComponent(entry.id)}/supplier-invoice-review/allocation-review`,
    { allocations, expectedSourceSha256: entry.sourceSha256, confirmation: 'CHECK_SUPPLIER_BANK_ALLOCATION', ...(withDiscount ? { discountBooking: true } : {}) }, { retries: 0, signal });
  if (!object(data) || data.schemaVersion !== 1 || data.organizationId !== organizationId || data.entryId !== entry.id || data.sourceSha256 !== entry.sourceSha256
    || data.paymentDate !== entry.bookingDate || data.bankAmount !== entry.amount.slice(1) || !unsigned(data.bankAmount) || !sumAmount(data.allocatedAmount)
    || typeof data.bankDifference !== 'string' || !sumAmount(data.bankDifference.replace(/^-/, '')) || data.bankDifference === '-0.00'
    || typeof data.sameSupplier !== 'boolean' || !Array.isArray(data.rows) || data.rows.length !== allocations.length) return invalid();
  let allocated = 0n, openAfter = 0n;
  let hasIssues = false;
  let hasDiscountIssue = false;
  for (const [index, row] of data.rows.entries()) {
    const expected = allocations[index];
    if (!object(row) || row.invoiceId !== expected.invoiceId || row.amount !== expected.amount || !unsigned(row.amount) || !text(row.invoiceNumber, 128)
      || !text(row.supplierName, 300) || (row.openAmount !== null && !sumAmount(row.openAmount))) return invalid();
    if (expected.discount) {
      if (!matchesDiscountReview(row.discount, expected.discount, row.amount, row.openAmount, entry.bookingDate)) return invalid();
      hasDiscountIssue ||= row.discount.status !== 'matches';
    } else if (row.discount !== undefined) return invalid();
    allocated += asCents(row.amount);
    if (row.issue === null) {
      if (!sumAmount(row.openAmount) || !sumAmount(row.openAfterAmount) || asCents(row.openAmount) - asCents(row.amount) !== asCents(row.openAfterAmount)) return invalid();
      openAfter += asCents(row.openAfterAmount);
    } else {
      if (typeof row.issue !== 'string' || !allocationIssues.has(row.issue) || row.openAfterAmount !== null) return invalid();
      hasIssues = true;
    }
  }
  if (allocated !== asCents(data.allocatedAmount) || asCents(data.bankAmount) - allocated !== asCents(data.bankDifference)
    || (data.sameSupplier && !hasIssues ? !sumAmount(data.openAfterAmount) || asCents(data.openAfterAmount) !== openAfter : data.openAfterAmount !== null)) return invalid();
  if (data.fingerprint !== undefined && (typeof data.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(data.fingerprint))) return invalid();
  if (data.bookAvailable !== undefined && (typeof data.bookAvailable !== 'boolean'
    || data.bookAvailable && (!data.fingerprint || data.bankDifference !== '0.00' || !data.sameSupplier || hasIssues || hasDiscountIssue))) return invalid();
  return data as unknown as SupplierAllocationReview;
}

type SupplierAllocationOperation = { kind: 'book'; preview: SupplierAllocationReview; allocations: SupplierAllocationInput[] }
  | { kind: 'reverse'; group: Pick<SupplierAllocationGroup, 'id'>; reason: string };

export async function writeSupplierAllocation(organizationId: string, entry: SupplierBankEntry & { bookingDate: string; sourceSha256?: string }, operation: SupplierAllocationOperation, idempotencyKey: string, signal?: AbortSignal) {
  const withDiscount = operation.kind === 'book' && operation.allocations.some(row => row.discount);
  if (operation.kind === 'book' && (!entry.sourceSha256 || operation.preview.bookAvailable !== true || !operation.preview.fingerprint
    || operation.allocations.length !== operation.preview.rows.length || !operation.allocations.every((row, index) => {
      const reviewed = operation.preview.rows[index];
      return row.invoiceId === reviewed.invoiceId && row.amount === reviewed.amount && (row.discount
        ? reviewed.discount?.status === 'matches' && reviewed.discount.terms.percent === row.discount.percent && reviewed.discount.terms.baseAmount === row.discount.baseAmount
          && reviewed.discount.terms.deadline === row.discount.deadline && row.discount.confirmedOnOriginal === true : reviewed.discount === undefined);
    }))) return invalid();
  const base = `/invoices/bank-statement-entries/${encodeURIComponent(entry.id)}/supplier-invoice-review/allocations`;
  const path = operation.kind === 'book' ? base : `${base}/${encodeURIComponent(operation.group.id)}/reversals`;
  const body = operation.kind === 'book' ? { allocations: operation.allocations, expectedSourceSha256: entry.sourceSha256, expectedFingerprint: operation.preview.fingerprint,
    idempotencyKey, confirmation: withDiscount ? 'BOOK_SUPPLIER_BANK_ALLOCATION_WITH_DISCOUNT' : 'BOOK_SUPPLIER_BANK_ALLOCATION' }
    : { reason: operation.reason, idempotencyKey, confirmation: 'REVERSE_SUPPLIER_BANK_PAYMENT' };
  const response = await apiClient.post<unknown>(path, body, { retries: 0, signal });
  if (!object(response) || response.organizationId !== organizationId || typeof response.replayed !== 'boolean' || !isSupplierAllocationGroup(response.data)) return invalid();
  const group = response.data;
  if (group.entryId !== entry.id || group.bookingId !== entry.bookingId || group.paymentDate !== entry.bookingDate || group.amount !== entry.amount.slice(1)) return invalid();
  if (operation.kind === 'reverse') {
    if (group.id !== operation.group.id || group.reversal?.reason !== operation.reason) return invalid();
  } else if (group.lines.length !== operation.allocations.length || !operation.allocations.every((row, index) => group.lines.some(line => line.invoiceId === row.invoiceId && line.amount === row.amount
    && (row.discount ? line.discount?.amount === operation.preview.rows[index].discount?.discountAmount && line.discount?.percent === row.discount.percent
      && line.discount?.baseAmount === row.discount.baseAmount && line.discount?.deadline === row.discount.deadline : line.discount === undefined)))
    || (!response.replayed && group.reversal)) return invalid();
  return group;
}
