import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { PrismaClient } from '@bauplan/database';
import { organizationContext } from '../src/middleware/organization';
import { createProjectTeamRouter } from '../src/routes/projectTeam';

function fixture() {
  const people = new Map([
    ['manager-a', { id: 'manager-a', organizationId: 'org-a', supabaseId: 'actor-a', role: 'MANAGER', status: 'ACTIVE', firstName: 'Manager', lastName: 'A', email: 'manager@example.test' }],
    ['u1', { id: 'u1', organizationId: 'org-a', supabaseId: 'actor-user', role: 'USER', status: 'ACTIVE', firstName: 'Monteur', lastName: 'A', email: 'worker@example.test' }],
    ['foreign', { id: 'foreign', organizationId: 'org-b', supabaseId: 'actor-b', role: 'MANAGER', status: 'ACTIVE', firstName: 'Other', lastName: 'Firm', email: 'other@example.test' }],
  ]);
  const project = { id: 'p1', organizationId: 'org-a', archivedAt: null as Date | null, status: 'ACTIVE' };
  const members = new Map<string, any>(), history: any[] = [];
  let error: unknown;
  const tx = {
    user: {
      findFirst: mock.fn(async ({ where }: any) => [...people.values()].find(person => person.organizationId === where.organizationId
        && (!where.id || person.id === where.id) && (!where.supabaseId || person.supabaseId === where.supabaseId)
        && person.status === where.status && (typeof where.role === 'string' ? person.role === where.role : where.role.in.includes(person.role))) ?? null),
      findMany: mock.fn(async ({ where }: any) => [...people.values()].filter(person => person.organizationId === where.organizationId && person.status === where.status && where.role.in.includes(person.role))),
    },
    project: { findUnique: mock.fn(async ({ where }: any) => where.organizationId === project.organizationId && where.id === project.id ? project : null) },
    projectTeamMember: {
      findMany: mock.fn(async ({ where }: any) => [...members.values()].filter(row => row.organizationId === where.organizationId && row.projectId === where.projectId && (!where.userId || row.userId === where.userId))
        .map(row => ({ ...row, user: people.get(row.userId), changes: history.filter(change => change.membershipId === row.id).reverse().slice(0, 10).map(change => ({ version: change.version, active: change.active, createdAt: change.createdAt })) }))),
      findUnique: mock.fn(async ({ where }: any) => members.get(where.organizationId_projectId_userId.userId) ?? null),
      create: mock.fn(async ({ data }: any) => { const row = { id: `member-${data.userId}`, version: 1, joinedAt: new Date('2026-10-14'), removedAt: null, removedBy: null, ...data }; members.set(data.userId, row); return row; }),
      update: mock.fn(async ({ where, data }: any) => { const row = members.get(where.organizationId_projectId_userId.userId); if (where.version !== row.version) throw { code: 'P2025' };
        const updated = { ...row, ...data, version: row.version + data.version.increment }; members.set(row.userId, updated); return updated; }),
    },
    projectTeamChange: { create: mock.fn(async ({ data }: any) => { history.push({ ...data, createdAt: new Date() }); return data; }) },
  };
  const db = { $transaction: mock.fn(async (callback: (client: typeof tx) => Promise<unknown>, _options: unknown) => { if (error) throw error; return callback(tx); }) };
  return { tx, db, people, project, members, history, fail: (value: unknown) => { error = value; } };
}
type Call = (method: string, path?: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any; cache: string | null }>;
async function withServer(run: (f: ReturnType<typeof fixture>, call: Call) => Promise<void>) {
  const f = fixture(), app = express(); app.use(express.json()); app.use('/projects', organizationContext, createProjectTeamRouter(f.db as unknown as PrismaClient));
  const server = createServer(app); await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/projects`;
  const call: Call = async (method, path = '/p1/team', body, headers = {}) => {
    const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-tenant-id': 'org-a', 'x-user-id': 'actor-a', 'x-role': 'MANAGER', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json(), cache: response.headers.get('cache-control') };
  };
  try { await run(f, call); } finally { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
test('real HTTP add/read/remove/reactivate preserves one membership and an atomic change journal', () => withServer(async (f, call) => {
  assert.equal((await call('PUT', '/p1/team/u1', { version: null, active: true })).status, 200);
  const report = await call('GET'); assert.equal(report.cache, 'private, no-store'); assert.equal(report.body.data.source, 'central_project_team'); assert.equal(report.body.data.scope, 'PROJECT');
  assert.equal(report.body.data.canManage, true); assert.equal(report.body.data.members[0].name, 'Monteur A');
  assert.equal((await call('PUT', '/p1/team/u1', { version: 1, active: false })).body.data.version, 2);
  assert.equal((await call('GET')).body.data.members[0].removedAt !== null, true);
  assert.equal((await call('PUT', '/p1/team/u1', { version: 2, active: true })).body.data.version, 3);
  assert.equal(f.members.size, 1); assert.equal(f.members.get('u1').removedAt, null);
  assert.deepEqual(f.history.map(row => [row.version, row.active, row.actorId]), [[1, true, 'manager-a'], [2, false, 'manager-a'], [3, true, 'manager-a']]);
  assert.deepEqual(f.db.$transaction.mock.calls[0].arguments[1], { isolationLevel: 'Serializable', timeout: 30000 });
}));
test('stale versions and duplicate first writes conflict without generating another journal entry', () => withServer(async (f, call) => {
  await call('PUT', '/p1/team/u1', { version: null, active: true });
  for (const body of [{ version: null, active: true }, { version: 2, active: false }]) assert.equal((await call('PUT', '/p1/team/u1', body)).status, 409);
  assert.equal((await call('PUT', '/p1/team/u1', { version: 1, active: true })).status, 200);
  assert.equal(f.tx.projectTeamMember.create.mock.callCount(), 1); assert.equal(f.tx.projectTeamMember.update.mock.callCount(), 0); assert.equal(f.history.length, 1);
}));
test('strict fields, identifiers and versions reject mass assignment before a DB transaction', () => withServer(async (f, call) => {
  for (const body of [{}, { active: true }, { version: null, active: 'true' }, { version: 0, active: true }, { version: 1.5, active: true }, { version: '1', active: true }, { version: 2147483647, active: true }, { version: null, active: true, organizationId: 'org-b' }, []]) assert.equal((await call('PUT', '/p1/team/u1', body)).status, 400);
  assert.equal((await call('GET', '/p1/team?scope=PROJECT')).status, 400);
  assert.equal((await call('PUT', '/p1/team/u1?organizationId=org-b', { version: null, active: true })).status, 400);
  assert.equal(f.db.$transaction.mock.callCount(), 0);
}));
test('USER sees only self membership and no company people list; no financial/auth fields are projected', () => withServer(async (f, call) => {
  await call('PUT', '/p1/team/u1', { version: null, active: true }); await call('PUT', '/p1/team/manager-a', { version: null, active: true });
  const response = await call('GET', '/p1/team', undefined, { 'x-role': 'USER', 'x-user-id': 'actor-user' });
  assert.equal(response.status, 200); const data = response.body.data; assert.equal(data.scope, 'SELF'); assert.equal(data.canManage, false); assert.deepEqual(data.people, []);
  assert.deepEqual(data.members.map((row: any) => row.userId), ['u1']);
  assert.deepEqual(f.tx.projectTeamMember.findMany.mock.calls.at(-1)!.arguments[0].where, { organizationId: 'org-a', projectId: 'p1', userId: 'u1' });
  for (const key of ['email', 'passwordHash', 'supabaseId', 'role', 'hourlyRate', 'actorId']) assert(!(key in data.members[0]));
  assert(!('actorId' in data.members[0].changes[0]));
}));
test('only ADMIN/MANAGER may write; missing, guest and inactive actor contexts are rejected', () => withServer(async (f, call) => {
  assert.equal((await call('PUT', '/p1/team/u1', { version: null, active: true }, { 'x-role': 'USER', 'x-user-id': 'actor-user' })).status, 403);
  for (const headers of [{ 'x-user-id': '' }, { 'x-tenant-id': '' }, { 'x-role': 'GUEST' }]) assert.notEqual((await call('GET', '/p1/team', undefined, headers)).status, 200);
  f.people.get('manager-a')!.status = 'SUSPENDED'; assert.equal((await call('GET')).status, 403);
  assert.equal(f.tx.projectTeamMember.create.mock.callCount(), 0);
}));
test('foreign projects and people do not leak or get assigned across tenants', () => withServer(async (f, call) => {
  const foreign = { 'x-tenant-id': 'org-b', 'x-user-id': 'actor-b' };
  assert.equal((await call('GET', '/p1/team', undefined, foreign)).status, 404);
  assert.equal((await call('PUT', '/p1/team/u1', { version: null, active: true }, foreign)).status, 404);
  assert.equal((await call('PUT', '/p1/team/foreign', { version: null, active: true })).status, 409);
  assert.equal(f.tx.projectTeamMember.create.mock.callCount(), 0);
}));
test('inactive or guest people cannot be added; old inactive membership remains readable/removable', () => withServer(async (f, call) => {
  await call('PUT', '/p1/team/u1', { version: null, active: true }); f.people.get('u1')!.status = 'INACTIVE';
  assert.equal((await call('GET')).body.data.members[0].isActive, false);
  assert.equal((await call('PUT', '/p1/team/u1', { version: 1, active: false })).status, 200);
  assert.equal((await call('PUT', '/p1/team/u1', { version: 2, active: true })).status, 409);
  f.people.get('u1')!.status = 'ACTIVE'; f.people.get('u1')!.role = 'GUEST';
  assert.equal((await call('PUT', '/p1/team/u1', { version: 2, active: true })).status, 409);
}));
test('archived and cancelled projects retain readable history but cannot change membership', () => withServer(async (f, call) => {
  await call('PUT', '/p1/team/u1', { version: null, active: true });
  for (const mode of ['archived', 'cancelled']) {
    f.project.archivedAt = mode === 'archived' ? new Date() : null; f.project.status = mode === 'cancelled' ? 'CANCELLED' : 'ACTIVE';
    const response = await call('GET'); assert.equal(response.status, 200); assert.equal(response.body.data.canManage, false); assert.deepEqual(response.body.data.people, []);
    assert.equal((await call('PUT', '/p1/team/u1', { version: 1, active: false })).status, 409);
  }
  assert.equal(f.history.length, 1);
}));
test('missing membership cannot be removed; DB/serialization failures do not become empty successful reports or retry writes', () => withServer(async (f, call) => {
  assert.equal((await call('PUT', '/p1/team/u1', { version: null, active: false })).status, 409);
  f.fail(new Error('unavailable')); assert.equal((await call('GET')).status, 503);
  f.fail({ code: 'P2034' }); assert.equal((await call('PUT', '/p1/team/u1', { version: null, active: true })).status, 409);
  assert.equal(f.tx.projectTeamMember.create.mock.callCount(), 0);
}));
test('too many memberships or candidates never truncate to a working-looking report', () => withServer(async (f, call) => {
  f.tx.user.findMany.mock.mockImplementation(async () => Array.from({ length: 1001 }, () => f.people.get('u1')!));
  assert.equal((await call('GET')).status, 503);
}));
