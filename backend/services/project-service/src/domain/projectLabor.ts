import { Prisma } from '@bauplan/database';

export class LaborError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}
const berlinDayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
export const berlinDate = (now = new Date()) => berlinDayFormat.format(now);
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
export function exactBody(value: unknown, keys: string[]) {
  if (!object(value) || Object.keys(value).some(key => !keys.includes(key))) throw new LaborError('labor_input_invalid');
  return value;
}
export function identifier(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value)) throw new LaborError('labor_input_invalid');
  return value;
}
export function workDate(value: unknown, now = new Date()): Date {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) throw new LaborError('labor_date_invalid');
  const date = new Date(value + 'T00:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value || value > berlinDate(now)) throw new LaborError('labor_date_invalid');
  return date;
}
export function text(value: unknown, max = 500): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new LaborError('labor_input_invalid');
  return value.trim();
}
export function minutes(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 1440) throw new LaborError('labor_minutes_invalid');
  return value;
}
export function version(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) throw new LaborError('labor_version_invalid');
  return value;
}
export function rate(value: unknown): Prisma.Decimal {
  if (typeof value !== 'string' || !/^(0|[1-9]\d{0,3})\.\d{2}$/.test(value)) throw new LaborError('labor_rate_invalid');
  const result = new Prisma.Decimal(value);
  if (!result.gt(0) || result.gt(1000)) throw new LaborError('labor_rate_invalid');
  return result;
}
export const laborCost = (minuteCount: number, hourlyRate: Prisma.Decimal) => hourlyRate.times(minuteCount).div(60).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
type Valuation = { status: string; minutes: number; workDate: Date; approvedAt: Date | null; approvedBy: string | null;
  hourlyCostRate: Prisma.Decimal | null; laborCost: Prisma.Decimal | null; currency: string | null };
export function approvedLaborValue(entry: Valuation, now = new Date()): Prisma.Decimal | null {
  try {
    workDate(entry.workDate.toISOString().slice(0, 10), now); minutes(entry.minutes);
    if (entry.approvedAt !== null && (!entry.hourlyCostRate || !entry.laborCost || entry.currency !== 'EUR' || !entry.approvedBy
      || !rate(entry.hourlyCostRate.toFixed(2)).eq(entry.hourlyCostRate)
      || !laborCost(entry.minutes, entry.hourlyCostRate).eq(entry.laborCost))) throw new Error();
    if (entry.status === 'APPROVED') {
      if (entry.approvedAt === null) throw new Error();
      return entry.laborCost;
    }
    if (entry.status === 'PENDING' && (entry.approvedAt || entry.hourlyCostRate || entry.laborCost || entry.currency)) throw new Error();
    return null;
  } catch {
    throw new LaborError('labor_source_invalid', 503);
  }
}
export function presentLabor(entry: any, financial: boolean) {
  const publicData = { id: entry.id, projectId: entry.projectId, employeeId: entry.employeeId, employeeName: entry.employeeName,
    workDate: entry.workDate.toISOString().slice(0, 10), minutes: entry.minutes, activity: entry.activity, status: entry.status, version: entry.version,
    createdAt: entry.createdAt.toISOString(), approvedAt: entry.approvedAt?.toISOString() ?? null, cancelledAt: entry.cancelledAt?.toISOString() ?? null,
    cancellationReason: entry.cancellationReason ?? null };
  if (!financial) return publicData;
  // SELF retains the old projection: a former assignment must not expose a foreign current task ID.
  return { ...publicData, taskId: entry.taskId ?? null,
    ...(entry.offerAssignment !== undefined ? { quoteItemId: entry.offerAssignment?.quoteItemId ?? null,
      quoteAssignmentVersion: entry.offerAssignment?.version ?? 0 } : {}),
    hourlyCostRate: entry.hourlyCostRate?.toFixed(2) ?? null, laborCost: entry.laborCost?.toFixed(2) ?? null, currency: entry.currency ?? null };
}
