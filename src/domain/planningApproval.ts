import type {
  LocalWorkspace,
  PlanningApprovalRole,
  WeeklyPlanningApproval,
} from "@/domain/workspace";

export const planningApprovalRoles: Array<{
  id: PlanningApprovalRole;
  label: string;
}> = [
  { id: "sales", label: "Vertrieb" },
  { id: "calculation", label: "Kalkulation" },
  { id: "project-management", label: "Projektleitung" },
];

function weekKey(year: number, week: number) {
  return `${year}-KW${String(week).padStart(2, "0")}`;
}

function isoWeek(value: Date) {
  const target = new Date(
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate(), 12),
  );
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const year = target.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1, 12));
  const week = Math.ceil(
    ((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return weekKey(year, week);
}

export function getCurrentIsoWeek(value = new Date()) {
  return isoWeek(value);
}

export function getIsoWeekForDate(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : isoWeek(date);
}

function stableWorkspaceSnapshot(store: LocalWorkspace) {
  return {
    projects: store.projects.map((project) => ({
      id: project.id,
      status: project.status,
      amount: project.amount,
      phases: project.projectPhases,
      risks: project.projectRisks,
      buffers: project.projectBuffers,
    })),
    quotes: store.quotes.map((quote) => ({
      id: quote.id,
      status: quote.status,
      amount: quote.amount,
      pipelineStatus: quote.pipelineStatus,
      probability: quote.winProbability,
      start: quote.executionStart,
      end: quote.executionEnd,
      decision: quote.expectedDecisionDate,
      construction: quote.constructionHours,
      workshop: quote.workshopHours,
      assembly: quote.assemblyHours,
    })),
    members: store.workforceMembers,
    events: store.workforceCapacityEvents,
    settings: store.quotePipelineSettings,
  };
}

export function buildPlanningDataFingerprint(store: LocalWorkspace) {
  const value = JSON.stringify(stableWorkspaceSnapshot(store));
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `plan-${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

export function getPlanningApprovalStatus(
  approvals: WeeklyPlanningApproval[],
  week: string,
  fingerprint: string,
) {
  return planningApprovalRoles.map((role) => {
    const approval = approvals.find(
      (entry) => entry.week === week && entry.role === role.id,
    );
    return {
      ...role,
      approval,
      stale: Boolean(approval && approval.dataFingerprint !== fingerprint),
    };
  });
}

export function getPlanningReleaseGate(store: LocalWorkspace, week: string) {
  const fingerprint = buildPlanningDataFingerprint(store);
  const approvals = getPlanningApprovalStatus(
    store.weeklyPlanningApprovals,
    week,
    fingerprint,
  );
  const missingRoles = approvals
    .filter(
      (entry) =>
        entry.stale || !entry.approval || entry.approval.status !== "approved",
    )
    .map((entry) => entry.label);
  return { released: missingRoles.length === 0, missingRoles, fingerprint };
}
