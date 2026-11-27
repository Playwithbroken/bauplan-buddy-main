import assert from 'node:assert/strict';
import test from 'node:test';
import { projectPurchaseOrderHistory } from '../src/domain/purchaseOrderHistory';

test('projects a cancellation without exposing raw audit payload', () => {
  const result = projectPurchaseOrderHistory({ id: 'e1', action: 'ORDER_CANCELLED', actorId: 'm1', actorRole: 'MANAGER', occurredAt: new Date('2026-09-04T12:00:00Z'), payload: { previousStatus: 'ORDERED', status: 'CANCELLED', previousVersion: 2, version: 3, reason: 'No longer needed', secret: 'MUST_NOT_LEAK' } });
  assert.deepEqual(result, { id: 'e1', action: 'ORDER_CANCELLED', actorId: 'm1', actorRole: 'MANAGER', occurredAt: '2026-09-04T12:00:00.000Z', fromStatus: 'ORDERED', toStatus: 'CANCELLED', previousVersion: 2, version: 3, reason: 'No longer needed', previousExpectedDate: null, expectedDate: null, previousTotalAmount: null, totalAmount: null, lineChanges: [], parentOrderId: null, parentOrderNumber: null, followUpOrderId: null, followUpOrderNumber: null, dispatchId: null, dispatchChannel: null, recipient: null, snapshotHash: null, orderVersion: null, confirmationId: null, confirmationNumber: null, confirmationStatus: null, isCurrentRevision: null });
  assert(!JSON.stringify(result).includes('MUST_NOT_LEAK'));
  assert(!('payload' in result));
});

test('projects an expected-date change without exposing unrelated audit data', () => {
  const result = projectPurchaseOrderHistory({ id: 'e4', action: 'ORDER_EXPECTED_DATE_CHANGED', actorId: 'm1', actorRole: 'MANAGER', occurredAt: new Date('2026-09-05T08:00:00Z'), payload: { previousVersion: 3, version: 4, previousExpectedDate: '2026-09-20', expectedDate: '2026-09-27', reason: 'Supplier delay', privateNote: 'MUST_NOT_LEAK' } });
  assert.equal(result.previousExpectedDate, '2026-09-20');
  assert.equal(result.expectedDate, '2026-09-27');
  assert.equal(result.reason, 'Supplier delay');
  assert(!JSON.stringify(result).includes('MUST_NOT_LEAK'));
});

test('projects only whitelisted commercial line changes', () => {
  const result = projectPurchaseOrderHistory({ id: 'e5', action: 'ORDER_COMMERCIAL_AMENDED', actorId: 'm1', actorRole: 'MANAGER', occurredAt: new Date('2026-09-05T09:00:00Z'), payload: { previousTotalAmount: '100', totalAmount: '125', reason: 'Quantity correction', lineChanges: [{ purchaseOrderLineId: 'l1', inventoryItemId: 'i1', sku: 'MAT-1', itemName: 'Beam', previousQuantity: '2', quantity: '2.5', previousUnitPrice: '50', unitPrice: '50', previousTotalPrice: '100', totalPrice: '125', supplierSecret: 'MUST_NOT_LEAK' }] } });
  assert.equal(result.previousTotalAmount, '100'); assert.equal(result.totalAmount, '125'); assert.equal(result.lineChanges.length, 1);
  assert.deepEqual(result.lineChanges[0], { purchaseOrderLineId: 'l1', inventoryItemId: 'i1', sku: 'MAT-1', itemName: 'Beam', previousQuantity: '2', quantity: '2.5', previousUnitPrice: '50', unitPrice: '50', previousTotalPrice: '100', totalPrice: '125' });
  assert(!JSON.stringify(result).includes('MUST_NOT_LEAK'));
});

test('projects follow-up links in both history directions', () => {
  const source = projectPurchaseOrderHistory({ id: 'e6', action: 'ORDER_FOLLOW_UP_CREATED', actorId: 'm1', actorRole: 'MANAGER', occurredAt: new Date(), payload: { previousVersion: 4, version: 5, followUpOrderId: 'o2', followUpOrderNumber: 'BE-2', secret: 'MUST_NOT_LEAK' } });
  const child = projectPurchaseOrderHistory({ id: 'e7', action: 'ORDER_CREATED', actorId: 'm1', actorRole: 'MANAGER', occurredAt: new Date(), payload: { parentOrderId: 'o1', parentOrderNumber: 'BE-1' } });
  assert.equal(source.followUpOrderId, 'o2'); assert.equal(source.followUpOrderNumber, 'BE-2'); assert.equal(source.parentOrderId, null);
  assert.equal(child.parentOrderId, 'o1'); assert.equal(child.parentOrderNumber, 'BE-1'); assert.equal(child.followUpOrderId, null);
  assert(!JSON.stringify(source).includes('MUST_NOT_LEAK'));
});

test('projects dispatch and supplier-confirmation evidence without raw snapshots', () => {
  const dispatch = projectPurchaseOrderHistory({ id: 'e8', action: 'ORDER_DISPATCHED', actorId: 'm1', actorRole: 'MANAGER', occurredAt: new Date(), payload: { dispatchId: 'd1', orderVersion: 4, channel: 'EMAIL', recipient: 'orders@example.test', snapshotHash: 'abc', snapshot: { secret: 'MUST_NOT_LEAK' } } });
  const confirmation = projectPurchaseOrderHistory({ id: 'e9', action: 'SUPPLIER_ORDER_CONFIRMATION_RECORDED', actorId: 'm1', actorRole: 'MANAGER', occurredAt: new Date(), payload: { confirmationId: 'c1', confirmationNumber: 'AB-22', confirmationStatus: 'DEVIATION', dispatchId: 'd1', orderVersion: 4, isCurrentRevision: false, secret: 'MUST_NOT_LEAK' } });
  assert.equal(dispatch.dispatchId, 'd1'); assert.equal(dispatch.orderVersion, 4); assert.equal(dispatch.dispatchChannel, 'EMAIL'); assert.equal(dispatch.recipient, 'orders@example.test'); assert.equal(dispatch.snapshotHash, 'abc');
  assert.equal(confirmation.confirmationId, 'c1'); assert.equal(confirmation.confirmationStatus, 'DEVIATION'); assert.equal(confirmation.isCurrentRevision, false);
  assert(!JSON.stringify(dispatch).includes('MUST_NOT_LEAK')); assert(!JSON.stringify(confirmation).includes('MUST_NOT_LEAK'));
});

test('infers only the approval transition defined by the operation', () => {
  const result = projectPurchaseOrderHistory({ id: 'e2', action: 'ORDER_APPROVED', actorId: 'a1', actorRole: 'ADMIN', occurredAt: new Date('2026-09-04T13:00:00Z'), payload: { previousVersion: 1, version: 2 } });
  assert.equal(result.fromStatus, 'PENDING_APPROVAL');
  assert.equal(result.toStatus, 'ORDERED');
  assert.equal(result.reason, null);
});

test('keeps undocumented creation fields null and rejects unrelated actions', () => {
  const result = projectPurchaseOrderHistory({ id: 'e3', action: 'ORDER_CREATED', actorId: 'a1', actorRole: 'ADMIN', occurredAt: new Date(), payload: { number: 'BE-1' } });
  assert.equal(result.fromStatus, null); assert.equal(result.toStatus, null); assert.equal(result.version, null);
  assert.throws(() => projectPurchaseOrderHistory({ id: 'x', action: 'SUPPLIER_INVOICE_CREATED', actorId: 'x', actorRole: 'ADMIN', occurredAt: new Date(), payload: {} }), /purchase_order_history_action_invalid/);
});
