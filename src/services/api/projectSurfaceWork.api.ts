import { apiClient } from '@/services/apiClient';

export const surfaceWorkLabels = { PRIMER: 'Grundierung', GALVANIZING: 'Verzinkung', COATING: 'Beschichtung' } as const;
export type SurfaceWorkKind = keyof typeof surfaceWorkLabels;
export type SurfaceSource = { kind: 'QUOTE'; quoteId?: string } | { kind: 'LV'; reference: string; label: string;
  rows: Array<{ position: string; title: string; description: string; optional: boolean }> };
export type SurfaceEvidence = { kind: 'QUOTE' | 'LV'; work: SurfaceWorkKind; position: string; label: string; revision: string;
  excerpt: string; colors: string[]; thicknesses: string[] };
type SurfaceCandidate = { key: string; evidence: SurfaceEvidence; state: 'NEW' | 'IMPORTED' | 'CHANGED'; reviewRequired: boolean; previous: string | null };
type SurfacePreview = { projectId: string; organizationId: string; viewerId: string; sectionId: string; preview: string; candidates: SurfaceCandidate[];
  removed: Array<{ position: string; work: SurfaceWorkKind; label: string; excerpt: string }>;
  versions: Array<{ id: string; number: string; revision: string }> };
export type SurfaceStep = { key: string; startDate: string; endDate: string };

export async function previewSurfaceWork(projectId: string, sectionId: string, source: SurfaceSource, organizationId: string, viewerId: string, signal: AbortSignal) {
  const result = (await apiClient.post<{ data: SurfacePreview }>(`/projects/${encodeURIComponent(projectId)}/surface-work/preview`, { sectionId, source }, { signal, retries: 0 })).data;
  if (!result || result.projectId !== projectId || result.sectionId !== sectionId || result.organizationId !== organizationId || result.viewerId !== viewerId
    || !/^[a-f\d]{64}$/.test(result.preview) || !Array.isArray(result.candidates) || !Array.isArray(result.removed) || !Array.isArray(result.versions)) {
    throw new Error('Vorschau konnte nicht bestätigt werden.');
  }
  return result;
}

export async function importSurfaceWork(projectId: string, sectionId: string, source: SurfaceSource, preview: string, steps: SurfaceStep[], signal: AbortSignal) {
  const result = (await apiClient.post<{ data: { projectId: string; sectionId: string; created: number } }>(`/projects/${encodeURIComponent(projectId)}/surface-work/import`,
    { sectionId, source, preview, steps }, { signal, retries: 0 })).data;
  if (!result || result.projectId !== projectId || result.sectionId !== sectionId || result.created !== steps.length) throw new Error('Übernahme konnte nicht bestätigt werden.');
  return result;
}
