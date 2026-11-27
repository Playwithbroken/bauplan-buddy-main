import type {
  ProjectPhase,
  ProjectPlanningArea,
  WorkspaceItem,
} from "@/domain/workspace";
export { normalizeProjectPhases } from "@/domain/projectPlanningNormalization";

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;

export const projectPlanningAreaLabels: Record<ProjectPlanningArea, string> = {
  construction: "Konstruktion",
  workshop: "Werkstatt",
  assembly: "Montage",
};

const phaseTemplate: Array<
  Pick<ProjectPhase, "name" | "area" | "milestone"> & {
    durationWeight: number;
    hoursWeight: number;
  }
> = [
  { name: "Projektstart und Übergabe", area: "construction", durationWeight: 5, hoursWeight: 5 },
  { name: "Aufmaß und Grundlagen", area: "construction", durationWeight: 8, hoursWeight: 10 },
  { name: "Statik und technische Klärung", area: "construction", durationWeight: 10, hoursWeight: 15 },
  { name: "Konstruktion", area: "construction", durationWeight: 15, hoursWeight: 45 },
  { name: "Konstruktionsfreigabe", area: "construction", milestone: "Freigabe", durationWeight: 5, hoursWeight: 10 },
  { name: "Arbeitsvorbereitung", area: "construction", durationWeight: 7, hoursWeight: 15 },
  { name: "Materialbeschaffung", area: "workshop", milestone: "Material", durationWeight: 10, hoursWeight: 10 },
  { name: "Fertigung", area: "workshop", milestone: "Fertigung", durationWeight: 20, hoursWeight: 60 },
  { name: "Oberflächenbehandlung", area: "workshop", durationWeight: 7, hoursWeight: 30 },
  { name: "Logistik und Montagevorbereitung", area: "assembly", durationWeight: 5, hoursWeight: 15 },
  { name: "Montage", area: "assembly", milestone: "Montage", durationWeight: 6, hoursWeight: 70 },
  { name: "Abnahme und Dokumentation", area: "assembly", milestone: "Abnahme", durationWeight: 2, hoursWeight: 15 },
];

function parseIsoDate(value: string) {
  if (!isoDatePattern.test(value)) return null;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatIsoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function isWorkday(date: Date) {
  const day = date.getUTCDay();
  return day !== 0 && day !== 6;
}

export function addWorkdays(value: string, count: number) {
  const source = parseIsoDate(value);
  if (!source) return value;
  const date = new Date(source);
  let remaining = Math.max(0, Math.round(count));
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (isWorkday(date)) remaining -= 1;
  }
  return formatIsoDate(date);
}

export function countWorkdays(start: string, end: string) {
  const first = parseIsoDate(start);
  const last = parseIsoDate(end);
  if (!first || !last || first > last) return 0;
  let count = 0;
  const cursor = new Date(first);
  while (cursor <= last) {
    if (isWorkday(cursor)) count += 1;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

function distributeInteger(total: number, weights: number[], minimum: number) {
  const safeTotal = Math.max(minimum * weights.length, Math.round(total));
  const weightTotal = weights.reduce((sum, value) => sum + value, 0);
  const values = weights.map((weight) =>
    Math.max(minimum, Math.floor((safeTotal * weight) / weightTotal)),
  );
  let remainder = safeTotal - values.reduce((sum, value) => sum + value, 0);
  let index = 0;
  while (remainder > 0) {
    values[index % values.length] += 1;
    remainder -= 1;
    index += 1;
  }
  return values;
}

export function createMetalworkProjectPlan(
  project: WorkspaceItem,
  fallbackStart: string,
) {
  const start = parseIsoDate(project.executionStart ?? "")
    ? project.executionStart!
    : fallbackStart;
  const requestedEnd = parseIsoDate(project.executionEnd ?? "")
    ? project.executionEnd!
    : addWorkdays(start, 59);
  const durations = distributeInteger(
    Math.max(phaseTemplate.length, countWorkdays(start, requestedEnd)),
    phaseTemplate.map((phase) => phase.durationWeight),
    1,
  );
  const areaHours: Record<ProjectPlanningArea, number> = {
    construction: Math.max(0, Math.round(project.constructionHours ?? 0)),
    workshop: Math.max(0, Math.round(project.workshopHours ?? 0)),
    assembly: Math.max(0, Math.round(project.assemblyHours ?? 0)),
  };
  const hoursByArea = new Map<ProjectPlanningArea, number[]>();
  for (const area of Object.keys(areaHours) as ProjectPlanningArea[]) {
    const areaPhases = phaseTemplate.filter((phase) => phase.area === area);
    hoursByArea.set(
      area,
      distributeInteger(
        areaHours[area],
        areaPhases.map((phase) => phase.hoursWeight),
        0,
      ),
    );
  }
  const areaIndexes: Record<ProjectPlanningArea, number> = {
    construction: 0,
    workshop: 0,
    assembly: 0,
  };
  let cursor = start;
  return phaseTemplate.map((template, index): ProjectPhase => {
    const workdays = durations[index];
    const plannedEnd = addWorkdays(cursor, workdays - 1);
    const areaIndex = areaIndexes[template.area]++;
    const phase: ProjectPhase = {
      id: `${project.id}-PH-${String(index + 1).padStart(2, "0")}`,
      name: template.name,
      order: index + 1,
      plannedStart: cursor,
      plannedEnd,
      workdays,
      plannedHours: hoursByArea.get(template.area)?.[areaIndex] ?? 0,
      area: template.area,
      predecessorIds:
        index === 0
          ? []
          : [`${project.id}-PH-${String(index).padStart(2, "0")}`],
      milestone: template.milestone,
      status: "Geplant",
    };
    cursor = addWorkdays(plannedEnd, 1);
    return phase;
  });
}

export function updateProjectPhasePlan(
  phases: ProjectPhase[],
  phaseId: string,
  updates: Partial<ProjectPhase>,
) {
  const next = phases.map((phase) =>
    phase.id === phaseId ? { ...phase, ...updates, id: phase.id } : { ...phase },
  );
  const changedIndex = next.findIndex((phase) => phase.id === phaseId);
  if (changedIndex < 0) return phases;
  const changed = next[changedIndex];
  if (
    !parseIsoDate(changed.plannedStart) ||
    !parseIsoDate(changed.plannedEnd) ||
    changed.plannedStart > changed.plannedEnd
  ) {
    return phases;
  }
  changed.workdays = Math.max(
    1,
    countWorkdays(changed.plannedStart, changed.plannedEnd),
  );
  for (let index = changedIndex + 1; index < next.length; index += 1) {
    const phase = next[index];
    const predecessors = next.filter((candidate) =>
      phase.predecessorIds.includes(candidate.id),
    );
    if (!predecessors.length) continue;
    const earliestStart = addWorkdays(
      predecessors
        .map((predecessor) => predecessor.plannedEnd)
        .sort()
        .at(-1)!,
      1,
    );
    if (phase.plannedStart < earliestStart) {
      phase.plannedStart = earliestStart;
      phase.plannedEnd = addWorkdays(earliestStart, phase.workdays - 1);
    }
  }
  return next;
}

function getIsoWeekKey(value: string) {
  const date = parseIsoDate(value);
  if (!date) return null;
  const target = new Date(date);
  const day = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1, 12));
  const week = Math.ceil(
    ((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7,
  );
  return `${target.getUTCFullYear()}-KW${String(week).padStart(2, "0")}`;
}

function distributePhaseHours(
  phase: ProjectPhase,
  hours: number,
  add: (week: string, hours: number) => void,
) {
  let cursor = phase.plannedStart;
  const hoursPerDay = hours / Math.max(1, phase.workdays);
  for (let day = 0; day < phase.workdays; day += 1) {
    const week = getIsoWeekKey(cursor);
    if (week) add(week, hoursPerDay);
    cursor = addWorkdays(cursor, 1);
  }
}

export function buildProjectWeeklyCapacity(projects: WorkspaceItem[]) {
  const rows = new Map<
    string,
    { week: string; construction: number; workshop: number; assembly: number }
  >();
  for (const project of projects) {
    for (const phase of project.projectPhases ?? []) {
      distributePhaseHours(phase, phase.plannedHours, (week, hours) => {
          const row = rows.get(week) ?? {
            week,
            construction: 0,
            workshop: 0,
            assembly: 0,
          };
          row[phase.area] += hours;
          rows.set(week, row);
      });
    }
  }
  return [...rows.values()]
    .sort((a, b) => a.week.localeCompare(b.week))
    .map((row) => ({
      ...row,
      construction: Math.round(row.construction * 10) / 10,
      workshop: Math.round(row.workshop * 10) / 10,
      assembly: Math.round(row.assembly * 10) / 10,
    }));
}

export type ProjectMemberWeeklyDemandRow = {
  week: string;
  memberId: string;
  plannedHours: number;
};

export function buildProjectMemberWeeklyDemand(projects: WorkspaceItem[]) {
  const rows = new Map<string, ProjectMemberWeeklyDemandRow>();
  for (const project of projects) {
    for (const phase of project.projectPhases ?? []) {
      for (const assignment of phase.assignments ?? []) {
        distributePhaseHours(
          phase,
          assignment.plannedHours,
          (week, hours) => {
            const key = `${week}:${assignment.memberId}`;
            const row = rows.get(key) ?? {
              week,
              memberId: assignment.memberId,
              plannedHours: 0,
            };
            row.plannedHours += hours;
            rows.set(key, row);
          },
        );
      }
    }
  }
  return [...rows.values()]
    .sort(
      (left, right) =>
        left.week.localeCompare(right.week) ||
        left.memberId.localeCompare(right.memberId),
    )
    .map((row) => ({
      ...row,
      plannedHours: Math.round(row.plannedHours * 10) / 10,
    }));
}
