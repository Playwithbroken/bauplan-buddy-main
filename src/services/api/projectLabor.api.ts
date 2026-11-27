import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

export type ProjectLaborEntry = {
  id: string; projectId: string; employeeId: string; employeeName: string; workDate: string; minutes: number; activity: string;
  status: 'PENDING' | 'APPROVED' | 'CANCELLED'; version: number; createdAt: string; approvedAt: string | null; cancelledAt: string | null;
  cancellationReason: string | null; hourlyCostRate: string | null; laborCost: string | null; currency: 'EUR' | null; taskId: string | null;
  quoteItemId?: string | null;
  quoteAssignmentVersion?: number;
};
export type ProjectLaborOffer = {
  quoteId: string; quoteNumber: string; canAssign: boolean;
  canLearn?: boolean;
  positions: { positionId: string; position: number; title: string; plannedMinutes: number | null; plannedNet: string | null }[];
};
export type ProjectLaborReport = {
  schemaVersion: 2; source: 'central_project_labor'; scope: 'PROJECT'; organizationId: string;
  project: { id: string; name: string; number: string }; generatedAt: string; asOfDate: string;
  approvedMinutes: number; pendingMinutes: number; approvedLaborCost: string; currency: 'EUR'; entries: ProjectLaborEntry[];
  offer?: ProjectLaborOffer | null;
};
export type LaborPerson = { id: string; name: string };
export type LaborDraft = { employeeId: string; workDate: string; minutes: number; activity: string; requestKey: string; taskId?: string | null };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max = 500): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const whole = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const money = (v: unknown): v is string => typeof v === 'string' && /^(0|[1-9]\d{0,11})\.\d{2}$/.test(v);
const cents = (v: string) => BigInt(v.replace('.', ''));
const date = (v: unknown): v is string => typeof v === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const instant = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && Number.isFinite(Date.parse(v));
export function isLaborEntry(v: unknown, projectId: string): v is ProjectLaborEntry {
  if (!object(v) || !text(v.id, 128) || v.projectId !== projectId || !text(v.employeeId, 128) || !text(v.employeeName, 300) || !date(v.workDate)
    || !whole(v.minutes) || v.minutes < 1 || v.minutes > 1440 || !text(v.activity) || !whole(v.version) || v.version < 1 || !instant(v.createdAt)
    || !['PENDING', 'APPROVED', 'CANCELLED'].includes(String(v.status)) || (v.taskId !== null && !text(v.taskId, 128))
    || (v.quoteAssignmentVersion !== undefined && !whole(v.quoteAssignmentVersion))
    || (v.quoteItemId != null && (!text(v.quoteItemId, 128) || v.status === 'PENDING' ||
      typeof v.quoteAssignmentVersion !== 'number' || v.quoteAssignmentVersion < 1))) return false;
  if (v.status === 'CANCELLED' ? !instant(v.cancelledAt) || !text(v.cancellationReason) : v.cancelledAt !== null || v.cancellationReason !== null) return false;
  if (v.approvedAt === null) return v.status !== 'APPROVED' && v.hourlyCostRate === null && v.laborCost === null && v.currency === null;
  return v.status !== 'PENDING' && instant(v.approvedAt) && money(v.hourlyCostRate) && cents(v.hourlyCostRate) > 0n && cents(v.hourlyCostRate) <= 100000n
    && money(v.laborCost) && v.currency === 'EUR' && (cents(v.hourlyCostRate) * BigInt(v.minutes) + 30n) / 60n === cents(v.laborCost);
}
function isLaborOffer(v: unknown): v is ProjectLaborOffer {
  return object(v) && text(v.quoteId, 128) && text(v.quoteNumber, 120) && typeof v.canAssign === 'boolean' &&
    (v.canLearn === undefined || typeof v.canLearn === 'boolean') &&
    Array.isArray(v.positions) && v.positions.length > 0 && v.positions.length <= 500 &&
    v.positions.every(row => object(row) && text(row.positionId, 128) && whole(row.position) && Number(row.position) > 0 &&
      text(row.title, 200) && (row.plannedMinutes === null ? row.plannedNet === null : whole(row.plannedMinutes) && money(row.plannedNet))) &&
    new Set(v.positions.map(row => row.positionId)).size === v.positions.length;
}
export function isProjectLaborReport(v: unknown, projectId: string, organizationId: string): v is ProjectLaborReport {
  if (!object(v) || v.schemaVersion !== 2 || v.source !== 'central_project_labor' || v.scope !== 'PROJECT' || v.organizationId !== organizationId
    || !object(v.project) || v.project.id !== projectId || !text(v.project.name) || !text(v.project.number) || !instant(v.generatedAt) || !date(v.asOfDate)
    || !whole(v.approvedMinutes) || !whole(v.pendingMinutes) || !money(v.approvedLaborCost) || v.currency !== 'EUR'
    || (v.offer != null && !isLaborOffer(v.offer))
    || !Array.isArray(v.entries) || v.entries.length > 10000 || !v.entries.every(entry => isLaborEntry(entry, projectId) && entry.workDate <= String(v.asOfDate))) return false;
  const entries = v.entries as ProjectLaborEntry[];
  const approved = entries.filter(entry => entry.status === 'APPROVED');
  return new Set(entries.map(entry => entry.id)).size === entries.length
    && approved.reduce((sum, entry) => sum + entry.minutes, 0) === v.approvedMinutes
    && entries.filter(entry => entry.status === 'PENDING').reduce((sum, entry) => sum + entry.minutes, 0) === v.pendingMinutes
    && approved.reduce((sum, entry) => sum + cents(entry.laborCost!), 0n) === cents(v.approvedLaborCost);
}
const path = (id: string) => `/projects/${encodeURIComponent(id)}/labor`;
export async function getProjectLaborReport(id: string, organizationId: string, options?: ApiRequestOptions) {
  const response = await apiClient.get<{ data: unknown }>(path(id), { ...options, retries: 0 });
  if (!isProjectLaborReport(response.data, id, organizationId)) throw new Error('project_labor_report_invalid');
  return response.data;
}
export async function getLaborPeople(id: string, options?: ApiRequestOptions): Promise<LaborPerson[]> {
  const response = await apiClient.get<{ data: unknown }>(path(id) + '/people', { ...options, retries: 0 });
  if (!Array.isArray(response.data) || response.data.length > 1000 || !response.data.every(person => object(person) && text(person.id, 128) && text(person.name, 300))
    || new Set(response.data.map(person => person.id)).size !== response.data.length) throw new Error('project_labor_people_invalid');
  return response.data as LaborPerson[];
}
async function mutate(id: string, suffix: string, body: unknown, options?: ApiRequestOptions): Promise<ProjectLaborEntry> {
  const response = await apiClient.post<{ data: unknown }>(path(id) + suffix, body, { ...options, retries: 0 });
  if (!isLaborEntry(response.data, id)) throw new Error('project_labor_response_invalid');
  return response.data;
}
export const createLaborEntry = (id: string, body: LaborDraft, options?: ApiRequestOptions) => mutate(id, '', body, options);
export const approveLaborEntry = (id: string, entry: ProjectLaborEntry, hourlyCostRate: string, options?: ApiRequestOptions) =>
  mutate(id, `/${encodeURIComponent(entry.id)}/approve`, { expectedVersion: entry.version, hourlyCostRate, currency: 'EUR' }, options);
export const cancelLaborEntry = (id: string, entry: ProjectLaborEntry, reason: string, options?: ApiRequestOptions) =>
  mutate(id, `/${encodeURIComponent(entry.id)}/cancel`, { expectedVersion: entry.version, reason }, options);
export async function assignLaborOfferPosition(id: string, entry: ProjectLaborEntry, positionId: string | null, options?: ApiRequestOptions) {
  const expectedAssignmentVersion = entry.quoteAssignmentVersion ?? 0;
  const saved = await mutate(id, `/${encodeURIComponent(entry.id)}/offer-position`, {
    expectedVersion: entry.version, expectedAssignmentVersion, positionId,
  }, options);
  if (saved.id !== entry.id || saved.status !== 'APPROVED' || saved.quoteItemId !== positionId || saved.version !== entry.version ||
    saved.quoteAssignmentVersion !== expectedAssignmentVersion + ((entry.quoteItemId ?? null) === positionId ? 0 : 1)) throw new Error('project_labor_response_invalid');
  return saved;
}
