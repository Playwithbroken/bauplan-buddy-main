import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { PrismaClient } from '@bauplan/database';
import { organizationContext } from '../src/middleware/organization';
import { createLaborRouter } from '../src/routes/labor';
import { createTaskHoursRouter } from '../src/routes/taskHours';
import { taskHours } from '../src/domain/taskHours';
import { createPersonalLaborRouter } from '../src/routes/personalLabor';

const task = (id: string, plannedMinutes: number | null = 120, status = 'TODO') => ({ id, title: `Task ${id}`, plannedMinutes, status });
const entry = (id: string, taskId: string | null, status = 'APPROVED', minutes = 60) => ({ id, taskId, status, minutes, workDate: new Date('2026-10-01'),
  approvedAt: status === 'APPROVED' ? new Date('2026-10-02') : null, cancelledAt: status === 'CANCELLED' ? new Date('2026-10-03') : null });
test('task time partitions each booking exactly once, with missing/cancelled plans and unassigned history explicit', () => {
  const report = taskHours([task('t1'), task('t2', null), task('t3', 90, 'CANCELLED')], [entry('e1', 't1'), entry('e2', 't1', 'PENDING', 30), entry('e3', null), entry('e4', 't2'), entry('e5', 't3'), entry('e6', 't1', 'CANCELLED')], '2026-10-15', false);
  assert.equal(report.total.approved.minutes, 240); assert.equal(report.unassigned.approved.minutes, 60); assert.equal(report.outsideView.approved.minutes, 0);
  assert.equal(report.tasks[0].comparison.deltaMinutes, -60); assert.equal(report.tasks[0].actual.pending.minutes, 30); assert.equal(report.tasks[0].actual.cancelled.minutes, 60);
  assert.equal(report.tasks[1].comparison.deltaMinutes, null); assert.equal(report.tasks[2].comparison.deltaMinutes, null); assert.equal(report.tasks[2].actual.approved.minutes, 60);
});
test('SELF hides former task IDs/titles but retains own time in an opaque outside-view bucket', () => {
  const entries = [entry('e1', 'former-private-task'), entry('e2', null)];
  const report = taskHours([], entries, '2026-10-15', true);
  assert.equal(report.outsideView.approved.minutes, 60); assert.equal(report.unassigned.approved.minutes, 60); assert(!JSON.stringify(report).includes('former-private-task'));
  assert.throws(() => taskHours([], entries, '2026-10-15', false));
  assert.throws(() => taskHours([task('t1')], [{ ...entry('e1', null), taskId: undefined as never }], '2026-10-15', true));
});

function fixture() {
  const users = [{ id: 'manager', supabaseId: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE', firstName: 'Manager', lastName: 'A', email: 'a@example.test' },
    { id: 'u1', supabaseId: 'actor-user', organizationId: 'org-a', role: 'USER', status: 'ACTIVE', firstName: 'Worker', lastName: 'A', email: 'u@example.test' }];
  const project = { id: 'p1', organizationId: 'org-a', status: 'ACTIVE', archivedAt: null as Date | null, number: 'P1', name: 'Project' };
  const tasks = [{ ...task('t1'), organizationId: 'org-a', projectId: 'p1', assigneeId: 'u1' }, { ...task('t2'), organizationId: 'org-a', projectId: 'p1', assigneeId: 'manager' },
    { ...task('other'), organizationId: 'org-a', projectId: 'p2', assigneeId: 'u1' }, { ...task('foreign'), organizationId: 'org-b', projectId: 'p1', assigneeId: 'u1' }];
  const entries: any[] = [], audits: any[] = []; let removed = false, failure: unknown;
  const matches = (row: any, where: any) => Object.entries(where).every(([key, value]: any) => value instanceof Date ? row[key] instanceof Date && row[key].getTime() === value.getTime()
    : value && typeof value === 'object' ? value.in ? value.in.includes(row[key]) : row[key] !== value.not : row[key] === value);
  const tx = {
    user: { findFirst: async ({ where }: any) => users.find(user => matches(user, where)) ?? null },
    project: { findFirst: async ({ where }: any) => matches(project, where) ? project : null, findUnique: async ({ where }: any) => matches(project, where) ? project : null },
    projectTeamMember: { findUnique: async () => ({ removedAt: removed ? new Date() : null }) },
    projectTask: { findMany: mock.fn(async ({ where }: any) => tasks.filter(row => matches(row, where))) },
    projectLaborEntry: {
      findMany: mock.fn(async ({ where }: any) => entries.filter(row => matches(row, where))),
      findUnique: async ({ where }: any) => entries.find(row => matches(row, where.organizationId_createdBy_requestKey)) ?? null,
      findUniqueOrThrow: async ({ where }: any) => entries.find(row => matches(row, where)),
      findFirst: async ({ where }: any) => entries.find(row => matches(row, where)) ?? null,
      aggregate: async ({ where }: any) => ({ _sum: { minutes: entries.filter(row => matches(row, where)).reduce((sum, row) => sum + row.minutes, 0) } }),
      create: mock.fn(async ({ data }: any) => { const row = { ...data, id: `e${entries.length + 1}`, status: 'PENDING', version: 1, createdAt: new Date(), approvedAt: null, approvedBy: null, cancelledAt: null, cancellationReason: null, hourlyCostRate: null, laborCost: null, currency: null }; entries.push(row); return row; }),
      updateMany: async ({ where, data }: any) => { const row = entries.find(row => matches(row, where)); if (!row) return { count: 0 }; Object.assign(row, data, { version: row.version + 1 }); return { count: 1 }; },
    },
    auditLog: { create: async ({ data }: any) => { audits.push(data); return data; } },
    $executeRaw: mock.fn(async () => 1),
    $queryRaw: mock.fn(async ({ values }: any) => tasks.filter(row => row.organizationId === values[0] && row.projectId === values[1] && row.id === values[2])),
  };
  const db = { $transaction: mock.fn(async (callback: (client: typeof tx) => Promise<unknown>) => { if (failure) throw failure; return callback(tx); }) };
  return { tx, db, tasks, entries, audits, users, project, remove: () => { removed = true; }, fail: (value: unknown) => { failure = value; } };
}
type Call = (method?: string, path?: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; data: any }>;
async function withServer(run: (sample: ReturnType<typeof fixture>, call: Call) => Promise<void>) {
  const f = fixture(), app = express(); app.use(express.json()); app.use('/projects', organizationContext, createLaborRouter(f.db as unknown as PrismaClient), createTaskHoursRouter(f.db as unknown as PrismaClient), createPersonalLaborRouter(f.db as unknown as PrismaClient));
  const server = createServer(app); await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const call: Call = async (method = 'POST', path = '/p1/labor', body, headers = {}) => {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/projects${path}`, { method, headers: { 'content-type': 'application/json', 'x-tenant-id': 'org-a', 'x-user-id': 'actor-a', 'x-role': 'MANAGER', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, data: await response.json() };
  };
  try { await run(f, call); } finally { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
const body = { employeeId: 'u1', taskId: 't1', workDate: '2026-10-01', minutes: 60, activity: 'Assembly', requestKey: 'request-a' }, own = { 'x-role': 'USER', 'x-user-id': 'actor-user' };
test('HTTP explicit task is stored and audited; replay is stable but changed attribution conflicts', () => withServer(async (f, call) => {
  const first = await call('POST', undefined, body); assert.equal(first.status, 201); assert.equal(first.data.data.taskId, 't1');
  assert.equal((await call('POST', undefined, body)).status, 200); assert.equal(f.entries.length, 1); assert.equal(f.audits.length, 1); assert.equal(f.audits[0].changes.taskId, 't1');
  assert.equal((await call('POST', undefined, { ...body, taskId: 't2' })).status, 409); assert.equal((await call('POST', undefined, { ...body, taskId: null })).status, 409);
  assert.equal(f.tx.$queryRaw.mock.callCount(), 1);
}));
test('HTTP old unassigned creates are null, and omitted/null replay remains compatible', () => withServer(async (f, call) => {
  const { taskId: _unused, ...old } = body; assert.equal((await call('POST', undefined, old)).data.data.taskId, null);
  assert.equal((await call('POST', undefined, { ...old, taskId: null })).status, 200); assert.equal(f.entries.length, 1);
}));
test('HTTP own active assignment required; other employee/task, removed membership, foreign/cancelled tasks blocked', () => withServer(async (f, call) => {
  assert.equal((await call('POST', undefined, { ...body, employeeId: 'manager' }, own)).status, 403);
  for (const taskId of ['t2', 'other', 'foreign', 'missing']) assert.equal((await call('POST', undefined, { ...body, taskId }, own)).status, 409);
  assert.equal((await call('POST', undefined, body, own)).status, 201); f.remove(); assert.equal((await call('POST', undefined, { ...body, requestKey: 'new' }, own)).status, 409);
  f.tasks[0].status = 'CANCELLED'; assert.equal((await call('POST', undefined, { ...body, requestKey: 'new' })).status, 409);
  assert.equal(f.entries.length, 1);
}));
test('HTTP manager may book another active worker to a completed project task, but archived/foreign sources are blocked', () => withServer(async (f, call) => {
  f.tasks[1].status = 'DONE'; assert.equal((await call('POST', undefined, { ...body, taskId: 't2' })).status, 201);
  for (const taskId of ['other', 'foreign']) assert.equal((await call('POST', undefined, { ...body, taskId, requestKey: taskId })).status, 409);
  f.project.archivedAt = new Date(); assert.equal((await call('POST', undefined, { ...body, requestKey: 'archive' })).status, 409);
  assert.equal((await call('POST', undefined, { ...body, taskId: 't2' })).status, 200);
}));
test('HTTP approval and cancellation preserve attribution; attempts to overwrite it fail before writing', () => withServer(async (f, call) => {
  const created = (await call('POST', undefined, body)).data.data;
  assert.equal((await call('POST', `/p1/labor/${created.id}/approve`, { expectedVersion: 1, hourlyCostRate: '35.50', currency: 'EUR', taskId: 't2' })).status, 400);
  const approved = await call('POST', `/p1/labor/${created.id}/approve`, { expectedVersion: 1, hourlyCostRate: '35.50', currency: 'EUR' }); assert.equal(approved.status, 200); assert.equal(approved.data.data.taskId, 't1');
  const cancelled = await call('POST', `/p1/labor/${created.id}/cancel`, { expectedVersion: 2, reason: 'Correction' }); assert.equal(cancelled.status, 200); assert.equal(cancelled.data.data.taskId, 't1'); assert.equal(f.entries[0].laborCost.toFixed(2), '35.50');
}));
test('HTTP own report hides reassigned task IDs/titles, management reconciles all explicit/unassigned time', () => withServer(async (f, call) => {
  await call('POST', undefined, body, own); await call('POST', undefined, { ...body, taskId: null, requestKey: 'unassigned' }, own);
  const manager = (await call('GET', '/p1/task-hours')).data.data; assert.equal(manager.total.pending.minutes, 120); assert.equal(manager.tasks[0].actual.pending.minutes, 60); assert.equal(manager.unassigned.pending.minutes, 60);
  f.tasks[0].assigneeId = 'manager'; const report = (await call('GET', '/p1/task-hours', undefined, own)).data.data;
  assert.equal(report.outsideView.pending.minutes, 60); assert.equal(report.unassigned.pending.minutes, 60); assert(!JSON.stringify(report).includes('t1')); assert(!JSON.stringify(report).includes('Task t1'));
}));
test('HTTP read contracts keep financial task reference private from SELF and accept no injected body/query context', () => withServer(async (_f, call) => {
  await call('POST', undefined, body, own); const full = (await call('GET', '/p1/labor')).data.data; assert.equal(full.schemaVersion, 2); assert.equal(full.entries[0].taskId, 't1');
  const self = (await call('GET', '/p1/labor', undefined, own)).data.data; assert.equal(self.schemaVersion, 1); assert(!('taskId' in self.entries[0])); assert(!('hourlyCostRate' in self.entries[0]));
  assert.equal((await call('POST', undefined, { ...body, organizationId: 'forged' })).status, 400); assert.equal((await call('GET', '/p1/task-hours?scope=PROJECT')).status, 400);
}));
test('HTTP source failures, corrupt attribution and oversized sources fail closed; no writes are automatically retried', () => withServer(async (f, call) => {
  f.fail(new Error('missing migration')); assert.equal((await call('POST', undefined, body)).status, 503); assert.equal(f.db.$transaction.mock.callCount(), 1); assert.equal(f.entries.length, 0);
  f.fail(null); await call('POST', undefined, body); f.entries[0].taskId = 'invalid'; assert.equal((await call('GET', '/p1/task-hours')).status, 503);
  f.tx.projectTask.findMany.mock.mockImplementation(async () => Array.from({ length: 1001 }, (_, index) => ({ ...f.tasks[0], id: String(index) }))); assert.equal((await call('GET', '/p1/task-hours')).status, 503);
}));
test('personal HTTP read is actor-bound, cost-free, with own assignable tasks and only own-created replay keys', () => withServer(async (f, call) => {
  await call('POST', undefined, body, own); await call('POST', undefined, { ...body, requestKey: 'manager-entered' });
  const response = await call('GET', '/p1/my-labor', undefined, own); assert.equal(response.status, 200);
  const data = response.data.data; assert.equal(data.scope, 'SELF'); assert.equal(data.viewerId, 'actor-user'); assert.equal(data.employeeId, 'u1'); assert.equal(data.canCreate, true); assert.equal(data.pendingMinutes, 120);
  assert.deepEqual(data.tasks.map((task: any) => task.id), ['t1']); assert.deepEqual(data.entries.map((entry: any) => entry.ownRequestKey), ['request-a', null]);
  for (const field of ['taskId', 'hourlyCostRate', 'laborCost', 'currency', 'createdBy', 'approvedBy']) assert(data.entries.every((entry: any) => !(field in entry)));
  const select = f.tx.projectLaborEntry.findMany.mock.calls.at(-1)!.arguments[0].select; assert(!('hourlyCostRate' in select)); assert(!('laborCost' in select));
}));
test('personal read never includes another employee or project and rejects management/forged contexts', () => withServer(async (_f, call) => {
  await call('POST', undefined, { ...body, employeeId: 'manager' });
  assert.equal((await call('GET', '/p1/my-labor')).status, 403); assert.equal((await call('GET', '/p1/my-labor?employeeId=manager', undefined, own)).status, 400);
  assert.equal((await call('GET', '/p1/my-labor', undefined, { ...own, 'x-user-id': 'unknown' })).status, 403);
  assert.equal((await call('GET', '/p2/my-labor', undefined, own)).status, 404);
  assert.equal((await call('GET', '/p1/my-labor', undefined, own)).data.data.entries.length, 0);
}));
test('removed membership disables personal creation but preserves own pending history and cancellation', () => withServer(async (f, call) => {
  const row = (await call('POST', undefined, body, own)).data.data; f.remove();
  const data = (await call('GET', '/p1/my-labor', undefined, own)).data.data; assert.equal(data.canCreate, false); assert.deepEqual(data.tasks, []); assert.equal(data.entries[0].canCancel, true);
  assert.equal((await call('POST', undefined, { ...body, taskId: null, requestKey: 'removed-project-only' }, own)).status, 409);
  assert.equal((await call('POST', undefined, body, own)).status, 200);
  assert.equal((await call('POST', `/p1/labor/${row.id}/cancel`, { expectedVersion: 1, reason: 'Own correction' }, own)).status, 200);
}));
test('archived personal projects remain readable; create disabled and own approved time is not cancellable', () => withServer(async (f, call) => {
  const row = (await call('POST', undefined, body, own)).data.data;
  await call('POST', `/p1/labor/${row.id}/approve`, { expectedVersion: 1, hourlyCostRate: '35.50', currency: 'EUR' }); f.project.archivedAt = new Date();
  const data = (await call('GET', '/p1/my-labor', undefined, own)).data.data; assert.equal(data.canCreate, false); assert.equal(data.approvedMinutes, 60); assert.equal(data.pendingMinutes, 0); assert.equal(data.entries[0].canCancel, false);
  assert.equal((await call('POST', `/p1/labor/${row.id}/cancel`, { expectedVersion: 2, reason: 'Denied' }, own)).status, 403);
}));
test('personal read fails closed for missing database, invalid time and oversized sources', () => withServer(async (f, call) => {
  f.fail(new Error('missing database')); assert.equal((await call('GET', '/p1/my-labor', undefined, own)).status, 503); f.fail(null);
  await call('POST', undefined, body, own); f.entries[0].status = 'APPROVED'; assert.equal((await call('GET', '/p1/my-labor', undefined, own)).status, 503);
  f.entries[0].status = 'PENDING'; f.tx.projectLaborEntry.findMany.mock.mockImplementation(async () => Array(10001).fill(f.entries[0])); assert.equal((await call('GET', '/p1/my-labor', undefined, own)).status, 503);
  f.tx.projectLaborEntry.findMany.mock.mockImplementation(async () => []); f.tx.projectTask.findMany.mock.mockImplementation(async () => Array(1001).fill(f.tasks[0])); assert.equal((await call('GET', '/p1/my-labor', undefined, own)).status, 503);
}));
