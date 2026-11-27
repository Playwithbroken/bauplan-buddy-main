import { useMemo, useState } from "react";
import { AlertTriangle, Pencil, Plus, Trash2, Users } from "lucide-react";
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
import { buildProjectWeeklyCapacity, projectPlanningAreaLabels } from "@/domain/projectPlanning";
import {
  buildWorkforceCapacityComparison,
  buildWorkforceWeeklyCapacity,
} from "@/domain/workforceCapacity";
import type {
  ProjectPlanningArea,
  WorkforceCapacityEvent,
  WorkforceCapacityEventType,
  WorkforceMember,
  WorkspaceItem,
} from "@/domain/workspace";

type Props = {
  projects: WorkspaceItem[];
  members: WorkforceMember[];
  events: WorkforceCapacityEvent[];
  onSaveMember: (member: WorkforceMember) => boolean;
  onDeleteMember: (memberId: string) => boolean;
  onSaveEvent: (event: WorkforceCapacityEvent) => boolean;
  onDeleteEvent: (eventId: string) => boolean;
};

const areas: ProjectPlanningArea[] = [
  "construction",
  "workshop",
  "assembly",
];
const eventLabels: Record<WorkforceCapacityEventType, string> = {
  vacation: "Urlaub",
  sickness: "Krankheit",
  holiday: "Feiertag",
  shutdown: "Betriebsurlaub",
  overtime: "Zusatzkapazität",
};

function today() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(value: string, days: number) {
  const date = new Date(`${value}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function MemberDialog({
  member,
  onClose,
  onSave,
}: {
  member: WorkforceMember | null;
  onClose: () => void;
  onSave: (member: WorkforceMember) => boolean;
}) {
  const [draft, setDraft] = useState<WorkforceMember>(
    member ?? {
      id: "",
      name: "",
      area: "workshop",
      qualifications: [],
      weeklyHours: 40,
      plannablePercent: 85,
      active: true,
    },
  );
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        autosave={false}
        disableMotionTransform
        draggable={false}
        resizable={false}
        className="flex min-h-0 flex-col overflow-hidden"
        style={{
          display: "flex",
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          width: "calc(100vw - 16px)",
          height: "min(44rem, calc(100dvh - 16px))",
          maxWidth: "32rem",
          maxHeight: "calc(100dvh - 16px)",
        }}
      >
        <DialogHeader>
          <DialogTitle>
            {member ? "Mitarbeiter bearbeiten" : "Mitarbeiter anlegen"}
          </DialogTitle>
          <DialogDescription>
            Wochenstunden und planbarer Anteil bestimmen die reale Kapazität.
          </DialogDescription>
        </DialogHeader>
        <form
          className="flex min-h-0 flex-1 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (onSave(draft)) onClose();
          }}
        >
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-1">
          <label className="block space-y-1 text-sm font-medium">
            Name
            <Input
              aria-label="Mitarbeitername"
              required
              maxLength={120}
              value={draft.name}
              onChange={(event) =>
                setDraft((current) => ({ ...current, name: event.target.value }))
              }
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-sm font-medium">
              Unternehmensbereich
              <select
                aria-label="Unternehmensbereich"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={draft.area}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    area: event.target.value as ProjectPlanningArea,
                  }))
                }
              >
                {areas.map((area) => (
                  <option key={area} value={area}>
                    {projectPlanningAreaLabels[area]}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm font-medium">
              Wochenstunden
              <Input
                aria-label="Wochenstunden"
                type="number"
                min={1}
                max={60}
                step="0.5"
                required
                value={draft.weeklyHours}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    weeklyHours: Number(event.target.value),
                  }))
                }
              />
            </label>
            <label className="space-y-1 text-sm font-medium sm:col-span-2">
              Interner Vollkostensatz pro Stunde
              <Input
                aria-label="Interner Vollkostensatz"
                type="number"
                min={0.01}
                max={1000}
                step="0.01"
                placeholder="Optional"
                value={draft.internalHourlyCostRate ?? ""}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    internalHourlyCostRate:
                      event.target.value === ""
                        ? undefined
                        : Number(event.target.value),
                  }))
                }
              />
              <span className="block text-xs font-normal text-muted-foreground">
                Interne Personalvollkosten, nicht Lohn und nicht Verkaufspreis.
              </span>
            </label>
            <label className="space-y-1 text-sm font-medium">
              Regulär planbar in Prozent
              <Input
                aria-label="Planbarer Anteil"
                type="number"
                min={80}
                max={85}
                step="1"
                required
                value={draft.plannablePercent}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    plannablePercent: Number(event.target.value),
                  }))
                }
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Qualifikationen
              <Input
                aria-label="Qualifikationen"
                maxLength={400}
                placeholder="Schweißen, Montage"
                value={draft.qualifications.join(", ")}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    qualifications: event.target.value
                      .split(",")
                      .map((value) => value.trim())
                      .filter(Boolean),
                  }))
                }
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Aktiv ab
              <Input
                aria-label="Aktiv ab"
                type="date"
                value={draft.activeFrom ?? ""}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    activeFrom: event.target.value || undefined,
                  }))
                }
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Aktiv bis
              <Input
                aria-label="Aktiv bis"
                type="date"
                value={draft.activeUntil ?? ""}
                onChange={(event) =>
                  setDraft((current) => ({
                    ...current,
                    activeUntil: event.target.value || undefined,
                  }))
                }
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  active: event.target.checked,
                }))
              }
            />
            In der Kapazitätsplanung berücksichtigen
          </label>
          </div>
          <DialogFooter className="shrink-0 border-t bg-card pt-4">
            <Button type="button" variant="outline" onClick={onClose}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={!draft.name.trim()}>
              Speichern
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EventDialog({
  members,
  event,
  onClose,
  onSave,
}: {
  members: WorkforceMember[];
  event: WorkforceCapacityEvent | null;
  onClose: () => void;
  onSave: (event: WorkforceCapacityEvent) => boolean;
}) {
  const [draft, setDraft] = useState<WorkforceCapacityEvent>(
    event ?? {
      id: "",
      type: "vacation",
      start: today(),
      end: today(),
      memberId: members[0]?.id,
    },
  );
  const personal =
    draft.type === "vacation" ||
    draft.type === "sickness" ||
    draft.type === "overtime";
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="min-h-0 overflow-y-auto"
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
          <DialogTitle>
            {event ? "Kapazitätsänderung bearbeiten" : "Kapazitätsänderung anlegen"}
          </DialogTitle>
          <DialogDescription>
            Abwesenheiten reduzieren die Netto-Verfügbarkeit, Zusatzkapazität
            wird separat ausgewiesen.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(formEvent) => {
            formEvent.preventDefault();
            const next = personal
              ? { ...draft, area: undefined }
              : { ...draft, memberId: undefined };
            if (onSave(next)) onClose();
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-sm font-medium">
              Art
              <select
                aria-label="Art der Kapazitätsänderung"
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={draft.type}
                onChange={(eventChange) =>
                  setDraft((current) => ({
                    ...current,
                    type: eventChange.target.value as WorkforceCapacityEventType,
                  }))
                }
              >
                {Object.entries(eventLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {personal ? (
              <label className="space-y-1 text-sm font-medium">
                Mitarbeiter
                <select
                  aria-label="Mitarbeiter für Kapazitätsänderung"
                  required
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={draft.memberId ?? ""}
                  onChange={(eventChange) =>
                    setDraft((current) => ({
                      ...current,
                      memberId: eventChange.target.value,
                    }))
                  }
                >
                  <option value="">Bitte auswählen</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="space-y-1 text-sm font-medium">
                Geltungsbereich
                <select
                  aria-label="Geltungsbereich"
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={draft.area ?? ""}
                  onChange={(eventChange) =>
                    setDraft((current) => ({
                      ...current,
                      area:
                        (eventChange.target.value as ProjectPlanningArea) ||
                        undefined,
                    }))
                  }
                >
                  <option value="">Gesamtes Unternehmen</option>
                  {areas.map((area) => (
                    <option key={area} value={area}>
                      {projectPlanningAreaLabels[area]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="space-y-1 text-sm font-medium">
              Beginn
              <Input
                aria-label="Beginn der Kapazitätsänderung"
                type="date"
                required
                value={draft.start}
                onChange={(eventChange) =>
                  setDraft((current) => ({
                    ...current,
                    start: eventChange.target.value,
                  }))
                }
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Ende
              <Input
                aria-label="Ende der Kapazitätsänderung"
                type="date"
                required
                min={draft.start}
                value={draft.end}
                onChange={(eventChange) =>
                  setDraft((current) => ({
                    ...current,
                    end: eventChange.target.value,
                  }))
                }
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Stunden pro Arbeitstag
              <Input
                aria-label="Stunden pro Arbeitstag"
                type="number"
                min={0}
                max={16}
                step="0.5"
                placeholder={draft.type === "overtime" ? "Erforderlich" : "Ganzer Tag"}
                required={draft.type === "overtime"}
                value={draft.hoursPerDay ?? ""}
                onChange={(eventChange) =>
                  setDraft((current) => ({
                    ...current,
                    hoursPerDay:
                      eventChange.target.value === ""
                        ? undefined
                        : Number(eventChange.target.value),
                  }))
                }
              />
            </label>
            <label className="space-y-1 text-sm font-medium">
              Hinweis
              <Input
                aria-label="Hinweis zur Kapazitätsänderung"
                maxLength={200}
                value={draft.note ?? ""}
                onChange={(eventChange) =>
                  setDraft((current) => ({
                    ...current,
                    note: eventChange.target.value,
                  }))
                }
              />
            </label>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Abbrechen
            </Button>
            <Button
              type="submit"
              disabled={
                draft.start > draft.end ||
                (personal && !draft.memberId) ||
                (draft.type === "overtime" && !draft.hoursPerDay)
              }
            >
              Speichern
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function WorkforceCapacityBoard({
  projects,
  members,
  events,
  onSaveMember,
  onDeleteMember,
  onSaveEvent,
  onDeleteEvent,
}: Props) {
  const [memberDialog, setMemberDialog] = useState<WorkforceMember | null | false>(false);
  const [eventDialog, setEventDialog] = useState<WorkforceCapacityEvent | null | false>(false);
  const demand = useMemo(() => buildProjectWeeklyCapacity(projects), [projects]);
  const phaseDates = projects.flatMap((project) =>
    (project.projectPhases ?? []).flatMap((phase) => [
      phase.plannedStart,
      phase.plannedEnd,
    ]),
  );
  const rangeStart = phaseDates.sort()[0] ?? today();
  const rangeEnd = phaseDates.sort().at(-1) ?? addDays(rangeStart, 83);
  const comparison = useMemo(
    () =>
      buildWorkforceCapacityComparison(
        buildWorkforceWeeklyCapacity(members, events, rangeStart, rangeEnd),
        demand,
      ),
    [demand, events, members, rangeEnd, rangeStart],
  );
  const bottlenecks = comparison.filter((row) => row.bottleneck);

  return (
    <Card>
      <CardHeader className="gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-lg">Mitarbeiterkapazität</CardTitle>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Netto-Verfügbarkeit und Projektbedarf je Bereich und Kalenderwoche.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={() => setEventDialog(null)} disabled={!members.length}>
            <Plus className="mr-2 h-4 w-4" />
            Abwesenheit oder Zusatzzeit
          </Button>
          <Button type="button" onClick={() => setMemberDialog(null)}>
            <Plus className="mr-2 h-4 w-4" />
            Mitarbeiter
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-5">
        {!members.length ? (
          <div className="rounded-md border border-dashed p-5">
            <p className="font-medium">Noch keine Mitarbeiterstammdaten vorhanden</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Legen Sie Mitarbeiter mit Wochenstunden und Unternehmensbereich an,
              um echte Engpässe statt pauschaler Kapazität zu erkennen.
            </p>
          </div>
        ) : (
          <>
            <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {members.map((member) => (
                <div key={member.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-md border p-3">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{member.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {projectPlanningAreaLabels[member.area]} · {member.weeklyHours} h/Woche · {member.plannablePercent}% planbar
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {member.internalHourlyCostRate
                        ? `${member.internalHourlyCostRate.toLocaleString("de-DE", { style: "currency", currency: "EUR" })}/h interner Vollkostensatz`
                        : "Kein interner Vollkostensatz gepflegt"}
                    </p>
                    {member.qualifications.length ? (
                      <p className="mt-1 truncate text-xs text-muted-foreground">
                        {member.qualifications.join(", ")}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex">
                    <Button size="icon" variant="ghost" aria-label={`${member.name} bearbeiten`} onClick={() => setMemberDialog(member)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`${member.name} löschen`}
                      onClick={() => {
                        if (window.confirm(`${member.name} und zugehörige Kapazitätsänderungen löschen?`)) {
                          onDeleteMember(member.id);
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            {events.length ? (
              <div>
                <p className="mb-2 text-sm font-medium">Abwesenheiten und Zusatzzeiten</p>
                <div className="space-y-2">
                  {events.map((event) => {
                    const member = members.find((item) => item.id === event.memberId);
                    return (
                      <div key={event.id} className="grid gap-2 rounded-md border p-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                        <div>
                          <p className="font-medium">
                            {eventLabels[event.type]} · {member?.name ?? (event.area ? projectPlanningAreaLabels[event.area] : "Gesamtes Unternehmen")}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {event.start} bis {event.end}
                            {event.hoursPerDay !== undefined ? ` · ${event.hoursPerDay} h/Tag` : " · ganztägig"}
                            {event.note ? ` · ${event.note}` : ""}
                          </p>
                        </div>
                        <div className="flex">
                          <Button size="icon" variant="ghost" aria-label={`${eventLabels[event.type]} bearbeiten`} onClick={() => setEventDialog(event)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            aria-label={`${eventLabels[event.type]} löschen`}
                            onClick={() => {
                              if (window.confirm(`${eventLabels[event.type]} löschen?`)) {
                                onDeleteEvent(event.id);
                              }
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={bottlenecks.length ? "destructive" : "outline"}>
                {bottlenecks.length ? `${bottlenecks.length} Engpass-Wochen` : "Keine Engpässe im Planungszeitraum"}
              </Badge>
              <span className="text-xs text-muted-foreground">
                Planbarer Anteil berücksichtigt Teilzeit, Abwesenheiten und Zusatzkapazität.
              </span>
            </div>
            <div className="overflow-x-auto rounded-md border">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="bg-muted text-left">
                  <tr>
                    <th className="p-3">Kalenderwoche</th>
                    <th className="p-3">Bereich</th>
                    <th className="p-3 text-right">Netto</th>
                    <th className="p-3 text-right">Planbar</th>
                    <th className="p-3 text-right">Bedarf</th>
                    <th className="p-3 text-right">Saldo</th>
                    <th className="p-3 text-right">Auslastung</th>
                  </tr>
                </thead>
                <tbody>
                  {comparison.map((row) => (
                    <tr key={`${row.week}-${row.area}`} className={row.bottleneck ? "border-t bg-destructive/5" : "border-t"}>
                      <td className="p-3 font-medium">{row.week}</td>
                      <td className="p-3">{projectPlanningAreaLabels[row.area]}</td>
                      <td className="p-3 text-right">{row.netHours} h</td>
                      <td className="p-3 text-right">{row.plannableHours} h</td>
                      <td className="p-3 text-right">{row.requiredHours} h</td>
                      <td className={row.bottleneck ? "p-3 text-right font-medium text-destructive" : "p-3 text-right"}>
                        {row.balanceHours > 0 ? "+" : ""}{row.balanceHours} h
                      </td>
                      <td className="p-3 text-right">
                        <span className="inline-flex items-center gap-1">
                          {row.bottleneck ? <AlertTriangle className="h-4 w-4 text-destructive" /> : null}
                          {row.utilizationPercent > 900 ? ">900" : row.utilizationPercent}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </CardContent>
      {memberDialog !== false ? (
        <MemberDialog member={memberDialog} onClose={() => setMemberDialog(false)} onSave={onSaveMember} />
      ) : null}
      {eventDialog !== false ? (
        <EventDialog members={members} event={eventDialog} onClose={() => setEventDialog(false)} onSave={onSaveEvent} />
      ) : null}
    </Card>
  );
}
