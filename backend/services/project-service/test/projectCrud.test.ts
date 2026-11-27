import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import { Prisma, type PrismaClient } from '@bauplan/database';
import { organizationContext } from '../src/middleware/organization';
import { createProjectRouter } from '../src/routes/projectCrud';

const input = { name: 'Fixture project', customerId: 'c1', customerName: 'Client-supplied wrong name', budget: 100.20,
  startDate: '2026-10-12', endDate: '2026-11-30', description: 'Montage\nNach Zeichnung', address: 'Baustelle 7, Kassel' };
const now = new Date('2026-10-12T12:00:00Z');
const customer = { legalName: 'Fixture customer', displayName: 'Customer master', email: 'fixture@example.test', legacyAddress: null,
  addresses: [{ id: 'billing', type: 'BILLING', street: 'Rechnung 1', additionalLine: '', postalCode: '34117', city: 'Kassel', countryCode: 'DE', isDefault: true },
    { id: 'delivery', type: 'DELIVERY', street: 'Lieferung 2', additionalLine: '', postalCode: '34117', city: 'Kassel', countryCode: 'DE', isDefault: false }] };
function fixture() {
  const records = new Map<string, any>();
  let actorAvailable = true, customerAvailable = true, quoteAvailable = true, databaseError: unknown, writeError: unknown;
  const tx = {
    projectTask: { groupBy: mock.fn(async (_args: any) => [{ status: 'TODO', _count: { _all: 2 } }, { status: 'DONE', _count: { _all: 1 } }, { status: 'CANCELLED', _count: { _all: 1 } }]), count: mock.fn(async (_args: any) => 1) },
    projectTeamMember: { count: mock.fn(async (args: any) => args.where.userId ? 1 : 2) },
    companyAppointment: { groupBy: mock.fn(async (_args: any) => [{ status: 'SCHEDULED', _count: { _all: 2 } }, { status: 'COMPLETED', _count: { _all: 1 } }]) },
    projectLaborEntry: { groupBy: mock.fn(async (_args: any) => [{ status: 'PENDING', _count: { _all: 3 } }, { status: 'APPROVED', _count: { _all: 4 } }]) },
    user: { findFirst: mock.fn(async (_query: { where: Record<string, unknown> }) => actorAvailable ? { id: 'local-user' } : null) },
    businessPartner: { findFirst: mock.fn(async ({ where }: any) => customerAvailable && where.organizationId === 'org-a' && ['c1', 'c2'].includes(where.id) ? { id: where.id } : null) },
    quote: { findFirst: mock.fn(async ({ where }: any) => quoteAvailable && where.organizationId === 'org-a' && where.id === 'q1' && where.customerId === 'c1' ? { id: 'q1' } : null) },
    project: {
      findMany: mock.fn(async ({ where, select }: any) => {
        if (select?.number) return [...records.values()].filter(row => row.number.startsWith(where.number.startsWith)).map(row => ({ number: row.number }));
        return [...records.values()].filter(row => row.organizationId === where.organizationId && (!where.status || row.status === where.status) && (!where.customerId || row.customerId === where.customerId)
          && (where.archivedAt === undefined || (where.archivedAt === null ? row.archivedAt === null : row.archivedAt !== null)));
      }),
      findUnique: mock.fn(async ({ where }: any) => { const row = records.get(where.id); return row?.organizationId === where.organizationId ? { ...row } : null; }),
      create: mock.fn(async ({ data }: any) => {
        if (writeError) throw writeError;
        const row = { id: `p${records.size + 1}`, quoteId: null, budget: null, startDate: null, endDate: null, description: null, address: null,
          status: 'PLANNING', archivedAt: null, createdAt: now, updatedAt: now, ...data, customer };
        records.set(row.id, row); return row;
      }),
      update: mock.fn(async ({ where, data }: any) => {
        if (writeError) throw writeError;
        const row = records.get(where.id); if (!row || row.organizationId !== where.organizationId) throw { code: 'P2025' };
        const updated = { ...row, ...data }; records.set(row.id, updated); return updated;
      }),
      delete: mock.fn(async ({ where }: any) => {
        if (writeError) throw writeError;
        const row = records.get(where.id); if (!row || row.organizationId !== where.organizationId) throw { code: 'P2025' };
        records.delete(where.id); return row;
      }),
    },
  };
  const db = { $transaction: mock.fn(async (callback: (client: typeof tx) => Promise<unknown>, _options: unknown) => {
    if (databaseError) throw databaseError; return callback(tx);
  }) };
  return { tx, db, records,
    seed: (patch: Record<string, unknown> = {}) => { const row = { id: 'p1', number: `PRJ-${new Date().getFullYear()}-0042`, organizationId: 'org-a',
      customerId: 'c1', quoteId: null, name: 'Existing', status: 'ACTIVE', budget: new Prisma.Decimal(20), startDate: new Date('2026-10-12'), endDate: new Date('2026-11-30'),
      description: null, address: null, archivedAt: null, createdAt: now, updatedAt: now, customer, ...patch }; records.set(String(row.id), row); return row; },
    disableActor: () => { actorAvailable = false; }, disableCustomer: () => { customerAvailable = false; }, disableQuote: () => { quoteAvailable = false; },
    failDatabase: (error: unknown) => { databaseError = error; }, failWrite: (error: unknown) => { writeError = error; } };
}
type Fixture = ReturnType<typeof fixture>;
type Call = (method: string, path?: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any; cache: string | null }>;
async function withServer(run: (f: Fixture, call: Call) => Promise<void>) {
  const f = fixture(); const app = express(); app.use(express.json());
  app.use('/projects', organizationContext, createProjectRouter(f.db as unknown as PrismaClient));
  const server = createServer(app); await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/projects`;
  const call: Call = async (method, path = '', body, headers = {}) => {
    const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-tenant-id': 'org-a', 'x-user-id': 'actor-a', 'x-role': 'MANAGER', ...headers }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    return { status: response.status, body: response.status === 204 ? null : await response.json(), cache: response.headers.get('cache-control') };
  };
  try { await run(f, call); } finally { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

test('task presence overview timestamps after the read and discards sessions that expired during it', () => withServer(async (f, call) => {
  const started = new Date('2026-11-05T12:00:00.000Z');
  const sampled = new Date('2026-11-05T12:00:01.000Z');
  const expiresAt = new Date('2026-11-05T12:00:31.000Z');
  const clocks = [started, sampled];
  Object.assign(f.db, {
    $queryRaw: async () => [{ now: clocks.shift() }],
    user: { findFirst: async () => ({ id: 'local-user', role: 'MANAGER' }) },
    projectTask: { findMany: async () => {
      assert.equal(clocks.length, 1);
      return [{
        id: 't1', presenceLeases: [
          { actorId: 'new-editor', mode: 'editing', expiresAt, actor: { firstName: 'Alex', lastName: 'Planung' } },
          { actorId: 'expired-editor', mode: 'editing', expiresAt: new Date('2026-11-05T12:00:00.500Z'), actor: { firstName: 'Mara', lastName: 'Planung' } },
        ],
      }];
    } },
  });
  const response = await call('POST', '/p1/tasks/presence-overview', { taskIds: ['t1'] });
  assert.equal(response.status, 200);
  assert.equal(response.cache, 'private, no-store');
  assert.deepEqual(response.body.data, {
    schemaVersion: 1, projectId: 'p1', serverTime: sampled.toISOString(),
    tasks: [{ taskId: 't1', editors: [{ userId: 'new-editor', name: 'Alex Planung', expiresAt: expiresAt.toISOString() }] }],
  });
  assert.equal(clocks.length, 0);
}));

test('USER project list/detail redact all financial relations and future fields while management retains them', () => withServer(async (f, call) => {
  f.seed({ quoteId: 'private-quote', invoices: [{ id: 'private-invoice', totalAmount: 4321, items: [{ unitPrice: 999 }] }], quote: { items: [{ unitPrice: 888 }] },
    deliveryNotes: [{ items: [{ unitPrice: 777 }] }], spent: 123, invoicedAmount: 456, builtAmount: 789, futureSensitiveField: 'private-future-value' });
  for (const path of ['', '/p1']) {
    const result = await call('GET', path, undefined, { 'x-role': 'USER' }); assert.equal(result.status, 200); assert.equal(result.cache, 'private, no-store');
    const row = path ? result.body.data : result.body.data[0]; assert.equal(row.name, 'Existing'); assert.equal(row.customerName, 'Customer master');
    for (const key of ['budget', 'spent', 'invoicedAmount', 'builtAmount', 'quoteId', 'quote', 'invoices', 'deliveryNotes', 'futureSensitiveField']) assert(!(key in row), key);
    const manager = await call('GET', path); assert.equal((path ? manager.body.data : manager.body.data[0]).budget, 20);
  }
  const ownQueries = [...f.tx.project.findMany.mock.calls, ...f.tx.project.findUnique.mock.calls].map(call => call.arguments[0]).filter((query: any) => query.include && !query.include.invoices);
  assert.equal(ownQueries.length, 2); assert(ownQueries.every((query: any) => !query.include.quote && !query.include.deliveryNotes));
}));

test('real HTTP create/list/reload preserves form details and displays the site independently of customer addresses', () => withServer(async (f, call) => {
  const created = await call('POST', '', input); assert.equal(created.status, 201); assert.equal(created.cache, 'private, no-store');
  assert.equal(created.body.data.customerName, 'Customer master'); assert.equal(created.body.data.address, input.address);
  assert.equal(created.body.data.billingAddress, 'Rechnung 1, 34117 Kassel, DE'); assert.equal(created.body.data.deliveryAddress, 'Lieferung 2, 34117 Kassel, DE');
  for (const response of [created, await call('GET'), await call('GET', '/p1')]) {
    const row = Array.isArray(response.body.data) ? response.body.data[0] : response.body.data;
    assert.equal(row.address, input.address); assert.equal(row.description, input.description); assert.equal(row.endDate.slice(0, 10), input.endDate);
    assert.equal(row.customerName, 'Customer master'); assert.equal(row.budget, 100.2);
  }
  assert.equal(f.tx.project.create.mock.callCount(), 1);
  assert.deepEqual(f.db.$transaction.mock.calls[0].arguments[1], { timeout: 30000, isolationLevel: 'Serializable' });
  const data = f.tx.project.create.mock.calls[0].arguments[0].data;
  assert.equal(data.organizationId, 'org-a'); assert.equal(data.endDate.toISOString(), '2026-11-30T00:00:00.000Z'); assert(!('customerName' in data));
}));
test('HTTP patch preserves omitted values but stores zero, new details and frontend status', () => withServer(async (f, call) => {
  f.seed({ address: 'Old site', description: 'Old note' });
  const response = await call('PATCH', '/p1', { budget: 0, description: 'Updated\nDetails', address: 'New site', status: 'on-hold' });
  assert.equal(response.status, 200); assert.equal(response.body.data.budget, 0); assert.equal(response.body.data.status, 'on-hold');
  const row = f.records.get('p1'); assert.equal(row.status, 'PAUSED'); assert.equal(row.budget.toFixed(2), '0.00');
  assert.equal(row.description, 'Updated\nDetails'); assert.equal(row.endDate.toISOString().slice(0, 10), '2026-11-30');
  assert.deepEqual(f.tx.project.update.mock.calls[0].arguments[0].where, { id: 'p1', organizationId: 'org-a' });
}));
test('optional values can be cleared explicitly; empty site never becomes the customer delivery address', () => withServer(async (f, call) => {
  f.seed({ address: 'Old site', description: 'Old note' });
  const response = await call('PATCH', '/p1', { address: null, description: '', startDate: null, endDate: '', budget: null });
  assert.equal(response.status, 200); assert.equal(response.body.data.address, ''); assert.equal(response.body.data.description, '');
  const row = f.records.get('p1'); assert.equal(row.address, ''); assert.equal(row.endDate, null); assert.equal(row.startDate, null); assert.equal(row.budget, null);
  assert.equal((await call('GET', '/p1')).body.data.address, '');
}));
test('legacy projects without a saved site retain the address fallback; saved sites never get overwritten', () => withServer(async (f, call) => {
  f.seed(); assert.equal((await call('GET', '/p1')).body.data.address, 'Lieferung 2, 34117 Kassel, DE');
  await call('PATCH', '/p1', { address: 'Project site' });
  assert.equal((await call('GET', '/p1')).body.data.address, 'Project site');
}));
test('invalid fields and forged financial/tenant data are rejected before any transaction', () => withServer(async (f, call) => {
  for (const patch of [{ endDate: '2026-10-11' }, { startDate: '2026-02-30' }, { budget: -1 }, { budget: 1.234 }, { address: {} }, { description: 'A'.repeat(10001) }, { organizationId: 'org-b' }, { status: 'archived' }, { customerId: '../../c1' }]) assert.equal((await call('POST', '', { ...input, ...patch })).status, 400);
  for (const body of [{}, { progress: 10 }, { spent: 20 }, { quoteId: 'q2' }, { customerName: 'Only a name' }]) assert.equal((await call('PATCH', '/p1', body)).status, 400);
  assert.equal(f.db.$transaction.mock.callCount(), 0); assert.equal(f.tx.project.create.mock.callCount(), 0);
}));
test('partial date patches are compared with the stored counterpart before writing', () => withServer(async (f, call) => {
  f.seed();
  assert.equal((await call('PATCH', '/p1', { endDate: '2026-10-11' })).status, 400);
  assert.equal((await call('PATCH', '/p1', { startDate: '2026-12-01' })).status, 400);
  assert.equal(f.tx.project.update.mock.callCount(), 0);
  assert.equal((await call('PATCH', '/p1', { endDate: '2026-10-12' })).status, 200);
}));
test('only ADMIN/MANAGER can create, patch and delete; missing context never reaches DB', () => withServer(async (f, call) => {
  for (const [method, path] of [['POST', ''], ['PATCH', '/p1'], ['DELETE', '/p1']]) assert.equal((await call(method, path, method === 'DELETE' ? undefined : input, { 'x-role': 'USER' })).status, 403);
  for (const headers of [{ 'x-user-id': '' }, { 'x-tenant-id': '' }, { 'x-role': 'GUEST' }]) assert.notEqual((await call('GET', '', undefined, headers)).status, 200);
  assert.equal(f.db.$transaction.mock.callCount(), 0);
  assert.equal((await call('POST', '', input, { 'x-role': 'ADMIN' })).status, 201);
}));
test('inactive or stale mirrored accounts cannot read or mutate projects', () => withServer(async (f, call) => {
  f.seed(); f.disableActor();
  for (const [method, path, body] of [['GET', '', undefined], ['GET', '/p1', undefined], ['POST', '', input], ['PATCH', '/p1', { name: 'Changed' }], ['DELETE', '/p1', undefined]] as const) assert.equal((await call(method, path, body)).status, 403);
  assert.equal(f.tx.project.create.mock.callCount(), 0); assert.equal(f.tx.project.update.mock.callCount(), 0); assert.equal(f.tx.project.delete.mock.callCount(), 0);
  assert.deepEqual(f.tx.user.findFirst.mock.calls[0].arguments[0].where, { organizationId: 'org-a', supabaseId: 'actor-a', role: 'MANAGER', status: 'ACTIVE' });
}));
test('list/detail/patch/delete use the authenticated tenant, never a supplied or foreign project tenant', () => withServer(async (f, call) => {
  f.seed(); const headers = { 'x-tenant-id': 'org-b', 'x-user-id': 'actor-b' };
  assert.deepEqual((await call('GET', '', undefined, headers)).body.data, []);
  assert.equal((await call('GET', '/p1', undefined, headers)).status, 404);
  assert.equal((await call('PATCH', '/p1', { name: 'Foreign edit' }, headers)).status, 404);
  assert.equal((await call('DELETE', '/p1', undefined, headers)).status, 404);
  assert.equal(f.records.get('p1').name, 'Existing'); assert.equal(f.tx.project.update.mock.callCount(), 0);
}));
test('creation requires an active same-tenant customer and a matching quote/customer association', () => withServer(async (f, call) => {
  assert.equal((await call('POST', '', input, { 'x-tenant-id': 'org-b', 'x-user-id': 'actor-b' })).status, 409);
  assert.equal((await call('POST', '', { ...input, quoteId: 'foreign-quote' })).status, 409);
  assert.equal((await call('POST', '', { ...input, customerId: 'c2', quoteId: 'q1' })).status, 409);
  assert.equal(f.tx.project.create.mock.callCount(), 0);
  assert.equal((await call('POST', '', { ...input, quoteId: 'q1' })).status, 201);
  f.disableCustomer(); assert.equal((await call('POST', '', input)).status, 409);
}));
test('changing the customer cannot break an existing quote association', () => withServer(async (f, call) => {
  f.seed({ quoteId: 'q1' }); assert.equal((await call('PATCH', '/p1', { customerId: 'c2' })).status, 409);
  assert.equal(f.tx.project.update.mock.callCount(), 0); assert.equal(f.records.get('p1').customerId, 'c1');
}));
test('frontend and database status filters are actually applied; invalid filters never silently broaden the list', () => withServer(async (f, call) => {
  f.seed({ status: 'PAUSED' });
  assert.equal((await call('GET', '?status=on-hold')).body.data.length, 1);
  assert.equal((await call('GET', '?status=ACTIVE')).body.data.length, 0);
  for (const query of ['?status=archived', '?status=__proto__', '?status=active&status=planning', '?customerId=../../a', '?organizationId=org-b']) assert.equal((await call('GET', query)).status, 400);
}));
test('project numbers use the highest existing number rather than total row count', () => withServer(async (f, call) => {
  f.seed(); const response = await call('POST', '', input); assert.equal(response.status, 201);
  assert.equal(response.body.data.number, `PRJ-${new Date().getFullYear()}-0043`);
}));

test('archive/restore is repeat-safe, preserves commercial status and leaves details and number intact', () => withServer(async (f, call) => {
  const before = f.seed({ status: 'CANCELLED', address: 'Site', description: 'Details' });
  const archived = await call('POST', '/p1/archive', {}); assert.equal(archived.status, 200);
  assert.equal(archived.body.data.status, 'cancelled'); assert.ok(archived.body.data.archivedAt);
  assert.equal((await call('POST', '/p1/archive')).body.data.archivedAt, archived.body.data.archivedAt);
  assert.equal(f.tx.project.update.mock.callCount(), 1);
  assert.deepEqual(await call('GET', '/p1'), { status: 200, body: archived.body, cache: 'private, no-store' });
  assert.deepEqual((await call('GET')).body.data, []);
  for (const query of ['?archive=only', '?archive=include', '?status=cancelled&archive=only']) assert.equal((await call('GET', query)).body.data.length, 1);
  const restored = await call('POST', '/p1/restore'); assert.equal(restored.status, 200); assert.equal(restored.body.data.archivedAt, null);
  assert.equal((await call('POST', '/p1/restore')).status, 200); assert.equal(f.tx.project.update.mock.callCount(), 2);
  const row = f.records.get('p1');
  for (const field of ['status', 'number', 'customerId', 'quoteId', 'budget', 'address', 'description', 'startDate', 'endDate']) assert.deepEqual(row[field], (before as any)[field]);
  assert.equal((await call('GET')).body.data.length, 1);
}));

test('archive permissions, tenant isolation, strict bodies/filters and inactive accounts fail closed', () => withServer(async (f, call) => {
  f.seed();
  for (const action of ['archive', 'restore']) {
    assert.equal((await call('POST', `/p1/${action}`, {}, { 'x-role': 'USER' })).status, 403);
    assert.equal((await call('POST', `/p1/${action}`, {}, { 'x-tenant-id': 'org-b', 'x-user-id': 'actor-b' })).status, 404);
    assert.equal((await call('POST', `/p1/${action}`, { status: 'CANCELLED' })).status, 400);
    assert.equal((await call('POST', `/p1/${action}?organizationId=org-b`, {})).status, 400);
  }
  for (const query of ['?archive=unknown', '?archive=include&archive=only', '?archive[not]=null']) assert.equal((await call('GET', query)).status, 400);
  assert.equal((await call('PATCH', '/p1', { archivedAt: now.toISOString() })).status, 400);
  f.disableActor(); assert.equal((await call('POST', '/p1/archive')).status, 403);
  assert.equal(f.tx.project.update.mock.callCount(), 0); assert.equal(f.records.get('p1').status, 'ACTIVE');
}));

test('archive conflicts and unavailable storage never produce success or automatic retries', () => withServer(async (f, call) => {
  f.seed(); f.failWrite({ code: 'P2034' });
  assert.equal((await call('POST', '/p1/archive')).status, 409); assert.equal(f.tx.project.update.mock.callCount(), 1);
  assert.equal(f.records.get('p1').archivedAt, null);
  f.failDatabase(new Error('unavailable')); assert.equal((await call('POST', '/p1/archive')).status, 503);
}));

test('statistics count real sources, label scope and never invent task, team, progress or financial values', () => withServer(async (f, call) => {
  f.seed({ archivedAt: now });
  const response = await call('GET', '/p1/stats'); assert.equal(response.status, 200); assert.equal(response.cache, 'private, no-store');
  const data = response.body.data;
  assert.equal(data.projectId, 'p1'); assert.equal(data.organizationId, 'org-a'); assert.equal(data.scope, 'PROJECT');
  assert.equal(data.schemaVersion, 3); assert.equal(data.source, 'central_project_records'); assert.equal(data.teamMembers, 2);
  assert.equal(data.totalTasks, 3); assert.equal(data.completedTasks, 1); assert.equal(data.overdueTasks, 1); assert.equal(data.cancelledTasks, 1); assert.equal(data.taskCompletionPercent, 33); assert.equal(data.progress, null);
  assert.deepEqual(data.appointments, { scheduled: 2, completed: 1, cancelled: 0 });
  assert.deepEqual(data.laborEntries, { pending: 3, approved: 4, cancelled: 0 });
  for (const key of ['budget', 'hourlyCostRate', 'totalCost', 'employeeId']) assert(!(key in data));
  for (const source of [f.tx.companyAppointment, f.tx.projectLaborEntry]) assert.deepEqual(source.groupBy.mock.calls[0].arguments[0].where, { organizationId: 'org-a', projectId: 'p1' });
}));

test('USER statistics use the mirrored local actor for own labor and created/assigned appointments', () => withServer(async (f, call) => {
  f.seed(); const response = await call('GET', '/p1/stats', undefined, { 'x-role': 'USER' });
  assert.equal(response.status, 200); assert.equal(response.body.data.scope, 'SELF');
  assert.equal(response.body.data.teamMembers, 1);
  assert.deepEqual(f.tx.companyAppointment.groupBy.mock.calls[0].arguments[0].where, { organizationId: 'org-a', projectId: 'p1', OR: [
    { creatorId: 'local-user' }, { assignees: { some: { organizationId: 'org-a', userId: 'local-user' } } },
  ] });
  assert.deepEqual(f.tx.projectLaborEntry.groupBy.mock.calls[0].arguments[0].where, { organizationId: 'org-a', projectId: 'p1', employeeId: 'local-user' });
  assert.deepEqual(f.tx.projectTeamMember.count.mock.calls[0].arguments[0].where, { organizationId: 'org-a', projectId: 'p1', removedAt: null,
    user: { is: { status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER', 'USER'] } } }, userId: 'local-user' });
  assert.deepEqual(f.tx.projectTask.groupBy.mock.calls[0].arguments[0].where, { organizationId: 'org-a', projectId: 'p1', assigneeId: 'local-user' });
}));

test('statistics never broaden to another tenant or accept forged scope; DB failure is not zero evidence', () => withServer(async (f, call) => {
  f.seed();
  assert.equal((await call('GET', '/p1/stats?scope=PROJECT')).status, 400);
  assert.equal((await call('GET', '/p1/stats', undefined, { 'x-tenant-id': 'org-b', 'x-user-id': 'actor-b' })).status, 404);
  assert.equal((await call('GET', '/missing/stats')).status, 404);
  assert.equal(f.tx.companyAppointment.groupBy.mock.callCount(), 0);
  f.failDatabase(new Error('unavailable')); assert.equal((await call('GET', '/p1/stats')).status, 503);
  f.failDatabase(null); f.disableActor(); assert.equal((await call('GET', '/p1/stats')).status, 403);
}));
test('database/serialization/unique failures do not return a fake saved project and are never retried', () => withServer(async (f, call) => {
  for (const code of ['P2002', 'P2003', 'P2034']) {
    f.failWrite({ code }); const before = f.tx.project.create.mock.callCount();
    const response = await call('POST', '', input); assert.equal(response.status, 409); assert.deepEqual(response.body, { error: 'project_conflict' });
    assert.equal(f.tx.project.create.mock.callCount(), before + 1); assert.equal(f.records.size, 0);
  }
  f.failDatabase(new Error('synthetic missing migration'));
  const response = await call('POST', '', input); assert.equal(response.status, 503); assert.deepEqual(response.body, { error: 'project_service_unavailable' });
}));
test('delete confirms only a same-tenant completed deletion; foreign keys remain conflicts', () => withServer(async (f, call) => {
  f.seed(); f.failWrite({ code: 'P2003' }); assert.equal((await call('DELETE', '/p1')).status, 409); assert.equal(f.records.size, 1);
  f.failWrite(undefined); assert.equal((await call('DELETE', '/p1')).status, 204); assert.equal(f.records.size, 0);
  assert.equal((await call('DELETE', '/p1')).status, 404);
}));
