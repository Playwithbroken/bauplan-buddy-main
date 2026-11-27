import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';
import type { PrismaClient } from '@bauplan/database';
import { organizationContext } from '../src/middleware/organization';
import { createProjectTasksRouter } from '../src/routes/projectTasks';
import { sectionBody, taskBody, taskBufferUntil, taskDependencyState, taskFingerprint, taskGraph, taskPlan, taskPredecessors } from '../src/domain/projectTask';
import { detectSurfaceWork, surfaceInput, surfacePreview } from '../src/domain/projectSurfaceWork';
import { logisticsInput, materialInput, writeSectionMaterial } from '../src/domain/projectSectionLogistics';
import { Prisma } from '@bauplan/database';

const input = { requestKey: '10000000-0000-4000-8000-000000000001', title: 'Montage', description: 'Geländer\nnach Zeichnung',
  startDate: '2026-10-14', endDate: '2026-10-15', bufferDays: 2, assigneeId: 'u1' };
test('section logistics prevents allocating the same partial receipt twice and validates confirmed dates', async () => {
  const tx = {
    projectSectionMaterial: {
      findUnique: async () => null,
      aggregate: async () => ({ _sum: { required: new Prisma.Decimal(6), received: new Prisma.Decimal(4) } }),
      create: async () => ({ version: 1 }),
    },
    purchaseOrderLine: { findFirst: async () => ({ quantity: new Prisma.Decimal(10), receivedQuantity: new Prisma.Decimal(6), purchaseOrder: { status: 'PARTIALLY_RECEIVED' } }) },
  } as unknown as Parameters<typeof writeSectionMaterial>[0];
  const write = (required: string, received: string) => writeSectionMaterial(tx, { organizationId: 'a', projectId: 'p', sectionId: 'b' }, 'line', materialInput({ version: 0, required, received }));
  assert.equal(await write('4', '2'), 1);
  await assert.rejects(write('4', '3'), /project_section_material_quantity_conflict/);
  await assert.rejects(write('5', '2'), /project_section_material_quantity_conflict/);
  const plan = { version: 1, provider: ' Verzinkerei ', plannedDispatch: '2026-11-10', actualDispatch: '2026-11-11', expectedReturn: '2026-11-16', actualReturn: null };
  assert.equal(logisticsInput(plan, '2026-11-14').plan?.provider, 'Verzinkerei');
  assert.throws(() => logisticsInput({ ...plan, actualReturn: '2026-11-10' }, '2026-11-14'));
  assert.throws(() => logisticsInput({ ...plan, actualReturn: '2026-11-16' }, '2026-11-14'));
});
test('section plan validates dates and task assignment preserves legacy replay keys', () => {
  const section = { name: ' Werkhalle ', position: 2, startDate: input.startDate, endDate: input.endDate, version: 0 };
  assert.equal(sectionBody(section).plan.name, 'Werkhalle');
  assert.throws(() => sectionBody({ ...section, endDate: '2026-10-13' }));
  assert.throws(() => sectionBody({ ...section, organizationId: 'other-org' }));
  const legacy = taskPlan(input);
  const assigned = taskPlan({ sectionId: 'section-a' }, legacy);
  assert.equal(taskPlan({ title: 'Umgeplant' }, assigned).sectionId, 'section-a');
  assert.notEqual(taskFingerprint(legacy), taskFingerprint(assigned));
  assert.equal(taskFingerprint(legacy), taskFingerprint(taskPlan({ sectionId: null }, assigned)));
  assert.throws(() => taskBody({ version: 1, reason: 'Änderung', sectionId: 'section-a' }, false, true));
});
function fixture() {
  const people = [{ id: 'manager', organizationId: 'org-a', supabaseId: 'actor-a', role: 'MANAGER', status: 'ACTIVE', firstName: 'Manager', lastName: 'A', email: 'manager@example.test' },
    { id: 'u1', organizationId: 'org-a', supabaseId: 'actor-user', role: 'USER', status: 'ACTIVE', firstName: 'Monteur', lastName: 'A', email: 'worker@example.test' },
    { id: 'foreign', organizationId: 'org-b', supabaseId: 'actor-b', role: 'MANAGER', status: 'ACTIVE', firstName: 'Other', lastName: 'Firm', email: 'other@example.test' }];
  const project = { id: 'p1', organizationId: 'org-a', archivedAt: null as Date | null, status: 'ACTIVE', endDate: new Date('2026-10-16') };
  const member = { organizationId: 'org-a', projectId: 'p1', userId: 'u1', removedAt: null as Date | null, user: people[1] };
  const tasks = new Map<string, any>(), changes: any[] = [], dependencies: any[] = []; let error: unknown;
  const calendars = new Map<string, any>(), calendarChanges: any[] = [];
  const sections = new Map<string, any>();
  const scopedSections = (where: { organizationId: string; projectId: string; id?: { in: string[] } }) => [...sections.values()]
    .filter(section => section.organizationId === where.organizationId && section.projectId === where.projectId && (!where.id || where.id.in.includes(section.id)))
    .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
  const scopedSection = (where: { organizationId: string; projectId: string; id: string }) => scopedSections({ ...where, id: { in: [where.id] } })[0] ?? null;
  const tx = {
    projectSection: {
      findMany: mock.fn(async ({ where }: any) => scopedSections(where)),
      findUnique: mock.fn(async ({ where }: any) => scopedSection(where.organizationId_projectId_id)),
      count: mock.fn(async ({ where }: any) => scopedSections(where).length),
      create: mock.fn(async ({ data }: any) => { const section = { ...data, version: 1 }; sections.set(data.id, section); return section; }),
      update: mock.fn(async ({ where, data }: any) => {
        const current = scopedSection(where);
        if (current?.version !== where.version) throw { code: 'P2025' };
        const section = { ...current, ...data, version: current.version + 1 };
        sections.set(section.id, section);
        return section;
      }),
    },
    user: { findFirst: mock.fn(async ({ where }: any) => people.find(person => person.organizationId === where.organizationId && person.supabaseId === where.supabaseId && person.role === where.role && person.status === where.status) ?? null) },
    project: { findUnique: mock.fn(async ({ where }: any) => where.organizationId === 'org-a' && ['p1', 'p2'].includes(where.id) ? { ...project, id: where.id } : null) },
    projectTeamMember: {
      findUnique: mock.fn(async ({ where }: any) => { const key = where.organizationId_projectId_userId; return key.organizationId === 'org-a' && key.projectId === 'p1' && key.userId === 'u1' ? member : null; }),
      findMany: mock.fn(async (_args: any) => !member.removedAt && member.user.status === 'ACTIVE' ? [member] : []),
    },
    projectTask: {
      count: mock.fn(async ({ where }: any) => [...tasks.values()].filter(row => row.organizationId === where.organizationId && row.projectId === where.projectId).length),
      findUnique: mock.fn(async ({ where }: any) => { const key = where.organizationId_createdBy_requestKey;
        const row = key ? [...tasks.values()].find(task => task.organizationId === key.organizationId && task.createdBy === key.createdBy && task.requestKey === key.requestKey) : tasks.get(where.id);
        if (!row || (!key && row.organizationId !== where.organizationId)) return null; return { ...row, predecessors: dependencies.filter(link => link.taskId === row.id), assignee: row.assigneeId === 'u1' ? member : null }; }),
      findMany: mock.fn(async ({ where }: any) => [...tasks.values()].filter(row => row.organizationId === where.organizationId && row.projectId === where.projectId && (!where.assigneeId || row.assigneeId === where.assigneeId))
        .map(row => ({ ...row, predecessors: dependencies.filter(link => link.taskId === row.id), assignee: row.assigneeId === 'u1' ? member : null, changes: changes.filter(change => change.taskId === row.id).reverse().slice(0, 10).map(change => ({ version: change.version, reason: change.reason, createdAt: change.createdAt })) }))),
      create: mock.fn(async ({ data }: any) => { const row = { id: `t${tasks.size + 1}`, version: 1, status: 'TODO', createdAt: new Date(), updatedAt: new Date(), ...data }; tasks.set(row.id, row); return row; }),
      update: mock.fn(async ({ where, data }: any) => { const row = tasks.get(where.id); if (row?.organizationId !== where.organizationId || row.version !== where.version) throw { code: 'P2025' };
        const saved = { ...row, ...data, version: row.version + data.version.increment }; tasks.set(saved.id, saved); return saved; }),
    },
    projectTaskDependency: {
      createMany: mock.fn(async ({ data }: any) => { dependencies.push(...data); return { count: data.length }; }),
      deleteMany: mock.fn(async ({ where }: any) => { for (let i = dependencies.length - 1; i >= 0; i--) if (dependencies[i].taskId === where.taskId && dependencies[i].organizationId === where.organizationId && dependencies[i].projectId === where.projectId) dependencies.splice(i, 1); }),
    },
    projectWorkCalendar: {
      findUnique: mock.fn(async ({ where }: any) => { const key = where.organizationId_projectId, row = calendars.get(key.projectId); return row?.organizationId === key.organizationId ? { ...row, changes: calendarChanges.filter(change => change.projectId === row.projectId).reverse().slice(0, 10) } : null; }),
      create: mock.fn(async ({ data }: any) => { const row = { ...data, version: 1 }; calendars.set(row.projectId, row); return row; }),
      update: mock.fn(async ({ where, data }: any) => { const row = calendars.get(where.organizationId_projectId.projectId); if (row?.version !== where.version) throw { code: 'P2025' }; const next = { ...row, ...data, version: row.version + 1 }; calendars.set(row.projectId, next); return next; }),
    },
    projectWorkCalendarChange: { create: mock.fn(async ({ data }: any) => { calendarChanges.push({ ...data, createdAt: new Date() }); return data; }) },
    projectTaskChange: { create: mock.fn(async ({ data }: any) => { changes.push({ ...data, createdAt: new Date() }); return data; }) },
  };
  const db = { $transaction: mock.fn(async (callback: (client: typeof tx) => Promise<unknown>, _options: unknown) => { if (error) throw error; return callback(tx); }) };
  return { tx, db, tasks, changes, dependencies, calendars, calendarChanges, member, project, people, fail: (value: unknown) => { error = value; } };
}
type Call = (method: string, path?: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; body: any; cache: string | null }>;
async function withServer(run: (f: ReturnType<typeof fixture>, call: Call) => Promise<void>) {
  const f = fixture(), app = express(); app.use(express.json()); app.use('/projects', organizationContext, createProjectTasksRouter(f.db as unknown as PrismaClient));
  const server = createServer(app); await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/projects`;
  const call: Call = async (method, path = '/p1/tasks', body, headers = {}) => {
    const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-tenant-id': 'org-a', 'x-user-id': 'actor-a', 'x-role': 'MANAGER', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, body: await response.json(), cache: response.headers.get('cache-control') };
  };
  try { await run(f, call); } finally { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
const user = { 'x-user-id': 'actor-user', 'x-role': 'USER' };

test('section handlers preserve project scope, replay creation and require fresh task versions when moving', async () => {
  const f = fixture();
  const router = createProjectTasksRouter(f.db as unknown as PrismaClient);
  async function invoke(method: string, path: string, params: Record<string, string>, body?: unknown, self = false) {
    const route = router.stack.find(layer => {
      const r = layer.route as unknown as { path?: string; methods?: Record<string, boolean> } | undefined;
      return r?.path === path && Boolean(r.methods?.[method]);
    })?.route;
    const stack = (route?.stack ?? []) as Array<{ method?: string; handle: (...args: any[]) => unknown }>;
    const handler = [...stack].reverse().find(layer => layer.method === method)?.handle;
    assert(handler);
    let status = 200;
    let result: any;
    const response = { status(code: number) { status = code; return this; }, json(value: unknown) { result = value; } };
    await handler({ params, body, query: {}, tenantId: 'org-a', actorId: self ? 'actor-user' : 'actor-a', actorRole: self ? 'USER' : 'MANAGER' }, response);
    return { status, result };
  }
  const sectionPlan = { name: 'Halle A', position: 1, startDate: input.startDate, endDate: input.endDate, version: 0 };
  const put = (id: string, sectionId: string, plan = sectionPlan) => invoke('put', '/:id/sections/:sectionId', { id, sectionId }, plan);
  assert.equal((await put('p1', 'section-a')).result.data.version, 1);
  assert.equal((await put('p1', 'section-a')).result.data.version, 1);
  assert.equal((await put('p1', 'section-a', { ...sectionPlan, name: 'Stale' })).status, 409);
  assert.equal((await put('p1', 'section-a', { ...sectionPlan, name: 'Halle Nord', version: 1 })).result.data.version, 2);
  assert.equal((await put('p2', 'section-b', { ...sectionPlan, name: 'Nebenprojekt' })).status, 200);
  assert.equal((await put('p1', 'section-c', { ...sectionPlan, name: 'Halle C', position: 2 })).status, 200);
  const post = (body: unknown) => invoke('post', '/:id/tasks', { id: 'p1' }, body);
  assert.equal((await post({ ...input, sectionId: 'section-b' })).status, 409);
  const taskId = (await post({ ...input, sectionId: 'section-a' })).result.data.taskId;
  const read = (self = false) => invoke('get', '/:id/tasks', { id: 'p1' }, undefined, self);
  assert.deepEqual((await read()).result.data.sections.map((section: { id: string }) => section.id), ['section-a', 'section-c']);
  assert.deepEqual((await read(true)).result.data.sections.map((section: { id: string }) => section.id), ['section-a']);
  const move = (version: number, sectionId: string | null) => invoke('patch', '/:id/tasks/:taskId', { id: 'p1', taskId }, { version, sectionId, reason: 'Abschnitt geändert' });
  assert.equal((await move(1, 'section-c')).result.data.version, 2);
  assert.equal((await move(1, null)).status, 409);
  assert.equal((await move(2, null)).result.data.version, 3);
  assert.equal((await read()).result.data.tasks[0].sectionId, undefined);
  assert.equal(f.changes[1].snapshot.sectionId, 'section-c');
});

test('surface import creates only confirmed LV steps and shows changed and removed positions on reimport', async () => {
  const f = fixture();
  const router = createProjectTasksRouter(f.db as unknown as PrismaClient);
  const section = { id: 'section-a', organizationId: 'org-a', projectId: 'p1', name: 'Halle A', position: 1, version: 1, startDate: new Date(input.startDate), endDate: new Date(input.endDate) };
  await f.tx.projectSection.create({ data: section });
  const route = router.stack.find(layer => layer.route?.path === '/:id/surface-work/:action')!.route;
  const handler = (route!.stack[route!.stack.length - 1] as { handle: (...args: any[]) => unknown }).handle;
  async function call(action: 'preview' | 'import', body: object) {
    let status = 200;
    let result: any;
    await handler({ params: { id: 'p1', action }, query: {}, body, tenantId: 'org-a', actorId: 'actor-a', actorRole: 'MANAGER' }, {
      status(code: number) { status = code; return this; }, json(value: unknown) { result = value; },
    });
    return { status, result };
  }
  assert.deepEqual(detectSurfaceWork('Feuerverzinkt und pulverbeschichtet, RAL 7016, 80 µm').kinds, ['GALVANIZING', 'COATING']);
  assert.equal(detectSurfaceWork('ohne Grundierung').ambiguous, true);
  const row = { position: '01.0020', title: 'Geländer', description: 'Feuerverzinkt und pulverbeschichtet, RAL 7016, 80 µm', optional: false };
  const source = { kind: 'LV', reference: 'LV-2026-01', label: 'Geländer.x83', rows: [row] };
  const request = { sectionId: section.id, source };
  const initial = (await call('preview', request)).result.data;
  assert.equal(initial.candidates.length, 2);
  assert.deepEqual(initial.candidates[0].evidence.colors, ['RAL 7016']);
  assert.equal(f.tasks.size, 0);
  const selected = initial.candidates.map((candidate: { key: string }) => ({ key: candidate.key, startDate: input.startDate, endDate: input.endDate }));
  assert.equal((await call('import', { ...request, preview: initial.preview, steps: selected })).result.data.created, 2);
  assert.equal(f.tasks.size, 2);
  assert.equal((await call('import', { ...request, preview: initial.preview, steps: selected })).status, 409);
  const changed = (await call('preview', { ...request, source: { ...source, rows: [{ ...row, description: 'Pulverbeschichtet RAL 9005' }] } })).result.data;
  assert.equal(changed.candidates[0].state, 'CHANGED');
  assert.equal(changed.removed[0].work, 'GALVANIZING');
  assert.equal(f.changes[0].snapshot.surfaceSource.position, '01.0020');
});

test('surface preview compares revised quote positions through the recorded link and rejects unrelated offers', async () => {
  const first = { id: 'offer1', number: 'AN-1', updatedAt: new Date('2026-11-10'), items: [{ id: 'item1', position: 1, description: 'Pulverbeschichtet RAL 7016', metadata: null }],
    nextRevision: { targetQuoteId: 'offer2', positionLinks: [{ sourceItemId: 'item1', targetItemId: 'item2' }] } };
  const next = { id: 'offer2', number: 'AN-2', updatedAt: new Date('2026-11-12'), items: [{ id: 'item2', position: 3, description: 'Pulverbeschichtet RAL 9005', metadata: null }], nextRevision: null };
  let imported: unknown[] = [];
  const tx = {
    quote: { findUnique: async ({ where }: any) => [first, next].find(row => row.id === where.organizationId_id_customerId.id) },
    project: { findUnique: async () => ({ quoteId: 'offer1', customerId: 'customer-a' }) },
    projectSection: { findUnique: async () => ({ id: 'section1', version: 1 }) },
    projectTask: { findMany: async () => imported },
  } as unknown as Parameters<typeof surfacePreview>[0];
  const read = (quoteId?: string) => surfacePreview(tx, 'org-a', 'project-a', surfaceInput({ sectionId: 'section1', source: { kind: 'QUOTE', ...(quoteId ? { quoteId } : {}) } }, false));
  const original = await read();
  assert.equal(original.versions.length, 2);
  const [candidate] = original.candidates;
  imported = [{ surfaceSourceKey: candidate.key, surfaceSource: { ...candidate.evidence, group: original.group } }];
  const revision = await read('offer2');
  assert.equal(revision.candidates[0].key, candidate.key);
  assert.equal(revision.candidates[0].state, 'CHANGED');
  assert.equal(revision.candidates[0].evidence.position, '3');
  assert.match(revision.candidates[0].previous!, /7016/);
  await assert.rejects(read('unrelated'), /project_surface_revision_unavailable/);
});

test('strict task plans validate real dates, partial changes, bounded buffer and text', () => {
  const plan = taskPlan(input); assert.equal(plan.endDate.toISOString().slice(0, 10), input.endDate);
  assert.equal(taskPlan({ endDate: '2026-10-20' }, plan).title, input.title);
  for (const patch of [{ title: '' }, { title: 'Bad\nTitle' }, { description: 'Bad\u0000' }, { startDate: '2026-02-30' }, { endDate: '2026-10-13' }, { bufferDays: -1 }, { bufferDays: 1.5 }, { bufferDays: '2' }, { bufferDays: 366 }, { endDate: '9999-12-31', startDate: '9999-12-31', bufferDays: 1 }, { assigneeId: '../../a' }]) assert.throws(() => taskPlan({ ...input, ...patch }));
});
test('calendar buffers cross DST, leap days and years without local-clock drift', () => {
  assert.equal(taskBufferUntil(new Date('2026-10-24'), 2), '2026-10-26');
  assert.equal(taskBufferUntil(new Date('2028-02-28'), 1), '2028-02-29');
  assert.equal(taskBufferUntil(new Date('2026-12-31'), 1), '2027-01-01');
  assert.equal(taskFingerprint(taskPlan(input)), taskFingerprint(taskPlan({ ...input, title: ' Montage ' })));
});
test('task body rejects mass assignment, invalid versions and unauthorized worker plan fields', () => {
  for (const body of [null, [], {}, { ...input, organizationId: 'org-b' }, { ...input, status: 'DONE' }, { ...input, requestKey: 'bad' }]) assert.throws(() => taskBody(body, true));
  for (const body of [{ version: 0, status: 'DONE', reason: 'test' }, { version: 1, status: 'DONE', reason: '' }, { version: 1, assigneeId: 'u2', reason: 'test' }, { version: 1, status: 'CANCELLED', reason: 'test' }, { version: 1, status: '__proto__', reason: 'test' }]) assert.throws(() => taskBody(body, false, true));
  assert.equal(taskBody({ version: 1, status: 'DONE', reason: 'Fertig' }, false, true).version, 1);
});
test('real HTTP create/read/replan/cancel keeps dates, buffer, versions and journal snapshots', () => withServer(async (f, call) => {
  assert.equal((await call('POST', '/p1/tasks', input)).status, 200);
  const report = await call('GET'); assert.equal(report.status, 200); assert.equal(report.cache, 'private, no-store');
  assert.equal(report.body.data.source, 'central_project_tasks'); assert.equal(report.body.data.tasks[0].bufferUntil, '2026-10-17');
  assert.equal(report.body.data.tasks[0].assigneeName, 'Monteur A'); assert.equal(report.body.data.tasks[0].requestKey, input.requestKey);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, endDate: '2026-10-20', reason: 'Lieferung verspätet' })).body.data.version, 2);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 2, status: 'CANCELLED', reason: 'Auftrag entfällt' })).body.data.version, 3);
  assert.deepEqual(f.changes.map(change => [change.version, change.snapshot.status]), [[1, 'TODO'], [2, 'TODO'], [3, 'CANCELLED']]);
  assert.equal(f.changes[0].snapshot.endDate, input.endDate); assert.equal(f.tasks.get('t1').endDate.toISOString().slice(0, 10), '2026-10-20');
}));
test('exact creation replay is idempotent; reusing its key for changed payload or project conflicts', () => withServer(async (f, call) => {
  await call('POST', '/p1/tasks', input); const replay = await call('POST', '/p1/tasks', { ...input, title: ' Montage ' });
  assert.equal(replay.status, 200); assert.equal(replay.body.data.taskId, 't1');
  assert.equal((await call('POST', '/p1/tasks', { ...input, bufferDays: 3 })).status, 409);
  assert.equal((await call('POST', '/p2/tasks', input)).status, 409);
  assert.equal(f.tx.projectTask.create.mock.callCount(), 1); assert.equal(f.changes.length, 1);
}));
test('worker reads only assigned tasks and can complete active own work, not replan, cancel or reopen', () => withServer(async (f, call) => {
  await call('POST', '/p1/tasks', input); await call('POST', '/p1/tasks', { ...input, requestKey: '10000000-0000-4000-8000-000000000002', assigneeId: null });
  const response = await call('GET', '/p1/tasks', undefined, user); const data = response.body.data;
  assert.equal(data.scope, 'SELF'); assert.equal(data.canPlan, false); assert.deepEqual(data.people, []); assert.deepEqual(data.tasks.map((row: any) => row.id), ['t1']);
  assert.equal(data.tasks[0].requestKey, null); assert(!('snapshot' in data.tasks[0].changes[0])); assert(!('actorId' in data.tasks[0].changes[0]));
  assert.equal((await call('POST', '/p1/tasks', input, user)).status, 403);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, endDate: '2026-10-30', reason: 'forged' }, user)).status, 400);
  assert.equal((await call('PATCH', '/p1/tasks/t2', { version: 1, status: 'DONE', reason: 'forged' }, user)).status, 404);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, status: 'DONE', reason: 'Montage fertig' }, user)).status, 200);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 2, status: 'IN_PROGRESS', reason: 'reopen' }, user)).status, 409);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 2, status: 'TODO', reason: 'Korrektur' })).status, 200);
}));
test('tenant/project scoping and stale versions fail without changing another task', () => withServer(async (f, call) => {
  await call('POST', '/p1/tasks', input);
  const foreign = { 'x-tenant-id': 'org-b', 'x-user-id': 'actor-b' };
  assert.equal((await call('GET', '/p1/tasks', undefined, foreign)).status, 404);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, status: 'DONE', reason: 'forged' }, foreign)).status, 404);
  assert.equal((await call('PATCH', '/p2/tasks/t1', { version: 1, status: 'DONE', reason: 'forged' })).status, 404);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 2, status: 'DONE', reason: 'stale' })).status, 409);
  assert.equal((await call('GET', '/p1/tasks?scope=PROJECT')).status, 400); assert.equal(f.changes.length, 1);
}));
test('assignment requires active same-project membership; removed members retain history but lose status writes', () => withServer(async (f, call) => {
  assert.equal((await call('POST', '/p1/tasks', { ...input, assigneeId: 'foreign' })).status, 409);
  assert.equal((await call('POST', '/p2/tasks', input)).status, 409);
  await call('POST', '/p1/tasks', input); f.member.removedAt = new Date();
  assert.equal((await call('GET')).body.data.tasks[0].assigneeAvailable, false);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, status: 'DONE', reason: 'finish' }, user)).status, 409);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, title: 'Montage korrigiert', reason: 'Planpflege' })).status, 200);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 2, assigneeId: 'u1', reason: 'reassign' })).status, 409);
}));
test('partial invalid plans, inactive actors and archived projects never write; reads retain evidence', () => withServer(async (f, call) => {
  await call('POST', '/p1/tasks', input);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, endDate: '2026-10-13', reason: 'bad' })).status, 400);
  f.project.archivedAt = new Date(); assert.equal((await call('GET')).body.data.canPlan, false);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, status: 'DONE', reason: 'finish' })).status, 409);
  assert.equal((await call('POST', '/p1/tasks', input)).status, 409);
  f.people[0].status = 'INACTIVE'; assert.equal((await call('GET')).status, 403); assert.equal(f.changes.length, 1);
}));
test('source limits and DB/serialization failures are errors, never successful zero lists or automatic retries', () => withServer(async (f, call) => {
  f.fail(new Error('missing migration')); assert.equal((await call('GET')).status, 503);
  f.fail({ code: 'P2034' }); assert.equal((await call('POST', '/p1/tasks', input)).status, 409); assert.equal(f.tx.projectTask.create.mock.callCount(), 0);
  f.fail(null); await call('POST', '/p1/tasks', input);
  const row = (await f.tx.projectTask.findMany({ where: { organizationId: 'org-a', projectId: 'p1' } }))[0];
  f.tx.projectTask.findMany.mock.mockImplementation(async () => Array.from({ length: 1001 }, () => row)); assert.equal((await call('GET')).status, 503);
}));

test('dependency lists reject duplicates, excessive/malformed references; graph rejects missing nodes and direct/indirect cycles', () => {
  for (const value of [null, {}, ['t1', 't1'], ['../foreign'], Array.from({ length: 51 }, (_, i) => `t${i}`)]) assert.throws(() => taskPredecessors(value));
  const row = { id: 'a', ...taskPlan(input), status: 'TODO', predecessorIds: [] as string[] };
  assert.throws(() => taskGraph([{ ...row, predecessorIds: ['missing'] }]));
  assert.throws(() => taskGraph([{ ...row, predecessorIds: ['a'] }]));
  assert.throws(() => taskGraph([{ ...row, predecessorIds: ['b'] }, { ...row, id: 'b', predecessorIds: ['c'] }, { ...row, id: 'c', predecessorIds: ['a'] }]));
  const graph = taskGraph([{ ...row, predecessorIds: ['b'] }, { ...row, id: 'b' }]); assert.equal(graph.size, 2);
  assert.equal(taskFingerprint(taskPlan(input), ['a', 'b']), taskFingerprint(taskPlan(input), ['b', 'a']));
  assert.notEqual(taskFingerprint(taskPlan(input), ['a']), taskFingerprint(taskPlan(input)));
  assert.throws(() => taskBody({ version: 1, reason: 'forged', predecessorIds: [] }, false, true));
});

test('finish-to-start considers the next calendar day after every predecessor buffer, including DST and calendar overflow', () => {
  const predecessor = { id: 'a', ...taskPlan({ ...input, startDate: '2026-10-24', endDate: '2026-10-25', bufferDays: 2 }), status: 'TODO', predecessorIds: [] as string[] };
  const successor = { ...predecessor, id: 'b', startDate: new Date('2026-10-27'), predecessorIds: ['a'] };
  let graph = taskGraph([predecessor, successor]);
  assert.deepEqual(taskDependencyState(successor, graph), { count: 1, openCount: 1, cancelledCount: 0, blocked: true, earliestStartDate: '2026-10-28', outsideCalendar: false, scheduleConflict: true });
  graph = taskGraph([{ ...predecessor, status: 'DONE' }, { ...successor, startDate: new Date('2026-10-28') }]);
  assert.equal(taskDependencyState(graph.get('b')!, graph).scheduleConflict, false); assert.equal(taskDependencyState(successor, graph).blocked, false);
  graph = taskGraph([{ ...predecessor, endDate: new Date('9999-12-31'), bufferDays: 0 }, successor]);
  assert.equal(taskDependencyState(successor, graph).outsideCalendar, true); assert.equal(taskDependencyState(successor, graph).earliestStartDate, null);
});

test('HTTP dependencies persist in snapshots and replay fingerprints; own view exposes only aggregate prerequisites', () => withServer(async (f, call) => {
  await call('POST', '/p1/tasks', { ...input, assigneeId: null });
  const next = { ...input, predecessorIds: ['t1'], requestKey: '10000000-0000-4000-8000-000000000002' };
  assert.equal((await call('POST', '/p1/tasks', next)).status, 200);
  assert.equal((await call('POST', '/p1/tasks', next)).body.data.taskId, 't2');
  assert.equal((await call('POST', '/p1/tasks', { ...next, predecessorIds: [] })).status, 409);
  assert.deepEqual(f.changes[1].snapshot.predecessorIds, ['t1']);
  const management = (await call('GET')).body.data; assert.equal(management.schemaVersion, 4);
  assert.deepEqual(management.tasks[1].predecessorIds, ['t1']); assert.equal(management.tasks[1].dependencyState.earliestStartDate, '2026-10-18');
  assert.equal(management.tasks[1].dependencyState.scheduleConflict, true);
  const own = (await call('GET', '/p1/tasks', undefined, user)).body.data;
  assert.deepEqual(own.tasks.map((row: any) => row.id), ['t2']); assert.equal(own.tasks[0].predecessorIds, null);
  assert.equal(own.tasks[0].dependencyState.blocked, true); assert.equal(own.tasks[0].canChangeStatus, false);
  assert(!JSON.stringify(own).includes('"t1"')); assert.equal(f.tasks.size, 2);
}));

test('HTTP rejects cycles, unavailable/cross-project predecessors and worker dependency edits without altering stored versions', () => withServer(async (f, call) => {
  await call('POST', '/p1/tasks', input);
  await call('POST', '/p1/tasks', { ...input, requestKey: '10000000-0000-4000-8000-000000000002', predecessorIds: ['t1'] });
  const patch = { version: 1, predecessorIds: ['t2'], reason: 'Cycle' };
  assert.equal((await call('PATCH', '/p1/tasks/t1', patch)).status, 409);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { ...patch, predecessorIds: ['t1'] })).status, 409);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { ...patch, predecessorIds: ['foreign'] })).status, 409);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { ...patch, predecessorIds: ['t2', 't2'] })).status, 400);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { ...patch, predecessorIds: [] }, user)).status, 400);
  assert.equal((await call('POST', '/p2/tasks', { ...input, requestKey: '10000000-0000-4000-8000-000000000003', assigneeId: null, predecessorIds: ['t1'] })).status, 409);
  assert.equal(f.tasks.get('t1').version, 1); assert.equal(f.changes.length, 2);
}));

test('HTTP blocks starting/completing until predecessors are DONE, not CANCELLED; reopening re-evaluates successors', () => withServer(async (_f, call) => {
  await call('POST', '/p1/tasks', { ...input, assigneeId: null });
  await call('POST', '/p1/tasks', { ...input, requestKey: '10000000-0000-4000-8000-000000000002', predecessorIds: ['t1'] });
  for (const headers of [{}, user]) for (const status of ['IN_PROGRESS', 'DONE']) assert.equal((await call('PATCH', '/p1/tasks/t2', { version: 1, status, reason: 'Too early' }, headers)).status, 409);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, status: 'DONE', reason: 'Ready' })).status, 200);
  assert.equal((await call('PATCH', '/p1/tasks/t2', { version: 1, status: 'IN_PROGRESS', reason: 'Start' }, user)).status, 200);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 2, status: 'CANCELLED', reason: 'Correction' })).status, 200);
  const own = (await call('GET', '/p1/tasks', undefined, user)).body.data.tasks[0]; assert.equal(own.dependencyState.cancelledCount, 1); assert.equal(own.canChangeStatus, false);
  assert.equal((await call('PATCH', '/p1/tasks/t2', { version: 2, status: 'DONE', reason: 'Not ready' }, user)).status, 409);
  assert.equal((await call('PATCH', '/p1/tasks/t2', { version: 2, predecessorIds: [], reason: 'Separate work' })).status, 200);
  assert.equal((await call('PATCH', '/p1/tasks/t2', { version: 3, status: 'DONE', reason: 'Finish' }, user)).status, 200);
}));

test('HTTP plan corrections recalculate successors without shifting dates or rewriting their history', () => withServer(async (f, call) => {
  await call('POST', '/p1/tasks', { ...input, assigneeId: null });
  await call('POST', '/p1/tasks', { ...input, requestKey: '10000000-0000-4000-8000-000000000002', predecessorIds: ['t1'], startDate: '2026-10-18', endDate: '2026-10-20' });
  assert.equal((await call('GET')).body.data.tasks[1].dependencyState.scheduleConflict, false);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, bufferDays: 5, reason: 'Larger reserve' })).status, 200);
  const successor = (await call('GET')).body.data.tasks[1]; assert.equal(successor.dependencyState.scheduleConflict, true); assert.equal(successor.startDate, '2026-10-18'); assert.equal(successor.version, 1);
  assert.equal(f.changes.filter(change => change.taskId === 't2').length, 1);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 2, status: 'CANCELLED', reason: 'Cancelled' })).status, 200);
  assert.equal((await call('POST', '/p1/tasks', { ...input, requestKey: '10000000-0000-4000-8000-000000000003', predecessorIds: ['t1'] })).status, 409);
}));

test('HTTP rejects explicit null dependencies and newly unmet predecessors on completed tasks; unchanged graph is a no-op', () => withServer(async (f, call) => {
  assert.equal((await call('POST', '/p1/tasks', { ...input, predecessorIds: null })).status, 400);
  await call('POST', '/p1/tasks', input);
  await call('POST', '/p1/tasks', { ...input, requestKey: '10000000-0000-4000-8000-000000000002' });
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 1, status: 'DONE', reason: 'Finished' })).status, 200);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 2, predecessorIds: ['t2'], reason: 'Retroactive unmet condition' })).status, 409);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 2, predecessorIds: null, reason: 'Invalid' })).status, 400);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 2, predecessorIds: [], reason: 'No change' })).body.data.version, 2);
  assert.equal(f.changes.filter(change => change.taskId === 't1').length, 2); assert.equal(f.dependencies.length, 0);
}));

const calendarInput = { version: 0, workingWeekdays: [1, 2, 3, 4, 5], exceptions: [], reason: 'Arbeitswoche festgelegt' };
test('task effort is optional exact whole minutes, explicit zero differs from unknown and legacy replay fingerprints remain stable', () => {
  assert.equal(taskPlan(input).plannedMinutes, null); assert.equal(taskPlan({ ...input, plannedMinutes: 0 }).plannedMinutes, 0);
  for (const plannedMinutes of [-1, 0.5, '60', 600001, Infinity]) assert.throws(() => taskPlan({ ...input, plannedMinutes }));
  assert.equal(taskFingerprint(taskPlan(input)), taskFingerprint(taskPlan({ ...input, plannedMinutes: null })));
  assert.notEqual(taskFingerprint(taskPlan(input)), taskFingerprint(taskPlan({ ...input, plannedMinutes: 0 })));
  assert.throws(() => taskBody({ version: 1, reason: 'Forged', plannedMinutes: 60 }, false, true));
});
test('HTTP stores versioned planned minutes, distinguishes clearing and omission, and does not convert them to actual labor', () => withServer(async (f, call) => {
  await call('POST', '/p1/tasks', { ...input, plannedMinutes: 150 }); assert.equal((await call('GET')).body.data.tasks[0].plannedMinutes, 150);
  await call('PATCH', '/p1/tasks/t1', { version: 1, title: 'Retain effort', reason: 'Plan title' }); assert.equal(f.tasks.get('t1').plannedMinutes, 150);
  await call('PATCH', '/p1/tasks/t1', { version: 2, plannedMinutes: null, reason: 'Estimate missing' }); assert.equal(f.tasks.get('t1').plannedMinutes, null);
  assert.deepEqual(f.changes.map(row => row.snapshot.plannedMinutes), [150, 150, null]);
  assert.equal((await call('PATCH', '/p1/tasks/t1', { version: 3, plannedMinutes: 1.5, reason: 'Invalid' })).status, 400);
}));
test('HTTP calendar setup/update/no-op is versioned, scoped and journalled; worker sees shared plan without change reasons', () => withServer(async (f, call) => {
  assert.equal((await call('GET')).body.data.calendar, null);
  assert.equal((await call('PUT', '/p1/work-calendar', calendarInput)).body.data.version, 1);
  assert.equal((await call('PUT', '/p1/work-calendar', calendarInput)).status, 409);
  assert.equal((await call('PUT', '/p1/work-calendar', { ...calendarInput, version: 1 })).body.data.version, 1); assert.equal(f.calendarChanges.length, 1);
  assert.equal((await call('PUT', '/p1/work-calendar', { ...calendarInput, version: 1, exceptions: [{ date: '2026-10-26', working: false, label: 'Betriebsfrei' }] })).body.data.version, 2);
  assert.deepEqual(f.calendarChanges.map(change => change.version), [1, 2]); assert.deepEqual(f.calendarChanges[0].snapshot.exceptions, []);
  const own = (await call('GET', '/p1/tasks', undefined, user)).body.data; assert.equal(own.calendar.version, 2); assert.deepEqual(own.calendar.changes, []);
  assert(!JSON.stringify(own).includes(calendarInput.reason));
  assert.equal((await call('PUT', '/p1/work-calendar', calendarInput, user)).status, 403);
  assert.equal((await call('PUT', '/p1/work-calendar', calendarInput, { 'x-tenant-id': 'org-b', 'x-user-id': 'actor-b' })).status, 404);
  f.project.archivedAt = new Date(); assert.equal((await call('PUT', '/p1/work-calendar', { ...calendarInput, version: 2 })).status, 409);
}));
test('HTTP calendar mode is explicit, requires current configured calendar and preserves old calendar-day creation replays', () => withServer(async (f, call) => {
  assert.equal((await call('POST', '/p1/tasks', { ...input, calendarMode: 'WORKING_DAYS', calendarVersion: 1 })).status, 409);
  await call('POST', '/p1/tasks', input); await call('PUT', '/p1/work-calendar', calendarInput);
  assert.equal((await call('POST', '/p1/tasks', input)).body.data.taskId, 't1');
  const working = { ...input, requestKey: '10000000-0000-4000-8000-000000000002', calendarMode: 'WORKING_DAYS', calendarVersion: 1, startDate: '2026-10-23', endDate: '2026-10-23' };
  assert.equal((await call('POST', '/p1/tasks', working)).status, 200);
  let row = (await call('GET')).body.data.tasks.find((row: any) => row.id === 't2'); assert.equal(row.bufferUntil, '2026-10-27'); assert.equal(row.calendarWarnings.nonWorkingStart, false);
  assert.equal(f.changes.find(change => change.taskId === 't2').snapshot.calendarVersion, 1);
  await call('PUT', '/p1/work-calendar', { ...calendarInput, version: 1, exceptions: [{ date: '2026-10-26', working: false, label: 'Frei' }] });
  row = (await call('GET')).body.data.tasks.find((row: any) => row.id === 't2'); assert.equal(row.bufferUntil, '2026-10-28'); assert.equal(row.version, 1); assert.equal(row.endDate, working.endDate);
  assert.equal((await call('POST', '/p1/tasks', working)).body.data.taskId, 't2');
  assert.equal((await call('PATCH', '/p1/tasks/t2', { version: 1, title: 'New plan', reason: 'Stale', calendarVersion: 1 })).status, 409);
  assert.equal((await call('PATCH', '/p1/tasks/t2', { version: 1, title: 'New plan', reason: 'Reviewed', calendarVersion: 2 })).status, 200);
  assert.equal((await call('PATCH', '/p1/tasks/t2', { version: 2, status: 'DONE', reason: 'Finished' }, user)).status, 200);
  assert.equal((await call('GET')).body.data.tasks.find((row: any) => row.id === 't1').bufferUntil, '2026-10-17');
}));
test('HTTP mixed calendars warn on non-working endpoints and follow the successor mode without moving dates', () => withServer(async (_f, call) => {
  await call('PUT', '/p1/work-calendar', calendarInput);
  await call('POST', '/p1/tasks', { ...input, startDate: '2026-10-23', endDate: '2026-10-23', bufferDays: 0 });
  await call('POST', '/p1/tasks', { ...input, requestKey: '10000000-0000-4000-8000-000000000002', predecessorIds: ['t1'], calendarMode: 'WORKING_DAYS', calendarVersion: 1, startDate: '2026-10-24', endDate: '2026-10-25' });
  const next = (await call('GET')).body.data.tasks.find((row: any) => row.id === 't2');
  assert.equal(next.dependencyState.earliestStartDate, '2026-10-26'); assert.equal(next.dependencyState.scheduleConflict, true);
  assert.deepEqual(next.calendarWarnings, { nonWorkingStart: true, nonWorkingEnd: true }); assert.equal(next.startDate, '2026-10-24');
  assert.equal((await call('PATCH', '/p1/tasks/t2', { version: 1, calendarMode: 'CALENDAR_DAYS', reason: 'Calendar plan' })).status, 200);
  assert.equal((await call('GET')).body.data.tasks.find((row: any) => row.id === 't2').dependencyState.earliestStartDate, '2026-10-24');
}));
test('HTTP calendar rejects mass assignment, invalid days/duplicates and working-mode calendar overflow', () => withServer(async (f, call) => {
  for (const patch of [{ workingWeekdays: [] }, { workingWeekdays: [0, 1] }, { workingWeekdays: [1, 1] }, { organizationId: 'org-b' }, { version: -1 }, { exceptions: [{ date: '2026-02-30', label: 'Bad', working: false }] }]) assert.equal((await call('PUT', '/p1/work-calendar', { ...calendarInput, ...patch })).status, 400);
  await call('PUT', '/p1/work-calendar', calendarInput);
  assert.equal((await call('POST', '/p1/tasks', { ...input, startDate: '9999-12-30', endDate: '9999-12-30', bufferDays: 1, calendarMode: 'WORKING_DAYS', calendarVersion: 1 })).status, 200);
  assert.equal((await call('PUT', '/p1/work-calendar', { ...calendarInput, version: 1, exceptions: [{ date: '9999-12-31', label: 'Closed', working: false }] })).status, 409);
  assert.equal(f.calendarChanges.length, 1); assert.equal(f.calendars.get('p1').version, 1);
}));
