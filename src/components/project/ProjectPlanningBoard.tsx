import { useEffect, useMemo, useState } from "react";
import { CalendarRange, Pencil, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  buildProjectWeeklyCapacity,
  buildProjectMemberWeeklyDemand,
  projectPlanningAreaLabels,
} from "@/domain/projectPlanning";
import {
  assessPhaseAssignments,
  buildPersonalWeeklyCapacityComparison,
  memberMeetsPhaseRequirements,
} from "@/domain/projectAssignment";
import { phaseNeedsDelayAction } from "@/domain/projectRisk";
import ProjectActualHoursPanel from "@/components/project/ProjectActualHoursPanel";
import ProjectDirectCostsPanel from "@/components/project/ProjectDirectCostsPanel";
import { buildWorkforceMemberWeeklyCapacity } from "@/domain/workforceCapacity";
import type { PurchaseOrder } from "@/domain/operations";
import type {
  ProjectBufferPlan,
  ProjectPhase,
  ProjectPhaseAssignment,
  ProjectDirectCostCategory,
  ProjectDirectCostEntry,
  ProjectMilestoneType,
  ProjectPhaseStatus,
  ProjectPlanningArea,
  ProjectTimeEntry,
  WorkforceCapacityEvent,
  WorkforceMember,
  WorkspaceItem,
} from "@/domain/workspace";

type Props = {
  projects: WorkspaceItem[];
  invoices: WorkspaceItem[];
  workforceMembers: WorkforceMember[];
  workforceCapacityEvents: WorkforceCapacityEvent[];
  projectTimeEntries: ProjectTimeEntry[];
  projectDirectCostEntries: ProjectDirectCostEntry[];
  purchaseOrders: PurchaseOrder[];
  onInitialize: (projectId: string) => Promise<boolean>;
  onUpdatePhase: (
    projectId: string,
    phaseId: string,
    updates: Partial<ProjectPhase>,
  ) => Promise<boolean>;
  onSaveTimeEntry: (entry: ProjectTimeEntry) => boolean;
  onDeleteTimeEntry: (entryId: string) => boolean;
  onSaveDirectCost: (entry: ProjectDirectCostEntry) => boolean;
  onDeleteDirectCost: (entryId: string) => boolean;
};

const statusOptions: ProjectPhaseStatus[] = [
  "Geplant",
  "In Arbeit",
  "Abgeschlossen",
  "Blockiert",
];
const areaOptions: ProjectPlanningArea[] = [
  "construction",
  "workshop",
  "assembly",
];
const milestoneOptions: Array<ProjectMilestoneType | ""> = [
  "",
  "Freigabe",
  "Material",
  "Fertigung",
  "Montage",
  "Abnahme",
];

function PhaseEditor({
  phase,
  workforceMembers,
  onSave,
  onClose,
}: {
  phase: ProjectPhase;
  workforceMembers: WorkforceMember[];
  onSave: (updates: Partial<ProjectPhase>) => Promise<boolean>;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState(phase);
  const [qualificationText, setQualificationText] = useState(
    (phase.requiredQualifications ?? []).join(", "),
  );
  const requiredQualifications = [
    ...new Set(
      qualificationText
        .split(",")
        .map((value) => value.trim().slice(0, 80))
        .filter(Boolean),
    ),
  ].slice(0, 20);
  const assessedDraft = { ...draft, requiredQualifications };
  const assignmentAssessment = assessPhaseAssignments(
    assessedDraft,
    workforceMembers,
  );
  const validDates =
    draft.plannedStart.length === 10 &&
    draft.plannedEnd.length === 10 &&
    draft.plannedStart <= draft.plannedEnd;
  const needsDelayAction = phaseNeedsDelayAction(draft);
  const validDelayAction =
    !needsDelayAction ||
    Boolean(
      draft.delayReason?.trim() &&
        draft.countermeasure?.trim() &&
        draft.delayOwner?.trim(),
    );

  const update = <Key extends keyof ProjectPhase>(
    key: Key,
    value: ProjectPhase[Key],
  ) => setDraft((current) => ({ ...current, [key]: value }));

  const updateAssignments = (assignments: ProjectPhaseAssignment[]) =>
    update("assignments", assignments);
  const updateDirectCostBudget = (
    category: ProjectDirectCostCategory,
    rawValue: string,
  ) => {
    const next = { ...(draft.directCostBudget ?? {}) };
    if (rawValue === "") delete next[category];
    else next[category] = Math.max(0, Number(rawValue));
    update(
      "directCostBudget",
      Object.keys(next).length ? next : undefined,
    );
  };
  const toggleAssignment = (memberId: string, checked: boolean) => {
    const current = draft.assignments ?? [];
    if (!checked) {
      updateAssignments(current.filter((item) => item.memberId !== memberId));
      return;
    }
    const remaining = Math.max(
      0.5,
      draft.plannedHours - assignmentAssessment.assignedHours,
    );
    updateAssignments([
      ...current,
      {
        memberId,
        plannedHours: Math.round(remaining * 10) / 10,
        hourlyCostRateSnapshot: workforceMembers.find(
          (member) => member.id === memberId,
        )?.internalHourlyCostRate,
      },
    ]);
  };
  const updateAssignmentHours = (memberId: string, plannedHours: number) =>
    updateAssignments(
      (draft.assignments ?? []).map((assignment) =>
        assignment.memberId === memberId
          ? { ...assignment, plannedHours: Math.max(0.5, plannedHours) }
          : assignment,
      ),
    );
  const assignedMemberIds = new Set(
    (draft.assignments ?? []).map((assignment) => assignment.memberId),
  );
  const assignmentCandidates = workforceMembers.filter(
    (member) => member.area === draft.area || assignedMemberIds.has(member.id),
  );

  return (
    <form
      className="min-h-0 min-w-0 space-y-4 overflow-y-auto pb-4"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!validDates || !validDelayAction || !assignmentAssessment.valid) return;
        if (await onSave(assessedDraft)) onClose();
      }}
    >
      <div className="grid min-w-0 gap-3 px-4 sm:grid-cols-2 sm:px-6">
        <label className="space-y-1 text-sm font-medium sm:col-span-2">
          Arbeitspaket
          <Input
            maxLength={120}
            required
            value={draft.name}
            onChange={(event) => update("name", event.target.value)}
          />
        </label>
        {needsDelayAction ? (
          <div className="grid gap-3 sm:col-span-2 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium sm:col-span-2">
              Verzoegerungsgrund
              <Input
                aria-label="Verzoegerungsgrund"
                required
                maxLength={500}
                value={draft.delayReason ?? ""}
                onChange={(event) => update("delayReason", event.target.value)}
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Gegenmassnahme
              <Input
                aria-label="Gegenmassnahme"
                required
                maxLength={500}
                value={draft.countermeasure ?? ""}
                onChange={(event) => update("countermeasure", event.target.value)}
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Massnahmenverantwortlich
              <Input
                aria-label="Massnahmenverantwortlich"
                required
                maxLength={120}
                value={draft.delayOwner ?? ""}
                onChange={(event) => update("delayOwner", event.target.value)}
              />
            </label>
          </div>
        ) : null}
        <label className="space-y-1 text-sm font-medium">
          Soll-Beginn
          <Input
            type="date"
            required
            value={draft.plannedStart}
            onChange={(event) => update("plannedStart", event.target.value)}
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Soll-Ende
          <Input
            type="date"
            required
            aria-invalid={!validDates}
            value={draft.plannedEnd}
            onChange={(event) => update("plannedEnd", event.target.value)}
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Ist-Beginn
          <Input
            type="date"
            value={draft.actualStart ?? ""}
            onChange={(event) =>
              update("actualStart", event.target.value || undefined)
            }
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Ist-Ende
          <Input
            type="date"
            value={draft.actualEnd ?? ""}
            onChange={(event) =>
              update("actualEnd", event.target.value || undefined)
            }
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Bereich
          <select
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={draft.area}
            onChange={(event) =>
              update("area", event.target.value as ProjectPlanningArea)
            }
          >
            {areaOptions.map((area) => (
              <option key={area} value={area}>
                {projectPlanningAreaLabels[area]}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium">
          Planstunden
          <Input
            min={0}
            step="0.5"
            type="number"
            value={draft.plannedHours}
            onChange={(event) =>
              update("plannedHours", Math.max(0, Number(event.target.value)))
            }
          />
        </label>
        <fieldset className="grid gap-3 rounded-md border p-3 sm:col-span-2 sm:grid-cols-3">
          <legend className="px-1 text-sm font-medium">
            Direktkostenbudget netto
          </legend>
          {(
            [
              ["material", "Material"],
              ["equipment", "Maschinen/Geräte"],
              ["subcontractor", "Fremdleistungen"],
            ] as const
          ).map(([category, label]) => (
            <label key={category} className="space-y-1 text-xs font-medium">
              {label}
              <Input
                aria-label={`${label} Budget netto`}
                type="number"
                min={0}
                max={1_000_000_000}
                step={0.01}
                placeholder="Nicht geplant"
                value={draft.directCostBudget?.[category] ?? ""}
                onChange={(event) =>
                  updateDirectCostBudget(category, event.target.value)
                }
              />
            </label>
          ))}
          <p className="text-xs text-muted-foreground sm:col-span-3">
            Leer bedeutet noch nicht geplant. 0,00 € bedeutet ausdrücklich kein Budget.
          </p>
        </fieldset>
        <label className="space-y-1 text-sm font-medium sm:col-span-2">
          Benötigte Qualifikationen
          <Input
            aria-label="Benötigte Qualifikationen"
            maxLength={1_620}
            placeholder="z. B. Schweißen MAG, Hubarbeitsbühne"
            value={qualificationText}
            onChange={(event) => setQualificationText(event.target.value)}
          />
          <span className="block text-xs font-normal text-muted-foreground">
            Mehrere Qualifikationen mit Komma trennen.
          </span>
        </label>
        <fieldset className="space-y-2 rounded-md border p-3 sm:col-span-2">
          <legend className="px-1 text-sm font-medium">Mitarbeiterzuweisung</legend>
          {assignmentCandidates.length ? (
            <div className="space-y-2">
              {assignmentCandidates.map((member) => {
                  const assignment = (draft.assignments ?? []).find(
                    (item) => item.memberId === member.id,
                  );
                  const qualified = memberMeetsPhaseRequirements(
                    assessedDraft,
                    member,
                  );
                  return (
                    <div
                      key={member.id}
                      className="grid min-w-0 gap-2 rounded-md border p-2 sm:grid-cols-[minmax(0,1fr)_120px] sm:items-center"
                    >
                      <label className="flex min-w-0 items-start gap-2 text-sm">
                        <input
                          aria-label={`${member.name} zuweisen`}
                          className="mt-1 h-4 w-4 shrink-0 accent-primary"
                          type="checkbox"
                          checked={Boolean(assignment)}
                          disabled={!qualified && !assignment}
                          onChange={(event) =>
                            toggleAssignment(member.id, event.target.checked)
                          }
                        />
                        <span className="min-w-0">
                          <span className="block font-medium">{member.name}</span>
                          <span className="block break-words text-xs text-muted-foreground">
                            {member.qualifications.join(", ") || "Keine Qualifikation hinterlegt"}
                            {!qualified ? " · Anforderungen nicht erfüllt" : ""}
                          </span>
                          {assignment ? (
                            <span className="block text-xs text-muted-foreground">
                              {assignment.hourlyCostRateSnapshot
                                ? `${assignment.hourlyCostRateSnapshot.toLocaleString("de-DE", { style: "currency", currency: "EUR" })}/h Satz-Snapshot`
                                : "Ohne bewerteten Satz-Snapshot"}
                            </span>
                          ) : null}
                        </span>
                      </label>
                      {assignment ? (
                        <label className="space-y-1 text-xs font-medium">
                          Planstunden
                          <Input
                            aria-label={`Planstunden für ${member.name}`}
                            min={0.5}
                            max={1_000_000}
                            step="0.5"
                            type="number"
                            value={assignment.plannedHours}
                            onChange={(event) =>
                              updateAssignmentHours(
                                member.id,
                                Number(event.target.value),
                              )
                            }
                          />
                        </label>
                      ) : null}
                    </div>
                  );
                })}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              Für diesen Bereich sind noch keine Mitarbeiter hinterlegt.
            </p>
          )}
          <div className="flex flex-wrap gap-2 text-xs">
            <Badge variant="outline">
              {assignmentAssessment.assignedHours.toLocaleString("de-DE")} h zugewiesen
            </Badge>
            {assignmentAssessment.unassignedHours ? (
              <Badge variant="outline">
                {assignmentAssessment.unassignedHours.toLocaleString("de-DE")} h offen
              </Badge>
            ) : null}
            {assignmentAssessment.overassignedHours ? (
              <Badge variant="destructive">
                {assignmentAssessment.overassignedHours.toLocaleString("de-DE")} h überplant
              </Badge>
            ) : null}
          </div>
          {assignmentAssessment.invalidAssignments.map((invalid) => {
            const member = workforceMembers.find(
              (candidate) => candidate.id === invalid.memberId,
            );
            return (
              <div
                key={`${invalid.memberId}-${invalid.reason}`}
                role="alert"
                className="flex flex-wrap items-center justify-between gap-2 text-sm text-destructive"
              >
                <span>{member?.name ?? invalid.memberId}: {invalid.reason}</span>
                {!member ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => toggleAssignment(invalid.memberId, false)}
                  >
                    Zuweisung entfernen
                  </Button>
                ) : null}
              </div>
            );
          })}
        </fieldset>
        <label className="space-y-1 text-sm font-medium">
          Verantwortlich
          <Input
            maxLength={120}
            placeholder="Name oder Rolle"
            value={draft.responsible ?? ""}
            onChange={(event) => update("responsible", event.target.value)}
          />
        </label>
        <label className="space-y-1 text-sm font-medium">
          Status
          <select
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={draft.status}
            onChange={(event) =>
              update("status", event.target.value as ProjectPhaseStatus)
            }
          >
            {statusOptions.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm font-medium sm:col-span-2">
          Meilenstein
          <select
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            value={draft.milestone ?? ""}
            onChange={(event) =>
              update(
                "milestone",
                (event.target.value || undefined) as
                  | ProjectMilestoneType
                  | undefined,
              )
            }
          >
            {milestoneOptions.map((milestone) => (
              <option key={milestone} value={milestone}>
                {milestone || "Kein Meilenstein"}
              </option>
            ))}
          </select>
        </label>
      </div>
      {!validDates ? (
        <p className="px-4 text-sm text-destructive sm:px-6">
          Das Soll-Ende darf nicht vor dem Soll-Beginn liegen.
        </p>
      ) : null}
      <DialogFooter className="sticky bottom-0 bg-card">
        <Button type="button" variant="outline" onClick={onClose}>
          Abbrechen
        </Button>
        <Button
          type="submit"
          disabled={
            !validDates ||
            !validDelayAction ||
            !assignmentAssessment.valid ||
            !draft.name.trim()
          }
        >
          Übernehmen
        </Button>
      </DialogFooter>
    </form>
  );
}

function GanttView({
  phases,
  buffers,
  purchaseOrders,
}: {
  phases: ProjectPhase[];
  buffers?: ProjectBufferPlan;
  purchaseOrders: PurchaseOrder[];
}) {
  const dayMs = 86_400_000;
  const visibleBufferDays =
    (buffers?.phaseDays ?? 0) +
    (buffers?.deliveryDays ?? 0) +
    (buffers?.projectDays ?? 0);
  const first = Math.min(
    ...phases.map((phase) => new Date(phase.plannedStart).getTime()),
  );
  const plannedLast = Math.max(
    ...phases.map((phase) => new Date(phase.plannedEnd).getTime()),
  );
  const deliveryDates = purchaseOrders
    .filter((order) => !["received", "cancelled"].includes(order.status))
    .map((order) =>
      new Date(`${order.confirmedDeliveryDate ?? order.requiredDate}T12:00:00Z`).getTime(),
    )
    .filter(Number.isFinite);
  const last = Math.max(
    plannedLast + visibleBufferDays * dayMs,
    ...deliveryDates,
  );
  const span = Math.max(dayMs, last - first + dayMs);
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T12:00:00Z`).getTime();
  const todayLeft = ((today - first) / span) * 100;
  const inRange = todayLeft >= 0 && todayLeft <= 100;
  const positionForDate = (value: string) =>
    ((new Date(`${value}T12:00:00Z`).getTime() - first) / span) * 100;

  return (
    <div className="space-y-3 overflow-x-auto" aria-label="Projekt-Gantt">
      <div className="min-w-[760px] space-y-2">
        <div className="grid grid-cols-[190px_minmax(0,1fr)] gap-3 text-xs text-muted-foreground">
          <span>Arbeitspaket</span>
          <div className="flex justify-between"><span>{new Date(first).toLocaleDateString("de-DE")}</span><span>{new Date(last).toLocaleDateString("de-DE")}</span></div>
        </div>
        {phases.map((phase) => {
          const start = new Date(phase.plannedStart).getTime();
          const end = new Date(phase.plannedEnd).getTime();
          const left = ((start - first) / span) * 100;
          const width = Math.max(1.5, ((end - start + 86_400_000) / span) * 100);
          return (
            <div
              key={phase.id}
              className="grid grid-cols-[190px_minmax(0,1fr)] items-center gap-3 text-xs"
            >
              <span className="truncate" title={phase.name}>
                {phase.order}. {phase.name}
              </span>
              <div className="relative h-7 rounded-sm bg-muted">
                {inRange ? <span className="absolute inset-y-0 z-20 w-px bg-rose-600" style={{ left: `${todayLeft}%` }} title="Heute" /> : null}
                <div
                  className={`absolute top-1 h-5 rounded-sm ${phase.status === "Abgeschlossen" ? "bg-emerald-600" : phase.status === "Blockiert" ? "bg-rose-600" : "bg-primary"}`}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  title={`${phase.plannedStart} bis ${phase.plannedEnd}`}
                />
                {phase.actualStart ? <div className="absolute bottom-0 z-10 h-1 rounded bg-slate-950" style={{ left: `${positionForDate(phase.actualStart)}%`, width: `${Math.max(1, positionForDate(phase.actualEnd ?? phase.actualStart) - positionForDate(phase.actualStart) + 0.8)}%` }} title={`Ist: ${phase.actualStart}${phase.actualEnd ? ` bis ${phase.actualEnd}` : ""}`} /> : null}
              </div>
            </div>
          );
        })}
        {visibleBufferDays > 0 ? <div className="grid grid-cols-[190px_minmax(0,1fr)] items-center gap-3 text-xs"><span>Terminpuffer ({visibleBufferDays} Tage)</span><div className="relative h-7 rounded-sm bg-muted">{inRange ? <span className="absolute inset-y-0 z-20 w-px bg-rose-600" style={{ left: `${todayLeft}%` }} /> : null}<div className="absolute top-1 h-5 rounded border border-dashed border-amber-700 bg-amber-200/70" style={{ left: `${((plannedLast + dayMs - first) / span) * 100}%`, width: `${Math.max(1.5, (visibleBufferDays * dayMs / span) * 100)}%` }} title={`${visibleBufferDays} Tage sichtbarer Phasen-, Liefer- und Projektpuffer`} /></div></div> : null}
        {purchaseOrders.filter((order) => !["received", "cancelled"].includes(order.status)).map((order) => {
          const deliveryDate = order.confirmedDeliveryDate ?? order.requiredDate;
          return <div key={order.id} className="grid grid-cols-[190px_minmax(0,1fr)] items-center gap-3 text-xs"><span className="truncate" title={order.supplierName}>Lieferung · {order.supplierName}</span><div className="relative h-7 rounded-sm bg-muted">{inRange ? <span className="absolute inset-y-0 z-20 w-px bg-rose-600" style={{ left: `${todayLeft}%` }} /> : null}<span className="absolute top-1 h-5 w-2 -translate-x-1/2 rounded-sm bg-violet-600" style={{ left: `${positionForDate(deliveryDate)}%` }} title={`${order.number}: ${deliveryDate}`} /></div></div>;
        })}
        <div className="flex flex-wrap gap-4 pt-2 text-xs text-muted-foreground"><span>Blau: Planung</span><span>Grün: abgeschlossen</span><span>Rot: blockiert/heute</span><span>Schwarz: Ist-Zeitraum</span><span>Violett: Liefertermin</span><span>Gelb: Puffer</span></div>
      </div>
    </div>
  );
}

export default function ProjectPlanningBoard({
  projects,
  invoices,
  workforceMembers,
  workforceCapacityEvents,
  projectTimeEntries,
  projectDirectCostEntries,
  purchaseOrders,
  onInitialize,
  onUpdatePhase,
  onSaveTimeEntry,
  onDeleteTimeEntry,
  onSaveDirectCost,
  onDeleteDirectCost,
}: Props) {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [editingPhase, setEditingPhase] = useState<ProjectPhase | null>(null);
  useEffect(() => {
    if (!projects.some((project) => project.id === projectId)) {
      setProjectId(projects[0]?.id ?? "");
    }
  }, [projectId, projects]);
  const project =
    projects.find((item) => item.id === projectId) ?? projects[0] ?? null;
  const phases = project?.projectPhases ?? [];
  const weeklyRows = useMemo(
    () => buildProjectWeeklyCapacity(project ? [project] : []),
    [project],
  );
  const planningRange = useMemo(() => {
    const allPhases = projects.flatMap((item) => item.projectPhases ?? []);
    if (!allPhases.length) return null;
    return {
      start: allPhases.map((phase) => phase.plannedStart).sort()[0],
      end: allPhases.map((phase) => phase.plannedEnd).sort().at(-1)!,
    };
  }, [projects]);
  const personalCapacityRows = useMemo(() => {
    if (!planningRange) return [];
    const capacity = buildWorkforceMemberWeeklyCapacity(
      workforceMembers,
      workforceCapacityEvents,
      planningRange.start,
      planningRange.end,
    );
    return buildPersonalWeeklyCapacityComparison(
      workforceMembers,
      capacity,
      buildProjectMemberWeeklyDemand(projects),
    ).filter((row) => row.assignedHours > 0);
  }, [
    planningRange,
    projects,
    workforceCapacityEvents,
    workforceMembers,
  ]);

  return (
    <Card>
      <CardHeader className="gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <CalendarRange className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-lg">Projektphasen und Wochenlast</CardTitle>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Konkrete Arbeitspakete für Konstruktion, Werkstatt und Montage.
          </p>
        </div>
        {projects.length ? (
          <label className="space-y-1 text-xs font-medium">
            Projekt
            <select
              aria-label="Projekt für Phasenplanung"
              className="flex h-10 min-w-64 max-w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={project?.id ?? ""}
              onChange={(event) => setProjectId(event.target.value)}
            >
              {projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.id} · {item.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </CardHeader>
      <CardContent>
        {!project ? (
          <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
            Legen Sie zuerst ein Projekt an.
          </p>
        ) : !phases.length ? (
          <div className="flex flex-col items-start gap-3 rounded-md border border-dashed p-5">
            <div>
              <p className="font-medium">Noch kein Projektplan vorhanden</p>
              <p className="text-sm text-muted-foreground">
                Die Metallbauvorlage erzeugt zwölf verknüpfte Arbeitspakete
                aus Projektterminen und Bereichsstunden.
              </p>
            </div>
            <Button onClick={() => void onInitialize(project.id)}>
              <Plus className="mr-2 h-4 w-4" />
              Metallbauplan anlegen
            </Button>
          </div>
        ) : (
          <Tabs defaultValue="phases">
          <TabsList className="grid h-auto w-full grid-cols-3 lg:w-auto lg:grid-cols-6">
              <TabsTrigger value="phases">Phasen</TabsTrigger>
              <TabsTrigger value="gantt">Gantt</TabsTrigger>
              <TabsTrigger value="capacity">Wochenlast</TabsTrigger>
              <TabsTrigger value="people">Personal</TabsTrigger>
              <TabsTrigger value="actuals">Ist/Kosten</TabsTrigger>
              <TabsTrigger value="comparison">Plan/Ist</TabsTrigger>
            </TabsList>
            <TabsContent value="phases" className="space-y-2">
              {phases.map((phase) => (
                <div
                  key={phase.id}
                  className="grid gap-2 rounded-md border p-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium">
                        {phase.order}. {phase.name}
                      </p>
                      {phase.milestone ? (
                        <Badge variant="outline">{phase.milestone}</Badge>
                      ) : null}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {phase.plannedStart} bis {phase.plannedEnd} ·{" "}
                      {phase.workdays} AT
                      {phase.predecessorIds.length
                        ? ` · Vorgänger: ${phase.predecessorIds
                            .map(
                              (id) =>
                                phases.find((item) => item.id === id)?.name ??
                                id,
                            )
                            .join(", ")}`
                        : ""}
                    </p>
                  </div>
                  <div className="text-xs sm:text-right">
                    <p className="font-medium">
                      {projectPlanningAreaLabels[phase.area]} ·{" "}
                      {phase.plannedHours.toLocaleString("de-DE")} h
                    </p>
                    <p className="text-muted-foreground">
                      {phase.responsible || "Nicht zugewiesen"} · {phase.status}
                    </p>
                    {(phase.assignments ?? []).length ? (
                      <p className="text-muted-foreground">
                        {(phase.assignments ?? []).length} Mitarbeiter ·{" "}
                        {assessPhaseAssignments(phase, workforceMembers)
                          .assignedHours.toLocaleString("de-DE")} h
                      </p>
                    ) : null}
                  </div>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    title={`${phase.name} bearbeiten`}
                    aria-label={`${phase.name} bearbeiten`}
                    onClick={() => setEditingPhase(phase)}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </TabsContent>
            <TabsContent value="gantt">
              <GanttView
                phases={phases}
                buffers={project.projectBuffers}
                purchaseOrders={purchaseOrders.filter(
                  (order) => order.projectId === project.id,
                )}
              />
            </TabsContent>
            <TabsContent value="capacity">
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full min-w-[580px] text-sm">
                  <thead className="bg-muted text-left">
                    <tr>
                      <th className="p-3">Kalenderwoche</th>
                      <th className="p-3 text-right">Konstruktion</th>
                      <th className="p-3 text-right">Werkstatt</th>
                      <th className="p-3 text-right">Montage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {weeklyRows.map((row) => (
                      <tr key={row.week} className="border-t">
                        <td className="p-3 font-medium">{row.week}</td>
                        <td className="p-3 text-right">{row.construction} h</td>
                        <td className="p-3 text-right">{row.workshop} h</td>
                        <td className="p-3 text-right">{row.assembly} h</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </TabsContent>
            <TabsContent value="people">
              {!personalCapacityRows.length ? (
                <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
                  Noch keine persönlichen Planstunden zugewiesen.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full min-w-[650px] text-sm" aria-label="Persönliche Wochenkapazität">
                    <thead className="bg-muted text-left">
                      <tr>
                        <th className="p-3">Kalenderwoche</th>
                        <th className="p-3">Mitarbeiter</th>
                        <th className="p-3 text-right">Planbar</th>
                        <th className="p-3 text-right">Zugewiesen</th>
                        <th className="p-3 text-right">Rest</th>
                        <th className="p-3">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {personalCapacityRows.map((row) => (
                        <tr key={`${row.week}-${row.memberId}`} className="border-t">
                          <td className="p-3 font-medium">{row.week}</td>
                          <td className="p-3">{row.memberName}</td>
                          <td className="p-3 text-right">{row.plannableHours.toLocaleString("de-DE")} h</td>
                          <td className="p-3 text-right">{row.assignedHours.toLocaleString("de-DE")} h</td>
                          <td className="p-3 text-right">{row.balanceHours.toLocaleString("de-DE")} h</td>
                          <td className="p-3">
                            <Badge variant={row.bottleneck ? "destructive" : "outline"}>
                              {row.bottleneck ? "Engpass" : `${row.utilizationPercent} %`}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </TabsContent>
            <TabsContent value="actuals">
              <ProjectActualHoursPanel
                mode="entries"
                project={project}
                members={workforceMembers}
                entries={projectTimeEntries}
                onSave={onSaveTimeEntry}
                onDelete={onDeleteTimeEntry}
              />
              <ProjectDirectCostsPanel
                mode="entries"
                project={project}
                entries={projectDirectCostEntries}
                timeEntries={projectTimeEntries}
                purchaseOrders={purchaseOrders}
                onSave={onSaveDirectCost}
                onDelete={onDeleteDirectCost}
              />
            </TabsContent>
            <TabsContent value="comparison">
              <ProjectActualHoursPanel
                mode="comparison"
                project={project}
                members={workforceMembers}
                entries={projectTimeEntries}
                onSave={onSaveTimeEntry}
                onDelete={onDeleteTimeEntry}
              />
              <ProjectDirectCostsPanel
                mode="comparison"
                project={project}
                invoices={invoices}
                entries={projectDirectCostEntries}
                timeEntries={projectTimeEntries}
                purchaseOrders={purchaseOrders}
                onSave={onSaveDirectCost}
                onDelete={onDeleteDirectCost}
              />
            </TabsContent>
          </Tabs>
        )}
      </CardContent>
      <Dialog
        modal
        open={Boolean(editingPhase)}
        onOpenChange={(open) => {
          if (!open) setEditingPhase(null);
        }}
      >
        <DialogContent
          autosave={false}
          disableMotionTransform
          draggable={false}
          resizable={false}
          className="min-w-0 max-h-[calc(100dvh-1rem)]"
          style={{
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -50%)",
            width: "calc(100vw - 16px)",
            maxWidth: "32rem",
            maxHeight: "calc(100dvh - 16px)",
          }}
        >
          <DialogHeader>
            <DialogTitle>Projektphase bearbeiten</DialogTitle>
            <DialogDescription>
              Terminänderungen verschieben abhängige Folgephasen automatisch.
            </DialogDescription>
          </DialogHeader>
          {project && editingPhase ? (
            <PhaseEditor
              key={editingPhase.id}
              phase={editingPhase}
              workforceMembers={workforceMembers}
              onClose={() => setEditingPhase(null)}
              onSave={(updates) =>
                onUpdatePhase(project.id, editingPhase.id, updates)
              }
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
