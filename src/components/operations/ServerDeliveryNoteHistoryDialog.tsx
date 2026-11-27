import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { DeliveryNoteHistoryEntry } from "@/services/api/deliveryWorkflowApi";

type Props = { deliveryNoteId: string; label: string; onClose: () => void };
const actionLabels: Record<DeliveryNoteHistoryEntry["action"], string> = {
  DELIVERY_NOTE_CREATED: "Lieferschein angelegt",
  DELIVERY_NOTE_DRAFT_UPDATED: "Entwurf korrigiert",
  DELIVERY_NOTE_STATUS_CHANGED: "Status geändert",
  DELIVERY_NOTE_RESERVATION_RESOLVED: "Vorbehalt erledigt",
};
const statusLabels: Record<string, string> = { draft: "Entwurf", sent: "Freigegeben", delivered: "Geliefert", accepted: "Angenommen", cancelled: "Storniert" };

export default function ServerDeliveryNoteHistoryDialog({ deliveryNoteId, label, onClose }: Props) {
  const [entries, setEntries] = useState<DeliveryNoteHistoryEntry[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const inFlight = useRef(false);
  const loadPage = useCallback(async (cursor?: string) => {
    const currentRequest = ++requestId.current;
    inFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      const { getDeliveryNoteHistory } = await import("@/services/api/deliveryWorkflowApi");
      const page = await getDeliveryNoteHistory(deliveryNoteId, cursor);
      if (currentRequest !== requestId.current) return;
      setEntries((previous) => cursor ? [...previous, ...page.entries.filter((entry) => !previous.some((old) => old.id === entry.id))] : page.entries);
      setNextCursor(page.nextCursor);
      setLoaded(true);
    } catch {
      if (currentRequest === requestId.current) setError("Lieferschein-Verlauf konnte nicht geladen werden. Bereits angezeigte Einträge bleiben erhalten.");
    } finally {
      if (currentRequest === requestId.current) { inFlight.current = false; setLoading(false); }
    }
  }, [deliveryNoteId]);
  useEffect(() => { void loadPage(); return () => { requestId.current += 1; }; }, [loadPage]);

  return <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}><DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
    <DialogHeader><DialogTitle>Lieferschein-Verlauf · {label}</DialogTitle><DialogDescription>Neueste Ereignisse zuerst. Änderungen sind mit Zeitpunkt, Bearbeiter und Revision dokumentiert.</DialogDescription></DialogHeader>
    <ol className="space-y-3">{entries.map((entry) => <li key={entry.id} className="rounded-md border p-3 text-sm">
      <p className="font-medium">{actionLabels[entry.action]}</p>
      <p>{new Date(entry.occurredAt).toLocaleString("de-DE")} · Bearbeiter-ID: {entry.actorId} · {entry.actorRole}</p>
      {entry.previousStatus || entry.status ? <p>Status: {entry.previousStatus ? statusLabels[entry.previousStatus] ?? entry.previousStatus : "–"} → {entry.status ? statusLabels[entry.status] ?? entry.status : "–"}</p> : null}
      {entry.previousVersion !== null || entry.version !== null ? <p>Revision: {entry.previousVersion ?? "–"} → {entry.version ?? "–"}</p> : null}
      {entry.deliveryDate ? <p>Lieferdatum: {entry.deliveryDate}</p> : null}
      {entry.itemCount !== null ? <p>Positionen: {entry.itemCount}</p> : null}
      {entry.reason ? <p>Begründung: {entry.reason}</p> : null}
      {entry.acceptanceRecipient ? <p>Angenommen von: {entry.acceptanceRecipient} · {entry.acceptanceOutcome === "accepted_with_reservation" ? "mit Vorbehalt" : "ohne Vorbehalt"}{entry.acceptanceNote ? ` · ${entry.acceptanceNote}` : ""}</p> : null}
      {entry.disputedItemCount !== null ? <p>Positionen mit Abweichung: {entry.disputedItemCount}</p> : null}
      {entry.resolutionNote ? <p>Erledigung: {entry.resolutionNote}</p> : null}
    </li>)}</ol>
    {loaded && !entries.length ? <p className="text-sm text-muted-foreground">Für diesen Lieferschein sind noch keine Ereignisse vorhanden.</p> : null}
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    {loading ? <p role="status" className="text-sm">Lieferschein-Verlauf wird geladen…</p> : null}
    {error || nextCursor ? <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => { if (!inFlight.current) void loadPage(nextCursor ?? undefined); }}>{error ? "Verlauf erneut laden" : "Ältere Einträge laden"}</Button> : null}
    <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Schließen</Button></DialogFooter>
  </DialogContent></Dialog>;
}
