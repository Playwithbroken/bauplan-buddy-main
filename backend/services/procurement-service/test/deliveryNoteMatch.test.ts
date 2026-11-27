import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDeliveryNoteMatchProposal, type DeliveryOrderCandidate } from '../src/domain/deliveryNoteMatch';
import type { DeliveryNoteExtraction } from '../src/domain/deliveryNoteExtraction';

const note = (): DeliveryNoteExtraction => ({ kind: 'SUPPLIER_DELIVERY_NOTE', format: 'OCR', confidence: 0.95,
  deliveryNoteNumber: 'LS-1', deliveryDate: '2026-09-27', supplierName: 'Metall GmbH', orderReferences: ['BE-1'], reviewReasons: [],
  positions: [{ lineNumber: 1, description: 'Profil', deliveredQuantity: 2, unit: 'Stk.' }] });
const order = (): DeliveryOrderCandidate => ({ id: 'o1', organizationId: 'a', number: 'BE-1', version: 4,
  supplierId: 's1', supplierName: 'Metall GmbH', status: 'PARTIALLY_RECEIVED', deliveryNoteNumbers: ['LS-0'],
  lines: [{ id: 'l1', description: 'Profil', unit: 'C62', quantity: 10, receivedQuantity: 6 }] });

test('proposes a partial delivery with exact remaining quantity and version without mutating inputs', () => {
  const n = note(); const o = order(); const before = JSON.stringify([n, o]);
  const result = buildDeliveryNoteMatchProposal(n, 'a', [o]);
  assert.equal(result.decision, 'READY_FOR_CONFIRMATION');
  assert.equal(result.expectedOrderVersion, 4);
  assert.equal(result.lines[0].remainingQuantity, 2);
  assert.equal(JSON.stringify([n, o]), before);
});

test('rejects foreign tenants, similar references, supplier mismatch and ambiguous orders', () => {
  for (const orders of [[{ ...order(), organizationId: 'b' }], [{ ...order(), number: 'BE1' }],
    [{ ...order(), supplierName: 'Metall GmbH Service' }], [order(), { ...order(), id: 'o2' }]]) {
    assert.equal(buildDeliveryNoteMatchProposal(note(), 'a', orders).decision, 'REVIEW_REQUIRED');
  }
  assert.equal(buildDeliveryNoteMatchProposal(note(), 'a', [{ ...order(), organizationId: 'b' }]).orderId, null);
});

test('rejects wrong dimensions, excessive quantities, duplicate positions and ambiguous descriptions', () => {
  for (const change of [{ unit: 'm²' }, { deliveredQuantity: 5 }, { deliveredQuantity: 0 },
    { deliveredQuantity: NaN }, { deliveredQuantity: 0.0001 }, { description: 'Profil XL' }]) {
    const n = note(); Object.assign(n.positions[0], change);
    assert.equal(buildDeliveryNoteMatchProposal(n, 'a', [order()]).decision, 'REVIEW_REQUIRED');
  }
  const n = note(); n.positions.push({ ...n.positions[0], lineNumber: 2 });
  assert.ok(buildDeliveryNoteMatchProposal(n, 'a', [order()]).reasons.includes('ORDER_LINE_REUSED'));
  const o = order(); o.lines.push({ ...o.lines[0], id: 'l2' });
  assert.ok(buildDeliveryNoteMatchProposal(note(), 'a', [o]).reasons.includes('POSITION_NOT_UNIQUE'));
});

test('requires review for extraction warnings, low confidence, missing metadata and multiple orders', () => {
  for (const change of [{ reviewReasons: ['AMBIGUOUS_POSITION'] }, { confidence: 0.4 }, { confidence: NaN },
    { deliveryDate: '2026-02-31' }, { deliveryNoteNumber: '' }, { positions: [] }, { orderReferences: ['BE-1', 'BE-2'] }]) {
    assert.equal(buildDeliveryNoteMatchProposal({ ...note(), ...change }, 'a', [order()]).decision, 'REVIEW_REQUIRED');
  }
});

test('blocks already recorded supplier delivery notes across orders and closed orders', () => {
  const other = { ...order(), id: 'o2', number: 'BE-2', deliveryNoteNumbers: ['LS-1'] };
  assert.ok(buildDeliveryNoteMatchProposal(note(), 'a', [order(), other]).reasons.includes('DELIVERY_NOTE_ALREADY_RECEIVED'));
  for (const status of ['DRAFT', 'RECEIVED', 'CANCELLED']) {
    assert.ok(buildDeliveryNoteMatchProposal(note(), 'a', [{ ...order(), status }]).reasons.includes('ORDER_NOT_RECEIVABLE'));
  }
});

test('handles decimal quantities without binary floating-point overdelivery errors', () => {
  const n = note(); n.positions[0].deliveredQuantity = 0.2;
  const o = order(); o.lines[0].quantity = 0.3; o.lines[0].receivedQuantity = 0.1;
  const result = buildDeliveryNoteMatchProposal(n, 'a', [o]);
  assert.equal(result.decision, 'READY_FOR_CONFIRMATION');
  assert.equal(result.lines[0].remainingQuantity, 0);
});
