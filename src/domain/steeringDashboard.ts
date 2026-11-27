import { buildProjectWeeklyCapacity } from "@/domain/projectPlanning";
import { assessProjectRisk } from "@/domain/projectRisk";
import {
  buildWeeklyCapacityPreview,
  getWinProbability,
  isClosedQuote,
  isWonQuote,
  quoteCapacityAreas,
  type QuoteCapacityArea,
} from "@/domain/quotePipeline";
import { buildWorkforceWeeklyCapacity } from "@/domain/workforceCapacity";
import {
  getPlanningApprovalStatus,
  planningApprovalRoles,
} from "@/domain/planningApproval";
export {
  buildPlanningDataFingerprint,
  getCurrentIsoWeek,
  getPlanningApprovalStatus,
  planningApprovalRoles,
} from "@/domain/planningApproval";
import type {
  LocalWorkspace,
  ProjectPlanningArea,
  WorkspaceItem,
} from "@/domain/workspace";

export type SteeringWeeklyRow = {
  week: string;
  area: ProjectPlanningArea;
  plannableHours: number;
  secureHours: number;
  expectedHours: number;
  maximumHours: number;
  scenarioHours: number;
  expectedBalanceHours: number;
  expectedUtilizationPercent: number;
  maximumBottleneck: boolean;
  scenarioBottleneck: boolean;
};

export type SteeringMonthlyRow = {
  month: string;
  secureHours: number;
  expectedHours: number;
  maximumHours: number;
  scenarioHours: number;
  plannableHours: number;
  secureOrderVolume: number;
  expectedOrderVolume: number;
  maximumOrderVolume: number;
};

const round = (value: number) => Math.round(value * 10) / 10;
const roundMoney = (value: number) => Math.round(value * 100) / 100;

function weekKey(year: number, week: number) {
  return `${year}-KW${String(week).padStart(2, "0")}`;
}

function isoWeekMonday(key: string) {
  const match = /^(\d{4})-KW(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const week = Number(match[2]);
  const januaryFourth = new Date(Date.UTC(year, 0, 4, 12));
  const day = januaryFourth.getUTCDay() || 7;
  januaryFourth.setUTCDate(januaryFourth.getUTCDate() - day + 1 + (week - 1) * 7);
  return januaryFourth;
}

function safeYear(value: number) {
  return Number.isInteger(value) && value >= 2020 && value <= 2100
    ? value
    : new Date().getFullYear();
}

function activeProjects(store: LocalWorkspace) {
  return store.projects.filter(
    (project) =>
      project.status !== "Abgeschlossen" && (project.projectPhases?.length ?? 0) > 0,
  );
}

function forecastQuotes(store: LocalWorkspace) {
  const convertedQuoteIds = new Set(
    store.projects.map((project) => project.quoteId).filter(Boolean),
  );
  return store.quotes.filter(
    (quote) =>
      !isClosedQuote(quote) &&
      !convertedQuoteIds.has(quote.id),
  );
}

export function buildSteeringWeeklyRows(
  store: LocalWorkspace,
  selectedScenarioQuoteIds: string[] = [],
) {
  const year = safeYear(store.quotePipelineSettings.planningYear);
  const projectDemand = new Map(
    buildProjectWeeklyCapacity(activeProjects(store)).map((row) => [row.week, row]),
  );
  const quotes = forecastQuotes(store);
  const selected = new Set(selectedScenarioQuoteIds);
  const selectedQuotes = quotes.filter(
    (quote) => !isWonQuote(quote) && selected.has(quote.id),
  );
  const capacity = buildWorkforceWeeklyCapacity(
    store.workforceMembers,
    store.workforceCapacityEvents,
    `${year}-01-01`,
    `${year}-12-31`,
  );
  const capacityByKey = new Map(
    capacity.map((row) => [`${row.week}:${row.area}`, row.plannableHours]),
  );
  const rows: SteeringWeeklyRow[] = [];

  for (const areaDefinition of quoteCapacityAreas) {
    const quoteForecast = buildWeeklyCapacityPreview(
      quotes,
      areaDefinition.id,
      store.quotePipelineSettings,
    );
    const selectedForecast = buildWeeklyCapacityPreview(
      selectedQuotes,
      areaDefinition.id,
      store.quotePipelineSettings,
    );
    for (const quoteRow of quoteForecast) {
      const week = weekKey(year, quoteRow.week);
      const projects = projectDemand.get(week);
      const projectHours = projects?.[areaDefinition.id] ?? 0;
      const selectedMaximum = selectedForecast[quoteRow.week - 1]?.maximum ?? 0;
      const plannableHours = capacityByKey.get(`${week}:${areaDefinition.id}`) ?? 0;
      const secureHours = projectHours + quoteRow.secure;
      const expectedHours = projectHours + quoteRow.expected;
      const maximumHours = projectHours + quoteRow.maximum;
      const scenarioHours = secureHours + selectedMaximum;
      rows.push({
        week,
        area: areaDefinition.id,
        plannableHours: round(plannableHours),
        secureHours: round(secureHours),
        expectedHours: round(expectedHours),
        maximumHours: round(maximumHours),
        scenarioHours: round(scenarioHours),
        expectedBalanceHours: round(plannableHours - expectedHours),
        expectedUtilizationPercent:
          plannableHours > 0
            ? Math.round((expectedHours / plannableHours) * 100)
            : expectedHours > 0
              ? 999
              : 0,
        maximumBottleneck: maximumHours > plannableHours,
        scenarioBottleneck: scenarioHours > plannableHours,
      });
    }
  }
  return rows.sort((left, right) =>
    left.week === right.week
      ? quoteCapacityAreas.findIndex((area) => area.id === left.area) -
        quoteCapacityAreas.findIndex((area) => area.id === right.area)
      : left.week.localeCompare(right.week),
  );
}

export function buildSteeringMonthlyRows(
  rows: SteeringWeeklyRow[],
  store?: LocalWorkspace,
) {
  const months = new Map<string, SteeringMonthlyRow>();
  for (const row of rows) {
    const monday = isoWeekMonday(row.week);
    if (!monday) continue;
    const month = monday.toISOString().slice(0, 7);
    const current = months.get(month) ?? {
      month,
      secureHours: 0,
      expectedHours: 0,
      maximumHours: 0,
      scenarioHours: 0,
      plannableHours: 0,
      secureOrderVolume: 0,
      expectedOrderVolume: 0,
      maximumOrderVolume: 0,
    };
    current.secureHours += row.secureHours;
    current.expectedHours += row.expectedHours;
    current.maximumHours += row.maximumHours;
    current.scenarioHours += row.scenarioHours;
    current.plannableHours += row.plannableHours;
    months.set(month, current);
  }
  if (store) {
    for (const project of activeProjects(store)) {
      const month = (project.projectPhases?.[0]?.plannedStart ?? project.date).slice(0, 7);
      const current = months.get(month);
      if (current && typeof project.amount === "number") {
        current.secureOrderVolume += Math.max(0, project.amount);
        current.expectedOrderVolume += Math.max(0, project.amount);
        current.maximumOrderVolume += Math.max(0, project.amount);
      }
    }
    for (const quote of forecastQuotes(store)) {
      const month = (quote.expectedDecisionDate ?? quote.executionStart ?? quote.date).slice(0, 7);
      const current = months.get(month);
      if (!current || typeof quote.amount !== "number") continue;
      const amount = Math.max(0, quote.amount);
      if (isWonQuote(quote)) {
        current.secureOrderVolume += amount;
        current.expectedOrderVolume += amount;
        current.maximumOrderVolume += amount;
      } else {
        current.expectedOrderVolume += amount * (getWinProbability(quote) / 100);
        current.maximumOrderVolume += amount;
      }
    }
  }
  return [...months.values()].map((row) => ({
    ...row,
    secureHours: round(row.secureHours),
    expectedHours: round(row.expectedHours),
    maximumHours: round(row.maximumHours),
    scenarioHours: round(row.scenarioHours),
    plannableHours: round(row.plannableHours),
    secureOrderVolume: roundMoney(row.secureOrderVolume),
    expectedOrderVolume: roundMoney(row.expectedOrderVolume),
    maximumOrderVolume: roundMoney(row.maximumOrderVolume),
  }));
}

export function buildSteeringProjectHealth(projects: WorkspaceItem[]) {
  return projects
    .filter((project) => (project.projectPhases?.length ?? 0) > 0)
    .map((project) => {
      const phases = project.projectPhases ?? [];
      const risk = assessProjectRisk(project);
      const plannedEnd = phases.reduce(
        (latest, phase) => (phase.plannedEnd > latest ? phase.plannedEnd : latest),
        "",
      );
      const actualEnd = phases.reduce(
        (latest, phase) =>
          phase.actualEnd && phase.actualEnd > latest ? phase.actualEnd : latest,
        "",
      );
      return {
        id: project.id,
        title: project.title,
        plannedEnd,
        actualEnd,
        openRiskCount: (project.projectRisks ?? []).filter(
          (entry) => entry.status !== "Erledigt",
        ).length,
        warningCount: risk.warnings.length,
        endDateAtRisk: risk.endDateAtRisk,
      };
    })
    .sort((left, right) =>
      Number(right.endDateAtRisk) - Number(left.endDateAtRisk) ||
      left.plannedEnd.localeCompare(right.plannedEnd),
    );
}

export function steeringDashboardToCsv(input: {
  week: string;
  rows: SteeringWeeklyRow[];
  approvals: ReturnType<typeof getPlanningApprovalStatus>;
}) {
  const lines = [
    [
      "Kalenderwoche",
      "Bereich",
      "Planbar",
      "Sicher",
      "Erwartet",
      "Maximal",
      "Szenario",
      "Freigabestatus",
    ],
  ];
  const approvalLabel = input.approvals
    .map((entry) =>
      `${entry.label}: ${entry.stale ? "veraltet" : entry.approval?.status ?? "offen"}`,
    )
    .join(" | ");
  for (const row of input.rows) {
    if (row.week !== input.week) continue;
    const area = quoteCapacityAreas.find(
      (definition) => definition.id === (row.area as QuoteCapacityArea),
    );
    lines.push([
      row.week,
      area?.label ?? row.area,
      String(row.plannableHours),
      String(row.secureHours),
      String(row.expectedHours),
      String(row.maximumHours),
      String(row.scenarioHours),
      approvalLabel,
    ]);
  }
  return lines
    .map((line) => line.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(";"))
    .join("\r\n");
}
