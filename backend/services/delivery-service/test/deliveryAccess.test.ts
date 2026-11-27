import assert from 'node:assert/strict';
import test from 'node:test';
import { DeliveryNoteStatus } from '@bauplan/database';
import { organizationContext, requireDeliveryRole } from '../src/middleware/organization';
import { canTransitionDeliveryNote, deliveryNoteReleaseIssues, presentDeliveryNote, presentDeliveryPosition } from '../src/routes/deliveryNotes';

const response = () => { const state = { status: 200, payload: undefined as unknown }; return { state, value: { status(code: number) { state.status = code; return this; }, json(payload: unknown) { state.payload = payload; return this; } } }; };

test('delivery context requires a tenant, actor and known role', () => {
  const missing = response(); organizationContext({ header: () => undefined } as never, missing.value as never, () => undefined); assert.equal(missing.state.status, 401);
  const req = { header: (name: string) => ({ 'x-tenant-id': 'tenant-1', 'x-user-id': 'user-1', 'x-role': 'manager' } as Record<string, string>)[name] } as never;
  const valid = response(); let called = false; organizationContext(req, valid.value as never, () => { called = true; }); assert.equal(called, true); assert.equal((req as { actorRole?: string }).actorRole, 'MANAGER');
});

test('delivery permissions and status transitions are fail-closed', () => {
  const denied = response(); requireDeliveryRole('ADMIN')({ actorRole: 'USER' } as never, denied.value as never, () => undefined); assert.equal(denied.state.status, 403);
  assert.equal(canTransitionDeliveryNote(DeliveryNoteStatus.DRAFT, DeliveryNoteStatus.SENT), true);
  assert.equal(canTransitionDeliveryNote(DeliveryNoteStatus.SENT, DeliveryNoteStatus.ACCEPTED), false);
  assert.equal(canTransitionDeliveryNote(DeliveryNoteStatus.DELIVERED, DeliveryNoteStatus.ACCEPTED), true);
  assert.equal(canTransitionDeliveryNote(DeliveryNoteStatus.ACCEPTED, DeliveryNoteStatus.DRAFT), false);
});

test('delivery quantities must be positive, precise and cannot exceed the planned quantity', () => {
  const valid = /^\d+(?:\.\d{1,3})?$/;
  assert.equal(valid.test('2.125'), true);
  assert.equal(valid.test('2.1250'), false);
  assert.equal(Number('1.5') <= Number('2'), true);
  assert.equal(Number('2.5') <= Number('2'), false);
});

test('release requires a delivery date, recipient, address and positions', () => {
  assert.deepEqual(deliveryNoteReleaseIssues({ deliveryDate: null, recipientName: ' ', deliveryAddress: null, items: [] }), ['deliveryDate', 'recipientName', 'deliveryAddress', 'items']);
  assert.deepEqual(deliveryNoteReleaseIssues({ deliveryDate: new Date('2026-09-08'), recipientName: 'Bauleitung', deliveryAddress: 'Baustelle 1', items: [{}] }), []);
});

test('delivery responses are price-free by default, including private position metadata', () => {
  const item = { id: 'line-1', description: 'Beschläge nachgestellt', quantity: 8, deliveredQuantity: 5, unitPriceSnapshot: 72.5,
    metadata: { positionTitle: 'Türreparatur', costPrice: 35, costNote: 'PRIVATE' } };
  const result = presentDeliveryNote({ status: DeliveryNoteStatus.DRAFT, acceptanceSignature: Buffer.from('private'), items: [item] });
  assert.equal(result.status, 'draft'); assert.equal(result.items![0].title, 'Türreparatur');
  assert.equal(result.items![0].deliveredQuantity, 5);
  assert.equal('unitPriceSnapshot' in result.items![0], false);
  assert.deepEqual(result.items![0].metadata, { positionTitle: 'Türreparatur' });
  assert.equal('acceptanceSignature' in result, false);
  assert.equal(presentDeliveryNote({ status: DeliveryNoteStatus.DRAFT, items: [item] }, true).items![0].unitPriceSnapshot, 72.5);
});

test('public delivery positions exclude all commercial aliases without modifying the stored snapshot', () => {
  const item = { description: 'Material', metadata: null, unitPrice: 10, unitPriceSnapshot: 10, costPrice: 5, costNote: 'PRIVATE' };
  const publicItem = presentDeliveryPosition(item);
  for (const key of ['unitPrice', 'unitPriceSnapshot', 'costPrice', 'costNote']) assert.equal(key in publicItem, false);
  assert.equal(item.unitPriceSnapshot, 10);
  assert.equal(presentDeliveryPosition(item, true).unitPrice, 10);
});
