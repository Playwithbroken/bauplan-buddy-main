import { projectCostBasisFields, type ProjectCostBasis } from '../../backend/common/src/projectCostPlan';
import type { AdjustmentReport } from '@/services/api/projectCostAdjustments.api';
import type { ProjectCostReport } from '@/services/api/projectCosts.api';
import type { ProjectLaborReport } from '@/services/api/projectLabor.api';

type Sources = { purchase: ProjectCostReport | null; labor: ProjectLaborReport | null; adjustments: AdjustmentReport | null };
export function projectCostBasis({ purchase, labor, adjustments }: Sources): ProjectCostBasis | null {
  if (!purchase || !labor || !adjustments || purchase.asOfDate !== labor.asOfDate || labor.asOfDate !== adjustments.asOfDate) return null;
  const euro = purchase.totals.find(total => total.currency === 'EUR');
  return { purchaseNet: euro?.approvedNet ?? '0.00', laborNet: labor.approvedLaborCost, manualNet: adjustments.netAmount,
    openOrderNet: euro?.openCommitmentNet ?? '0.00', receivedUnbilledNet: euro?.receivedUninvoicedNet ?? '0.00' };
}
export const reportCents = (money: string) => BigInt(money.replace('.', ''));
export const directCostCents = (basis: ProjectCostBasis) => reportCents(basis.purchaseNet) + reportCents(basis.laborNet) + reportCents(basis.manualNet);
export const sameCostBasis = (first: ProjectCostBasis, second: ProjectCostBasis) => projectCostBasisFields.every(field => first[field] === second[field]);
