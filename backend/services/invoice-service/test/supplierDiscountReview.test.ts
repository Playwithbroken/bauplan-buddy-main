import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSupplierDiscountTerms, reviewSupplierDiscount } from '../src/domain/supplierDiscountReview';
import { parseSupplierAllocationBooking } from '../src/domain/supplierBankAllocation';

const terms = { percent: '2.00', baseAmount: '119.00', deadline: '2026-11-11', confirmedOnOriginal: true } as const;
const scenario = { terms, amount: '116.62', payable: '119.00', invoiceDate: '2026-11-01', paymentDate: '2026-11-11', invoiceEligible: true, previousPayment: false };

test('supplier discount compares the exact discounted amount and accepts the deadline day', () => {
  assert.deepEqual(reviewSupplierDiscount(scenario), { terms, status: 'matches', discountAmount: '2.38', expectedPayment: '116.62', difference: '0.00' });
  assert.equal(reviewSupplierDiscount({ ...scenario, paymentDate: '2026-11-12' }).status, 'expired');
  assert.equal(reviewSupplierDiscount({ ...scenario, amount: '116.63' }).difference, '-0.01');
  assert.equal(reviewSupplierDiscount({ ...scenario, amount: '116.61' }).difference, '0.01');
  const rounded = reviewSupplierDiscount({ ...scenario, payable: '100.50', amount: '99.49', terms: { ...terms, baseAmount: '100.50', percent: '1.00' } });
  assert.equal(rounded.discountAmount, '1.01');
  assert.equal(rounded.status, 'matches');
  const itemBase = reviewSupplierDiscount({ ...scenario, amount: '118.00', terms: { ...terms, baseAmount: '50.00' } });
  assert.equal(itemBase.status, 'matches');
});

test('supplier discount requires verified input and marks unsupported cases without a calculated clearing amount', () => {
  for (const patch of [{ percent: '100.00' }, { percent: '0.00' }, { percent: '2.005' }, { baseAmount: '0.00' }, { deadline: '2026-02-30' }, { confirmedOnOriginal: false }]) {
    assert.throws(() => parseSupplierDiscountTerms({ ...terms, ...patch }), /supplier_bank_discount_input_invalid/);
  }
  for (const [patch, status] of [
    [{ previousPayment: true }, 'previous_payment'],
    [{ invoiceEligible: false }, 'invoice_not_eligible'],
    [{ invoiceDate: '2026-11-12' }, 'deadline_before_invoice'],
    [{ payable: '118.00' }, 'base_exceeds_payable'],
    [{ terms: { ...terms, baseAmount: '0.01' } }, 'invalid_discount_amount'],
  ] as const) {
    const result = reviewSupplierDiscount({ ...scenario, ...patch });
    assert.equal(result.status, status);
    assert.equal(result.expectedPayment, null);
  }
  assert.throws(() => parseSupplierAllocationBooking({ confirmation: 'BOOK_SUPPLIER_BANK_ALLOCATION', expectedSourceSha256: 'a'.repeat(64),
    expectedFingerprint: 'b'.repeat(64), idempotencyKey: 'supplier-review-only', allocations: [{ invoiceId: 'a-1', amount: '116.62', discount: terms }] }), /supplier_bank_allocation_input_invalid/);
  const explicit = { confirmation: 'BOOK_SUPPLIER_BANK_ALLOCATION_WITH_DISCOUNT', expectedSourceSha256: 'a'.repeat(64), expectedFingerprint: 'b'.repeat(64), idempotencyKey: 'supplier-discount' };
  assert.deepEqual(parseSupplierAllocationBooking({ ...explicit, allocations: [{ invoiceId: 'a-1', amount: '116.62', discount: terms }] }).allocations[0].discount, terms);
  assert.throws(() => parseSupplierAllocationBooking({ ...explicit, allocations: [{ invoiceId: 'a-1', amount: '116.62' }] }), /supplier_bank_allocation_input_invalid/);
});
