import type {
  PlanningApprovalRole,
  PlanningApprovalStatus,
  WeeklyPlanningApproval,
} from "@/domain/workspace";

const roles: PlanningApprovalRole[] = [
  "sales",
  "calculation",
  "project-management",
];
const statuses: PlanningApprovalStatus[] = ["pending", "approved", "rejected"];
const weekPattern = /^\d{4}-KW(?:0[1-9]|[1-4]\d|5[0-3])$/;

export function normalizeWeeklyPlanningApprovals(value: unknown) {
  if (!Array.isArray(value)) return [];
  const unique = new Map<string, WeeklyPlanningApproval>();
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const source = entry as Partial<WeeklyPlanningApproval>;
    const role = roles.includes(source.role as PlanningApprovalRole)
      ? (source.role as PlanningApprovalRole)
      : null;
    const status = statuses.includes(source.status as PlanningApprovalStatus)
      ? (source.status as PlanningApprovalStatus)
      : null;
    const responsible = source.responsible?.trim() ?? "";
    if (
      !role ||
      !status ||
      typeof source.id !== "string" ||
      !source.id.trim() ||
      typeof source.week !== "string" ||
      !weekPattern.test(source.week) ||
      !responsible ||
      typeof source.updatedAt !== "string" ||
      Number.isNaN(Date.parse(source.updatedAt)) ||
      typeof source.dataFingerprint !== "string" ||
      !source.dataFingerprint
    ) {
      continue;
    }
    const normalized: WeeklyPlanningApproval = {
      id: source.id.trim(),
      week: source.week,
      role,
      status,
      responsible,
      note: typeof source.note === "string" ? source.note.trim() : "",
      updatedAt: source.updatedAt,
      dataFingerprint: source.dataFingerprint,
    };
    const key = `${normalized.week}:${normalized.role}`;
    const current = unique.get(key);
    if (!current || current.updatedAt < normalized.updatedAt) {
      unique.set(key, normalized);
    }
  }
  return [...unique.values()]
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
    .slice(0, 300);
}
