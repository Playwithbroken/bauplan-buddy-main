import { buildProjectPhaseActualComparison } from "@/domain/projectActuals";
import { buildProjectDirectCostComparison } from "@/domain/projectDirectCosts";
import { roundCurrency } from "@/domain/internalCostRate";
import { buildProjectProcurementControlling } from "@/domain/projectProcurementControlling";
import type { PurchaseOrder } from "@/domain/operations";
import type {
  ProjectDirectCostEntry,
  ProjectTimeEntry,
  WorkspaceItem,
} from "@/domain/workspace";

export type ProjectCostControlling = {
  contractNet: number | null;
  plannedLaborCost: number;
  plannedDirectCost: number;
  plannedCostRecorded: number;
  plannedCostComplete: boolean;
  actualLaborCost: number;
  actualDirectCost: number;
  actualCostRecorded: number;
  actualCostComplete: boolean;
  projectComplete: boolean;
  plannedContributionNet: number | null;
  plannedMarginPercent: number | null;
  actualContributionNet: number | null;
  actualMarginPercent: number | null;
  costConsumptionPercent: number | null;
  procurementReceivedNet: number;
  procurementUnpostedReceivedNet: number;
  procurementCommitmentNet: number;
  procurementPendingApprovalNet: number;
  forecastCostRecorded: number;
  forecastContributionNet: number | null;
  forecastMarginPercent: number | null;
};

function percentage(value: number, base: number) {
  return base > 0 ? Math.round((value / base) * 1_000) / 10 : null;
}

export function buildProjectCostControlling(
  project: WorkspaceItem,
  timeEntries: ProjectTimeEntry[],
  directCostEntries: ProjectDirectCostEntry[],
  purchaseOrders: PurchaseOrder[] = [],
): ProjectCostControlling {
  const phases = project.projectPhases ?? [];
  const labor = buildProjectPhaseActualComparison(project, timeEntries);
  const direct = buildProjectDirectCostComparison(project, directCostEntries);
  const contractNet =
    typeof project.amount === "number" &&
    Number.isFinite(project.amount) &&
    project.amount >= 0
      ? roundCurrency(project.amount)
      : null;
  const plannedLaborCost = roundCurrency(
    labor.reduce((sum, row) => sum + row.plannedLaborCost, 0),
  );
  const actualLaborCost = roundCurrency(
    labor.reduce((sum, row) => sum + row.actualLaborCost, 0),
  );
  const plannedDirectCost = roundCurrency(
    direct.reduce((sum, row) => sum + row.plannedNet, 0),
  );
  const actualDirectCost = roundCurrency(
    direct.reduce((sum, row) => sum + row.actualNet, 0),
  );
  const plannedCostRecorded = roundCurrency(
    plannedLaborCost + plannedDirectCost,
  );
  const actualCostRecorded = roundCurrency(actualLaborCost + actualDirectCost);
  const plannedCostComplete =
    phases.length > 0 &&
    labor.every((row) => row.ratedPlannedHours === row.plannedHours) &&
    direct.every((row) => row.varianceNet !== null);
  const procurement = buildProjectProcurementControlling(
    project.id,
    purchaseOrders,
    directCostEntries,
  );
  const actualAndCommittedCost = roundCurrency(
    actualCostRecorded + procurement.procurementExposureNet,
  );
  const forecastCostRecorded = roundCurrency(
    plannedCostComplete
      ? Math.max(plannedCostRecorded, actualAndCommittedCost)
      : actualAndCommittedCost,
  );
  const actualCostComplete = labor.every(
    (row) => row.ratedActualHours === row.actualHours,
  );
  const projectComplete =
    project.status === "Abgeschlossen" &&
    phases.length > 0 &&
    phases.every((phase) => phase.status === "Abgeschlossen");
  const plannedContributionNet =
    contractNet !== null && plannedCostComplete
      ? roundCurrency(contractNet - plannedCostRecorded)
      : null;
  const actualContributionNet =
    contractNet !== null && actualCostComplete && projectComplete
      ? roundCurrency(contractNet - actualCostRecorded)
      : null;
  const forecastContributionNet =
    contractNet === null ? null : roundCurrency(contractNet - forecastCostRecorded);

  return {
    contractNet,
    plannedLaborCost,
    plannedDirectCost,
    plannedCostRecorded,
    plannedCostComplete,
    actualLaborCost,
    actualDirectCost,
    actualCostRecorded,
    actualCostComplete,
    projectComplete,
    plannedContributionNet,
    plannedMarginPercent:
      plannedContributionNet === null || contractNet === null
        ? null
        : percentage(plannedContributionNet, contractNet),
    actualContributionNet,
    actualMarginPercent:
      actualContributionNet === null || contractNet === null
        ? null
        : percentage(actualContributionNet, contractNet),
    costConsumptionPercent:
      plannedCostComplete && actualCostComplete
        ? percentage(actualCostRecorded, plannedCostRecorded)
        : null,
    procurementReceivedNet: procurement.receivedNet,
    procurementUnpostedReceivedNet: procurement.unpostedReceivedNet,
    procurementCommitmentNet: procurement.openCommitmentNet,
    procurementPendingApprovalNet: procurement.pendingApprovalNet,
    forecastCostRecorded,
    forecastContributionNet,
    forecastMarginPercent:
      forecastContributionNet === null || contractNet === null
        ? null
        : percentage(forecastContributionNet, contractNet),
  };
}
