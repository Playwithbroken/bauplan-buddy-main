import type { Project } from "@/services/api/projects.api";

export type ProjectTaskStatus = "completed" | "in-progress" | "pending";
export type ProjectTaskPriority = "low" | "medium" | "high" | "critical";

export type ProjectOverviewMilestone = {
  name: string;
  date: string;
  completed: boolean;
  progress: number;
};

export type ProjectOverviewTask = {
  id: number;
  name: string;
  assignee: string;
  status: ProjectTaskStatus;
  priority: ProjectTaskPriority;
  dueDate: string;
  progress: number;
};

export type ProjectOverviewRisk = {
  level: "low" | "medium" | "high";
  description: string;
  impact: string;
};

export interface ProjectTeamMember {
  id: string;
  name: string;
  role: string;
  email?: string;
  phone?: string;
  hourlyRate?: number;
  isExternal: boolean;
  joinedAt: string;
}

export type ProjectOverview = {
  id: string;
  quoteId?: string | null;
  name: string;
  status: string;
  archivedAt?: string | null;
  progress: number;
  budget: number;
  spent: number;
  team: number;
  location: string;
  phase: string;
  startDate: string;
  endDate: string;
  customer: string;
  customerId: string;
  customerEmail?: string;
  customerAddress?: string;
  address: string;
  description: string;
  documents: string[];
  milestones: ProjectOverviewMilestone[];
  tasks: ProjectOverviewTask[];
  risks: ProjectOverviewRisk[];
  teamMembers?: ProjectTeamMember[];
};

type ProjectOverviewSource = Partial<ProjectOverview> &
  Partial<Project> & {
    customer?: string;
    customerName?: string;
    customerEmail?: string;
    customerAddress?: string;
    location?: string;
    address?: string;
    team?: number;
    teamMembers?: ProjectTeamMember[];
    documents?: string[];
    milestones?: ProjectOverviewMilestone[];
    tasks?: ProjectOverviewTask[];
    risks?: ProjectOverviewRisk[];
    phase?: string;
  };

export type ProjectCreationValues = {
  name: string;
  customerId: string;
  customer: string;
  location: string;
  budget: string;
  startDate: string;
  endDate: string;
  description: string;
};

const normalizeNumber = (value: unknown, fallback = 0) => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  return fallback;
};

const normalizeString = (value: unknown, fallback = "") =>
  typeof value === "string" ? value : fallback;

const normalizeDate = (value: unknown) => {
  const date = normalizeString(value);
  return date ? date.split("T")[0] : "";
};

const normalizeProjectStatus = (status: unknown) => {
  switch (normalizeString(status)) {
    case "on-hold":
      return "paused";
    default:
      return normalizeString(status, "planning");
  }
};

const getDefaultPhase = (status: string) => {
  switch (status) {
    case "active":
      return "Ausfuehrung";
    case "completed":
      return "Abgeschlossen";
    case "paused":
      return "Pausiert";
    case "quote":
      return "Angebot";
    case "archived":
      return "Archiv";
    case "cancelled":
      return "Storniert";
    default:
      return "Planung";
  }
};

export const normalizeProjectOverview = (
  source: ProjectOverviewSource,
): ProjectOverview => {
  const status = source.archivedAt ? 'archived' : normalizeProjectStatus(source.status);
  const id = normalizeString(source.id, `project-${Date.now()}`);
  const teamMembers = Array.isArray(source.teamMembers) ? source.teamMembers : [];

  return {
    id,
    ...(source.quoteId ? { quoteId: source.quoteId } : {}),
    name: normalizeString(source.name, "Unbenanntes Projekt"),
    status,
    archivedAt: source.archivedAt,
    progress: normalizeNumber(source.progress),
    budget: normalizeNumber(source.budget),
    spent: normalizeNumber(source.spent),
    team: normalizeNumber(source.team, teamMembers.length),
    location: normalizeString(source.location ?? source.address),
    phase: normalizeString(source.phase, getDefaultPhase(status)),
    startDate: normalizeDate(source.startDate),
    endDate: normalizeDate(source.endDate),
    customer: normalizeString(
      source.customer ?? source.customerName,
      "Unbekannter Kunde",
    ),
    customerId: normalizeString(source.customerId, `customer-${id}`),
    customerEmail: normalizeString(source.customerEmail) || undefined,
    customerAddress:
      normalizeString(source.customerAddress ?? source.address) || undefined,
    address: normalizeString(source.address ?? source.location),
    description: normalizeString(source.description),
    documents: Array.isArray(source.documents) ? source.documents : [],
    milestones: Array.isArray(source.milestones) ? source.milestones : [],
    tasks: Array.isArray(source.tasks) ? source.tasks : [],
    risks: Array.isArray(source.risks) ? source.risks : [],
    teamMembers,
  };
};

export const createEmptyProjectFormValues = (): ProjectCreationValues => ({
  name: "",
  customerId: "",
  customer: "",
  location: "",
  budget: "",
  startDate: new Date().toISOString().split("T")[0],
  endDate: "",
  description: "",
});

export function projectCreationError(values: ProjectCreationValues): string | null {
  const invalidText = (text: string, multiline = false) => [...text].some(character => {
    const code = character.charCodeAt(0);
    return (code < 32 && (!multiline || ![9, 10, 13].includes(code))) || code === 127
      || (!multiline && [0x2028, 0x2029].includes(code));
  });
  if (!values.name.trim()) return 'Bitte geben Sie einen Projektnamen ein.';
  if (values.name.length > 200 || invalidText(values.name)) return 'Der Projektname darf höchstens 200 Zeichen enthalten und muss einzeilig sein.';
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(values.customerId.trim())) return 'Bitte wählen Sie einen aktiven Kunden aus den Firmendaten.';
  if (values.location.length > 1000 || invalidText(values.location, true)) return 'Der Projektstandort darf höchstens 1.000 Zeichen enthalten und keine Steuerzeichen.';
  if (values.description.length > 10000 || invalidText(values.description, true)) return 'Die Projektbeschreibung darf höchstens 10.000 Zeichen enthalten und keine Steuerzeichen.';
  const budget = values.budget.trim();
  if (budget && (!/^\d+(?:\.\d{1,2})?$/.test(budget) || !Number.isFinite(Number(budget)) || Number(budget) > Number.MAX_SAFE_INTEGER / 100)) {
    return 'Bitte geben Sie ein gültiges, nicht negatives Budget mit höchstens zwei Nachkommastellen ein.';
  }
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number(value.slice(0, 4)) >= 1900 &&
    Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
  if (!validDate(values.startDate)) return 'Bitte geben Sie ein gültiges Startdatum ein.';
  if (values.endDate && (!validDate(values.endDate) || values.endDate < values.startDate)) return 'Das geplante Enddatum muss gültig sein und darf nicht vor dem Startdatum liegen.';
  return null;
}
