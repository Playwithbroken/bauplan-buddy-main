import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

export type SectionLaborRow = {
  section: { id: string; name: string } | null;
  taskCount: number;
  missingTasks: number;
  knownMinutes: number;
  budgetMinutes: number | null;
  approvedMinutes: number;
  pendingMinutes: number;
  deltaMinutes: number | null;
  approvedLaborNet: string;
  legacyEntries: number;
  manualCosts?: { count: number; net: string };
};

export type SectionLaborReport = { asOfDate: string; rows: SectionLaborRow[] };
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const whole = (value: unknown, max: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;

function isSectionLaborRow(row: unknown): row is SectionLaborRow {
  if (!record(row) || !whole(row.taskCount, 1000) || !whole(row.missingTasks, row.taskCount)
    || !whole(row.knownMinutes, (row.taskCount - row.missingTasks) * 600000)
    || !whole(row.approvedMinutes, 14400000) || !whole(row.pendingMinutes, 14400000)
    || !whole(row.legacyEntries, Math.min(10000, row.approvedMinutes + row.pendingMinutes))
    || typeof row.approvedLaborNet !== 'string' || !/^(0|[1-9]\d{0,8})\.\d{2}$/.test(row.approvedLaborNet)
    || (row.approvedMinutes === 0 && row.approvedLaborNet !== '0.00')) return false;
  if (row.section !== null && (!record(row.section) || typeof row.section.id !== 'string' || !row.section.id
    || typeof row.section.name !== 'string' || !row.section.name.trim() || row.legacyEntries !== 0)) return false;
  if (row.manualCosts !== undefined && (!record(row.manualCosts) || !whole(row.manualCosts.count, 2000)
    || typeof row.manualCosts.net !== 'string' || !/^(?:0|-?[1-9]\d{0,15}|-0)\.\d{2}$/.test(row.manualCosts.net)
    || row.manualCosts.net === '-0.00' || (row.manualCosts.count === 0 && row.manualCosts.net !== '0.00'))) return false;
  const budget = row.taskCount > 0 && row.missingTasks === 0 ? row.knownMinutes : null;
  return row.budgetMinutes === budget && row.deltaMinutes === (budget === null ? null : row.approvedMinutes - budget);
}

export function isSectionLaborReport(value: unknown, projectId: string, organizationId: string, viewerId: string): value is SectionLaborReport {
  if (!record(value) || value.schemaVersion !== 1 || value.source !== 'central_project_section_labor'
    || value.projectId !== projectId || value.organizationId !== organizationId || value.viewerId !== viewerId || value.currency !== 'EUR'
    || typeof value.asOfDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.asOfDate)
    || !Number.isFinite(Date.parse(value.asOfDate)) || new Date(value.asOfDate).toISOString().slice(0, 10) !== value.asOfDate
    || !Array.isArray(value.rows) || value.rows.length > 1001 || !value.rows.every(isSectionLaborRow)) return false;
  const sectionIds = new Set(value.rows.map(row => row.section?.id ?? null));
  return sectionIds.size === value.rows.length && sectionIds.has(null)
    && (value.rows.every(row => row.manualCosts === undefined)
      || (value.rows.every(row => row.manualCosts !== undefined)
        && value.rows.reduce((sum, row) => sum + (row.manualCosts?.count ?? 0), 0) <= 2000));
}

export async function getProjectSectionLabor(projectId: string, organizationId: string, viewerId: string, options?: ApiRequestOptions) {
  const response = await apiClient.get<{ data: unknown }>(`/projects/${encodeURIComponent(projectId)}/section-labor`, { ...options, retries: 0 });
  if (!isSectionLaborReport(response.data, projectId, organizationId, viewerId)) throw new Error('project_section_labor_report_invalid');
  return response.data;
}
