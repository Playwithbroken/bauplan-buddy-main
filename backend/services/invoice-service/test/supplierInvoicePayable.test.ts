import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSupplierPayableConfirmation } from '../src/domain/supplierInvoicePayable';

const source = { confirmation: 'CONFIRM_PAYABLE_FROM_ORIGINAL', amount: '119.00', expectedRevision: 0, originalSha256: 'a'.repeat(64) };

test('supplier payable accepts exact positive cents bound to an original and requires a reason only for corrections', () => {
  assert.deepEqual(parseSupplierPayableConfirmation(source), { amount: '119.00', expectedRevision: 0, originalSha256: source.originalSha256, reason: null });
  assert.equal(parseSupplierPayableConfirmation({ ...source, expectedRevision: 1, reason: '  Im Original geprüft  ' })?.reason, 'Im Original geprüft');
  for (const invalid of [{ amount: '0.00' }, { amount: '119.001' }, { amount: 119 }, { amount: '-1.00' }, { amount: '12345678901234567.00' },
    { expectedRevision: -1 }, { expectedRevision: 1 }, { originalSha256: 'unverified' }, { reason: 'Nicht beim Erstnachweis' }, { currency: 'EUR' }]) {
    assert.equal(parseSupplierPayableConfirmation({ ...source, ...invalid }), null);
  }
});
