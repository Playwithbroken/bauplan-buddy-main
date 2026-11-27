import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { useFormChanges } from "@/hooks/useFormChanges";
import type { AmendProcurementOrderInput, ProcurementOrderRecord } from "@/services/api/procurement.api";

type Props = { order: ProcurementOrderRecord; onClose: () => void; onSave: (input: AmendProcurementOrderInput) => Promise<void> };
const decimal = (value: string, digits: number) => {
  const normalized = value.trim().replace(",", ".");
  if (!new RegExp(`^\\d+(?:\\.\\d{1,${digits}})?$`).test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed * 10 ** digits <= Number.MAX_SAFE_INTEGER ? parsed : null;
};
const previewAmount = (value: number | null, currency: string) => {
  if (value === null || !Number.isFinite(value) || value * 100 > Number.MAX_SAFE_INTEGER) return 'Eingaben prüfen';
  const digits = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  if (/^[A-Z]{3}$/.test(currency)) return new Intl.NumberFormat('de-DE', { ...digits, style: 'currency', currency }).format(value);
  return `${new Intl.NumberFormat('de-DE', digits).format(value)} · ${currency ? 'Währung prüfen' : 'Währung fehlt'}`;
};

export default function ServerOrderCommercialAmendmentDialog({ order, onClose, onSave }: Props) {
  const formId = useId();
  const [quantities, setQuantities] = useState<Record<string, string>>(() => Object.fromEntries(order.lines.map((line) => [line.id, line.quantity])));
  const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(order.lines.map((line) => [line.id, line.unitPrice])));
  const [reason, setReason] = useState(""); const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false); const [attempted, setAttempted] = useState(false); const [error, setError] = useState<{ message: string } | null>(null);
  const changes = useFormChanges({ quantities, prices, reason, confirmed });
  const inFlight = useRef(false);
  const writeAttempted = useRef(false);
  const mounted = useRef(true);
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const controlsLocked = () => inFlight.current || writeAttempted.current || attempted;
  const parsedLines = order.lines.map((line) => ({ line, quantity: decimal(quantities[line.id] ?? "", 3), unitPrice: decimal(prices[line.id] ?? "", 4) }));
  const previewTotal = parsedLines.every(({ quantity, unitPrice }) => quantity !== null && quantity > 0 && unitPrice !== null)
    ? parsedLines.reduce((sum, { quantity, unitPrice }) => sum + quantity! * unitPrice!, 0)
    : null;
  const changed = (update: () => void) => { if (controlsLocked()) return; update(); setConfirmed(false); };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (controlsLocked()) return;
    const normalizedReason = reason.trim();
    if (parsedLines.some(({ quantity, unitPrice }) => quantity === null || quantity <= 0 || unitPrice === null || unitPrice < 0)) {
      setError({ message: "Alle Mengen müssen größer als null sein (maximal drei Nachkommastellen); Nettopreise dürfen nicht negativ sein (maximal vier Nachkommastellen)." }); return;
    }
    if (previewTotal === null || !Number.isFinite(previewTotal) || previewTotal * 100 > Number.MAX_SAFE_INTEGER) { setError({ message: "Der neue Bestellwert ist ungültig oder zu groß." }); return; }
    if (!parsedLines.some(({ line, quantity, unitPrice }) => Number(line.quantity) !== quantity || Number(line.unitPrice) !== unitPrice)) { setError({ message: "Mindestens eine Menge oder einen Nettopreis ändern." }); return; }
    if (!normalizedReason || normalizedReason.length > 500 || !confirmed) { setError({ message: "Begründung angeben und den Bestellnachtrag ausdrücklich bestätigen." }); return; }
    inFlight.current = true; writeAttempted.current = true; setSaving(true); setError(null);
    try {
      await onSave({ expectedVersion: order.version, reason: normalizedReason, confirmation: "AMEND_PURCHASE_ORDER", lines: parsedLines.map(({ line, quantity, unitPrice }) => ({ purchaseOrderLineId: line.id, quantity: quantity!, unitPrice: unitPrice! })) });
      if (!mounted.current) return;
      changes.markSaved();
      setAttempted(true);
    } catch {
      if (!mounted.current) return;
      setAttempted(true); setError({ message: "Bestellnachtrag nicht bestätigt. Dialog schließen und Serverbestand sowie Folgebelege prüfen, bevor Sie erneut ändern." });
    } finally { inFlight.current = false; if (mounted.current) setSaving(false); }
  };

  return <DocumentDialog open busy={saving} dirty={changes.dirty} onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title="Mengen und Preise ändern" summary="Bestellnachtrag prüfen."
    description={`${order.number} · Revision ${order.version}. Prüfen Sie die geänderten Positionen und begründen Sie den Bestellnachtrag.`}
    cancelLabel="Schließen" footer={<Button type="submit" form={formId} disabled={saving || attempted || !order.lines.length}>{saving ? "Wird gespeichert…" : "Bestellnachtrag verbindlich speichern"}</Button>}>
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
      {attempted && !error ? <p role="status" className="rounded-lg border bg-muted/20 p-4">Bestellnachtrag gespeichert. Den bestätigten Bestellwert in der Bestellung prüfen; nicht erneut speichern.</p> : null}
      <form id={formId} noValidate onSubmit={event => void submit(event)} className="min-w-0 space-y-4">
        <fieldset disabled={saving || attempted || !order.lines.length} className="min-w-0 space-y-4">
          <legend className="sr-only">Bestellnachtrag</legend>
          {!order.lines.length && <p className="rounded-lg border p-4 text-muted-foreground">Keine Bestellpositionen vorhanden.</p>}
          {parsedLines.map(({ line, quantity, unitPrice }, index) => { const name = line.inventoryItem?.name ?? line.inventoryItemId; return <section key={line.id} aria-label={`Bestellposition ${index + 1}: ${name}`} className="min-w-0 space-y-3 rounded-lg border p-4">
            <div><p className="text-xs text-muted-foreground">Position {index + 1}</p><h3 className="whitespace-pre-wrap text-base font-semibold leading-6">{name}</h3></div>
            <dl className="grid min-w-0 gap-3 rounded-md bg-muted/30 p-3 dialog-sm:grid-cols-2"><div className="min-w-0"><dt className="text-xs text-muted-foreground">Bisherige Menge</dt><dd>{line.quantity || 'Nicht erfasst'} {line.inventoryItem?.unit ?? ''}</dd></div><div className="min-w-0"><dt className="text-xs text-muted-foreground">Bisheriger Nettopreis je Einheit</dt><dd>{line.unitPrice || 'Nicht erfasst'} {order.currency || '· Währung fehlt'} netto</dd></div></dl>
            <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
              <label className="block min-w-0 space-y-1 font-medium">Neue Menge<Input aria-label={`Neue Bestellmenge ${name}`} aria-invalid={Boolean(error && (quantity === null || quantity <= 0))} inputMode="decimal" value={quantities[line.id] ?? ''} onChange={event => changed(() => setQuantities(current => ({ ...current, [line.id]: event.target.value })))} /><span className="block text-xs font-normal text-muted-foreground">Bis zu drei Nachkommastellen.</span></label>
              <label className="block min-w-0 space-y-1 font-medium">Neuer Nettopreis je Einheit<Input aria-label={`Neuer Bestellpreis ${name}`} aria-invalid={Boolean(error && unitPrice === null)} inputMode="decimal" value={prices[line.id] ?? ''} onChange={event => changed(() => setPrices(current => ({ ...current, [line.id]: event.target.value })))} /><span className="block text-xs font-normal text-muted-foreground">Bis zu vier Nachkommastellen.</span></label>
            </div>
          </section>; })}
          <section aria-label="Bestellwert-Vorschau" className="min-w-0 space-y-2 rounded-lg border bg-muted/20 p-4"><h3 className="text-base font-semibold leading-6">Neuer Bestellwert</h3><p className="text-xl font-semibold tabular-nums">{order.lines.length ? previewAmount(previewTotal, order.currency) : 'Keine Vorschau verfügbar'}</p><p className="text-xs leading-relaxed text-muted-foreground">Vorschau netto. Den bestätigten Bestellwert nach dem Speichern in der Bestellung prüfen.</p></section>
          <label className="block min-w-0 space-y-1 font-medium">Begründung<Textarea aria-label="Grund des Bestellnachtrags" aria-required="true" aria-invalid={Boolean(error && (!reason.trim() || reason.trim().length > 500))} rows={3} maxLength={500} value={reason} onChange={event => changed(() => setReason(event.target.value))} /></label>
          <label className="flex items-start gap-2 rounded-lg border p-3"><input aria-label="Bestellnachtrag bestätigen" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={confirmed} onChange={event => { if (!controlsLocked()) setConfirmed(event.target.checked); }} /><span>Ich bestätige die geänderten Mengen, Preise und den neuen Gesamtwert.</span></label>
        </fieldset>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">Keine Position wird hinzugefügt oder gelöscht. Es wird keine Lieferantennachricht versendet. Bei vorhandenem Wareneingang oder Rechnung lehnt der Server den Nachtrag ab.</p>
    </div>
  </DocumentDialog>;
}
