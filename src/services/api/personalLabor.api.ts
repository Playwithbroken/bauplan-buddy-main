import { apiClient, type ApiRequestOptions } from '@/services/apiClient';
export type OwnLaborEntry = { id: string; projectId: string; employeeId: string; employeeName: string; workDate: string; minutes: number; activity: string;
  status: 'PENDING' | 'APPROVED' | 'CANCELLED'; version: number; createdAt: string; approvedAt: string | null; cancelledAt: string | null; cancellationReason: string | null };
export type PersonalLaborReport = { schemaVersion: 1; source: 'central_personal_labor'; scope: 'SELF'; organizationId: string; projectId: string; viewerId: string; employeeId: string;
  asOfDate: string; generatedAt: string; canCreate: boolean; approvedMinutes: number; pendingMinutes: number;
  tasks: Array<{ id: string; title: string; status: 'TODO' | 'IN_PROGRESS' | 'DONE' }>;
  entries: Array<OwnLaborEntry & { ownRequestKey: string | null; canCancel: boolean }> };
export type PersonalLaborDraft = { workDate: string; minutes: number; activity: string; requestKey: string; taskId: string | null };
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const exact = (v: unknown, keys: string[]): v is Record<string, unknown> => obj(v) && Object.keys(v).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(v, key));
const text = (v: unknown, max = 500): v is string => typeof v === 'string' && !!v.trim() && v.length <= max;
const id = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v);
const whole = (v: unknown, max = Number.MAX_SAFE_INTEGER): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0 && v <= max;
const day = (v: unknown): v is string => typeof v === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const instant = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && Number.isFinite(Date.parse(v));
const entryKeys = ['id', 'projectId', 'employeeId', 'employeeName', 'workDate', 'minutes', 'activity', 'status', 'version', 'createdAt', 'approvedAt', 'cancelledAt', 'cancellationReason'];
function entry(v: unknown, projectId: string, employeeId: string, extra: string[] = []): v is OwnLaborEntry & Record<string, unknown> {
  if (!exact(v, [...entryKeys, ...extra]) || !id(v.id) || v.projectId !== projectId || v.employeeId !== employeeId || !text(v.employeeName, 300)
    || !day(v.workDate) || !whole(v.minutes, 1440) || v.minutes < 1 || !text(v.activity) || !whole(v.version) || v.version < 1 || !instant(v.createdAt) || !['PENDING', 'APPROVED', 'CANCELLED'].includes(String(v.status))) return false;
  if (v.status === 'PENDING' && v.approvedAt !== null) return false;
  if (v.status === 'APPROVED' ? !instant(v.approvedAt) : v.approvedAt !== null && !instant(v.approvedAt)) return false;
  return v.status === 'CANCELLED' ? instant(v.cancelledAt) && text(v.cancellationReason) : v.cancelledAt === null && v.cancellationReason === null;
}
export function isPersonalLaborReport(v: unknown, projectId: string, organizationId: string, viewerId: string): v is PersonalLaborReport {
  if (!exact(v, ['schemaVersion', 'source', 'scope', 'organizationId', 'projectId', 'viewerId', 'employeeId', 'asOfDate', 'generatedAt', 'canCreate', 'approvedMinutes', 'pendingMinutes', 'tasks', 'entries'])
    || v.schemaVersion !== 1 || v.source !== 'central_personal_labor' || v.scope !== 'SELF' || v.organizationId !== organizationId || v.projectId !== projectId || v.viewerId !== viewerId || !id(v.employeeId)
    || !day(v.asOfDate) || !instant(v.generatedAt) || typeof v.canCreate !== 'boolean' || !whole(v.approvedMinutes, 14400000) || !whole(v.pendingMinutes, 14400000)
    || !Array.isArray(v.tasks) || v.tasks.length > 1000 || (!v.canCreate && v.tasks.length > 0) || !Array.isArray(v.entries) || v.entries.length > 10000) return false;
  const tasks = new Set<string>(), ids = new Set<string>(), keys = new Set<string>(); let approved = 0, pending = 0;
  for (const task of v.tasks) {
    if (!exact(task, ['id', 'title', 'status']) || !id(task.id) || tasks.has(task.id) || !text(task.title, 200) || !['TODO', 'IN_PROGRESS', 'DONE'].includes(String(task.status))) return false;
    tasks.add(task.id);
  }
  for (const row of v.entries) {
    if (!entry(row, projectId, v.employeeId, ['ownRequestKey', 'canCancel']) || !obj(row) || ids.has(row.id) || row.workDate > v.asOfDate || row.canCancel !== (row.status === 'PENDING')
      || (row.ownRequestKey !== null && (!id(row.ownRequestKey) || keys.has(row.ownRequestKey)))) return false;
    ids.add(row.id); if (row.ownRequestKey !== null) keys.add(row.ownRequestKey as string);
    if (row.status === 'APPROVED') approved += row.minutes; if (row.status === 'PENDING') pending += row.minutes;
  }
  return approved === v.approvedMinutes && pending === v.pendingMinutes;
}
export async function getPersonalLabor(projectId: string, organizationId: string, viewerId: string, options?: ApiRequestOptions) {
  const response = await apiClient.get<{ data: unknown }>(`/projects/${encodeURIComponent(projectId)}/my-labor`, { ...options, retries: 0 });
  if (!isPersonalLaborReport(response.data, projectId, organizationId, viewerId)) throw new Error('personal_labor_report_invalid');
  return response.data;
}
export function isPersonalLaborDraft(draft: unknown): draft is PersonalLaborDraft {
  return exact(draft, ['workDate', 'minutes', 'activity', 'requestKey', 'taskId']) && day(draft.workDate) && whole(draft.minutes, 1440) && draft.minutes > 0 && text(draft.activity) && id(draft.requestKey) && (draft.taskId === null || id(draft.taskId));
}
export async function createPersonalLabor(projectId: string, employeeId: string, draft: PersonalLaborDraft) {
  if (!isPersonalLaborDraft(draft)) throw new Error('personal_labor_input_invalid');
  const response = await apiClient.post<{ data: unknown }>(`/projects/${encodeURIComponent(projectId)}/labor`, draft, { retries: 0 });
  if (!entry(response.data, projectId, employeeId) || response.data.workDate !== draft.workDate || response.data.minutes !== draft.minutes || response.data.activity !== draft.activity.trim()) throw new Error('personal_labor_response_invalid');
  return response.data;
}
export async function cancelPersonalLabor(projectId: string, employeeId: string, row: OwnLaborEntry, reason: string) {
  if (row.projectId !== projectId || row.employeeId !== employeeId || row.status !== 'PENDING' || !id(row.id) || !whole(row.version) || row.version < 1 || !text(reason)) throw new Error('personal_labor_cancel_invalid');
  const response = await apiClient.post<{ data: unknown }>(`/projects/${encodeURIComponent(projectId)}/labor/${encodeURIComponent(row.id)}/cancel`, { expectedVersion: row.version, reason: reason.trim() }, { retries: 0 });
  if (!entry(response.data, projectId, employeeId) || response.data.id !== row.id || response.data.status !== 'CANCELLED' || response.data.version !== row.version + 1) throw new Error('personal_labor_response_invalid');
  return response.data;
}
