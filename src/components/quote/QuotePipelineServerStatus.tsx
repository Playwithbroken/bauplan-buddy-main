import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarCheck,
  CloudOff,
  Download,
  FileCheck2,
  RefreshCw,
  Server,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  assessQuotePipelinePilotReadiness,
  createQuotePipelineDiagnosticsExport,
  type QuotePipelineDiagnostics,
  type QuotePipelinePilotReadinessReason,
} from "@/domain/quotePipelineDiagnostics";
import {
  createQuotePipelinePilotImportReceiptExport,
  createQuotePipelinePilotProtocolExport,
  quotePipelinePilotPhase,
  recordQuotePipelinePilotDecision,
  updateQuotePipelinePilotPeriod,
  type QuotePipelinePilotDecision,
  type QuotePipelinePilotImportArchive,
  type QuotePipelinePilotProtocol,
} from "@/domain/quotePipelinePilotProtocol";
import type {
  QuotePipelinePilotProtocolState,
  QuotePipelineServerState,
} from "@/hooks/useQuotePipelineServerSource";
import type { QuotePipelinePilotImportPreview } from "@/services/api/quotes.api";

type Props = {
  enabled: boolean;
  serverRequested: boolean;
  pilotAllowed: boolean;
  state: QuotePipelineServerState;
  unmappedCount: number;
  missingCount: number;
  diagnostics: QuotePipelineDiagnostics;
  pilotProtocol: QuotePipelinePilotProtocol;
  pilotProtocolState: QuotePipelinePilotProtocolState;
  pilotImportArchive: QuotePipelinePilotImportArchive | null;
  canManagePilotProtocol: boolean;
  canAuthorizePilotRollout: boolean;
  onReload: () => void;
  onClearDiagnostics: () => void;
  onReloadPilotProtocol: () => void;
  onSavePilotPeriod: (period: {
    startDate: string;
    endDate: string;
  }) => Promise<void>;
  onSavePilotDecision: (input: {
    decision: QuotePipelinePilotDecision;
    decidedBy: string;
    readiness: ReturnType<typeof assessQuotePipelinePilotReadiness>;
  }) => Promise<void>;
  onPreviewPilotImport: () => Promise<QuotePipelinePilotImportPreview>;
  onImportPilotProtocol: () => Promise<void>;
  onActivatePilotRollout: () => Promise<void>;
  onRevokePilotRollout: () => Promise<void>;
};

const readinessLabels = {
  insufficient_data: "Datenbasis noch unzureichend",
  go: "Go",
  observe: "Beobachten",
  no_go: "No-Go",
} as const;

const readinessReasonLabels: Record<
  QuotePipelinePilotReadinessReason,
  string
> = {
  minimum_load_sample_missing: "Mindestzahl der Ladevorgänge noch nicht erreicht",
  minimum_write_sample_missing: "Mindestzahl der Schreibvorgänge noch nicht erreicht",
  load_failure_rate_elevated: "Erhöhte Ladefehlerquote",
  load_failure_rate_critical: "Kritische Ladefehlerquote",
  write_failure_rate_elevated: "Erhöhte Schreibfehlerquote",
  write_failure_rate_critical: "Kritische Schreibfehlerquote",
  conflict_rate_elevated: "Erhöhte Konfliktquote",
  conflict_rate_critical: "Kritische Konfliktquote",
  load_duration_elevated: "Erhöhte maximale Ladezeit",
  load_duration_critical: "Kritische maximale Ladezeit",
  mapping_block_observed: "Zuordnungsblockade im Pilotzeitraum erkannt",
};

const decisionLabels = {
  go: "Go – Pilot ausweiten",
  observe: "Beobachten – Pilot unverändert fortführen",
  no_go: "No-Go – Pilot stoppen oder zurückrollen",
} as const;

const phaseLabels = {
  not_configured: "Noch nicht geplant",
  planned: "Geplant",
  active: "Aktiv",
  ended: "Beendet",
} as const;

const formatTimestamp = (value: string) =>
  new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));

function downloadJson(payload: unknown, filename: string) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function PilotDiagnostics({
  diagnostics,
  onClear,
}: {
  diagnostics: QuotePipelineDiagnostics;
  onClear: () => void;
}) {
  const download = () => {
    const payload = createQuotePipelineDiagnosticsExport(diagnostics);
    downloadJson(
      payload,
      `bauplan-pipeline-pilot-diagnose-${new Date()
        .toISOString()
        .slice(0, 10)}.json`,
    );
  };
  const counters = diagnostics.counters;
  const readiness = assessQuotePipelinePilotReadiness(diagnostics);
  const readinessClass =
    readiness.status === "go"
      ? "border-emerald-300 bg-emerald-50 text-emerald-950"
      : readiness.status === "no_go"
        ? "border-red-300 bg-red-50 text-red-950"
        : readiness.status === "observe"
          ? "border-amber-300 bg-amber-50 text-amber-950"
          : "border-slate-300 bg-slate-50 text-slate-900";

  return (
    <details className="rounded-md border bg-background p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        Technische Pilotdiagnose
      </summary>
      <p className="mt-2 text-xs text-muted-foreground">
        Enthält nur technische Summen und Zeitpunkte – keine Benutzer-,
        Angebots-, Kunden- oder Freitextdaten.
      </p>
      <div className={`mt-3 rounded-md border p-3 ${readinessClass}`}>
        <p className="font-semibold">
          Pilotbewertung: {readinessLabels[readiness.status]}
        </p>
        <p className="mt-1 text-xs">
          Datenbasis: {readiness.sample.loadAttempts} von{" "}
          {readiness.sample.minimumLoadAttempts} Ladevorgängen und{" "}
          {readiness.sample.writeAttempts} von{" "}
          {readiness.sample.minimumWriteAttempts} Schreibvorgängen.
        </p>
        {readiness.reasons.length ? (
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs">
            {readiness.reasons.map((reason) => (
              <li key={reason}>{readinessReasonLabels[reason]}</li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs">
            Die festgelegten Pilotgrenzen werden eingehalten.
          </p>
        )}
        {readiness.status === "no_go" ? (
          <p className="mt-2 text-xs font-medium">
            Empfehlung: Pilot nicht ausweiten und Rollout-Wert entfernen, bis
            die Ursache geklärt ist.
          </p>
        ) : null}
      </div>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <dt className="text-xs text-muted-foreground">Ladevorgänge</dt>
          <dd className="font-medium">
            {counters.loadSuccesses} erfolgreich / {counters.loadFailures}{" "}
            fehlgeschlagen
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Letzte Ladezeit</dt>
          <dd className="font-medium">
            {diagnostics.loadDuration.lastMs === null
              ? "–"
              : `${diagnostics.loadDuration.lastMs} ms`}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Angebotsschreiben</dt>
          <dd className="font-medium">
            {counters.quoteWriteSuccesses} / {counters.quoteWriteFailures}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Einstellungen</dt>
          <dd className="font-medium">
            {counters.settingsWriteSuccesses} /{" "}
            {counters.settingsWriteFailures}
          </dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Konflikte</dt>
          <dd className="font-medium">{counters.conflicts}</dd>
        </div>
      </dl>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={download}>
          <Download className="mr-2 h-4 w-4" />
          Diagnoseprotokoll herunterladen
        </Button>
        <Button size="sm" variant="subtle" onClick={onClear}>
          <Trash2 className="mr-2 h-4 w-4" />
          Diagnose zurücksetzen
        </Button>
      </div>
    </details>
  );
}

function PilotGovernance({
  diagnostics,
  protocol,
  importArchive,
  state,
  canManage,
  canAuthorizeRollout,
  onReload,
  onSavePeriod,
  onSaveDecision,
  onPreviewImport,
  onImportProtocol,
  onActivateRollout,
  onRevokeRollout,
}: {
  diagnostics: QuotePipelineDiagnostics;
  protocol: QuotePipelinePilotProtocol;
  importArchive: QuotePipelinePilotImportArchive | null;
  state: QuotePipelinePilotProtocolState;
  canManage: boolean;
  canAuthorizeRollout: boolean;
  onReload: () => void;
  onSavePeriod: Props["onSavePilotPeriod"];
  onSaveDecision: Props["onSavePilotDecision"];
  onPreviewImport: Props["onPreviewPilotImport"];
  onImportProtocol: Props["onImportPilotProtocol"];
  onActivateRollout: Props["onActivatePilotRollout"];
  onRevokeRollout: Props["onRevokePilotRollout"];
}) {
  const [startDate, setStartDate] = useState(
    () => protocol.period?.startDate ?? "",
  );
  const [endDate, setEndDate] = useState(
    () => protocol.period?.endDate ?? "",
  );
  const readiness = assessQuotePipelinePilotReadiness(diagnostics);
  const suggestedDecision: QuotePipelinePilotDecision =
    readiness.status === "go"
      ? "go"
      : readiness.status === "no_go"
        ? "no_go"
        : "observe";
  const [decision, setDecision] =
    useState<QuotePipelinePilotDecision>(suggestedDecision);
  const [decidedBy, setDecidedBy] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [importPreview, setImportPreview] =
    useState<QuotePipelinePilotImportPreview | null>(null);
  const [importConfirmed, setImportConfirmed] = useState(false);
  const [rolloutConfirmed, setRolloutConfirmed] = useState(false);
  const phase = quotePipelinePilotPhase(
    protocol,
    new Date().toISOString().slice(0, 10),
  );
  const latestDecision = protocol.decisions.at(-1);
  const rolloutActive = Boolean(protocol.rolloutAuthorization);
  const rolloutEligible = Boolean(
    canAuthorizeRollout &&
      state === "ready" &&
      phase === "active" &&
      latestDecision?.decision === "go" &&
      latestDecision.assessedStatus === "go" &&
      latestDecision.periodRevision === protocol.period?.revision &&
      latestDecision.protocolRevision === protocol.revision,
  );

  useEffect(() => {
    setStartDate(protocol.period?.startDate ?? "");
    setEndDate(protocol.period?.endDate ?? "");
  }, [protocol.period?.endDate, protocol.period?.revision, protocol.period?.startDate]);

  useEffect(() => {
    if (state !== "migration_required") {
      setImportPreview(null);
      setImportConfirmed(false);
    }
  }, [state]);

  const writable = canManage && state === "ready";
  const savePeriod = async () => {
    try {
      updateQuotePipelinePilotPeriod(
        protocol,
        { startDate, endDate },
        new Date().toISOString(),
      );
      await onSavePeriod({ startDate, endDate });
      setMessage("Pilotzeitraum zentral als neue Revision gespeichert.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Speichern fehlgeschlagen.");
    }
  };

  const recordDecision = async () => {
    try {
      recordQuotePipelinePilotDecision(
        protocol,
        { decision, decidedBy, readiness },
        new Date().toISOString(),
      );
      await onSaveDecision({ decision, decidedBy, readiness });
      setDecidedBy("");
      setMessage("Freigabeentscheidung zentral als neue Version protokolliert.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Protokollierung fehlgeschlagen.");
    }
  };

  const download = () =>
    downloadJson(
      createQuotePipelinePilotProtocolExport(protocol),
      `bauplan-pipeline-pilot-freigaben-${new Date()
        .toISOString()
        .slice(0, 10)}.json`,
    );

  const downloadImportReceipt = () => {
    if (!protocol.importReceipt) return;
    downloadJson(
      createQuotePipelinePilotImportReceiptExport(protocol.importReceipt),
      `bauplan-pipeline-pilot-importbeleg-${protocol.importReceipt.receiptId}.json`,
    );
  };

  const previewImport = async () => {
    try {
      const next = await onPreviewImport();
      setImportPreview(next);
      setImportConfirmed(false);
      setMessage("Vorschau geprüft. Die Übernahme hat noch nichts geschrieben.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Vorschau fehlgeschlagen.");
    }
  };

  const commitImport = async () => {
    if (!importConfirmed) return;
    try {
      await onImportProtocol();
      setImportPreview(null);
      setImportConfirmed(false);
      setMessage("Lokales Altprotokoll vollständig zentral übernommen.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Übernahme fehlgeschlagen.");
    }
  };

  const changeRolloutAuthorization = async (action: "activate" | "revoke") => {
    try {
      if (action === "activate") {
        if (!rolloutConfirmed) return;
        await onActivateRollout();
        setRolloutConfirmed(false);
        setMessage("Zentrale Rollout-Freigabe explizit aktiviert.");
      } else {
        await onRevokeRollout();
        setMessage("Zentrale Rollout-Freigabe explizit entzogen.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Rollout-Aktion fehlgeschlagen.");
    }
  };

  return (
    <details className="rounded-md border bg-background p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        Pilotzeitraum und Freigaben
      </summary>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border px-2 py-1 font-medium">
          {phaseLabels[phase]}
        </span>
        <span className="text-muted-foreground">
          Protokollrevision {protocol.revision}
        </span>
        <span className="text-muted-foreground">
          {state === "ready"
            ? "Zentral synchronisiert"
            : state === "loading"
              ? "Serverabgleich läuft"
              : state === "conflict"
                ? "Versionskonflikt – neu laden"
                : state === "migration_required"
                  ? "Lokaler Altstand – zentrale Übernahme erforderlich"
                  : state === "integrity_error"
                    ? "Integritätsabweichung – lokaler Altstand bleibt erhalten"
                    : "Server nicht erreichbar – nur Cacheanzeige"}
        </span>
        {latestDecision ? (
          <span className="font-medium">
            Letzte Entscheidung: {decisionLabels[latestDecision.decision]}
          </span>
        ) : null}
      </div>

      <div className="mt-4 grid gap-3 rounded-md border p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <label className="grid gap-1 text-xs font-medium">
          Pilotstart
          <input
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            className="h-9 rounded-md border bg-background px-3 text-sm"
          />
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Pilotende
          <input
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            className="h-9 rounded-md border bg-background px-3 text-sm"
          />
        </label>
        <Button size="sm" variant="outline" disabled={!writable} onClick={savePeriod}>
          <CalendarCheck className="mr-2 h-4 w-4" />
          Zeitraum speichern
        </Button>
      </div>

      <div className="mt-3 grid gap-3 rounded-md border p-3 lg:grid-cols-[1fr_1fr_auto] lg:items-end">
        <label className="grid gap-1 text-xs font-medium">
          Entscheidung
          <select
            value={decision}
            onChange={(event) =>
              setDecision(event.target.value as QuotePipelinePilotDecision)
            }
            className="h-9 rounded-md border bg-background px-3 text-sm"
          >
            {Object.entries(decisionLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-xs font-medium">
          Verantwortlich
          <input
            value={decidedBy}
            maxLength={120}
            onChange={(event) => setDecidedBy(event.target.value)}
            placeholder="Vor- und Nachname"
            className="h-9 rounded-md border bg-background px-3 text-sm"
          />
        </label>
        <Button size="sm" disabled={!writable} onClick={recordDecision}>
          <FileCheck2 className="mr-2 h-4 w-4" />
          Entscheidung festhalten
        </Button>
        <p className="text-xs text-muted-foreground lg:col-span-3">
          Automatische Bewertung: {readinessLabels[readiness.status]}. Eine
          manuelle Entscheidung ändert den Rollout-Schalter nicht automatisch.
        </p>
        {!canManage ? (
          <p className="text-xs font-medium text-amber-700 lg:col-span-3">
            Nur Administratoren und Manager dürfen Freigaben protokollieren.
          </p>
        ) : null}
        {state === "migration_required" ? (
          <div className="space-y-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-amber-950 lg:col-span-3">
            <p className="text-xs font-medium">
              Der lokale Freigabestand bleibt erhalten und gesperrt, bis er
              kontrolliert in das noch leere zentrale Protokoll übernommen wird.
            </p>
            <Button
              size="sm"
              variant="outline"
              disabled={!canManage}
              onClick={previewImport}
            >
              Zentrale Übernahme prüfen
            </Button>
            {importPreview ? (
              <div className="space-y-2 rounded-md border border-amber-400 bg-white/70 p-3 text-xs">
                <p className="font-semibold">Geprüfte Importvorschau</p>
                <p>
                  Quellrevision {importPreview.sourceRevision}, Zeitraumrevision{" "}
                  {importPreview.period.revision}: {importPreview.period.startDate} bis{" "}
                  {importPreview.period.endDate}; {importPreview.decisionCount}{" "}
                  Entscheidung(en).
                </p>
                <p className="break-all font-mono">
                  SHA-256: {importPreview.sourceHash}
                </p>
                <label className="flex items-start gap-2 font-medium">
                  <input
                    type="checkbox"
                    checked={importConfirmed}
                    onChange={(event) => setImportConfirmed(event.target.checked)}
                    className="mt-0.5 h-4 w-4"
                  />
                  Ich bestätige die vollständige Übernahme in den aktuell leeren
                  zentralen Mandantenstand.
                </label>
                <Button size="sm" disabled={!importConfirmed} onClick={commitImport}>
                  Altprotokoll jetzt zentral übernehmen
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mt-3 space-y-3 rounded-md border p-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold">Zentrale Rollout-Freigabe</p>
            <p className={rolloutActive ? "text-emerald-700" : "text-muted-foreground"}>
              {rolloutActive
                ? `Aktiv für Entscheidung ${protocol.rolloutAuthorization!.decisionVersion} und Zeitraumrevision ${protocol.rolloutAuthorization!.periodRevision}`
                : "Nicht aktiv"}
            </p>
          </div>
          {rolloutActive ? (
            <Button
              size="sm"
              variant="destructive"
              disabled={!canAuthorizeRollout || state !== "ready"}
              onClick={() => changeRolloutAuthorization("revoke")}
            >
              Freigabe entziehen
            </Button>
          ) : null}
        </div>
        {!rolloutActive && canAuthorizeRollout ? (
          <div className="space-y-2">
            <label className="flex items-start gap-2 font-medium">
              <input
                type="checkbox"
                checked={rolloutConfirmed}
                onChange={(event) => setRolloutConfirmed(event.target.checked)}
                className="mt-0.5 h-4 w-4"
              />
              Ich bestätige die explizite zentrale Freigabe des aktuellen
              Go-Pilotstands. Der Deployment-Schalter wird dadurch nicht automatisch
              verändert.
            </label>
            <Button
              size="sm"
              disabled={!rolloutEligible || !rolloutConfirmed}
              onClick={() => changeRolloutAuthorization("activate")}
            >
              Aktuellen Go-Stand freigeben
            </Button>
            {!rolloutEligible ? (
              <p className="text-amber-700">
                Erforderlich sind ein aktiver Zeitraum und eine aktuelle Go-Entscheidung
                mit technischer Go-Bewertung.
              </p>
            ) : null}
          </div>
        ) : null}
        {!canAuthorizeRollout ? (
          <p className="text-muted-foreground">
            Nur Administratoren dürfen die zentrale Rollout-Freigabe aktivieren oder
            entziehen.
          </p>
        ) : null}
        {protocol.rolloutEvents.length ? (
          <div className="space-y-1 border-t pt-2 text-muted-foreground">
            <p className="font-medium text-foreground">Freigabehistorie</p>
            {protocol.rolloutEvents.slice(-5).reverse().map((event) => (
              <p key={event.version}>
                Version {event.version}: {event.action === "activated" ? "aktiviert" : "entzogen"}{" "}
                ({event.reason.replace(/_/g, " ")}) am{" "}
                {new Date(event.occurredAt).toLocaleString("de-DE")}
              </p>
            ))}
          </div>
        ) : null}
      </div>

      {protocol.importReceipt ? (
        <div className="mt-3 space-y-2 rounded-md border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">Zentraler Importbeleg</p>
            <Button size="sm" variant="outline" onClick={downloadImportReceipt}>
              <Download className="mr-2 h-4 w-4" />
              Importbeleg herunterladen
            </Button>
          </div>
          <p>
            Beleg {protocol.importReceipt.receiptId}; importiert am{" "}
            {new Date(protocol.importReceipt.importedAt).toLocaleString("de-DE")}. Quelle:{" "}
            Revision {protocol.importReceipt.sourceRevision}, Zeitraumrevision{" "}
            {protocol.importReceipt.sourcePeriodRevision},{" "}
            {protocol.importReceipt.sourceDecisionCount} Entscheidung(en).
          </p>
          <p className="break-all font-mono">
            SHA-256: {protocol.importReceipt.sourceHash}
          </p>
          <p className="text-emerald-800">
            Der authentifizierte Importakteur wurde serverseitig protokolliert; seine
            Benutzer-ID ist nicht Bestandteil dieses datensparsamen Belegs.
          </p>
          {importArchive?.expectedSourceHash === protocol.importReceipt.sourceHash ? (
            <p className="font-medium text-emerald-800">
              Lokal gegen den archivierten Altstand verifiziert am{" "}
              {new Date(importArchive.verifiedAt).toLocaleString("de-DE")}.
            </p>
          ) : null}
        </div>
      ) : null}

      {state === "integrity_error" ? (
        <div className="mt-3 rounded-md border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-900">
          Der zentrale Importbeleg stimmt nicht mit der lokal gesicherten Quelle
          überein. Der Altstand wurde nicht verworfen. Schreiben bleibt bis zur
          kontrollierten Klärung gesperrt.
        </div>
      ) : null}

      {message ? <p className="mt-3 text-xs font-medium">{message}</p> : null}

      {protocol.decisions.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">Version</th>
                <th className="py-2 pr-3">Zeitpunkt</th>
                <th className="py-2 pr-3">Verantwortlich</th>
                <th className="py-2 pr-3">Entscheidung</th>
                <th className="py-2">Bewertung / Datenbasis</th>
              </tr>
            </thead>
            <tbody>
              {[...protocol.decisions].reverse().map((record) => (
                <tr key={record.version} className="border-b last:border-0">
                  <td className="py-2 pr-3">v{record.version}</td>
                  <td className="py-2 pr-3">{formatTimestamp(record.decidedAt)}</td>
                  <td className="py-2 pr-3">{record.decidedBy}</td>
                  <td className="py-2 pr-3 font-medium">
                    {decisionLabels[record.decision]}
                  </td>
                  <td className="py-2">
                    {readinessLabels[record.assessedStatus]} · {record.sample.loadAttempts}
                    {" / "}{record.sample.writeAttempts}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-3 text-xs text-muted-foreground">
          Noch keine Freigabeentscheidung protokolliert.
        </p>
      )}

      <Button className="mt-3" size="sm" variant="subtle" onClick={download}>
        <Download className="mr-2 h-4 w-4" />
        Freigabeprotokoll herunterladen
      </Button>
      {state === "offline" || state === "conflict" ? (
        <Button className="ml-2 mt-3" size="sm" variant="outline" onClick={onReload}>
          Zentrales Protokoll neu laden
        </Button>
      ) : null}
      <p className="mt-2 text-xs text-muted-foreground">
        Das Freigabeprotokoll enthält den eingetragenen Namen der verantwortlichen
        Person, jedoch keine Angebots-, Kunden- oder Freitextdaten.
      </p>
    </details>
  );
}

export default function QuotePipelineServerStatus({
  enabled,
  serverRequested,
  pilotAllowed,
  state,
  unmappedCount,
  missingCount,
  diagnostics,
  pilotProtocol,
  pilotProtocolState,
  pilotImportArchive,
  canManagePilotProtocol,
  canAuthorizePilotRollout,
  onReload,
  onClearDiagnostics,
  onReloadPilotProtocol,
  onSavePilotPeriod,
  onSavePilotDecision,
  onPreviewPilotImport,
  onImportPilotProtocol,
  onActivatePilotRollout,
  onRevokePilotRollout,
}: Props) {
  if (!enabled) {
    if (!serverRequested || pilotAllowed) return null;
    return (
      <div className="flex gap-2 rounded-md border border-slate-300 bg-slate-50 p-4 text-sm text-slate-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="font-medium">Serverpilot nicht freigegeben</p>
          <p>
            Dieser Benutzer arbeitet weiterhin im lokalen Standardmodus. Es
            werden keine Pipeline-Serverzugriffe ausgeführt.
          </p>
        </div>
      </div>
    );
  }

  if (state === "ready") {
    return (
      <div className="space-y-3">
        <div className="flex gap-2 rounded-md border border-emerald-300 bg-emerald-50 p-4 text-sm text-emerald-950">
          <Server className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">Gemeinsame Serverdaten aktiv</p>
            <p>
              Pipeline und Kapazität werden revisionsgeschützt auf dem Server
              gelesen und gespeichert.
            </p>
          </div>
        </div>
        <PilotDiagnostics
          diagnostics={diagnostics}
          onClear={onClearDiagnostics}
        />
        <PilotGovernance
          diagnostics={diagnostics}
          protocol={pilotProtocol}
          importArchive={pilotImportArchive}
          state={pilotProtocolState}
          canManage={canManagePilotProtocol}
          canAuthorizeRollout={canAuthorizePilotRollout}
          onReload={onReloadPilotProtocol}
          onSavePeriod={onSavePilotPeriod}
          onSaveDecision={onSavePilotDecision}
          onPreviewImport={onPreviewPilotImport}
          onImportProtocol={onImportPilotProtocol}
          onActivateRollout={onActivatePilotRollout}
          onRevokeRollout={onRevokePilotRollout}
        />
      </div>
    );
  }

  const loading = state === "loading";
  const conflict = state === "conflict";
  const mappingError = state === "mapping_error";
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 rounded-md border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex gap-2">
          {loading ? (
            <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
          ) : conflict ? (
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
          ) : mappingError ? (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <div>
            <p className="font-medium">
              {loading
                ? "Serverdaten werden geladen"
                : conflict
                  ? "Änderungskonflikt erkannt"
                  : mappingError
                    ? "Serverzuordnung unvollständig"
                    : "Server nicht erreichbar"}
            </p>
            <p>
              {loading
                ? "Die Bearbeitung wird nach dem sicheren Abgleich freigegeben."
                : conflict
                  ? "Eine neuere Änderung liegt auf dem Server. Laden Sie den aktuellen Stand neu."
                  : mappingError
                    ? `${unmappedCount} lokale Angebote sind nicht zugeordnet, ${missingCount} zugeordnete Serverangebote fehlen. Korrigieren Sie zuerst die Migration.`
                    : "Die Serverbearbeitung ist gesperrt; lokale Daten wurden nicht überschrieben."}
            </p>
          </div>
        </div>
        {!loading ? (
          <Button size="sm" variant="outline" onClick={onReload}>
            Serverdaten neu laden
          </Button>
        ) : null}
      </div>
      <PilotDiagnostics
        diagnostics={diagnostics}
        onClear={onClearDiagnostics}
      />
      <PilotGovernance
        diagnostics={diagnostics}
        protocol={pilotProtocol}
        importArchive={pilotImportArchive}
        state={pilotProtocolState}
        canManage={canManagePilotProtocol}
        canAuthorizeRollout={canAuthorizePilotRollout}
        onReload={onReloadPilotProtocol}
        onSavePeriod={onSavePilotPeriod}
        onSaveDecision={onSavePilotDecision}
        onPreviewImport={onPreviewPilotImport}
        onImportProtocol={onImportPilotProtocol}
        onActivateRollout={onActivatePilotRollout}
        onRevokeRollout={onRevokePilotRollout}
      />
    </div>
  );
}
