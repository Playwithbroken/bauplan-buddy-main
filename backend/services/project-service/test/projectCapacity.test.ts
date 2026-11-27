import assert from 'node:assert/strict';
import test, { mock } from 'node:test';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import express, { type Response } from 'express';
import type { Prisma, PrismaClient } from '@bauplan/database';
import { organizationContext, type OrganizationRequest, type ProjectRole } from '../src/middleware/organization';
import { createProjectCapacityRouter } from '../src/routes/projectCapacity';
import { capacityBody, capacityDays, capacityLoad, capacityPlan, capacityWindow } from '../src/domain/projectCapacity';
import { companyWeekPlan, companyWeekWindow } from '../src/domain/companyWeekPlan';
import { absencePeriod, savePlanningAbsences } from '../src/domain/planningAbsence';
import { companyCapacityPreview, companyPreviewWindow } from '../src/domain/companyCapacityPreview';
import { planningCalendar, planningClosedDays } from '../src/domain/companyPlanningCalendar';
import { taskCapacityQuery } from '../src/domain/taskCapacityPreview';
import { defaultOfferTeams, defaultPlanningTeams, planningTeamSettings } from '../src/domain/companyPlanningTeams';

const plan = { weeklyMinutes: [480, 480, 480, 480, 480, 0, 0], exceptions: [{ date: '2026-10-19', minutes: 420 }] };
const loadTask = (patch: Record<string, unknown> = {}) => ({ projectId: 'p1', assigneeId: 'u1', startDate: new Date('2026-10-19'), endDate: new Date('2026-10-19'), plannedMinutes: 600, calendarMode: 'CALENDAR_DAYS', project: { workCalendar: null }, ...patch });
test('firm team settings retain base IDs and reject duplicate, reserved and invalid names', () => {
  const office = { id: 'TEAM_10000000-0000-4000-8000-000000000001', name: ' Büro  Nord ' };
  const teams = [...defaultPlanningTeams, office];
  assert.equal(planningTeamSettings({ version: 0, teams }).teams[3].name, 'Büro Nord');
  const offerTeams = { ...defaultOfferTeams, CONSTRUCTION: office.id, WORKSHOP: office.id };
  assert.deepEqual(planningTeamSettings({ version: 0, teams, offerTeams }).offerTeams, offerTeams);
  assert.throws(() => planningTeamSettings({ version: 0, teams, offerTeams: { ...offerTeams, ASSEMBLY: 'TEAM_10000000-0000-4000-8000-000000000002' } }));
  assert.throws(() => planningTeamSettings({ version: 0, teams, offerTeams: { WORKSHOP: office.id } }));
  assert.throws(() => planningTeamSettings({ version: 0, teams: teams.slice(1) }));
  for (const name of ['werkstatt', 'Ohne Team', 'Firma gesamt', '', 'Büro\nNord']) {
    assert.throws(() => planningTeamSettings({ version: 0, teams: [...defaultPlanningTeams, { ...office, name }] }));
  }
});
test('task preview validates exact dates, bounded range and saved task and calendar revisions', () => {
  const query = { start: '2046-12-31', end: '2047-01-01', assigneeId: 'u1', minutes: '301', version: '3', calendarMode: 'CALENDAR_DAYS' };
  assert.deepEqual(taskCapacityQuery(query).window.dates, ['2046-12-31', '2047-01-01']);
  for (const patch of [{ organizationId: 'other' }, { minutes: '0.5' }, { end: '2047-03-01' }, { version: ['3', '4'] },
    { calendarVersion: '1' }, { calendarMode: 'WORKING_DAYS' }, { assigneeId: 'invalid/name' }, { compareTeam: 'true' },
    { compareTeam: ['1', '1'] }]) assert.throws(() => taskCapacityQuery({ ...query, ...patch }));
  assert.equal(taskCapacityQuery({ ...query, calendarMode: 'WORKING_DAYS', calendarVersion: '5' }).calendarVersion, 5);
  assert.equal(taskCapacityQuery({ ...query, compareTeam: '1' }).compareTeam, true);
  assert.equal(taskCapacityQuery({ ...query, searchDates: '1' }).searchDates, true);
  assert.throws(() => taskCapacityQuery({ ...query, searchDates: '1', compareTeam: '1' }));
});
test('company week plan includes idle staff, all project loads and unknown or removed assignments', async () => {
  const organizationId = 'firm-a';
  const tasks = [
    loadTask({ id: 't1', title: 'Montage', assignee: { removedAt: null }, section: { name: 'Ost' }, project: { name: 'Projekt 13', workCalendar: null } }),
    loadTask({ id: 't2', title: 'Werkstatt', projectId: 'p2', plannedMinutes: null, assignee: { removedAt: null }, project: { name: 'Projekt 2', workCalendar: null } }),
    loadTask({ id: 't3', title: 'Aufmaß', plannedMinutes: 90, assignee: { removedAt: new Date('2026-10-18') }, project: { name: 'Projekt 13', workCalendar: null } }),
  ];
  const tx = {
    user: { findMany: async (options: { where: { organizationId: string } }) => {
      assert.equal(options.where.organizationId, organizationId);
      return [{ id: 'u1', firstName: 'Anna', lastName: 'Muster', planningTeam: 'ASSEMBLY' }, { id: 'u2', firstName: 'Ben', lastName: 'Muster', planningTeam: null }];
    } },
    projectTask: { findMany: async (options: { where: { organizationId: string } }) => { assert.equal(options.where.organizationId, organizationId); return tasks; } },
    userWorkCapacity: { findMany: async (options: { where: { organizationId: string } }) => { assert.equal(options.where.organizationId, organizationId); return [{ userId: 'u1', ...plan }]; } },
    planningAbsence: { findMany: async (options: { where: { organizationId: string } }) => {
      assert.equal(options.where.organizationId, organizationId);
      return [{ userId: 'u2', date: new Date('2026-10-20'), kind: 'VACATION' }];
    } },
  } as unknown as Parameters<typeof companyWeekPlan>[0];
  const week = companyWeekWindow({ start: '2026-10-19' });
  assert.throws(() => companyWeekWindow({ start: '2026-10-20' }));
  assert.throws(() => companyWeekWindow({ start: '2026-10-19', organizationId: 'foreign' }));
  const report = await companyWeekPlan(tx, organizationId, week);
  assert.equal(report.end, '2026-10-25');
  assert.deepEqual(report.rows.map(row => row.team), ['ASSEMBLY', null]);
  assert.equal(report.unassigned?.team, null);
  assert.equal(report.rows[0].missingPlans, 1);
  assert.deepEqual(report.rows[0].daily[0], { date: '2026-10-19', availableMinutes: 420, plannedMinutes: 600, overloadMinutes: 180, reducedCapacity: true, tasks: [
    { id: 't1', title: 'Montage', projectId: 'p1', project: 'Projekt 13', section: 'Ost', minutes: 600 },
    { id: 't2', title: 'Werkstatt', projectId: 'p2', project: 'Projekt 2', section: null, minutes: null },
  ] });
  assert.equal(report.rows[1].daily[0].availableMinutes, null);
  assert.equal(report.rows[1].daily[1].absence, 'VACATION');
  assert.equal(report.rows[1].daily[1].availableMinutes, 0);
  assert.equal(report.unassigned?.daily[0].tasks[0].id, 't3');
  assert.equal(report.unassigned?.daily[0].plannedMinutes, 90);
});
test('planning absences include both dates, preserve assigned load and reject overlapping kinds', async () => {
  const dates = ['2026-10-19', '2026-10-20'];
  const scope = { organizationId: 'firm-a', userId: 'u1' };
  const stored: Array<typeof scope & { date: Date; kind: 'VACATION' | 'SICKNESS' }> = [];
  const tx = { planningAbsence: {
    findMany: async () => stored,
    createMany: async ({ data }: { data: typeof stored }) => { stored.push(...data); },
  } } as unknown as Parameters<typeof savePlanningAbsences>[0];
  const period = absencePeriod({ start: dates[0], end: dates[1], kind: 'SICKNESS' });
  await savePlanningAbsences(tx, scope, period);
  await savePlanningAbsences(tx, scope, period);
  assert.deepEqual(stored, dates.map(date => ({ ...scope, date: new Date(date), kind: 'SICKNESS' })));
  await assert.rejects(savePlanningAbsences(tx, scope, { ...period, kind: 'VACATION' }), /planning_absence_overlap/);
  assert.throws(() => absencePeriod({ start: dates[1], end: dates[0], kind: 'VACATION' }));
  const load = capacityLoad([loadTask()], dates, 'p1').get('u1');
  const [first] = capacityDays(dates, null, true, load, new Map([[dates[0], 'SICKNESS']]));
  assert.equal(first.absent, true);
  assert.equal(first.availableMinutes, 0);
  assert.equal(first.plannedMinutes, 600);
  assert.equal(first.overloadMinutes, 600);
});
test('capacity plans are exact seven-day budgets with bounded, unique date overrides and strict write context', () => {
  assert.deepEqual(capacityPlan(plan), plan);
  for (const patch of [{ weeklyMinutes: [] }, { weeklyMinutes: [1, 2, 3, 4, 5, 6] }, { weeklyMinutes: [0, 0, 0, 0, 0, 0, 1441] }, { weeklyMinutes: [0, 0, 0, 0, 0, 0, 1.5] },
    { exceptions: [{ date: '2026-02-30', minutes: 0 }] }, { exceptions: [plan.exceptions[0], plan.exceptions[0]] }, { exceptions: [{ date: '2026-10-19', minutes: -1 }] }]) assert.throws(() => capacityPlan({ ...plan, ...patch }));
  assert.throws(() => capacityBody({ ...plan, version: 0, reason: 'Save', organizationId: 'other' })); assert.throws(() => capacityBody({ ...plan, version: -1, reason: 'Save' }));
  assert.throws(() => capacityWindow({ days: '365' })); assert.throws(() => capacityWindow({ start: '9999-12-31', days: '14' })); assert.throws(() => capacityWindow({ scope: 'PROJECT' }));
});
test('whole-minute distribution preserves totals and window slices; buffers do not add labor and workdays skip DST weekends', () => {
  const calendar = { workingWeekdays: [1, 2, 3, 4, 5], exceptions: [] };
  const task = loadTask({ startDate: new Date('2026-10-23'), endDate: new Date('2026-10-27'), plannedMinutes: 10, calendarMode: 'WORKING_DAYS', project: { workCalendar: calendar } });
  const dates = ['2026-10-23', '2026-10-24', '2026-10-25', '2026-10-26', '2026-10-27'];
  const load = capacityLoad([task], dates, 'p1').get('u1')!;
  assert.deepEqual(dates.map(date => load.daily.get(date)?.plannedMinutes ?? 0), [4, 0, 0, 3, 3]);
  assert.equal(capacityLoad([task], ['2026-10-26', '2026-10-27'], 'p1').get('u1')!.daily.get('2026-10-26')!.plannedMinutes, 3);
  assert.equal([...load.daily.values()].reduce((sum, value) => sum + value.plannedMinutes, 0), 10);
  const overrides = { ...calendar, exceptions: [{ date: '2026-10-24', working: true, label: 'Extra work' }, { date: '2026-10-26', working: false, label: 'Closed' }] };
  const changed = capacityLoad([{ ...task, project: { workCalendar: overrides } }], dates, 'p1').get('u1')!;
  assert.deepEqual(dates.map(date => changed.daily.get(date)?.plannedMinutes ?? 0), [4, 3, 0, 0, 3]);
});
test('unknown effort/capacity is not zero; no eligible workday leaves explicit unallocated load', () => {
  const dates = ['2026-10-24'];
  const calendar = { workingWeekdays: [1, 2, 3, 4, 5], exceptions: [] };
  const load = capacityLoad([loadTask({ plannedMinutes: null }), loadTask({ startDate: new Date(dates[0]), endDate: new Date(dates[0]), calendarMode: 'WORKING_DAYS', project: { workCalendar: calendar } })], dates, 'p1').get('u1')!;
  assert.equal(load.missingPlans, 1); assert.equal(load.unallocatedMinutes, 600); assert.equal(load.unallocatedTasks, 1);
  assert.equal(capacityDays(dates, null, true, load)[0].availableMinutes, null); assert.equal(capacityDays(dates, plan, false, load)[0].availableMinutes, null);
  assert.equal(capacityDays(dates, plan, true, load)[0].availableMinutes, 0);
  assert.throws(() => capacityLoad([loadTask({ calendarMode: 'WORKING_DAYS' })], dates, 'p1'));
});
test('daily overload sums across all company projects and cannot be cancelled out by spare capacity on another day', () => {
  const dates = ['2026-10-19', '2026-10-20'];
  const load = capacityLoad([loadTask(), loadTask({ projectId: 'p2', plannedMinutes: 240 })], dates, 'p1').get('u1')!;
  const daily = capacityDays(dates, plan, true, load);
  assert.equal(daily[0].plannedMinutes, 840); assert.equal(daily[0].projectMinutes, 600); assert.equal(daily[0].overloadMinutes, 420); assert.equal(daily[1].overloadMinutes, 0);
});

test('planning calendar applies recurring holidays by country and region and accepts future company holidays', () => {
  const periods = [{ start: '2026-12-21', end: '2027-01-03', kind: 'COMPANY_VACATION', label: 'Winterpause' }];
  const input = { version: 0, country: 'DE', region: 'NI', periods };
  const calendar = planningCalendar(input);
  const dates = ['2026-06-04', '2026-12-21', '2026-12-25', '2027-01-01', '2027-01-03', '2027-01-04', '2027-03-29', '2046-10-03'];
  const closed = planningClosedDays(calendar, dates);
  assert.equal(closed.has(dates[0]), false);
  assert.deepEqual(closed.get(dates[2]), ['Erster Weihnachtsfeiertag', 'Betriebsferien · Winterpause']);
  assert.deepEqual(closed.get(dates[3]), ['Neujahr', 'Betriebsferien · Winterpause']);
  assert.equal(closed.has(dates[4]), true);
  assert.equal(closed.has(dates[5]), false);
  assert.deepEqual(closed.get(dates[6]), ['Ostermontag']);
  assert.deepEqual(closed.get(dates[7]), ['Tag der Deutschen Einheit']);
  assert.deepEqual(planningClosedDays(planningCalendar({ ...input, region: 'NW' }), dates).get(dates[0]), ['Fronleichnam']);
  assert.deepEqual(planningClosedDays(planningCalendar({ ...input, region: 'SN' }), ['2026-11-18', '2028-11-22']).size, 2);
  assert.deepEqual(planningClosedDays(planningCalendar({ ...input, country: 'AT', region: null }), ['2026-10-26']).get('2026-10-26'), ['Nationalfeiertag']);
  assert.throws(() => planningCalendar({ ...input, region: 'invalid' }));
  assert.throws(() => planningCalendar({ ...input, periods: [{ ...periods[0], end: '2027-12-22' }] }));
});

test('capacity preview keeps fixed load, weighted offers, missing hours and closure conflicts distinct', async () => {
  const organizationId = 'firm-a', window = companyPreviewWindow({ start: '2026-12-21', weeks: '4' });
  const dateTask = (id: string, day: string, minutes: number | null, assigneeId: string | null) => loadTask({ id, plannedMinutes: minutes, assigneeId,
    assignee: assigneeId ? { removedAt: null } : null, startDate: new Date(day), endDate: new Date(day) });
  const tx = {
    user: { findMany: async () => [{ id: 'u1', planningTeam: 'WORKSHOP' }, { id: 'u2', planningTeam: null }] },
    userWorkCapacity: { findMany: async () => [{ userId: 'u1', ...plan }] },
    planningAbsence: { findMany: async () => [{ userId: 'u1', date: new Date('2026-12-22'), kind: 'VACATION' }] },
    projectTask: { findMany: async () => [dateTask('t1', '2026-12-21', 600, 'u1'), dateTask('t2', '2026-12-24', 180, 'u1'),
      dateTask('t3', '2026-12-21', 60, null), dateTask('t4', '2026-12-21', null, 'u2')] },
    project: { count: async () => 2 },
    quote: {
      findMany: async ({ where }: { where: Prisma.QuoteWhereInput }) => {
        assert.equal(where.organizationId, organizationId);
        assert.equal(where.status, 'SENT');
        assert.equal(where.nextRevision, null);
        assert.deepEqual(where.projects, { none: {} });
        return [{ pipelineForecast: { executionStart: new Date('2026-12-14'), executionEnd: new Date('2027-01-04'), winProbability: 50,
          capacityDemands: [{ area: 'WORKSHOP', hours: 9 }, { area: 'CONSTRUCTION', hours: 4 }] } }, { pipelineForecast: null }];
      },
      count: async () => 1,
    },
  } as unknown as Prisma.TransactionClient;
  const closures = new Map([['2026-12-24', ['Winterpause']], ['2026-12-25', ['Weihnachtsfeiertag']]]);
  const result = await companyCapacityPreview(tx, organizationId, window, closures);
  assert.deepEqual(result.weeks.map(week => week.rows.WORKSHOP.weightedMinutes), [68, 67, 67, 0]);
  const first = result.weeks[0];
  assert.deepEqual(first.rows.WORKSHOP, { availableMinutes: 960, fixedMinutes: 780, weightedMinutes: 68, overloadMinutes: 300, missingProfiles: 0, missingTaskHours: 0 });
  assert.equal(first.rows.ALL.fixedMinutes, 840);
  assert.equal(first.rows.ALL.missingProfiles, 1);
  assert.equal(first.rows.NO_TEAM.missingTaskHours, 1);
  assert.equal(first.unassignedMinutes, 60);
  assert.equal(first.unassignedTasks, 1);
  assert.equal(first.closedDays, 2);
  assert.equal(result.offersWithoutPlanning, 1);
  assert.equal(result.projectsWithoutTasks, 2);
  assert.equal(result.confirmedWithoutProject, 1);
  const office = { id: 'TEAM_10000000-0000-4000-8000-000000000001', name: 'Büro' };
  const mapped = await companyCapacityPreview(tx, organizationId, window, closures, [...defaultPlanningTeams, office],
    { ...defaultOfferTeams, CONSTRUCTION: office.id, WORKSHOP: office.id });
  assert.deepEqual(mapped.weeks.map(week => week.rows[office.id].weightedMinutes), [98, 97, 97, 0]);
  assert(mapped.weeks.every(week => week.rows.WORKSHOP.weightedMinutes === 0 && week.rows.CONSTRUCTION.weightedMinutes === 0));
  assert.deepEqual(mapped.weeks.map(week => week.rows.ALL), result.weeks.map(week => week.rows.ALL));
  assert.equal(mapped.weeks[0].rows.WORKSHOP.fixedMinutes, 780);
  assert.equal(companyPreviewWindow({ start: '2026-12-21', weeks: '12' }).dates.length, 84);
  assert.throws(() => companyPreviewWindow({ start: '2026-12-22', weeks: '4' }));
  assert.throws(() => companyPreviewWindow({ start: '2026-12-21', weeks: '52' }));
});

function fixture() {
  const users = [{ id: 'manager', supabaseId: 'actor-a', organizationId: 'org-a', status: 'ACTIVE', role: 'MANAGER', firstName: 'Manager', lastName: 'A', email: 'a@example.test' },
    { id: 'u1', supabaseId: 'actor-user', organizationId: 'org-a', status: 'ACTIVE', role: 'USER', firstName: 'Monteur', lastName: 'A', email: 'u@example.test' },
    { id: 'u2', supabaseId: 'actor-other', organizationId: 'org-a', status: 'ACTIVE', role: 'USER', firstName: 'Andere', lastName: 'Person', email: 'u2@example.test' },
    { id: 'foreign', supabaseId: 'actor-b', organizationId: 'org-b', status: 'ACTIVE', role: 'MANAGER', firstName: 'Other', lastName: 'Firm', email: 'b@example.test' }];
  const projects = new Map<string, any>([['p1', { id: 'p1', organizationId: 'org-a', archivedAt: null as Date | null, status: 'ACTIVE', workCalendar: null }], ['p2', { id: 'p2', organizationId: 'org-a', archivedAt: null as Date | null, status: 'ACTIVE', workCalendar: null }]]);
  const members = [{ organizationId: 'org-a', projectId: 'p1', userId: 'u1', removedAt: null as Date | null, user: users[1] }, { organizationId: 'org-a', projectId: 'p1', userId: 'u2', removedAt: null as Date | null, user: users[2] }];
  const tasks: any[] = [{ ...loadTask(), organizationId: 'org-a', status: 'TODO' }, { ...loadTask({ projectId: 'p2', plannedMinutes: 240 }), organizationId: 'org-a', status: 'TODO' },
    { ...loadTask({ plannedMinutes: null, startDate: new Date('2026-10-20'), endDate: new Date('2026-10-20') }), organizationId: 'org-a', status: 'TODO' }, { ...loadTask({ assigneeId: null }), organizationId: 'org-a', status: 'TODO' }];
  const profiles = new Map<string, any>(), changes: any[] = []; let failure: unknown;
  const tx = {
    user: { findFirst: async ({ where }: any) => users.find(user => user.organizationId === where.organizationId && user.supabaseId === where.supabaseId && user.role === where.role && user.status === where.status) ?? null },
    project: { findUnique: async ({ where }: any) => { const row = projects.get(where.id); return row?.organizationId === where.organizationId ? row : null; } },
    projectWorkCalendar: { findMany: mock.fn(async ({ where }: any) => [...projects.values()].filter(row => row.organizationId === where.organizationId && where.projectId.in.includes(row.id) && row.workCalendar).map(row => ({ projectId: row.id, ...row.workCalendar }))) },
    projectTeamMember: {
      findMany: mock.fn(async ({ where }: any) => members.filter(row => row.organizationId === where.organizationId && row.projectId === where.projectId && (!where.userId || row.userId === where.userId))),
      findUnique: async ({ where }: any) => { const key = where.organizationId_projectId_userId; return members.find(row => row.organizationId === key.organizationId && row.projectId === key.projectId && row.userId === key.userId) ?? null; },
    },
    projectTask: {
      findMany: mock.fn(async ({ where }: any) => tasks.filter(row => row.organizationId === where.organizationId && where.assigneeId.in.includes(row.assigneeId) && where.status.in.includes(row.status)
        && row.startDate <= where.startDate.lte && row.endDate >= where.endDate.gte && !projects.get(row.projectId)?.archivedAt && !['CANCELLED', 'COMPLETED'].includes(projects.get(row.projectId)?.status ?? '')).map(row => ({ ...row, project: { workCalendar: projects.get(row.projectId)?.workCalendar ?? null } }))),
      count: async ({ where }: any) => tasks.filter(row => row.organizationId === where.organizationId && row.projectId === where.projectId && row.assigneeId === null && where.status.in.includes(row.status) && row.startDate <= where.startDate.lte && row.endDate >= where.endDate.gte).length,
    },
    userWorkCapacity: {
      findMany: async ({ where }: any) => [...profiles.values()].filter(row => row.organizationId === where.organizationId && where.userId.in.includes(row.userId)).map(row => ({ ...row, changes: changes.filter(change => change.userId === row.userId).reverse().slice(0, 10) })),
      findUnique: async ({ where }: any) => { const key = where.organizationId_userId, row = profiles.get(key.userId); return row?.organizationId === key.organizationId ? row : null; },
      create: mock.fn(async ({ data }: any) => { const row = { ...data, version: 1 }; profiles.set(row.userId, row); return row; }),
      update: async ({ where, data }: any) => { const row = profiles.get(where.organizationId_userId.userId); if (row?.version !== where.version) throw { code: 'P2025' }; const next = { ...row, ...data, version: row.version + 1 }; profiles.set(next.userId, next); return next; },
    },
    userWorkCapacityChange: { create: async ({ data }: any) => { changes.push({ ...data, createdAt: new Date() }); return data; } },
    planningAbsence: { findMany: async () => [] },
    companyPlanningCalendar: { findUnique: async () => null },
  };
  const db = { $transaction: mock.fn(async (callback: (client: typeof tx) => Promise<unknown>) => { if (failure) throw failure; return callback(tx); }) };
  return { tx, db, projects, members, users, tasks, profiles, changes, fail: (value: unknown) => { failure = value; } };
}
type Call = (method: string, path?: string, body?: unknown, headers?: Record<string, string>) => Promise<{ status: number; data: any; cache: string | null }>;
async function withServer(run: (f: ReturnType<typeof fixture>, call: Call) => Promise<void>) {
  const f = fixture(), app = express(); app.use(express.json()); app.use('/projects', organizationContext, createProjectCapacityRouter(f.db as unknown as PrismaClient));
  const server = createServer(app); await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/projects`;
  const call: Call = async (method, path = '/p1/capacity?start=2026-10-19&days=7', body, headers = {}) => {
    const response = await fetch(base + path, { method, headers: { 'content-type': 'application/json', 'x-tenant-id': 'org-a', 'x-user-id': 'actor-a', 'x-role': 'MANAGER', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    return { status: response.status, data: await response.json(), cache: response.headers.get('cache-control') };
  };
  try { await run(f, call); } finally { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
const body = { ...plan, version: 0, reason: 'Available planning time' }, own = { 'x-role': 'USER', 'x-user-id': 'actor-user' };
function localRequest(router: ReturnType<typeof createProjectCapacityRouter>) {
  return (method: string, url: string, body: unknown, actorRole: ProjectRole = 'MANAGER') => new Promise<{ status: number; data: any }>((resolve, reject) => {
    const query = method === 'GET' && url === '/p1/capacity' ? { start: '2026-10-19', days: '7' } : {};
    const req = { method, url, body, query, tenantId: 'org-a', actorId: actorRole === 'USER' ? 'actor-user' : 'actor-a', actorRole } as OrganizationRequest;
    let status = 200;
    const res = { setHeader: () => {}, status(code: number) { status = code; return this; }, json(data: unknown) { resolve({ status, data }); } } as unknown as Response;
    router(req, res, (error?: unknown) => reject(error ?? new Error('Route did not respond')));
  });
}
test('planning calendar routes enforce the firm and preserve the confirmed version on stale edits', async () => {
  const f = fixture();
  type Stored = ReturnType<typeof planningCalendar> & { organizationId: string };
  let stored: Stored | undefined;
  const db = { $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
    ...f.tx,
    companyPlanningCalendar: {
      findUnique: async ({ where }: { where: { organizationId: string } }) => {
        if (!stored || stored.organizationId !== where.organizationId) return null;
        const { organizationId: _organizationId, ...calendar } = stored;
        return calendar;
      },
      create: async ({ data }: { data: Omit<Stored, 'version'> }) => {
        assert.equal(data.organizationId, 'org-a');
        if (stored) throw { code: 'P2002' };
        stored = { ...data, version: 1 };
      },
      updateMany: async ({ where, data }: { where: { organizationId: string; version: number }; data: Omit<Stored, 'organizationId' | 'version'> }) => {
        if (!stored || where.organizationId !== stored.organizationId || where.version !== stored.version) return { count: 0 };
        stored = { ...stored, country: data.country, region: data.region, periods: data.periods, version: stored.version + 1 };
        return { count: 1 };
      },
    },
  }) } as unknown as PrismaClient;
  const request = localRequest(createProjectCapacityRouter(db));
  const path = '/week-plan/calendar', input = { version: 0, country: 'DE', region: 'NI', periods: [] };
  assert.equal((await request('GET', path, undefined, 'USER')).status, 403);
  assert.equal((await request('PUT', path, input, 'USER')).status, 403);
  assert.equal((await request('PUT', path, { ...input, organizationId: 'org-b' })).status, 400);
  assert.equal((await request('GET', path, undefined)).data.data.version, 0);
  assert.equal((await request('PUT', path, input)).data.data.version, 1);
  assert.equal((await request('PUT', path, input)).status, 409);
  assert.equal((await request('PUT', path, { ...input, version: 1, region: 'NW' })).data.data.version, 2);
  assert.equal((await request('PUT', path, { ...input, version: 1 })).status, 409);
  assert.equal((await request('GET', path, undefined)).data.data.region, 'NW');
});
test('planning absences routes enforce role and company, and hide the kind from project capacity', async () => {
  const f = fixture();
  const stored: Array<{ organizationId: string; userId: string; date: Date; kind: string }> = [];
  const router = createProjectCapacityRouter({ $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
    ...f.tx,
    user: { findFirst: async ({ where }: { where: { organizationId: string; id?: string; supabaseId?: string; role: string | { in: string[] }; status: string } }) => f.users.find(user =>
      user.organizationId === where.organizationId && user.status === where.status && (where.id ? user.id === where.id : user.supabaseId === where.supabaseId)
      && (typeof where.role === 'string' ? user.role === where.role : where.role.in.includes(user.role))) },
    planningAbsence: {
      findMany: async ({ where }: { where: { organizationId: string; userId: string | { in: string[] }; date: { gte: Date; lte: Date } } }) => stored.filter(row =>
        row.organizationId === where.organizationId && (typeof where.userId === 'string' ? row.userId === where.userId : where.userId.in.includes(row.userId))
        && row.date >= where.date.gte && row.date <= where.date.lte),
      createMany: async ({ data }: { data: typeof stored }) => { stored.push(...data); },
      deleteMany: async ({ where }: { where: typeof stored[number] }) => {
        const index = stored.findIndex(row => row.organizationId === where.organizationId && row.userId === where.userId && +row.date === +where.date && row.kind === where.kind);
        return { count: index < 0 ? 0 : stored.splice(index, 1).length };
      },
    },
  }) } as unknown as PrismaClient);
  const request = localRequest(router);
  const path = '/week-plan/absences/u1', date = '2026-10-19', period = { start: date, end: date, kind: 'SICKNESS' };
  assert.equal((await request('PUT', path, period, 'USER')).status, 403);
  assert.equal((await request('PUT', '/week-plan/absences/foreign', period)).status, 409);
  assert.equal((await request('PUT', path, period)).status, 200);
  const response = await request('GET', '/p1/capacity', undefined, 'USER');
  assert.equal(response.status, 200);
  assert.equal(JSON.stringify(response.data).includes('SICKNESS'), false);
  assert.equal(response.data.data.members[0].daily.find((day: { date: string }) => day.date === date)?.absent, true);
  assert.equal((await request('DELETE', path, { date, kind: 'VACATION' })).status, 409);
  assert.equal((await request('DELETE', path, { date, kind: 'SICKNESS' })).status, 200);
  assert.equal(stored.length, 0);
});
test('planning team updates only active company members and rejects stale assignments', async () => {
  const f = fixture();
  f.users[2].status = 'INACTIVE';
  const teams = new Map<string, string>([['foreign', 'CONSTRUCTION']]);
  type MemberFilter = { id: string; organizationId: string; status: string; role: { in: string[] }; planningTeam: string | null };
  const matchingMember = (where: MemberFilter) => f.users.find(user => user.id === where.id && user.organizationId === where.organizationId
    && user.status === where.status && where.role.in.includes(user.role) && (teams.get(user.id) ?? null) === where.planningTeam);
  const db = { $transaction: async (callback: (tx: unknown) => Promise<unknown>) => callback({
    companyPlanningTeamSettings: { findUnique: async () => null },
    user: {
      findFirst: async ({ where }: Parameters<typeof f.tx.user.findFirst>[0]) => where.id ? matchingMember(where) : f.tx.user.findFirst({ where }),
      updateMany: async ({ where, data }: { where: MemberFilter; data: { planningTeam: string | null } }) => {
        if (!matchingMember(where)) return { count: 0 };
        if (data.planningTeam) teams.set(where.id, data.planningTeam);
        else teams.delete(where.id);
        return { count: 1 };
      },
    },
  }) } as unknown as PrismaClient;
  const request = localRequest(createProjectCapacityRouter(db));
  const path = '/week-plan/teams/u1', assignment = { team: 'WORKSHOP', previousTeam: null };
  assert.equal((await request('PUT', path, assignment, 'USER')).status, 403);
  assert.equal((await request('PUT', '/week-plan/teams/foreign', assignment)).status, 409);
  assert.equal((await request('PUT', '/week-plan/teams/u2', assignment)).status, 409);
  assert.equal((await request('PUT', path, { team: 'INVALID', previousTeam: null })).status, 400);
  assert.equal((await request('PUT', path, { team: 'TEAM_10000000-0000-4000-8000-000000000001', previousTeam: null })).status, 409);
  assert.deepEqual(await request('PUT', path, assignment), { status: 200, data: { data: { userId: 'u1', team: 'WORKSHOP' } } });
  assert.equal((await request('PUT', path, assignment)).status, 200);
  assert.equal((await request('PUT', path, { team: 'ASSEMBLY', previousTeam: null })).status, 409);
  assert.equal((await request('PUT', path, { team: null, previousTeam: 'WORKSHOP' })).status, 200);
  assert.deepEqual([...teams], [['foreign', 'CONSTRUCTION']]);
});
test('HTTP stores one global profile with version/history and returns company/project load plus explicit incomplete facts', () => withServer(async (f, call) => {
  assert.equal((await call('PUT', '/p1/capacity/u1', body)).status, 200);
  assert.equal((await call('PUT', '/p1/capacity/u1', body)).status, 409);
  assert.equal((await call('PUT', '/p1/capacity/u1', { ...body, version: 1 })).data.data.version, 1); assert.equal(f.changes.length, 1);
  const report = await call('GET'); assert.equal(report.status, 200); assert.equal(report.cache, 'private, no-store');
  const row = report.data.data.members.find((row: any) => row.userId === 'u1'); assert.equal(row.plannedMinutes, 840); assert.equal(row.projectMinutes, 600); assert.equal(row.overloadMinutes, 420); assert.equal(row.missingPlans, 1); assert.equal(row.complete, false);
  assert.equal(report.data.data.unassignedTasks, 1); assert.equal(report.data.data.members[1].availableMinutes, null);
  assert(!JSON.stringify(report.data).includes('snapshot')); assert(!JSON.stringify(report.data).includes('email'));
}));
test('HTTP personal scope has only own profile/load, no other workers or management reasons; no worker writes', () => withServer(async (_f, call) => {
  await call('PUT', '/p1/capacity/u1', body); const report = (await call('GET', undefined, undefined, own)).data.data;
  assert.equal(report.scope, 'SELF'); assert.deepEqual(report.members.map((row: any) => row.userId), ['u1']); assert.equal(report.members[0].plannedMinutes, 840);
  assert.deepEqual(report.members[0].profile.changes, []); assert.equal(report.unassignedTasks, null); assert(!JSON.stringify(report).includes('Andere'));
  assert.equal((await call('PUT', '/p1/capacity/u1', body, own)).status, 403);
}));
test('HTTP company load excludes done/cancelled/archived projects and never mutates task plans', () => withServer(async (f, call) => {
  await call('PUT', '/p1/capacity/u1', body); f.projects.get('p2')!.archivedAt = new Date();
  assert.equal((await call('GET')).data.data.members[0].plannedMinutes, 600);
  f.projects.get('p2')!.archivedAt = null; f.tasks[1].status = 'DONE'; assert.equal((await call('GET')).data.data.members[0].plannedMinutes, 600);
  assert.equal(f.tasks[0].plannedMinutes, 600); assert.equal(f.tasks[0].startDate.toISOString().slice(0, 10), '2026-10-19');
}));
test('HTTP profile updates reject foreign/unavailable people, stale versions and archived projects', () => withServer(async (f, call) => {
  assert.equal((await call('PUT', '/p1/capacity/foreign', body)).status, 409);
  assert.equal((await call('GET', undefined, undefined, { 'x-tenant-id': 'org-b', 'x-user-id': 'actor-b' })).status, 404);
  await call('PUT', '/p1/capacity/u1', body);
  assert.equal((await call('PUT', '/p1/capacity/u1', { ...body, version: 2 })).status, 409);
  f.members[0].removedAt = new Date(); assert.equal((await call('PUT', '/p1/capacity/u1', { ...body, version: 1 })).status, 409);
  assert.equal((await call('GET')).data.data.members[0].memberActive, false);
  f.projects.get('p1')!.archivedAt = new Date(); assert.equal((await call('PUT', '/p1/capacity/u2', body)).status, 409);
  f.users[0].status = 'INACTIVE'; assert.equal((await call('GET')).status, 403); assert.equal(f.changes.length, 1);
}));
test('HTTP explicit zero capacity yields overload, absent/inactive capacity stays unknown and journal versions retain snapshots', () => withServer(async (f, call) => {
  await call('PUT', '/p1/capacity/u1', body);
  await call('PUT', '/p1/capacity/u1', { version: 1, reason: 'Not available', weeklyMinutes: [0, 0, 0, 0, 0, 0, 0], exceptions: [] });
  let row = (await call('GET')).data.data.members[0]; assert.equal(row.availableMinutes, 0); assert.equal(row.overloadMinutes, 840);
  assert.deepEqual(f.changes.map(change => change.version), [1, 2]); assert.equal(f.changes[0].snapshot.weeklyMinutes[0], 480);
  f.users[1].status = 'INACTIVE'; row = (await call('GET')).data.data.members[0]; assert.equal(row.availableMinutes, null); assert.equal(row.canManage, false);
}));
test('HTTP missing migrations, unsafe query/body, task/member limits and serialization failures never produce successful zero results or retry writes', () => withServer(async (f, call) => {
  assert.equal((await call('GET', '/p1/capacity?days=365')).status, 400);
  assert.equal((await call('PUT', '/p1/capacity/u1', { ...body, actorId: 'forged' })).status, 400);
  f.fail(new Error('missing migration')); assert.equal((await call('GET')).status, 503);
  f.fail({ code: 'P2034' }); assert.equal((await call('PUT', '/p1/capacity/u1', body)).status, 409); assert.equal(f.tx.userWorkCapacity.create.mock.callCount(), 0);
  f.fail(null); f.tx.projectTeamMember.findMany.mock.mockImplementation(async () => Array.from({ length: 201 }, () => f.members[0])); assert.equal((await call('GET')).status, 503);
}));
test('HTTP refuses oversized cross-project task sources instead of returning a truncated capacity estimate', () => withServer(async (f, call) => {
  f.tx.projectTask.findMany.mock.mockImplementation(async () => Array.from({ length: 5001 }, () => f.tasks[0])); assert.equal((await call('GET')).status, 503);
}));
test('HTTP loads each relevant project work calendar once and fails closed if a required calendar is missing', () => withServer(async (f, call) => {
  f.tasks[0].calendarMode = 'WORKING_DAYS'; f.projects.get('p1')!.workCalendar = { workingWeekdays: [1, 2, 3, 4, 5], exceptions: [] };
  assert.equal((await call('GET')).data.data.members[0].plannedMinutes, 840); assert.equal(f.tx.projectWorkCalendar.findMany.mock.callCount(), 1);
  f.projects.get('p1')!.workCalendar = null; assert.equal((await call('GET')).status, 503);
}));
