import assert from 'node:assert/strict';
import { test } from 'node:test';
import { invoiceCreationAttempt, assertInvoiceCreationReplay, parseInvoiceCreationLookup } from '../src/domain/invoiceCreation';

const input = { idempotencyKey: 'invoice-attempt-0001', projectId: 'p1', items: [{ description: 'Montage', quantity: 2, unitPrice: 185.5678, taxRate: 19, metadata: { b: 2, a: 1 } }] };
const hash = (value = input, actor = 'manager-a') => invoiceCreationAttempt(value, actor)!.requestHash;

test('read-only attempt lookup requires bounded explicit project/customer IDs and rejects extra authority', () => {
  const query = { projectId: 'project-a', customerId: 'customer-a' };
  assert.deepEqual(parseInvoiceCreationLookup(input.idempotencyKey, query), { creationIdempotencyKey: input.idempotencyKey, ...query });
  for (const value of [{}, { ...query, projectId: '' }, { ...query, projectId: ['project-a'] }, { ...query, customerId: {} }, { ...query, organizationId: 'other' }, { ...query, customerId: 'x'.repeat(129) }]) assert.equal(parseInvoiceCreationLookup(input.idempotencyKey, value), null);
  for (const key of ['', null, ['key'], 'x'.repeat(129), 'invalid/key']) assert.equal(parseInvoiceCreationLookup(key, query), null);
});

test('creation requires a bounded explicit key and authenticated actor', () => {
  for (const key of [undefined, null, 42, '', 'short', ' padded-key', 'x'.repeat(129), 'invalid/key', 'ü-invoice-key']) {
    assert.equal(invoiceCreationAttempt({ ...input, idempotencyKey: key }, 'manager-a'), null);
  }
  for (const body of [null, [], 'request']) assert.equal(invoiceCreationAttempt(body, 'manager-a'), null);
  assert.equal(invoiceCreationAttempt(input, ''), null);
  assert(invoiceCreationAttempt({ ...input, idempotencyKey: 'a'.repeat(128) }, 'manager-a'));
});
test('canonical hash ignores JSON object order, including nested metadata', () => {
  const reordered = JSON.parse(JSON.stringify({ items: [{ metadata: { a: 1, b: 2 }, taxRate: 19, unitPrice: 185.5678, quantity: 2, description: 'Montage' }], projectId: 'p1', idempotencyKey: input.idempotencyKey }));
  assert.equal(hash(), hash(reordered));
  assert.match(hash(), /^[a-f0-9]{64}$/);
});
test('hash binds actor and every submitted field, not just rounded totals', () => {
  assert.notEqual(hash(), hash(input, 'manager-b'));
  for (const patch of [{ projectId: 'p2' }, { currency: 'EUR' }, { taxEvidence: 'Prüfung' }, { documentTemplate: { beforeText: 'Zusatz' } }, { items: [{ ...input.items[0], unitPrice: 185.5679 }] }]) {
    assert.notEqual(hash(), hash({ ...input, ...patch } as typeof input));
  }
  assert.equal(hash(), hash({ ...input, idempotencyKey: 'another-attempt-key' }));
});
test('position order is significant and prototype-named JSON keys are not discarded', () => {
  assert.notEqual(hash({ ...input, items: [input.items[0], { ...input.items[0], description: 'Transport' }] }), hash({ ...input, items: [{ ...input.items[0], description: 'Transport' }, input.items[0]] }));
  assert.notEqual(hash(), hash(JSON.parse(JSON.stringify(input).replace('"projectId":', '"__proto__":{"extra":true},"projectId":'))));
});
test('non-JSON, excessive nesting and non-finite values fail closed', () => {
  let deep: any = {}; for (let i = 0; i < 30; i++) deep = { deep };
  for (const extra of [NaN, Infinity, undefined, 1n, new Date(), deep]) assert.equal(invoiceCreationAttempt({ ...input, extra }, 'manager-a'), null);
});
test('only the exact committed actor/request fingerprint may replay', () => {
  assert.doesNotThrow(() => assertInvoiceCreationReplay({ creationRequestHash: hash() }, hash()));
  for (const saved of [null, 'other']) assert.throws(() => assertInvoiceCreationReplay({ creationRequestHash: saved }, hash()), /invoice_creation_idempotency_conflict/);
});
