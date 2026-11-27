import type { Prisma } from '@bauplan/database';
import { loadPlanningCalendar, planningClosedDays } from './companyPlanningCalendar';
import { companyPlanningData } from './companyWeekPlan';
import { capacityDays, capacityLoad, planningWindow } from './projectCapacity';
import { ProjectInputError, projectDate, projectId } from './projectRecord';
import { advanceWorkingDays, calendarPlan, workingDay, type WorkCalendarPlan } from './projectWorkCalendar';

const dayMs = 86_400_000;
const lookaheadDays = 28;
const dateKey = (date: Date) => date.toISOString().slice(0, 10);
const lastDay = Date.parse('9999-12-31');

function integer(value: unknown, minimum: number, maximum: number) {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,9})$/.test(value) || Number(value) < minimum || Number(value) > maximum) {
    throw new ProjectInputError('task_capacity_query_invalid');
  }
  return Number(value);
}

export function taskCapacityQuery(query: Record<string, unknown>) {
  if (Object.keys(query).some(key => !['start', 'end', 'assigneeId', 'minutes', 'version', 'calendarMode', 'calendarVersion', 'searchDates', 'compareTeam'].includes(key))
    || (query.compareTeam !== undefined && query.compareTeam !== '1')
    || (query.searchDates !== undefined && (query.searchDates !== '1' || query.compareTeam !== undefined))) {
    throw new ProjectInputError('task_capacity_query_invalid');
  }
  const start = projectDate(query.start), end = projectDate(query.end);
  const calendarMode = query.calendarMode;
  if (!start || !end || end < start || +end - +start >= 56 * dayMs
    || (calendarMode !== 'CALENDAR_DAYS' && calendarMode !== 'WORKING_DAYS')
    || (calendarMode === 'CALENDAR_DAYS' && query.calendarVersion !== undefined)) throw new ProjectInputError('task_capacity_query_invalid');
  return {
    window: planningWindow(start, (+end - +start) / dayMs + 1),
    assigneeId: projectId(query.assigneeId), plannedMinutes: integer(query.minutes, 0, 600000),
    version: integer(query.version, 1, 2147483647), calendarMode,
    calendarVersion: calendarMode === 'WORKING_DAYS' ? integer(query.calendarVersion, 1, 2147483647) : null,
    compareTeam: query.compareTeam === '1',
    searchDates: query.searchDates === '1',
  };
}

function shiftedWindows(window: ReturnType<typeof planningWindow>, calendar: WorkCalendarPlan | null) {
  const dayCount = calendar ? window.dates.filter(date => workingDay(new Date(date), calendar)).length : window.days;
  if (dayCount === 0) return [];
  const proposed: ReturnType<typeof planningWindow>[] = [];
  for (let shift = 1; shift <= lookaheadDays; shift++) {
    const startStamp = +window.start + shift * dayMs;
    if (startStamp > lastDay) break;
    const start = new Date(startStamp);
    if (calendar && !workingDay(start, calendar)) continue;
    const end = calendar ? advanceWorkingDays(start, dayCount - 1, calendar) : new Date(+window.end + shift * dayMs);
    if (!end || +end > lastDay || +end - +start >= 56 * dayMs) continue;
    proposed.push(planningWindow(start, (+end - +start) / dayMs + 1));
  }
  return proposed;
}

type PersonLoad = ReturnType<typeof capacityLoad> extends Map<string, infer State> ? State : never;
function estimateAssignment(days: ReturnType<typeof capacityDays>, existing: PersonLoad | undefined, proposed: PersonLoad | undefined) {
  let unknownDays = 0, overbookedDays = 0, overloadMinutes = 0, freeMinutes = 0;
  for (const day of days) {
    const proposedMinutes = proposed?.daily.get(day.date)?.plannedMinutes ?? 0;
    if (!proposedMinutes) continue;
    if (day.availableMinutes === null) { unknownDays++; continue; }
    const balance = day.availableMinutes - day.plannedMinutes - proposedMinutes;
    if (balance < 0) { overbookedDays++; overloadMinutes -= balance; }
    else freeMinutes += balance;
  }
  return { unknownDays, overbookedDays, overloadMinutes, freeMinutes,
    missingOtherPlans: existing?.missingPlans ?? 0, unallocatedOtherTasks: existing?.unallocatedTasks ?? 0 };
}

export async function taskCapacityPreview(tx: Prisma.TransactionClient, organizationId: string, projectId: string, taskId: string,
  draft: ReturnType<typeof taskCapacityQuery>) {
  const { assigneeId, plannedMinutes, calendarMode, calendarVersion, version, window, compareTeam, searchDates } = draft;
  const current = await tx.projectTask.findUnique({ where: { organizationId_projectId_id: { organizationId, projectId, id: taskId } },
    select: { version: true, status: true, project: { select: { workCalendar: { select: { workingWeekdays: true, exceptions: true, version: true } } } } } });
  if (!current) throw new ProjectInputError('project_task_not_found', 404);
  if (current.version !== version || !['TODO', 'IN_PROGRESS'].includes(current.status)) throw new ProjectInputError('project_task_conflict', 409);
  const workCalendar = current.project.workCalendar;
  if (calendarMode === 'WORKING_DAYS' && workCalendar?.version !== calendarVersion) throw new ProjectInputError('project_calendar_conflict', 409);
  const member = await tx.projectTeamMember.findUnique({ where: { organizationId_projectId_userId: { organizationId, projectId, userId: assigneeId } },
    select: { removedAt: true } });
  if (!member || member.removedAt) throw new ProjectInputError('capacity_member_unavailable', 409);
  const members = compareTeam ? await tx.projectTeamMember.findMany({ where: { organizationId, projectId, removedAt: null,
    user: { status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER', 'USER'] } } }, select: { userId: true }, take: 201 }) : [{ userId: assigneeId }];
  if (members.length > 200) throw new ProjectInputError('capacity_members_limit', 503);
  const shifted = searchDates && plannedMinutes > 0 ? shiftedWindows(window, calendarMode === 'WORKING_DAYS' ? calendarPlan(workCalendar) : null) : [];
  const rangeEnd = Math.max(+window.end, ...shifted.map(candidate => +candidate.end));
  const range = shifted.length ? planningWindow(window.start, (rangeEnd - +window.start) / dayMs + 1) : window;
  const [planning, calendar] = await Promise.all([
    companyPlanningData(tx, organizationId, range, members.map(person => person.userId)), loadPlanningCalendar(tx, organizationId),
  ]);
  if (!planning.people.some(person => person.id === assigneeId)) throw new ProjectInputError('capacity_member_unavailable', 409);
  const overlaps = (task: typeof planning.tasks[number], period: typeof window) => task.startDate <= period.end && task.endDate >= period.start;
  const otherTasks = planning.tasks.filter(task => task.assigneeId && task.id !== taskId);
  const before = capacityLoad(planning.tasks.filter(task => task.assigneeId === assigneeId && overlaps(task, window)), window.dates, projectId).get(assigneeId);
  const remaining = capacityLoad(otherTasks.filter(task => overlaps(task, window)), window.dates, projectId);
  const selectedLoad = remaining.get(assigneeId);
  const proposedLoad = (period: typeof window) => capacityLoad([{ projectId, assigneeId, startDate: period.start, endDate: period.end, plannedMinutes, calendarMode,
    project: { workCalendar } }], period.dates, projectId).get(assigneeId);
  const proposed = proposedLoad(window);
  const closed = planningClosedDays(calendar, range.dates);
  const availability = capacityDays(window.dates, planning.byPerson.get(assigneeId) ?? null, true, before, planning.absences.get(assigneeId), closed);
  const days = availability.map(day => {
    const otherMinutes = selectedLoad?.daily.get(day.date)?.plannedMinutes ?? 0;
    const proposedTaskMinutes = proposed?.daily.get(day.date)?.plannedMinutes ?? 0;
    return { date: day.date, closed: Boolean(day.closed), absent: Boolean(day.absent), availableMinutes: day.availableMinutes,
      beforeMinutes: day.plannedMinutes, afterMinutes: otherMinutes + proposedTaskMinutes, proposedTaskMinutes };
  });
  return { assigneeId, plannedMinutes, calendarMode, calendarVersion, version, projectId, taskId, start: window.dates[0], end: window.dates.at(-1),
    missingOtherPlans: selectedLoad?.missingPlans ?? 0, unallocatedOtherTasks: selectedLoad?.unallocatedTasks ?? 0,
    unallocatedProposal: !!proposed?.unallocatedTasks, days,
    ...(compareTeam ? { alternatives: planning.people.filter(person => person.id !== assigneeId).map(person => {
      const load = remaining.get(person.id);
      const days = capacityDays(window.dates, planning.byPerson.get(person.id) ?? null, true, load, planning.absences.get(person.id), closed);
      return { assigneeId: person.id, ...estimateAssignment(days, load, proposed) };
    }) } : {}),
    ...(searchDates ? { dateAlternatives: shifted.map(period => {
      const load = capacityLoad(otherTasks.filter(task => overlaps(task, period)), period.dates, projectId).get(assigneeId);
      const days = capacityDays(period.dates, planning.byPerson.get(assigneeId) ?? null, true, load, planning.absences.get(assigneeId), closed);
      return { start: dateKey(period.start), end: dateKey(period.end), ...estimateAssignment(days, load, proposedLoad(period)) };
    }) } : {}),
  };
}
