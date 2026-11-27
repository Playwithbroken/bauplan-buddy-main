import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateProcurementMigrationHash,
  parseProcurementMigrationSource,
  stableProcurementCode,
} from '../src/domain/procurementMigration';

const validSource = () => ({
  schemaVersion: 1,
  exportedAt: '2026-08-30T12:00:00.000Z',
  purchaseOrders: [{
    id: 'order-1',
    number: 'BE-2026-0001',
    scope: 'project',
    projectId: 'project-1',
    costCenterId: 'KST-PROJ',
    supplierName: 'Stahlhandel Nord',
    status: 'partially_received',
    priority: 'high',
    orderDate: '2026-08-01',
    requiredDate: '2026-08-20',
    confirmedDeliveryDate: null,
    deliveryAddress: 'Baustelle 1',
    requestedBy: 'Bauleitung',
    approvedBy: 'Chef',
    notes: '',
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-02T08:00:00.000Z',
    lines: [{
      id: 'line-1',
      description: 'Stahltraeger',
      quantity: 10,
      unit: 'Stk',
      unitPrice: 100,
      projectPhaseId: 'phase-1',
    }],
  }],
  goodsReceipts: [{
    id: 'receipt-1',
    number: 'WE-2026-0001',
    purchaseOrderId: 'order-1',
    supplierDeliveryNoteNumber: 'LS-1',
    receivedAt: '2026-08-02T08:00:00.000Z',
    receivedBy: 'Bauleitung',
    notes: '',
    lines: [{ purchaseOrderLineId: 'line-1', quantity: 4 }],
  }],
  supplierInvoices: [{
    id: 'invoice-1',
    number: 'ER-1',
    supplierName: 'Stahlhandel Nord',
    purchaseOrderId: 'order-1',
    invoiceDate: '2026-08-02',
    dueDate: '2026-09-01',
    taxRate: 19,
    status: 'approved',
    createdBy: 'Buchhaltung',
    approvedBy: 'Chef',
    paidAt: null,
    createdAt: '2026-08-02T09:00:00.000Z',
    updatedAt: '2026-08-02T10:00:00.000Z',
    lines: [{
      id: 'invoice-line-1',
      purchaseOrderLineId: 'line-1',
      description: 'Stahltraeger',
      quantity: 4,
      unit: 'Stk',
      unitPrice: 100,
    }],
  }],
});

test('accepts a consistent local procurement source and hashes canonical data', () => {
  const first = parseProcurementMigrationSource(validSource());
  const reordered = validSource() as Record<string, unknown>;
  const second = parseProcurementMigrationSource({
    supplierInvoices: reordered.supplierInvoices,
    goodsReceipts: reordered.goodsReceipts,
    purchaseOrders: reordered.purchaseOrders,
    exportedAt: reordered.exportedAt,
    schemaVersion: reordered.schemaVersion,
  });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  if (!first.ok || !second.ok) return;
  assert.equal(calculateProcurementMigrationHash(first.value).length, 64);
  assert.equal(
    calculateProcurementMigrationHash(first.value),
    calculateProcurementMigrationHash(second.value),
  );
});

test('rejects over-receipt and an approved invoice without received quantity', () => {
  const source = validSource();
  source.goodsReceipts[0].lines[0].quantity = 11;
  source.supplierInvoices[0].lines[0].quantity = 12;
  const result = parseProcurementMigrationSource(source);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.errors.some((error) => error.includes('received quantity exceeds')));
  assert.ok(result.errors.some((error) => error.includes('approved supplier invoice')));
});

test('rejects unknown fields instead of silently accepting a different schema', () => {
  const source = { ...validSource(), organizationId: 'attacker-selected-tenant' };
  const result = parseProcurementMigrationSource(source);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.errors.some((error) => error.includes('organizationId is unknown')));
});

test('stable master-data codes normalize spelling case', () => {
  assert.equal(
    stableProcurementCode('SUP', ' Stahlhandel Nord '),
    stableProcurementCode('SUP', 'stahlhandel nord'),
  );
});

test('rejects an empty source so it cannot consume the one-time import receipt', () => {
  const result = parseProcurementMigrationSource({
    schemaVersion: 1,
    exportedAt: '2026-08-30T12:00:00.000Z',
    purchaseOrders: [],
    goodsReceipts: [],
    supplierInvoices: [],
  });
  assert.equal(result.ok, false);
});
