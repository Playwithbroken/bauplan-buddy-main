import type { Prisma } from '@bauplan/database';

// Keep punctuation: LS-12 and LS12 can be distinct supplier references.
export const normalizeDeliveryNoteNumber = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');

// All callers must use SERIALIZABLE transactions, including the first-import path.
// The predicate read also protects concurrent receipts on different orders.
export const assertNoDuplicateReceipt = async (transaction: Prisma.TransactionClient, organizationId: string,
  supplierId: string, number: string | null | undefined) => {
  if (!number?.trim()) return; // Legacy manual receipts can lack a supplier number.
  const key = normalizeDeliveryNoteNumber(number);
  const existing = await transaction.goodsReceipt.findMany({ where: {
    organizationId, status: 'COMPLETED', supplierDeliveryNoteNumber: { not: null },
    purchaseOrder: { supplierId, organizationId },
  }, select: { supplierDeliveryNoteNumber: true } });
  if (existing.some(receipt => normalizeDeliveryNoteNumber(receipt.supplierDeliveryNoteNumber!) === key)) {
    throw new Error('supplier_delivery_note_already_received');
  }
};
