import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CloudUpload,
  FileDown,
  RefreshCw,
  ShieldCheck,
  Undo2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  buildPipelineMigrationPatch,
  buildPipelineMigrationPreviewRequest,
  buildSettingsMigrationPatch,
  confirmPipelineMigrationMapping,
  removePipelineMigrationMapping,
  type PipelineMigrationRow,
} from "@/domain/quotePipelineMigration";
import { buildAnonymizedPipelineRehearsalFixture } from "@/domain/quotePipelineRehearsal";
import type {
  QuotePipelineSettings,
  QuotePipelineMigrationMapping,
  WorkspaceItem,
} from "@/domain/workspace";
import {
  quotePipelineApi,
  type QuotePipelineSettingsRecord,
} from "@/services/api/quotes.api";

type Props = {
  quotes: WorkspaceItem[];
  settings: QuotePipelineSettings;
  mappings: QuotePipelineMigrationMapping[];
  onUpdateMappings: (
    mappings: QuotePipelineMigrationMapping[],
  ) => boolean;
};

const statusPresentation: Record<
  PipelineMigrationRow["status"],
  { label: string; variant: "success" | "warning" | "destructive" | "outline" }
> = {
  ready: { label: "Sicher zugeordnet", variant: "success" },
  server_has_data: {
    label: "Serverdaten vorhanden",
    variant: "outline",
  },
  review_required: {
    label: "Manuelle Prüfung",
    variant: "warning",
  },
  unmatched: { label: "Nicht zugeordnet", variant: "destructive" },
  ambiguous: { label: "Mehrdeutig", variant: "destructive" },
};

const downloadJson = (value: unknown, filename: string) => {
  const blob = new Blob([JSON.stringify(value, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
};

const downloadSnapshot = (
  quotes: WorkspaceItem[],
  settings: QuotePipelineSettings,
  preview: PipelineMigrationRow[],
  mappings: QuotePipelineMigrationMapping[],
) => {
  downloadJson(
    {
      schemaVersion: 1,
      kind: "bauplan-quote-pipeline-migration-snapshot",
      createdAt: new Date().toISOString(),
      quotes,
      settings,
      preview,
      mappings,
    },
    `angebotspipeline-migration-${new Date().toISOString().slice(0, 10)}.json`,
  );
};

export default function QuotePipelineMigrationDialog({
  quotes,
  settings,
  mappings,
  onUpdateMappings,
}: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [preview, setPreview] = useState<PipelineMigrationRow[] | null>(
    null,
  );
  const [remoteSettings, setRemoteSettings] =
    useState<QuotePipelineSettingsRecord | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const loadPreview = async (
    mappingOverride: QuotePipelineMigrationMapping[] = mappings,
  ) => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const [serverPreview, serverSettings] = await Promise.all([
        quotePipelineApi.previewMigration(
          buildPipelineMigrationPreviewRequest(quotes, mappingOverride),
          { timeout: 8_000, retries: 0 },
        ),
        quotePipelineApi.getSettings({ timeout: 8_000, retries: 0 }),
      ]);
      setPreview(
        serverPreview.rows.map((row) => ({
          ...row,
          localTitle:
            quotes.find((quote) => quote.id === row.localQuoteId)?.title ??
            row.localQuoteId,
        })),
      );
      setRemoteSettings(serverSettings);
    } catch (loadError) {
      console.warn("Pipeline migration preview unavailable", loadError);
      setPreview(null);
      setRemoteSettings(null);
      setError(
        "Die Serverdaten konnten nicht geladen werden. Lokale Daten wurden nicht verändert.",
      );
    } finally {
      setLoading(false);
    }
  };

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen);
    if (nextOpen && !preview && !loading) void loadPreview();
  };

  const readyRows = preview?.filter((row) => row.status === "ready") ?? [];
  const settingsReady = remoteSettings?.updatedAt === null;
  const mappingByLocalQuoteId = new Map(
    mappings.map((mapping) => [mapping.localQuoteId, mapping]),
  );

  const confirmSuggestion = async (row: PipelineMigrationRow) => {
    if (!row.remoteQuoteId || !row.remoteQuoteNumber) return;
    try {
      const nextMappings = confirmPipelineMigrationMapping(mappings, {
        localQuoteId: row.localQuoteId,
        remoteQuoteId: row.remoteQuoteId,
        remoteQuoteNumber: row.remoteQuoteNumber,
        confirmedAt: new Date().toISOString(),
      });
      if (!onUpdateMappings(nextMappings)) {
        throw new Error(
          "Die bestätigte Zuordnung konnte nicht lokal gespeichert werden. Es wurden keine Serverdaten verändert.",
        );
      }
      await loadPreview(nextMappings);
      setResult(
        `${row.remoteQuoteNumber} wurde manuell bestätigt und vom Server erneut geprüft.`,
      );
    } catch (confirmationError) {
      setError(
        confirmationError instanceof Error
          ? confirmationError.message
          : "Die Zuordnung konnte nicht bestätigt werden.",
      );
    }
  };

  const removeConfirmation = async (localQuoteId: string) => {
    const nextMappings = removePipelineMigrationMapping(
      mappings,
      localQuoteId,
    );
    if (!onUpdateMappings(nextMappings)) {
      setError(
        "Die Zuordnung konnte nicht aus dem lokalen Workspace entfernt werden.",
      );
      return;
    }
    await loadPreview(nextMappings);
    setResult("Die manuelle Bestätigung wurde entfernt.");
  };

  const migrateSafeRecords = async () => {
    if (!preview) return;
    setMigrating(true);
    setError(null);
    setResult(null);
    downloadSnapshot(quotes, settings, preview, mappings);

    let migratedQuotes = 0;
    let failedQuotes = 0;
    const successfulLocalIds = new Set<string>();
    for (const row of readyRows) {
      const localQuote = quotes.find(
        (quote) => quote.id === row.localQuoteId,
      );
      if (!localQuote || !row.remoteQuoteId) continue;
      try {
        await quotePipelineApi.updateByQuoteId(
          row.remoteQuoteId,
          buildPipelineMigrationPatch(localQuote),
          { timeout: 15_000, retries: 0 },
        );
        migratedQuotes += 1;
        successfulLocalIds.add(row.localQuoteId);
      } catch (migrationError) {
        console.error("Pipeline quote migration failed", migrationError);
        failedQuotes += 1;
      }
    }

    let settingsMessage = "Servereinstellungen wurden beibehalten.";
    if (settingsReady) {
      try {
        await quotePipelineApi.updateSettings(
          buildSettingsMigrationPatch(settings),
          { timeout: 15_000, retries: 0 },
        );
        settingsMessage = "Kapazitätseinstellungen wurden übertragen.";
      } catch (settingsError) {
        console.error("Pipeline settings migration failed", settingsError);
        settingsMessage =
          "Kapazitätseinstellungen konnten nicht übertragen werden.";
      }
    }
    setPreview((current) =>
      current?.map((row) =>
        successfulLocalIds.has(row.localQuoteId)
          ? { ...row, status: "server_has_data" }
          : row,
      ) ?? null,
    );
    setResult(
      `${migratedQuotes} Angebot(e) übertragen, ${failedQuotes} fehlgeschlagen. ${settingsMessage}`,
    );
    setMigrating(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <CloudUpload className="mr-2 h-4 w-4" />
          Serverübernahme prüfen
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Lokale Pipeline sicher übernehmen</DialogTitle>
          <DialogDescription>
            Die Vorschau schreibt noch keine Daten. Automatisch übertragen
            werden ausschließlich eindeutige Zuordnungen ohne vorhandene
            Server-Pipelinedaten.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center gap-2 rounded-md border p-4 text-sm">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Serverbestand wird geprüft…
          </div>
        ) : null}

        {error ? (
          <div className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {preview ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">Lokal</p>
                <p className="text-xl font-semibold">{quotes.length}</p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">
                  Sicher übertragbar
                </p>
                <p className="text-xl font-semibold text-emerald-700">
                  {readyRows.length}
                </p>
              </div>
              <div className="rounded-md border p-3">
                <p className="text-xs text-muted-foreground">
                  Prüfung erforderlich
                </p>
                <p className="text-xl font-semibold">
                  {
                    preview.filter(
                      (row) =>
                        row.status === "review_required" ||
                        row.status === "ambiguous" ||
                        row.status === "unmatched",
                    ).length
                  }
                </p>
              </div>
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Lokales Angebot</TableHead>
                    <TableHead>Serverangebot</TableHead>
                    <TableHead>Bewertung</TableHead>
                    <TableHead>Manuelle Freigabe</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {preview.map((row) => {
                    const presentation = statusPresentation[row.status];
                    return (
                      <TableRow key={row.localQuoteId}>
                        <TableCell>
                          <p className="font-medium">{row.localTitle}</p>
                          <p className="text-xs text-muted-foreground">
                            {row.localQuoteId}
                          </p>
                        </TableCell>
                        <TableCell>
                          {row.remoteQuoteNumber ?? "–"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={presentation.variant}>
                            {presentation.label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {row.status === "review_required" &&
                          row.remoteQuoteId &&
                          row.remoteQuoteNumber ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={loading || migrating}
                              onClick={() =>
                                void confirmSuggestion(row)
                              }
                              aria-label={`Vorschlag ${row.remoteQuoteNumber} für ${row.localQuoteId} bestätigen`}
                            >
                              <Check className="mr-2 h-4 w-4" />
                              Vorschlag bestätigen
                            </Button>
                          ) : mappingByLocalQuoteId.has(
                              row.localQuoteId,
                            ) ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="info">
                                Manuell bestätigt
                              </Badge>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={loading || migrating}
                                onClick={() =>
                                  void removeConfirmation(
                                    row.localQuoteId,
                                  )
                                }
                                aria-label={`Manuelle Zuordnung für ${row.localQuoteId} entfernen`}
                              >
                                <Undo2 className="h-4 w-4" />
                              </Button>
                            </div>
                          ) : (
                            "–"
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>

            <div className="rounded-md border bg-muted/30 p-4 text-sm">
              <div className="flex gap-2">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <p>
                  Vor der Übertragung wird automatisch eine JSON-Sicherung
                  heruntergeladen. Lokale Pipelinewerte bleiben unverändert.
                  Vorhandene Serverwerte werden immer übersprungen.
                </p>
              </div>
            </div>

            {result ? (
              <div className="rounded-md border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-900">
                {result}
              </div>
            ) : null}

            <div className="flex flex-wrap justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="ghost"
                  onClick={() => void loadPreview()}
                  disabled={loading || migrating}
                >
                  <RefreshCw className="mr-2 h-4 w-4" />
                  Erneut prüfen
                </Button>
                <Button
                  variant="outline"
                  onClick={() =>
                    downloadJson(
                      buildAnonymizedPipelineRehearsalFixture(
                        quotes,
                        settings,
                        mappings,
                      ),
                      `angebotspipeline-abnahme-${new Date()
                        .toISOString()
                        .slice(0, 10)}.json`,
                    )
                  }
                  disabled={loading || migrating}
                >
                  <FileDown className="mr-2 h-4 w-4" />
                  Anonymisierte Abnahmedatei
                </Button>
              </div>
              <Button
                onClick={() => void migrateSafeRecords()}
                disabled={
                  migrating ||
                  (readyRows.length === 0 && !settingsReady)
                }
              >
                {migrating ? (
                  <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <CloudUpload className="mr-2 h-4 w-4" />
                )}
                Sichere Datensätze übertragen
              </Button>
            </div>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
