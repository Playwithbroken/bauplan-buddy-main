import type {
  ProjectDirectCostBudget,
  ProjectDirectCostCategory,
  ProjectDirectCostEntry,
  WorkspaceItem,
} from "@/domain/workspace";
import { roundCurrency } from "@/domain/internalCostRate";

export const projectDirectCostCategories: ProjectDirectCostCategory[] = [
  "material",
  "equipment",
  "subcontractor",
];

export const projectDirectCostCategoryLabels: Record<
  ProjectDirectCostCategory,
  string
> = {
  material: "Material",
  equipment: "Maschinen und Geräte",
  subcontractor: "Fremdleistungen",
};

const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DIRECT_COST = 1_000_000_000;

function isIsoDate(value: unknown): value is string {
  return (
    typeof value === "string" &&
    isoDatePattern.test(value) &&
    !Number.isNaN(Date.parse(`${value}T12:00:00Z`))
  );
}

function normalizeAmount(value: unknown, allowZero: boolean) {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < (allowZero ? 0 : 0.01)
  ) {
    return undefined;
  }
  return roundCurrency(Math.min(MAX_DIRECT_COST, value));
}

function text(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function timestamp(value: unknown, fallback: string) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? value
    : fallback;
}

export function normalizeProjectDirectCostBudget(
  value: unknown,
): ProjectDirectCostBudget | undefined {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Partial<Record<ProjectDirectCostCategory, unknown>>;
  const budget: ProjectDirectCostBudget = {};
  for (const category of projectDirectCostCategories) {
    const amount = normalizeAmount(source[category], true);
    if (amount !== undefined) budget[category] = amount;
  }
  return Object.keys(budget).length ? budget : undefined;
}

export function normalizeProjectDirectCostEntries(
  value: unknown,
  projects: WorkspaceItem[],
): ProjectDirectCostEntry[] {
  if (!Array.isArray(value)) return [];
  const phaseToProject = new Map<string, string>();
  for (const project of projects) {
    for (const phase of project.projectPhases ?? []) {
      phaseToProject.set(phase.id, project.id);
    }
  }
  const ids = new Set<string>();
  const entries: ProjectDirectCostEntry[] = [];
  for (const candidate of value) {
    if (!candidate || typeof candidate !== "object") continue;
    const source = candidate as Partial<ProjectDirectCostEntry>;
    const id = text(source.id, 120);
    const projectId = text(source.projectId, 80);
    const phaseId = text(source.phaseId, 120);
    const description = text(source.description, 200);
    const netAmount = normalizeAmount(source.netAmount, false);
    if (
      !id ||
      ids.has(id) ||
      phaseToProject.get(phaseId) !== projectId ||
      !projectDirectCostCategories.includes(source.category!) ||
      !isIsoDate(source.documentDate) ||
      netAmount === undefined ||
      !description
    ) {
      continue;
    }
    const createdAt = timestamp(
      source.createdAt,
      `${source.documentDate}T12:00:00.000Z`,
    );
    ids.add(id);
    entries.push({
      id,
      projectId,
      phaseId,
      category: source.category!,
      documentDate: source.documentDate,
      netAmount,
      description,
      ...(text(source.supplier, 120)
        ? { supplier: text(source.supplier, 120) }
        : {}),
      ...(text(source.reference, 80)
        ? { reference: text(source.reference, 80) }
        : {}),
      createdAt,
      updatedAt: timestamp(source.updatedAt, createdAt),
    });
    if (entries.length >= 10_000) break;
  }
  return entries.sort(
    (left, right) =>
      right.documentDate.localeCompare(left.documentDate) ||
      right.updatedAt.localeCompare(left.updatedAt),
  );
}

export type ProjectDirectCostComparisonRow = {
  category: ProjectDirectCostCategory;
  plannedNet: number;
  actualNet: number;
  varianceNet: number | null;
  budgetedPhaseCount: number;
  phaseCount: number;
};

export function buildProjectDirectCostComparison(
  project: WorkspaceItem,
  entries: ProjectDirectCostEntry[],
): ProjectDirectCostComparisonRow[] {
  const phases = project.projectPhases ?? [];
  return projectDirectCostCategories.map((category) => {
    const budgets = phases.flatMap((phase) => {
      const amount = phase.directCostBudget?.[category];
      return amount === undefined ? [] : [amount];
    });
    const plannedNet = roundCurrency(
      budgets.reduce((sum, amount) => sum + amount, 0),
    );
    const actualNet = roundCurrency(
      entries
        .filter(
          (entry) =>
            entry.projectId === project.id && entry.category === category,
        )
        .reduce((sum, entry) => sum + entry.netAmount, 0),
    );
    const complete = budgets.length === phases.length;
    return {
      category,
      plannedNet,
      actualNet,
      varianceNet: complete ? roundCurrency(actualNet - plannedNet) : null,
      budgetedPhaseCount: budgets.length,
      phaseCount: phases.length,
    };
  });
}
