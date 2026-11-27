import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

type Count = { entries: number; minutes: number };
export type ProjectHoursReport = {
  schemaVersion: 1; source: 'central_project_hours'; organizationId: string; projectId: string; viewerId: string; scope: 'PROJECT' | 'SELF';
  generatedAt: string; asOfDate: string; planBasis: 'CURRENT_NON_CANCELLED_TASK_ESTIMATES'; actualBasis: 'APPROVED_PROJECT_LABOR_ENTRIES'; attribution: 'PROJECT_ONLY_NO_TASK_MATCH';
  plan: { taskCount: number; estimatedTasks: number; missingTasks: number; cancelledTasks: number; knownMinutes: number; budgetMinutes: number | null };
  actual: { approved: Count; pending: Count; cancelled: Count };
  comparison: { deltaMinutes: number | null; remainingMinutes: number | null; consumedBasisPoints: number | null };
  months: Array<{ month: string; approvedMinutes: number; pendingMinutes: number; approvedEntries: number; pendingEntries: number }>;
};
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const exact = (value: unknown, keys: string[]): value is Record<string, unknown> => object(value) && Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value, key));
const whole = (value: unknown, max: number): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max;
const day = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const count = (value: unknown): value is Count => exact(value, ['entries', 'minutes']) && whole(value.entries, 10000) && whole(value.minutes, value.entries * 1440) && value.minutes >= value.entries;
export function isProjectHoursReport(value: unknown, projectId: string, organizationId: string, viewerId: string, scope: 'PROJECT' | 'SELF'): value is ProjectHoursReport {
  if (!exact(value, ['schemaVersion', 'source', 'organizationId', 'projectId', 'viewerId', 'scope', 'generatedAt', 'asOfDate', 'planBasis', 'actualBasis', 'attribution', 'plan', 'actual', 'comparison', 'months'])
    || value.schemaVersion !== 1 || value.source !== 'central_project_hours' || value.projectId !== projectId || value.organizationId !== organizationId || value.viewerId !== viewerId || value.scope !== scope
    || value.planBasis !== 'CURRENT_NON_CANCELLED_TASK_ESTIMATES' || value.actualBasis !== 'APPROVED_PROJECT_LABOR_ENTRIES' || value.attribution !== 'PROJECT_ONLY_NO_TASK_MATCH'
    || !day(value.asOfDate) || typeof value.generatedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(value.generatedAt) || !Number.isFinite(Date.parse(value.generatedAt))
    || !exact(value.plan, ['taskCount', 'estimatedTasks', 'missingTasks', 'cancelledTasks', 'knownMinutes', 'budgetMinutes'])
    || !exact(value.actual, ['approved', 'pending', 'cancelled']) || !count(value.actual.approved) || !count(value.actual.pending) || !count(value.actual.cancelled)
    || !exact(value.comparison, ['deltaMinutes', 'remainingMinutes', 'consumedBasisPoints']) || !Array.isArray(value.months) || value.months.length > 1200) return false;
  const plan = value.plan, actual = value.actual as ProjectHoursReport['actual'];
  if (!whole(plan.taskCount, 1000) || !whole(plan.estimatedTasks, plan.taskCount) || !whole(plan.missingTasks, plan.taskCount) || plan.estimatedTasks + plan.missingTasks !== plan.taskCount
    || !whole(plan.cancelledTasks, 1000 - plan.taskCount) || !whole(plan.knownMinutes, plan.estimatedTasks * 600000)
    || actual.approved.entries + actual.pending.entries + actual.cancelled.entries > 10000) return false;
  const budget = plan.taskCount > 0 && plan.missingTasks === 0 ? plan.knownMinutes : null;
  if (plan.budgetMinutes !== budget || value.comparison.deltaMinutes !== (budget === null ? null : actual.approved.minutes - budget)
    || value.comparison.remainingMinutes !== (budget === null ? null : Math.max(0, budget - actual.approved.minutes))
    || value.comparison.consumedBasisPoints !== (budget === null || budget === 0 ? null : Math.round(actual.approved.minutes * 10000 / budget))) return false;
  let previous = '9999-99', approvedMinutes = 0, pendingMinutes = 0, approvedEntries = 0, pendingEntries = 0;
  for (const row of value.months) {
    if (!exact(row, ['month', 'approvedMinutes', 'pendingMinutes', 'approvedEntries', 'pendingEntries']) || typeof row.month !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(row.month)
      || row.month > value.asOfDate.slice(0, 7) || row.month >= previous || !whole(row.approvedEntries, 10000) || !whole(row.pendingEntries, 10000)
      || row.approvedEntries + row.pendingEntries === 0 || !whole(row.approvedMinutes, row.approvedEntries * 1440) || row.approvedMinutes < row.approvedEntries
      || !whole(row.pendingMinutes, row.pendingEntries * 1440) || row.pendingMinutes < row.pendingEntries) return false;
    previous = row.month; approvedMinutes += row.approvedMinutes; pendingMinutes += row.pendingMinutes; approvedEntries += row.approvedEntries; pendingEntries += row.pendingEntries;
  }
  return approvedMinutes === actual.approved.minutes && pendingMinutes === actual.pending.minutes && approvedEntries === actual.approved.entries && pendingEntries === actual.pending.entries;
}
export async function getProjectHours(id: string, organizationId: string, viewerId: string, scope: 'PROJECT' | 'SELF', options?: ApiRequestOptions) {
  const response = await apiClient.get<{ data: unknown }>(`/projects/${encodeURIComponent(id)}/hours-comparison`, { ...options, retries: 0 });
  if (!isProjectHoursReport(response.data, id, organizationId, viewerId, scope)) throw new Error('project_hours_report_invalid');
  return response.data;
}
