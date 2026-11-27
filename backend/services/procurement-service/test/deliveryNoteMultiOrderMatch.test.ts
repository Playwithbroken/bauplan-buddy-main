import assert from 'node:assert/strict';
import test from 'node:test';
import type { DeliveryNoteExtraction } from '../src/domain/deliveryNoteExtraction';
import type { DeliveryOrderCandidate } from '../src/domain/deliveryNoteMatch';
import { buildMultiOrderDeliveryProposal } from '../src/domain/deliveryNoteMultiOrderMatch';

const fixture = () => {
  const note: DeliveryNoteExtraction = { kind: 'SUPPLIER_DELIVERY_NOTE', format: 'OCR', confidence: 0.95,
    deliveryNoteNumber: 'LS-COMMON', deliveryDate: '2026-09-28', supplierName: 'Metall GmbH',
    orderReferences: ['BE-1', 'BE-2'], reviewReasons: ['MULTIPLE_ORDERS_REQUIRE_ALLOCATION'],
    positions: [{ lineNumber: 1, description: 'Profil', deliveredQuantity: 2, unit: 'Stk.' },
      { lineNumber: 2, description: 'Profil', deliveredQuantity: 3, unit: 'Stk.' }] };
  const orders: DeliveryOrderCandidate[] = [1, 2].map(id => ({ id: `o${id}`, organizationId: 'a', number: `BE-${id}`,
    version: id, supplierId: 's1', supplierName: 'Metall GmbH', status: 'PARTIALLY_RECEIVED', deliveryNoteNumbers: [],
    lines: [{ id: `l${id}`, description: 'Profil', unit: 'C62', quantity: 10, receivedQuantity: id === 1 ? 6 : 5 }] }));
  const assignments = [1, 2].map(id => ({ deliveryLineNumber: id, orderId: `o${id}`, orderLineId: `l${id}` }));
  return { note, orders, assignments };
};

test('allocates identical descriptions explicitly across two orders without changing original data', () => {
  const f = fixture(); const original = JSON.stringify(f);
  const result = buildMultiOrderDeliveryProposal(f.note, 'a', f.orders, f.assignments);
  assert.equal(result.decision, 'READY_FOR_CONFIRMATION');
  assert.deepEqual(result.lines.map(line => [line.orderId, line.deliveredQuantity, line.remainingQuantity]), [['o1', 2, 2], ['o2', 3, 2]]);
  assert.deepEqual(result.expectedOrderVersions, [{ orderId: 'o1', version: 1 }, { orderId: 'o2', version: 2 }]);
  assert.equal(JSON.stringify(f), original);
});

test('requires complete unique source and target assignments', () => {
  const f = fixture();
  for (const assignments of [[], f.assignments.slice(0, 1), [f.assignments[0], f.assignments[0]],
    [...f.assignments, f.assignments[0]], [{ ...f.assignments[0], orderLineId: 'l2' }, f.assignments[1]],
    [f.assignments[0], { ...f.assignments[1], orderId: 'o1', orderLineId: 'l1' }]]) {
    assert.equal(buildMultiOrderDeliveryProposal(f.note, 'a', f.orders, assignments).decision, 'REVIEW_REQUIRED');
  }
});

test('never removes other extraction warnings or bypasses quantity and unit checks', () => {
  for (const change of ['warning', 'confidence', 'quantity', 'unit', 'duplicate-source']) {
    const f = fixture();
    if (change === 'warning') f.note.reviewReasons.push('AMBIGUOUS_POSITION');
    if (change === 'confidence') f.note.confidence = 0.4;
    if (change === 'quantity') f.note.positions[1].deliveredQuantity = 6;
    if (change === 'unit') f.note.positions[1].unit = 'kg';
    if (change === 'duplicate-source') f.note.positions[1].lineNumber = 1;
    assert.equal(buildMultiOrderDeliveryProposal(f.note, 'a', f.orders, f.assignments).decision, 'REVIEW_REQUIRED');
  }
});

test('rejects foreign tenants, ambiguous references, closed orders and distinct supplier identities', () => {
  for (const change of ['tenant', 'supplier', 'closed', 'reference', 'ambiguous']) {
    const f = fixture();
    if (change === 'tenant') f.orders[1].organizationId = 'b';
    if (change === 'supplier') f.orders[1].supplierId = 's2'; // Same display name is not sufficient.
    if (change === 'closed') f.orders[1].status = 'RECEIVED';
    if (change === 'reference') f.note.orderReferences[1] = 'BE2';
    if (change === 'ambiguous') f.orders.push({ ...f.orders[1], id: 'o3' });
    assert.equal(buildMultiOrderDeliveryProposal(f.note, 'a', f.orders, f.assignments).decision, 'REVIEW_REQUIRED');
  }
});

test('keeps duplicate-note protection across all supplier orders, including unrelated ones', () => {
  const f = fixture(); f.orders.push({ ...f.orders[0], id: 'old', number: 'BE-OLD', status: 'RECEIVED', deliveryNoteNumbers: [' ls-common '] });
  const result = buildMultiOrderDeliveryProposal(f.note, 'a', f.orders, f.assignments);
  assert.equal(result.decision, 'REVIEW_REQUIRED');
  assert.ok(result.reasons.includes('DELIVERY_NOTE_ALREADY_RECEIVED'));
});
