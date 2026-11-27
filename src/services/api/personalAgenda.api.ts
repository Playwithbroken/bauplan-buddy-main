import { apiClient, type ApiRequestOptions } from '@/services/apiClient';
export const berlinToday = (now = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
export type AgendaPerson = { id: string; name: string };
export type AgendaProject = { id: string; name: string; number: string };
export type AgendaEntry = {
  id: string; title: string; description: string; location: string; date: string; startTime: string | null; endTime: string | null;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED'; version: number; createdAt: string; updatedAt: string;
  project: AgendaProject | null; assignees: AgendaPerson[]; canManage: boolean; changeReason: string | null;
};
export type AgendaReport = {
  schemaVersion: 1; source: 'central_company_appointments'; organizationId: string; viewerId: string; date: string;
  timeZone: 'Europe/Berlin'; scope: 'SELF' | 'COMPANY'; canReadCompany: boolean; generatedAt: string; entries: AgendaEntry[];
};
export type AgendaOptions = { organizationId: string; viewerId: string; selfId: string; canReadCompany: boolean; people: AgendaPerson[]; projects: AgendaProject[] };
export type AgendaDraft = { title: string; description: string; location: string; date: string; startTime: string | null; endTime: string | null; projectId: string | null; assigneeIds: string[]; requestKey: string };
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number, empty = false): v is string => typeof v === 'string' && v.length <= max && (empty || v.trim().length > 0);
const whole = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 1;
const instant = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && Number.isFinite(Date.parse(v));
export const validAgendaDate = (v: unknown): v is string => typeof v === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v;
const person = (v: unknown): v is AgendaPerson => object(v) && text(v.id, 128) && text(v.name, 300);
const project = (v: unknown): v is AgendaProject => object(v) && text(v.id, 128) && text(v.name, 500) && text(v.number, 128);
const time = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export function isAgendaEntry(v: unknown): v is AgendaEntry {
  return object(v) && text(v.id, 128) && text(v.title, 160) && text(v.description, 2000, true) && text(v.location, 300, true)
    && validAgendaDate(v.date) && ((v.startTime === null && v.endTime === null) || time(v.startTime) && time(v.endTime) && v.startTime < v.endTime)
    && ['SCHEDULED', 'COMPLETED', 'CANCELLED'].includes(String(v.status)) && whole(v.version) && instant(v.createdAt) && instant(v.updatedAt)
    && (v.project === null || project(v.project)) && typeof v.canManage === 'boolean'
    && Array.isArray(v.assignees) && v.assignees.length > 0 && v.assignees.length <= 50 && v.assignees.every(person)
    && new Set(v.assignees.map(member => member.id)).size === v.assignees.length
    && (v.status === 'SCHEDULED' ? v.changeReason === null : text(v.changeReason, 500));
}
export function isAgendaReport(v: unknown, organizationId: string, viewerId: string, date: string, scope: 'SELF' | 'COMPANY'): v is AgendaReport {
  return object(v) && v.schemaVersion === 1 && v.source === 'central_company_appointments' && v.organizationId === organizationId && v.viewerId === viewerId
    && v.date === date && validAgendaDate(v.date) && v.timeZone === 'Europe/Berlin' && v.scope === scope && typeof v.canReadCompany === 'boolean'
    && (scope !== 'COMPANY' || v.canReadCompany === true) && instant(v.generatedAt) && Array.isArray(v.entries) && v.entries.length <= 500
    && v.entries.every(entry => isAgendaEntry(entry) && entry.date === date) && new Set(v.entries.map(entry => entry.id)).size === v.entries.length;
}
export async function getPersonalAgenda(organizationId: string, viewerId: string, date: string, scope: 'SELF' | 'COMPANY', options?: ApiRequestOptions): Promise<AgendaReport> {
  const response = await apiClient.get<{ data: unknown }>('/projects/agenda', { ...options, params: { date, scope: scope === 'SELF' ? 'self' : 'company' }, retries: 0 });
  if (!isAgendaReport(response.data, organizationId, viewerId, date, scope)) throw new Error('agenda_response_invalid');
  return response.data;
}
export async function getAgendaOptions(organizationId: string, viewerId: string, options?: ApiRequestOptions): Promise<AgendaOptions> {
  const response = await apiClient.get<{ data: unknown }>('/projects/agenda/options', { ...options, retries: 0 }); const v = response.data;
  if (!object(v) || v.organizationId !== organizationId || v.viewerId !== viewerId || !text(v.selfId, 128) || typeof v.canReadCompany !== 'boolean'
    || !Array.isArray(v.people) || v.people.length > 1000 || !v.people.every(person) || new Set(v.people.map(item => item.id)).size !== v.people.length
    || !v.people.some(item => item.id === v.selfId) || !v.canReadCompany && (v.people.length !== 1 || v.people[0].id !== v.selfId)
    || !Array.isArray(v.projects) || v.projects.length > 1000 || !v.projects.every(project) || new Set(v.projects.map(item => item.id)).size !== v.projects.length) throw new Error('agenda_options_invalid');
  return v as AgendaOptions;
}
export async function createAgendaEntry(body: AgendaDraft): Promise<AgendaEntry> {
  const response = await apiClient.post<{ data: unknown }>('/projects/agenda', body, { retries: 0 });
  const entry = response.data;
  if (!isAgendaEntry(entry) || entry.title !== body.title.trim() || entry.description !== body.description.trim() || entry.location !== body.location.trim()
    || entry.date !== body.date || entry.startTime !== body.startTime || entry.endTime !== body.endTime || (entry.project?.id ?? null) !== body.projectId
    || JSON.stringify(entry.assignees.map(person => person.id).sort()) !== JSON.stringify([...body.assigneeIds].sort())) throw new Error('agenda_write_response_invalid');
  return entry;
}
export async function changeAgendaStatus(entry: AgendaEntry, status: 'COMPLETED' | 'CANCELLED', reason: string): Promise<AgendaEntry> {
  const response = await apiClient.post<{ data: unknown }>(`/projects/agenda/${encodeURIComponent(entry.id)}/status`, { expectedVersion: entry.version, status, reason }, { retries: 0 });
  if (!isAgendaEntry(response.data) || response.data.id !== entry.id || response.data.status !== status || response.data.version !== entry.version + 1) throw new Error('agenda_write_response_invalid'); return response.data;
}
