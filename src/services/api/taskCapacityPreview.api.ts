import { apiClient } from '@/services/apiClient';
import { calendarAdvance, taskDate, taskIdentifier, type CalendarMode } from './projectTasks.api';

export type TaskCapacityDraft = { start: string; end: string; assigneeId: string; plannedMinutes: number; version: number;
  calendarMode: CalendarMode; calendarVersion: number | null };
type CapacityDay = { date: string; availableMinutes: number | null; beforeMinutes: number; afterMinutes: number; proposedTaskMinutes: number; closed: boolean; absent: boolean };
export type TaskCapacityEstimate = { unknownDays: number; overbookedDays: number; overloadMinutes: number;
  freeMinutes: number; missingOtherPlans: number; unallocatedOtherTasks: number };
export type TaskCapacityAlternative = TaskCapacityEstimate & { assigneeId: string };
export type TaskCapacityDate = TaskCapacityEstimate & { start: string; end: string };
export type TaskCapacityMode = 'single' | 'team' | 'dates';
export type TaskCapacityResult = TaskCapacityDraft & { schemaVersion: 1; organizationId: string; viewerId: string; projectId: string; taskId: string;
  missingOtherPlans: number; unallocatedOtherTasks: number; unallocatedProposal: boolean; days: CapacityDay[];
  alternatives?: TaskCapacityAlternative[]; dateAlternatives?: TaskCapacityDate[] };
const nonnegative = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;

function estimateValid(row: TaskCapacityEstimate, activeDays: number) {
  return [row.unknownDays, row.overbookedDays, row.overloadMinutes, row.freeMinutes, row.missingOtherPlans, row.unallocatedOtherTasks].every(nonnegative)
    && row.unknownDays + row.overbookedDays <= activeDays && row.freeMinutes <= (activeDays - row.unknownDays - row.overbookedDays) * 1440
    && (row.overbookedDays === 0 ? row.overloadMinutes === 0 : row.overloadMinutes >= row.overbookedDays);
}

export async function getTaskCapacityPreview(organizationId: string, viewerId: string, projectId: string, taskId: string, draft: TaskCapacityDraft, signal: AbortSignal, mode: TaskCapacityMode = 'single') {
  const { start, end, assigneeId, plannedMinutes, version, calendarMode, calendarVersion } = draft;
  const { data } = await apiClient.get<{ data: TaskCapacityResult }>(`/projects/${encodeURIComponent(projectId)}/tasks/${encodeURIComponent(taskId)}/capacity-preview`, {
    signal, retries: 0, params: { start, end, assigneeId, minutes: plannedMinutes, version, calendarMode, calendarVersion: calendarVersion ?? undefined,
      ...(mode === 'team' ? { compareTeam: 1 } : {}), ...(mode === 'dates' ? { searchDates: 1 } : {}) },
  });
  const count = (Date.parse(end) - Date.parse(start)) / 86_400_000 + 1;
  if (!data || data.schemaVersion !== 1 || data.organizationId !== organizationId || data.viewerId !== viewerId
    || data.projectId !== projectId || data.taskId !== taskId || !Object.entries(draft).every(([key, value]) => data[key as keyof TaskCapacityDraft] === value)
    || !nonnegative(data.missingOtherPlans) || !nonnegative(data.unallocatedOtherTasks) || typeof data.unallocatedProposal !== 'boolean'
    || !Array.isArray(data.days) || count < 1 || count > 56 || data.days.length !== count
    || !data.days.every((day, index) => day && day.date === calendarAdvance(start, index)
      && (day.availableMinutes === null || (nonnegative(day.availableMinutes) && day.availableMinutes <= 1440))
      && nonnegative(day.beforeMinutes) && nonnegative(day.afterMinutes) && nonnegative(day.proposedTaskMinutes)
      && day.proposedTaskMinutes <= day.afterMinutes && day.afterMinutes - day.proposedTaskMinutes <= day.beforeMinutes
      && typeof day.closed === 'boolean' && typeof day.absent === 'boolean' && (!(day.closed || day.absent) || day.availableMinutes === 0))
    || data.days.reduce((total, day) => total + day.proposedTaskMinutes, 0) !== (data.unallocatedProposal ? 0 : plannedMinutes)
    || (data.unallocatedProposal && (plannedMinutes === 0 || calendarMode !== 'WORKING_DAYS'))) throw new Error('Kapazitätsvorschau ist unvollständig.');
  const activeDays = data.days.filter(day => day.proposedTaskMinutes > 0).length;
  const alternatives = data.alternatives;
  if (mode === 'team' ? !Array.isArray(alternatives) || alternatives.length > 199
    || !alternatives.every(row => row && taskIdentifier(row.assigneeId) && row.assigneeId !== assigneeId && estimateValid(row, activeDays))
    || new Set(alternatives.map(row => row.assigneeId)).size !== alternatives.length : alternatives !== undefined) throw new Error('Teamvergleich ist unvollständig.');
  const periods = data.dateAlternatives;
  if (mode === 'dates' ? !Array.isArray(periods) || periods.length > 28 || (activeDays === 0 && periods.length > 0)
    || !periods.every(row => row && taskDate(row.start) && taskDate(row.end) && row.start > start && row.end >= row.start
      && Date.parse(row.start) - Date.parse(start) <= 28 * 86_400_000 && Date.parse(row.end) - Date.parse(row.start) < 56 * 86_400_000
      && (calendarMode !== 'CALENDAR_DAYS' || Date.parse(row.end) - Date.parse(row.start) === (count - 1) * 86_400_000)
      && estimateValid(row, activeDays))
    || new Set(periods.map(row => row.start)).size !== periods.length : periods !== undefined) throw new Error('Terminvorschläge sind unvollständig.');
  return data;
}
