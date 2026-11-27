import { ProjectInputError, projectDate } from './projectRecord';

export type WorkCalendarPlan = { workingWeekdays: number[]; exceptions: Array<{ date: string; working: boolean; label: string }> };
export type WorkCalendar = WorkCalendarPlan & { version: number };
const day = 86400000, lastDay = Date.parse('9999-12-31T00:00:00Z');
const cleanText = (value: unknown, maximum: number) => {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum || /[\u0000-\u001f\u007f\u2028\u2029]/.test(value)) throw new ProjectInputError('project_calendar_text_invalid');
  return value.trim();
};
export function calendarPlan(value: unknown): WorkCalendarPlan {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ProjectInputError('project_calendar_invalid');
  const input = value as Record<string, unknown>;
  if (!Array.isArray(input.workingWeekdays) || !input.workingWeekdays.length || input.workingWeekdays.length > 7
    || input.workingWeekdays.some(value => !Number.isInteger(value) || value < 1 || value > 7) || new Set(input.workingWeekdays).size !== input.workingWeekdays.length
    || !Array.isArray(input.exceptions) || input.exceptions.length > 366) throw new ProjectInputError('project_calendar_invalid');
  const exceptions = input.exceptions.map(value => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !['date', 'working', 'label'].includes(key))) throw new ProjectInputError('project_calendar_exception_invalid');
    const entry = value as Record<string, unknown>, date = projectDate(entry.date);
    if (!date || typeof entry.working !== 'boolean') throw new ProjectInputError('project_calendar_exception_invalid');
    return { date: date.toISOString().slice(0, 10), working: entry.working, label: cleanText(entry.label, 120) };
  }).sort((a, b) => a.date.localeCompare(b.date));
  if (new Set(exceptions.map(value => value.date)).size !== exceptions.length) throw new ProjectInputError('project_calendar_exception_duplicate');
  return { workingWeekdays: [...input.workingWeekdays].sort((a, b) => a - b), exceptions };
}
export function calendarBody(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !['workingWeekdays', 'exceptions', 'version', 'reason'].includes(key))) throw new ProjectInputError('project_calendar_body_invalid');
  const input = value as Record<string, unknown>;
  if (!Number.isInteger(input.version) || (input.version as number) < 0 || (input.version as number) >= 2147483647) throw new ProjectInputError('project_calendar_version_invalid');
  return { plan: calendarPlan(input), version: input.version as number, reason: cleanText(input.reason, 500) };
}
export function workingDay(date: Date, calendar: WorkCalendarPlan) {
  const iso = date.toISOString().slice(0, 10), override = calendar.exceptions.find(value => value.date === iso);
  return override ? override.working : calendar.workingWeekdays.includes(date.getUTCDay() || 7);
}
/** Count after the end day, never count the end itself. Null means calendar overflow. */
export function advanceWorkingDays(date: Date, count: number, calendar: WorkCalendarPlan): Date | null {
  let cursor = date.getTime(), remaining = count;
  const overrides = new Map(calendar.exceptions.map(value => [value.date, value.working])), weekdays = new Set(calendar.workingWeekdays);
  // At least one weekday plus at most 366 exceptions bounds any 365-day buffer.
  for (let steps = 0; remaining > 0 && steps < count * 7 + 367; steps++) {
    cursor += day; if (cursor > lastDay) return null;
    const next = new Date(cursor), iso = next.toISOString().slice(0, 10);
    if (overrides.has(iso) ? overrides.get(iso) : weekdays.has(next.getUTCDay() || 7)) remaining--;
  }
  return remaining ? null : new Date(cursor);
}
export function planningBufferEnd(end: Date, days: number, mode = 'CALENDAR_DAYS', calendar?: WorkCalendarPlan | null) {
  if (mode === 'CALENDAR_DAYS') return new Date(end.getTime() + days * day);
  if (!calendar) throw new ProjectInputError('project_calendar_required', 409);
  const result = advanceWorkingDays(end, days, calendar);
  if (!result) throw new ProjectInputError('project_calendar_overflow', 409);
  return result;
}
export function nextPlanningDay(end: Date, mode: string, calendar?: WorkCalendarPlan | null) {
  if (mode === 'WORKING_DAYS') {
    if (!calendar) throw new ProjectInputError('project_calendar_required', 409);
    return advanceWorkingDays(end, 1, calendar);
  }
  return end.getTime() >= lastDay ? null : new Date(end.getTime() + day);
}
export function calendarWarnings(task: { startDate: Date; endDate: Date; calendarMode?: string }, calendar?: WorkCalendarPlan | null) {
  if (task.calendarMode !== 'WORKING_DAYS') return { nonWorkingStart: false, nonWorkingEnd: false };
  if (!calendar) throw new ProjectInputError('project_calendar_required', 409);
  return { nonWorkingStart: !workingDay(task.startDate, calendar), nonWorkingEnd: !workingDay(task.endDate, calendar) };
}
