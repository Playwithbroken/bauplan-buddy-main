import {
  assessPhaseAssignments,
  buildPersonalWeeklyCapacityComparison,
  memberMeetsPhaseRequirements,
} from "@/domain/projectAssignment";
import { buildProjectMemberWeeklyDemand } from "@/domain/projectPlanning";
import { buildWorkforceMemberWeeklyCapacity } from "@/domain/workforceCapacity";
import type {
  ProjectPhase,
  WorkforceMember,
  WorkspaceItem,
} from "@/domain/workspace";

const members: WorkforceMember[] = [
  {
    id: "EMP-1",
    name: "Anna Stahl",
    area: "workshop",
    qualifications: ["Schweißen MAG"],
    weeklyHours: 40,
    plannablePercent: 80,
    active: true,
  },
  {
    id: "EMP-2",
    name: "Ben Montage",
    area: "assembly",
    qualifications: ["Hubarbeitsbühne"],
    weeklyHours: 40,
    plannablePercent: 80,
    active: true,
  },
];

const phase = (updates: Partial<ProjectPhase> = {}): ProjectPhase => ({
  id: "PRJ-1-PH-01",
  name: "Fertigung",
  order: 1,
  plannedStart: "2026-08-03",
  plannedEnd: "2026-08-07",
  workdays: 5,
  plannedHours: 40,
  area: "workshop",
  requiredQualifications: ["Schweißen MAG"],
  assignments: [{ memberId: "EMP-1", plannedHours: 40 }],
  predecessorIds: [],
  status: "Geplant",
  ...updates,
});

describe("project phase assignments", () => {
  it("accepts matching area and qualifications", () => {
    expect(memberMeetsPhaseRequirements(phase(), members[0])).toBe(true);
    expect(assessPhaseAssignments(phase(), members)).toMatchObject({
      assignedHours: 40,
      unassignedHours: 0,
      overassignedHours: 0,
      invalidAssignments: [],
      valid: true,
    });
  });

  it("explains qualification, area and overassignment errors", () => {
    const assessment = assessPhaseAssignments(
      phase({
        assignments: [
          { memberId: "EMP-1", plannedHours: 30 },
          { memberId: "EMP-2", plannedHours: 20 },
        ],
      }),
      members,
    );
    expect(assessment.overassignedHours).toBe(10);
    expect(assessment.invalidAssignments).toEqual([
      { memberId: "EMP-2", reason: "Bereich passt nicht" },
    ]);
    expect(assessment.valid).toBe(false);
  });

  it("compares assignments with absence-adjusted personal capacity", () => {
    const project = {
      id: "PRJ-1",
      title: "Halle",
      subtitle: "Stahlbau",
      status: "Aktiv",
      date: "2026-08-03",
      projectPhases: [phase()],
    } satisfies WorkspaceItem;
    const capacity = buildWorkforceMemberWeeklyCapacity(
      members,
      [
        {
          id: "ABS-1",
          type: "vacation",
          start: "2026-08-03",
          end: "2026-08-04",
          memberId: "EMP-1",
        },
      ],
      "2026-08-03",
      "2026-08-07",
    );
    const comparison = buildPersonalWeeklyCapacityComparison(
      members,
      capacity,
      buildProjectMemberWeeklyDemand([project]),
    );
    expect(comparison.find((row) => row.memberId === "EMP-1")).toMatchObject({
      week: "2026-KW32",
      plannableHours: 19.2,
      assignedHours: 40,
      balanceHours: -20.8,
      bottleneck: true,
    });
  });
});
