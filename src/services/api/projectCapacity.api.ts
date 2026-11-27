import { apiClient } from '@/services/apiClient';
import { taskDate, taskIdentifier } from './projectTasks.api';

export type CapacityPlan = { weeklyMinutes: number[]; exceptions: Array<{ date: string; minutes: number }> };
export type CapacityProfile = CapacityPlan & { version: number; changes: Array<{ version: number; reason: string; createdAt: string }> };
export type CapacityDay = { date: string; plannedMinutes: number; projectMinutes: number; availableMinutes: number | null; overloadMinutes: number | null; absent?: true; closed?: true };
export type CapacityMember = { userId: string; name: string; memberActive: boolean; accountActive: boolean; canManage: boolean; profile: CapacityProfile | null;
  missingPlans: number; unallocatedTasks: number; unallocatedMinutes: number; complete: boolean; plannedMinutes: number; projectMinutes: number; availableMinutes: number | null; overloadMinutes: number | null; daily: CapacityDay[] };
export type CapacityReport = { schemaVersion: 1; source: 'central_project_capacity'; organizationId: string; projectId: string; viewerId: string; scope: 'PROJECT' | 'SELF'; canManage: boolean;
  start: string; end: string; days: 7 | 14 | 28; allocationBasis: 'EVEN_ELIGIBLE_DAYS_IN_TASK_SPAN'; loadScope: 'ALL_OPEN_NON_ARCHIVED_COMPANY_PROJECTS'; unassignedTasks: number | null; members: CapacityMember[] };
export type CapacityWrite = { projectId: string; userId: string; data: CapacityPlan & { version: number; reason: string } };
const unwrap = <T,>(value: T | { data: T }): T => (value as { data: T })?.data ?? value as T;
const integer = (value: unknown, max = 3_000_000_000): value is number => Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) <= max;
export function capacityPlanValid(value: unknown): value is CapacityPlan {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const plan = value as CapacityPlan;
  return Array.isArray(plan.weeklyMinutes) && plan.weeklyMinutes.length === 7 && plan.weeklyMinutes.every(value => integer(value, 1440))
    && Array.isArray(plan.exceptions) && plan.exceptions.length <= 366 && new Set(plan.exceptions.map(entry => entry?.date)).size === plan.exceptions.length
    && plan.exceptions.every(entry => !!entry && typeof entry === 'object' && Object.keys(entry).every(key => ['date', 'minutes'].includes(key)) && taskDate(entry.date) && integer(entry.minutes, 1440));
}
/** Blank means unknown, not zero. Hours:minutes or exact decimal hours, always whole minutes. */
export function parsePlanMinutes(text: string): number | null | undefined {
  const value = text.trim(); if (!value) return null;
  const match = /^(\d{1,5})(?::([0-5]\d)|[.,](\d{1,2}))?$/.exec(value); if (!match) return undefined;
  const fractional = match[2] === undefined ? (match[3] ? Number(match[3]) * 60 / (10 ** match[3].length) : 0) : Number(match[2]);
  const result = Number(match[1]) * 60 + fractional;
  return integer(result, 600000) ? result : undefined;
}
export const formatPlanMinutes = (minutes: number | null) => minutes === null ? 'Nicht erfasst' : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')} h`;
export const minuteInput = (minutes: number | null) => minutes === null ? '' : `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`;
export async function getProjectCapacity(projectId: string, start?: string, days: 7 | 14 | 28 = 14): Promise<CapacityReport> {
  if ((start !== undefined && !taskDate(start)) || ![7, 14, 28].includes(days)) throw new Error('Kapazitätszeitraum ist ungültig.');
  const query = new URLSearchParams({ days: String(days), ...(start ? { start } : {}) });
  const data = unwrap(await apiClient.get<CapacityReport | { data: CapacityReport }>(`/projects/${encodeURIComponent(projectId)}/capacity?${query}`));
  const invalid = () => { throw new Error('Kapazitätsstand ist unvollständig oder widersprüchlich.'); };
  if (!data || data.schemaVersion !== 1 || data.source !== 'central_project_capacity' || data.projectId !== projectId || !taskIdentifier(data.organizationId) || !taskIdentifier(data.viewerId)
    || !['PROJECT', 'SELF'].includes(data.scope) || typeof data.canManage !== 'boolean' || (data.scope === 'SELF' && data.canManage) || !taskDate(data.start) || !taskDate(data.end)
    || data.days !== days || (start !== undefined && data.start !== start) || Date.parse(data.end) - Date.parse(data.start) !== (days - 1) * 86400000
    || data.allocationBasis !== 'EVEN_ELIGIBLE_DAYS_IN_TASK_SPAN' || data.loadScope !== 'ALL_OPEN_NON_ARCHIVED_COMPANY_PROJECTS'
    || (data.scope === 'SELF' ? data.unassignedTasks !== null : !integer(data.unassignedTasks)) || !Array.isArray(data.members) || data.members.length > 200
    || (data.scope === 'SELF' && data.members.length > 1) || new Set(data.members.map(member => member?.userId)).size !== data.members.length) return invalid();
  for (const member of data.members) {
    if (!member || !taskIdentifier(member.userId) || typeof member.name !== 'string' || !member.name.trim() || ![member.memberActive, member.accountActive, member.canManage, member.complete].every(value => typeof value === 'boolean')
      || (member.canManage && (!data.canManage || !member.memberActive || !member.accountActive)) || ![member.missingPlans, member.unallocatedTasks, member.unallocatedMinutes, member.plannedMinutes, member.projectMinutes].every(value => integer(value))
      || member.projectMinutes > member.plannedMinutes || !Array.isArray(member.daily) || member.daily.length !== days) return invalid();
    const profile = member.profile;
    if (profile !== null && (!capacityPlanValid(profile) || !integer(profile.version, 2147483647) || profile.version < 1 || !Array.isArray(profile.changes)
      || profile.changes.length !== (data.scope === 'SELF' ? 0 : Math.min(profile.version, 10)) || profile.changes.some((change, index) => !change || change.version !== profile.version - index
        || typeof change.reason !== 'string' || !change.reason.trim() || change.reason.length > 500 || typeof change.createdAt !== 'string' || !Number.isFinite(Date.parse(change.createdAt))))) return invalid();
    if (member.complete !== (!!profile && member.accountActive && member.memberActive && member.missingPlans === 0 && member.unallocatedTasks === 0) || (member.unallocatedTasks === 0) !== (member.unallocatedMinutes === 0)) return invalid();
    for (const [index, day] of member.daily.entries()) {
      const expectedDate = new Date(Date.parse(data.start) + index * 86400000).toISOString().slice(0, 10);
      const available = (day?.absent === true || day?.closed === true) && member.accountActive ? 0 : profile && member.accountActive ? profile.exceptions.find(entry => entry.date === expectedDate)?.minutes ?? profile.weeklyMinutes[(new Date(expectedDate).getUTCDay() || 7) - 1] : null;
      if (!day || day.date !== expectedDate || [day.absent, day.closed].some(flag => flag !== undefined && (flag !== true || !member.accountActive)) || !integer(day.plannedMinutes) || !integer(day.projectMinutes) || day.projectMinutes > day.plannedMinutes || day.availableMinutes !== available
        || day.overloadMinutes !== (available === null ? null : Math.max(0, day.plannedMinutes - available))) return invalid();
    }
    if (member.plannedMinutes !== member.daily.reduce((sum, day) => sum + day.plannedMinutes, 0) || member.projectMinutes !== member.daily.reduce((sum, day) => sum + day.projectMinutes, 0)
      || member.availableMinutes !== (profile && member.accountActive ? member.daily.reduce((sum, day) => sum + day.availableMinutes!, 0) : null)
      || member.overloadMinutes !== (profile && member.accountActive ? member.daily.reduce((sum, day) => sum + day.overloadMinutes!, 0) : null)) return invalid();
  }
  return data;
}
export async function writeUserCapacity(write: CapacityWrite) {
  if (!capacityPlanValid(write.data) || !integer(write.data.version, 2147483646) || typeof write.data.reason !== 'string' || !write.data.reason.trim() || write.data.reason.length > 500) throw new Error('Kapazitätsplan ist ungültig.');
  const result = unwrap(await apiClient.put<{ userId: string; version: number } | { data: { userId: string; version: number } }>(`/projects/${encodeURIComponent(write.projectId)}/capacity/${encodeURIComponent(write.userId)}`, write.data, { retries: 0 }));
  if (!result || result.userId !== write.userId || !integer(result.version, 2147483647) || result.version < 1 || ![write.data.version, write.data.version + 1].includes(result.version)) throw new Error('Kapazitätsspeicherung nicht bestätigt.');
  return result;
}
