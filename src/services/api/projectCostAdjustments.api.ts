import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

export const adjustmentCategories = {
  MATERIAL: 'Material', FREIGHT: 'Fracht / Transport', EXTERNAL_SERVICE: 'Fremdleistung', EQUIPMENT: 'Geräte / Maschinen', OTHER: 'Sonstiges',
} as const;
export type AdjustmentCategory = keyof typeof adjustmentCategories;
export type AdjustmentValues = {
  costDate: string; category: AdjustmentCategory; description: string; reference: string | null; netAmount: string;
  sectionId?: string | null;
};
export type AdjustmentSection = { id: string; name: string };
export type CostAdjustment = AdjustmentValues & {
  id: string; organizationId: string; projectId: string; version: number; createdAt: string; updatedAt: string;
  changeReason: string | null; cancelledAt: string | null;
};
export type AdjustmentReport = {
  schemaVersion: 1; organizationId: string; projectId: string; currency: 'EUR'; asOfDate: string; generatedAt: string;
  canWrite: boolean; netAmount: string; entries: CostAdjustment[]; sections?: AdjustmentSection[];
};

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, min: number, max: number): value is string => typeof value === 'string' && value.trim().length >= min && value.length <= max;
const money = (value: unknown, digits: number): value is string =>
  typeof value === 'string' && /^-?(?:0|[1-9]\d*)\.\d{2}$/.test(value) && value.split('.')[0].replace('-', '').length <= digits;
const date = (value: unknown): value is string => typeof value === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const instant = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
const cents = (value: string) => BigInt(value.replace('.', ''));
const identifier = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
export function isAdjustmentCategory(value: unknown): value is AdjustmentCategory {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(adjustmentCategories, value);
}
function isAdjustment(value: unknown, projectId: string, organizationId: string): value is CostAdjustment {
  return record(value) && value.projectId === projectId && value.organizationId === organizationId && text(value.id, 1, 128)
    && isAdjustmentCategory(value.category) && date(value.costDate) && text(value.description, 1, 240)
    && (value.reference === null || text(value.reference, 1, 120)) && money(value.netAmount, 12) && cents(value.netAmount) !== 0n
    && (value.sectionId == null || identifier(value.sectionId))
    && typeof value.version === 'number' && Number.isInteger(value.version) && value.version > 0
    && instant(value.createdAt) && instant(value.updatedAt)
    && (value.version === 1 ? value.changeReason === null && value.cancelledAt === null
      : text(value.changeReason, 5, 500) && (value.cancelledAt === null || instant(value.cancelledAt)));
}
function isAdjustmentReport(value: unknown, projectId: string, organizationId: string): value is AdjustmentReport {
  if (!record(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || value.projectId !== projectId
    || value.currency !== 'EUR' || !date(value.asOfDate) || !instant(value.generatedAt) || typeof value.canWrite !== 'boolean'
    || !money(value.netAmount, 16) || !Array.isArray(value.entries) || value.entries.length > 2000) return false;
  const { asOfDate, entries, sections } = value;
  const ids = new Set<string>();
  if (sections !== undefined) {
    if (!Array.isArray(sections) || sections.length > 1000) return false;
    for (const section of sections) {
      if (!record(section) || !identifier(section.id) || !text(section.name, 1, 150) || ids.has(section.id)) return false;
      ids.add(section.id);
    }
  }
  return entries.every(row => isAdjustment(row, projectId, organizationId) && row.costDate <= asOfDate && (!row.sectionId || ids.has(row.sectionId)))
    && new Set(entries.map(row => row.id)).size === entries.length
    && entries.reduce((sum, row) => row.cancelledAt ? sum : sum + cents(row.netAmount), 0n) === cents(value.netAmount);
}
const path = (projectId: string) => `/projects/${encodeURIComponent(projectId)}/cost-adjustments`;
export async function getCostAdjustments(projectId: string, organizationId: string, options?: ApiRequestOptions): Promise<AdjustmentReport> {
  const response = await apiClient.get<{ data: unknown }>(path(projectId), { ...options, retries: 0 });
  if (!isAdjustmentReport(response.data, projectId, organizationId)) throw new Error('project_adjustment_report_invalid');
  return response.data;
}
async function mutate(projectId: string, organizationId: string, suffix: string, body: unknown, options?: ApiRequestOptions) {
  const response = await apiClient.post<{ data: unknown }>(path(projectId) + suffix, body, { ...options, retries: 0 });
  if (!isAdjustment(response.data, projectId, organizationId)) throw new Error('project_adjustment_response_invalid');
  return response.data;
}
export const addCostAdjustment = (projectId: string, organizationId: string, body: AdjustmentValues & { requestKey: string }, options?: ApiRequestOptions) =>
  mutate(projectId, organizationId, '', body, options);
export const editCostAdjustment = (entry: CostAdjustment, values: AdjustmentValues, reason: string, options?: ApiRequestOptions) =>
  mutate(entry.projectId, entry.organizationId, `/${encodeURIComponent(entry.id)}/edit`,
    { ...values, expectedVersion: entry.version, reason }, options);
export const cancelCostAdjustment = (entry: CostAdjustment, reason: string, options?: ApiRequestOptions) =>
  mutate(entry.projectId, entry.organizationId, `/${encodeURIComponent(entry.id)}/cancel`, { expectedVersion: entry.version, reason }, options);
