import {
  buildProjectDirectCostComparison,
  normalizeProjectDirectCostBudget,
  normalizeProjectDirectCostEntries,
} from "@/domain/projectDirectCosts";
import type {
  ProjectDirectCostEntry,
  ProjectPhase,
  WorkspaceItem,
} from "@/domain/workspace";

function phase(id: string, budget?: ProjectPhase["directCostBudget"]): ProjectPhase {
  return {
    id,
    name: id,
    order: 1,
    plannedStart: "2026-08-10",
    plannedEnd: "2026-08-10",
    workdays: 1,
    plannedHours: 8,
    area: "workshop",
    predecessorIds: [],
    status: "Geplant",
    directCostBudget: budget,
  };
}

const project: WorkspaceItem = {
  id: "PRJ-1",
  title: "Testprojekt",
  subtitle: "",
  status: "Aktiv",
  date: "2026-08-10",
  projectPhases: [
    phase("PHA-1", { material: 1_000, equipment: 0 }),
    phase("PHA-2", { material: 500, equipment: 250 }),
  ],
};

function entry(
  overrides: Partial<ProjectDirectCostEntry> = {},
): ProjectDirectCostEntry {
  return {
    id: "KOST-1",
    projectId: "PRJ-1",
    phaseId: "PHA-1",
    category: "material",
    documentDate: "2026-08-10",
    netAmount: 650.126,
    description: "Stahlprofile",
    createdAt: "2026-08-10T10:00:00.000Z",
    updatedAt: "2026-08-10T10:00:00.000Z",
    ...overrides,
  };
}

describe("projectDirectCosts", () => {
  it("erhält ein explizites Nullbudget und entfernt ungültige Werte", () => {
    expect(
      normalizeProjectDirectCostBudget({
        material: 0,
        equipment: -1,
        subcontractor: Number.NaN,
      }),
    ).toEqual({ material: 0 });
  });

  it("normalisiert nur Kosten mit passendem Projekt- und Phasenbezug", () => {
    const normalized = normalizeProjectDirectCostEntries(
      [
        entry(),
        entry({ id: "KOST-2", projectId: "PRJ-X" }),
        entry({ id: "KOST-3", phaseId: "PHA-X" }),
        entry({ id: "KOST-4", description: "" }),
      ],
      [project],
    );

    expect(normalized).toHaveLength(1);
    expect(normalized[0]).toMatchObject({
      id: "KOST-1",
      netAmount: 650.13,
      description: "Stahlprofile",
    });
  });

  it("berechnet Abweichungen nur bei vollständig gepflegten Budgets", () => {
    const rows = buildProjectDirectCostComparison(project, [
      entry(),
      entry({
        id: "KOST-2",
        phaseId: "PHA-2",
        category: "equipment",
        netAmount: 300,
      }),
    ]);

    expect(rows.find((row) => row.category === "material")).toMatchObject({
      plannedNet: 1_500,
      actualNet: 650.13,
      varianceNet: -849.87,
      budgetedPhaseCount: 2,
    });
    expect(rows.find((row) => row.category === "equipment")).toMatchObject({
      plannedNet: 250,
      actualNet: 300,
      varianceNet: 50,
      budgetedPhaseCount: 2,
    });
    expect(rows.find((row) => row.category === "subcontractor")).toMatchObject({
      varianceNet: null,
      budgetedPhaseCount: 0,
    });
  });
});
