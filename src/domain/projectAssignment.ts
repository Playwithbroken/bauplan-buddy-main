import type {
  ProjectPhase,
  WorkforceMember,
} from "@/domain/workspace";
import type { ProjectMemberWeeklyDemandRow } from "@/domain/projectPlanning";
import type { WorkforceMemberWeeklyCapacityRow } from "@/domain/workforceCapacity";

function normalizedQualifications(values: string[]) {
  return new Set(values.map((value) => value.trim().toLocaleLowerCase("de-DE")));
}

export function memberMeetsPhaseRequirements(
  phase: ProjectPhase,
  member: WorkforceMember,
) {
  const qualifications = normalizedQualifications(member.qualifications);
  return (
    member.active &&
    member.area === phase.area &&
    (!member.activeFrom || member.activeFrom <= phase.plannedEnd) &&
    (!member.activeUntil || member.activeUntil >= phase.plannedStart) &&
    (phase.requiredQualifications ?? []).every((qualification) =>
      qualifications.has(qualification.trim().toLocaleLowerCase("de-DE")),
    )
  );
}

export function assessPhaseAssignments(
  phase: ProjectPhase,
  members: WorkforceMember[],
) {
  const membersById = new Map(members.map((member) => [member.id, member]));
  const assignedHours = (phase.assignments ?? []).reduce(
    (sum, assignment) => sum + assignment.plannedHours,
    0,
  );
  const invalidAssignments = (phase.assignments ?? []).flatMap((assignment) => {
    const member = membersById.get(assignment.memberId);
    if (!member) return [{ memberId: assignment.memberId, reason: "Mitarbeiter fehlt" }];
    if (!member.active) return [{ memberId: member.id, reason: "Mitarbeiter ist inaktiv" }];
    if (member.area !== phase.area) return [{ memberId: member.id, reason: "Bereich passt nicht" }];
    if (
      (member.activeFrom && member.activeFrom > phase.plannedEnd) ||
      (member.activeUntil && member.activeUntil < phase.plannedStart)
    ) {
      return [{ memberId: member.id, reason: "Im Zeitraum nicht aktiv" }];
    }
    const qualifications = normalizedQualifications(member.qualifications);
    const missing = (phase.requiredQualifications ?? []).filter(
      (qualification) =>
        !qualifications.has(qualification.trim().toLocaleLowerCase("de-DE")),
    );
    return missing.length
      ? [{ memberId: member.id, reason: `Qualifikation fehlt: ${missing.join(", ")}` }]
      : [];
  });
  const roundedAssignedHours = Math.round(assignedHours * 10) / 10;
  const unassignedHours = Math.round(
    Math.max(0, phase.plannedHours - roundedAssignedHours) * 10,
  ) / 10;
  const overassignedHours = Math.round(
    Math.max(0, roundedAssignedHours - phase.plannedHours) * 10,
  ) / 10;
  return {
    assignedHours: roundedAssignedHours,
    unassignedHours,
    overassignedHours,
    invalidAssignments,
    valid: !overassignedHours && !invalidAssignments.length,
  };
}

export type PersonalWeeklyCapacityRow = {
  week: string;
  memberId: string;
  memberName: string;
  plannableHours: number;
  assignedHours: number;
  balanceHours: number;
  utilizationPercent: number;
  bottleneck: boolean;
};

export function buildPersonalWeeklyCapacityComparison(
  members: WorkforceMember[],
  capacity: WorkforceMemberWeeklyCapacityRow[],
  demand: ProjectMemberWeeklyDemandRow[],
) {
  const membersById = new Map(members.map((member) => [member.id, member]));
  const capacityByKey = new Map(
    capacity.map((row) => [`${row.week}:${row.memberId}`, row]),
  );
  const demandByKey = new Map(
    demand.map((row) => [`${row.week}:${row.memberId}`, row]),
  );
  const keys = [...new Set([...capacityByKey.keys(), ...demandByKey.keys()])];
  return keys
    .map((key): PersonalWeeklyCapacityRow => {
      const capacityRow = capacityByKey.get(key);
      const demandRow = demandByKey.get(key);
      const memberId = capacityRow?.memberId ?? demandRow!.memberId;
      const plannableHours = capacityRow?.plannableHours ?? 0;
      const assignedHours = demandRow?.plannedHours ?? 0;
      const balanceHours = Math.round((plannableHours - assignedHours) * 10) / 10;
      return {
        week: capacityRow?.week ?? demandRow!.week,
        memberId,
        memberName: membersById.get(memberId)?.name ?? "Mitarbeiter fehlt",
        plannableHours,
        assignedHours,
        balanceHours,
        utilizationPercent:
          plannableHours > 0
            ? Math.round((assignedHours / plannableHours) * 100)
            : assignedHours > 0
              ? 999
              : 0,
        bottleneck: balanceHours < 0,
      };
    })
    .sort(
      (left, right) =>
        left.week.localeCompare(right.week) ||
        left.memberName.localeCompare(right.memberName, "de"),
    );
}
