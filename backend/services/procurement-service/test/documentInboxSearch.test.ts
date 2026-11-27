import assert from 'node:assert/strict';
import test from 'node:test';
import { parseDocumentInboxSearch, documentInboxCursor, documentInboxSearchWhere } from '../src/domain/documentInboxSearch';

test('defaults, trims query, bounds page size and never accepts a supplied tenant', () => {
  assert.deepEqual(parseDocumentInboxSearch({}, 'a'), { query: '', status: 'all', kind: 'all', limit: 50, after: null });
  assert.equal(parseDocumentInboxSearch({ query: ' Nord ', limit: '100' }, 'a').query, 'nord');
  for (const raw of [{ organizationId: 'b' }, { query: ['a', 'b'] }, { query: { contains: '' } }, { query: 'a'.repeat(201) }, { query: 'x\u0000y' }, { limit: '0' }, { limit: '101' }, { limit: '1.0' }, { limit: '050' }, { status: 'invalid' }, { kind: 'invalid' }]) assert.throws(() => parseDocumentInboxSearch(raw, 'a'));
});
test('binds a canonical cursor to tenant and all filters, using timestamp plus id', () => {
  const query = parseDocumentInboxSearch({ query: 'nord', status: 'REVIEW_REQUIRED', limit: '2' }, 'a');
  const after = { id: 'doc-2', receivedAt: new Date('2026-10-16T09:00:00.000Z') };
  const cursor = documentInboxCursor('a', query, after);
  const parsed = parseDocumentInboxSearch({ query: 'NORD', status: 'REVIEW_REQUIRED', limit: '2', cursor }, 'a');
  assert.deepEqual(parsed.after, { id: after.id, receivedAt: after.receivedAt.toISOString() });
  assert.throws(() => parseDocumentInboxSearch({ query: 'nord', status: 'REVIEW_REQUIRED', limit: '2', cursor }, 'b'));
  for (const change of [{ query: 'anders' }, { status: 'LINKED' }, { kind: 'CAD_STEP' }, { limit: '3' }]) assert.throws(() => parseDocumentInboxSearch({ query: 'nord', status: 'REVIEW_REQUIRED', limit: '2', cursor, ...change }, 'a'));
  const where = documentInboxSearchWhere('a', parsed);
  assert.equal(where.organizationId, 'a'); assert.deepEqual((where.AND as unknown[]).at(-1), { OR: [{ receivedAt: { lt: after.receivedAt } }, { receivedAt: after.receivedAt, id: { lt: 'doc-2' } }] });
});
test('rejects malformed, noncanonical and impossible-date cursors', () => {
  for (const cursor of ['', '!', 'a'.repeat(1025), 'abcd=', Buffer.from('{}').toString('base64url')]) assert.throws(() => parseDocumentInboxSearch({ cursor }, 'a'));
  const value = JSON.parse(Buffer.from(documentInboxCursor('a', parseDocumentInboxSearch({}, 'a'), { id: 'doc-1', receivedAt: new Date() }), 'base64url').toString());
  for (const change of [{ v: 2 }, { receivedAt: 'not-a-date' }, { receivedAt: '2026-02-30T00:00:00.000Z' }, { id: '' }, { id: '../../foreign' }, { extra: true }]) assert.throws(() => parseDocumentInboxSearch({ cursor: Buffer.from(JSON.stringify({ ...value, ...change })).toString('base64url') }, 'a'));
});
test('scopes every text/filter/unknown-type OR beneath the authorized organization', () => {
  const where = documentInboxSearchWhere('a', parseDocumentInboxSearch({ query: 'Eingangsrechnung', status: 'REVIEW_REQUIRED', kind: 'other' }, 'a'));
  assert.equal(where.organizationId, 'a'); assert.equal((where.AND as unknown[]).length, 3);
  assert.deepEqual((where.AND as unknown[])[1], { OR: [{ documentType: null }, { documentType: { notIn: ['SUPPLIER_INVOICE', 'PURCHASE_ORDER', 'SUPPLIER_ORDER_CONFIRMATION', 'DELIVERY_NOTE', 'CAD_STEP', 'SUPPLIER_DELIVERY_NOTE'] } }] });
  assert.match(JSON.stringify(where), /SUPPLIER_INVOICE/); assert.match(JSON.stringify(where), /insensitive/);
  assert.throws(() => documentInboxSearchWhere('', parseDocumentInboxSearch({}, 'a')));
});
test('finds both stored delivery-note types in the canonical filter and translated search, not in other', () => {
  const filter = documentInboxSearchWhere('a', parseDocumentInboxSearch({ kind: 'DELIVERY_NOTE', status: 'LINKED' }, 'a'));
  assert.equal(filter.organizationId, 'a');
  assert.deepEqual(filter.AND, [{ status: 'LINKED' }, { documentType: { in: ['DELIVERY_NOTE', 'SUPPLIER_DELIVERY_NOTE'] } }]);
  const search = documentInboxSearchWhere('a', parseDocumentInboxSearch({ query: 'LIEFERSCHEIN' }, 'a'));
  assert.match(JSON.stringify(search), /"documentType":\{"in":\["DELIVERY_NOTE","SUPPLIER_DELIVERY_NOTE"\]\}/);
  // Keep one public filter key and the existing cursor scope, rather than exposing a storage implementation detail.
  assert.throws(() => parseDocumentInboxSearch({ kind: 'SUPPLIER_DELIVERY_NOTE' }, 'a'));
  const cursor = documentInboxCursor('a', parseDocumentInboxSearch({ kind: 'DELIVERY_NOTE' }, 'a'), { id: 'doc', receivedAt: new Date('2026-10-17T00:00:00Z') });
  assert.throws(() => parseDocumentInboxSearch({ kind: 'other', cursor }, 'a'));
});
