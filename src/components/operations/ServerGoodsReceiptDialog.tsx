import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { useFormChanges } from "@/hooks/useFormChanges";
import type { CreateGoodsReceiptInput, ProcurementOrderRecord } from "@/services/api/procurement.api";

type Props = {
  order: ProcurementOrderRecord;
  onClose: () => void;
  onSave: (input: CreateGoodsReceiptInput) => Promise<void>;
};

const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

export default function ServerGoodsReceiptDialog({ order, onClose, onSave }: Props) {
  const formId = useId();
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [receiptDate, setReceiptDate] = useState(localToday);
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const changes = useFormChanges({ quantities, receiptDate, reference, notes });
  const inFlight = useRef(false);
  const mounted = useRef(true);
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const remaining = (line: ProcurementOrderRecord["lines"][number]) =>
    Math.max(0, Math.round((Number(line.quantity) - Number(line.receivedQuantity)) * 1000) / 1000);
  const openLines = order.lines.filter((line) => remaining(line) > 0);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (inFlight.current || attempted) return;
    const lines: CreateGoodsReceiptInput["lines"] = [];
    for (const line of openLines) {
      const raw = (quantities[line.id] ?? "").trim();
      if (!raw) continue;
      if (!/^\d+(?:[.,]\d{1,3})?$/.test(raw)) {
        setError({ message: "Mengen müssen positiv sein und dürfen höchstens drei Nachkommastellen haben." });
        return;
      }
      const quantity = Number(raw.replace(",", "."));
      if (quantity > remaining(line)) {
        setError({ message: "Eine Liefermenge übersteigt die offene Bestellmenge." });
        return;
      }
      if (quantity > 0) lines.push({ purchaseOrderLineId: line.id, quantity });
    }
    if (!lines.length) {
      setError({ message: "Bitte mindestens eine tatsächlich gelieferte Menge eingeben." });
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(receiptDate) ||
        Number.isNaN(Date.parse(receiptDate)) ||
        new Date(receiptDate).toISOString().slice(0, 10) !== receiptDate) {
      setError({ message: "Bitte ein gültiges Eingangsdatum angeben." });
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        expectedVersion: order.version,
        receiptDate,
        supplierDeliveryNoteNumber: reference.trim(),
        notes: notes.trim(),
        lines,
      });
      if (!mounted.current) return;
      changes.markSaved();
      setAttempted(true);
    } catch {
      if (!mounted.current) return;
      setAttempted(true);
      setError({ message: "Buchung nicht bestätigt. Dialog schließen und Serverbestand prüfen, bevor erneut gebucht wird." });
    } finally {
      if (mounted.current) setSaving(false);
      inFlight.current = false;
    }
  };

  return (
    <DocumentDialog open busy={saving} dirty={changes.dirty} onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
      title={`Wareneingang zu ${order.number}`} summary="Liefermengen erfassen."
      description={`Nur tatsächlich gelieferte Mengen buchen. Leere Felder bleiben offen. Grundlage ist die Serverrevision ${order.version}.`}
      cancelLabel="Schließen"
      footer={<Button type="submit" form={formId} disabled={saving || attempted || !openLines.length}>{saving ? "Wird gebucht…" : "Wareneingang verbindlich buchen"}</Button>}>
      <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
        {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
        {attempted && !error ? <p role="status" className="rounded-lg border bg-muted/20 p-4">Wareneingang gespeichert. Bei veralteter Anzeige den Serverbestand aktualisieren; nicht erneut buchen.</p> : null}
        <form id={formId} noValidate onSubmit={event => void submit(event)} className="min-w-0 space-y-4">
          <fieldset disabled={saving || attempted} className="space-y-4">
            <div className="grid gap-3 dialog-sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium">Eingangsdatum
                <Input aria-label="Eingangsdatum" type="date" required value={receiptDate} onChange={event => { if (inFlight.current || attempted) return; setReceiptDate(event.target.value); }} />
              </label>
              <label className="space-y-1 text-sm font-medium">Lieferanten-Lieferscheinnummer
                <Input aria-label="Lieferanten-Lieferscheinnummer" maxLength={120} value={reference} onChange={event => { if (inFlight.current || attempted) return; setReference(event.target.value); }} />
              </label>
            </div>
            {openLines.map((line) => (
              <label key={line.id} className="grid gap-2 rounded-md border p-3 text-sm dialog-sm:grid-cols-[1fr_140px]">
                <span>
                  <span className="block font-medium">{line.inventoryItem?.name ?? line.inventoryItemId}</span>
                  <span className="text-muted-foreground">Bestellt {line.quantity} · Erhalten {line.receivedQuantity} · Offen {remaining(line)} {line.inventoryItem?.unit ?? ""}</span>
                </span>
                <Input aria-label={`Liefermenge ${line.inventoryItem?.name ?? line.inventoryItemId}`} inputMode="decimal" placeholder="0" value={quantities[line.id] ?? ""} onChange={event => { if (inFlight.current || attempted) return; setQuantities(current => ({ ...current, [line.id]: event.target.value })); }} />
              </label>
            ))}
            <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal text-left" disabled={!openLines.length} onClick={() => { if (inFlight.current || attempted) return; setQuantities(Object.fromEntries(openLines.map(line => [line.id, String(remaining(line))]))); }}>Alle offenen Mengen übernehmen</Button>
            <p className="text-xs text-muted-foreground">Übernimmt offene Mengen nur in die Felder – bucht noch nichts.</p>
            <label className="block space-y-1 text-sm font-medium">Notiz zur Lieferung
              <Textarea aria-label="Notiz zur Lieferung" rows={3} maxLength={2000} value={notes} onChange={event => { if (inFlight.current || attempted) return; setNotes(event.target.value); }} />
            </label>
          </fieldset>
        </form>
      </div>
    </DocumentDialog>
  );
}
