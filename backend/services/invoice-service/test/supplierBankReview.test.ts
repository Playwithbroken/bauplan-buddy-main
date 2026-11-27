import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bankPurposeReferences, bankRecipientMatches, parseSupplierBankReviewQuery } from '../src/domain/supplierBankReview';

test('purpose references use whole tokens, retain common punctuation and cap automatic lookup', () => {
  assert.deepEqual(bankPurposeReferences('Rechnungen RE-42, A_321/3; RE-42\n123.05'), ['RE-42', 'A_321/3', '123.05']);
  assert.deepEqual(bankPurposeReferences('Sammelüberweisung ohne Nummer 1 99'), []);
  assert.equal(bankPurposeReferences(Array.from({length: 60}, (_, index) => 'RE-' + index).join(' ')).length, 40);
});

test('manual references remain literal, and recipient signals require the normalized whole name', () => {
  assert.deepEqual(parseSupplierBankReviewQuery({ invoiceNumber: ' RE_%42 ', supplierName: ' Bau GmbH ' }), { invoiceNumber: 'RE_%42', supplierName: 'Bau GmbH' });
  for (const query of [{ invoiceNumber: ['a', 'b'] }, { supplierName: '  ' }, { supplierName: 'GmbH\nNord' }, { amount: '119.00' }]) assert.throws(() => parseSupplierBankReviewQuery(query));
  assert.equal(bankRecipientMatches('  BAU\u00a0 GmbH ', 'Bau GmbH'), true);
  assert.equal(bankRecipientMatches('Bau', 'Bau GmbH'), false);
  assert.equal(bankRecipientMatches('', ''), false);
});
