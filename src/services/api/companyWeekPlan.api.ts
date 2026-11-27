import { apiClient } from '@/services/apiClient';
import { calendarAdvance, taskDate, taskIdentifier } from './projectTasks.api';
import { defaultPlanningTeams, validTeamList, type PlanningTeamDefinition } from './companyPlanningTeams.api';

export type WeekTask = { id: string; title: string; projectId: string; project: string; section: string | null; minutes: number | null };
export type AbsenceKind = 'VACATION' | 'SICKNESS';
export type PlanningTeam = string;

export async function writePlanningTeam(userId: string, team: PlanningTeam | null, previousTeam: PlanningTeam | null) {
  const { data } = await apiClient.put<{ data: { userId: string; team: PlanningTeam | null } }>(
    `/projects/week-plan/teams/${encodeURIComponent(userId)}`, { team, previousTeam }, { retries: 0 },
  );
  if (data?.userId !== userId || data.team !== team) throw new Error('Teamzuordnung nicht bestätigt.');
}

const absencePath = (userId: string) => `/projects/week-plan/absences/${encodeURIComponent(userId)}`;
export async function writePlanningAbsence(userId: string, period: { start: string; end: string; kind: AbsenceKind }) {
  const { data } = await apiClient.put<{ data: typeof period & { userId: string } }>(absencePath(userId), period, { retries: 0 });
  if (data?.userId !== userId || data.start !== period.start || data.end !== period.end || data.kind !== period.kind) throw new Error('Abwesenheit nicht bestätigt.');
}
export async function removePlanningAbsence(userId: string, date: string, kind: AbsenceKind) {
  const { data } = await apiClient.delete<{ data: { userId: string; date: string } }>(absencePath(userId), { body: JSON.stringify({ date, kind }), retries: 0 });
  if (data?.userId !== userId || data.date !== date) throw new Error('Entfernen nicht bestätigt.');
}
type WeekDay = { date: string; plannedMinutes: number; availableMinutes: number | null; overloadMinutes: number | null; reducedCapacity: boolean; absence?: AbsenceKind; tasks: WeekTask[] };
export type WeekRow = { id: string; name: string; team: PlanningTeam | null; missingPlans: number; unallocatedTasks: number; daily: WeekDay[] };
type CompanyWeekPlan = { schemaVersion: 1; organizationId: string; viewerId: string; start: string; end: string; dates: string[];
  teams?: PlanningTeamDefinition[]; closedDays?: Array<{ date: string; labels: string[] }>; rows: WeekRow[]; unassigned: WeekRow | null };

const dayMs = 86_400_000;
export function weekMonday(date: string) {
  if (!taskDate(date)) return null;
  const day = new Date(date);
  const monday = new Date(day.getTime() - ((day.getUTCDay() || 7) - 1) * dayMs).toISOString().slice(0, 10);
  return taskDate(monday) && calendarAdvance(monday, 6) ? monday : null;
}

export function shiftWeek(start: string, weeks: number) {
  const day = new Date(Date.parse(start) + weeks * 7 * dayMs);
  return day.getUTCFullYear() >= 1900 && day.getUTCFullYear() <= 9999 ? weekMonday(day.toISOString().slice(0, 10)) : null;
}

export function isoWeek(start: string) {
  const thursday = new Date(Date.parse(start) + 3 * dayMs);
  const year = thursday.getUTCFullYear();
  return { year, number: Math.ceil(((thursday.getTime() - Date.UTC(year, 0, 1)) / dayMs + 1) / 7) };
}

const minutes = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const nullableMinutes = (value: unknown) => value === null || minutes(value);

export async function getCompanyWeekPlan(organizationId: string, viewerId: string, start: string, signal: AbortSignal) {
  const { data } = await apiClient.get<{ data: CompanyWeekPlan }>(`/projects/week-plan?start=${encodeURIComponent(start)}`, { signal, retries: 0 });
  const dates = Array.from({ length: 7 }, (_, index) => calendarAdvance(start, index));
  const teams = data?.teams === undefined ? defaultPlanningTeams : data.teams;
  if (!validTeamList(teams, true)) throw new Error('Firmenteams im Wochenplan sind unvollständig.');
  const teamIds = new Set(teams.map(team => team.id));
  const validRow = (row: WeekRow) => !!row && typeof row.name === 'string' && !!row.name.trim() && minutes(row.missingPlans) && minutes(row.unallocatedTasks)
    && (row.team === null || (!!row.id && teamIds.has(row.team)))
    && Array.isArray(row.daily) && row.daily.length === 7 && row.daily.every((day, index) => day && day.date === dates[index] && minutes(day.plannedMinutes)
      && nullableMinutes(day.availableMinutes) && (day.absence === undefined || (!!row.id && ['VACATION', 'SICKNESS'].includes(day.absence) && day.availableMinutes === 0))
      && day.overloadMinutes === (day.availableMinutes === null ? null : Math.max(0, day.plannedMinutes - day.availableMinutes))
      && typeof day.reducedCapacity === 'boolean' && Array.isArray(day.tasks) && day.tasks.length <= 5000 && day.tasks.every(task => task && taskIdentifier(task.id)
        && taskIdentifier(task.projectId) && typeof task.title === 'string' && typeof task.project === 'string' && (task.section === null || typeof task.section === 'string') && nullableMinutes(task.minutes))
      && day.plannedMinutes === day.tasks.reduce((sum, task) => sum + (task.minutes ?? 0), 0));
  if (!data || data.schemaVersion !== 1 || data.organizationId !== organizationId || data.viewerId !== viewerId || data.start !== start || data.end !== dates[6]
    || !Array.isArray(data.dates) || data.dates.length !== 7 || data.dates.some((date, index) => date !== dates[index])
    || !Array.isArray(data.rows) || data.rows.length > 200 || !data.rows.every(row => validRow(row) && taskIdentifier(row.id))
    || new Set(data.rows.map(row => row.id)).size !== data.rows.length || (data.unassigned !== null && (!validRow(data.unassigned) || data.unassigned.id !== ''))) throw new Error('Wochenplan ist unvollständig.');
  if (data.closedDays !== undefined && (!Array.isArray(data.closedDays) || data.closedDays.length > 7
    || !data.closedDays.every(day => day && dates.includes(day.date) && Array.isArray(day.labels) && day.labels.length > 0
      && day.labels.every(label => typeof label === 'string' && !!label.trim())
      && data.rows.every(row => row.daily[dates.indexOf(day.date)].availableMinutes === 0))
    || new Set(data.closedDays.map(day => day.date)).size !== data.closedDays.length)) throw new Error('Schließtage im Wochenplan sind unvollständig.');
  return data;
}
