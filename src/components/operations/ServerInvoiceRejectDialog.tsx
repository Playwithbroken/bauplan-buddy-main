import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { RejectSupplierInvoiceInput, SupplierInvoiceRecord } from "@/services/api/procurement.api";

type Props = {
  invoice: Pick<SupplierInvoiceRecord, "id" | "invoiceNumber" | "number" | "version">;
  onClose: () => void;
  onSave: (input: RejectSupplierInvoiceInput) => Promise<void>;
};

export default function ServerInvoiceRejectDialog({ invoice, onClose, onSave }: Props) {
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalizedReason = reason.trim();
    if (inFlight.current || attempted) return;
    if (!normalizedReason || normalizedReason.length > 500 || !confirmed) {
      setError("Begründung angeben und die Ablehnung ausdrücklich bestätigen.");
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave({
        expectedVersion: invoice.version,
        reason: normalizedReason,
        confirmation: "REJECT_SUPPLIER_INVOICE",
      });
      setAttempted(true);
    } catch {
      setAttempted(true);
      setError("Ablehnung nicht bestätigt. Dialog schließen, Serverbestand neu laden und den Rechnungsstatus prüfen.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return <Dialog open onOpenChange={(open) => { if (!open && !inFlight.current) onClose(); }}>
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>Lieferantenrechnung ablehnen</DialogTitle>
        <DialogDescription>
          {invoice.number} · {invoice.invoiceNumber}. Die Rechnung bleibt als abgelehnter Beleg erhalten; ihre Mengen werden bei künftigen Abgleichen nicht mehr belegt.
        </DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
        <fieldset disabled={saving || attempted} className="space-y-3">
          <label className="block text-sm">Begründung
            <Input aria-label="Ablehnungsgrund" maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setConfirmed(false); }} />
          </label>
          <label className="flex items-start gap-2 text-sm">
            <input aria-label="Ablehnung bestätigen" type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
            <span>Ich bestätige die Ablehnung dieser Lieferantenrechnung.</span>
          </label>
        </fieldset>
        <p className="text-xs text-muted-foreground">Es wird keine Rechnung gelöscht und keine Zahlung ausgelöst. Grund, Bearbeiter und Belegrevision werden im zentralen Audit protokolliert.</p>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Schließen</Button>
          <Button type="submit" variant="destructive" disabled={saving || attempted}>{saving ? "Wird abgelehnt…" : "Rechnung verbindlich ablehnen"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
