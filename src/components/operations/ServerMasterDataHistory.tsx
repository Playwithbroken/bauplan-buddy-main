import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { ProcurementMasterDataHistory } from "@/services/api/procurement.api";

type Props = { kind: "supplier" | "item"; entityId: string; label: string; onClose: () => void };
const labels = { SUPPLIER_CREATED: "Lieferant angelegt", SUPPLIER_STATUS_CHANGED: "Lieferantenstatus geändert", INVENTORY_ITEM_CREATED: "Artikel angelegt", INVENTORY_PRICE_CHANGED: "Artikelpreis geändert" };
const valueLabel = (value: string | null) => value === null ? "Nicht dokumentiert" : ({ ACTIVE: "Aktiv", INACTIVE: "Inaktiv", BLOCKED: "Gesperrt" }[value] ?? value);

export default function ServerMasterDataHistory({ kind, entityId, label, onClose }: Props) {
  const [entries, setEntries] = useState<ProcurementMasterDataHistory["entries"]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const inFlight = useRef(false);
  const loadPage = useCallback(async (cursor?: string) => {
    const currentRequest = ++requestId.current;
    inFlight.current = true; setLoading(true); setError(null);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      const page = await procurementApi.getMasterDataHistory(kind, entityId, cursor);
      if (currentRequest !== requestId.current) return;
      setEntries((previous) => cursor ? [...previous, ...page.entries.filter((entry) => !previous.some((old) => old.id === entry.id))] : page.entries);
      setNextCursor(page.nextCursor); setLoaded(true);
    } catch {
      if (currentRequest === requestId.current) setError("Historie konnte nicht geladen werden. Bereits angezeigte Einträge bleiben erhalten.");
    } finally {
      if (currentRequest === requestId.current) { inFlight.current = false; setLoading(false); }
    }
  }, [kind, entityId]);
  useEffect(() => {
    setEntries([]); setNextCursor(null); setLoaded(false);
    void loadPage();
    return () => { requestId.current += 1; };
  }, [loadPage]);

  return <section aria-label={`Historie ${label}`} className="space-y-3 rounded-md border p-3">
    <div className="flex items-center justify-between gap-2"><h3 className="text-sm font-medium">Änderungshistorie · {label}</h3><Button type="button" size="sm" variant="ghost" onClick={onClose}>Historie schließen</Button></div>
    <p className="text-xs text-muted-foreground">Neueste Einträge zuerst. Bearbeiter werden mit ihrer protokollierten Benutzer-ID angezeigt. Diese Ansicht verändert keine Daten.</p>
    <ol className="max-h-64 space-y-3 overflow-y-auto">{entries.map((entry) => <li key={entry.id} className="rounded-md border p-2 text-sm">
      <p className="font-medium">{labels[entry.action]}</p>
      <p>{new Date(entry.occurredAt).toLocaleString("de-DE")} · Bearbeiter-ID: {entry.actorId} · {entry.actorRole}</p>
      {entry.action.endsWith("_CHANGED") ? <>
        <p>Vorher: {valueLabel(entry.fromValue)} → Nachher: {valueLabel(entry.toValue)}{entry.action === "INVENTORY_PRICE_CHANGED" ? " (Nettopreis je Einheit)" : ""}</p>
        <p>Begründung: {entry.reason ?? "Nicht dokumentiert"}</p>
      </> : null}
    </li>)}</ol>
    {loaded && !entries.length ? <p className="text-sm text-muted-foreground">Keine protokollierten Ereignisse für diesen Eintrag. Ältere oder importierte Stammdaten können ohne Einzelhistorie vorliegen.</p> : null}
    {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
    {loading ? <p role="status" className="text-sm">Historie wird geladen…</p> : null}
    {error || nextCursor ? <Button type="button" variant="outline" size="sm" disabled={loading} onClick={() => { if (!inFlight.current) void loadPage(nextCursor ?? undefined); }}>{error ? "Historie erneut laden" : "Ältere Einträge laden"}</Button> : null}
  </section>;
}
