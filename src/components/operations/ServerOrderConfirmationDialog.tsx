import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { useFormChanges } from "@/hooks/useFormChanges";
import type { ProcurementOrderRecord, RecordSupplierOrderConfirmationInput } from "@/services/api/procurement.api";

type Props = {
  order: ProcurementOrderRecord;
  onClose: () => void;
  onSave: (dispatchId: string, input: RecordSupplierOrderConfirmationInput) => Promise<void>;
};
const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const dispatchDate = (value: string | null | undefined) => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("de-DE") : "Zeitpunkt nicht verfügbar";

export default function ServerOrderConfirmationDialog({ order, onClose, onSave }: Props) {
  const formId = useId();
  const dispatches = (order.dispatches ?? []).filter((dispatch) => !dispatch.status || dispatch.status === "RECORDED" || dispatch.status === "SENT");
  const [dispatchId, setDispatchId] = useState(dispatches[0]?.id ?? "");
  const [confirmationNumber, setConfirmationNumber] = useState("");
  const [accepted, setAccepted] = useState(true);
  const [expectedDate, setExpectedDate] = useState(order.expectedDate?.slice(0, 10) ?? "");
  const [totalAmount, setTotalAmount] = useState(order.totalAmount);
  const [currency, setCurrency] = useState(order.currency);
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const changes = useFormChanges({ dispatchId, confirmationNumber, accepted, expectedDate, totalAmount, currency, notes, confirmed });
  const inFlight = useRef(false);
  const writeAttempted = useRef(false);
  const mounted = useRef(true);
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const controlsLocked = () => inFlight.current || writeAttempted.current || attempted;
  const changed = (update: () => void) => { if (controlsLocked()) return; update(); setConfirmed(false); };
  const selectedDispatch = dispatches.find(dispatch => dispatch.id === dispatchId);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (controlsLocked()) return;
    const amountText = totalAmount.trim().replace(",", ".");
    const amount = Number(amountText);
    const normalizedCurrency = currency.trim().toUpperCase();
    const normalizedNumber = confirmationNumber.trim();
    const normalizedNotes = notes.trim();
    if (!dispatchId || !normalizedNumber || normalizedNumber.length > 200 || (expectedDate && !validDate(expectedDate))
      || !/^\d+(?:\.\d{1,2})?$/.test(amountText) || !Number.isFinite(amount) || amount < 0
      || !/^[A-Z]{3}$/.test(normalizedCurrency) || normalizedNotes.length > 1000 || !confirmed) {
      setError({ message: "Bestätigung vollständig erfassen und die unveränderliche Buchung ausdrücklich bestätigen." });
      return;
    }
    inFlight.current = true; writeAttempted.current = true; setSaving(true); setError(null);
    try {
      await onSave(dispatchId, { expectedOrderVersion: order.version, confirmationNumber: normalizedNumber, accepted, confirmedExpectedDate: expectedDate || null, confirmedTotalAmount: amount, confirmedCurrency: normalizedCurrency, notes: normalizedNotes || undefined, confirmation: "RECORD_SUPPLIER_CONFIRMATION" });
      if (!mounted.current) return;
      changes.markSaved();
      setAttempted(true);
    } catch {
      if (!mounted.current) return;
      setAttempted(true);
      setError({ message: "Lieferantenbestätigung nicht bestätigt. Dialog schließen und den Serverbestand neu laden, bevor Sie erneut erfassen." });
    } finally { inFlight.current = false; if (mounted.current) setSaving(false); }
  };

  return <DocumentDialog open busy={saving} dirty={changes.dirty} onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title="Lieferantenbestätigung erfassen" summary="Lieferantenrückmeldung prüfen."
    description={`${order.number}. Abweichungen werden gegen die ausgewählte Versandrevision ermittelt. Eine Lieferantenbestätigung ist kein Wareneingang.`}
    cancelLabel="Schließen" footer={<Button type="submit" form={formId} disabled={saving || attempted || !dispatchId}>{saving ? "Wird erfasst…" : "Bestätigung verbindlich erfassen"}</Button>}>
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
      {attempted && !error ? <p role="status" className="rounded-lg border bg-muted/20 p-4">Lieferantenbestätigung gespeichert. Bei veralteter Anzeige den Serverbestand aktualisieren; nicht erneut erfassen.</p> : null}
      <form id={formId} noValidate onSubmit={event => void submit(event)} className="min-w-0 space-y-4">
        <fieldset disabled={saving || attempted} className="min-w-0 space-y-5">
          <legend className="sr-only">Lieferantenrückmeldung</legend>
          <section aria-label="Bestätigter Bestellversand" className="min-w-0 space-y-3">
            <h3 className="text-base font-semibold leading-6">Bestellbezug</h3>
            <label className="block space-y-1 font-medium">Versandprotokoll<select aria-label="Bestätigte Bestellrevision" className="min-h-11 w-full min-w-0 max-w-full rounded-md border bg-background px-3 py-2 text-sm" value={dispatchId} onChange={event => changed(() => setDispatchId(event.target.value))}>{dispatches.map(dispatch => <option key={dispatch.id} value={dispatch.id}>Revision {dispatch.orderVersion} · {dispatchDate(dispatch.sentAt ?? dispatch.createdAt)} · {dispatch.recipient}</option>)}</select></label>
            {selectedDispatch ? <dl aria-label="Ausgewähltes Versandprotokoll" className="grid min-w-0 gap-3 rounded-md bg-muted/30 p-3 dialog-sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Bestellrevision</dt><dd>{selectedDispatch.orderVersion}</dd></div><div><dt className="text-xs text-muted-foreground">Protokollzeitpunkt</dt><dd>{dispatchDate(selectedDispatch.sentAt ?? selectedDispatch.createdAt)}</dd></div><div className="min-w-0 dialog-sm:col-span-2"><dt className="text-xs text-muted-foreground">Empfänger</dt><dd>{selectedDispatch.recipient}</dd></div></dl> : <p className="rounded-md border p-3 text-muted-foreground">Keine versendete oder manuell protokollierte Bestellrevision verfügbar.</p>}
          </section>
          <section aria-label="Angaben des Lieferanten" className="min-w-0 space-y-3 border-t pt-4">
            <h3 className="text-base font-semibold leading-6">Lieferantenrückmeldung</h3>
            <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
              <label className="block min-w-0 space-y-1 font-medium">Bestätigungsnummer<Input aria-label="Lieferanten-Bestätigungsnummer" aria-required="true" aria-invalid={Boolean(error && (!confirmationNumber.trim() || confirmationNumber.trim().length > 200))} maxLength={200} value={confirmationNumber} onChange={event => changed(() => setConfirmationNumber(event.target.value))} /></label>
              <label className="block min-w-0 space-y-1 font-medium">Rückmeldung<select aria-label="Rückmeldung des Lieferanten" className="min-h-11 w-full min-w-0 max-w-full rounded-md border bg-background px-3 py-2 text-sm" value={accepted ? "accepted" : "rejected"} onChange={event => changed(() => setAccepted(event.target.value === "accepted"))}><option value="accepted">Bestellung angenommen</option><option value="rejected">Bestellung abgelehnt</option></select></label>
              <label className="block min-w-0 space-y-1 font-medium">Bestätigter Liefertermin<Input aria-label="Bestätigter Liefertermin" type="date" value={expectedDate} onChange={event => changed(() => setExpectedDate(event.target.value))} /></label>
              <label className="block min-w-0 space-y-1 font-medium">Bestätigter Nettobetrag<Input aria-label="Bestätigter Nettobetrag" inputMode="decimal" value={totalAmount} onChange={event => changed(() => setTotalAmount(event.target.value))} /></label>
              <label className="block min-w-0 space-y-1 font-medium">Währung<Input aria-label="Bestätigte Währung" maxLength={3} value={currency} onChange={event => changed(() => setCurrency(event.target.value))} /></label>
            </div>
            <label className="block space-y-1 font-medium">Hinweis oder Abweichungsgrund<Textarea aria-label="Hinweis zur Lieferantenbestätigung" rows={3} maxLength={1000} value={notes} onChange={event => changed(() => setNotes(event.target.value))} /></label>
          </section>
          <div className="space-y-3 rounded-lg border p-3">
            <p className="text-xs leading-relaxed text-muted-foreground">Bestätigte Positionsmengen werden in diesem Formular nicht erfasst. Angekommene Mengen werden separat über den Wareneingang gebucht.</p>
            <label className="flex items-start gap-2"><input aria-label="Lieferantenbestätigung bestätigen" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={confirmed} onChange={event => { if (!controlsLocked()) setConfirmed(event.target.checked); }} /><span>Ich bestätige, dass diese Angaben aus der Lieferantenrückmeldung übernommen wurden.</span></label>
          </div>
        </fieldset>
      </form>
    </div>
  </DocumentDialog>;
}
