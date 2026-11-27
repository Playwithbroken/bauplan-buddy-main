import { apiClient, type ApiRequestOptions } from '@/services/apiClient';
import type { LaborExperienceCandidate, LaborExperienceReference } from '../../../backend/common/src/laborExperience';

type Review = { organizationId: string; projectId: string; positionId: string; candidate: LaborExperienceCandidate | null;
  version: number; state: 'NONE' | 'APPROVED' | 'REVOKED' | 'STALE' };
type Change = { expectedVersion: number; reason: string } &
  ({ action: 'APPROVE'; quantityConfirmed: true; fingerprint: string } | { action: 'REVOKE' });
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const positiveInt = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
export function isLaborCandidate(value: unknown): value is LaborExperienceCandidate {
  return record(value) && text(value.projectNumber) && text(value.quoteNumber) && text(value.title) && text(value.unit) &&
    positiveInt(value.position) && positiveInt(value.bookedMinutes) && positiveInt(value.bookingCount) && value.bookingCount <= 2000 &&
    typeof value.quantity === 'string' && /^\d{1,7}(\.\d{1,8})?$/.test(value.quantity) && Number(value.quantity) > 0 &&
    typeof value.hoursPerUnit === 'string' && /^\d{1,7}\.\d{3}$/.test(value.hoursPerUnit) && Number(value.hoursPerUnit) > 0 &&
    typeof value.fingerprint === 'string' && /^[a-f0-9]{64}$/.test(value.fingerprint);
}
const path = (project: string, position: string) => `/projects/${encodeURIComponent(project)}/labor/experience/${encodeURIComponent(position)}`;
export async function getLaborExperience(project: string, organization: string, position: string, options?: ApiRequestOptions) {
  const { data } = await apiClient.get<{ data: unknown }>(path(project, position), { ...options, retries: 0 });
  if (!record(data) || data.projectId !== project || data.organizationId !== organization || data.positionId !== position ||
    (data.candidate !== null && !isLaborCandidate(data.candidate)) ||
    !['NONE', 'APPROVED', 'REVOKED', 'STALE'].includes(String(data.state)) ||
    (data.state === 'NONE' ? data.version !== 0 : !positiveInt(data.version))) throw new Error('labor_experience_response_invalid');
  return data as Review;
}
export async function changeLaborExperience(project: string, position: string, change: Change, options?: ApiRequestOptions) {
  const { data } = await apiClient.post<{ data: unknown }>(path(project, position), change, { ...options, retries: 0 });
  if (!record(data) || data.projectId !== project || data.positionId !== position || data.version !== change.expectedVersion + 1) {
    throw new Error('labor_experience_response_invalid');
  }
}
export async function searchLaborExperience(organization: string, search: string, options?: ApiRequestOptions) {
  const { data } = await apiClient.get<{ data: unknown }>('/projects/calculation-labor-experience',
    { ...options, retries: 0, params: { search } });
  if (!record(data) || data.organizationId !== organization || typeof data.hasMore !== 'boolean' || !Array.isArray(data.results) ||
    data.results.length > 25 || data.results.some(row => !record(row) || !text(row.id) || !text(row.approvedAt) ||
      (row.description !== undefined && (typeof row.description !== 'string' || row.description.length > 4000)) ||
      !Number.isFinite(Date.parse(row.approvedAt)) || !isLaborCandidate(row))) throw new Error('labor_experience_response_invalid');
  return { results: data.results as LaborExperienceReference[], hasMore: data.hasMore };
}
