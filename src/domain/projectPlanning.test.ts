import {
  buildProjectWeeklyCapacity,
  createMetalworkProjectPlan,
  normalizeProjectPhases,
  updateProjectPhasePlan,
} from "@/domain/projectPlanning";
import type { WorkspaceItem } from "@/domain/workspace";

const project = (
  updates: Partial<WorkspaceItem> = {},
): WorkspaceItem => ({
  id: "PRJ-021",
  title: "Produktionshalle",
  subtitle: "Industriebau",
  status: "Aktiv",
  date: "2026-07-31",
  executionStart: "2026-09-01",
  executionEnd: "2026-12-18",
  constructionHours: 240,
  workshopHours: 1_200,
  assemblyHours: 360,
  ...updates,
});

describe("project planning", () => {
  it("creates twelve linked work packages and preserves area hours", () => {
    const phases = createMetalworkProjectPlan(project(), "2026-08-03");
    expect(phases).toHaveLength(12);
    expect(phases[0]).toMatchObject({
      id: "PRJ-021-PH-01",
      name: "Projektstart und Übergabe",
      predecessorIds: [],
    });
    expect(phases[1].predecessorIds).toEqual(["PRJ-021-PH-01"]);
    expect(phases.at(-1)).toMatchObject({
      milestone: "Abnahme",
      area: "assembly",
    });
    const sum = (area: string) =>
      phases
        .filter((phase) => phase.area === area)
        .reduce((total, phase) => total + phase.plannedHours, 0);
    expect(sum("construction")).toBe(240);
    expect(sum("workshop")).toBe(1_200);
    expect(sum("assembly")).toBe(360);
  });

  it("cascades a delayed predecessor without shortening successors", () => {
    const phases = createMetalworkProjectPlan(project(), "2026-08-03");
    const previousSuccessorDuration = phases[1].workdays;
    const shifted = updateProjectPhasePlan(phases, phases[0].id, {
      plannedEnd: "2026-09-15",
    });
    expect(shifted[1].plannedStart).toBe("2026-09-16");
    expect(shifted[1].workdays).toBe(previousSuccessorDuration);
    expect(shifted[1].plannedEnd >= shifted[1].plannedStart).toBe(true);
  });

  it("aggregates concrete phase hours by calendar week", () => {
    const plannedProject = project({
      projectPhases: createMetalworkProjectPlan(project(), "2026-08-03"),
    });
    const rows = buildProjectWeeklyCapacity([plannedProject]);
    expect(rows.length).toBeGreaterThan(5);
    expect(
      rows.reduce((total, row) => total + row.construction, 0),
    ).toBeCloseTo(240, 1);
    expect(
      rows.reduce((total, row) => total + row.workshop, 0),
    ).toBeCloseTo(1_200, 1);
    expect(
      rows.reduce((total, row) => total + row.assembly, 0),
    ).toBeCloseTo(360, 1);
  });

  it("drops malformed or foreign project phases", () => {
    expect(
      normalizeProjectPhases(
        [
          {
            id: "OTHER-PH-01",
            name: "Fremd",
            plannedStart: "2026-09-01",
            plannedEnd: "2026-09-02",
            workdays: 2,
            plannedHours: 10,
            area: "workshop",
            predecessorIds: [],
            status: "Geplant",
          },
        ],
        "PRJ-021",
      ),
    ).toBeUndefined();
  });

  it("normalizes qualifications and unique positive assignments", () => {
    const normalized = normalizeProjectPhases(
      [
        {
          ...createMetalworkProjectPlan(project(), "2026-08-03")[0],
          requiredQualifications: ["Schweißen MAG", " Schweißen MAG ", 7],
          assignments: [
            { memberId: "EMP-1", plannedHours: 12.26 },
            { memberId: "EMP-1", plannedHours: 5 },
            { memberId: "EMP-2", plannedHours: -1 },
            { memberId: "EMP-3", plannedHours: Number.POSITIVE_INFINITY },
          ],
        },
      ],
      "PRJ-021",
    );
    expect(normalized?.[0]).toMatchObject({
      requiredQualifications: ["Schweißen MAG"],
      assignments: [{ memberId: "EMP-1", plannedHours: 12.3 }],
    });
  });
});
