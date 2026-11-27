import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import type { ProcurementSupplierInvoiceHistory } from "@/services/api/procurement.api";

type Props = { invoiceId: string; label: string; onClose: () => void };
const actionLabels = {
  SUPPLIER_INVOICE_CREATED: "Rechnung erfasst",
  SUPPLIER_INVOICE_ORIGINAL_STORED: "Originalbeleg unveränderbar gesichert",
  SUPPLIER_INVOICE_DIRECT_PROJECT_CHANGED: "Bauvorhaben korrigiert",
  SUPPLIER_INVOICE_APPROVED: "Rechnung freigegeben",
  SUPPLIER_INVOICE_REJECTED: "Rechnung abgelehnt",
  SUPPLIER_INVOICE_PAID: "Rechnung als bezahlt markiert",
  SUPPLIER_INVOICE_PRICE_CLARIFICATION: "Preisklärung dokumentiert",
};
const valueLabels: Record<string, string> = {
  PENDING_REVIEW: "Zur Prüfung", APPROVED: "Freigegeben", REJECTED: "Abgelehnt", PAID: "Bezahlt",
  MATCHED: "Passend", REVIEW_REQUIRED: "Preisprüfung erforderlich", BLOCKED: "Gesperrt",
};
const labelValue = (value: string | null) => value === null ? "Nicht dokumentiert" : valueLabels[value] ?? value;
const occurredAt = (value: string) => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("de-DE") : "Zeitpunkt nicht verfügbar";

export default function ServerInvoiceHistoryDialog(props: Props) {
  // Keep a previous invoice's entries out of the new invoice's first render.
  return <InvoiceHistoryContent key={props.invoiceId} {...props} />;
}

function InvoiceHistoryContent({ invoiceId, label, onClose }: Props) {
  const [entries, setEntries] = useState<ProcurementSupplierInvoiceHistory["entries"]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const requestId = useRef(0);
  const inFlight = useRef(false);
  const loadPage = useCallback(async (cursor?: string) => {
    if (inFlight.current) return;
    const currentRequest = ++requestId.current;
    inFlight.current = true; setLoading(true); setError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      if (currentRequest !== requestId.current) return;
      const page = await procurementApi.getSupplierInvoiceHistory(invoiceId, cursor);
      if (currentRequest !== requestId.current) return;
      setEntries((previous) => cursor ? [...previous, ...page.entries.filter((entry) => !previous.some((old) => old.id === entry.id))] : page.entries);
      setNextCursor(page.nextCursor); setLoaded(true);
    } catch {
      if (currentRequest === requestId.current) setError({ message: "Rechnungshistorie konnte nicht geladen werden. Bereits angezeigte Einträge bleiben erhalten." });
    } finally {
      if (currentRequest === requestId.current) { inFlight.current = false; setLoading(false); }
    }
  }, [invoiceId]);
  useEffect(() => {
    void loadPage();
    return () => { requestId.current += 1; inFlight.current = false; };
  }, [loadPage]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  return <DocumentDialog open onOpenChange={open => { if (!open) onClose(); }}
    title={`Rechnungshistorie · ${label}`} summary="Nur lesender Verlauf."
    description="Neueste Ereignisse zuerst. Die Ansicht ist nur lesend und zeigt ausschließlich freigegebene Auditfelder."
    dirty={false} cancelLabel="Schließen"
    footer={error || nextCursor ? <Button type="button" variant="outline" disabled={loading} onClick={() => void loadPage(nextCursor ?? undefined)}>{error ? "Historie erneut laden" : "Ältere Einträge laden"}</Button> : null}>
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
      {loading ? <p role="status">Rechnungshistorie wird geladen…</p> : null}
      <ol aria-label="Dokumentierter Rechnungsverlauf" aria-busy={loading} className="min-w-0 space-y-3">{entries.map((entry) => <li key={entry.id} className="min-w-0 space-y-2 rounded-lg border p-4">
        <p className="font-medium">{actionLabels[entry.action]}</p>
        <p>{occurredAt(entry.occurredAt)} · {entry.actorName || `Bearbeiter-ID: ${entry.actorId}`} · {entry.actorRole}</p>
        {entry.priceClarificationStatus && <p>{entry.priceClarificationStatus === 'OPEN' ? 'Klärung offen' : 'Klärung abgeschlossen'}{entry.position ? ` · ${entry.position}` : ''}</p>}
        {entry.fromStatus || entry.toStatus ? <p>Status: {labelValue(entry.fromStatus)} → {labelValue(entry.toStatus)}</p> : null}
        {entry.previousVersion !== null || entry.version !== null ? <p>Belegrevision: {entry.previousVersion ?? "nicht dokumentiert"} → {entry.version ?? "nicht dokumentiert"}</p> : null}
        {entry.savedMatchStatus || entry.currentMatchStatus ? <p>Prüfstatus: {labelValue(entry.savedMatchStatus)} → {labelValue(entry.currentMatchStatus)}</p> : null}
        {entry.orderVersion !== null ? <p>Geprüfte Bestellrevision: {entry.orderVersion}</p> : null}
        {entry.priceDeviationOverride === true ? <p>Admin-Entscheidung zur Preisabweichung: Ja</p> : null}
        {entry.previousProject && <p>Bisher: {entry.previousProject.number} · {entry.previousProject.name}</p>}
        {entry.project && <p>Neu: {entry.project.number} · {entry.project.name}</p>}
        {entry.reason !== null ? <p className="whitespace-pre-wrap">{entry.priceClarificationStatus ? 'Vermerk' : 'Begründung'}: {entry.reason}</p> : null}
        {entry.originalFileName ? <p className="whitespace-pre-wrap">Original: {entry.originalFileName} · {entry.originalByteSize ?? "?"} Byte</p> : null}
        {entry.originalSha256 ? <p className="break-all text-xs text-muted-foreground">SHA-256: {entry.originalSha256}</p> : null}
      </li>)}</ol>
      {loaded && !entries.length ? <p className="text-sm text-muted-foreground">Keine Einzelereignisse dokumentiert. Importierte Altbelege können ohne eigene Rechnungshistorie vorliegen.</p> : null}
    </div>
  </DocumentDialog>;
}
