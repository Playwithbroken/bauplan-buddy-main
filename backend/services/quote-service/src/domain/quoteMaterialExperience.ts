import { normalizeCalculationUnit, positionTitleFields, verifiedPurchaseUnitCost, type MaterialExperienceSelection,
  type QuotePositionCalculation } from '@bauplan/common';
import { readMaterialExperienceBasis, type Prisma } from '@bauplan/database';
import { QuoteEditError } from './quoteDraft';

export async function verifyMaterialExperienceSelection(tx: Prisma.TransactionClient, organizationId: string,
  selection: MaterialExperienceSelection, unit: string, calculation: QuotePositionCalculation) {
  const saved = await tx.projectMaterialExperience.findFirst({ where: {
    id: selection.id, organizationId, fingerprint: selection.fingerprint, revokedAt: null,
  }, select: { projectId: true, quoteItemId: true, approvedAt: true } });
  const basis = saved ? await readMaterialExperienceBasis(tx, organizationId, saved.projectId, saved.quoteItemId, verifiedPurchaseUnitCost) : null;
  if (!saved || !basis || basis.fingerprint !== selection.fingerprint || normalizeCalculationUnit(unit) !== normalizeCalculationUnit(basis.unit) ||
    calculation.inputs.materialCost !== basis.materialPerUnit || calculation.salesMode !== 'cost') {
    throw new QuoteEditError('quote_material_experience_changed', 409);
  }
  const { projectId, projectNumber, quoteNumber, quoteItemId, position, quantity, materialNet, materialPerUnit, evidence } = basis;
  return { ...selection, projectId, projectNumber, quoteNumber, quoteItemId, position, quantity, materialNet, materialPerUnit, evidence,
    title: positionTitleFields(basis.metadata).title ?? basis.title, unit: basis.unit, approvedAt: saved.approvedAt.toISOString() };
}
