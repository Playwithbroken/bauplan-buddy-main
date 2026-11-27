import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { PrismaClient } from '@bauplan/database';
import { organizationContext } from '../src/middleware/organization';
import { projectHours } from '../src/domain/projectHours';
import { createProjectHoursRouter } from '../src/routes/projectHours';

const task = (id = 't1', plannedMinutes: number | null = 120, status = 'TODO') => ({ id, plannedMinutes, status });
const entry = (id = 'e1', status = 'APPROVED', minutes = 60, date = '2026-10-01') => ({ id, status, minutes, workDate: new Date(date),
  approvedAt: status === 'APPROVED' ? new Date('2026-10-02T08:00:00Z') : null, cancelledAt: status === 'CANCELLED' ? new Date('2026-10-03T08:00:00Z') : null });
const today = '2026-10-15';
test('project hours include completed tasks and future plan, but exclude cancelled plan/time and keep pending separate', () => {
  const report = projectHours([task(), task('t2', 180, 'DONE'), task('t3', 999, 'CANCELLED')], [entry(), entry('e2', 'PENDING', 30), entry('e3', 'CANCELLED', 90)], today);
  assert.deepEqual(report.plan, { taskCount: 2, estimatedTasks: 2, missingTasks: 0, cancelledTasks: 1, knownMinutes: 300, budgetMinutes: 300 });
  assert.deepEqual(report.actual, { approved: { entries: 1, minutes: 60 }, pending: { entries: 1, minutes: 30 }, cancelled: { entries: 1, minutes: 90 } });
  assert.deepEqual(report.comparison, { deltaMinutes: -240, remainingMinutes: 240, consumedBasisPoints: 2000 });
  assert.deepEqual(report.months, [{ month: '2026-10', approvedMinutes: 60, pendingMinutes: 30, approvedEntries: 1, pendingEntries: 1 }]);
});
test('missing and absent task budgets are unknown, including when actual time is zero', () => {
  for (const tasks of [[], [task('t1', null)], [task(), task('t2', null)]]) {
    const report = projectHours(tasks, [], today); assert.equal(report.plan.budgetMinutes, null);
    assert.deepEqual(report.comparison, { deltaMinutes: null, remainingMinutes: null, consumedBasisPoints: null });
  }
});
test('explicit zero budget has no defined percentage; excess never becomes negative remaining work', () => {
  assert.deepEqual(projectHours([task('t1', 0)], [entry()], today).comparison, { deltaMinutes: 60, remainingMinutes: 0, consumedBasisPoints: null });
  assert.deepEqual(projectHours([task('t1', 30)], [entry()], today).comparison, { deltaMinutes: 30, remainingMinutes: 0, consumedBasisPoints: 20000 });
});
test('monthly evidence uses work month, keeps cancelled out, and preserves exact approval totals', () => {
  const report = projectHours([task()], [entry('e1', 'APPROVED', 45, '2026-09-30'), entry('e2', 'PENDING', 15), entry('e3', 'CANCELLED', 30, '2026-08-01')], today);
  assert.deepEqual(report.months.map(row => row.month), ['2026-10', '2026-09']); assert.equal(report.months[1].approvedMinutes, 45);
  assert.equal(report.actual.cancelled.minutes, 30); assert.equal(report.months.reduce((sum, row) => sum + row.approvedMinutes, 0), 45);
});
test('corrupt, duplicate and oversized sources fail closed, never as successful zeroes', () => {
  for (const value of [-1, 1.5, 600001, undefined]) assert.throws(() => projectHours([{ ...task(), plannedMinutes: value as number }], [], today));
  assert.throws(() => projectHours([task(), task()], [], today)); assert.throws(() => projectHours([], [entry(), entry()], today));
  assert.throws(() => projectHours(Array.from({ length: 1001 }, (_, index) => task(String(index))), [], today));
  assert.throws(() => projectHours([], Array.from({ length: 10001 }, (_, index) => entry(String(index))), today));
  for (const patch of [{ minutes: 0 }, { minutes: 1.5 }, { minutes: 1441 }, { status: 'UNKNOWN' }, { approvedAt: null }, { cancelledAt: new Date() },
    { workDate: new Date('2026-10-16') }, { workDate: new Date('2026-10-01T01:00:00Z') }, { workDate: new Date('invalid') }]) assert.throws(() => projectHours([], [{ ...entry(), ...patch }], today));
  assert.throws(() => projectHours([], [{ ...entry('e1', 'PENDING'), approvedAt: new Date() }], today));
  assert.throws(() => projectHours([], [{ ...entry('e1', 'CANCELLED'), cancelledAt: null }], today));
});

function fixture() {
  const users = [{ id: 'manager', supabaseId: 'actor-a', organizationId: 'org-a', role: 'MANAGER', status: 'ACTIVE' },
    { id: 'u1', supabaseId: 'actor-user', organizationId: 'org-a', role: 'USER', status: 'ACTIVE' }];
  const tasks = [{ ...task(), organizationId: 'org-a', projectId: 'p1', assigneeId: 'u1' }, { ...task('t2', 180), organizationId: 'org-a', projectId: 'p1', assigneeId: null },
    { ...task('foreign', 999), organizationId: 'org-b', projectId: 'p1', assigneeId: 'u1' }, { ...task('other', 999), organizationId: 'org-a', projectId: 'p2', assigneeId: 'u1' }];
  const entries = [{ ...entry(), organizationId: 'org-a', projectId: 'p1', employeeId: 'u1' }, { ...entry('e2', 'PENDING', 30), organizationId: 'org-a', projectId: 'p1', employeeId: 'manager' },
    { ...entry('foreign'), organizationId: 'org-b', projectId: 'p1', employeeId: 'u1' }, { ...entry('other'), organizationId: 'org-a', projectId: 'p2', employeeId: 'u1' }];
  const project = { id: 'p1', organizationId: 'org-a', archivedAt: null as Date | null, status: 'ACTIVE' }; let failure: unknown;
  const tx = {
    user: { findFirst: mock.fn(async ({ where }: any) => users.find(user => Object.entries(where).every(([key, value]) => user[key as keyof typeof user] === value)) ?? null) },
    project: { findUnique: mock.fn(async ({ where }: any) => where.id === project.id && where.organizationId === project.organizationId ? project : null) },
    projectTask: { findMany: mock.fn(async ({ where }: any) => tasks.filter(row => row.organizationId === where.organizationId && row.projectId === where.projectId && (!where.assigneeId || row.assigneeId === where.assigneeId))) },
    projectLaborEntry: { findMany: mock.fn(async ({ where }: any) => entries.filter(row => row.organizationId === where.organizationId && row.projectId === where.projectId && (!where.employeeId || row.employeeId === where.employeeId))) },
  };
  const db = { $transaction: mock.fn(async (callback: (client: typeof tx) => Promise<unknown>) => { if (failure) throw failure; return callback(tx); }) };
  return { tx, db, users, project, tasks, entries, fail: (value: unknown) => { failure = value; } };
}
type Call = (path?: string, headers?: Record<string, string>) => Promise<{ status: number; data: any; cache: string | null }>;
async function withServer(run: (sample: ReturnType<typeof fixture>, call: Call) => Promise<void>) {
  const f = fixture(), app = express(); app.use('/projects', organizationContext, createProjectHoursRouter(f.db as unknown as PrismaClient));
  const server = createServer(app); await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const call: Call = async (path = '/p1/hours-comparison', headers = {}) => {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/projects${path}`, { headers: { 'x-tenant-id': 'org-a', 'x-user-id': 'actor-a', 'x-role': 'MANAGER', ...headers } });
    return { status: response.status, data: await response.json(), cache: response.headers.get('cache-control') };
  };
  try { await run(f, call); } finally { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
test('HTTP returns an atomic project snapshot without task, employee, journal or financial detail', () => withServer(async (f, call) => {
  const response = await call(); assert.equal(response.status, 200); assert.equal(response.cache, 'private, no-store');
  const report = response.data.data; assert.equal(report.scope, 'PROJECT'); assert.equal(report.plan.budgetMinutes, 300); assert.equal(report.actual.approved.minutes, 60); assert.equal(report.actual.pending.minutes, 30);
  assert.equal(report.attribution, 'PROJECT_ONLY_NO_TASK_MATCH'); assert.equal(f.db.$transaction.mock.calls[0].arguments.length, 2);
  const taskQuery = f.tx.projectTask.findMany.mock.calls[0].arguments[0]; assert.deepEqual(Object.keys(taskQuery.select), ['id', 'status', 'plannedMinutes']);
  assert(!JSON.stringify(report).includes('employeeId')); assert(!JSON.stringify(report).includes('hourlyCostRate')); assert(!JSON.stringify(report).includes('foreign'));
}));
test('HTTP SELF uses only own assigned estimates and own time, even without a current project-team membership', () => withServer(async (_f, call) => {
  const report = (await call(undefined, { 'x-role': 'USER', 'x-user-id': 'actor-user' })).data.data;
  assert.equal(report.scope, 'SELF'); assert.equal(report.plan.budgetMinutes, 120); assert.equal(report.actual.approved.minutes, 60); assert.equal(report.actual.pending.minutes, 0);
}));
test('HTTP refuses inactive, wrong-role, unknown, foreign and forged-scope contexts', () => withServer(async (f, call) => {
  assert.equal((await call(undefined, { 'x-role': 'GUEST' })).status, 400);
  assert.equal((await call(undefined, { 'x-role': 'ADMIN' })).status, 403);
  assert.equal((await call(undefined, { 'x-user-id': 'unknown' })).status, 403);
  assert.equal((await call(undefined, { 'x-tenant-id': 'org-b' })).status, 403);
  assert.equal((await call('/p2/hours-comparison')).status, 404);
  assert.equal((await call('/p1/hours-comparison?scope=PROJECT')).status, 400);
  f.users[0].status = 'INACTIVE'; assert.equal((await call()).status, 403);
}));
test('HTTP can read archived/completed project evidence without modifying any source', () => withServer(async (f, call) => {
  f.project.archivedAt = new Date(); f.project.status = 'COMPLETED'; const before = JSON.stringify([f.tasks, f.entries]);
  assert.equal((await call()).status, 200); assert.equal(JSON.stringify([f.tasks, f.entries]), before);
}));
test('HTTP database failures and source overflow are not successful reports and are not retried', () => withServer(async (f, call) => {
  f.fail(new Error('migration unavailable')); assert.equal((await call()).status, 503); assert.equal(f.db.$transaction.mock.callCount(), 1);
  f.fail(null); f.tx.projectTask.findMany.mock.mockImplementation(async () => Array.from({ length: 1001 }, (_, index) => ({ ...f.tasks[0], id: String(index) })));
  assert.equal((await call()).status, 503);
  f.tx.projectTask.findMany.mock.mockImplementation(async () => []); f.tx.projectLaborEntry.findMany.mock.mockImplementation(async () => Array.from({ length: 10001 }, (_, index) => ({ ...f.entries[0], id: String(index) })));
  assert.equal((await call()).status, 503);
}));
