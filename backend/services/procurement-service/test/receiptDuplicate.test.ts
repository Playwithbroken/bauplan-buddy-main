import assert from 'node:assert/strict';
import test from 'node:test';
import type { Prisma } from '@bauplan/database';
import { assertNoDuplicateReceipt, normalizeDeliveryNoteNumber } from '../src/domain/receiptDuplicate';

test('normalizes whitespace and case, but preserves meaningful number punctuation', () => {
  assert.equal(normalizeDeliveryNoteNumber('  LS-1   A '), 'ls-1 a');
  assert.notEqual(normalizeDeliveryNoteNumber('LS-1'), normalizeDeliveryNoteNumber('LS1'));
});
test('checks completed receipts for the same organization and supplier', async () => {
  let query: unknown;
  const transaction = { goodsReceipt: { findMany: async (args: unknown) => { query = args; return [{ supplierDeliveryNoteNumber: ' LS-1 ' }]; } } } as unknown as Prisma.TransactionClient;
  await assert.rejects(assertNoDuplicateReceipt(transaction, 'company-a', 'supplier-a', 'ls-1'), /supplier_delivery_note_already_received/);
  assert.deepEqual(query, { where: { organizationId: 'company-a', status: 'COMPLETED', supplierDeliveryNoteNumber: { not: null },
    purchaseOrder: { supplierId: 'supplier-a', organizationId: 'company-a' } }, select: { supplierDeliveryNoteNumber: true } });
  await assertNoDuplicateReceipt(transaction, 'company-a', 'supplier-a', 'LS-2');
});
test('does not invent reference-based duplicate protection for missing numbers', async () => {
  const transaction = { goodsReceipt: { findMany: async () => { throw new Error('unexpected query'); } } } as unknown as Prisma.TransactionClient;
  for (const number of [undefined, null, '', '  ']) await assertNoDuplicateReceipt(transaction, 'a', 's', number);
});
