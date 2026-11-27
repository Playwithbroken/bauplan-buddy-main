import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deriveSupplierConfirmationStatus,
  hashPurchaseOrderDispatchSnapshot,
  type PurchaseOrderDispatchSnapshot,
} from '../src/domain/purchaseOrderDispatch';

const snapshot: PurchaseOrderDispatchSnapshot = {
  schemaVersion: 1,
  order: { id: 'o1', number: 'BE-1', version: 3, status: 'ORDERED', projectId: null, orderDate: '2026-09-07T08:00:00.000Z', expectedDate: '2026-09-15T00:00:00.000Z', totalAmount: '100.00', currency: 'EUR', deliveryAddress: null, notes: null },
  supplier: { id: 's1', code: 'L-1', name: 'Lieferant', contactPerson: null, email: null, phone: null, address: null, paymentTerms: null },
  lines: [{ id: 'l1', inventoryItemId: 'i1', sku: 'M-1', name: 'Material', unit: 'St', quantity: '2', unitPrice: '50', totalPrice: '100' }],
};

test('dispatch snapshot hashing is deterministic and sensitive to commercial changes', () => {
  const hash = hashPurchaseOrderDispatchSnapshot(snapshot);
  assert.equal(hash.length, 64);
  assert.equal(hash, hashPurchaseOrderDispatchSnapshot(structuredClone(snapshot)));
  assert.notEqual(hash, hashPurchaseOrderDispatchSnapshot({ ...snapshot, order: { ...snapshot.order, totalAmount: '101.00' } }));
});

test('confirmation result is derived from the dispatched revision', () => {
  const base = { accepted: true, dispatchedExpectedDate: snapshot.order.expectedDate, confirmedExpectedDate: '2026-09-15', dispatchedTotalAmount: '100.00', confirmedTotalAmount: 100, dispatchedCurrency: 'EUR', confirmedCurrency: 'eur' };
  assert.equal(deriveSupplierConfirmationStatus(base), 'CONFIRMED');
  assert.equal(deriveSupplierConfirmationStatus({ ...base, confirmedExpectedDate: '2026-09-16' }), 'DEVIATION');
  assert.equal(deriveSupplierConfirmationStatus({ ...base, confirmedTotalAmount: 110 }), 'DEVIATION');
  assert.equal(deriveSupplierConfirmationStatus({ ...base, accepted: false }), 'REJECTED');
});
