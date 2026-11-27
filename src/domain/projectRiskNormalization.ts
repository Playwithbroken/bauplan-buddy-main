import type {
  ProjectBufferPlan,
  ProjectRisk,
  ProjectRiskCatalogItem,
  ProjectRiskCategory,
  ProjectRiskLevel,
} from "@/domain/workspace";

const categories: ProjectRiskCategory[] = ["technical", "delivery", "capacity", "weather", "external"];
const levels: ProjectRiskLevel[] = ["Niedrig", "Mittel", "Hoch", "Kritisch"];
const statuses = ["Offen", "In Bearbeitung", "Erledigt"];
const isoDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

const text = (value: unknown, length: number) =>
  typeof value === "string" ? value.trim().slice(0, length) : "";
const number = (value: unknown, maximum: number) =>
  typeof value === "number" && Number.isFinite(value)
    ? Math.min(maximum, Math.max(0, Math.round(value * 10) / 10))
    : 0;

export function normalizeProjectBufferPlan(value: unknown): ProjectBufferPlan | undefined {
  if (!value || typeof value !== "object") return undefined;
  const source = value as Partial<ProjectBufferPlan>;
  return {
    phaseDays: number(source.phaseDays, 365),
    deliveryDays: number(source.deliveryDays, 365),
    projectDays: number(source.projectDays, 365),
    capacityHours: number(source.capacityHours, 100_000),
    managementReserveDays: number(source.managementReserveDays, 365),
  };
}

export function normalizeProjectRiskCatalog(value: unknown): ProjectRiskCatalogItem[] {
  if (!Array.isArray(value)) return [];
  const ids = new Set<string>();
  return value.flatMap((entry): ProjectRiskCatalogItem[] => {
    if (!entry || typeof entry !== "object") return [];
    const source = entry as Partial<ProjectRiskCatalogItem>;
    const id = text(source.id, 80);
    const title = text(source.title, 160);
    if (!id || !title || ids.has(id) || !categories.includes(source.category!) || !levels.includes(source.defaultLevel!)) return [];
    ids.add(id);
    return [{
      id,
      title,
      category: source.category!,
      defaultLevel: source.defaultLevel!,
      defaultImpactDays: number(source.defaultImpactDays, 365),
      defaultImpactHours: number(source.defaultImpactHours, 100_000),
    }];
  }).slice(0, 500);
}

export function normalizeProjectRisks(value: unknown, projectId: string, phaseIds: string[]): ProjectRisk[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const allowedPhases = new Set(phaseIds);
  const ids = new Set<string>();
  const risks = value.flatMap((entry): ProjectRisk[] => {
    if (!entry || typeof entry !== "object") return [];
    const source = entry as Partial<ProjectRisk>;
    const id = text(source.id, 100);
    const title = text(source.title, 160);
    const reason = text(source.reason, 500);
    const countermeasure = text(source.countermeasure, 500);
    const owner = text(source.owner, 120);
    const identifiedAt = text(source.identifiedAt, 40);
    const phaseIds = Array.isArray(source.phaseIds)
      ? [...new Set(source.phaseIds.filter((phaseId): phaseId is string => typeof phaseId === "string" && allowedPhases.has(phaseId)))]
      : [];
    const phaseBindingRequired = source.category === "weather" || source.category === "external";
    if (!id.startsWith(`${projectId}-RSK-`) || ids.has(id) || !title || !reason || !countermeasure || !owner || !categories.includes(source.category!) || !levels.includes(source.level!) || !statuses.includes(source.status ?? "") || !isoDate.test(identifiedAt) || (phaseBindingRequired && !phaseIds.length)) return [];
    ids.add(id);
    return [{
      id,
      catalogItemId: text(source.catalogItemId, 80) || undefined,
      title,
      category: source.category!,
      level: source.level!,
      status: source.status!,
      phaseIds,
      impactDays: number(source.impactDays, 365),
      impactHours: number(source.impactHours, 100_000),
      reason,
      countermeasure,
      owner,
      identifiedAt,
    }];
  });
  return risks.length ? risks.slice(0, 1_000) : undefined;
}
