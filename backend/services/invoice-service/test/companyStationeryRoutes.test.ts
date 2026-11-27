import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import express from 'express';
import { getPrismaClient } from '@bauplan/database';
import { defaultDocumentTemplate, documentKinds, parseCompanyStationeryUpdate, type DocumentKind } from '@bauplan/common';
import { organizationContext } from '../src/middleware/organization';
import router from '../src/routes/documentTemplates';

const paper = { name: 'Own stationery', dataUrl: 'data:image/png;base64,AAAA', widthMm: 210, heightMm: 297 };
const body = () => ({ letterhead: { ...paper }, layout: { ...defaultDocumentTemplate('quote').layout, leftMm: 20 }, expectedVersions: { quote: 0, orderConfirmation: 0, invoice: 0, deliveryNote: 0 } });
type Row = { id: string; organizationId: string; profileKey: string; customerId: string | null; kind: DocumentKind; version: number; template: unknown; updatedBy: string };

test('company stationery HTTP contract uses one all-or-nothing company transaction', async t => {
  const db = getPrismaClient(); let rows: Row[] = []; let writes = 0; let transactions = 0; let failOn: DocumentKind | null = null; let locks: string[] = [];
  const seed = (organizationId = 'firm-a', profileKey = 'company') => documentKinds.map(kind => ({ id: `${organizationId}:${profileKey}:${kind}`, organizationId, profileKey, customerId: profileKey === 'company' ? null : 'customer-a', kind, version: 4, template: { ...defaultDocumentTemplate(kind), beforeText: `${organizationId}:${kind}:before`, afterText: `${organizationId}:${kind}:after` }, updatedBy: 'old-actor' }));
  const transaction = mock.method(db, '$transaction', async (run: (tx: any) => Promise<unknown>) => {
    transactions++; const working = structuredClone(rows);
    const result = await run({
      $queryRaw: async (sql: any) => { locks.push(sql.values[0]); return []; },
      documentTemplateProfile: {
        findMany: async ({ where }: any) => structuredClone(working.filter(row => row.organizationId === where.organizationId && row.profileKey === where.profileKey && where.kind.in.includes(row.kind))),
        create: async ({ data }: any) => { writes++; if (data.kind === failOn) throw new Error('private simulated storage failure'); working.push({ id: `${data.organizationId}:${data.kind}`, version: 1, ...data }); },
        update: async ({ where, data }: any) => { const row = working.find(item => item.id === where.id)!; writes++; if (row.kind === failOn) throw new Error('private simulated storage failure'); Object.assign(row, { template: data.template, updatedBy: data.updatedBy, version: row.version + data.version.increment }); },
      },
    });
    rows = working; return result;
  });
  const app = express(); app.use(express.json({ limit: '2mb' })); app.use('/invoices', organizationContext, router);
  const server = app.listen(0, '127.0.0.1'); await new Promise<void>(resolve => server.once('listening', resolve)); const port = (server.address() as { port: number }).port;
  const request = async (input: unknown, organizationId = 'firm-a', role = 'MANAGER', headers = true) => {
    const response = await fetch(`http://127.0.0.1:${port}/invoices/document-templates/company-stationery`, { method: 'PUT', headers: { 'content-type': 'application/json', ...(headers ? { 'x-tenant-id': organizationId, 'x-user-id': 'actor-a', 'x-role': role } : {}) }, body: JSON.stringify(input) });
    return { status: response.status, body: await response.json() as any, cache: response.headers.get('cache-control') };
  };
  const reset = () => { rows = []; writes = 0; transactions = 0; failOn = null; locks = []; };
  try {
    await t.test('strict input requires all four numeric versions and permits only image and spacing', () => {
      assert.ok(parseCompanyStationeryUpdate(body()));
      for (const value of [null, [], { ...body(), customerId: 'customer-a' }, { ...body(), organizationId: 'firm-b' }, { ...body(), beforeText: 'overwrite' }, { ...body(), paper: 'digital' }, { ...body(), letterhead: undefined }, { ...body(), expectedVersions: { quote: 0 } }, { ...body(), expectedVersions: { ...body().expectedVersions, other: 0 } }, { ...body(), expectedVersions: { ...body().expectedVersions, invoice: '0' } }, { ...body(), expectedVersions: { ...body().expectedVersions, invoice: -1 } }, { ...body(), expectedVersions: { ...body().expectedVersions, invoice: 1.5 } }, { ...body(), letterhead: { ...paper, dataUrl: 'https://example.test/paper.png' } }, { ...body(), layout: { ...body().layout, leftMm: 999 } }]) assert.equal(parseCompanyStationeryUpdate(value), null);
    });
    await t.test('missing context and read-only roles do not start a transaction', async () => {
      reset(); assert.equal((await request(body(), 'firm-a', 'MANAGER', false)).status, 401); assert.equal((await request(body(), 'firm-a', 'USER')).status, 403); assert.equal(transactions, 0); assert.equal(writes, 0);
    });
    await t.test('overposting and invalid versions fail before storage', async () => {
      reset(); for (const input of [{ ...body(), customerId: 'other' }, { ...body(), expectedVersions: {} }, { ...body(), template: defaultDocumentTemplate('quote') }]) assert.equal((await request(input)).status, 400); assert.equal(transactions, 0);
    });
    await t.test('creates all company defaults and returns only four new versions', async () => {
      reset(); const result = await request(body(), 'firm-a', 'ADMIN'); assert.equal(result.status, 200); assert.equal(result.cache, 'private, no-store'); assert.deepEqual(result.body, { data: { versions: { quote: 1, orderConfirmation: 1, invoice: 1, deliveryNote: 1 } } }); assert.equal(transactions, 1); assert.equal(writes, 4);
      assert.deepEqual(locks, documentKinds.map(kind => `document-template:firm-a:company:${kind}`));
      for (const row of rows) { assert.equal(row.organizationId, 'firm-a'); assert.equal(row.profileKey, 'company'); assert.equal(row.updatedBy, 'actor-a'); assert.deepEqual(row.template, { ...defaultDocumentTemplate(row.kind), letterhead: paper, layout: body().layout }); }
    });
    await t.test('retains every kind text, foreign companies and customer overrides', async () => {
      reset(); rows = [...seed(), ...seed('firm-b'), ...seed('firm-a', 'customer:customer-a')]; const protectedRows = structuredClone(rows.filter(row => row.organizationId === 'firm-b' || row.customerId)); const input = body(); for (const kind of documentKinds) input.expectedVersions[kind] = 4;
      assert.equal((await request(input)).status, 200); assert.equal(writes, 4); assert.equal(transactions, 1);
      for (const row of rows.filter(item => item.organizationId === 'firm-a' && item.profileKey === 'company')) { assert.equal(row.version, 5); assert.equal((row.template as any).beforeText, `firm-a:${row.kind}:before`); assert.equal((row.template as any).afterText, `firm-a:${row.kind}:after`); }
      assert.deepEqual(rows.filter(row => row.organizationId === 'firm-b' || row.customerId), protectedRows);
    });
    await t.test('a conflict on the last kind prevents every write', async () => {
      reset(); rows = seed(); const before = structuredClone(rows); const input = body(); for (const kind of documentKinds) input.expectedVersions[kind] = 4; input.expectedVersions.deliveryNote = 3;
      assert.equal((await request(input)).status, 409); assert.equal(writes, 0); assert.deepEqual(rows, before);
    });
    await t.test('does not replace an invalid existing template with a silent default', async () => {
      reset(); rows = seed(); rows[2].template = { broken: true }; const before = structuredClone(rows); const input = body(); for (const kind of documentKinds) input.expectedVersions[kind] = 4;
      const result = await request(input); assert.equal(result.status, 409); assert.equal(result.body.error, 'document_template_existing_invalid'); assert.equal(writes, 0); assert.deepEqual(rows, before);
    });
    await t.test('a failed third update leaves no committed partial state', async () => {
      reset(); rows = seed(); const before = structuredClone(rows); failOn = 'invoice'; const input = body(); for (const kind of documentKinds) input.expectedVersions[kind] = 4;
      const result = await request(input); assert.equal(result.status, 500); assert.deepEqual(result.body, { error: 'document_template_operation_failed' }); assert.equal(writes, 3); assert.deepEqual(rows, before);
    });
    await t.test('an acknowledged payload cannot be replayed with stale versions', async () => {
      reset(); assert.equal((await request(body())).status, 200); const before = structuredClone(rows); assert.equal((await request(body())).status, 409); assert.deepEqual(rows, before); assert.equal(writes, 4);
    });
  } finally { transaction.mock.restore(); server.closeAllConnections(); await new Promise<void>(resolve => server.close(() => resolve())); await db.$disconnect(); }
});
