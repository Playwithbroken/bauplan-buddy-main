import assert from 'node:assert/strict';
import test from 'node:test';
import { parseProcurementRehearsalFixture } from './procurement-rehearsal-core';

const fixture = () => ({
  schemaVersion: 1,
  kind: 'bauplan-procurement-migration-rehearsal',
  generatedAt: '2035-01-03T08:00:00.000Z',
  sourceRecordCount: { purchaseOrders: 1, goodsReceipts: 0, supplierInvoices: 0 },
  syntheticProjectIds: ['SYN-PROJECT-0001'],
  source: {
    schemaVersion: 1,
    exportedAt: '2035-01-03T08:00:00.000Z',
    purchaseOrders: [{
      id: 'SYN-ORDER-0001', number: 'BE-TEST-0001', scope: 'project',
      projectId: 'SYN-PROJECT-0001', costCenterId: 'SYN-COST-CENTER-0001',
      supplierName: 'SYN-SUPPLIER-0001', status: 'ordered', priority: 'medium',
      orderDate: '2035-01-01', requiredDate: '2035-01-10', confirmedDeliveryDate: null,
      deliveryAddress: 'SYN-DELIVERY-0001', requestedBy: 'SYN-PERSON-0001',
      approvedBy: 'SYN-PERSON-0002', notes: 'SYNTHETIC-NOTE',
      createdAt: '2035-01-01T08:00:00.000Z', updatedAt: '2035-01-02T08:00:00.000Z',
      lines: [{
        id: 'SYN-ORDER-LINE-0001', description: 'SYN-MATERIAL-0001', quantity: 2,
        unit: 'Stk', unitPrice: 10, projectPhaseId: 'SYN-PHASE-0001',
      }],
    }],
    goodsReceipts: [],
    supplierInvoices: [],
  },
});

test('accepts a strict synthetic procurement rehearsal fixture', () => {
  const result = parseProcurementRehearsalFixture(fixture());
  assert.equal(result.ok, true);
});

test('rejects raw identities, text and dates', () => {
  const unsafe = fixture();
  unsafe.source.purchaseOrders[0].supplierName = 'Real Supplier GmbH';
  unsafe.source.purchaseOrders[0].notes = 'Customer secret';
  unsafe.source.purchaseOrders[0].orderDate = '2026-08-01';
  unsafe.source.purchaseOrders[0].lines[0].unit = 'Customer custom unit';
  const result = parseProcurementRehearsalFixture(unsafe);
  assert.equal(result.ok, false);
  if (result.ok) return;
  assert.ok(result.errors.some((error) => error.includes('supplierName')));
  assert.ok(result.errors.some((error) => error.includes('notes')));
  assert.ok(result.errors.some((error) => error.includes('unshifted date')));
  assert.ok(result.errors.some((error) => error.includes('unit is not approved')));
});
