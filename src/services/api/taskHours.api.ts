import { apiClient, type ApiRequestOptions } from '@/services/apiClient';
type Count = { entries: number; minutes: number };
type Actual = { approved: Count; pending: Count; cancelled: Count };
type Comparison = { deltaMinutes: number | null; remainingMinutes: number | null; consumedBasisPoints: number | null };
export type TaskHoursReport = { schemaVersion: 1; source: 'central_task_hours'; organizationId: string; projectId: string; viewerId: string; scope: 'PROJECT' | 'SELF';
  asOfDate: string; generatedAt: string; attribution: 'EXPLICIT_IMMUTABLE_TASK_ID'; total: Actual; unassigned: Actual; outsideView: Actual;
  tasks: Array<{ taskId: string; title: string; status: 'TODO' | 'IN_PROGRESS' | 'DONE' | 'CANCELLED'; plannedMinutes: number | null; actual: Actual; comparison: Comparison }> };
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const exact = (v: unknown, keys: string[]): v is Record<string, unknown> => obj(v) && Object.keys(v).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(v, key));
const whole = (v: unknown, max: number): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
const count = (v: unknown): v is Count => exact(v, ['entries', 'minutes']) && whole(v.entries, 10000) && whole(v.minutes, v.entries * 1440) && v.minutes >= v.entries;
const actual = (v: unknown): v is Actual => exact(v, ['approved', 'pending', 'cancelled']) && count(v.approved) && count(v.pending) && count(v.cancelled);
export function isTaskHoursReport(v: unknown, id: string, organizationId: string, viewerId: string, scope: 'PROJECT' | 'SELF'): v is TaskHoursReport {
  if (!exact(v, ['schemaVersion', 'source', 'organizationId', 'projectId', 'viewerId', 'scope', 'asOfDate', 'generatedAt', 'attribution', 'total', 'unassigned', 'outsideView', 'tasks'])
    || v.schemaVersion !== 1 || v.source !== 'central_task_hours' || v.projectId !== id || v.organizationId !== organizationId || v.viewerId !== viewerId || v.scope !== scope || v.attribution !== 'EXPLICIT_IMMUTABLE_TASK_ID'
    || typeof v.asOfDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.asOfDate) || v.asOfDate < '1900-01-01' || !Number.isFinite(Date.parse(v.asOfDate)) || new Date(v.asOfDate).toISOString().slice(0, 10) !== v.asOfDate
    || typeof v.generatedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(v.generatedAt) || !Number.isFinite(Date.parse(v.generatedAt))
    || !actual(v.total) || !actual(v.unassigned) || !actual(v.outsideView) || !Array.isArray(v.tasks) || v.tasks.length > 1000) return false;
  const total = v.total as Actual, unassigned = v.unassigned as Actual, outside = v.outsideView as Actual, ids = new Set<string>(), parts = [unassigned, outside];
  if (total.approved.entries + total.pending.entries + total.cancelled.entries > 10000 || (scope === 'PROJECT' && Object.values(outside).some(bucket => bucket.entries !== 0 || bucket.minutes !== 0))) return false;
  for (const row of v.tasks) {
    if (!exact(row, ['taskId', 'title', 'status', 'plannedMinutes', 'actual', 'comparison']) || typeof row.taskId !== 'string' || !row.taskId || row.taskId.length > 128 || ids.has(row.taskId)
      || typeof row.title !== 'string' || !row.title.trim() || row.title.length > 200 || !['TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED'].includes(String(row.status))
      || (row.plannedMinutes !== null && !whole(row.plannedMinutes, 600000)) || !actual(row.actual) || !exact(row.comparison, ['deltaMinutes', 'remainingMinutes', 'consumedBasisPoints'])) return false;
    const approved = row.actual.approved.minutes, budget = row.status === 'CANCELLED' ? null : row.plannedMinutes as number | null;
    if (row.comparison.deltaMinutes !== (budget === null ? null : approved - budget) || row.comparison.remainingMinutes !== (budget === null ? null : Math.max(0, budget - approved))
      || row.comparison.consumedBasisPoints !== (budget === null || budget === 0 ? null : Math.round(approved * 10000 / budget))) return false;
    ids.add(row.taskId); parts.push(row.actual);
  }
  return (['approved', 'pending', 'cancelled'] as const).every(status => (['entries', 'minutes'] as const).every(field => parts.reduce((sum, part) => sum + part[status][field], 0) === total[status][field]));
}
export async function getTaskHours(id: string, organizationId: string, viewerId: string, scope: 'PROJECT' | 'SELF', options?: ApiRequestOptions) {
  const response = await apiClient.get<{ data: unknown }>(`/projects/${encodeURIComponent(id)}/task-hours`, { ...options, retries: 0 });
  if (!isTaskHoursReport(response.data, id, organizationId, viewerId, scope)) throw new Error('task_hours_report_invalid');
  return response.data;
}
