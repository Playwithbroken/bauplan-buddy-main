import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type {
  GoodsReceipt,
  PurchaseOrder,
  SupplierInvoice,
} from "@/domain/operations";
import {
  buildProcurementMigrationSource,
  PROCUREMENT_MIGRATION_CONFIRMATION,
  PROCUREMENT_ROLLOUT_AUTHORIZE_CONFIRMATION,
  PROCUREMENT_ROLLOUT_REVOKE_CONFIRMATION,
  PROCUREMENT_WRITE_AUTHORIZE_CONFIRMATION,
  PROCUREMENT_WRITE_REVOKE_CONFIRMATION,
  type ProcurementMigrationSource,
} from "@/domain/procurementMigration";
import { buildProcurementMigrationRehearsal } from "@/domain/procurementMigrationRehearsal";
import {
  readProcurementRuntimeMode,
  resolveProcurementRuntimeMode,
  saveProcurementRuntimeMode,
  type ProcurementRuntimeMode,
} from "@/domain/procurementRuntime";
import type {
  ProcurementImportReceiptRecord,
  ProcurementMigrationPreview,
  ProcurementMigrationVerification,
  ProcurementOverviewRecord,
  ProcurementRolloutStatus,
} from "@/services/api/procurement.api";
import { getEnvVar } from "@/utils/env";

type Props = {
  currentUserRole: "Admin" | "Projektleitung" | "Team";
  purchaseOrders: PurchaseOrder[];
  goodsReceipts: GoodsReceipt[];
  supplierInvoices: SupplierInvoice[];
  onRuntimeChange?: (
    mode: ProcurementRuntimeMode,
    overview: ProcurementOverviewRecord | null,
  ) => void;
};

const migrationPilotEnabled = () =>
  getEnvVar("VITE_PROCUREMENT_MIGRATION_PILOT") === "true";
const procurementServerRequired = () =>
  getEnvVar("VITE_PROCUREMENT_SERVER_REQUIRED") === "true";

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

const errorMessage = (error: unknown) => {
  if (!(error instanceof Error)) return "Der Server konnte nicht erreicht werden.";
  if (error.message.includes("401") || error.message.includes("Bearer")) {
    return "Für die Serverprüfung ist eine gültige Anmeldung erforderlich.";
  }
  if (error.message.includes("403") || error.message.includes("permission")) {
    return "Nur ein zentral angemeldeter Administrator darf diese Migration ausführen.";
  }
  if (error.message.includes("409") || error.message.includes("conflict")) {
    return "Der Serverstand hat sich geändert. Bitte eine neue Vorschau erstellen.";
  }
  return "Die Serverprüfung ist fehlgeschlagen. Lokale Daten wurden nicht verändert.";
};

export default function ProcurementMigrationPilot({
  currentUserRole,
  purchaseOrders,
  goodsReceipts,
  supplierInvoices,
  onRuntimeChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [source, setSource] = useState<ProcurementMigrationSource | null>(null);
  const [preview, setPreview] = useState<ProcurementMigrationPreview | null>(null);
  const [receipt, setReceipt] = useState<ProcurementImportReceiptRecord | null>(null);
  const [verification, setVerification] = useState<ProcurementMigrationVerification | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [rolloutConfirmation, setRolloutConfirmation] = useState("");
  const [writeConfirmation, setWriteConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rolloutStatus, setRolloutStatus] = useState<ProcurementRolloutStatus | null>(null);
  const [runtimeMode, setRuntimeMode] = useState<ProcurementRuntimeMode>(() =>
    typeof window === "undefined" ? "local" : readProcurementRuntimeMode(window.localStorage),
  );

  const selectRuntimeMode = useCallback((
    mode: ProcurementRuntimeMode,
    overview: ProcurementOverviewRecord | null,
  ) => {
    setRuntimeMode(mode);
    if (typeof window !== "undefined") {
      saveProcurementRuntimeMode(window.localStorage, mode);
    }
    onRuntimeChange?.(mode, overview);
  }, [onRuntimeChange]);

  const loadServerReadView = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      const status = await procurementApi.getMigrationRolloutStatus({ retries: 0 });
      setRolloutStatus(status);
      const resolvedMode = resolveProcurementRuntimeMode(
        "server-readonly",
        status.active,
        Boolean(status.writeAccess?.active),
      );
      if (resolvedMode === "local") {
        selectRuntimeMode("local", null);
        setError("Die zentrale Pilotfreigabe ist nicht aktiv. Es werden lokale Daten angezeigt.");
        return;
      }
      if (resolvedMode === "server-readonly" && !status.sourceExportedAt) {
        selectRuntimeMode("local", null);
        setError("Der Import besitzt noch keinen prüfbaren Quellzeitpunkt. Servermodus bleibt gesperrt.");
        return;
      }
      if (resolvedMode === "server-readonly") {
        const currentSource = buildProcurementMigrationSource(
          purchaseOrders,
          goodsReceipts,
          supplierInvoices,
          status.sourceExportedAt!,
        );
        const currentVerification = await procurementApi.verifyMigration(currentSource);
        setVerification(currentVerification);
        setReceipt(currentVerification.receipt);
        setSource(currentSource);
        if (!currentVerification.verified) {
          selectRuntimeMode("local", null);
          setError(
            "Lokaler und zentraler Einkaufsbestand stimmen nicht mehr exakt überein. Servermodus bleibt gesperrt.",
          );
          return;
        }
      }
      const overview = await procurementApi.getOverview({ retries: 0 });
      selectRuntimeMode(resolvedMode, overview);
    } catch (statusError) {
      console.warn("Procurement server read view unavailable", statusError);
      if (procurementServerRequired() || runtimeMode === "server-write") {
        selectRuntimeMode("server-unavailable", null);
        setError("Server nicht erreichbar. Der zentrale Schreibbetrieb ist sicher gesperrt.");
      } else {
        onRuntimeChange?.("local", null);
        setRuntimeMode("local");
        setError("Server nicht erreichbar. Sicherer Rückfall auf den lokalen Einkaufsbestand.");
      }
    } finally {
      setLoading(false);
    }
  }, [goodsReceipts, onRuntimeChange, purchaseOrders, runtimeMode, selectRuntimeMode, supplierInvoices]);

  useEffect(() => {
    if (
      migrationPilotEnabled() &&
      (procurementServerRequired() || runtimeMode === "server-readonly" || runtimeMode === "server-write")
    ) {
      void loadServerReadView();
    }
  }, [currentUserRole, loadServerReadView, runtimeMode]);

  if (!migrationPilotEnabled() || currentUserRole !== "Admin") return null;

  const recordCount = purchaseOrders.length + goodsReceipts.length + supplierInvoices.length;

  const runPreview = async () => {
    setLoading(true);
    setError(null);
    setPreview(null);
    setReceipt(null);
    setVerification(null);
    setConfirmation("");
    setRolloutConfirmation("");
    setWriteConfirmation("");
    const nextSource = buildProcurementMigrationSource(
      purchaseOrders,
      goodsReceipts,
      supplierInvoices,
    );
    setSource(nextSource);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      setPreview(await procurementApi.previewMigration(nextSource));
    } catch (previewError) {
      console.warn("Procurement migration preview unavailable", previewError);
      setError(errorMessage(previewError));
    } finally {
      setLoading(false);
    }
  };

  const downloadSource = () => {
    if (!source || !preview) return;
    downloadJson(
      {
        kind: "bauplan-procurement-migration-source",
        sourceHash: preview.sourceHash,
        source,
      },
      `einkauf-servermigration-${source.exportedAt.slice(0, 10)}.json`,
    );
  };

  const downloadRehearsal = () => {
    if (recordCount === 0) return;
    const localSource = buildProcurementMigrationSource(
      purchaseOrders,
      goodsReceipts,
      supplierInvoices,
    );
    const fixture = buildProcurementMigrationRehearsal(localSource);
    downloadJson(
      fixture,
      `einkauf-pilotkopie-anonymisiert-${fixture.generatedAt.slice(0, 10)}.json`,
    );
  };

  const commitImport = async () => {
    if (
      !source ||
      !preview?.importable ||
      confirmation !== PROCUREMENT_MIGRATION_CONFIRMATION
    ) return;

    const currentSource = buildProcurementMigrationSource(
      purchaseOrders,
      goodsReceipts,
      supplierInvoices,
      source.exportedAt,
    );
    if (JSON.stringify(currentSource) !== JSON.stringify(source)) {
      setSource(null);
      setPreview(null);
      setConfirmation("");
      setError(
        "Der lokale Einkaufsstand hat sich seit der Vorschau geändert. Bitte erneut prüfen.",
      );
      return;
    }

    setImporting(true);
    setError(null);
    downloadSource();
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      const nextReceipt = await procurementApi.importMigration(source, preview.sourceHash);
      setReceipt(nextReceipt);
      setConfirmation("");
      try {
        const nextVerification = await procurementApi.verifyMigration(source);
        setVerification(nextVerification);
        if (!nextVerification.verified) {
          setError("Der Import wurde gespeichert, aber die Nachprüfung meldet Abweichungen.");
        }
      } catch (verificationError) {
        console.warn("Procurement migration verification failed", verificationError);
        setError("Der Import wurde gespeichert, aber die automatische Nachprüfung ist fehlgeschlagen.");
      }
    } catch (importError) {
      console.warn("Procurement migration import failed", importError);
      setError(errorMessage(importError));
    } finally {
      setImporting(false);
    }
  };

  const runVerification = async () => {
    if (!source || !receipt) return;
    setImporting(true);
    setError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      const nextVerification = await procurementApi.verifyMigration(source);
      setVerification(nextVerification);
      if (!nextVerification.verified) {
        setError("Die Serverabnahme meldet fehlende oder unerwartete Importdatensätze.");
      }
    } catch (verificationError) {
      console.warn("Procurement migration verification failed", verificationError);
      setError("Die Serverabnahme konnte nicht abgeschlossen werden. Lokale Daten bleiben erhalten.");
    } finally {
      setImporting(false);
    }
  };

  const runRolloutAction = async (action: "authorize" | "revoke") => {
    if (!source || !receipt || !verification?.verified) return;
    const expectedConfirmation = action === "authorize"
      ? PROCUREMENT_ROLLOUT_AUTHORIZE_CONFIRMATION
      : PROCUREMENT_ROLLOUT_REVOKE_CONFIRMATION;
    if (rolloutConfirmation !== expectedConfirmation) return;
    setImporting(true);
    setError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      const nextReceipt = action === "authorize"
        ? await procurementApi.authorizeMigrationRollout(source, receipt.rolloutRevision)
        : await procurementApi.revokeMigrationRollout(receipt.rolloutRevision);
      setReceipt(nextReceipt);
      setVerification(await procurementApi.verifyMigration(source));
      const nextStatus = await procurementApi.getMigrationRolloutStatus({ retries: 0 });
      setRolloutStatus(nextStatus);
      if (action === "revoke") selectRuntimeMode("local", null);
      setRolloutConfirmation("");
    } catch (rolloutError) {
      console.warn("Procurement rollout action failed", rolloutError);
      setError(
        action === "authorize"
          ? "Die Serverfreigabe wurde nicht erteilt. Bitte Nachprüfung und Revision erneut laden."
          : "Der Rückfallstatus konnte nicht gespeichert werden. Bitte Revision erneut laden.",
      );
    } finally {
      setImporting(false);
    }
  };

  const rolloutActive = Boolean(verification?.rollout?.active ?? rolloutStatus?.active);
  const writeActive = Boolean(rolloutStatus?.writeAccess?.active);

  const runWriteAccessAction = async (action: "authorize" | "revoke") => {
    if (!source || !receipt || !verification?.verified || !rolloutActive) return;
    const expected = action === "authorize"
      ? PROCUREMENT_WRITE_AUTHORIZE_CONFIRMATION
      : PROCUREMENT_WRITE_REVOKE_CONFIRMATION;
    if (writeConfirmation !== expected) return;
    setImporting(true);
    setError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      const revision = rolloutStatus?.writeAccess?.revision ?? receipt.writeRevision;
      const nextReceipt = action === "authorize"
        ? await procurementApi.authorizeServerWrites(source, revision)
        : await procurementApi.revokeServerWrites(revision);
      setReceipt(nextReceipt);
      setRolloutStatus(await procurementApi.getMigrationRolloutStatus({ retries: 0 }));
      const overview = await procurementApi.getOverview({ retries: 0 });
      selectRuntimeMode(action === "authorize" ? "server-write" : "server-readonly", overview);
      setWriteConfirmation("");
    } catch (writeError) {
      console.warn("Procurement write rollout action failed", writeError);
      setError(
        action === "authorize"
          ? "Die zentrale Schreibfreigabe wurde nicht erteilt. Parität und Revision erneut prüfen."
          : "Die zentrale Schreibsperre konnte nicht gespeichert werden. Revision erneut laden.",
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <CloudUpload className="mr-2 h-4 w-4" />
          {runtimeMode === "server-write"
            ? "Serverbetrieb aktiv"
            : runtimeMode === "server-readonly"
              ? "Serverbestand aktiv"
              : "Servermigration prüfen"}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Lokalen Einkauf sicher auf den Server übertragen</DialogTitle>
          <DialogDescription>
            Die Vorschau ist rein lesend. Eine Übertragung ist nur in einen leeren
            Firmenmandanten und nach einer zweiten ausdrücklichen Bestätigung möglich.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Bestellungen</p>
            <p className="text-xl font-semibold">{purchaseOrders.length}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Wareneingänge</p>
            <p className="text-xl font-semibold">{goodsReceipts.length}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-xs text-muted-foreground">Eingangsrechnungen</p>
            <p className="text-xl font-semibold">{supplierInvoices.length}</p>
          </div>
        </div>

        <div className="rounded-md border bg-muted/30 p-4 text-sm">
          <div className="flex gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
            <p>
              Die lokale Datenquelle wird weder bei der Vorschau noch beim Import
              verändert. Vor dem Import wird das exakt geprüfte Paket heruntergeladen.
              Für technische Probeläufe steht zusätzlich eine anonymisierte Kopie ohne
              Namen, Adressen, Freitexte, interne IDs oder echte Belegnummern bereit.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 rounded-md border p-4 text-sm">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Server und Beziehungen werden geprüft…
          </div>
        ) : null}

        {error ? (
          <div className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {preview ? (
          <div className="space-y-4 rounded-md border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-medium">Ergebnis der Serverprüfung</p>
                <p className="text-xs text-muted-foreground">
                  SHA-256 {preview.sourceHash.slice(0, 16)}…
                </p>
              </div>
              <Badge variant={preview.importable ? "success" : "destructive"}>
                {preview.importable ? "Import möglich" : "Import gesperrt"}
              </Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border p-3 text-sm">
                <p className="font-medium">Serverziel</p>
                <p className="text-muted-foreground">
                  {preview.target.empty
                    ? "Leer und für den Erstimport geeignet"
                    : `${preview.target.purchaseOrders} Bestellung(en), ${preview.target.goodsReceipts} Wareneingang/-gänge und ${preview.target.supplierInvoices} Rechnung(en) vorhanden`}
                </p>
              </div>
              <div className="rounded-md border p-3 text-sm">
                <p className="font-medium">Projektbeziehungen</p>
                <p className="text-muted-foreground">
                  {preview.missingProjectIds.length === 0
                    ? "Alle referenzierten Projekte sind zentral vorhanden"
                    : `${preview.missingProjectIds.length} Projekt(e) fehlen auf dem Server`}
                </p>
              </div>
            </div>

            {preview.missingProjectIds.length > 0 ? (
              <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
                <p className="font-medium">Fehlende Projekte</p>
                <p className="mt-1 break-words">{preview.missingProjectIds.join(", ")}</p>
              </div>
            ) : null}

            {preview.importable && !receipt ? (
              <label className="block space-y-2 text-sm font-medium">
                Zur endgültigen Übertragung exakt eingeben:
                <code className="block rounded bg-muted px-2 py-1 text-xs">
                  {PROCUREMENT_MIGRATION_CONFIRMATION}
                </code>
                <Input
                  aria-label="Bestätigung für Einkaufsmigration"
                  autoComplete="off"
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                />
              </label>
            ) : null}
          </div>
        ) : null}

        {receipt ? (
          <div className={`flex gap-2 rounded-md border p-4 text-sm ${verification?.verified ? "border-emerald-300 bg-emerald-50 text-emerald-950" : "border-amber-300 bg-amber-50 text-amber-950"}`}>
            {verification?.verified
              ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
            <div>
              <p className="font-medium">
                {verification?.verified
                  ? "Serverimport vollständig nachgeprüft"
                  : "Serverimport gespeichert – Nachprüfung offen"}
              </p>
              <p>
                {receipt.purchaseOrderCount} Bestellung(en), {receipt.goodsReceiptCount}{" "}
                Wareneingang/-gänge und {receipt.supplierInvoiceCount} Rechnung(en).
              </p>
              <p className="text-xs">Quittung {receipt.id}</p>
              {verification ? (
                <p className="text-xs">
                  Hash {verification.sourceHashMatches ? "bestätigt" : "abweichend"},
                  Zähler {verification.receiptCountsMatch ? "bestätigt" : "abweichend"}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {receipt && verification?.verified ? (
          <div className={`space-y-3 rounded-md border p-4 text-sm ${rolloutActive ? "border-blue-300 bg-blue-50 text-blue-950" : "border-slate-300 bg-slate-50 text-slate-950"}`}>
            <div className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">
                  {rolloutActive ? "Serverbetrieb als Pilot freigegeben" : "Serverbetrieb nicht freigegeben"}
                </p>
                <p>
                  Diese Entscheidung wird zentral protokolliert. Sie schaltet diese
                  Desktop-Version nicht automatisch um und löscht beim Widerruf keine Daten.
                </p>
              </div>
            </div>
            <label className="block space-y-2 font-medium">
              Zur {rolloutActive ? "Rückkehr zum lokalen Betrieb" : "Pilotfreigabe"} exakt eingeben:
              <code className="block rounded bg-white/70 px-2 py-1 text-xs">
                {rolloutActive
                  ? PROCUREMENT_ROLLOUT_REVOKE_CONFIRMATION
                  : PROCUREMENT_ROLLOUT_AUTHORIZE_CONFIRMATION}
              </code>
              <Input
                aria-label="Bestätigung für Einkaufs-Serverfreigabe"
                autoComplete="off"
                value={rolloutConfirmation}
                onChange={(event) => setRolloutConfirmation(event.target.value)}
              />
            </label>
            <Button
              variant={rolloutActive ? "destructive" : "default"}
              disabled={
                importing ||
                rolloutConfirmation !== (rolloutActive
                  ? PROCUREMENT_ROLLOUT_REVOKE_CONFIRMATION
                  : PROCUREMENT_ROLLOUT_AUTHORIZE_CONFIRMATION)
              }
              onClick={() => void runRolloutAction(rolloutActive ? "revoke" : "authorize")}
            >
              {rolloutActive ? "Pilotfreigabe widerrufen" : "Pilotfreigabe dokumentieren"}
            </Button>
          </div>
        ) : null}

        {rolloutActive ? (
          <div className="space-y-3 rounded-md border border-blue-300 bg-blue-50 p-4 text-sm text-blue-950">
            <div>
              <p className="font-medium">Datenquelle auf diesem Gerät</p>
              <p>
                Der Serverbestand kann zunächst nur gelesen werden. Änderungen bleiben
                gesperrt, bis der Schreibbetrieb separat abgenommen wurde.
              </p>
            </div>
            {rolloutStatus ? (
              <p className="text-xs">
                Zentral: {rolloutStatus.counts.purchaseOrders} Bestellung(en),{" "}
                {rolloutStatus.counts.goodsReceipts} Wareneingang/-gänge und{" "}
                {rolloutStatus.counts.supplierInvoices} Rechnung(en) · Revision {rolloutStatus.revision}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={loading || runtimeMode === "server-readonly"}
                onClick={() => void loadServerReadView()}
              >
                Serverbestand schreibgeschützt anzeigen
              </Button>
              <Button
                variant="outline"
                disabled={loading || runtimeMode === "local" || writeActive}
                onClick={() => selectRuntimeMode("local", null)}
              >
                Zurück zu lokalen Daten
              </Button>
            </div>
          </div>
        ) : null}

        {rolloutActive && verification?.verified ? (
          <div className={`space-y-3 rounded-md border p-4 text-sm ${writeActive ? "border-rose-300 bg-rose-50 text-rose-950" : "border-amber-300 bg-amber-50 text-amber-950"}`}>
            <div>
              <p className="font-medium">
                {writeActive ? "Zentrale Schreibphase freigegeben" : "Zentrale Schreibphase gesperrt"}
              </p>
              <p>
                Diese zweite Freigabe steuert alle Servermutationen. Rollen- und
                Revisionsprüfungen bleiben zusätzlich verpflichtend; Widerruf löscht nichts.
              </p>
            </div>
            <label className="block space-y-2 font-medium">
              Zur {writeActive ? "sofortigen Schreibsperre" : "Freigabe der Schreibphase"} exakt eingeben:
              <code className="block rounded bg-white/70 px-2 py-1 text-xs">
                {writeActive
                  ? PROCUREMENT_WRITE_REVOKE_CONFIRMATION
                  : PROCUREMENT_WRITE_AUTHORIZE_CONFIRMATION}
              </code>
              <Input
                aria-label="Bestätigung für Einkaufs-Serverschreibzugriffe"
                autoComplete="off"
                value={writeConfirmation}
                onChange={(event) => setWriteConfirmation(event.target.value)}
              />
            </label>
            <Button
              variant={writeActive ? "destructive" : "default"}
              disabled={
                importing ||
                writeConfirmation !== (writeActive
                  ? PROCUREMENT_WRITE_REVOKE_CONFIRMATION
                  : PROCUREMENT_WRITE_AUTHORIZE_CONFIRMATION)
              }
              onClick={() => void runWriteAccessAction(writeActive ? "revoke" : "authorize")}
            >
              {writeActive ? "Serverschreiben sofort sperren" : "Serverschreibphase freigeben"}
            </Button>
          </div>
        ) : null}

        <DialogFooter className="gap-2 sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={loading || importing}
              onClick={() => void loadServerReadView()}
            >
              <Database className="mr-2 h-4 w-4" />
              Serverstatus prüfen
            </Button>
            <Button
              variant="outline"
              disabled={recordCount === 0 || loading || importing}
              onClick={downloadRehearsal}
            >
              <Download className="mr-2 h-4 w-4" />
              Anonymisierte Pilotkopie
            </Button>
            <Button
              variant="outline"
              disabled={loading || importing || recordCount === 0 || Boolean(receipt)}
              onClick={() => void runPreview()}
            >
              {loading ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Database className="mr-2 h-4 w-4" />}
              Vorschau erstellen
            </Button>
            {preview ? (
              <Button variant="ghost" disabled={!source} onClick={downloadSource}>
                <Download className="mr-2 h-4 w-4" />
                Prüfpaket sichern
              </Button>
            ) : null}
            {receipt && !verification?.verified ? (
              <Button variant="outline" disabled={importing} onClick={() => void runVerification()}>
                <ShieldCheck className="mr-2 h-4 w-4" />
                Import nachprüfen
              </Button>
            ) : null}
          </div>
          <Button
            disabled={
              importing ||
              !preview?.importable ||
              Boolean(receipt) ||
              confirmation !== PROCUREMENT_MIGRATION_CONFIRMATION
            }
            onClick={() => void commitImport()}
          >
            {importing ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <CloudUpload className="mr-2 h-4 w-4" />}
            Jetzt einmalig übertragen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
