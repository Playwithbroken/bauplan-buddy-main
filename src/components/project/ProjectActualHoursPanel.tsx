import { useMemo, useState } from "react";
import { Clock3, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  buildProjectPhaseActualComparison,
  getMemberDailyActualHours,
} from "@/domain/projectActuals";
import type {
  ProjectTimeEntry,
  WorkforceMember,
  WorkspaceItem,
} from "@/domain/workspace";

type Props = {
  mode: "entries" | "comparison";
  project: WorkspaceItem;
  members: WorkforceMember[];
  entries: ProjectTimeEntry[];
  onSave: (entry: ProjectTimeEntry) => boolean;
  onDelete: (entryId: string) => boolean;
};

type Draft = Pick<
  ProjectTimeEntry,
  "id" | "phaseId" | "memberId" | "workDate" | "hours" | "note" | "createdAt"
>;

const today = () => new Date().toISOString().slice(0, 10);
const currency = new Intl.NumberFormat("de-DE", {
  style: "currency",
  currency: "EUR",
});

function emptyDraft(project: WorkspaceItem): Draft {
  const firstPhase = project.projectPhases?.[0];
  return {
    id: "",
    phaseId: firstPhase?.id ?? "",
    memberId: "",
    workDate: today(),
    hours: 8,
    note: "",
    createdAt: "",
  };
}

export default function ProjectActualHoursPanel({
  mode,
  project,
  members,
  entries,
  onSave,
  onDelete,
}: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleteEntry, setDeleteEntry] = useState<ProjectTimeEntry | null>(null);
  const phases = project.projectPhases ?? [];
  const projectEntries = useMemo(
    () => entries.filter((entry) => entry.projectId === project.id),
    [entries, project.id],
  );
  const comparison = useMemo(
    () => buildProjectPhaseActualComparison(project, entries),
    [entries, project],
  );
  const totals = comparison.reduce(
    (sum, row) => ({
      planned: sum.planned + row.plannedHours,
      actual: sum.actual + row.actualHours,
      ratedPlanned: sum.ratedPlanned + row.ratedPlannedHours,
      ratedActual: sum.ratedActual + row.ratedActualHours,
      plannedCost: sum.plannedCost + row.plannedLaborCost,
      actualCost: sum.actualCost + row.actualLaborCost,
    }),
    {
      planned: 0,
      actual: 0,
      ratedPlanned: 0,
      ratedActual: 0,
      plannedCost: 0,
      actualCost: 0,
    },
  );
  const costsComplete = comparison.every(
    (row) => row.laborCostVariance !== null,
  );
  const selectedPhase = phases.find((phase) => phase.id === draft?.phaseId);
  const eligibleMembers = members.filter(
    (member) =>
      member.active &&
      (!selectedPhase || member.area === selectedPhase.area),
  );
  const priorDailyHours = draft
    ? getMemberDailyActualHours(
        entries,
        draft.memberId,
        draft.workDate,
        draft.id,
      )
    : 0;
  const exceedsDailyLimit = Boolean(
    draft && priorDailyHours + draft.hours > 24,
  );

  const openNew = () => {
    const next = emptyDraft(project);
    const phase = phases.find((candidate) => candidate.id === next.phaseId);
    next.memberId =
      members.find((member) => member.active && member.area === phase?.area)?.id ??
      "";
    setDraft(next);
  };

  const submit = () => {
    if (!draft) return;
    const now = new Date().toISOString();
    const saved = onSave({
      ...draft,
      projectId: project.id,
      createdAt: draft.createdAt || now,
      updatedAt: now,
    });
    if (saved) setDraft(null);
  };

  return (
    <div className="space-y-4">
      {mode === "entries" ? (
      <div className="flex flex-col gap-3 rounded-md border bg-muted/20 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 font-medium">
            <Clock3 className="h-4 w-4" />
            Ist-Stunden und Nachkalkulation
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Planungsbezogene Arbeitsstunden, nicht für Lohnabrechnung oder gesetzliche Arbeitszeitnachweise.
          </p>
        </div>
        <Button
          type="button"
          onClick={openNew}
          disabled={!phases.length || !members.some((member) => member.active)}
        >
          <Plus className="mr-2 h-4 w-4" />
          Ist-Stunden erfassen
        </Button>
      </div>
      ) : (
        <div className="space-y-2 rounded-md border bg-muted/20 p-4 text-sm text-muted-foreground">
          <p>
            Die Differenz ist Ist minus Plan; positive Werte zeigen eine Überschreitung.
            Personalkosten verwenden die bei Zuweisung und Buchung gespeicherten internen Satz-Snapshots.
          </p>
          {!costsComplete ? (
            <p role="alert" className="font-medium text-foreground">
              Die Kostenbewertung ist unvollständig. Fehlende Plan- oder Ist-Sätze werden nicht als 0 Euro gewertet.
            </p>
          ) : null}
        </div>
      )}

      {mode === "comparison" ? (
      <>
      <div className="grid border-y bg-muted/10 sm:grid-cols-2 xl:grid-cols-3">
        <div className="p-3">
          <p className="text-xs text-muted-foreground">Planstunden</p>
          <p className="text-xl font-semibold">{totals.planned.toLocaleString("de-DE")} h</p>
        </div>
        <div className="p-3">
          <p className="text-xs text-muted-foreground">Ist-Stunden</p>
          <p className="text-xl font-semibold">{totals.actual.toLocaleString("de-DE")} h</p>
        </div>
        <div className="p-3">
          <p className="text-xs text-muted-foreground">Differenz Ist - Plan</p>
          <p className="text-xl font-semibold">
            {(totals.actual - totals.planned).toLocaleString("de-DE")} h
          </p>
        </div>
        <div className="p-3">
          <p className="text-xs text-muted-foreground">Plan-Personalkosten</p>
          <p className="text-xl font-semibold">{currency.format(totals.plannedCost)}</p>
          <p className="text-xs text-muted-foreground">
            {totals.ratedPlanned.toLocaleString("de-DE")} von {totals.planned.toLocaleString("de-DE")} h bewertet
          </p>
        </div>
        <div className="p-3">
          <p className="text-xs text-muted-foreground">Ist-Personalkosten</p>
          <p className="text-xl font-semibold">{currency.format(totals.actualCost)}</p>
          <p className="text-xs text-muted-foreground">
            {totals.ratedActual.toLocaleString("de-DE")} von {totals.actual.toLocaleString("de-DE")} h bewertet
          </p>
        </div>
        <div className="p-3">
          <p className="text-xs text-muted-foreground">Kostenabweichung Ist - Plan</p>
          <p className="text-xl font-semibold">
            {costsComplete
              ? currency.format(totals.actualCost - totals.plannedCost)
              : "Nicht verfügbar"}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[980px] whitespace-nowrap text-sm" aria-label="Plan-Ist-Stunden und Personalkosten nach Projektphase">
          <thead className="bg-muted text-left">
            <tr>
              <th className="p-3">Projektphase</th>
              <th className="p-3 text-right">Plan</th>
              <th className="p-3 text-right">Ist</th>
              <th className="p-3 text-right">Differenz</th>
              <th className="p-3">Planverbrauch</th>
              <th className="p-3 text-right">Plan-Kosten</th>
              <th className="p-3 text-right">Ist-Kosten</th>
              <th className="p-3 text-right">Kostenabweichung</th>
            </tr>
          </thead>
          <tbody>
            {comparison.map((row) => (
              <tr key={row.phaseId} className="border-t">
                <td className="p-3 font-medium">{row.phaseName}</td>
                <td className="p-3 text-right">{row.plannedHours.toLocaleString("de-DE")} h</td>
                <td className="p-3 text-right">{row.actualHours.toLocaleString("de-DE")} h</td>
                <td className="p-3 text-right">{row.varianceHours.toLocaleString("de-DE")} h</td>
                <td className="p-3">
                  <Badge variant={row.varianceHours > 0 ? "destructive" : "outline"}>
                    {row.utilizationPercent.toLocaleString("de-DE")} %
                  </Badge>
                </td>
                <td className="p-3 text-right">
                  {currency.format(row.plannedLaborCost)}
                  <span className="block text-xs text-muted-foreground">
                    {row.ratedPlannedHours.toLocaleString("de-DE")}/{row.plannedHours.toLocaleString("de-DE")} h
                  </span>
                </td>
                <td className="p-3 text-right">
                  {currency.format(row.actualLaborCost)}
                  <span className="block text-xs text-muted-foreground">
                    {row.ratedActualHours.toLocaleString("de-DE")}/{row.actualHours.toLocaleString("de-DE")} h
                  </span>
                </td>
                <td className="p-3 text-right">
                  {row.laborCostVariance === null
                    ? "Nicht verfügbar"
                    : currency.format(row.laborCostVariance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </>
      ) : null}

      {mode === "entries" ? (
      <>
      {!projectEntries.length ? (
        <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
          Noch keine Ist-Stunden für dieses Projekt erfasst.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full min-w-[900px] whitespace-nowrap text-sm" aria-label="Erfasste Ist-Stunden">
            <thead className="bg-muted text-left">
              <tr>
                <th className="p-3">Datum</th>
                <th className="p-3">Mitarbeiter</th>
                <th className="p-3">Projektphase</th>
                <th className="p-3 text-right">Stunden</th>
                <th className="p-3 text-right">Personalkosten</th>
                <th className="p-3">Notiz</th>
                <th className="p-3"><span className="sr-only">Aktionen</span></th>
              </tr>
            </thead>
            <tbody>
              {projectEntries.map((entry) => {
                const member = members.find((item) => item.id === entry.memberId);
                const phase = phases.find((item) => item.id === entry.phaseId);
                return (
                  <tr key={entry.id} className="border-t">
                    <td className="p-3">{entry.workDate}</td>
                    <td className="p-3">{member?.name ?? entry.memberId}</td>
                    <td className="p-3">{phase?.name ?? entry.phaseId}</td>
                    <td className="p-3 text-right">{entry.hours.toLocaleString("de-DE")} h</td>
                    <td className="p-3 text-right">
                      {entry.hourlyCostRateSnapshot
                        ? currency.format(entry.hours * entry.hourlyCostRateSnapshot)
                        : "Nicht bewertet"}
                    </td>
                    <td className="max-w-64 truncate p-3" title={entry.note}>{entry.note || "–"}</td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        <Button type="button" size="icon" variant="ghost" aria-label={`Ist-Stunden vom ${entry.workDate} bearbeiten`} onClick={() => setDraft(entry)}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button type="button" size="icon" variant="ghost" aria-label={`Ist-Stunden vom ${entry.workDate} löschen`} onClick={() => setDeleteEntry(entry)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      </>
      ) : null}

      <Dialog open={Boolean(draft)} onOpenChange={(open) => { if (!open) setDraft(null); }}>
        <DialogContent
          autosave={false}
          disableMotionTransform
          draggable={false}
          resizable={false}
          className="min-w-0 max-h-[calc(100dvh-1rem)]"
          style={{
            width: "calc(100vw - 32px)",
            minWidth: 0,
            maxWidth: "32rem",
          }}
        >
          <DialogHeader>
            <DialogTitle>{draft?.id ? "Ist-Stunden bearbeiten" : "Ist-Stunden erfassen"}</DialogTitle>
            <DialogDescription>Projektphase, Mitarbeiter, Leistungsdatum und geleistete Stunden dokumentieren.</DialogDescription>
          </DialogHeader>
          {draft ? (
            <div className="grid gap-4 overflow-y-auto px-1 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium sm:col-span-2">
                Projektphase
                <select
                  aria-label="Projektphase für Ist-Stunden"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={draft.phaseId}
                  onChange={(event) => {
                    const phase = phases.find((item) => item.id === event.target.value);
                    const memberId = members.find((member) => member.active && member.area === phase?.area)?.id ?? "";
                    setDraft({ ...draft, phaseId: event.target.value, memberId });
                  }}
                >
                  {phases.map((phase) => <option key={phase.id} value={phase.id}>{phase.name}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-sm font-medium sm:col-span-2">
                Mitarbeiter
                <select
                  aria-label="Mitarbeiter für Ist-Stunden"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={draft.memberId}
                  onChange={(event) => setDraft({ ...draft, memberId: event.target.value })}
                >
                  <option value="">Mitarbeiter auswählen</option>
                  {eligibleMembers.map((member) => {
                    const assigned = selectedPhase?.assignments?.some((assignment) => assignment.memberId === member.id);
                    return <option key={member.id} value={member.id}>{member.name}{assigned ? " · eingeplant" : " · nicht eingeplant"}</option>;
                  })}
                </select>
              </label>
              <label className="space-y-1 text-sm font-medium">
                Leistungsdatum
                <Input aria-label="Leistungsdatum für Ist-Stunden" type="date" value={draft.workDate} onChange={(event) => setDraft({ ...draft, workDate: event.target.value })} />
              </label>
              <label className="space-y-1 text-sm font-medium">
                Stunden
                <Input aria-label="Geleistete Stunden" type="number" min={0.1} max={24} step="0.1" value={draft.hours} onChange={(event) => setDraft({ ...draft, hours: Number(event.target.value) })} />
              </label>
              <label className="space-y-1 text-sm font-medium sm:col-span-2">
                Tätigkeitsnotiz
                <Input maxLength={240} value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })} placeholder="z. B. Rahmen geschweißt" />
              </label>
              {exceedsDailyLimit ? (
                <p role="alert" className="text-sm text-destructive sm:col-span-2">
                  An diesem Tag sind bereits {priorDailyHours.toLocaleString("de-DE")} Stunden erfasst. Insgesamt sind höchstens 24 Stunden möglich.
                </p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDraft(null)}>Abbrechen</Button>
            <Button type="button" onClick={submit} disabled={!draft?.phaseId || !draft.memberId || !draft.workDate || !(draft.hours > 0 && draft.hours <= 24) || exceedsDailyLimit}>Speichern</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(deleteEntry)} onOpenChange={(open) => { if (!open) setDeleteEntry(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ist-Stunden löschen?</DialogTitle>
            <DialogDescription>Der Eintrag wird dauerhaft aus den lokalen Projektdaten entfernt.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleteEntry(null)}>Abbrechen</Button>
            <Button type="button" variant="destructive" onClick={() => { if (deleteEntry && onDelete(deleteEntry.id)) setDeleteEntry(null); }}>Löschen</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
