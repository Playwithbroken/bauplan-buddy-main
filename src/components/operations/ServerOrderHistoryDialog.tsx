import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import type { ProcurementPurchaseOrderHistory } from "@/services/api/procurement.api";
type Props = { orderId: string; label: string; onClose: () => void };
const actionLabels = { ORDER_CREATED: "Bestellanforderung angelegt", ORDER_APPROVED: "Bestellung freigegeben", ORDER_REJECTED: "Bestellanforderung abgelehnt", ORDER_CANCELLED: "Bestellung storniert", ORDER_EXPECTED_DATE_CHANGED: "Liefertermin geändert", ORDER_COMMERCIAL_AMENDED: "Mengen und Preise geändert", ORDER_FOLLOW_UP_CREATED: "Nachbestellung angelegt", ORDER_DISPATCHED: "Bestellrevision versendet", ORDER_EMAIL_QUEUED: "E-Mail-Versand beauftragt", ORDER_EMAIL_SENT: "E-Mail-Versand bestätigt", ORDER_EMAIL_FAILED: "E-Mail-Versand fehlgeschlagen", SUPPLIER_ORDER_CONFIRMATION_RECORDED: "Lieferantenbestätigung erfasst" };
const statusLabels: Record<string, string> = { DRAFT: "Entwurf", PENDING_APPROVAL: "Zur Freigabe", APPROVED: "Freigegeben", REJECTED: "Abgelehnt", ORDERED: "Bestellt", PARTIALLY_RECEIVED: "Teilweise geliefert", RECEIVED: "Vollständig geliefert", CANCELLED: "Storniert" };
const channelLabels: Record<string, string> = { EMAIL: "E-Mail", PORTAL: "Lieferantenportal", HANDOVER: "Persönliche Übergabe", OTHER: "Anderer Weg" };
const confirmationLabels: Record<string, string> = { CONFIRMED: "Bestätigt", DEVIATION: "Abweichung", REJECTED: "Abgelehnt" };
const labelStatus = (value: string | null) => value === null ? "Nicht dokumentiert" : statusLabels[value] ?? value;
const occurredAt = (value: string) => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("de-DE") : "Zeitpunkt nicht verfügbar";

export default function ServerOrderHistoryDialog(props: Props) {
  // A changed order must not inherit the previous order's history for one render.
  return <OrderHistoryContent key={props.orderId} {...props} />;
}

function OrderHistoryContent({ orderId, label, onClose }: Props) {
  const [entries, setEntries] = useState<ProcurementPurchaseOrderHistory["entries"]>([]); const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true); const [loaded, setLoaded] = useState(false); const [error, setError] = useState<{ message: string } | null>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const requestId = useRef(0); const inFlight = useRef(false);
  const loadPage = useCallback(async (cursor?: string) => {
    if (inFlight.current) return;
    const currentRequest = ++requestId.current; inFlight.current = true; setLoading(true); setError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      if (currentRequest !== requestId.current) return;
      const page = await procurementApi.getOrderHistory(orderId, cursor);
      if (currentRequest !== requestId.current) return;
      setEntries((previous) => cursor ? [...previous, ...page.entries.filter((entry) => !previous.some((old) => old.id === entry.id))] : page.entries);
      setNextCursor(page.nextCursor); setLoaded(true);
    }
    catch { if (currentRequest === requestId.current) setError({ message: "Bestellhistorie konnte nicht geladen werden. Bereits angezeigte Einträge bleiben erhalten." }); }
    finally { if (currentRequest === requestId.current) { inFlight.current = false; setLoading(false); } }
  }, [orderId]);
  useEffect(() => { void loadPage(); return () => { requestId.current += 1; inFlight.current = false; }; }, [loadPage]);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  return <DocumentDialog open onOpenChange={open => { if (!open) onClose(); }}
    title={`Bestellhistorie · ${label}`} summary="Nur lesender Verlauf."
    description="Neueste Ereignisse zuerst. Die Ansicht ist nur lesend und zeigt ausschließlich freigegebene Auditfelder."
    dirty={false} cancelLabel="Schließen"
    footer={error || nextCursor ? <Button type="button" variant="outline" disabled={loading} onClick={() => void loadPage(nextCursor ?? undefined)}>{error ? "Historie erneut laden" : "Ältere Einträge laden"}</Button> : null}>
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
      {loading ? <p role="status">Bestellhistorie wird geladen…</p> : null}
      <ol aria-label="Dokumentierter Bestellverlauf" aria-busy={loading} className="min-w-0 space-y-3">{entries.map((entry) => <li key={entry.id} className="min-w-0 space-y-2 rounded-lg border p-4">
        <p className="font-medium">{actionLabels[entry.action]}</p>
        <p>{occurredAt(entry.occurredAt)} · Bearbeiter-ID: {entry.actorId} · {entry.actorRole}</p>
        {entry.parentOrderId ? <p>Ausgangsbestellung: {entry.parentOrderNumber ?? entry.parentOrderId}</p> : null}
        {entry.followUpOrderId ? <p>Nachbestellung: {entry.followUpOrderNumber ?? entry.followUpOrderId}</p> : null}
        {entry.dispatchId ? <p>Versand: Revision {entry.orderVersion ?? "?"} · {entry.dispatchChannel ? channelLabels[entry.dispatchChannel] ?? entry.dispatchChannel : "nicht dokumentiert"}{entry.recipient ? ` · ${entry.recipient}` : ""}</p> : null}
        {entry.deliveryStatus ? <p>Zustand: {entry.deliveryStatus}{entry.deliveryAttempt ? ` · Versuch ${entry.deliveryAttempt}` : ""}</p> : null}
        {entry.deliveryError ? <p className="whitespace-pre-wrap text-destructive">Fehler: {entry.deliveryError}</p> : null}
        {entry.providerMessageId ? <p className="text-xs text-muted-foreground">Mailserver-ID: {entry.providerMessageId}</p> : null}
        {entry.snapshotHash ? <p className="break-all text-xs text-muted-foreground">Snapshot-Prüfsumme: {entry.snapshotHash}</p> : null}
        {entry.confirmationNumber ? <p>Bestätigung {entry.confirmationNumber}: {entry.confirmationStatus ? confirmationLabels[entry.confirmationStatus] ?? entry.confirmationStatus : "nicht dokumentiert"}{entry.isCurrentRevision === false ? " · ältere Bestellrevision" : ""}</p> : null}
        {entry.fromStatus || entry.toStatus ? <p>Status: {labelStatus(entry.fromStatus)} → {labelStatus(entry.toStatus)}</p> : null}
        {entry.previousExpectedDate !== null || entry.expectedDate !== null ? <p>Liefertermin: {entry.previousExpectedDate ?? "nicht gesetzt"} → {entry.expectedDate ?? "nicht gesetzt"}</p> : null}
        {entry.previousTotalAmount !== null || entry.totalAmount !== null ? <p>Bestellwert netto: {entry.previousTotalAmount ?? "nicht dokumentiert"} → {entry.totalAmount ?? "nicht dokumentiert"}</p> : null}
        {entry.lineChanges.length ? <ul className="mt-1 list-disc pl-5">{entry.lineChanges.map((change) => <li key={change.purchaseOrderLineId!}>{change.itemName ?? change.sku ?? change.inventoryItemId}: Menge {change.previousQuantity ?? "?"} → {change.quantity ?? "?"}, Preis {change.previousUnitPrice ?? "?"} → {change.unitPrice ?? "?"}</li>)}</ul> : null}
        {entry.previousVersion !== null || entry.version !== null ? <p>Bestellrevision: {entry.previousVersion ?? "nicht dokumentiert"} → {entry.version ?? "nicht dokumentiert"}</p> : null}
        {entry.reason !== null ? <p className="whitespace-pre-wrap">Begründung: {entry.reason}</p> : null}
      </li>)}</ol>
      {loaded && !entries.length ? <p className="text-sm text-muted-foreground">Keine Einzelereignisse dokumentiert. Importierte Altbestellungen können ohne eigene Historie vorliegen.</p> : null}
    </div>
  </DocumentDialog>;
}
