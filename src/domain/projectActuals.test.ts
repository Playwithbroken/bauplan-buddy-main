import {
  buildProjectPhaseActualComparison,
  getMemberDailyActualHours,
  normalizeProjectTimeEntries,
} from "@/domain/projectActuals";
import type {
  ProjectTimeEntry,
  WorkforceMember,
  WorkspaceItem,
} from "@/domain/workspace";

const project: WorkspaceItem = {
  id: "PRJ-1",
  title: "Halle",
  subtitle: "",
  status: "Aktiv",
  date: "2026-08-03",
  projectPhases: [{
    id: "PRJ-1-PH-01",
    name: "Fertigung",
    order: 1,
    plannedStart: "2026-08-03",
    plannedEnd: "2026-08-07",
    workdays: 5,
    plannedHours: 40,
    area: "workshop",
    predecessorIds: [],
    status: "In Arbeit",
  }],
};

const member: WorkforceMember = {
  id: "EMP-1",
  name: "Anna Stahl",
  area: "workshop",
  qualifications: [],
  weeklyHours: 40,
  plannablePercent: 80,
  active: true,
};

const entry: ProjectTimeEntry = {
  id: "ZEIT-1",
  projectId: project.id,
  phaseId: "PRJ-1-PH-01",
  memberId: member.id,
  workDate: "2026-08-03",
  hours: 8,
  note: "Rahmen geschweißt",
  createdAt: "2026-08-03T15:00:00.000Z",
  updatedAt: "2026-08-03T15:00:00.000Z",
};

describe("project actual hours", () => {
  it("normalizes only entries with valid workspace relationships", () => {
    expect(
      normalizeProjectTimeEntries(
        [
          entry,
          { ...entry, id: "ZEIT-2", phaseId: "FREMD" },
          { ...entry, id: "ZEIT-3", hours: 25 },
          { ...entry, id: "ZEIT-4", hours: 17 },
        ],
        [project],
        [member],
      ),
    ).toEqual([entry]);
  });

  it("calculates daily totals without double-counting an edited entry", () => {
    expect(getMemberDailyActualHours([entry, { ...entry, id: "ZEIT-2", hours: 4 }], member.id, entry.workDate)).toBe(12);
    expect(getMemberDailyActualHours([entry], member.id, entry.workDate, entry.id)).toBe(0);
  });

  it("derives transparent phase plan-actual variance", () => {
    expect(
      buildProjectPhaseActualComparison(project, [entry, { ...entry, id: "ZEIT-2", hours: 36 }])[0],
    ).toMatchObject({
      plannedHours: 40,
      actualHours: 44,
      varianceHours: 4,
      utilizationPercent: 110,
      laborCostVariance: null,
    });
  });

  it("uses immutable plan and actual rate snapshots for complete labor costs", () => {
    const ratedProject: WorkspaceItem = {
      ...project,
      projectPhases: project.projectPhases?.map((phase) => ({
        ...phase,
        assignments: [
          {
            memberId: member.id,
            plannedHours: 40,
            hourlyCostRateSnapshot: 70,
          },
        ],
      })),
    };
    const [row] = buildProjectPhaseActualComparison(ratedProject, [
      { ...entry, hours: 8, hourlyCostRateSnapshot: 85 },
    ]);

    expect(row).toMatchObject({
      ratedPlannedHours: 40,
      ratedActualHours: 8,
      plannedLaborCost: 2800,
      actualLaborCost: 680,
      laborCostVariance: -2120,
    });
  });

  it("never presents a partial rate coverage as a cost variance", () => {
    const partiallyRatedProject: WorkspaceItem = {
      ...project,
      projectPhases: project.projectPhases?.map((phase) => ({
        ...phase,
        assignments: [
          {
            memberId: member.id,
            plannedHours: 20,
            hourlyCostRateSnapshot: 70,
          },
        ],
      })),
    };
    const [row] = buildProjectPhaseActualComparison(partiallyRatedProject, [
      entry,
    ]);

    expect(row).toMatchObject({
      ratedPlannedHours: 20,
      ratedActualHours: 0,
      plannedLaborCost: 1400,
      actualLaborCost: 0,
      laborCostVariance: null,
    });
  });
});
