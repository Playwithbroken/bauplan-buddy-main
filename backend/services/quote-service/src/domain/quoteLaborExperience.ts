import { normalizeCalculationUnit, positionTitleFields, type LaborExperienceSelection, type QuotePositionCalculation } from '@bauplan/common';
import { readLaborExperienceBasis, type Prisma } from '@bauplan/database';
import { QuoteEditError } from './quoteDraft';

export function parseLaborExperienceSelection(value: unknown, errorCode = 'quote_labor_experience_invalid'): LaborExperienceSelection | undefined {
  if (value === undefined) return undefined;
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2) throw new QuoteEditError(errorCode);
  const { id, fingerprint } = value as Partial<LaborExperienceSelection>;
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id) ||
    typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint)) throw new QuoteEditError(errorCode);
  return { id, fingerprint };
}
export async function verifyLaborExperienceSelection(tx: Prisma.TransactionClient, organizationId: string,
  selection: LaborExperienceSelection, unit: string, calculation: QuotePositionCalculation) {
  const saved = await tx.projectLaborExperience.findFirst({ where: { id: selection.id, organizationId, fingerprint: selection.fingerprint, revokedAt: null },
    select: { projectId: true, quoteItemId: true, approvedAt: true } });
  const basis = saved ? await readLaborExperienceBasis(tx, organizationId, saved.projectId, saved.quoteItemId) : null;
  if (!saved || !basis || basis.fingerprint !== selection.fingerprint || normalizeCalculationUnit(unit) !== normalizeCalculationUnit(basis.unit) ||
    calculation.inputs.laborHours !== basis.hoursPerUnit || calculation.salesMode !== 'cost') {
    throw new QuoteEditError('quote_labor_experience_changed', 409);
  }
  const { projectId, projectNumber, quoteNumber, quoteItemId, position, quantity, bookedMinutes, hoursPerUnit, bookingIds } = basis;
  return { ...selection, projectId, projectNumber, quoteNumber, quoteItemId, position, quantity, bookedMinutes, hoursPerUnit, bookingIds,
    title: positionTitleFields(basis.metadata).title ?? basis.title, unit: basis.unit, approvedAt: saved.approvedAt.toISOString() };
}
