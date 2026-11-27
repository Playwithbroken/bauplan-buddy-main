import { apiClient } from '@/services/apiClient';

export type SurfaceLogistics = {
  provider: string;
  plannedDispatch: string | null;
  actualDispatch: string | null;
  expectedReturn: string | null;
  actualReturn: string | null;
  totalQuantity?: string | null;
  returnedQuantity?: string | null;
  unit?: string | null;
  partialNote?: string | null;
};
export type MaterialLine = { id: string; name: string; unit: string; number: string; status: string; expected: string | null; quantity: string; received: string; ordered: boolean };
export type MaterialAllocation = { sectionId: string; orderLineId: string; version: number; required: string; allocatedReceived: string; ordered: string | null; received: string | null; missing: string | null };
type Report = { projectId: string; organizationId: string; viewerId: string; lines: MaterialLine[]; allocations: MaterialAllocation[] };
const projectPath = (id: string) => `/projects/${encodeURIComponent(id)}`;

export async function getSectionMaterials(projectId: string, organizationId: string, viewerId: string, signal: AbortSignal) {
  const { data } = await apiClient.get<{ data: Report }>(`${projectPath(projectId)}/section-materials`, { signal, retries: 0 });
  if (!data || data.projectId !== projectId || data.organizationId !== organizationId || data.viewerId !== viewerId
    || !Array.isArray(data.lines) || !Array.isArray(data.allocations)) throw new Error('Materialstand nicht bestätigt.');
  return data;
}

export async function saveSectionMaterial(projectId: string, sectionId: string, lineId: string, plan: { version: number; required: string | null; received: string | null }, signal: AbortSignal) {
  const { data } = await apiClient.put<{ data: { sectionId: string; lineId: string; version: number } }>(`${projectPath(projectId)}/sections/${encodeURIComponent(sectionId)}/materials/${encodeURIComponent(lineId)}`, plan, { signal, retries: 0 });
  if (!data || data.sectionId !== sectionId || data.lineId !== lineId || (plan.required === null ? data.version !== 0 : ![plan.version, plan.version + 1].includes(data.version) || data.version < 1)) throw new Error('Materialzuordnung nicht bestätigt.');
}

export async function saveSurfaceLogistics(projectId: string, taskId: string, version: number, plan: SurfaceLogistics, signal: AbortSignal) {
  const { data } = await apiClient.put<{ data: { taskId: string; version: number } }>(`${projectPath(projectId)}/tasks/${encodeURIComponent(taskId)}/surface-logistics`, { ...plan, version }, { signal, retries: 0 });
  if (!data || data.taskId !== taskId || ![version, version + 1].includes(data.version)) throw new Error('Oberflächentermine nicht bestätigt.');
}
