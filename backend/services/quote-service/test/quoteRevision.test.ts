import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { assertQuoteRevisable, isQuoteRevisable, parseQuoteRevisionInput } from '../src/domain/quoteRevision';
import { hasQuotePipelinePermission } from '../src/domain/quotePipelineAccess';
import { parseQuoteRevisionPositionLinks } from '@bauplan/common';

const input = { expectedUpdatedAt: '2026-10-09T10:00:00.000Z', idempotencyKey: 'request-key-a', reason: 'Leistungsumfang geändert', confirmation: 'CREATE_QUOTE_REVISION' };
test('revision input is explicit, canonical and cannot supply prices, status or lineage', () => {
  assert.deepEqual(parseQuoteRevisionInput(input), { expectedUpdatedAt: input.expectedUpdatedAt, idempotencyKey: input.idempotencyKey, reason: input.reason });
  for (const patch of [{ reason: '' }, { reason: ['fake'] }, { reason: 'x'.repeat(501) }, { reason: 'Name\nMail' }, { confirmation: undefined }, { expectedUpdatedAt: '2026-10-09' }, { idempotencyKey: 'x' }, { positions: [] }, { targetQuoteId: 'foreign' }, { customerId: 'foreign' }, { status: 'APPROVED' }]) assert.throws(() => parseQuoteRevisionInput({ ...input, ...patch }));
});
test('only unused communicated/rejected offers can be revised; binding documents need an amendment', () => {
  for (const status of ['SENT', 'REJECTED']) assert(isQuoteRevisable({ status }));
  assert(isQuoteRevisable({ status: 'DRAFT', dispatches: [{}] }));
  for (const status of ['DRAFT', 'APPROVED', 'CONVERTED', 'UNKNOWN']) assert(!isQuoteRevisable({ status }));
  for (const patch of [{ projects: [{}] }, { customerOrderConfirmation: {} }, { nextRevision: {} }]) assert(!isQuoteRevisable({ status: 'SENT', ...patch }));
  assert.throws(() => assertQuoteRevisable({ status: 'SENT', updatedAt: new Date(input.expectedUpdatedAt) }, '2026-10-09T09:00:00.000Z'), /quote_revision_conflict/);
});
test('revision creation is manager/admin only, not inferred from draft editing authority', () => {
  for (const role of ['ADMIN', 'MANAGER']) assert(hasQuotePipelinePermission(role, 'QUOTE_REVISION_CREATE'));
  for (const role of ['USER', 'GUEST', '', undefined]) assert(!hasQuotePipelinePermission(role, 'QUOTE_REVISION_CREATE'));
});
test('additive migration has same-customer tenant FKs, one successor and immutable receipts/originals', () => {
  const sql = readFileSync(new URL('../../../prisma/migrations/20261009150000_quote_revisions/migration.sql', import.meta.url), 'utf8');
  assert.equal((sql.match(/REFERENCES "Quote"\("organizationId", "id", "customerId"\)/g) ?? []).length, 2);
  assert.match(sql, /CREATE UNIQUE INDEX.*sourceQuoteId_customerId_key/);
  assert.match(sql, /CREATE UNIQUE INDEX.*targetQuoteId_customerId_key/);
  assert.match(sql, /CREATE UNIQUE INDEX.*idempotencyKey_key/);
  assert.match(sql, /BEFORE UPDATE OR DELETE ON "QuoteRevision"/);
  assert.match(sql, /BEFORE UPDATE OR DELETE ON "Quote"/);
  assert.match(sql, /BEFORE INSERT OR UPDATE OR DELETE ON "QuoteItem"/);
});
test('position links are strictly bounded one-to-one creation receipts, never editable metadata', () => {
  assert.deepEqual(parseQuoteRevisionPositionLinks([{ sourceItemId: 'old-a', targetItemId: 'new-a' }]), [{ sourceItemId: 'old-a', targetItemId: 'new-a' }]);
  for (const value of [null, [], {}, [{ sourceItemId: 'x', targetItemId: 'x' }], [{ sourceItemId: 'old-a', targetItemId: 'new-a', price: 10 }], [{ sourceItemId: '../x', targetItemId: 'new-a' }], [{ sourceItemId: 'old-a', targetItemId: 'new-a' }, { sourceItemId: 'old-a', targetItemId: 'new-b' }], [{ sourceItemId: 'old-a', targetItemId: 'new-a' }, { sourceItemId: 'old-b', targetItemId: 'new-a' }], [{ sourceItemId: 'old-a', targetItemId: 'new-a' }, { sourceItemId: 'new-a', targetItemId: 'new-b' }], Array.from({ length: 501 }, (_, index) => ({ sourceItemId: `old-${index}`, targetItemId: `new-${index}` }))]) assert.equal(parseQuoteRevisionPositionLinks(value), null);
});
test('comparison migration is nullable/additive, does not rewrite legacy receipts and retains immutability', () => {
  const sql = readFileSync(new URL('../../../prisma/migrations/20261009170000_quote_revision_position_links/migration.sql', import.meta.url), 'utf8');
  assert.match(sql, /ADD COLUMN "positionLinks" JSONB/); assert.match(sql, /BETWEEN 1 AND 500/); assert(!/UPDATE\s+"QuoteRevision"|DROP\s+TRIGGER|DEFAULT\s+'\[\]'/i.test(sql));
});
