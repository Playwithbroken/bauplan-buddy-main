import assert from 'node:assert/strict';
import test from 'node:test';
import express from 'express';
import { createCalculationHistoryRouter } from '../src/routes/calculationHistory';
import { organizationContext } from '../src/middleware/organization';

test('calculation history is role/tenant scoped, paginated, and exposes only accepted EUR sales references', async t => {
  const calls: any[] = [];
  const fixtures: any[] = ['a', 'b', 'c', 'd', 'e'].map((id, index) => ({
    id, position: 1, description: 'Geländer Stahl', unit: 'm', quantity: 10, unitPrice: 140,
    metadata: { positionTitle: 'Geländer', internalCost: 99, secret: 'never-return-this', positionType: id === 'e' ? 'optional' : 'normal' },
    quote: { id: `quote-${id}`, number: `ANG-${id}`, organizationId: id === 'b' ? 'company-b' : 'company-a', status: id === 'c' ? 'DRAFT' : 'APPROVED', currency: id === 'd' ? 'USD' : 'EUR', createdAt: new Date('2026-10-01T00:00:00Z'), customer: { legalName: 'Firma Test', displayName: null } },
  }));
  const db = { quoteItem: { findMany: async (args: any) => {
    calls.push(args);
    assert.deepEqual(args.where.quote.status.in, ['APPROVED', 'CONVERTED']);
    assert.equal(args.where.quote.currency, 'EUR');
    assert.equal(args.take, 201);
    assert.deepEqual(args.orderBy, { id: 'asc' });
    return fixtures.filter(row => row.quote.organizationId === args.where.quote.organizationId && args.where.quote.status.in.includes(row.quote.status) && row.quote.currency === args.where.quote.currency && (!args.where.id || row.id > args.where.id.gt)).slice(0, args.take);
  } } };
  const app = express();
  app.use('/quotes/calculation-history', organizationContext, createCalculationHistoryRouter(db));
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  const port = (server.address() as { port: number }).port;
  const request = (role = 'MANAGER', tenant = 'company-a', suffix = '') => fetch(`http://127.0.0.1:${port}/quotes/calculation-history${suffix}`, { headers: { 'x-role': role, 'x-tenant-id': tenant } });
  try {
    await t.test('tenant source cannot be changed with query parameters and raw metadata stays private', async () => {
      const response = await request('USER', 'company-a', '?organizationId=company-b');
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      const data = (await response.json()).data;
      assert.equal(data.basis, 'accepted-quote-sales-prices');
      assert.equal(data.nextCursor, null);
      assert.deepEqual(data.records.map((row: any) => row.id), ['central-quote-a']);
      assert.deepEqual(data.records[0].recipe, { explicitUnitPrice: 140 });
      assert.equal(data.records[0].lineItem.quantity, 10);
      assert(!JSON.stringify(data).includes('internalCost'));
      assert(!JSON.stringify(data).includes('secret'));
      assert.equal(calls.at(-1).where.quote.organizationId, 'company-a');
    });
    await t.test('denied roles and missing tenant never read the database', async () => {
      const before = calls.length;
      for (const role of ['GUEST', 'sales', '']) assert.equal((await request(role)).status, 403);
      assert.equal((await request('MANAGER', '')).status, 401);
      assert.equal(calls.length, before);
    });
    await t.test('invalid cursor is rejected; valid cursor retains tenant filter', async () => {
      assert.equal((await request('MANAGER', 'company-a', '?after[]=a')).status, 400);
      assert.equal((await request('MANAGER', 'company-a', '?after=a%2F..')).status, 400);
      const response = await request('MANAGER', 'company-b', '?after=a');
      assert.equal(response.status, 200);
      assert.deepEqual((await response.json()).data.records.map((row: any) => row.id), ['central-quote-b']);
    });
    await t.test('next cursor refers to the examined page, never the extra row', async () => {
      fixtures.splice(0, fixtures.length, ...Array.from({ length: 201 }, (_, index) => ({ ...fixtures[0], id: String(index).padStart(3, '0'), metadata: {} })));
      const data = (await (await request()).json()).data;
      assert.equal(data.records.length, 200);
      assert.equal(data.nextCursor, '199');
    });
    await t.test('quotes with document-level terms cannot teach undiscounted prices as effective prices', async () => {
      fixtures.splice(0, fixtures.length, { ...fixtures[0], metadata: { documentAdjustment: { type: 'discount', mode: 'percent', value: 5, reason: 'Nachlass' } } });
      assert.deepEqual((await (await request()).json()).data.records, []);
    });
    await t.test('uses an LV title without its ordinal only when the stored tender wording is unchanged', async () => {
      const fixture = fixtures[0];
      const tenderOrigin = { schemaVersion: 1, sourceLabel: 'Muster.x83', format: 'gaeb', method: 'selection', ordinal: '1.1.10',
        title: 'Geländer', description: 'Geländer Stahl', unit: 'm', quantity: 10, type: 'normal' };
      const metadata = { positionTitle: '1.1.10 · Geländer', tenderOrigin };
      fixtures.splice(0, fixtures.length, { ...fixture, metadata }, { ...fixture, id: 'edited', metadata, description: 'Geländer Stahl mit Montage' });
      const { records } = (await (await request()).json()).data;
      assert.equal(records.length, 2);
      assert.equal(records[0].lineItem.title, '1.1.10 · Geländer');
      assert.equal(records[0].comparisonTitle, 'Geländer');
      assert.equal(records[1].comparisonTitle, undefined);
      assert(!JSON.stringify(records).includes('Muster.x83'));
    });
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});
