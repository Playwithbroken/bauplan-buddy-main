import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { copyFile, mkdir, mkdtemp, readdir, realpath, rm } from 'node:fs/promises';
import { createServer as freePortServer } from 'node:net';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve, sep } from 'node:path';
import express from 'express';
import { Client } from 'pg';
import { PrismaClient, type Prisma } from '../libs/database/src/generated';
import { organizationContext } from '../services/project-service/src/middleware/organization';
import { createProjectRouter } from '../services/project-service/src/routes/projectCrud';
import { createLaborRouter } from '../services/project-service/src/routes/labor';

const migration = '20261012010000_project_details';
const archiveMigration = '20261012020000_project_archive';
const teamMigration = '20261014010000_project_team';
const tasksMigration = '20261014020000_project_tasks';
const dependenciesMigration = '20261014030000_project_task_dependencies';
const calendarMigration = '20261014040000_project_work_calendar';
const capacityMigration = '20261014050000_project_capacity';
const laborTaskMigration = '20261015010000_project_labor_task';
const prefix = 'bauplan-project-details-';
const backend = resolve(__dirname, '..');
function run(command: string, args: string[], env = process.env, captureOutput = true) {
  const result = spawnSync(command, args, { cwd: backend, env, encoding: 'utf8', windowsHide: true, timeout: 120000,
    stdio: captureOutput ? ['ignore', 'pipe', 'pipe'] : 'ignore' });
  if (result.error || result.status !== 0) throw new Error(`${basename(command)} failed: ${result.error?.message ?? ''}\n${result.stdout}\n${result.stderr}`);
}
async function postgresBin() {
  if (process.env.PROJECT_DETAILS_POSTGRES_BIN) return realpath(process.env.PROJECT_DETAILS_POSTGRES_BIN);
  if (process.platform === 'win32') {
    const root = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'PostgreSQL');
    if (existsSync(root)) {
      const versions = (await readdir(root)).filter(name => /^\d+$/.test(name)).sort((a, b) => Number(b) - Number(a));
      for (const version of versions) if (existsSync(join(root, version, 'bin', 'initdb.exe'))) return realpath(join(root, version, 'bin'));
    }
  }
  // Unix CI may supply a native PostgreSQL bin directory explicitly.
  throw new Error('Native PostgreSQL required; set PROJECT_DETAILS_POSTGRES_BIN. No external database is accepted.');
}
async function freePort() {
  const server = freePortServer(); await new Promise<void>((resolvePort, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolvePort); });
  const port = (server.address() as AddressInfo).port;
  await new Promise<void>((resolvePort, reject) => server.close(error => error ? reject(error) : resolvePort())); return port;
}
async function main() {
  if (process.argv.length !== 2) throw new Error('No arguments or external database targets accepted.');
  const packageManager = process.env.npm_execpath;
  if (!packageManager || !/pnpm/i.test(basename(packageManager))) throw new Error('Run with pnpm test:project-details:isolated.');
  const bin = await postgresBin(), suffix = process.platform === 'win32' ? '.exe' : '';
  const initdb = join(bin, `initdb${suffix}`), pgctl = join(bin, `pg_ctl${suffix}`);
  assert(existsSync(initdb) && existsSync(pgctl));
  const temporaryParent = await realpath(tmpdir());
  const temporary = await realpath(await mkdtemp(join(temporaryParent, prefix)));
  const assertOwned = () => {
    assert.equal(dirname(temporary), temporaryParent);
    assert(basename(temporary).startsWith(prefix));
    assert(temporary !== backend && !backend.startsWith(temporary + sep));
  };
  assertOwned();
  const data = join(temporary, 'data'), port = await freePort();
  const databaseUrl = `postgresql://postgres@127.0.0.1:${port}/postgres?schema=public`;
  // Never read DATABASE_URL or a configured application/CI database as the target.
  const environment = { ...process.env, DATABASE_URL: databaseUrl, MIGRATION_BASELINE_MODE: 'fresh' };
  const client = new Client({ connectionString: databaseUrl });
  let connected = false, prisma: PrismaClient | undefined;
  const server = createServer(); let listening = false;
  try {
    run(initdb, ['-D', data, '--username=postgres', '--encoding=UTF8', '--no-locale', '--auth-local=trust', '--auth-host=trust']);
    // A Windows daemon must not inherit captured stdout/stderr pipe handles.
    run(pgctl, ['-D', data, '-l', join(temporary, 'postgres.log'), '-o', `-p ${port} -h 127.0.0.1`, '-w', 'start'], process.env, false);
    console.log('[project-details-db] Run-owned PostgreSQL ready; applying previous migrations.');
    await client.connect(); connected = true;
    assert.equal((await client.query(`SELECT COUNT(*)::int AS count FROM pg_tables WHERE schemaname = 'public'`)).rows[0].count, 0);
    const oldPrisma = join(temporary, 'prisma'); await mkdir(join(oldPrisma, 'migrations'), { recursive: true });
    await copyFile(join(backend, 'prisma/schema.prisma'), join(oldPrisma, 'schema.prisma'));
    const migrationEntries = await readdir(join(backend, 'prisma/migrations'), { withFileTypes: true });
    for (const entry of migrationEntries) {
      if ([migration, archiveMigration, teamMigration, tasksMigration, dependenciesMigration, calendarMigration, capacityMigration, laborTaskMigration].includes(entry.name)) continue;
      if (entry.isDirectory()) {
        assert(/^\d{14}_[a-z0-9_]+$/.test(entry.name));
        await mkdir(join(oldPrisma, 'migrations', entry.name));
        await copyFile(join(backend, 'prisma/migrations', entry.name, 'migration.sql'), join(oldPrisma, 'migrations', entry.name, 'migration.sql'));
      } else if (entry.name === 'migration_lock.toml') await copyFile(join(backend, 'prisma/migrations', entry.name), join(oldPrisma, 'migrations', entry.name));
    }
    const deploy = (schema: string) => run(process.execPath, [packageManager, 'exec', 'prisma', 'migrate', 'deploy', '--schema', schema], environment);
    deploy(join(oldPrisma, 'schema.prisma'));
    await client.query(`INSERT INTO "Organization" ("id","name","slug","updatedAt") VALUES ('org-a','Synthetic A','project-details-a',NOW()),('org-b','Synthetic B','project-details-b',NOW())`);
    await client.query(`INSERT INTO "BusinessPartner" ("id","organizationId","number","legalName","roles","updatedAt") VALUES
      ('c1','org-a','K1','Synthetic customer',ARRAY['CUSTOMER']::"BusinessPartnerRole"[],NOW()),
      ('c2','org-b','K2','Other synthetic customer',ARRAY['CUSTOMER']::"BusinessPartnerRole"[],NOW())`);
    await client.query(`INSERT INTO "Project" ("id","number","customerId","name","organizationId","budget","startDate","endDate","updatedAt")
      VALUES ('legacy','PRJ-LEGACY-0042','c1','Unchanged legacy project','org-a',123.45,'2026-10-01','2026-10-31',NOW())`);
    const before = (await client.query(`SELECT to_jsonb(p) AS row FROM "Project" p WHERE "id"='legacy'`)).rows[0].row;
    await client.query(`INSERT INTO "User" ("id","email","organizationId","updatedAt") VALUES ('historical-worker','historical-worker@example.test','org-a',NOW())`);
    await client.query(`INSERT INTO "ProjectLaborEntry" ("id","organizationId","projectId","employeeId","employeeName","workDate","minutes","activity","requestKey","createdBy")
      VALUES ('historical-labor','org-a','legacy','historical-worker','Historical worker','2026-10-01',30,'Historical unassigned time','historical-labor-key','historical-worker')`);
    const laborBefore = (await client.query(`SELECT to_jsonb(e) AS row FROM "ProjectLaborEntry" e WHERE "id"='historical-labor'`)).rows[0].row;
    console.log('[project-details-db] Synthetic historical project saved; applying additive details, archive, team and task migrations.');
    deploy(join(backend, 'prisma/schema.prisma'));
    const after = (await client.query(`SELECT to_jsonb(p) - 'description' - 'address' - 'archivedAt' AS row, "description", "address", "archivedAt" FROM "Project" p WHERE "id"='legacy'`)).rows[0];
    assert.deepEqual(after.row, before); assert.equal(after.description, null); assert.equal(after.address, null); assert.equal(after.archivedAt, null);
    const laborAfter = (await client.query(`SELECT to_jsonb(e) - 'taskId' AS row, "taskId" FROM "ProjectLaborEntry" e WHERE "id"='historical-labor'`)).rows[0];
    assert.deepEqual(laborAfter.row, laborBefore); assert.equal(laborAfter.taskId, null);
    let lastDatabaseError = '';
    const isolatedClient = new PrismaClient({ datasources: { db: { url: databaseUrl } }, log: [{ emit: 'event', level: 'error' }] });
    isolatedClient.$on('error', event => { lastDatabaseError = event.message.slice(0, 5000); });
    prisma = isolatedClient;
    const identities = new Map<string, string>();
    for (const [id, organizationId] of [['actor-a', 'org-a'], ['actor-b', 'org-b'], ['actor-user', 'org-a'], ['actor-user-b', 'org-b']]) {
      const createdUser = await prisma.user.create({ data: { email: `${id}@example.test`, supabaseId: id, role: id.startsWith('actor-user') ? 'USER' : 'MANAGER', status: 'ACTIVE', organizationId } });
      identities.set(id, createdUser.id);
    }
    const tracedClient = { $transaction: async (callback: (tx: Prisma.TransactionClient) => Promise<unknown>, options?: { timeout?: number; isolationLevel?: Prisma.TransactionIsolationLevel }) => {
      try { return await prisma!.$transaction(callback, options); }
      catch (error) { lastDatabaseError = error instanceof Error ? error.stack ?? error.message : String(error); throw error; }
    } };
    const app = express(); app.use(express.json()); app.use('/projects', organizationContext, createLaborRouter(tracedClient as unknown as PrismaClient), createProjectRouter(tracedClient as unknown as PrismaClient));
    server.on('request', app); await new Promise<void>(resolveListen => server.listen(0, '127.0.0.1', resolveListen)); listening = true;
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/projects`;
    const request = async (method: string, path = '', body?: unknown, otherTenant = false, self = false) => {
      lastDatabaseError = '';
      const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-tenant-id': otherTenant ? 'org-b' : 'org-a',
        'x-user-id': otherTenant ? self ? 'actor-user-b' : 'actor-b' : self ? 'actor-user' : 'actor-a', 'x-role': self ? 'USER' : 'MANAGER' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      if (response.status >= 500) throw new Error(`Isolated HTTP ${method} ${path} returned ${response.status}: ${lastDatabaseError}`);
      return { status: response.status, body: response.status === 204 ? null : await response.json() };
    };
    const input = { name: 'Synthetic new project', customerId: 'c1', customerName: 'Untrusted form label', budget: 0, startDate: '2026-10-12', endDate: '2026-11-30', address: 'Baustelle 7\n34117 Kassel', description: 'Montage\nNach Zeichnung' };
    const created = await request('POST', '', input); assert.equal(created.status, 201, JSON.stringify(created.body));
    const id = created.body.data.id;
    for (const response of [created, await request('GET', `/${id}`)]) {
      assert.equal(response.body.data.address, input.address); assert.equal(response.body.data.description, input.description);
      assert.equal(response.body.data.endDate.slice(0, 10), input.endDate); assert.equal(response.body.data.budget, 0);
      assert.equal(response.body.data.customerName, 'Synthetic customer');
    }
    assert.equal((await prisma.project.findUniqueOrThrow({ where: { id } })).address, input.address);
    for (const path of ['', `/${id}`]) {
      const own = await request('GET', path, undefined, false, true); assert.equal(own.status, 200);
      const row = path ? own.body.data : own.body.data.find((record: any) => record.id === id);
      for (const key of ['budget', 'spent', 'invoicedAmount', 'builtAmount', 'quoteId', 'quote', 'invoices', 'deliveryNotes']) assert(!(key in row), key);
    }
    const patched = await request('PATCH', `/${id}`, { budget: 12.34, status: 'on-hold', address: 'Changed site', description: 'Changed note' });
    assert.equal(patched.status, 200); assert.equal(patched.body.data.status, 'on-hold');
    assert.equal((await request('GET', '?status=on-hold')).body.data.length, 1);
    assert.equal((await request('PATCH', `/${id}`, { endDate: '2026-10-11' })).status, 400);
    for (const method of ['GET', 'PATCH', 'DELETE']) assert.equal((await request(method, `/${id}`, method === 'PATCH' ? { name: 'Forbidden' } : undefined, true)).status, 404);
    assert.equal((await request('POST', '', { ...input, customerId: 'c2' })).status, 409);
    const cleared = await request('PATCH', `/${id}`, { budget: 0, endDate: null, description: null, address: null });
    assert.equal(cleared.status, 200); assert.equal(cleared.body.data.address, ''); assert.equal(cleared.body.data.budget, 0);
    assert.equal((await prisma.project.findUniqueOrThrow({ where: { id } })).endDate, null);
    const emptyStats = await request('GET', `/${id}/stats`); assert.equal(emptyStats.status, 200);
    assert.deepEqual(emptyStats.body.data.appointments, { scheduled: 0, completed: 0, cancelled: 0 });
    assert.deepEqual(emptyStats.body.data.laborEntries, { pending: 0, approved: 0, cancelled: 0 });

    const managerId = identities.get('actor-a')!, userId = identities.get('actor-user')!;
    for (const [index, status, creatorId, assigned] of [
      [0, 'SCHEDULED', userId, true], [1, 'COMPLETED', userId, false],
      [2, 'SCHEDULED', managerId, false], [3, 'CANCELLED', managerId, true],
    ] as const) {
      const appointment = await prisma.companyAppointment.create({ data: { organizationId: 'org-a', projectId: id, creatorId, title: `Synthetic ${index}`, description: '', location: '',
        date: new Date('2026-10-12'), status, requestKey: `synthetic-appointment-${index}`,
        ...(status !== 'SCHEDULED' ? { changedBy: managerId, changeReason: 'Synthetic status change' } : {}) } });
      if (assigned) await prisma.companyAppointmentAssignee.create({ data: { organizationId: 'org-a', appointmentId: appointment.id, userId, name: 'Synthetic employee' } });
    }
    for (const [index, status, employeeId, projectId] of [
      [0, 'PENDING', userId, id], [1, 'APPROVED', userId, id], [2, 'CANCELLED', userId, id],
      [3, 'APPROVED', managerId, id], [4, 'APPROVED', userId, 'legacy'],
    ] as const) await prisma.projectLaborEntry.create({ data: { organizationId: 'org-a', projectId, employeeId, employeeName: 'Synthetic', workDate: new Date('2026-10-12'),
      minutes: 60, activity: 'Synthetic assembly', status, requestKey: `synthetic-labor-${index}`, createdBy: managerId,
      ...(status === 'APPROVED' ? { hourlyCostRate: '25.00', laborCost: '25.00', currency: 'EUR', approvedBy: managerId, approvedAt: new Date() } : {}),
      ...(status === 'CANCELLED' ? { cancelledBy: managerId, cancelledAt: new Date(), cancellationReason: 'Synthetic cancellation' } : {}) } });
    const projectStats = await request('GET', `/${id}/stats`); assert.equal(projectStats.status, 200);
    assert.deepEqual(projectStats.body.data.appointments, { scheduled: 2, completed: 1, cancelled: 1 });
    assert.deepEqual(projectStats.body.data.laborEntries, { pending: 1, approved: 2, cancelled: 1 });
    const selfStats = await request('GET', `/${id}/stats`, undefined, false, true); assert.equal(selfStats.status, 200); assert.equal(selfStats.body.data.scope, 'SELF');
    assert.deepEqual(selfStats.body.data.appointments, { scheduled: 1, completed: 1, cancelled: 1 });
    assert.deepEqual(selfStats.body.data.laborEntries, { pending: 1, approved: 1, cancelled: 1 });
    assert.equal(projectStats.body.data.progress, null); assert.equal(projectStats.body.data.teamMembers, 0);
    const initialHours = await request('GET', `/${id}/hours-comparison`); assert.equal(initialHours.status, 200);
    assert.equal(initialHours.body.data.plan.budgetMinutes, null); assert.equal(initialHours.body.data.actual.approved.minutes, 120); assert.equal(initialHours.body.data.actual.pending.minutes, 60); assert.equal(initialHours.body.data.actual.cancelled.minutes, 60);
    const initialOwnHours = (await request('GET', `/${id}/hours-comparison`, undefined, false, true)).body.data;
    assert.equal(initialOwnHours.scope, 'SELF'); assert.equal(initialOwnHours.actual.approved.minutes, 60); assert.equal(initialOwnHours.actual.pending.minutes, 60); assert.equal(initialOwnHours.comparison.deltaMinutes, null);
    assert.equal((await request('GET', `/${id}/hours-comparison`, undefined, true)).status, 404);
    assert.equal((await request('GET', `/${id}/stats`, undefined, true)).status, 404);
    const teamPath = `/${id}/team/${userId}`;
    assert.equal((await request('GET', `/${id}/team`, undefined, true)).status, 404);
    assert.equal((await request('PUT', teamPath, { version: null, active: true }, false, true)).status, 403);
    const joined = await request('PUT', teamPath, { version: null, active: true }); assert.equal(joined.status, 200, JSON.stringify(joined.body));
    assert.equal(joined.body.data.version, 1);
    assert.equal((await request('PUT', teamPath, { version: null, active: true })).status, 409);
    assert.equal((await request('GET', `/${id}/stats`)).body.data.teamMembers, 1);
    assert.equal((await request('GET', `/${id}/stats`, undefined, false, true)).body.data.teamMembers, 1);
    const ownTeam = await request('GET', `/${id}/team`, undefined, false, true);
    assert.equal(ownTeam.status, 200); assert.equal(ownTeam.body.data.scope, 'SELF'); assert.equal(ownTeam.body.data.members.length, 1); assert.deepEqual(ownTeam.body.data.people, []);
    assert.equal((await request('PUT', teamPath, { version: 1, active: false })).body.data.version, 2);
    assert.equal((await request('GET', `/${id}/stats`)).body.data.teamMembers, 0);
    assert.equal((await request('PUT', teamPath, { version: 2, active: true })).body.data.version, 3);
    await prisma.user.update({ where: { id: userId }, data: { status: 'INACTIVE' } });
    assert.equal((await request('GET', `/${id}/stats`)).body.data.teamMembers, 0);
    assert.equal((await request('GET', `/${id}/team`)).body.data.members[0].isActive, false);
    assert.equal((await request('PUT', teamPath, { version: 3, active: true })).status, 409);
    await prisma.user.update({ where: { id: userId }, data: { status: 'ACTIVE' } });
    const membership = await prisma.projectTeamMember.findFirstOrThrow({ where: { organizationId: 'org-a', projectId: id, userId } });
    const teamHistory = await prisma.projectTeamChange.findMany({ where: { membershipId: membership.id }, orderBy: { version: 'asc' } });
    assert.deepEqual(teamHistory.map(row => [row.version, row.active, row.actorId]), [[1, true, managerId], [2, false, managerId], [3, true, managerId]]);
    assert.equal((await prisma.projectTeamMember.count({ where: { organizationId: 'org-a', projectId: id, userId } })), 1);
    await assert.rejects(client.query(`UPDATE "ProjectTeamChange" SET "active"=false WHERE "membershipId"=$1`, [membership.id]), /history is immutable/);
    await assert.rejects(client.query(`DELETE FROM "ProjectTeamChange" WHERE "membershipId"=$1`, [membership.id]), /history is immutable/);
    // Composite keys reject a foreign employee even when bypassing HTTP.
    await assert.rejects(prisma.projectTeamMember.create({ data: { organizationId: 'org-a', projectId: id, userId: identities.get('actor-b')!, addedBy: managerId } }));
    const taskInput = { requestKey: '10000000-0000-4000-8000-000000000001', title: 'Synthetic assembly', description: 'Explicit plan',
      startDate: '2026-10-14', endDate: '2026-10-15', bufferDays: 2, assigneeId: userId };
    const taskCreate = await request('POST', `/${id}/tasks`, taskInput); assert.equal(taskCreate.status, 200, JSON.stringify(taskCreate.body));
    const taskId = taskCreate.body.data.taskId;
    assert.equal((await request('POST', `/${id}/tasks`, taskInput)).body.data.taskId, taskId);
    assert.equal((await request('POST', `/${id}/tasks`, { ...taskInput, bufferDays: 3 })).status, 409);
    const otherTask = await request('POST', `/${id}/tasks`, { ...taskInput, requestKey: '10000000-0000-4000-8000-000000000002', assigneeId: null, startDate: '2026-01-01', endDate: '2026-01-02' });
    assert.equal(otherTask.status, 200);
    const cancelledTask = await request('POST', `/${id}/tasks`, { ...taskInput, requestKey: '10000000-0000-4000-8000-000000000003', assigneeId: null });
    assert.equal(cancelledTask.status, 200);
    assert.equal((await request('PATCH', `/${id}/tasks/${cancelledTask.body.data.taskId}`, { version: 1, status: 'CANCELLED', reason: 'Synthetic cancellation' })).status, 200);
    const personalTasks = await request('GET', `/${id}/tasks`, undefined, false, true);
    assert.equal(personalTasks.status, 200); assert.equal(personalTasks.body.data.scope, 'SELF'); assert.deepEqual(personalTasks.body.data.people, []);
    assert.deepEqual(personalTasks.body.data.tasks.map((row: any) => row.id), [taskId]); assert.equal(personalTasks.body.data.tasks[0].bufferUntil, '2026-10-17');
    assert.equal((await request('POST', `/${id}/tasks`, taskInput, false, true)).status, 403);
    assert.equal((await request('PATCH', `/${id}/tasks/${otherTask.body.data.taskId}`, { version: 1, status: 'DONE', reason: 'Forbidden' }, false, true)).status, 404);
    assert.equal((await request('PATCH', `/${id}/tasks/${taskId}`, { version: 1, status: 'DONE', reason: 'Assembly finished' }, false, true)).status, 200);
    assert.equal((await request('PATCH', `/${id}/tasks/${taskId}`, { version: 1, status: 'DONE', reason: 'Stale' })).status, 409);
    assert.equal((await request('PATCH', `/${id}/tasks/${taskId}`, { version: 2, status: 'IN_PROGRESS', reason: 'Forbidden reopen' }, false, true)).status, 409);
    assert.equal((await request('GET', `/${id}/tasks`, undefined, true)).status, 404);
    const taskStats = (await request('GET', `/${id}/stats`)).body.data;
    assert.equal(taskStats.schemaVersion, 3); assert.equal(taskStats.totalTasks, 2); assert.equal(taskStats.completedTasks, 1); assert.equal(taskStats.cancelledTasks, 1); assert.equal(taskStats.overdueTasks, 1);
    assert.equal(taskStats.taskCompletionPercent, 50); assert.equal(taskStats.progress, null);
    assert.equal((await request('GET', `/${id}/stats`, undefined, false, true)).body.data.taskCompletionPercent, 100);
    const taskHistory = await prisma.projectTaskChange.findMany({ where: { taskId }, orderBy: { version: 'asc' } });
    assert.deepEqual(taskHistory.map(row => [row.version, (row.snapshot as any).status]), [[1, 'TODO'], [2, 'DONE']]);
    await assert.rejects(client.query(`UPDATE "ProjectTaskChange" SET "reason"='tamper' WHERE "taskId"=$1`, [taskId]), /history is immutable/);
    await assert.rejects(client.query(`DELETE FROM "ProjectTaskChange" WHERE "taskId"=$1`, [taskId]), /history is immutable/);
    await assert.rejects(prisma.projectTask.create({ data: { organizationId: 'org-a', projectId: 'legacy', assigneeId: userId, title: 'Invalid project membership', description: '', startDate: new Date('2026-10-14'), endDate: new Date('2026-10-15'), createdBy: managerId,
      requestKey: '10000000-0000-4000-8000-000000000004', fingerprint: '0'.repeat(64) } }));
    const prerequisite = await request('POST', `/${id}/tasks`, { ...taskInput, title: 'Synthetic prerequisite', assigneeId: null, requestKey: '10000000-0000-4000-8000-000000000005' });
    assert.equal(prerequisite.status, 200); const predecessorId = prerequisite.body.data.taskId;
    const dependentInput = { ...taskInput, title: 'Synthetic successor', assigneeId: userId, predecessorIds: [predecessorId], requestKey: '10000000-0000-4000-8000-000000000006' };
    const dependent = await request('POST', `/${id}/tasks`, dependentInput); assert.equal(dependent.status, 200); const successorId = dependent.body.data.taskId;
    assert.equal((await request('POST', `/${id}/tasks`, dependentInput)).body.data.taskId, successorId);
    let successor = (await request('GET', `/${id}/tasks`)).body.data.tasks.find((row: any) => row.id === successorId);
    assert.deepEqual(successor.predecessorIds, [predecessorId]); assert.equal(successor.dependencyState.earliestStartDate, '2026-10-18'); assert.equal(successor.dependencyState.scheduleConflict, true);
    const ownSuccessor = (await request('GET', `/${id}/tasks`, undefined, false, true)).body.data.tasks.find((row: any) => row.id === successorId);
    assert.equal(ownSuccessor.predecessorIds, null); assert.equal(ownSuccessor.canChangeStatus, false); assert.equal(ownSuccessor.dependencyState.openCount, 1);
    assert.equal((await request('PATCH', `/${id}/tasks/${successorId}`, { version: 1, status: 'DONE', reason: 'Blocked' }, false, true)).status, 409);
    assert.equal((await request('PATCH', `/${id}/tasks/${predecessorId}`, { version: 1, predecessorIds: [successorId], reason: 'Cycle' })).status, 409);
    const oldProjectTask = await request('POST', '/legacy/tasks', { ...taskInput, assigneeId: null, requestKey: '10000000-0000-4000-8000-000000000007' }); assert.equal(oldProjectTask.status, 200);
    await assert.rejects(prisma.projectTaskDependency.create({ data: { organizationId: 'org-a', projectId: id, taskId: successorId, predecessorId: oldProjectTask.body.data.taskId } }));
    await assert.rejects(client.query(`INSERT INTO "ProjectTaskDependency" ("organizationId","projectId","taskId","predecessorId") VALUES ('org-a',$1,$2,$3)`, [id, predecessorId, successorId]), /task dependency cycle/);
    await assert.rejects(client.query(`UPDATE "ProjectTaskDependency" SET "predecessorId"=$1 WHERE "taskId"=$2`, [taskId, successorId]), /must be replaced/);
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ');
    try { await assert.rejects(client.query(`DELETE FROM "ProjectTaskDependency" WHERE "taskId"=$1`, [successorId]), /require read committed or serializable/); }
    finally { await client.query('ROLLBACK'); }
    assert.equal((await request('PATCH', `/${id}/tasks/${predecessorId}`, { version: 1, bufferDays: 5, reason: 'Reserve' })).status, 200);
    successor = (await request('GET', `/${id}/tasks`)).body.data.tasks.find((row: any) => row.id === successorId);
    assert.equal(successor.version, 1); assert.equal(successor.startDate, taskInput.startDate); assert.equal(successor.dependencyState.earliestStartDate, '2026-10-21');
    assert.equal((await request('PATCH', `/${id}/tasks/${predecessorId}`, { version: 2, status: 'DONE', reason: 'Ready' })).status, 200);
    assert.equal((await request('PATCH', `/${id}/tasks/${successorId}`, { version: 1, status: 'DONE', reason: 'Finished early; actual work complete' }, false, true)).status, 200);
    const successorHistory = await prisma.projectTaskChange.findMany({ where: { taskId: successorId }, orderBy: { version: 'asc' } });
    assert.deepEqual(successorHistory.map(row => (row.snapshot as any).predecessorIds), [[predecessorId], [predecessorId]]);
    const concurrentA = await request('POST', `/${id}/tasks`, { ...taskInput, assigneeId: null, requestKey: '10000000-0000-4000-8000-000000000008' });
    const concurrentB = await request('POST', `/${id}/tasks`, { ...taskInput, assigneeId: null, requestKey: '10000000-0000-4000-8000-000000000009' });
    assert.equal(concurrentA.status, 200); assert.equal(concurrentB.status, 200);
    const simultaneous = await Promise.all([
      request('PATCH', `/${id}/tasks/${concurrentA.body.data.taskId}`, { version: 1, predecessorIds: [concurrentB.body.data.taskId], reason: 'Concurrent A' }),
      request('PATCH', `/${id}/tasks/${concurrentB.body.data.taskId}`, { version: 1, predecessorIds: [concurrentA.body.data.taskId], reason: 'Concurrent B' }),
    ]);
    assert.deepEqual(simultaneous.map(item => item.status).sort(), [200, 409]);
    const dependencyRows = await prisma.projectTaskDependency.findMany({ orderBy: [{ taskId: 'asc' }, { predecessorId: 'asc' }] });
    assert.equal((await request('GET', `/${id}/tasks`)).body.data.calendar, null);
    await assert.rejects(prisma.projectTask.update({ where: { id: oldProjectTask.body.data.taskId }, data: { calendarMode: 'WORKING_DAYS' } }), /work calendar required/);
    const calendarInput = { version: 0, workingWeekdays: [1, 2, 3, 4, 5], exceptions: [], reason: 'Synthetic working week' };
    assert.equal((await request('PUT', `/${id}/work-calendar`, calendarInput, false, true)).status, 403);
    assert.equal((await request('PUT', `/${id}/work-calendar`, calendarInput, true)).status, 404);
    assert.equal((await request('PUT', `/${id}/work-calendar`, calendarInput)).body.data.version, 1);
    assert.equal((await request('PUT', `/${id}/work-calendar`, calendarInput)).status, 409);
    const workingInput = { ...taskInput, calendarMode: 'WORKING_DAYS', calendarVersion: 1, startDate: '2026-10-23', endDate: '2026-10-23', requestKey: '10000000-0000-4000-8000-000000000010' };
    const workTask = await request('POST', `/${id}/tasks`, workingInput); assert.equal(workTask.status, 200); const workTaskId = workTask.body.data.taskId;
    assert.equal((await request('GET', `/${id}/tasks`)).body.data.tasks.find((row: any) => row.id === workTaskId).bufferUntil, '2026-10-27');
    const calendarUpdate = { ...calendarInput, version: 1, exceptions: [{ date: '2026-10-26', working: false, label: 'Synthetic closure' }] };
    assert.equal((await request('PUT', `/${id}/work-calendar`, calendarUpdate)).body.data.version, 2);
    const updatedWorkTask = (await request('GET', `/${id}/tasks`)).body.data.tasks.find((row: any) => row.id === workTaskId);
    assert.equal(updatedWorkTask.bufferUntil, '2026-10-28'); assert.equal(updatedWorkTask.endDate, '2026-10-23'); assert.equal(updatedWorkTask.version, 1);
    assert.equal((await request('GET', `/${id}/tasks`)).body.data.tasks.find((row: any) => row.id === taskId).bufferUntil, '2026-10-17');
    assert.equal((await request('POST', `/${id}/tasks`, workingInput)).body.data.taskId, workTaskId);
    assert.equal((await request('PATCH', `/${id}/tasks/${workTaskId}`, { version: 1, calendarVersion: 1, bufferDays: 3, reason: 'Stale calendar' })).status, 409);
    assert.equal((await request('GET', `/${id}/tasks`, undefined, false, true)).body.data.calendar.changes.length, 0);
    const calParallel = await Promise.all([
      request('PUT', `/${id}/work-calendar`, { ...calendarUpdate, version: 2, workingWeekdays: [1, 2, 3, 4, 5, 6] }),
      request('PUT', `/${id}/work-calendar`, { ...calendarUpdate, version: 2, workingWeekdays: [1, 2, 3, 4, 5, 7] }),
    ]); assert.deepEqual(calParallel.map(result => result.status).sort(), [200, 409]);
    const calendarHistory = await prisma.projectWorkCalendarChange.findMany({ where: { projectId: id }, orderBy: { version: 'asc' } }); assert.deepEqual(calendarHistory.map(row => row.version), [1, 2, 3]);
    const workTaskHistory = await prisma.projectTaskChange.findMany({ where: { taskId: workTaskId } }); assert.equal((workTaskHistory[0].snapshot as any).calendarVersion, 1); assert.equal((workTaskHistory[0].snapshot as any).bufferUntil, '2026-10-27');
    await assert.rejects(client.query(`UPDATE "ProjectWorkCalendarChange" SET "reason"='tamper' WHERE "projectId"=$1`, [id]), /history is immutable/);
    await assert.rejects(client.query(`DELETE FROM "ProjectWorkCalendarChange" WHERE "projectId"=$1`, [id]), /history is immutable/);
    await assert.rejects(prisma.projectWorkCalendar.create({ data: { projectId: 'legacy', organizationId: 'org-a', workingWeekdays: [], exceptions: [] } }));
    await assert.rejects(prisma.projectWorkCalendar.create({ data: { projectId: 'legacy', organizationId: 'org-a', workingWeekdays: [1], exceptions: [{ date: '2026-02-30', working: false, label: 'Impossible date' }] } }));
    await assert.rejects(prisma.projectWorkCalendar.create({ data: { projectId: 'legacy', organizationId: 'org-b', workingWeekdays: [1], exceptions: [] } }));
    const nextProject = await request('POST', '', { ...input, name: 'Other capacity project', startDate: '2027-03-01', endDate: '2027-03-31' }); assert.equal(nextProject.status, 201); const otherProjectId = nextProject.body.data.id;
    assert.equal((await request('PUT', `/${otherProjectId}/team/${userId}`, { version: null, active: true })).status, 200);
    const effortInput = { ...taskInput, startDate: '2027-03-01', endDate: '2027-03-01', plannedMinutes: 600, calendarMode: 'WORKING_DAYS', calendarVersion: 3, requestKey: '10000000-0000-4000-8000-000000000011' };
    const effortTask = await request('POST', `/${id}/tasks`, effortInput); assert.equal(effortTask.status, 200); const effortTaskId = effortTask.body.data.taskId;
    const { calendarVersion: _capacityCalendarVersion, ...otherEffortInput } = effortInput;
    assert.equal((await request('POST', `/${otherProjectId}/tasks`, { ...otherEffortInput, calendarMode: 'CALENDAR_DAYS', plannedMinutes: 240, requestKey: '10000000-0000-4000-8000-000000000012' })).status, 200);
    assert.equal((await request('POST', `/${id}/tasks`, { ...effortInput, plannedMinutes: null, startDate: '2027-03-02', endDate: '2027-03-02', requestKey: '10000000-0000-4000-8000-000000000013' })).status, 200);
    assert.equal((await request('POST', `/${id}/tasks`, { ...effortInput, assigneeId: null, requestKey: '10000000-0000-4000-8000-000000000014' })).status, 200);
    const capacityPath = `/${id}/capacity?start=2027-03-01&days=14`, capacityWritePath = `/${id}/capacity/${userId}`;
    const capacityInput = { version: 0, weeklyMinutes: [480, 480, 480, 480, 480, 0, 0], exceptions: [{ date: '2027-03-01', minutes: 420 }], reason: 'Synthetic global budget' };
    assert.equal((await request('GET', capacityPath)).body.data.members[0].availableMinutes, null);
    assert.equal((await request('PUT', capacityWritePath, capacityInput, false, true)).status, 403);
    assert.equal((await request('PUT', capacityWritePath, capacityInput, true)).status, 404);
    assert.equal((await request('PUT', capacityWritePath, capacityInput)).body.data.version, 1);
    assert.equal((await request('PUT', capacityWritePath, capacityInput)).status, 409);
    const capacityReport = (await request('GET', capacityPath)).body.data, capacityRow = capacityReport.members.find((row: any) => row.userId === userId);
    assert.equal(capacityRow.plannedMinutes, 840); assert.equal(capacityRow.projectMinutes, 600); assert.equal(capacityRow.overloadMinutes, 420); assert.equal(capacityRow.availableMinutes, 4740); assert.equal(capacityRow.missingPlans, 1); assert.equal(capacityRow.complete, false); assert.equal(capacityReport.unassignedTasks, 1);
    const ownCapacity = (await request('GET', capacityPath, undefined, false, true)).body.data; assert.equal(ownCapacity.scope, 'SELF'); assert.deepEqual(ownCapacity.members.map((row: any) => row.userId), [userId]); assert.deepEqual(ownCapacity.members[0].profile.changes, []); assert.equal(ownCapacity.unassignedTasks, null);
    assert.equal((await request('POST', `/${otherProjectId}/archive`, {})).status, 200); assert.equal((await request('GET', capacityPath)).body.data.members[0].plannedMinutes, 600);
    assert.equal((await request('POST', `/${otherProjectId}/restore`, {})).status, 200); assert.equal((await request('GET', capacityPath)).body.data.members[0].plannedMinutes, 840);
    for (const [status, employeeId] of [['APPROVED', managerId], ['PENDING', userId], ['CANCELLED', userId]] as const) await prisma.projectLaborEntry.create({ data: {
      organizationId: 'org-a', projectId: otherProjectId, employeeId, employeeName: 'Synthetic hours', workDate: new Date('2026-10-12'), minutes: 60,
      activity: 'Synthetic project evidence, no task matching', status, requestKey: `hours-comparison-${status}`, createdBy: managerId,
      ...(status === 'APPROVED' ? { hourlyCostRate: '25.00', laborCost: '25.00', currency: 'EUR', approvedBy: managerId, approvedAt: new Date() } : {}),
      ...(status === 'CANCELLED' ? { cancelledBy: managerId, cancelledAt: new Date(), cancellationReason: 'Synthetic cancellation' } : {}),
    } });
    const hoursReport = (await request('GET', `/${otherProjectId}/hours-comparison`)).body.data;
    assert.equal(hoursReport.schemaVersion, 1); assert.equal(hoursReport.plan.budgetMinutes, 240); assert.equal(hoursReport.actual.approved.minutes, 60); assert.equal(hoursReport.actual.pending.minutes, 60);
    assert.deepEqual(hoursReport.comparison, { deltaMinutes: -180, remainingMinutes: 180, consumedBasisPoints: 2500 });
    assert.deepEqual(hoursReport.months, [{ month: '2026-10', approvedMinutes: 60, pendingMinutes: 60, approvedEntries: 1, pendingEntries: 1 }]);
    const hoursSelf = (await request('GET', `/${otherProjectId}/hours-comparison`, undefined, false, true)).body.data;
    assert.equal(hoursSelf.scope, 'SELF'); assert.equal(hoursSelf.plan.budgetMinutes, 240); assert.equal(hoursSelf.actual.approved.minutes, 0); assert.equal(hoursSelf.actual.pending.minutes, 60);
    assert.equal((await request('POST', `/${otherProjectId}/archive`, {})).status, 200);
    assert.deepEqual((await request('GET', `/${otherProjectId}/hours-comparison`)).body.data.plan, hoursReport.plan);
    assert.equal((await request('POST', `/${otherProjectId}/restore`, {})).status, 200);
    const linkedTask = await prisma.projectTask.findFirstOrThrow({ where: { projectId: otherProjectId } });
    const linkedDraft = { taskId: linkedTask.id, workDate: '2026-10-12', minutes: 45, activity: 'Explicit task evidence', requestKey: 'explicit-labor-link' };
    const linked = await request('POST', `/${otherProjectId}/labor`, linkedDraft, false, true); assert.equal(linked.status, 201);
    const linkedEntryId = linked.body.data.id;
    assert.equal((await request('POST', `/${otherProjectId}/labor`, linkedDraft, false, true)).body.data.id, linkedEntryId);
    assert.equal((await request('POST', `/${otherProjectId}/labor`, { ...linkedDraft, taskId: effortTaskId }, false, true)).status, 409);
    assert.equal((await prisma.projectLaborEntry.findUniqueOrThrow({ where: { id: linkedEntryId } })).taskId, linkedTask.id);
    assert.equal((await request('GET', `/${otherProjectId}/task-hours`)).body.data.tasks[0].actual.pending.minutes, 45);
    assert.equal((await request('PATCH', `/${otherProjectId}/tasks/${linkedTask.id}`, { version: 1, assigneeId: null, reason: 'Synthetic reassignment' })).status, 200);
    const outside = (await request('GET', `/${otherProjectId}/task-hours`, undefined, false, true)).body.data;
    assert.equal(outside.outsideView.pending.minutes, 45); assert.equal(outside.unassigned.pending.minutes, 60); assert.equal(outside.tasks.length, 0); assert(!JSON.stringify(outside).includes(linkedTask.id));
    assert.equal((await request('POST', `/${otherProjectId}/labor`, { ...linkedDraft, requestKey: 'reassigned-denied' }, false, true)).status, 409);
    assert.equal((await request('PATCH', `/${otherProjectId}/tasks/${linkedTask.id}`, { version: 2, assigneeId: userId, reason: 'Restore assignment' })).status, 200);
    const approvedLinked = await request('POST', `/${otherProjectId}/labor/${linkedEntryId}/approve`, { expectedVersion: 1, hourlyCostRate: '35.50', currency: 'EUR' });
    assert.equal(approvedLinked.status, 200); assert.equal(approvedLinked.body.data.taskId, linkedTask.id); assert.equal(approvedLinked.body.data.laborCost, '26.63');
    await assert.rejects(client.query(`UPDATE "ProjectLaborEntry" SET "taskId"=NULL, "version"="version"+1 WHERE "id"=$1`, [linkedEntryId]), /source is immutable/);
    await assert.rejects(prisma.projectLaborEntry.create({ data: { organizationId: 'org-a', projectId: otherProjectId, taskId: effortTaskId, employeeId: userId, employeeName: 'Synthetic', workDate: new Date('2026-10-12'), minutes: 1, activity: 'Wrong project', requestKey: 'wrong-project-task', createdBy: managerId } }));
    await assert.rejects(prisma.projectTask.delete({ where: { id: linkedTask.id } }));
    const cancelledLinked = await request('POST', `/${otherProjectId}/labor/${linkedEntryId}/cancel`, { expectedVersion: 2, reason: 'Synthetic correction' }); assert.equal(cancelledLinked.status, 200); assert.equal(cancelledLinked.body.data.taskId, linkedTask.id);
    const linkedFinal = (await request('GET', `/${otherProjectId}/task-hours`)).body.data;
    assert.equal(linkedFinal.tasks[0].actual.approved.minutes, 0); assert.equal(linkedFinal.tasks[0].actual.cancelled.minutes, 45); assert.equal(linkedFinal.unassigned.approved.minutes, 60);
    const linkedSnapshot = await prisma.projectLaborEntry.findUniqueOrThrow({ where: { id: linkedEntryId } });
    const concurrentLabor = await Promise.all([
      request('POST', `/${otherProjectId}/labor`, { ...linkedDraft, requestKey: 'parallel-linked-labor', minutes: 1 }, false, true),
      request('POST', `/${otherProjectId}/labor`, { ...linkedDraft, requestKey: 'parallel-linked-labor', minutes: 1 }, false, true),
    ]);
    assert.deepEqual(concurrentLabor.map(row => row.status).sort(), [200, 201]); assert.equal(concurrentLabor[0].body.data.id, concurrentLabor[1].body.data.id);
    assert.equal((await request('POST', `/${otherProjectId}/labor/${concurrentLabor[0].body.data.id}/cancel`, { expectedVersion: 1, reason: 'Parallel replay test completed' })).status, 200);
    const personal = (await request('GET', `/${otherProjectId}/my-labor`, undefined, false, true)).body.data;
    assert.equal(personal.source, 'central_personal_labor'); assert.equal(personal.viewerId, 'actor-user'); assert.equal(personal.employeeId, userId); assert.equal(personal.canCreate, true);
    assert(personal.entries.every((row: any) => row.employeeId === userId));
    assert(!JSON.stringify(personal).match(/laborCost|hourlyCostRate|currency|createdBy|taskId/));
    assert.equal(personal.entries.find((row: any) => row.id === linkedEntryId).ownRequestKey, linkedDraft.requestKey);
    assert(personal.entries.some((row: any) => row.ownRequestKey === null));
    assert.equal((await request('GET', `/${otherProjectId}/my-labor`)).status, 403);
    assert.equal((await request('GET', `/${otherProjectId}/my-labor`, undefined, true, true)).status, 404);
    assert.equal((await request('GET', `/${otherProjectId}/my-labor?employeeId=other`, undefined, false, true)).status, 400);
    const ownDraft = { workDate: '2026-10-12', minutes: 15, activity: 'Own time without task', taskId: null, requestKey: 'personal-own-key' };
    const ownEntry = await request('POST', `/${otherProjectId}/labor`, ownDraft, false, true); assert.equal(ownEntry.status, 201);
    assert.equal((await request('POST', `/${otherProjectId}/labor/${ownEntry.body.data.id}/approve`, { expectedVersion: 1, hourlyCostRate: '25.00', currency: 'EUR' }, false, true)).status, 403);
    assert.equal((await request('PUT', `/${otherProjectId}/team/${userId}`, { version: 1, active: false })).status, 200);
    const noMembership = (await request('GET', `/${otherProjectId}/my-labor`, undefined, false, true)).body.data;
    assert.equal(noMembership.canCreate, false); assert.deepEqual(noMembership.tasks, []); assert(noMembership.entries.some((row: any) => row.id === ownEntry.body.data.id));
    assert.equal((await request('POST', `/${otherProjectId}/labor`, { ...ownDraft, requestKey: 'personal-new-denied' }, false, true)).status, 409);
    assert.equal((await request('POST', `/${otherProjectId}/labor`, ownDraft, false, true)).body.data.id, ownEntry.body.data.id);
    assert.equal((await request('POST', `/${otherProjectId}/labor/${ownEntry.body.data.id}/cancel`, { expectedVersion: 1, reason: 'Own correction after removal' }, false, true)).status, 200);
    const ownCancelled = (await request('GET', `/${otherProjectId}/my-labor`, undefined, false, true)).body.data.entries.find((row: any) => row.id === ownEntry.body.data.id);
    assert.equal(ownCancelled.status, 'CANCELLED'); assert.equal(ownCancelled.canCancel, false); assert.equal(ownCancelled.ownRequestKey, ownDraft.requestKey);
    assert.equal((await request('PUT', `/${otherProjectId}/team/${userId}`, { version: 2, active: true })).status, 200);
    assert.equal((await request('POST', `/${otherProjectId}/archive`, {})).status, 200);
    assert.equal((await request('GET', `/${otherProjectId}/my-labor`, undefined, false, true)).body.data.canCreate, false);
    assert.equal((await request('POST', `/${otherProjectId}/labor`, ownDraft, false, true)).body.data.id, ownEntry.body.data.id);
    assert.equal((await request('POST', `/${otherProjectId}/restore`, {})).status, 200);
    const capacityConcurrent = await Promise.all([
      request('PUT', capacityWritePath, { ...capacityInput, version: 1, weeklyMinutes: [300, 480, 480, 480, 480, 0, 0] }),
      request('PUT', capacityWritePath, { ...capacityInput, version: 1, weeklyMinutes: [360, 480, 480, 480, 480, 0, 0] }),
    ]); assert.deepEqual(capacityConcurrent.map(result => result.status).sort(), [200, 409]);
    const capacityHistory = await prisma.userWorkCapacityChange.findMany({ where: { userId }, orderBy: { version: 'asc' } }); assert.deepEqual(capacityHistory.map(row => row.version), [1, 2]);
    const effortHistory = await prisma.projectTaskChange.findMany({ where: { taskId: effortTaskId } }); assert.equal((effortHistory[0].snapshot as any).plannedMinutes, 600);
    await assert.rejects(client.query(`UPDATE "UserWorkCapacityChange" SET "reason"='tamper' WHERE "userId"=$1`, [userId]), /history is immutable/);
    await assert.rejects(client.query(`DELETE FROM "UserWorkCapacityChange" WHERE "userId"=$1`, [userId]), /history is immutable/);
    await assert.rejects(prisma.userWorkCapacity.create({ data: { organizationId: 'org-a', userId: managerId, weeklyMinutes: [480], exceptions: [] } }));
    await assert.rejects(prisma.userWorkCapacity.create({ data: { organizationId: 'org-a', userId: identities.get('actor-b')!, weeklyMinutes: [0, 0, 0, 0, 0, 0, 0], exceptions: [] } }));
    await assert.rejects(prisma.projectTask.update({ where: { id: effortTaskId }, data: { plannedMinutes: -1 } }));
    const beforeArchiveStats = (await request('GET', `/${id}/stats`)).body.data;
    const recordBeforeArchive = await prisma.project.findUniqueOrThrow({ where: { id } });
    assert.equal((await request('POST', `/${id}/archive`, {}, false, true)).status, 403);
    assert.equal((await request('POST', `/${id}/archive`, {}, true)).status, 404);
    const archived = await request('POST', `/${id}/archive`, {}); assert.equal(archived.status, 200); assert.ok(archived.body.data.archivedAt);
    assert.equal(archived.body.data.status, 'on-hold');
    assert.equal((await request('POST', `/${id}/archive`, {})).body.data.archivedAt, archived.body.data.archivedAt);
    assert.equal((await request('GET', '?status=on-hold')).body.data.length, 0);
    assert.equal((await request('GET', '?archive=only')).body.data[0].id, id);
    assert.deepEqual((await request('GET', `/${id}/stats`)).body.data, beforeArchiveStats);
    assert.equal((await request('GET', `/${id}/team`)).body.data.canManage, false);
    assert.equal((await request('PUT', teamPath, { version: 3, active: false })).status, 409);
    assert.equal((await request('GET', `/${id}/tasks`)).body.data.canPlan, false);
    assert.equal((await request('PUT', `/${id}/work-calendar`, { ...calendarInput, version: 3 })).status, 409);
    assert.equal((await request('PUT', capacityWritePath, { ...capacityInput, version: 2 })).status, 409);
    assert.equal((await request('POST', `/${id}/labor`, { employeeId: userId, taskId: effortTaskId, workDate: '2026-10-12', minutes: 1, activity: 'Archived entry denied', requestKey: 'archived-labor-denied' })).status, 409);
    assert.equal((await request('PATCH', `/${id}/tasks/${taskId}`, { version: 2, status: 'TODO', reason: 'Archived' })).status, 409);
    assert.equal((await request('POST', `/${id}/restore`, {})).body.data.archivedAt, null);
    await request('POST', `/${id}/restore`, {});
    const recordAfterRestore = await prisma.project.findUniqueOrThrow({ where: { id } });
    assert.deepEqual({ ...recordAfterRestore, updatedAt: recordBeforeArchive.updatedAt }, recordBeforeArchive);
    assert.equal((await request('GET', '?status=on-hold')).body.data[0].id, id);
    const historyBefore = (await client.query(`SELECT "migration_name", "checksum", "finished_at" FROM "_prisma_migrations" ORDER BY "migration_name"`)).rows;
    deploy(join(backend, 'prisma/schema.prisma'));
    assert.deepEqual((await client.query(`SELECT "migration_name", "checksum", "finished_at" FROM "_prisma_migrations" ORDER BY "migration_name"`)).rows, historyBefore);
    assert.equal(historyBefore.filter(row => row.migration_name === migration).length, 1);
    assert.equal(historyBefore.filter(row => row.migration_name === archiveMigration).length, 1);
    assert.equal(historyBefore.filter(row => row.migration_name === teamMigration).length, 1);
    assert.equal(historyBefore.filter(row => row.migration_name === tasksMigration).length, 1);
    assert.equal(historyBefore.filter(row => row.migration_name === dependenciesMigration).length, 1);
    assert.equal(historyBefore.filter(row => row.migration_name === calendarMigration).length, 1);
    assert.equal(historyBefore.filter(row => row.migration_name === capacityMigration).length, 1);
    assert.equal(historyBefore.filter(row => row.migration_name === laborTaskMigration).length, 1);
    assert.deepEqual((await client.query(`SELECT to_jsonb(e) - 'taskId' AS row FROM "ProjectLaborEntry" e WHERE "id"='historical-labor'`)).rows[0].row, laborBefore);
    assert.deepEqual(await prisma.projectLaborEntry.findUniqueOrThrow({ where: { id: linkedEntryId } }), linkedSnapshot);
    assert.deepEqual(await prisma.userWorkCapacityChange.findMany({ where: { userId }, orderBy: { version: 'asc' } }), capacityHistory);
    assert.deepEqual(await prisma.projectTaskChange.findMany({ where: { taskId: effortTaskId } }), effortHistory);
    assert.deepEqual(await prisma.projectWorkCalendarChange.findMany({ where: { projectId: id }, orderBy: { version: 'asc' } }), calendarHistory);
    assert.deepEqual(await prisma.projectTaskChange.findMany({ where: { taskId: workTaskId } }), workTaskHistory);
    assert.deepEqual(await prisma.projectTaskDependency.findMany({ orderBy: [{ taskId: 'asc' }, { predecessorId: 'asc' }] }), dependencyRows);
    assert.deepEqual(await prisma.projectTaskChange.findMany({ where: { taskId: successorId }, orderBy: { version: 'asc' } }), successorHistory);
    assert.deepEqual(await prisma.projectTaskChange.findMany({ where: { taskId }, orderBy: { version: 'asc' } }), taskHistory);
    assert.deepEqual(await prisma.projectTeamChange.findMany({ where: { membershipId: membership.id }, orderBy: { version: 'asc' } }), teamHistory);
    assert.deepEqual((await client.query(`SELECT to_jsonb(p) - 'description' - 'address' - 'archivedAt' AS row FROM "Project" p WHERE "id"='legacy'`)).rows[0].row, before);
    assert.equal((await request('GET', `/${id}`)).body.data.address, '');
    console.log('[project-details-db] OK: old data preserved, additive upgrades/repeat deploy, cost-free personal entries/own cancellation/membership/archive/replay guards, immutable labor-task links/FKs/approval/concurrent replay/SELF privacy, hours/capacity/calendar/graph verified. Synthetic isolated data only; no JWT/browser acceptance.');
  } finally {
    if (listening) { server.closeAllConnections(); await new Promise<void>((resolveClose, reject) => server.close(error => error ? reject(error) : resolveClose())); }
    await prisma?.$disconnect(); if (connected) await client.end();
    assertOwned(); assert.equal(await realpath(temporary), temporary);
    if (existsSync(join(data, 'postmaster.pid'))) run(pgctl, ['-D', data, '-m', 'fast', '-w', 'stop'], process.env, false);
    await rm(temporary, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    console.log('[project-details-db] Run-owned temporary cluster and synthetic fixtures removed; application databases untouched.');
  }
}
void main().catch(error => { console.error(error instanceof Error ? error.stack : String(error)); process.exitCode = 1; });
