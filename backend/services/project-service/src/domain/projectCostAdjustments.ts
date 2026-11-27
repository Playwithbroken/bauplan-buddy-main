import { createHash } from 'node:crypto';
import { Prisma, type ProjectCostAdjustment, type ProjectCostAdjustmentCategory } from '@bauplan/database';
import { berlinDate } from './projectLabor';

export const adjustmentLimit = 2000;
const categories = ['MATERIAL', 'FREIGHT', 'EXTERNAL_SERVICE', 'EQUIPMENT', 'OTHER'] satisfies ProjectCostAdjustmentCategory[];
export class AdjustmentError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}

export function adjustmentIdentifier(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value)) throw new AdjustmentError('project_adjustment_input_invalid');
  return value;
}

function adjustmentText(value: unknown, min: number, max: number): string {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/.test(value)) throw new AdjustmentError('project_adjustment_input_invalid');
  const text = value.trim();
  if (text.length < min || text.length > max) throw new AdjustmentError('project_adjustment_input_invalid');
  return text;
}

function exactAdjustmentBody(value: unknown, keys: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) {
    throw new AdjustmentError('project_adjustment_input_invalid');
  }
  return value as Record<string, unknown>;
}

const valueKeys = ['costDate', 'category', 'description', 'reference', 'netAmount', 'sectionId'];
function adjustmentValues(body: Record<string, unknown>, now: Date) {
  const { costDate: day, netAmount: money, category } = body;
  if (typeof day !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(day) || day > berlinDate(now)) throw new AdjustmentError('project_adjustment_date_invalid');
  const costDate = new Date(`${day}T00:00:00Z`);
  if (!Number.isFinite(costDate.getTime()) || costDate.toISOString().slice(0, 10) !== day) throw new AdjustmentError('project_adjustment_date_invalid');
  if (typeof money !== 'string' || !/^-?(?:0|[1-9]\d{0,11})\.\d{2}$/.test(money) || !/[1-9]/.test(money)) throw new AdjustmentError('project_adjustment_amount_invalid');
  if (!categories.includes(category as ProjectCostAdjustmentCategory)) throw new AdjustmentError('project_adjustment_input_invalid');
  return {
    costDate, category: category as ProjectCostAdjustmentCategory, netAmount: new Prisma.Decimal(money),
    description: adjustmentText(body.description, 1, 240), reference: body.reference == null ? null : adjustmentText(body.reference, 1, 120),
    sectionId: body.sectionId === undefined ? undefined : body.sectionId === null ? null : adjustmentIdentifier(body.sectionId),
  };
}

export function parseAdjustmentCreate(value: unknown, now = new Date()) {
  const body = exactAdjustmentBody(value, [...valueKeys, 'requestKey']);
  const parsed = adjustmentValues(body, now);
  // An unassigned create keeps its original hash across server versions.
  const values = { ...parsed, sectionId: parsed.sectionId ?? undefined };
  const requestKey = adjustmentIdentifier(body.requestKey);
  const requestHash = createHash('sha256').update(JSON.stringify(values)).digest('hex');
  return { values, requestKey, requestHash };
}

export function parseAdjustmentChange(value: unknown, action: 'edit' | 'cancel', now = new Date()) {
  const changeKeys = ['reason', 'expectedVersion'];
  const body = exactAdjustmentBody(value, action === 'cancel' ? changeKeys : [...valueKeys, ...changeKeys]);
  const { expectedVersion } = body;
  if (typeof expectedVersion !== 'number' || !Number.isInteger(expectedVersion) || expectedVersion < 1 || expectedVersion >= 2147483647) {
    throw new AdjustmentError('project_adjustment_input_invalid');
  }
  return { expectedVersion, reason: adjustmentText(body.reason, 5, 500), values: action === 'edit' ? adjustmentValues(body, now) : null };
}

export function presentCostAdjustment(row: ProjectCostAdjustment) {
  return {
    id: row.id, organizationId: row.organizationId, projectId: row.projectId, costDate: row.costDate.toISOString().slice(0, 10),
    category: row.category, description: row.description, reference: row.reference, netAmount: row.netAmount.toFixed(2), version: row.version,
    sectionId: row.sectionId ?? null,
    createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
    changeReason: row.changeReason, cancelledAt: row.cancelledAt?.toISOString() ?? null,
  };
}
