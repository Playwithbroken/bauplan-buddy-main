import type { PlanningAbsenceKind, Prisma } from '@bauplan/database';
import { ProjectInputError, projectDate } from './projectRecord';

const day = 86_400_000;

export function absencePeriod(value: unknown): { start: Date; end: Date; kind: PlanningAbsenceKind } {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !['start', 'end', 'kind'].includes(key))) {
    throw new ProjectInputError('planning_absence_invalid');
  }
  const { start, end, kind } = value as Record<string, unknown>;
  const first = projectDate(start), last = projectDate(end);
  if (!first || !last || last < first || +last - +first >= 366 * day || (kind !== 'VACATION' && kind !== 'SICKNESS')) {
    throw new ProjectInputError('planning_absence_invalid');
  }
  return { start: first, end: last, kind };
}

export async function planningAbsences(tx: Prisma.TransactionClient, organizationId: string, userIds: string[], start: Date, end: Date) {
  const byUser = new Map<string, Map<string, PlanningAbsenceKind>>();
  if (!userIds.length) return byUser;
  const rows = await tx.planningAbsence.findMany({ where: { organizationId, userId: { in: userIds }, date: { gte: start, lte: end } }, select: { userId: true, date: true, kind: true } });
  for (const row of rows) {
    const dates = byUser.get(row.userId) ?? new Map<string, PlanningAbsenceKind>();
    dates.set(row.date.toISOString().slice(0, 10), row.kind);
    byUser.set(row.userId, dates);
  }
  return byUser;
}

export async function savePlanningAbsences(tx: Prisma.TransactionClient, scope: { organizationId: string; userId: string }, period: ReturnType<typeof absencePeriod>) {
  const rows = await tx.planningAbsence.findMany({ where: { ...scope, date: { gte: period.start, lte: period.end } }, select: { date: true, kind: true } });
  if (rows.some(row => row.kind !== period.kind)) throw new ProjectInputError('planning_absence_overlap', 409);
  const existing = new Set(rows.map(row => +row.date));
  const data = Array.from({ length: (+period.end - +period.start) / day + 1 }, (_, index) => +period.start + index * day)
    .filter(stamp => !existing.has(stamp)).map(stamp => ({ ...scope, date: new Date(stamp), kind: period.kind }));
  if (data.length) await tx.planningAbsence.createMany({ data });
}
