import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readBankSnapshot, renderBankHandover, type BankHandoverRow } from '../src/domain/bankHandover';
import { handoverSnapshot } from '../src/domain/accountingHandover';

const receipt: BankHandoverRow = {
  key: 'receipt:r1', kind: 'customerReceipts', entryId: 'bank-r1', bookingDate: '2026-10-12', bookingId: 'BANK-11',
  detailNumber: '', number: 'RE-11', reference: '', partner: 'Metallbau Müller', amount: '100.00', discount: '0.00',
};
const supplier: BankHandoverRow = {
  ...receipt, key: 'supplier-allocation:a1:i1', kind: 'supplierPayments', entryId: 'bank-sp', bookingId: 'BANK-25', detailNumber: '2',
  number: 'ER-12', reference: 'LIEF-12', partner: '=Lackiererei; "Müller"', amount: '116.62', discount: '2.38',
};
const refund: BankHandoverRow = {
  ...receipt, key: 'refund:f1', kind: 'customerRefunds', entryId: 'bank-f1', bookingId: 'BANK-27', amount: '90.00',
};

test('exports all directions and records discount only on the linked payment row', () => {
  const source = readBankSnapshot(handoverSnapshot([receipt, refund, supplier]));
  const { csv, addedCount } = renderBankHandover([], source);
  assert.equal(addedCount, 3);
  assert.match(csv, /"Kundenzahlung"/);
  assert.match(csv, /"Kundenrückzahlung"/);
  assert.match(csv, /"Lieferantenzahlung";"2026-10-12";"BANK-25";2;"ER-12";"LIEF-12";"'=Lackiererei; ""Müller""";116,62;2,38;"bank-sp"/);
  assert.equal(csv.match(/2,38/g)?.length, 1);
});

test('detects removals and reassignment even when the booking reference and amount stay the same', () => {
  const current = [{ ...receipt, entryId: 'other-bank-entry' }, supplier];
  const result = renderBankHandover([receipt, refund, supplier], current);
  assert.deepEqual([result.addedCount, result.changedCount, result.removedCount], [0, 1, 1]);
  assert.match(result.csv, /"Geändert";"receipt:r1";.*"other-bank-entry";.*"bank-r1"/);
  assert.match(result.csv, /"Entfallen";"refund:f1";"Kundenrückzahlung";.*90,00/);
  assert.doesNotMatch(result.csv, /"Lieferantenzahlung"/);
});

test('rejects mixed snapshot schemas, duplicates and discounts on customer movements', () => {
  assert.throws(() => readBankSnapshot(handoverSnapshot([{ ...receipt, key: 'OUTGOING:abc' }])), /snapshot_invalid/);
  assert.throws(() => readBankSnapshot(handoverSnapshot([{ ...receipt, discount: '2.38' }])), /snapshot_invalid/);
  assert.throws(() => renderBankHandover([], [receipt, receipt]), /snapshot_invalid/);
});
