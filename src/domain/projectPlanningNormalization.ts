import type { ProjectPhase, ProjectPhaseAssignment } from "@/domain/workspace";
import { normalizeInternalHourlyCostRate } from "@/domain/internalCostRate";
import { normalizeProjectDirectCostBudget } from "@/domain/projectDirectCosts";

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

const isIsoDate = (value: unknown): value is string =>
  typeof value === "string" &&
  isoDatePattern.test(value) &&
  !Number.isNaN(Date.parse(`${value}T12:00:00Z`));

function countWorkdays(start: string, end: string) {
  const cursor = new Date(`${start}T12:00:00Z`);
  const last = new Date(`${end}T12:00:00Z`);
  let count = 0;
  while (cursor <= last) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return Math.max(1, count);
}

function normalizeQualifications(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(
      value
        .filter((item): item is string => typeof item === "string")
        .map((item) => item.trim().slice(0, 80))
        .filter(Boolean),
    ),
  ].slice(0, 20);
}

function normalizeAssignments(value: unknown) {
  if (!Array.isArray(value)) return [];
  const memberIds = new Set<string>();
  const assignments: ProjectPhaseAssignment[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== "object") continue;
    const source = candidate as Partial<ProjectPhaseAssignment>;
    const memberId =
      typeof source.memberId === "string"
        ? source.memberId.trim().slice(0, 80)
        : "";
    if (
      !memberId ||
      memberIds.has(memberId) ||
      typeof source.plannedHours !== "number" ||
      !Number.isFinite(source.plannedHours) ||
      source.plannedHours <= 0
    ) {
      continue;
    }
    memberIds.add(memberId);
    const hourlyCostRateSnapshot = normalizeInternalHourlyCostRate(
      source.hourlyCostRateSnapshot,
    );
    assignments.push({
      memberId,
      plannedHours: Math.min(
        1_000_000,
        Math.round(source.plannedHours * 10) / 10,
      ),
      ...(hourlyCostRateSnapshot ? { hourlyCostRateSnapshot } : {}),
    });
    if (assignments.length >= 100) break;
  }
  return assignments;
}

export function normalizeProjectPhases(
  value: unknown,
  projectId: string,
): ProjectPhase[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const acceptedIds = new Set<string>();
  const phases = value.flatMap((entry, index): ProjectPhase[] => {
    if (!entry || typeof entry !== "object") return [];
    const source = entry as Partial<ProjectPhase>;
    const id =
      typeof source.id === "string" &&
      source.id.startsWith(`${projectId}-PH-`) &&
      !acceptedIds.has(source.id)
        ? source.id
        : "";
    if (
      !id ||
      typeof source.name !== "string" ||
      !source.name.trim() ||
      !isIsoDate(source.plannedStart) ||
      !isIsoDate(source.plannedEnd) ||
      source.plannedStart > source.plannedEnd ||
      !["construction", "workshop", "assembly"].includes(source.area ?? "") ||
      !["Geplant", "In Arbeit", "Abgeschlossen", "Blockiert"].includes(
        source.status ?? "",
      )
    ) {
      return [];
    }
    acceptedIds.add(id);
    return [{
      id,
      name: source.name.trim().slice(0, 120),
      order: index + 1,
      plannedStart: source.plannedStart,
      plannedEnd: source.plannedEnd,
      actualStart: isIsoDate(source.actualStart)
        ? source.actualStart
        : undefined,
      actualEnd: isIsoDate(source.actualEnd) ? source.actualEnd : undefined,
      workdays: Math.min(
        1_000,
        countWorkdays(source.plannedStart, source.plannedEnd),
      ),
      plannedHours: Math.max(
        0,
        Math.min(1_000_000, Math.round((source.plannedHours ?? 0) * 10) / 10),
      ),
      area: source.area!,
      requiredQualifications: normalizeQualifications(
        source.requiredQualifications,
      ),
      assignments: normalizeAssignments(source.assignments),
      directCostBudget: normalizeProjectDirectCostBudget(
        source.directCostBudget,
      ),
      responsible:
        typeof source.responsible === "string"
          ? source.responsible.trim().slice(0, 120)
          : undefined,
      predecessorIds: Array.isArray(source.predecessorIds)
        ? source.predecessorIds.filter(
            (predecessorId): predecessorId is string =>
              typeof predecessorId === "string" &&
              acceptedIds.has(predecessorId),
          )
        : [],
      milestone: ["Freigabe", "Material", "Fertigung", "Montage", "Abnahme"].includes(
        source.milestone ?? "",
      )
        ? source.milestone
        : undefined,
      status: source.status!,
      delayReason:
        typeof source.delayReason === "string"
          ? source.delayReason.trim().slice(0, 500) || undefined
          : undefined,
      countermeasure:
        typeof source.countermeasure === "string"
          ? source.countermeasure.trim().slice(0, 500) || undefined
          : undefined,
      delayOwner:
        typeof source.delayOwner === "string"
          ? source.delayOwner.trim().slice(0, 120) || undefined
          : undefined,
    }];
  });
  return phases.length ? phases : undefined;
}
