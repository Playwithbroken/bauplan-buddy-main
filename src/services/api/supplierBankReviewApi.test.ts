import { apiClient } from '@/services/apiClient';
import { checkSupplierAllocation, getSupplierBankReview, validateSupplierBankReview, writeSupplierAllocation, type SupplierAllocationReview, type SupplierBankReview } from './supplierBankReviewApi';

jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));

const entry = { id: 'entry-1', bookingId: 'TX1', amount: '-119.00' };
const review: SupplierBankReview = {
  schemaVersion: 1, organizationId: 'org-a',
  entry: { ...entry, bookingDate: '2026-10-03', name: 'Werkstoff GmbH', purpose: 'RE-42', sourceFileName: 'labor.csv', sourceSha256: 'a'.repeat(64) },
  filters: { invoiceNumber: null, supplierName: null }, occupiedByCustomerRefund: false, candidatesTruncated: false,
  candidates: [{ id: 'supplier-1', number: 'ER-1', invoiceNumber: 'RE-42', supplierName: 'Werkstoff GmbH', invoiceDate: '2026-10-03', dueDate: '2026-10-15',
    status: 'APPROVED', paidOn: null, netAmount: '100.00', originalAvailable: true, recipientMatches: true, referenceInPurpose: true }],
};

it('loads a review through GET and validates the exact filtered result for this entry', async () => {
  const signal = new AbortController().signal;
  const response = { ...review, filters: { invoiceNumber: 're-42', supplierName: null } };
  jest.mocked(apiClient.get).mockResolvedValueOnce({ data: response });
  await expect(getSupplierBankReview('org-a', entry, { invoiceNumber: ' re-42 ', supplierName: '' }, signal)).resolves.toEqual(response);
  expect(apiClient.get).toHaveBeenCalledWith('/invoices/bank-statement-entries/entry-1/supplier-invoice-review', { params: { invoiceNumber: 're-42' }, retries: 0, signal });
});

it('rejects unrelated, occupied or inconsistent results before rendering them', () => {
  for (const untrusted of [
    { ...review, organizationId: 'org-b' },
    { ...review, entry: { ...review.entry, id: 'different' } },
    { ...review, entry: { ...review.entry, bookingId: 'TX2' } },
    { ...review, entry: { ...review.entry, amount: '-120.00' } },
    { ...review, occupiedByCustomerRefund: true },
    { ...review, candidates: [{ ...review.candidates[0], referenceInPurpose: false }] },
    { ...review, candidates: [{ ...review.candidates[0], paidOn: '2026-10-04' }] },
  ]) expect(() => validateSupplierBankReview(untrusted, 'org-a', entry, {})).toThrow('bank_supplier_review_invalid');
  const paid = { ...review, candidates: [{ ...review.candidates[0], status: 'PAID', paidOn: '2026-10-04' }] };
  expect(validateSupplierBankReview(paid, 'org-a', entry, {})).toEqual(paid);
  const occupied = { ...review, occupiedByCustomerRefund: true, candidates: [] };
  expect(validateSupplierBankReview(occupied, 'org-a', entry, {})).toEqual(occupied);
});

it('accepts only reconciled allocation amounts bound to the selected bank source and invoices', async () => {
  const allocations = [{ invoiceId: 'supplier-1', amount: '110.00' }];
  const row = { ...allocations[0], invoiceNumber: 'RE-42', supplierName: 'Werkstoff GmbH', openAmount: '119.00', openAfterAmount: '9.00', issue: null };
  const data = { schemaVersion: 1, organizationId: 'org-a', entryId: entry.id, sourceSha256: review.entry.sourceSha256, paymentDate: review.entry.bookingDate,
    bankAmount: '119.00', allocatedAmount: '110.00', bankDifference: '9.00', sameSupplier: true, openAfterAmount: '9.00', rows: [row] };
  const post = jest.mocked(apiClient.post), signal = new AbortController().signal;
  post.mockResolvedValueOnce({ data });
  await expect(checkSupplierAllocation('org-a', review.entry, allocations, signal)).resolves.toEqual(data);
  expect(post).toHaveBeenCalledWith(`/invoices/bank-statement-entries/${entry.id}/supplier-invoice-review/allocation-review`,
    { allocations, expectedSourceSha256: review.entry.sourceSha256, confirmation: 'CHECK_SUPPLIER_BANK_ALLOCATION' }, { retries: 0, signal });
  for (const patch of [{ sourceSha256: 'b'.repeat(64) }, { bankDifference: '10.00' }, { openAfterAmount: '0.00' }, { rows: [{ ...row, invoiceId: 'other' }] }, { rows: [{ ...row, openAfterAmount: '8.00' }] }]) {
    post.mockResolvedValueOnce({ data: { ...data, ...patch } });
    await expect(checkSupplierAllocation('org-a', review.entry, allocations, signal)).rejects.toThrow('bank_supplier_review_invalid');
  }
});

it('books a matching discount with explicit terms and keeps the cash amount separate from the deduction', async () => {
  const discountedEntry = { ...review.entry, amount: '-116.62' };
  const terms = { percent: '2.00', baseAmount: '119.00', deadline: discountedEntry.bookingDate, confirmedOnOriginal: true } as const;
  const allocations = [{ invoiceId: 'supplier-1', amount: '116.62', discount: terms }];
  const discount = { terms, status: 'matches', discountAmount: '2.38', expectedPayment: '116.62', difference: '0.00' } as const;
  const row = { invoiceId: 'supplier-1', amount: '116.62', invoiceNumber: 'RE-42', supplierName: 'Werkstoff GmbH', openAmount: '119.00', openAfterAmount: '2.38', issue: null, discount };
  const data: SupplierAllocationReview = { schemaVersion: 1, organizationId: 'org-a', entryId: entry.id, sourceSha256: review.entry.sourceSha256, paymentDate: review.entry.bookingDate,
    bankAmount: '116.62', allocatedAmount: '116.62', bankDifference: '0.00', sameSupplier: true, openAfterAmount: '2.38', fingerprint: 'c'.repeat(64), bookAvailable: true, rows: [row] };
  const post = jest.mocked(apiClient.post), signal = new AbortController().signal;
  post.mockClear().mockResolvedValueOnce({ data });
  await expect(checkSupplierAllocation('org-a', discountedEntry, allocations, signal)).resolves.toEqual(data);
  expect(post).toHaveBeenLastCalledWith(expect.stringContaining('/allocation-review'), expect.objectContaining({ discountBooking: true }), expect.anything());
  await expect(writeSupplierAllocation('org-a', discountedEntry, { kind: 'book', preview: data, allocations: [{ invoiceId: 'supplier-1', amount: '116.62' }] }, 'never-write', signal)).rejects.toThrow('bank_supplier_review_invalid');
  expect(post).toHaveBeenCalledTimes(1);
  for (const patch of [{ rows: [{ ...row, discount: { ...discount, expectedPayment: '116.63' } }] },
    { rows: [{ ...row, discount: { ...discount, terms: { ...terms, percent: '3.00' } } }] }]) {
    post.mockResolvedValueOnce({ data: { ...data, ...patch } });
    await expect(checkSupplierAllocation('org-a', discountedEntry, allocations, signal)).rejects.toThrow('bank_supplier_review_invalid');
  }
  const group = { id: 'group-1', entryId: entry.id, bookingId: entry.bookingId, amount: '116.62', paymentDate: discountedEntry.bookingDate,
    bookedAt: '2026-10-03T12:00:00.000Z', bookedBy: 'Labor Admin', reversal: null, lines: [{ invoiceId: row.invoiceId, invoiceNumber: 'ER-42',
      supplierInvoiceNumber: row.invoiceNumber, amount: row.amount, discount: { amount: '2.38', percent: '2.00', baseAmount: '119.00', deadline: terms.deadline } }] };
  const operation = { kind: 'book' as const, preview: data, allocations };
  post.mockResolvedValueOnce({ data: group, replayed: false, organizationId: 'org-a' });
  await expect(writeSupplierAllocation('org-a', discountedEntry, operation, 'discount-book', signal)).resolves.toEqual(group);
  expect(post).toHaveBeenLastCalledWith(expect.stringContaining('/allocations'), expect.objectContaining({ confirmation: 'BOOK_SUPPLIER_BANK_ALLOCATION_WITH_DISCOUNT', allocations }), { retries: 0, signal });
  post.mockResolvedValueOnce({ data: { ...group, lines: [{ ...group.lines[0], discount: { ...group.lines[0].discount, amount: '2.37' } }] }, replayed: false, organizationId: 'org-a' });
  await expect(writeSupplierAllocation('org-a', discountedEntry, operation, 'discount-book', signal)).rejects.toThrow('bank_supplier_review_invalid');
});
