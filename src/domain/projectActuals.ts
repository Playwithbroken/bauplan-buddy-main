import type {
  ProjectTimeEntry,
  WorkforceMember,
  WorkspaceItem,
} from "@/domain/workspace";
import {
  normalizeInternalHourlyCostRate,
  roundCurrency,
} from "@/domain/internalCostRate";

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

const isIsoDate = (value: unknown): value is string =>
  typeof value === "string" &&
  isoDatePattern.test(value) &&
  !Number.isNaN(Date.parse(`${value}T12:00:00Z`));

const normalizeTimestamp = (value: unknown, fallback: string) =>
  typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? value
    : fallback;

export function normalizeProjectTimeEntries(
  value: unknown,
  projects: WorkspaceItem[],
  members: WorkforceMember[],
): ProjectTimeEntry[] {
  if (!Array.isArray(value)) return [];
  const phaseToProject = new Map<string, string>();
  for (const project of projects) {
    for (const phase of project.projectPhases ?? []) {
      phaseToProject.set(phase.id, project.id);
    }
  }
  const memberIds = new Set(members.map((member) => member.id));
  const acceptedIds = new Set<string>();
  const dailyHours = new Map<string, number>();
  const normalized: ProjectTimeEntry[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== "object") continue;
    const source = candidate as Partial<ProjectTimeEntry>;
    const id =
      typeof source.id === "string" ? source.id.trim().slice(0, 120) : "";
    const projectId =
      typeof source.projectId === "string"
        ? source.projectId.trim().slice(0, 80)
        : "";
    const phaseId =
      typeof source.phaseId === "string"
        ? source.phaseId.trim().slice(0, 120)
        : "";
    const memberId =
      typeof source.memberId === "string"
        ? source.memberId.trim().slice(0, 80)
        : "";
    if (
      !id ||
      acceptedIds.has(id) ||
      phaseToProject.get(phaseId) !== projectId ||
      !memberIds.has(memberId) ||
      !isIsoDate(source.workDate) ||
      typeof source.hours !== "number" ||
      !Number.isFinite(source.hours) ||
      source.hours <= 0 ||
      source.hours > 24
    ) {
      continue;
    }
    const hours = Math.round(source.hours * 10) / 10;
    const dailyKey = `${memberId}\u0000${source.workDate}`;
    const nextDailyHours = (dailyHours.get(dailyKey) ?? 0) + hours;
    if (nextDailyHours > 24) continue;
    const createdAt = normalizeTimestamp(
      source.createdAt,
      `${source.workDate}T12:00:00.000Z`,
    );
    acceptedIds.add(id);
    dailyHours.set(dailyKey, nextDailyHours);
    const hourlyCostRateSnapshot = normalizeInternalHourlyCostRate(
      source.hourlyCostRateSnapshot,
    );
    normalized.push({
      id,
      projectId,
      phaseId,
      memberId,
      workDate: source.workDate,
      hours,
      ...(hourlyCostRateSnapshot ? { hourlyCostRateSnapshot } : {}),
      note:
        typeof source.note === "string"
          ? source.note.trim().slice(0, 240)
          : "",
      createdAt,
      updatedAt: normalizeTimestamp(source.updatedAt, createdAt),
    });
    if (normalized.length >= 10_000) break;
  }
  return normalized.sort((left, right) =>
    right.workDate.localeCompare(left.workDate) ||
    right.updatedAt.localeCompare(left.updatedAt),
  );
}

export function getMemberDailyActualHours(
  entries: ProjectTimeEntry[],
  memberId: string,
  workDate: string,
  excludedEntryId = "",
) {
  return Math.round(
    entries
      .filter(
        (entry) =>
          entry.id !== excludedEntryId &&
          entry.memberId === memberId &&
          entry.workDate === workDate,
      )
      .reduce((sum, entry) => sum + entry.hours, 0) * 10,
  ) / 10;
}

export type ProjectPhaseActualComparisonRow = {
  phaseId: string;
  phaseName: string;
  plannedHours: number;
  actualHours: number;
  varianceHours: number;
  utilizationPercent: number;
  ratedPlannedHours: number;
  ratedActualHours: number;
  plannedLaborCost: number;
  actualLaborCost: number;
  laborCostVariance: number | null;
};

export function buildProjectPhaseActualComparison(
  project: WorkspaceItem,
  entries: ProjectTimeEntry[],
): ProjectPhaseActualComparisonRow[] {
  const actualByPhase = new Map<
    string,
    { hours: number; ratedHours: number; cost: number }
  >();
  for (const entry of entries) {
    if (entry.projectId !== project.id) continue;
    const current = actualByPhase.get(entry.phaseId) ?? {
      hours: 0,
      ratedHours: 0,
      cost: 0,
    };
    const rate = normalizeInternalHourlyCostRate(
      entry.hourlyCostRateSnapshot,
    );
    actualByPhase.set(entry.phaseId, {
      hours: current.hours + entry.hours,
      ratedHours: current.ratedHours + (rate ? entry.hours : 0),
      cost: current.cost + (rate ? entry.hours * rate : 0),
    });
  }
  return (project.projectPhases ?? []).map((phase) => {
    const actual = actualByPhase.get(phase.id) ?? {
      hours: 0,
      ratedHours: 0,
      cost: 0,
    };
    const actualHours = Math.round(actual.hours * 10) / 10;
    const varianceHours = Math.round((actualHours - phase.plannedHours) * 10) / 10;
    const planned = (phase.assignments ?? []).reduce(
      (sum, assignment) => {
        const rate = normalizeInternalHourlyCostRate(
          assignment.hourlyCostRateSnapshot,
        );
        return {
          hours: sum.hours + (rate ? assignment.plannedHours : 0),
          cost: sum.cost + (rate ? assignment.plannedHours * rate : 0),
        };
      },
      { hours: 0, cost: 0 },
    );
    const ratedPlannedHours = Math.round(planned.hours * 10) / 10;
    const ratedActualHours = Math.round(actual.ratedHours * 10) / 10;
    const plannedLaborCost = roundCurrency(planned.cost);
    const actualLaborCost = roundCurrency(actual.cost);
    const costsComplete =
      ratedPlannedHours === phase.plannedHours &&
      ratedActualHours === actualHours;
    return {
      phaseId: phase.id,
      phaseName: phase.name,
      plannedHours: phase.plannedHours,
      actualHours,
      varianceHours,
      utilizationPercent:
        phase.plannedHours > 0
          ? Math.round((actualHours / phase.plannedHours) * 1_000) / 10
          : actualHours > 0
            ? 100
            : 0,
      ratedPlannedHours,
      ratedActualHours,
      plannedLaborCost,
      actualLaborCost,
      laborCostVariance: costsComplete
        ? roundCurrency(actualLaborCost - plannedLaborCost)
        : null,
    };
  });
}
