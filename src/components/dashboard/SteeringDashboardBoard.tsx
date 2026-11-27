import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Gauge, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  buildPlanningDataFingerprint,
  buildSteeringMonthlyRows,
  buildSteeringProjectHealth,
  buildSteeringWeeklyRows,
  getCurrentIsoWeek,
  getPlanningApprovalStatus,
  planningApprovalRoles,
  steeringDashboardToCsv,
} from "@/domain/steeringDashboard";
import { getQuoteTotalHours, isClosedQuote, isWonQuote } from "@/domain/quotePipeline";
import { formatEuroAmount as formatAmount } from "@/domain/lineItems";
import type {
  LocalWorkspace,
  PlanningApprovalRole,
  PlanningApprovalStatus,
  WeeklyPlanningApproval,
} from "@/domain/workspace";

type Props = {
  store: LocalWorkspace;
  currentUserName: string;
  currentUserRole: "Admin" | "Projektleitung" | "Team";
  onSaveApproval: (approval: WeeklyPlanningApproval) => boolean;
};

const areaLabels = {
  construction: "Konstruktion",
  workshop: "Werkstatt",
  assembly: "Montage",
};

const approvalStatusLabels: Record<PlanningApprovalStatus, string> = {
  pending: "Offen",
  approved: "Freigegeben",
  rejected: "Zurückgewiesen",
};

function formatHours(value: number) {
  return `${new Intl.NumberFormat("de-DE", { maximumFractionDigits: 1 }).format(value)} Std.`;
}

function downloadCsv(content: string, week: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `bauplan-buddy-wochensteuerung-${week}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export default function SteeringDashboardBoard({
  store,
  currentUserName,
  currentUserRole,
  onSaveApproval,
}: Props) {
  const planningYear = store.quotePipelineSettings.planningYear;
  const currentWeekCandidate = getCurrentIsoWeek();
  const defaultWeek = currentWeekCandidate.startsWith(`${planningYear}-`)
    ? currentWeekCandidate
    : `${planningYear}-KW01`;
  const [selectedWeek, setSelectedWeek] = useState(defaultWeek);
  const [selectedQuoteIds, setSelectedQuoteIds] = useState<string[]>([]);
  const [responsibles, setResponsibles] = useState<Record<PlanningApprovalRole, string>>({
    sales: currentUserName,
    calculation: currentUserName,
    "project-management": currentUserName,
  });
  const [notes, setNotes] = useState<Record<PlanningApprovalRole, string>>({
    sales: "",
    calculation: "",
    "project-management": "",
  });
  const fingerprint = useMemo(() => buildPlanningDataFingerprint(store), [store]);
  const weeklyRows = useMemo(
    () => buildSteeringWeeklyRows(store, selectedQuoteIds),
    [selectedQuoteIds, store],
  );
  const monthlyRows = useMemo(
    () =>
      buildSteeringMonthlyRows(weeklyRows, store).filter((row) =>
        row.month.startsWith(`${planningYear}-`),
      ),
    [planningYear, store, weeklyRows],
  );
  const projectHealth = useMemo(
    () => buildSteeringProjectHealth(store.projects),
    [store.projects],
  );
  const approvalStatus = useMemo(
    () =>
      getPlanningApprovalStatus(
        store.weeklyPlanningApprovals,
        selectedWeek,
        fingerprint,
      ),
    [fingerprint, selectedWeek, store.weeklyPlanningApprovals],
  );
  const scenarioQuotes = useMemo(
    () => {
      const convertedQuoteIds = new Set(
        store.projects.map((project) => project.quoteId).filter(Boolean),
      );
      return store.quotes
        .filter(
          (quote) =>
            !isClosedQuote(quote) &&
            !isWonQuote(quote) &&
            !convertedQuoteIds.has(quote.id),
        )
        .sort((left, right) => getQuoteTotalHours(right) - getQuoteTotalHours(left))
        .slice(0, 12);
    },
    [store.projects, store.quotes],
  );
  const relevantRows = weeklyRows.filter(
    (row) =>
      row.secureHours > 0 ||
      row.maximumHours > 0 ||
      row.scenarioHours > 0,
  );
  const displayedRows = weeklyRows.filter(
    (row) => relevantRows.includes(row) || row.week === selectedWeek,
  );
  const expectedBottlenecks = relevantRows.filter(
    (row) => row.expectedHours > row.plannableHours,
  ).length;
  const scenarioBottlenecks = relevantRows.filter((row) => row.scenarioBottleneck).length;
  const endangeredProjects = projectHealth.filter((project) => project.endDateAtRisk);
  const freeExpectedHours = relevantRows.reduce(
    (sum, row) => sum + Math.max(0, row.expectedBalanceHours),
    0,
  );

  const canApprove = (role: PlanningApprovalRole) =>
    currentUserRole === "Admin" ||
    (currentUserRole === "Projektleitung" && role === "project-management");

  const saveApproval = (
    role: PlanningApprovalRole,
    status: PlanningApprovalStatus,
  ) => {
    const responsible = responsibles[role].trim();
    if (!responsible || !canApprove(role)) return;
    onSaveApproval({
      id: `APR-${selectedWeek}-${role}`,
      week: selectedWeek,
      role,
      status,
      responsible,
      note: notes[role].trim(),
      updatedAt: new Date().toISOString(),
      dataFingerprint: fingerprint,
    });
  };

  return (
    <section className="min-w-0 space-y-4 border-t pt-5 [overflow-wrap:anywhere]" aria-labelledby="steering-title">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h2 id="steering-title" className="text-xl font-semibold">
            Unternehmenssteuerung
          </h2>
          <p className="text-sm text-muted-foreground">
            Aufträge, Kapazität, Termine und Freigaben aus dem gemeinsamen lokalen Datenstand.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="grid gap-1 text-sm font-medium" htmlFor="steering-week">
            Planungswoche
            <select
              id="steering-week"
              value={selectedWeek}
              onChange={(event) => setSelectedWeek(event.target.value)}
              className="h-10 w-40 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {[...new Set(weeklyRows.map((row) => row.week))].map((week) => (
                <option key={week} value={week}>
                  {week}
                </option>
              ))}
            </select>
          </label>
          <Button
            variant="outline"
            onClick={() =>
              downloadCsv(
                steeringDashboardToCsv({
                  week: selectedWeek,
                  rows: weeklyRows,
                  approvals: approvalStatus,
                }),
                selectedWeek,
              )
            }
          >
            <Download className="h-4 w-4" />
            Wochenexport
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="border-l-4 border-l-teal-600">
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Freie Kapazität in Bedarfswochen</p>
            <p className="mt-1 text-2xl font-semibold">{formatHours(freeExpectedHours)}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Erwartete Engpässe</p>
            <p className="mt-1 text-2xl font-semibold">{expectedBottlenecks}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-rose-600">
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Gefährdete Projekte</p>
            <p className="mt-1 text-2xl font-semibold">{endangeredProjects.length}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-sky-600">
          <CardContent className="p-4">
            <p className="text-sm text-muted-foreground">Szenario-Engpässe</p>
            <p className="mt-1 text-2xl font-semibold">{scenarioBottlenecks}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gauge className="h-4 w-4" />
            Sichere, erwartete und maximale Auslastung
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Sicher enthält geplante Projekte, erwartet zusätzlich gewichtete Angebote und maximal alle offenen Angebote.
          </p>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table
              aria-label="Kapazitätsprognose"
              className="w-full min-w-[760px] text-left text-sm"
            >
              <thead className="border-b text-muted-foreground">
                <tr>
                  <th className="p-2 font-medium">Woche</th>
                  <th className="p-2 font-medium">Bereich</th>
                  <th className="p-2 font-medium">Planbar</th>
                  <th className="p-2 font-medium">Sicher</th>
                  <th className="p-2 font-medium">Erwartet</th>
                  <th className="p-2 font-medium">Maximal</th>
                  <th className="p-2 font-medium">Szenario</th>
                  <th className="p-2 font-medium">Bewertung</th>
                </tr>
              </thead>
              <tbody>
                {displayedRows.slice(0, 60).map((row) => (
                  <tr key={`${row.week}-${row.area}`} className="border-b last:border-0">
                    <td className="p-2 font-medium">{row.week}</td>
                    <td className="p-2">{areaLabels[row.area]}</td>
                    <td className="p-2">{formatHours(row.plannableHours)}</td>
                    <td className="p-2">{formatHours(row.secureHours)}</td>
                    <td className="p-2">{formatHours(row.expectedHours)}</td>
                    <td className="p-2">{formatHours(row.maximumHours)}</td>
                    <td className="p-2">{formatHours(row.scenarioHours)}</td>
                    <td className="p-2">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs ${
                          row.expectedHours > row.plannableHours
                            ? "bg-rose-100 text-rose-800"
                            : "bg-emerald-100 text-emerald-800"
                        }`}
                      >
                        {row.expectedUtilizationPercent === 999
                          ? "Keine Kapazität"
                          : `${row.expectedUtilizationPercent} %`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mehrere große Angebote gewonnen</CardTitle>
            <p className="text-sm text-muted-foreground">
              Angebote auswählen und die gleichzeitige Vollbelastung gegen die verfügbare Kapazität prüfen.
            </p>
          </CardHeader>
          <CardContent className="space-y-2">
            {scenarioQuotes.length ? (
              scenarioQuotes.map((quote) => (
                <label
                  key={quote.id}
                  className="flex cursor-pointer items-start gap-3 rounded-md border p-3 text-sm"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 h-4 w-4"
                    checked={selectedQuoteIds.includes(quote.id)}
                    onChange={(event) =>
                      setSelectedQuoteIds((current) =>
                        event.target.checked
                          ? [...current, quote.id]
                          : current.filter((id) => id !== quote.id),
                      )
                    }
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{quote.title}</span>
                    <span className="text-muted-foreground">
                      {quote.id} · {formatHours(getQuoteTotalHours(quote))}
                    </span>
                  </span>
                </label>
              ))
            ) : (
              <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                Keine offenen Angebote mit Kapazitätsdaten vorhanden.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Auftragsvolumen und Bedarf pro Monat</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table
                aria-label="Monatliche Auftrags- und Kapazitätsübersicht"
                className="w-full min-w-[620px] text-left text-sm"
              >
                <thead className="border-b text-muted-foreground">
                  <tr>
                    <th className="p-2 font-medium">Monat</th>
                    <th className="p-2 font-medium">Sicher</th>
                    <th className="p-2 font-medium">Erwartet</th>
                    <th className="p-2 font-medium">Maximal</th>
                    <th className="p-2 font-medium">Bedarf / planbar</th>
                  </tr>
                </thead>
                <tbody>
                  {monthlyRows.map((row) => (
                    <tr key={row.month} className="border-b last:border-0">
                      <td className="p-2 font-medium">{row.month}</td>
                      <td className="p-2">{formatAmount(row.secureOrderVolume)}</td>
                      <td className="p-2">{formatAmount(row.expectedOrderVolume)}</td>
                      <td className="p-2">{formatAmount(row.maximumOrderVolume)}</td>
                      <td className="p-2">
                        {formatHours(row.expectedHours)} / {formatHours(row.plannableHours)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Soll-/Ist-Termine und Projektrisiken</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          {projectHealth.length ? (
            projectHealth.slice(0, 12).map((project) => (
              <div
                key={project.id}
                className="grid gap-2 rounded-md border p-3 text-sm md:grid-cols-[minmax(0,1fr)_auto_auto_auto] md:items-center"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">{project.title}</p>
                  <p className="text-muted-foreground">{project.id}</p>
                </div>
                <p>Soll: {project.plannedEnd || "–"}</p>
                <p>Ist: {project.actualEnd || "offen"}</p>
                <span
                  className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs ${
                    project.endDateAtRisk
                      ? "bg-rose-100 text-rose-800"
                      : "bg-emerald-100 text-emerald-800"
                  }`}
                >
                  {project.endDateAtRisk ? (
                    <AlertTriangle className="h-3 w-3" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3" />
                  )}
                  {project.endDateAtRisk
                    ? `${project.warningCount} Warnungen`
                    : `${project.openRiskCount} offene Risiken`}
                </span>
              </div>
            ))
          ) : (
            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              Noch keine Projekte mit Terminplanung vorhanden.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShieldCheck className="h-4 w-4" />
            Wöchentlicher Planungsstand und Freigaben
          </CardTitle>
          <p className="text-sm text-muted-foreground">
            Eine Freigabe gilt nur für den angezeigten Datenstand. Änderungen an Angeboten, Terminen, Risiken oder Kapazitäten machen sie sichtbar ungültig.
          </p>
        </CardHeader>
        <CardContent className="grid gap-3 xl:grid-cols-3">
          {planningApprovalRoles.map((role) => {
            const current = approvalStatus.find((entry) => entry.id === role.id);
            const approval = current?.approval;
            return (
              <div key={role.id} className="space-y-3 rounded-md border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-medium">{role.label}</p>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs ${
                      current?.stale || approval?.status === "rejected"
                        ? "bg-rose-100 text-rose-800"
                        : approval?.status === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {current?.stale
                      ? "Daten geändert"
                      : approvalStatusLabels[approval?.status ?? "pending"]}
                  </span>
                </div>
                <label className="grid gap-1 text-sm" htmlFor={`approval-owner-${role.id}`}>
                  Verantwortlich
                  <Input
                    id={`approval-owner-${role.id}`}
                    value={responsibles[role.id]}
                    disabled={!canApprove(role.id)}
                    onChange={(event) =>
                      setResponsibles((value) => ({
                        ...value,
                        [role.id]: event.target.value,
                      }))
                    }
                  />
                </label>
                <label className="grid gap-1 text-sm" htmlFor={`approval-note-${role.id}`}>
                  Kommentar
                  <Input
                    id={`approval-note-${role.id}`}
                    value={notes[role.id]}
                    disabled={!canApprove(role.id)}
                    onChange={(event) =>
                      setNotes((value) => ({ ...value, [role.id]: event.target.value }))
                    }
                  />
                </label>
                {approval ? (
                  <p className="text-xs text-muted-foreground">
                    {approval.responsible} · {new Date(approval.updatedAt).toLocaleString("de-DE")}
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    disabled={!canApprove(role.id) || !responsibles[role.id].trim()}
                    onClick={() => saveApproval(role.id, "approved")}
                  >
                    Freigeben
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!canApprove(role.id) || !responsibles[role.id].trim()}
                    onClick={() => saveApproval(role.id, "rejected")}
                  >
                    Zurückweisen
                  </Button>
                </div>
                {!canApprove(role.id) ? (
                  <p className="text-xs text-muted-foreground">
                    Ihre lokale Rolle darf diesen Bereich nicht freigeben.
                  </p>
                ) : null}
              </div>
            );
          })}
        </CardContent>
      </Card>
    </section>
  );
}
