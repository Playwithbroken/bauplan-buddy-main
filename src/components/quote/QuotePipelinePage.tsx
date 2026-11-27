import { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BriefcaseBusiness,
  History,
  Search,
} from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  buildWeeklyCapacityPreview,
  getPipelineStatus,
  getQuotePipelineWarnings,
  getQuoteTotalHours,
  getWeightedQuoteAmount,
  getWeightedQuoteHours,
  getWinProbability,
  isClosedQuote,
  isWonQuote,
  quoteCapacityAreas,
  quotePipelineDefaultProbabilities,
  quotePipelineStatuses,
  type QuoteCapacityArea,
  type QuotePipelineUpdate,
} from "@/domain/quotePipeline";
import type {
  QuotePipelineSettings,
  QuotePipelineHistoryEntry,
  QuotePipelineMigrationMapping,
  QuotePipelineStatus,
  WorkspaceItem,
} from "@/domain/workspace";
import { cn } from "@/lib/utils";
import QuotePipelineMigrationDialog from "@/components/quote/QuotePipelineMigrationDialog";
import QuoteProjectConversionDialog from "@/components/quote/QuoteProjectConversionDialog";
import QuotePipelineShadowStatus from "@/components/quote/QuotePipelineShadowStatus";
import QuotePipelineServerStatus from "@/components/quote/QuotePipelineServerStatus";
import { useQuotePipelineServerSource } from "@/hooks/useQuotePipelineServerSource";

type Props = {
  quotes: WorkspaceItem[];
  projects: WorkspaceItem[];
  customers: WorkspaceItem[];
  nextProjectId: string;
  settings: QuotePipelineSettings;
  history: QuotePipelineHistoryEntry[];
  migrationMappings: QuotePipelineMigrationMapping[];
  onUpdateQuote: (id: string, updates: Partial<QuotePipelineUpdate>) => void;
  onConvertQuoteToProject: (id: string) => boolean;
  getConversionBlockReason: (quote: WorkspaceItem) => string | null;
  onUpdateSettings: (updates: Partial<QuotePipelineSettings>) => void;
  onUpdateMigrationMappings: (
    mappings: QuotePipelineMigrationMapping[],
  ) => boolean;
  formatAmount: (value?: number | null) => string | null;
};

const round = (value: number) => Math.round(value * 10) / 10;

const parseNumber = (value: string) => {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

function statusVariant(status: QuotePipelineStatus) {
  if (status === "Auftrag erhalten") return "success" as const;
  if (status === "Abgesagt" || status === "Verloren")
    return "destructive" as const;
  if (status === "Mündlich zugesagt" || status === "Nachverhandlung")
    return "info" as const;
  return "outline" as const;
}

function utilizationClass(utilization: number, target: number) {
  if (utilization > 100)
    return "bg-red-100 text-red-800 dark:bg-red-950/50 dark:text-red-200";
  if (utilization > 90)
    return "bg-orange-100 text-orange-800 dark:bg-orange-950/50 dark:text-orange-200";
  if (utilization > target)
    return "bg-yellow-100 text-yellow-800 dark:bg-yellow-950/50 dark:text-yellow-200";
  return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200";
}

function MetricCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail: string;
}) {
  return (
    <Card>
      <CardContent className="space-y-1 p-5">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <p className="text-2xl font-semibold tracking-tight">{value}</p>
        <p className="text-xs text-muted-foreground">{detail}</p>
      </CardContent>
    </Card>
  );
}

const todayIso = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
};

const historyFieldLabels = {
  pipelineStatus: "Status",
  winProbability: "Auftragswahrscheinlichkeit",
} as const;

export default function QuotePipelinePage({
  quotes: localQuotes,
  projects,
  customers,
  nextProjectId,
  settings: localSettings,
  history,
  migrationMappings,
  onUpdateQuote: onUpdateLocalQuote,
  onConvertQuoteToProject,
  getConversionBlockReason,
  onUpdateSettings: onUpdateLocalSettings,
  onUpdateMigrationMappings,
  formatAmount,
}: Props) {
  const serverSource = useQuotePipelineServerSource({
    localQuotes,
    localSettings,
    mappings: migrationMappings,
  });
  const quotes = serverSource.quotes;
  const settings = serverSource.settings;
  const editingDisabled = serverSource.editingDisabled;
  const onUpdateQuote = serverSource.enabled
    ? serverSource.updateQuote
    : onUpdateLocalQuote;
  const onUpdateSettings = serverSource.enabled
    ? serverSource.updateSettings
    : onUpdateLocalSettings;
  const [selectedArea, setSelectedArea] =
    useState<QuoteCapacityArea>("workshop");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("open");
  const [estimatorFilter, setEstimatorFilter] = useState("all");
  const [periodStart, setPeriodStart] = useState("");
  const [periodEnd, setPeriodEnd] = useState("");
  const today = todayIso();
  const openQuotes = quotes.filter(
    (quote) => !isClosedQuote(quote) && !isWonQuote(quote),
  );
  const wonQuotes = quotes.filter(isWonQuote);
  const weightedAmount = openQuotes.reduce(
    (sum, quote) => sum + getWeightedQuoteAmount(quote),
    0,
  );
  const weightedHours = openQuotes.reduce(
    (sum, quote) => sum + getWeightedQuoteHours(quote),
    0,
  );
  const secureAmount = wonQuotes.reduce(
    (sum, quote) => sum + (quote.amount ?? 0),
    0,
  );
  const selectedAreaDefinition =
    quoteCapacityAreas.find((area) => area.id === selectedArea) ??
    quoteCapacityAreas[1];
  const weeklyRows = useMemo(
    () => buildWeeklyCapacityPreview(quotes, selectedArea, settings),
    [quotes, selectedArea, settings],
  );
  const overloadedWeeks = weeklyRows.filter(
    (row) => row.expected > row.capacity,
  ).length;
  const estimators = Array.from(
    new Set(
      quotes
        .map((quote) => quote.responsibleEstimator?.trim())
        .filter((value): value is string => Boolean(value)),
    ),
  ).sort((a, b) => a.localeCompare(b, "de"));
  const filteredQuotes = useMemo(() => {
    const term = searchTerm.trim().toLocaleLowerCase("de-DE");
    return quotes.filter((quote) => {
      const status = getPipelineStatus(quote);
      const statusMatches =
        statusFilter === "all" ||
        (statusFilter === "open" &&
          !isWonQuote(quote) &&
          !isClosedQuote(quote)) ||
        (statusFilter === "won" && isWonQuote(quote)) ||
        (statusFilter === "closed" && isClosedQuote(quote)) ||
        status === statusFilter;
      const estimatorMatches =
        estimatorFilter === "all" ||
        quote.responsibleEstimator === estimatorFilter;
      const termMatches =
        !term ||
        `${quote.id} ${quote.title} ${quote.subtitle} ${quote.responsibleEstimator ?? ""}`
          .toLocaleLowerCase("de-DE")
          .includes(term);
      const startsBeforePeriodEnd =
        !periodEnd ||
        !quote.executionStart ||
        quote.executionStart <= periodEnd;
      const endsAfterPeriodStart =
        !periodStart ||
        !quote.executionEnd ||
        quote.executionEnd >= periodStart;
      return (
        statusMatches &&
        estimatorMatches &&
        termMatches &&
        startsBeforePeriodEnd &&
        endsAfterPeriodStart
      );
    });
  }, [
    estimatorFilter,
    periodEnd,
    periodStart,
    quotes,
    searchTerm,
    statusFilter,
  ]);
  const urgentQuotes = quotes.filter((quote) =>
    getQuotePipelineWarnings(quote, today).some(
      (warning) => warning.severity === "critical",
    ),
  );
  const recentHistory = history.slice(0, 20);

  const updateNumericSetting = (
    field:
      | "planningYear"
      | "targetUtilizationPercent"
      | "constructionWeeklyHours"
      | "workshopWeeklyHours"
      | "assemblyWeeklyHours",
    value: string,
  ) => onUpdateSettings({ [field]: parseNumber(value) });

  return (
    <div className="mx-auto max-w-[1600px] space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <BriefcaseBusiness className="h-5 w-5 text-muted-foreground" />
            <Badge variant="outline">Planungsstufe 2</Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Angebotspipeline
          </h1>
          <p className="text-sm text-muted-foreground">
            Offene Angebote bewerten, nachfassen und als mögliche zukünftige
            Auslastung betrachten.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <QuotePipelineMigrationDialog
            quotes={localQuotes}
            settings={localSettings}
            mappings={migrationMappings}
            onUpdateMappings={onUpdateMigrationMappings}
          />
          <Button variant="outline" asChild>
            <Link to="/quotes">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Zu den Angeboten
            </Link>
          </Button>
        </div>
      </header>

      <QuotePipelineShadowStatus
        quotes={localQuotes}
        settings={localSettings}
        mappings={migrationMappings}
      />
      <QuotePipelineServerStatus
        enabled={serverSource.enabled}
        serverRequested={serverSource.serverRequested}
        pilotAllowed={serverSource.pilotAllowed}
        state={serverSource.state}
        unmappedCount={serverSource.unmappedLocalQuoteIds.length}
        missingCount={serverSource.missingServerQuoteIds.length}
        diagnostics={serverSource.diagnostics}
        pilotProtocol={serverSource.pilotProtocol}
        pilotProtocolState={serverSource.pilotProtocolState}
        pilotImportArchive={serverSource.pilotImportArchive}
        canManagePilotProtocol={serverSource.canManagePilotProtocol}
        canAuthorizePilotRollout={serverSource.canAuthorizePilotRollout}
        onReload={() => void serverSource.reload()}
        onClearDiagnostics={serverSource.clearDiagnostics}
        onReloadPilotProtocol={() => void serverSource.reloadPilotProtocol()}
        onSavePilotPeriod={serverSource.savePilotPeriod}
        onSavePilotDecision={serverSource.savePilotDecision}
        onPreviewPilotImport={serverSource.previewPilotProtocolImport}
        onImportPilotProtocol={serverSource.importPilotProtocol}
        onActivatePilotRollout={serverSource.activatePilotRollout}
        onRevokePilotRollout={serverSource.revokePilotRollout}
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Offene Angebote"
          value={String(openQuotes.length)}
          detail={`${wonQuotes.length} bereits als Auftrag markiert`}
        />
        <MetricCard
          label="Gewichteter Auftragswert"
          value={formatAmount(weightedAmount) ?? "0 €"}
          detail="Offener Angebotswert × Wahrscheinlichkeit"
        />
        <MetricCard
          label="Gewichtete Kapazität"
          value={`${round(weightedHours)} h`}
          detail="Konstruktion, Werkstatt und Montage"
        />
        <MetricCard
          label="Sicheres Auftragsvolumen"
          value={formatAmount(secureAmount) ?? "0 €"}
          detail={`${urgentQuotes.length} Angebote mit dringender Aktion`}
        />
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Pipeline filtern</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          <label className="space-y-1 text-xs font-medium">
            Suche
            <div className="relative">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Projekt, Kunde oder Nummer"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
              />
            </div>
          </label>
          <label className="space-y-1 text-xs font-medium">
            Status
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Alle</SelectItem>
                <SelectItem value="open">Nur offen</SelectItem>
                <SelectItem value="won">Aufträge erhalten</SelectItem>
                <SelectItem value="closed">Abgesagt oder verloren</SelectItem>
                {quotePipelineStatuses.map((status) => (
                  <SelectItem key={status} value={status}>
                    {status}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium">
            Kalkulator
            <Select
              value={estimatorFilter}
              onValueChange={setEstimatorFilter}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Alle Kalkulatoren</SelectItem>
                {estimators.map((estimator) => (
                  <SelectItem key={estimator} value={estimator}>
                    {estimator}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
          <label className="space-y-1 text-xs font-medium">
            Ausführung von
            <Input
              type="date"
              value={periodStart}
              onChange={(event) => setPeriodStart(event.target.value)}
            />
          </label>
          <label className="space-y-1 text-xs font-medium">
            Ausführung bis
            <Input
              type="date"
              value={periodEnd}
              onChange={(event) => setPeriodEnd(event.target.value)}
            />
          </label>
          <p className="text-xs text-muted-foreground xl:col-span-5">
            {filteredQuotes.length} von {quotes.length} Angeboten sichtbar
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Angebote bearbeiten</CardTitle>
          <p className="text-sm text-muted-foreground">
            Eine Statusänderung setzt zunächst den vorgeschlagenen
            Wahrscheinlichkeitswert. Dieser kann anschließend überschrieben
            werden.
          </p>
        </CardHeader>
        <CardContent>
          {filteredQuotes.length ? (
            <div className="overflow-x-auto rounded-md border">
              <Table className="min-w-[2050px]">
                <TableHeader>
                  <TableRow>
                    <TableHead className="sticky left-0 z-10 min-w-64 bg-muted">
                      Angebot
                    </TableHead>
                    <TableHead className="min-w-52">Hinweise</TableHead>
                    <TableHead className="min-w-52">Status</TableHead>
                    <TableHead className="min-w-44">Kalkulator</TableHead>
                    <TableHead className="min-w-36">Letzter Kontakt</TableHead>
                    <TableHead className="w-28">Chance</TableHead>
                    <TableHead className="min-w-36">Entscheidung</TableHead>
                    <TableHead className="min-w-36">Nachfassen</TableHead>
                    <TableHead className="min-w-36">Ausführung ab</TableHead>
                    <TableHead className="min-w-36">Ausführung bis</TableHead>
                    <TableHead className="w-28">Konstruktion</TableHead>
                    <TableHead className="w-28">Werkstatt</TableHead>
                    <TableHead className="w-28">Montage</TableHead>
                    <TableHead className="min-w-36">Gewichtet</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredQuotes.map((quote) => {
                    const status = getPipelineStatus(quote);
                    const probability = getWinProbability(quote);
                    const warnings = getQuotePipelineWarnings(quote, today);
                    return (
                      <TableRow key={quote.id}>
                        <TableCell className="sticky left-0 z-10 bg-background">
                          <p className="font-medium">{quote.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {quote.id} · {quote.subtitle}
                          </p>
                          <p className="mt-1 text-xs font-medium">
                            {formatAmount(quote.amount) ?? "Kein Angebotswert"}
                          </p>
                          <QuoteProjectConversionDialog
                            quote={quote}
                            projects={projects}
                            customers={customers}
                            nextProjectId={nextProjectId}
                            today={today}
                            formatAmount={formatAmount}
                            onConfirm={onConvertQuoteToProject}
                            blockReason={getConversionBlockReason(quote)}
                            disabled={editingDisabled}
                          />
                        </TableCell>
                        <TableCell>
                          {warnings.length ? (
                            <div className="flex flex-col items-start gap-1">
                              {warnings.map((warning) => (
                                <Badge
                                  key={warning.code}
                                  variant={
                                    warning.severity === "critical"
                                      ? "destructive"
                                      : "warning"
                                  }
                                >
                                  {warning.label}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <Badge variant="success">Aktuell</Badge>
                          )}
                        </TableCell>
                        <TableCell>
                          <Select
                            disabled={editingDisabled}
                            value={status}
                            onValueChange={(value: QuotePipelineStatus) =>
                              onUpdateQuote(quote.id, {
                                pipelineStatus: value,
                                winProbability:
                                  quotePipelineDefaultProbabilities[value],
                              })
                            }
                          >
                            <SelectTrigger size="sm">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {quotePipelineStatuses.map((item) => (
                                <SelectItem key={item} value={item}>
                                  {item}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <Badge
                            className="mt-2"
                            variant={statusVariant(status)}
                          >
                            {status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Input
                            disabled={editingDisabled}
                            aria-label={`Kalkulator ${quote.id}`}
                            className="h-9"
                            placeholder="Name"
                            value={quote.responsibleEstimator ?? ""}
                            onChange={(event) =>
                              onUpdateQuote(quote.id, {
                                responsibleEstimator: event.target.value,
                              })
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            disabled={editingDisabled}
                            aria-label={`Letzter Kundenkontakt ${quote.id}`}
                            className="h-9"
                            type="date"
                            value={quote.lastCustomerContact ?? ""}
                            onChange={(event) =>
                              onUpdateQuote(quote.id, {
                                lastCustomerContact: event.target.value,
                              })
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Input
                              disabled={editingDisabled}
                              aria-label={`Auftragswahrscheinlichkeit ${quote.id}`}
                              className="h-9 w-20"
                              min={0}
                              max={100}
                              type="number"
                              value={probability}
                              onChange={(event) =>
                                onUpdateQuote(quote.id, {
                                  winProbability: Math.min(
                                    100,
                                    parseNumber(event.target.value),
                                  ),
                                })
                              }
                            />
                            <span className="text-xs text-muted-foreground">
                              %
                            </span>
                          </div>
                        </TableCell>
                        {(
                          [
                            "expectedDecisionDate",
                            "nextFollowUpDate",
                            "executionStart",
                            "executionEnd",
                          ] as const
                        ).map((field) => (
                          <TableCell key={field}>
                            <Input
                              disabled={editingDisabled}
                              aria-label={`${field} ${quote.id}`}
                              className="h-9"
                              type="date"
                              value={quote[field] ?? ""}
                              onChange={(event) =>
                                onUpdateQuote(quote.id, {
                                  [field]: event.target.value,
                                })
                              }
                            />
                          </TableCell>
                        ))}
                        {(
                          [
                            "constructionHours",
                            "workshopHours",
                            "assemblyHours",
                          ] as const
                        ).map((field) => (
                          <TableCell key={field}>
                            <Input
                              disabled={editingDisabled}
                              aria-label={`${field} ${quote.id}`}
                              className="h-9 w-24"
                              min={0}
                              step="0.5"
                              type="number"
                              value={quote[field] ?? 0}
                              onChange={(event) =>
                                onUpdateQuote(quote.id, {
                                  [field]: parseNumber(event.target.value),
                                })
                              }
                            />
                          </TableCell>
                        ))}
                        <TableCell>
                          <p className="font-medium">
                            {formatAmount(getWeightedQuoteAmount(quote)) ??
                              "0 €"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {round(getWeightedQuoteHours(quote))} von{" "}
                            {round(getQuoteTotalHours(quote))} h
                          </p>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          ) : (
            <p className="rounded-md border border-dashed p-5 text-sm text-muted-foreground">
              Keine Angebote passen zu den gewählten Filtern.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Vertriebsdetails</CardTitle>
          <p className="text-sm text-muted-foreground">
            Konkurrenz, Absagegründe und Gesprächsnotizen für die
            Angebotsbesprechung.
          </p>
        </CardHeader>
        <CardContent className="grid gap-4 xl:grid-cols-2">
          {filteredQuotes.map((quote) => {
            const closed = isClosedQuote(quote);
            return (
              <div key={quote.id} className="space-y-3 rounded-md border p-4">
                <div>
                  <p className="font-medium">{quote.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {quote.id} · {quote.subtitle}
                  </p>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1 text-xs font-medium">
                    Konkurrenzsituation
                    <Select
                      disabled={editingDisabled}
                      value={quote.competitionSituation ?? "Unbekannt"}
                      onValueChange={(value) =>
                        onUpdateQuote(quote.id, {
                          competitionSituation:
                            value as WorkspaceItem["competitionSituation"],
                        })
                      }
                    >
                      <SelectTrigger size="sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {["Unbekannt", "Gering", "Normal", "Stark"].map(
                          (value) => (
                            <SelectItem key={value} value={value}>
                              {value}
                            </SelectItem>
                          ),
                        )}
                      </SelectContent>
                    </Select>
                  </label>
                  <label className="space-y-1 text-xs font-medium">
                    Absagegrund
                    <Input
                      disabled={!closed || editingDisabled}
                      placeholder={
                        closed ? "Grund dokumentieren" : "Nur bei Absage"
                      }
                      value={quote.rejectionReason ?? ""}
                      onChange={(event) =>
                        onUpdateQuote(quote.id, {
                          rejectionReason: event.target.value,
                        })
                      }
                    />
                  </label>
                </div>
                <label className="space-y-1 text-xs font-medium">
                  Gesprächs- und Vertriebsnotizen
                  <Textarea
                    disabled={editingDisabled}
                    className="min-h-24"
                    placeholder="Rückfragen, Vereinbarungen und nächste Schritte"
                    value={quote.pipelineNotes ?? ""}
                    onChange={(event) =>
                      onUpdateQuote(quote.id, {
                        pipelineNotes: event.target.value,
                      })
                    }
                  />
                </label>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-muted-foreground" />
            <CardTitle className="text-lg">Letzte Pipelineänderungen</CardTitle>
          </div>
          <p className="text-sm text-muted-foreground">
            {serverSource.enabled
              ? "Die Serverhistorie bleibt revisionssicher; die lokale Verlaufsliste wird im Servermodus nicht fortgeschrieben."
              : "Status- und Wahrscheinlichkeitsänderungen werden lokal nachvollziehbar protokolliert."}
          </p>
        </CardHeader>
        <CardContent>
          {recentHistory.length ? (
            <div className="space-y-2">
              {recentHistory.map((entry) => (
                <div
                  key={entry.id}
                  className="grid gap-1 rounded-md border px-3 py-2 text-sm md:grid-cols-[1fr_auto]"
                >
                  <p>
                    <strong>{entry.quoteTitle}</strong>:{" "}
                    {historyFieldLabels[entry.field]} von{" "}
                    <span className="text-muted-foreground">
                      {String(entry.previousValue ?? "nicht gesetzt")}
                    </span>{" "}
                    auf <strong>{String(entry.nextValue ?? "nicht gesetzt")}</strong>
                  </p>
                  <time
                    className="text-xs text-muted-foreground"
                    dateTime={entry.timestamp}
                  >
                    {new Intl.DateTimeFormat("de-DE", {
                      dateStyle: "short",
                      timeStyle: "short",
                    }).format(new Date(entry.timestamp))}
                  </time>
                </div>
              ))}
            </div>
          ) : (
            <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
              Noch keine Status- oder Wahrscheinlichkeitsänderungen erfasst.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <CardTitle className="text-lg">
                Kapazitätsvorschau nach Kalenderwoche
              </CardTitle>
              <p className="text-sm text-muted-foreground">
                Die Stunden werden in dieser ersten Stufe gleichmäßig auf die
                berührten ISO-Kalenderwochen verteilt.
              </p>
            </div>
            <div className="w-full lg:w-56">
              <label className="mb-1 block text-xs font-medium" htmlFor="area">
                Unternehmensbereich
              </label>
              <Select
                value={selectedArea}
                onValueChange={(value: QuoteCapacityArea) =>
                  setSelectedArea(value)
                }
              >
                <SelectTrigger id="area" size="sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {quoteCapacityAreas.map((area) => (
                    <SelectItem key={area.id} value={area.id}>
                      {area.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 rounded-md border bg-muted/20 p-4 sm:grid-cols-2 lg:grid-cols-5">
            <label className="space-y-1 text-xs font-medium">
              Planungsjahr
              <Input
                disabled={editingDisabled}
                min={2020}
                max={2100}
                type="number"
                value={settings.planningYear}
                onChange={(event) =>
                  updateNumericSetting("planningYear", event.target.value)
                }
              />
            </label>
            <label className="space-y-1 text-xs font-medium">
              Zielauslastung
              <div className="flex items-center gap-1">
                <Input
                  disabled={editingDisabled}
                  min={1}
                  max={100}
                  type="number"
                  value={settings.targetUtilizationPercent}
                  onChange={(event) =>
                    updateNumericSetting(
                      "targetUtilizationPercent",
                      event.target.value,
                    )
                  }
                />
                <span>%</span>
              </div>
            </label>
            {quoteCapacityAreas.map((area) => (
              <label key={area.id} className="space-y-1 text-xs font-medium">
                {area.label} verfügbar
                <div className="flex items-center gap-1">
                  <Input
                    disabled={editingDisabled}
                    min={0}
                    step="0.5"
                    type="number"
                    value={settings[area.settingsField]}
                    onChange={(event) =>
                      updateNumericSetting(
                        area.settingsField,
                        event.target.value,
                      )
                    }
                  />
                  <span>h/KW</span>
                </div>
              </label>
            ))}
          </div>

          {overloadedWeeks ? (
            <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-900 dark:border-red-900 dark:bg-red-950/30 dark:text-red-100">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              In {overloadedWeeks} Kalenderwochen übersteigt die erwartete
              Auslastung die verfügbare Kapazität für{" "}
              {selectedAreaDefinition.label}.
            </div>
          ) : null}

          <div className="max-h-[480px] overflow-auto rounded-md border">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-background">
                <TableRow>
                  <TableHead>KW</TableHead>
                  <TableHead>Verfügbar</TableHead>
                  <TableHead>Planungsziel</TableHead>
                  <TableHead>Sicher</TableHead>
                  <TableHead>Erwartet</TableHead>
                  <TableHead>Maximal</TableHead>
                  <TableHead>Erwartete Auslastung</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {weeklyRows.map((row) => {
                  const utilization = row.capacity
                    ? (row.expected / row.capacity) * 100
                    : row.expected
                      ? 999
                      : 0;
                  return (
                    <TableRow
                      key={row.week}
                      className={cn(
                        row.maximum === 0 && "text-muted-foreground",
                      )}
                    >
                      <TableCell className="font-medium">
                        KW {row.week}
                      </TableCell>
                      <TableCell>{round(row.capacity)} h</TableCell>
                      <TableCell>
                        {round(
                          row.capacity *
                            (settings.targetUtilizationPercent / 100),
                        )}{" "}
                        h
                      </TableCell>
                      <TableCell>{round(row.secure)} h</TableCell>
                      <TableCell>{round(row.expected)} h</TableCell>
                      <TableCell>{round(row.maximum)} h</TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            "inline-flex rounded-full px-2 py-1 text-xs font-semibold",
                            utilizationClass(
                              utilization,
                              settings.targetUtilizationPercent,
                            ),
                          )}
                        >
                          {utilization >= 999
                            ? "Keine Kapazität"
                            : `${round(utilization)} %`}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="grid gap-2 text-xs text-muted-foreground md:grid-cols-3">
            <p>
              <strong className="text-foreground">Sicher:</strong> Angebote mit
              Status „Auftrag erhalten“.
            </p>
            <p>
              <strong className="text-foreground">Erwartet:</strong> Sichere
              Stunden plus offene Stunden × Wahrscheinlichkeit.
            </p>
            <p>
              <strong className="text-foreground">Maximal:</strong> Sichere
              Stunden plus alle offenen Angebote zu 100 %.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
