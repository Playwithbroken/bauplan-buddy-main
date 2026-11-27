import { ProjectInputError, projectDate } from './projectRecord';
import { agendaDay } from './agenda';
import { calendarPlan, type WorkCalendarPlan } from './projectWorkCalendar';

export type CapacityPlan = { weeklyMinutes: number[]; exceptions: Array<{ date: string; minutes: number }> };
export function capacityPlan(value: unknown): CapacityPlan {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ProjectInputError('capacity_plan_invalid');
  const input = value as CapacityPlan;
  if (!Array.isArray(input.weeklyMinutes) || input.weeklyMinutes.length !== 7 || input.weeklyMinutes.some(value => !Number.isInteger(value) || value < 0 || value > 1440)
    || !Array.isArray(input.exceptions) || input.exceptions.length > 366) throw new ProjectInputError('capacity_plan_invalid');
  const exceptions = input.exceptions.map(entry => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || Object.keys(entry).some(key => !['date', 'minutes'].includes(key)) || !projectDate(entry.date)
      || !Number.isInteger(entry.minutes) || entry.minutes < 0 || entry.minutes > 1440) throw new ProjectInputError('capacity_exception_invalid');
    return { date: entry.date, minutes: entry.minutes };
  }).sort((a, b) => a.date.localeCompare(b.date));
  if (new Set(exceptions.map(entry => entry.date)).size !== exceptions.length) throw new ProjectInputError('capacity_exception_duplicate');
  return { weeklyMinutes: [...input.weeklyMinutes], exceptions };
}
export function capacityBody(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !['weeklyMinutes', 'exceptions', 'version', 'reason'].includes(key))) throw new ProjectInputError('capacity_body_invalid');
  const body = value as Record<string, unknown>;
  if (!Number.isInteger(body.version) || (body.version as number) < 0 || (body.version as number) >= 2147483647
    || typeof body.reason !== 'string' || !body.reason.trim() || body.reason.length > 500 || /[\u0000-\u001f\u007f\u2028\u2029]/.test(body.reason)) throw new ProjectInputError('capacity_version_reason_invalid');
  return { plan: capacityPlan(value), version: body.version as number, reason: body.reason.trim() };
}
export function capacityWindow(query: Record<string, unknown>) {
  if (Object.keys(query).some(key => !['start', 'days'].includes(key))) throw new ProjectInputError('capacity_query_invalid');
  const today = new Date(`${agendaDay()}T00:00:00Z`), monday = new Date(today.getTime() - ((today.getUTCDay() || 7) - 1) * 86400000);
  const start = query.start === undefined ? monday : projectDate(query.start), days = query.days === undefined ? 14 : Number(query.days);
  if (!start || (query.days !== undefined && !['7', '14', '28'].includes(query.days as string))) throw new ProjectInputError('capacity_window_invalid');
  return planningWindow(start, days);
}

export function planningWindow(start: Date, days: number) {
  const end = new Date(start.getTime() + (days - 1) * 86400000);
  if (end.getUTCFullYear() > 9999) throw new ProjectInputError('capacity_window_invalid');
  return { start, end, days, dates: Array.from({ length: days }, (_, i) => new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10)) };
}
type LoadTask = { projectId: string; assigneeId: string; startDate: Date; endDate: Date; plannedMinutes: number | null; calendarMode: string;
  project: { workCalendar: { workingWeekdays: number[]; exceptions: unknown } | null } };
function calendarIndex(plan: WorkCalendarPlan) {
  const weekdays = new Set(plan.workingWeekdays), overrides = new Map(plan.exceptions.map(entry => [Date.parse(entry.date), entry.working]));
  const stamps = [...overrides.keys()].sort((a, b) => a - b), prefix = [0];
  stamps.forEach(stamp => prefix.push(prefix.at(-1)! + Number(overrides.get(stamp)) - Number(weekdays.has(new Date(stamp).getUTCDay() || 7))));
  return { weekdays, overrides, stamps, prefix };
}
function countEligible(start: number, end: number, calendar: ReturnType<typeof calendarIndex>) {
  const days = Math.floor((end - start) / 86400000) + 1; if (days <= 0) return 0;
  let total = Math.floor(days / 7) * calendar.weekdays.size;
  const weekday = new Date(start).getUTCDay();
  for (let offset = 0; offset < days % 7; offset++) if (calendar.weekdays.has((weekday + offset) % 7 || 7)) total++;
  const deltaThrough = (stamp: number) => {
    let low = 0, high = calendar.stamps.length;
    while (low < high) { const middle = Math.floor((low + high) / 2); if (calendar.stamps[middle] <= stamp) low = middle + 1; else high = middle; }
    return calendar.prefix[low];
  };
  return total + deltaThrough(end) - deltaThrough(start - 86400000);
}
/** Explicit planning assumption: equal whole-minute allocation, earliest dates get the remainder. No buffer labour. */
export function capacityLoad<T extends LoadTask>(tasks: T[], dates: string[], projectId: string, onDay?: (task: T, date: string, minutes: number | null) => void) {
  const result = new Map<string, { missingPlans: number; unallocatedMinutes: number; unallocatedTasks: number; daily: Map<string, { plannedMinutes: number; projectMinutes: number }> }>();
  const calendars = new Map<string, ReturnType<typeof calendarIndex>>(), window = dates.map(date => ({ date, stamp: Date.parse(date) }));
  for (const task of tasks) {
    const row = result.get(task.assigneeId) ?? { missingPlans: 0, unallocatedMinutes: 0, unallocatedTasks: 0, daily: new Map() };
    result.set(task.assigneeId, row);
    if (task.plannedMinutes === null) { row.missingPlans++; if (!onDay) continue; }
    else if (!Number.isInteger(task.plannedMinutes) || task.plannedMinutes < 0 || task.plannedMinutes > 600000) throw new ProjectInputError('capacity_task_invalid', 503);
    let calendar: ReturnType<typeof calendarIndex> | undefined;
    if (task.calendarMode === 'WORKING_DAYS') {
      if (!task.project.workCalendar) throw new ProjectInputError('capacity_calendar_missing', 503);
      calendar = calendars.get(task.projectId) ?? calendarIndex(calendarPlan(task.project.workCalendar)); calendars.set(task.projectId, calendar);
    } else if (task.calendarMode !== 'CALENDAR_DAYS') throw new ProjectInputError('capacity_task_invalid', 503);
    if (task.endDate < task.startDate || task.endDate.getTime() - task.startDate.getTime() > 3660 * 86400000) throw new ProjectInputError('capacity_task_invalid', 503);
    const start = task.startDate.getTime(), end = task.endDate.getTime();
    const count = calendar ? countEligible(start, end, calendar) : (end - start) / 86400000 + 1;
    if (!count) { if (task.plannedMinutes !== null && task.plannedMinutes > 0) { row.unallocatedMinutes += task.plannedMinutes; row.unallocatedTasks++; } continue; }
    const base = Math.floor((task.plannedMinutes ?? 0) / count), remainder = (task.plannedMinutes ?? 0) % count;
    window.forEach(({ date, stamp }) => {
      if (stamp < start || stamp > end || (calendar && !(calendar.overrides.has(stamp) ? calendar.overrides.get(stamp) : calendar.weekdays.has(new Date(stamp).getUTCDay() || 7)))) return;
      const index = calendar ? countEligible(start, stamp, calendar) - 1 : (stamp - start) / 86400000;
      const minutes = base + (index < remainder ? 1 : 0), daily = row.daily.get(date) ?? { plannedMinutes: 0, projectMinutes: 0 };
      onDay?.(task, date, task.plannedMinutes === null ? null : minutes);
      if (task.plannedMinutes === null) return;
      daily.plannedMinutes += minutes; if (task.projectId === projectId) daily.projectMinutes += minutes; row.daily.set(date, daily);
    });
  }
  return result;
}
export function capacityDays(dates: string[], plan: CapacityPlan | null, active: boolean, load?: ReturnType<typeof capacityLoad> extends Map<string, infer V> ? V : never, absences?: ReadonlyMap<string, unknown>, closed?: ReadonlyMap<string, unknown>) {
  const overrides = new Map(plan?.exceptions.map(entry => [entry.date, entry.minutes]) ?? []);
  return dates.map(date => {
    const absent = active && !!absences?.has(date);
    const unavailable = active && !!closed?.has(date);
    const availableMinutes = absent || unavailable ? 0 : plan && active ? overrides.get(date) ?? plan.weeklyMinutes[(new Date(`${date}T00:00:00Z`).getUTCDay() || 7) - 1] : null;
    const demand = load?.daily.get(date) ?? { plannedMinutes: 0, projectMinutes: 0 };
    return { date, ...demand, availableMinutes, overloadMinutes: availableMinutes === null ? null : Math.max(0, demand.plannedMinutes - availableMinutes),
      ...(absent ? { absent: true } : {}), ...(unavailable ? { closed: true } : {}) };
  });
}
