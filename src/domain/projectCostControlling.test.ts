import { buildProjectCostControlling } from "@/domain/projectCostControlling";
import type { PurchaseOrder } from "@/domain/operations";
import type {
  ProjectDirectCostEntry,
  ProjectPhase,
  ProjectTimeEntry,
  WorkspaceItem,
} from "@/domain/workspace";

const phase: ProjectPhase = {
  id: "PHA-1",
  name: "Fertigung",
  order: 1,
  plannedStart: "2026-08-10",
  plannedEnd: "2026-08-14",
  workdays: 5,
  plannedHours: 10,
  area: "workshop",
  assignments: [
    { memberId: "EMP-1", plannedHours: 10, hourlyCostRateSnapshot: 50 },
  ],
  directCostBudget: {
    material: 2_000,
    equipment: 500,
    subcontractor: 0,
  },
  predecessorIds: [],
  status: "Abgeschlossen",
};

const project: WorkspaceItem = {
  id: "PRJ-1",
  title: "Treppenanlage",
  subtitle: "",
  status: "Abgeschlossen",
  amount: 10_000,
  date: "2026-08-10",
  projectPhases: [phase],
};

const timeEntry: ProjectTimeEntry = {
  id: "ZEIT-1",
  projectId: "PRJ-1",
  phaseId: "PHA-1",
  memberId: "EMP-1",
  workDate: "2026-08-12",
  hours: 8,
  hourlyCostRateSnapshot: 50,
  note: "",
  createdAt: "2026-08-12T12:00:00.000Z",
  updatedAt: "2026-08-12T12:00:00.000Z",
};

const directCost: ProjectDirectCostEntry = {
  id: "KOST-1",
  projectId: "PRJ-1",
  phaseId: "PHA-1",
  category: "material",
  documentDate: "2026-08-12",
  netAmount: 1_800,
  description: "Stahl",
  createdAt: "2026-08-12T12:00:00.000Z",
  updatedAt: "2026-08-12T12:00:00.000Z",
};

describe("projectCostControlling", () => {
  it("berechnet Deckungsbeitrag und Marge aus vollständig bewerteten Daten", () => {
    expect(
      buildProjectCostControlling(project, [timeEntry], [directCost]),
    ).toMatchObject({
      contractNet: 10_000,
      plannedLaborCost: 500,
      plannedDirectCost: 2_500,
      plannedCostRecorded: 3_000,
      plannedCostComplete: true,
      actualLaborCost: 400,
      actualDirectCost: 1_800,
      actualCostRecorded: 2_200,
      actualCostComplete: true,
      projectComplete: true,
      plannedContributionNet: 7_000,
      plannedMarginPercent: 70,
      actualContributionNet: 7_800,
      actualMarginPercent: 78,
      costConsumptionPercent: 73.3,
    });
  });

  it("zeigt bei fehlenden Budgets keinen Plan-Deckungsbeitrag", () => {
    const incomplete = {
      ...project,
      projectPhases: [{ ...phase, directCostBudget: { material: 2_000 } }],
    };

    expect(
      buildProjectCostControlling(incomplete, [timeEntry], [directCost]),
    ).toMatchObject({
      plannedCostComplete: false,
      plannedContributionNet: null,
      plannedMarginPercent: null,
      costConsumptionPercent: null,
    });
  });

  it("unterdrückt Ist-Gewinnwerte bei laufenden Projekten", () => {
    const running = { ...project, status: "Aktiv" };

    expect(
      buildProjectCostControlling(running, [timeEntry], [directCost]),
    ).toMatchObject({
      actualCostComplete: true,
      projectComplete: false,
      actualContributionNet: null,
      actualMarginPercent: null,
    });
  });

  it("wertet fehlende Ist-Sätze nicht als Nullkosten", () => {
    const unrated = { ...timeEntry, hourlyCostRateSnapshot: undefined };

    expect(
      buildProjectCostControlling(project, [unrated], [directCost]),
    ).toMatchObject({
      actualCostComplete: false,
      actualContributionNet: null,
      costConsumptionPercent: null,
    });
  });

  it("hebt die Kostenprognose an, wenn Bestellobligo über dem Plan liegt", () => {
    const purchaseOrder: PurchaseOrder = {
      id: "PO-1",
      number: "BE-2026-0001",
      scope: "project",
      projectId: project.id,
      costCenterId: "KST-PROJ",
      supplierName: "Stahlhandel",
      status: "ordered",
      priority: "medium",
      orderDate: "2026-08-12",
      requiredDate: "2026-08-20",
      deliveryAddress: "",
      requestedBy: "Leitung",
      notes: "",
      lines: [{
        id: "POL-1",
        description: "Sonderstahl",
        quantity: 1,
        unit: "pauschal",
        unitPrice: 4_000,
        receivedQuantity: 0,
      }],
      createdAt: "2026-08-12T10:00:00.000Z",
      updatedAt: "2026-08-12T10:00:00.000Z",
    };

    expect(
      buildProjectCostControlling(project, [timeEntry], [directCost], [purchaseOrder]),
    ).toMatchObject({
      procurementCommitmentNet: 4_000,
      forecastCostRecorded: 6_200,
      forecastContributionNet: 3_800,
      forecastMarginPercent: 38,
    });
  });
});
