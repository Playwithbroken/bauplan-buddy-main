import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { useFormChanges } from "@/hooks/useFormChanges";
import type { CreateProcurementFollowUpOrderInput, ProcurementOrderOptions, ProcurementOrderRecord } from "@/services/api/procurement.api";

type Props = { sourceOrder: ProcurementOrderRecord; inventoryItems: ProcurementOrderOptions["inventoryItems"]; onClose: () => void; onSave: (input: CreateProcurementFollowUpOrderInput) => Promise<void> };

type Line = { key: number; inventoryItemId: string; quantity: string; unitPrice: string };
const blankLine = (key: number): Line => ({ key, inventoryItemId: "", quantity: "", unitPrice: "" });
const selectClass = "min-h-11 w-full min-w-0 max-w-full rounded-md border border-input bg-background px-3 py-2 text-sm";
const decimal = (raw: string, digits: number) => { const normalized = raw.trim().replace(",", "."); const value = Number(normalized); return new RegExp(`^\\d+(?:\\.\\d{1,${digits}})?$`).test(normalized) && Number.isFinite(value) && value * 10 ** digits <= Number.MAX_SAFE_INTEGER ? value : null; };
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const previewAmount = (value: number | null, currency: string) => {
  if (value === null) return 'Positionen vervollständigen';
  if (!Number.isFinite(value) || value * 100 > Number.MAX_SAFE_INTEGER) return 'Eingaben prüfen';
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  if (/^[A-Z]{3}$/.test(currency)) return new Intl.NumberFormat('de-DE', { ...digits, style: 'currency', currency }).format(value);
  return `${new Intl.NumberFormat('de-DE', digits).format(value)} · ${currency ? 'Währung prüfen' : 'Währung fehlt'}`;
};

export default function ServerFollowUpOrderDialog({ sourceOrder, inventoryItems, onClose, onSave }: Props) {
  const formId = useId();
  const [lines, setLines] = useState<Line[]>([blankLine(0)]); const nextKey = useRef(1);
  const [expectedDate, setExpectedDate] = useState(""); const [priority, setPriority] = useState<NonNullable<CreateProcurementFollowUpOrderInput["priority"]>>("MEDIUM");
  const [reason, setReason] = useState(""); const [notes, setNotes] = useState(""); const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false); const [attempted, setAttempted] = useState(false); const [error, setError] = useState<{ message: string } | null>(null);
  const inFlight = useRef(false); const writeAttempted = useRef(false); const mounted = useRef(true); const errorRef = useRef<HTMLParagraphElement>(null);
  const changes = useFormChanges({ lines, expectedDate, priority, reason, notes, confirmed });
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const controlsLocked = () => inFlight.current || writeAttempted.current || attempted;
  const changed = (update: () => void) => { if (controlsLocked() || !inventoryItems.length) return; update(); setConfirmed(false); };
  const updateLine = (key: number, patch: Partial<Line>) => changed(() => setLines(current => current.map(line => line.key === key ? { ...line, ...patch } : line)));
  const parsedLines = lines.map((line) => ({ ...line, quantity: decimal(line.quantity, 3), unitPrice: decimal(line.unitPrice, 4) }));
  const preview = parsedLines.length && parsedLines.every((line) => line.inventoryItemId && line.quantity !== null && line.quantity > 0 && line.unitPrice !== null) ? parsedLines.reduce((sum, line) => sum + line.quantity! * line.unitPrice!, 0) : null;
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (controlsLocked()) return;
    const normalizedReason = reason.trim();
    if (expectedDate && !validDate(expectedDate)) { setError({ message: "Bitte einen gültigen Liefertermin angeben oder das Feld leer lassen." }); return; }
    if (!parsedLines.length || parsedLines.length > 100 || parsedLines.some((line) => !inventoryItems.some((item) => item.id === line.inventoryItemId) || line.quantity === null || line.quantity <= 0 || line.unitPrice === null || line.unitPrice < 0)) { setError({ message: "Bitte 1 bis 100 vollständige Positionen mit Artikel, positiver Menge und nicht negativem Nettopreis erfassen." }); return; }
    if (new Set(parsedLines.map((line) => line.inventoryItemId)).size !== parsedLines.length) { setError({ message: "Jeden Artikel nur einmal auswählen; Zusatzmengen in einer Position zusammenfassen." }); return; }
    if (preview === null || !Number.isFinite(preview) || preview * 100 > Number.MAX_SAFE_INTEGER) { setError({ message: "Die Nachbestellsumme ist ungültig oder zu groß." }); return; }
    if (!normalizedReason || normalizedReason.length > 500 || !confirmed) { setError({ message: "Begründung angeben und die verknüpfte Nachbestellung ausdrücklich bestätigen." }); return; }
    inFlight.current = true; writeAttempted.current = true; setSaving(true); setError(null);
    try {
      await onSave({ expectedVersion: sourceOrder.version, reason: normalizedReason, confirmation: "CREATE_FOLLOW_UP_ORDER", ...(expectedDate ? { expectedDate } : {}), priority, ...(notes.trim() ? { notes: notes.trim() } : {}), lines: parsedLines.map((line) => ({ inventoryItemId: line.inventoryItemId, quantity: line.quantity!, unitPrice: line.unitPrice! })) });
      if (!mounted.current) return;
      changes.markSaved(); setAttempted(true);
    } catch { if (!mounted.current) return; setAttempted(true); setError({ message: "Nachbestellung nicht bestätigt. Dialog schließen und Serverbestand prüfen, bevor Sie erneut anlegen." }); }
    finally { inFlight.current = false; if (mounted.current) setSaving(false); }
  };
  return <DocumentDialog open busy={saving} dirty={changes.dirty} onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title="Verknüpfte Nachbestellung" summary="Zusatzbedarf erfassen."
    description={`Ausgangsbeleg ${sourceOrder.number} · Revision ${sourceOrder.version}. Lieferant, Projekt, Währung und Kostenstelle werden übernommen. Der neue Beleg benötigt eine eigene Freigabe.`}
    cancelLabel="Schließen" footer={<Button type="submit" form={formId} disabled={saving || attempted || !inventoryItems.length}>{saving ? "Wird angelegt…" : "Nachbestellung zur Freigabe anlegen"}</Button>}>
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
      {attempted && !error ? <p role="status" className="rounded-lg border bg-muted/20 p-4">Nachbestellung angelegt. Den neuen Freigabebeleg im Serverbestand prüfen; nicht erneut anlegen.</p> : null}
      {!inventoryItems.length ? <p className="rounded-lg border p-4 text-muted-foreground">Keine Artikel im zentralen Serverbestand verfügbar.</p> : null}
      <form id={formId} noValidate onSubmit={event => void submit(event)} className="min-w-0 space-y-4">
        <fieldset disabled={saving || attempted || !inventoryItems.length} className="min-w-0 space-y-4">
          <legend className="sr-only">Verknüpfte Nachbestellung erfassen</legend>
          <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
            <label className="block min-w-0 space-y-1 font-medium">Gewünschter Liefertermin<Input aria-label="Nachbestellung Liefertermin" type="date" aria-invalid={Boolean(error && expectedDate && !validDate(expectedDate))} value={expectedDate} onChange={event => changed(() => setExpectedDate(event.target.value))} /><span className="block text-xs font-normal text-muted-foreground">Optional. Noch kein bestätigter Liefertermin.</span></label>
            <label className="block min-w-0 space-y-1 font-medium">Priorität<select aria-label="Nachbestellung Priorität" className={selectClass} value={priority} onChange={event => changed(() => setPriority(event.target.value as typeof priority))}><option value="LOW">Niedrig</option><option value="MEDIUM">Normal</option><option value="HIGH">Hoch</option><option value="URGENT">Dringend</option></select></label>
          </div>
          {lines.map((line, index) => { const item = inventoryItems.find(candidate => candidate.id === line.inventoryItemId); return <section key={line.key} aria-label={`Nachbestellposition ${index + 1}`} className="min-w-0 space-y-3 rounded-lg border p-4">
            <h3 className="text-base font-semibold leading-6">Position {index + 1}</h3>
            <label className="block min-w-0 space-y-1 font-medium">Artikel<select aria-label={`Nachbestellung Artikel ${index + 1}`} aria-required="true" aria-invalid={Boolean(error && !item)} className={selectClass} value={line.inventoryItemId} onChange={event => { const selected = inventoryItems.find(candidate => candidate.id === event.target.value); updateLine(line.key, { inventoryItemId: event.target.value, unitPrice: selected?.unitPrice ?? "" }); }}><option value="">Bitte auswählen</option>{inventoryItems.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.name} · {candidate.sku} · {candidate.unit}</option>)}</select></label>
            {item ? <dl role="group" aria-label={`Ausgewählter Artikel ${index + 1}`} className="grid min-w-0 gap-3 rounded-md bg-muted/30 p-3 dialog-sm:grid-cols-2"><div className="min-w-0 dialog-sm:col-span-2"><dt className="text-xs text-muted-foreground">Ausgewählter Artikel</dt><dd className="mt-1 whitespace-pre-wrap font-medium">{item.name}</dd></div><div className="min-w-0"><dt className="text-xs text-muted-foreground">Artikelnummer</dt><dd>{item.sku}</dd></div><div className="min-w-0"><dt className="text-xs text-muted-foreground">Einheit</dt><dd>{item.unit}</dd></div></dl> : null}
            <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
              <label className="block min-w-0 space-y-1 font-medium">Zusatzmenge<Input aria-label={`Nachbestellung Menge ${index + 1}`} inputMode="decimal" aria-required="true" aria-invalid={Boolean(error && (parsedLines[index].quantity === null || parsedLines[index].quantity! <= 0))} value={line.quantity} onChange={event => updateLine(line.key, { quantity: event.target.value })} /><span className="block text-xs font-normal text-muted-foreground">Bis zu drei Nachkommastellen.</span></label>
              <label className="block min-w-0 space-y-1 font-medium">Nettopreis je Einheit ({sourceOrder.currency || 'Währung fehlt'})<Input aria-label={`Nachbestellung Nettopreis ${index + 1}`} inputMode="decimal" aria-required="true" aria-invalid={Boolean(error && parsedLines[index].unitPrice === null)} value={line.unitPrice} onChange={event => updateLine(line.key, { unitPrice: event.target.value })} /><span className="block text-xs font-normal text-muted-foreground">Bis zu vier Nachkommastellen.</span></label>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => changed(() => setLines(current => current.filter(candidate => candidate.key !== line.key)))}>Position {index + 1} entfernen</Button>
          </section>; })}
          {!lines.length ? <p className="rounded-lg border p-4 text-muted-foreground">Noch keine Position erfasst. Fügen Sie den Zusatzbedarf hinzu.</p> : null}
          <Button type="button" variant="outline" disabled={lines.length >= 100} onClick={() => changed(() => { const key = nextKey.current++; setLines(current => [...current, blankLine(key)]); })}>Position hinzufügen</Button>
          <section aria-label="Nachbestellwert-Vorschau" className="min-w-0 space-y-2 rounded-lg border bg-muted/20 p-4"><h3 className="text-base font-semibold leading-6">Nettosumme der Nachbestellung</h3><p className="text-xl font-semibold tabular-nums">{inventoryItems.length ? previewAmount(preview, sourceOrder.currency) : 'Keine Vorschau verfügbar'}</p><p className="text-xs leading-relaxed text-muted-foreground">Vorschau netto. Den bestätigten Bestellwert nach dem Anlegen im neuen Beleg prüfen.</p></section>
          <label className="block min-w-0 space-y-1 font-medium">Begründung<Textarea aria-label="Grund der Nachbestellung" aria-required="true" aria-invalid={Boolean(error && (!reason.trim() || reason.trim().length > 500))} rows={3} maxLength={500} value={reason} onChange={event => changed(() => setReason(event.target.value))} /></label>
          <label className="block min-w-0 space-y-1 font-medium">Notiz (optional)<Textarea aria-label="Nachbestellung Notiz" rows={3} maxLength={1000} value={notes} onChange={event => changed(() => setNotes(event.target.value))} /></label>
          <label className="flex items-start gap-2 rounded-lg border p-3"><input aria-label="Nachbestellung bestätigen" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={confirmed} onChange={event => { if (!controlsLocked() && inventoryItems.length) setConfirmed(event.target.checked); }} /><span>Ich bestätige den Zusatzbedarf und die Anlage als eigenen Freigabebeleg.</span></label>
        </fieldset>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">Die Mengen und Preise des Ausgangsbelegs bleiben erhalten; seine Revision wird aktualisiert. Es wird keine Nachricht an den Lieferanten versendet.</p>
    </div>
  </DocumentDialog>;
}
