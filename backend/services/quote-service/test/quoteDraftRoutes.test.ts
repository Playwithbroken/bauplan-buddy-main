// Real HTTP router with an injected/mocked transaction only. Not a PostgreSQL rehearsal.
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import express from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { organizationContext } from '../src/middleware/organization';
import { readTenderOriginalUploads, tenderOriginalDigest } from '../src/domain/quoteTenderOriginals';
import { readQuoteTenderOrigin } from '@bauplan/common';

test('preserves a physical page range only for PDF origins and accepts older origins without page data', () => {
  const origin = { schemaVersion: 1, sourceLabel: 'Prüf-LV.pdf', format: 'pdf', method: 'selection', ordinal: '1.1.10',
    title: 'Geländer', description: 'Stahl S235', quantity: 12, unit: 'm', type: 'normal' };
  assert.deepEqual(readQuoteTenderOrigin(origin), origin);
  const range = { ...origin, pdfPages: { start: 3, end: 4 } };
  assert.deepEqual(readQuoteTenderOrigin(range), range);
  assert.deepEqual(readQuoteTenderOrigin({ ...range, pdfOcr: true }), { ...range, pdfOcr: true });
  assert.equal(readQuoteTenderOrigin({ ...origin, pdfOcr: true }), null);
  assert.equal(readQuoteTenderOrigin({ ...range, format: 'gaeb' }), null);
  for (const pdfPages of [{ start: 0, end: 2 }, { start: 4, end: 3 }, { start: 1.5, end: 2 }, { start: '1', end: 2 }]) {
    assert.equal(readQuoteTenderOrigin({ ...origin, pdfPages }), null);
  }
});

test('one quote original can be linked to several positions and an inconsistent file is rejected', () => {
  const content = Buffer.from('Beispiel für ein LV');
  const file = { fileName: 'Kunden-LV.txt', sha256: tenderOriginalDigest(content), byteSize: content.length, contentBase64: content.toString('base64') };
  const tenderOrigin = { schemaVersion: 1, sourceLabel: file.fileName, format: 'text', method: 'selection', ordinal: '1.1.10',
    title: 'Geländer', description: 'Stahl S235', quantity: 12, unit: 'm', type: 'normal' };
  const row = { tenderOrigin, tenderOriginalKey: `${file.sha256}:${file.fileName}` };
  const [original] = readTenderOriginalUploads([file], [row, {}, row]);
  assert.deepEqual(original.content, content);
  assert.deepEqual(original.positions, [1, 3]);
  for (const [files, positions] of [
    [[file], []], [[], [row]], [[file, file], [row]], [[{ ...file, sha256: 'a'.repeat(64) }], [row]],
    [[file], [{ ...row, tenderOrigin: { ...tenderOrigin, sourceLabel: 'Anderes-LV.txt' } }]],
  ] as const) assert.throws(() => readTenderOriginalUploads(files, [...positions]), /quote_tender_original_invalid/);
});

test('quote draft HTTP contract: tenant lock, stable IDs, conflict, immutable documents and status separation', async t => {
  const priorDatabaseUrl = process.env.DATABASE_URL; const priorRabbitUrl = process.env.RABBITMQ_URL;
  // Prevent the imported background outbox from opening real infrastructure.
  delete process.env.DATABASE_URL; delete process.env.RABBITMQ_URL;
  const module = await import('../src/routes/quotes');
  const outbox = await import('../src/messaging/outbox');
  const router = (module.default as any).default ?? module.default;
  const db = getPrismaClient();
  const decimal = (value: number) => new Prisma.Decimal(value);
  const initial = () => ({ id: 'quote-a', organizationId: 'company-a', customerId: 'customer-a', number: 'ANG-TEST', currency: 'EUR', status: 'DRAFT', createdAt: new Date('2026-10-08T10:00:00Z'), updatedAt: new Date('2026-10-08T12:00:00Z'), validUntil: null, totalAmount: decimal(200), customer: { legalName: 'Kunde A', displayName: null, addresses: [], contacts: [] }, projects: [], dispatches: [], customerOrderConfirmation: null,
    items: [{ id: 'position-a', quoteId: 'quote-a', position: 1, description: 'Montage', quantity: decimal(2), unit: 'm', unitPrice: decimal(100), category: 'Stahl', metadata: { positionTitle: 'Geländer', quoteContext: { customerName: 'Kunde A', projectName: 'Halle A', source: 'excel_metallbau', calculationRunId: 'previous-calculation' }, calculationReference: { sourceRecordId: 'old-price' }, retainedField: 'existing-user-data' } }] });
  let fixture: any = initial(); let activeCustomer = true; let failCreate = false;
  const calls: any[] = []; const writes: string[] = [];
  const removedCostSources: string[] = [];
  const removedCalculations: string[] = [];
  const tx = {
    $queryRaw: async (sql: any) => { calls.push(sql); assert.match(sql.strings.join(''), /FOR UPDATE/); assert.deepEqual(sql.values, ['quote-a', 'company-a']); return []; },
    quote: {
      findFirst: async (args: any) => { calls.push(args); return args.where.organizationId === fixture.organizationId && args.where.id === fixture.id ? fixture : null; },
      update: async (args: any) => { writes.push('quote.update'); assert.equal(args.where.id, fixture.id); Object.assign(fixture, args.data); return fixture; },
      delete: async () => { writes.push('quote.delete'); },
    },
    businessPartner: { findFirst: async (args: any) => { assert.equal(args.where.organizationId, 'company-a'); assert.deepEqual(args.where.roles, { has: 'CUSTOMER' }); return activeCustomer ? { id: 'customer-a' } : null; } },
    quoteDispatch: { count: async () => fixture.dispatches.filter((row: any) => ['QUEUED', 'SENDING'].includes(row.status)).length },
    quoteItemPurchaseCostSource: {
      deleteMany: async ({ where }: { where: { quoteItemId: { in: string[] } } }) => {
        removedCostSources.push(...where.quoteItemId.in);
      },
    },
    quoteItemCalculation: {
      deleteMany: async ({ where }: { where: { quoteItemId: { in: string[] } } }) => {
        removedCalculations.push(...where.quoteItemId.in);
      },
    },
    quoteItem: {
      deleteMany: async (args: any) => { writes.push('items.deleteMany'); assert.equal(args.where.quoteId, fixture.id); fixture.items = fixture.items.filter((row: any) => args.where.id.notIn.includes(row.id)); },
      update: async (args: any) => { writes.push('item.update'); const item = fixture.items.find((row: any) => row.id === args.where.id); assert(item); Object.assign(item, args.data); return item; },
      create: async (args: any) => { if (failCreate) throw new Error('synthetic transaction failure'); writes.push('item.create'); const item = { ...args.data, id: 'new-item' }; fixture.items.push(item); return item; },
    },
  };
  const transaction = mock.method(db, '$transaction', async (run: (tx: any) => Promise<any>) => {
    const backup = { ...fixture, items: fixture.items.map((row: any) => ({ ...row, metadata: { ...row.metadata } })) };
    try { return await run(tx); } catch (reason) { fixture = backup; throw reason; }
  });
  const app = express(); app.use(express.json()); app.use('/quotes', organizationContext, router);
  const server = app.listen(0, '127.0.0.1'); await new Promise<void>(resolve => server.once('listening', resolve));
  const port = (server.address() as { port: number }).port;
  const request = async (body: unknown, role = 'USER', tenant = 'company-a', method = 'PATCH') => {
    const response = await fetch(`http://127.0.0.1:${port}/quotes/quote-a`, { method, headers: { 'content-type': 'application/json', 'x-tenant-id': tenant, 'x-role': role }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: response.status === 204 ? null : await response.json() as any };
  };
  const edit = () => ({ expectedUpdatedAt: fixture.updatedAt.toISOString(), projectName: 'Halle B', validUntil: '2026-10-31', positions: [{ id: 'position-a', title: 'Geländer', description: 'Montage', quantity: 2, unit: 'm', unitPrice: 90, category: 'Stahl', total: 99999, priceAdjustment: { type: 'discount', baseUnitPrice: 100, percent: 10 } }] });
  const reset = () => { fixture = initial(); activeCustomer = true; failCreate = false; calls.length = 0; writes.length = 0; removedCostSources.length = 0; removedCalculations.length = 0; };
  try {
    await t.test('document adjustment is stored on every row, survives an old-client edit and is explicitly removable', async () => {
      reset(); const term = { type: 'discount', mode: 'percent', value: 5, reason: 'Projekt-Nachlass' };
      const payload = { ...edit(), documentAdjustment: term };
      payload.positions.push({ ...payload.positions[0], id: undefined as never, quantity: 1, unitPrice: 112.5, priceAdjustment: { type: 'surcharge', baseUnitPrice: 100, percent: 12.5 } });
      const first = await request(payload); assert.equal(first.status, 200); assert.equal(first.body.data.amount, 277.87); assert.deepEqual(first.body.data.documentAdjustment, term);
      assert(fixture.items.every((row: any) => JSON.stringify(row.metadata.documentAdjustment) === JSON.stringify(term)));
      const oldClient = { ...payload, expectedUpdatedAt: fixture.updatedAt.toISOString(), positions: first.body.data.positions.map((row: any) => ({ ...row, metadata: { documentAdjustment: { ...term, value: 99 } } })) };
      delete (oldClient as any).documentAdjustment;
      const retained = await request(oldClient); assert.equal(retained.status, 200); assert.equal(retained.body.data.amount, 277.87);
      const removed = await request({ ...oldClient, expectedUpdatedAt: fixture.updatedAt.toISOString(), documentAdjustment: null }); assert.equal(removed.status, 200); assert.equal(removed.body.data.amount, 292.5); assert.equal(removed.body.data.documentAdjustment, null);
    });
    await t.test('invalid global term or forged computed amount fails before any write', async () => {
      reset(); const term = { type: 'discount', mode: 'fixed', value: 180.01, reason: 'Nachlass' };
      assert.equal((await request({ ...edit(), documentAdjustment: term })).status, 400); assert.equal(writes.length, 0);
      assert.equal((await request({ ...edit(), documentAdjustment: { ...term, value: 10, amount: '99' } })).status, 400); assert.equal(writes.length, 0);
    });
    await t.test('denied or missing identities never start a transaction; another tenant cannot mutate', async () => {
      reset(); const before = transaction.mock.callCount();
      assert.equal((await request(edit(), 'GUEST')).status, 403); assert.equal((await request(edit(), 'USER', '')).status, 401); assert.equal(transaction.mock.callCount(), before);
      // Foreign-tenant case returns no quote. Verify parameterization with the other scope.
      const originalQuery = tx.$queryRaw; tx.$queryRaw = async (sql: any) => { assert.deepEqual(sql.values, ['quote-a', 'company-b']); return []; };
      try { assert.equal((await request(edit(), 'USER', 'company-b')).status, 404); } finally { tx.$queryRaw = originalQuery; }
      assert.equal(writes.length, 0);
    });
    await t.test('editing saves exact adjusted totals, preserves item ID/data and removes stale price provenance', async () => {
      reset(); const response = await request(edit()); assert.equal(response.status, 200);
      assert.equal(response.body.data.amount, 180); assert.equal(response.body.data.status, 'draft'); assert.equal(response.body.data.editable, true);
      assert.equal(response.body.data.positions[0].id, 'position-a'); assert.equal(response.body.data.positions[0].unitPrice, 90);
      assert.deepEqual(response.body.data.positions[0].priceAdjustment, { type: 'discount', baseUnitPrice: 100, percent: 10 });
      assert.equal(fixture.items[0].metadata.retainedField, 'existing-user-data'); assert.equal(fixture.items[0].metadata.calculationReference, undefined); assert.equal(fixture.items[0].metadata.quoteContext.projectName, 'Halle B');
      assert.equal(fixture.items[0].metadata.quoteContext.calculationRunId, null); assert.equal(fixture.items[0].metadata.quoteContext.source, 'manual');
      assert.equal(fixture.customerId, 'customer-a'); assert(fixture.updatedAt > initial().updatedAt); assert.equal(writes.filter(value => value === 'item.create').length, 0);
    });
    await t.test('a duplicate/stale save cannot overwrite the accepted first change', async () => {
      reset(); const payload = edit(); assert.equal((await request(payload)).status, 200); const before = writes.length;
      const conflict = await request({ ...payload, projectName: 'Old tab' }); assert.equal(conflict.status, 409); assert.equal(conflict.body.error, 'quote_revision_conflict'); assert.equal(writes.length, before); assert.equal(fixture.items[0].metadata.quoteContext.projectName, 'Halle B');
    });
    await t.test('a project-name-only edit preserves the unchanged calculation reference', async () => {
      reset(); const payload: any = edit(); payload.positions[0].unitPrice = 100; payload.positions[0].priceAdjustment = null;
      assert.equal((await request(payload)).status, 200); assert.equal(fixture.items[0].metadata.calculationReference.sourceRecordId, 'old-price'); assert.equal(fixture.items[0].metadata.quoteContext.calculationRunId, 'previous-calculation');
    });
    await t.test('the default category roundtrip retains an item source until the position changes', async () => {
      reset();
      fixture.items[0].category = null;
      const payload = edit();
      const row = { ...payload.positions[0], unitPrice: 100, priceAdjustment: null, category: 'other' };
      assert.equal((await request({ ...payload, positions: [row] })).status, 200);
      assert.deepEqual(removedCostSources, []);
      assert.deepEqual(removedCalculations, []);
      assert.equal((await request({ ...payload, expectedUpdatedAt: fixture.updatedAt.toISOString(), positions: [{ ...row, quantity: 3 }] })).status, 200);
      assert.deepEqual(removedCostSources, ['position-a']);
      assert.deepEqual(removedCalculations, ['position-a']);
    });
    await t.test('all used drafts and sent/accepted/rejected documents are protected before any write', async () => {
      for (const patch of [{ status: 'SENT' }, { status: 'APPROVED' }, { status: 'REJECTED' }, { status: 'CONVERTED' }, { dispatches: [{ id: 'snapshot', status: 'FAILED' }] }, { projects: [{ id: 'project' }] }, { customerOrderConfirmation: { id: 'confirmation' } }]) {
        reset(); Object.assign(fixture, patch); const result = await request(edit()); assert.equal(result.status, 409); assert.equal(result.body.error, 'quote_document_locked'); assert.equal(writes.length, 0);
      }
    });
    await t.test('foreign IDs, inactive customers and mixed status/content fail without writes', async () => {
      reset(); const payload = edit(); payload.positions[0].id = 'foreign-item'; assert.equal((await request(payload)).status, 400); assert.equal(writes.length, 0);
      reset(); activeCustomer = false; assert.equal((await request(edit())).status, 409); assert.equal(writes.length, 0);
      reset(); assert.equal((await request({ ...edit(), status: 'accepted' }, 'MANAGER')).status, 400); assert.equal(writes.length, 0);
    });
    await t.test('status-only changes preserve items, need manager authority and cannot forge SMTP success', async () => {
      reset(); assert.equal((await request({ status: 'accepted' })).status, 403); assert.equal(writes.length, 0);
      assert.equal((await request({ status: 'sent' }, 'MANAGER')).status, 409); assert.equal(writes.length, 0);
      assert.equal((await request({ status: 'accepted' }, 'MANAGER')).status, 200); assert.deepEqual(writes, ['quote.update']); assert.equal(fixture.items[0].id, 'position-a'); assert.equal(fixture.items[0].metadata.calculationReference.sourceRecordId, 'old-price');
      assert.equal((await request({ status: 'draft' }, 'MANAGER')).status, 409);
    });
    await t.test('failure after an item change rolls the whole mocked transaction back', async () => {
      reset(); failCreate = true; const payload = edit(); payload.positions.push({ ...payload.positions[0], id: undefined as never });
      const log = mock.method(console, 'error', () => undefined);
      try { assert.equal((await request(payload)).status, 500); assert.equal(fixture.items[0].unitPrice.toString(), '100'); assert.equal(fixture.totalAmount.toString(), '200'); assert.equal(fixture.updatedAt.toISOString(), initial().updatedAt.toISOString()); } finally { log.mock.restore(); }
    });
    await t.test('communicated/linked documents cannot be deleted through the old endpoint', async () => {
      reset(); fixture.dispatches = [{ id: 'captured', status: 'SENT' }]; assert.equal((await request(undefined, 'MANAGER', 'company-a', 'DELETE')).status, 409); assert.equal(writes.length, 0);
    });
  } finally {
    transaction.mock.restore(); await new Promise<void>(resolve => server.close(() => resolve())); await outbox.shutdown();
    if (priorDatabaseUrl === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = priorDatabaseUrl;
    if (priorRabbitUrl === undefined) delete process.env.RABBITMQ_URL; else process.env.RABBITMQ_URL = priorRabbitUrl;
  }
});
