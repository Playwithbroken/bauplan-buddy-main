import type {
  ProjectPlanningArea,
  WorkforceCapacityEvent,
  WorkforceCapacityEventType,
  WorkforceMember,
} from "@/domain/workspace";
import { normalizeInternalHourlyCostRate } from "@/domain/internalCostRate";

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const areas: ProjectPlanningArea[] = [
  "construction",
  "workshop",
  "assembly",
];
const eventTypes: WorkforceCapacityEventType[] = [
  "vacation",
  "sickness",
  "holiday",
  "shutdown",
  "overtime",
];

function text(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function date(value: unknown) {
  if (typeof value !== "string" || !isoDatePattern.test(value)) return undefined;
  const parsed = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? undefined : value;
}

function numberInRange(
  value: unknown,
  minimum: number,
  maximum: number,
  fallback: number,
) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(maximum, Math.max(minimum, value))
    : fallback;
}

export function normalizeWorkforceMembers(value: unknown): WorkforceMember[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  const members: WorkforceMember[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== "object") continue;
    const source = candidate as Partial<WorkforceMember>;
    const id = text(source.id, 80);
    const name = text(source.name, 120);
    if (!id || !name || ids.has(id) || !areas.includes(source.area!)) continue;
    ids.add(id);
    const activeFrom = date(source.activeFrom);
    const activeUntil = date(source.activeUntil);
    if (activeFrom && activeUntil && activeFrom > activeUntil) continue;
    const internalHourlyCostRate = normalizeInternalHourlyCostRate(
      source.internalHourlyCostRate,
    );
    members.push({
      id,
      name,
      area: source.area!,
      qualifications: Array.isArray(source.qualifications)
        ? [
            ...new Set(
              source.qualifications
                .map((item) => text(item, 80))
                .filter(Boolean),
            ),
          ].slice(0, 20)
        : [],
      weeklyHours: numberInRange(source.weeklyHours, 1, 60, 40),
      plannablePercent: numberInRange(source.plannablePercent, 80, 85, 85),
      ...(internalHourlyCostRate ? { internalHourlyCostRate } : {}),
      activeFrom,
      activeUntil,
      active: source.active !== false,
    });
    if (members.length >= 500) break;
  }
  return members;
}

export function normalizeWorkforceCapacityEvents(
  value: unknown,
  members: WorkforceMember[],
): WorkforceCapacityEvent[] {
  if (!Array.isArray(value)) return [];
  const memberIds = new Set(members.map((member) => member.id));
  const ids = new Set<string>();
  const events: WorkforceCapacityEvent[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== "object") continue;
    const source = candidate as Partial<WorkforceCapacityEvent>;
    const id = text(source.id, 80);
    const start = date(source.start);
    const end = date(source.end);
    const memberId = text(source.memberId, 80) || undefined;
    const personal =
      source.type === "vacation" ||
      source.type === "sickness" ||
      source.type === "overtime";
    const hoursPerDay =
      source.hoursPerDay === undefined
        ? undefined
        : numberInRange(source.hoursPerDay, 0, 16, 0);
    if (
      !id ||
      ids.has(id) ||
      !start ||
      !end ||
      start > end ||
      !eventTypes.includes(source.type!) ||
      (personal && (!memberId || !memberIds.has(memberId))) ||
      (source.type === "overtime" && !hoursPerDay) ||
      (memberId && !memberIds.has(memberId)) ||
      (source.area && !areas.includes(source.area))
    ) {
      continue;
    }
    ids.add(id);
    events.push({
      id,
      type: source.type!,
      start,
      end,
      memberId: personal ? memberId : undefined,
      area: personal ? undefined : source.area,
      hoursPerDay,
      note: text(source.note, 200) || undefined,
    });
    if (events.length >= 2_000) break;
  }
  return events;
}
