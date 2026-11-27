import { apiClient, type ApiRequestOptions } from '@/services/apiClient';
import type { MaterialExperienceCandidate, MaterialExperienceReference } from '../../../backend/common/src/materialExperience';

type Review = { organizationId: string; projectId: string; positionId: string; candidate: MaterialExperienceCandidate | null;
  version: number; state: 'NONE' | 'APPROVED' | 'REVOKED' | 'STALE' };
type Change = { expectedVersion: number; reason: string } &
  ({ action: 'APPROVE'; materialConfirmed: true; fingerprint: string } | { action: 'REVOKE' });
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;
const positiveInt = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
function isCandidate(value: unknown): value is MaterialExperienceCandidate {
  return record(value) && text(value.projectNumber) && text(value.quoteNumber) && text(value.title) && text(value.unit) &&
    positiveInt(value.position) && positiveInt(value.evidenceCount) && value.evidenceCount <= 100 &&
    typeof value.quantity === 'string' && /^\d{1,7}(\.\d{1,8})?$/.test(value.quantity) && Number(value.quantity) > 0 &&
    typeof value.materialNet === 'string' && /^\d{1,18}\.\d{2}$/.test(value.materialNet) &&
    typeof value.materialPerUnit === 'string' && /^\d{1,7}\.\d{4}$/.test(value.materialPerUnit) && Number(value.materialPerUnit) > 0 &&
    typeof value.fingerprint === 'string' && /^[a-f0-9]{64}$/.test(value.fingerprint);
}
const path = (project: string, position: string) => `/procurement/projects/${encodeURIComponent(project)}/material-experience/${encodeURIComponent(position)}`;
export async function getMaterialExperience(project: string, organization: string, position: string, options?: ApiRequestOptions) {
  const { data } = await apiClient.get<{ data: unknown }>(path(project, position), { ...options, retries: 0 });
  if (!record(data) || data.projectId !== project || data.organizationId !== organization || data.positionId !== position ||
    (data.candidate !== null && !isCandidate(data.candidate)) ||
    !['NONE', 'APPROVED', 'REVOKED', 'STALE'].includes(String(data.state)) ||
    (data.state === 'NONE' ? data.version !== 0 : !positiveInt(data.version))) throw new Error('material_experience_response_invalid');
  return data as Review;
}
export async function changeMaterialExperience(project: string, position: string, change: Change, options?: ApiRequestOptions) {
  const { data } = await apiClient.post<{ data: unknown }>(path(project, position), change, { ...options, retries: 0 });
  if (!record(data) || data.projectId !== project || data.positionId !== position || data.version !== change.expectedVersion + 1) {
    throw new Error('material_experience_response_invalid');
  }
}
export async function searchMaterialExperience(organization: string, search: string, options?: ApiRequestOptions) {
  const { data } = await apiClient.get<{ data: unknown }>('/procurement/calculation-material-experience',
    { ...options, retries: 0, params: { search } });
  if (!record(data) || data.organizationId !== organization || typeof data.hasMore !== 'boolean' || !Array.isArray(data.results) ||
    data.results.length > 25 || data.results.some(row => !record(row) || !text(row.id) || !text(row.approvedAt) ||
      (row.description !== undefined && (typeof row.description !== 'string' || row.description.length > 4000)) ||
      !Number.isFinite(Date.parse(row.approvedAt)) || !isCandidate(row))) throw new Error('material_experience_response_invalid');
  return { results: data.results as MaterialExperienceReference[], hasMore: data.hasMore };
}
