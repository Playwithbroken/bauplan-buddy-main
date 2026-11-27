import assert from 'node:assert/strict';
import test from 'node:test';
import { parseProcurementMigrationSource } from '../src/domain/procurementMigration';
import { verifyProcurementMigration } from '../src/domain/procurementMigrationVerification';

const source = () => {
  const parsed = parseProcurementMigrationSource({
    schemaVersion: 1,
    exportedAt: '2026-08-31T12:00:00.000Z',
    purchaseOrders: [{
      id: 'order-1',
      number: 'BE-1',
      scope: 'company',
      projectId: null,
      costCenterId: 'KST-1',
      supplierName: 'Lieferant',
      status: 'ordered',
      priority: 'medium',
      orderDate: '2026-08-30',
      requiredDate: '2026-09-01',
      confirmedDeliveryDate: null,
      deliveryAddress: 'Lager',
      requestedBy: 'Admin',
      approvedBy: 'Admin',
      notes: '',
      createdAt: '2026-08-30T08:00:00.000Z',
      updatedAt: '2026-08-30T09:00:00.000Z',
      lines: [{
        id: 'line-1',
        description: 'Material',
        quantity: 2,
        unit: 'Stk',
        unitPrice: 10,
        projectPhaseId: null,
      }],
    }],
    goodsReceipts: [],
    supplierInvoices: [],
  });
  assert.equal(parsed.ok, true);
  if (!parsed.ok) throw new Error('fixture_invalid');
  return parsed.value;
};

test('verifies the receipt hash, counts and exact imported source identities', () => {
  const value = source();
  const first = verifyProcurementMigration(value, null, {
    purchaseOrders: [], goodsReceipts: [], supplierInvoices: [],
  });
  const verified = verifyProcurementMigration(value, {
    id: 'receipt-1',
    sourceHash: first.sourceHash,
    purchaseOrderCount: 1,
    goodsReceiptCount: 0,
    supplierInvoiceCount: 0,
    importedBy: 'admin-1',
    importedAt: new Date('2026-08-31T12:01:00.000Z'),
  }, {
    purchaseOrders: ['order-1'], goodsReceipts: [], supplierInvoices: [],
  });

  assert.equal(verified.status, 'verified');
  assert.equal(verified.verified, true);
});

test('reports missing and unexpected imported identities', () => {
  const value = source();
  const hash = verifyProcurementMigration(value, null, {
    purchaseOrders: [], goodsReceipts: [], supplierInvoices: [],
  }).sourceHash;
  const result = verifyProcurementMigration(value, {
    id: 'receipt-1',
    sourceHash: hash,
    purchaseOrderCount: 1,
    goodsReceiptCount: 0,
    supplierInvoiceCount: 0,
    importedBy: 'admin-1',
    importedAt: new Date(),
  }, {
    purchaseOrders: ['other-order'], goodsReceipts: [], supplierInvoices: [],
  });

  assert.equal(result.status, 'record_mismatch');
  assert.deepEqual(result.checks.purchaseOrders.missingLocalIds, ['order-1']);
  assert.deepEqual(result.checks.purchaseOrders.unexpectedLocalIds, ['other-order']);
});
