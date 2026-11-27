// Real Express endpoints; mocked transactions. Does not prove PostgreSQL locking/trigger behavior.
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import express from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { organizationContext } from '../src/middleware/organization';

test('protected revision HTTP contract and preservation', async t => {
  const priorDatabase = process.env.DATABASE_URL; const priorRabbit = process.env.RABBITMQ_URL;
  delete process.env.DATABASE_URL; delete process.env.RABBITMQ_URL;
  const mod = await import('../src/routes/quotes'); const outbox = await import('../src/messaging/outbox');
  const router = (mod.default as any).default ?? mod.default; const db = getPrismaClient();
  const initial = (): any => ({ id: 'source-a', organizationId: 'company-a', customerId: 'customer-a', number: 'ANG-2026-00001', status: 'SENT', totalAmount: new Prisma.Decimal('171'), currency: 'EUR', validUntil: new Date('2026-10-31'), createdAt: new Date('2026-10-08T12:00:00Z'), updatedAt: new Date('2026-10-09T10:00:00Z'), projects: [], dispatches: [{ id: 'sent-receipt', status: 'SENT' }], customerOrderConfirmation: null, previousRevision: null, nextRevision: null,
    customer: { legalName: 'Synthetic customer', addresses: [], contacts: [] }, items: [{ id: 'source-item', position: 1, description: 'Montage', quantity: new Prisma.Decimal(2), unit: 'm', unitPrice: new Prisma.Decimal(90), category: 'Stahl', metadata: { positionTitle: 'Geländer', priceAdjustment: { type: 'discount', baseUnitPrice: 100, percent: 10 }, documentAdjustment: { type: 'discount', mode: 'percent', value: 5, reason: 'Projektnachlass' }, calculationReference: { stale: true }, quoteContext: { projectName: 'Halle A', sentAt: '2026-10-08', approvalStatus: 'sent', calculationRunId: 'old-calculation', source: 'excel_metallbau' } } }] });
  let original = initial(); let drafts: any[] = []; let receipts: any[] = []; let activeCustomer = true; let failReceipt = false; let pending = false; let collideOnce = false; let missingCopy = false;
  const writes: string[] = [];
  const find = (args: any) => [original, ...drafts].find(row => row.id === args.where.id && row.organizationId === args.where.organizationId) ?? null;
  const tx = {
    $queryRaw: async (sql: any) => { assert.match(sql.strings.join(''), /FOR UPDATE/); assert(sql.values.includes('company-a') || sql.values.includes('company-b')); return []; },
    quote: {
      findFirst: async (args: any) => find(args), findMany: async (args: any) => { assert.equal(args.where.organizationId, 'company-a'); return [{ number: original.number }]; },
      create: async ({ data }: any) => {
        if (collideOnce) { collideOnce = false; throw new Prisma.PrismaClientKnownRequestError('collision', { code: 'P2002', clientVersion: 'test', meta: { target: ['organizationId', 'number'] } }); }
        writes.push('draft'); const draft = { ...data, id: `draft-${drafts.length + 1}`, createdAt: new Date(), updatedAt: new Date(), validUntil: data.validUntil, customer: original.customer, projects: [], dispatches: [], customerOrderConfirmation: null, previousRevision: null, nextRevision: null, items: missingCopy ? [] : data.items.create.map((row: any, i: number) => ({ ...row, id: `new-item-${i}`, quoteId: 'draft-1' })) }; drafts.push(draft); return draft;
      }, update: async () => { throw new Error('must not update original'); }, delete: async () => { throw new Error('must not delete original or revision'); },
    },
    quoteRevision: { findFirst: async ({ where }: any) => receipts.find(row => row.organizationId === where.organizationId && row.idempotencyKey === where.idempotencyKey) ?? null,
      create: async ({ data }: any) => { if (failReceipt) throw new Error('synthetic receipt failure'); writes.push('receipt'); const record = { ...data, id: 'revision-1', createdAt: new Date() }; receipts.push(record); original.nextRevision = record; drafts.find(row => row.id === data.targetQuoteId).previousRevision = record; return record; } },
    businessPartner: { findFirst: async ({ where }: any) => { assert.equal(where.organizationId, 'company-a'); assert.deepEqual(where.roles, { has: 'CUSTOMER' }); return activeCustomer ? { id: 'customer-a' } : null; } },
    quoteDispatch: { count: async ({ where }: any) => { assert.equal(where.organizationId, 'company-a'); assert.deepEqual(where.status, { in: ['QUEUED', 'SENDING'] }); return pending ? 1 : 0; } },
  };
  const transaction = mock.method(db, '$transaction', async (run: (value: any) => Promise<any>) => {
    const oldOriginal = { ...original }; const oldDrafts = [...drafts]; const oldReceipts = [...receipts];
    try { return await run(tx); } catch (error) { original = oldOriginal; drafts = oldDrafts; receipts = oldReceipts; throw error; }
  });
  const app = express(); app.use(express.json()); app.use('/quotes', organizationContext, router);
  const server = app.listen(0, '127.0.0.1'); await new Promise<void>(done => server.once('listening', done)); const port = (server.address() as { port: number }).port;
  const request = async (body: unknown, { role = 'MANAGER', tenant = 'company-a', actor = 'manager-a', path = '/source-a/revisions', method = 'POST' } = {}) => {
    const response = await fetch(`http://127.0.0.1:${port}/quotes${path}`, { method, signal: AbortSignal.timeout(10000), headers: { 'content-type': 'application/json', 'x-tenant-id': tenant, 'x-role': role, 'x-user-id': actor }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json() as any };
  };
  const input = () => ({ expectedUpdatedAt: original.updatedAt.toISOString(), idempotencyKey: 'request-key-a', reason: 'Kundenänderung', confirmation: 'CREATE_QUOTE_REVISION' });
  const reset = () => { original = initial(); drafts = []; receipts = []; writes.length = 0; activeCustomer = true; failReceipt = false; pending = false; collideOnce = false; missingCopy = false; };
  try {
    await t.test('creates linked draft with new IDs/number and unchanged money, never mutating original', async () => {
      reset(); const tenderOrigin = { schemaVersion: 1, sourceLabel: 'Prüf-LV.pdf', format: 'pdf', method: 'selection',
        ordinal: '1.1.10', title: 'Geländer', description: 'RAL 7016', quantity: 2, unit: 'm', type: 'normal', pdfPages: { start: 3, end: 4 } };
      original.items[0].metadata.tenderOrigin = tenderOrigin;
      const before = JSON.stringify(original); const result = await request(input()); assert.equal(result.status, 201);
      assert.equal(result.body.data.id, 'draft-1'); assert.equal(result.body.data.number, 'ANG-2026-0002'); assert.equal(result.body.data.amount, 171); assert.equal(result.body.data.editable, true); assert.equal(result.body.data.status, 'draft');
      assert.deepEqual(result.body.data.documentAdjustment, original.items[0].metadata.documentAdjustment);
      assert.deepEqual(result.body.data.positions[0].priceAdjustment, original.items[0].metadata.priceAdjustment);
      assert.notEqual(result.body.data.positions[0].id, original.items[0].id); assert.equal(result.body.data.positions[0].title, 'Geländer');
      assert.equal(result.body.data.previousRevision.sourceNumber, original.number); assert.equal(receipts[0].createdBy, 'manager-a');
      assert.equal(result.body.data.currency, 'EUR'); assert.deepEqual(result.body.data.previousRevision.positionLinks, [{ sourceItemId: 'source-item', targetItemId: 'new-item-0' }]); assert.deepEqual(receipts[0].positionLinks, result.body.data.previousRevision.positionLinks);
      const copied = drafts[0].items[0].metadata; assert.equal(copied.calculationReference, undefined); assert.equal(copied.quoteContext.sentAt, null); assert.equal(copied.quoteContext.calculationRunId, null);
      assert.deepEqual(copied.tenderOrigin, tenderOrigin); assert.equal(result.body.data.positions[0].metadata.tenderOrigin, undefined);
      assert.equal(JSON.stringify({ ...original, nextRevision: null }), before); assert.deepEqual(writes, ['draft', 'receipt']);
    });
    await t.test('same confirmed request replays; changed key or changed payload cannot fork a second draft', async () => {
      reset(); const payload = input(); assert.equal((await request(payload)).status, 201); const replay = await request(payload); assert.equal(replay.status, 200); assert.equal(replay.body.replayed, true); assert.equal(replay.body.data.id, 'draft-1');
      assert.equal((await request({ ...payload, positionLinks: [] })).status, 400);
      assert.equal((await request({ ...payload, reason: 'Different' })).body.error, 'quote_revision_idempotency_conflict');
      assert.equal((await request({ ...payload, idempotencyKey: 'request-key-b' })).body.error, 'quote_revision_already_exists'); assert.equal(drafts.length, 1);
    });
    await t.test('replay retains creation links even after an identical line is replaced in the target draft', async () => {
      reset(); const payload = input(); assert.equal((await request(payload)).status, 201); const receiptBefore = JSON.stringify(receipts[0]);
      drafts[0].items[0].id = 'replacement-item';
      const replay = await request(payload); assert.equal(replay.status, 200); assert.equal(replay.body.data.positions[0].id, 'replacement-item');
      assert.deepEqual(replay.body.data.previousRevision.positionLinks, [{ sourceItemId: 'source-item', targetItemId: 'new-item-0' }]); assert.equal(JSON.stringify(receipts[0]), receiptBefore); assert.equal(drafts.length, 1);
    });
    await t.test('unconfirmed copied positions roll back both new draft and receipt instead of guessing links', async () => {
      reset(); missingCopy = true; const result = await request(input()); assert.equal(result.status, 409); assert.equal(result.body.error, 'quote_revision_positions_unconfirmed');
      assert.equal(drafts.length, 0); assert.equal(receipts.length, 0); assert.equal(original.nextRevision, null);
    });
    await t.test('source cannot be accepted or edited and linked draft cannot be removed', async () => {
      reset(); await request(input());
      const response = await request({ status: 'accepted' }, { path: '/source-a', method: 'PATCH' }); assert.equal(response.status, 409); assert.equal(response.body.error, 'quote_superseded');
      assert.equal((await request(undefined, { path: '/draft-1', method: 'DELETE' })).body.error, 'quote_revision_retained');
      assert.equal(original.nextRevision.targetQuoteId, 'draft-1'); assert.equal(original.status, 'SENT');
    });
    await t.test('roles, actor and other tenant fail without writes', async () => {
      for (const options of [{ role: 'USER' }, { role: 'GUEST' }, { actor: '' }, { tenant: 'company-b' }, { tenant: '' }]) { reset(); const response = await request(input(), options); assert([401, 403, 404].includes(response.status)); assert.equal(writes.length, 0); }
    });
    await t.test('accepted, converted, unused draft, linked and pending delivery sources are blocked', async () => {
      for (const patch of [{ status: 'APPROVED' }, { status: 'CONVERTED' }, { status: 'DRAFT', dispatches: [] }, { projects: [{}] }, { customerOrderConfirmation: {} }]) { reset(); Object.assign(original, patch); assert.equal((await request(input())).status, 409); assert.equal(writes.length, 0); }
      reset(); pending = true; assert.equal((await request(input())).body.error, 'quote_dispatch_pending'); assert.equal(writes.length, 0);
      reset(); original.status = 'DRAFT'; original.dispatches = [{ status: 'FAILED' }]; assert.equal((await request(input())).status, 201);
    });
    await t.test('stale versions, inactive customer, bad currency and inconsistent money never write', async () => {
      reset(); assert.equal((await request({ ...input(), expectedUpdatedAt: '2026-10-09T09:00:00.000Z' })).status, 409);
      reset(); activeCustomer = false; assert.equal((await request(input())).body.error, 'customer_not_active');
      reset(); original.currency = 'USD'; assert.equal((await request(input())).status, 409);
      reset(); original.totalAmount = new Prisma.Decimal(172); assert.equal((await request(input())).body.error, 'quote_totals_require_review'); assert.equal(writes.length, 0);
      reset(); original.items[0].metadata.priceAdjustment.percent = 20; assert.equal((await request(input())).body.error, 'quote_positions_need_review'); assert.equal(writes.length, 0);
      reset(); original.items[0].quantity = new Prisma.Decimal('999999999.00000001'); original.items[0].unitPrice = new Prisma.Decimal('0.0001'); original.items[0].metadata.priceAdjustment = null; assert.equal((await request(input())).body.error, 'quote_positions_need_review'); assert.equal(writes.length, 0);
    });
    await t.test('receipt failure rolls back draft and link; quote-number collision retries whole transaction', async () => {
      reset(); failReceipt = true; const log = mock.method(console, 'error', () => undefined);
      try { assert.equal((await request(input())).status, 500); assert.equal(drafts.length, 0); assert.equal(receipts.length, 0); assert.equal(original.nextRevision, null); } finally { log.mock.restore(); }
      reset(); collideOnce = true; assert.equal((await request(input())).status, 201); assert.equal(drafts.length, 1); assert.equal(receipts.length, 1);
    });
  } finally {
    transaction.mock.restore(); await new Promise<void>(done => server.close(() => done())); await outbox.shutdown();
    if (priorDatabase === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = priorDatabase;
    if (priorRabbit === undefined) delete process.env.RABBITMQ_URL; else process.env.RABBITMQ_URL = priorRabbit;
  }
});
