import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { useFormChanges } from "@/hooks/useFormChanges";
import type { ProcurementOrderRecord, RescheduleProcurementOrderInput } from "@/services/api/procurement.api";

type Props = {
  order: Pick<ProcurementOrderRecord, "id" | "number" | "version" | "expectedDate">;
  onClose: () => void;
  onSave: (input: RescheduleProcurementOrderInput) => Promise<void>;
};

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(value))
  && new Date(value).toISOString().slice(0, 10) === value;
const dateText = (value: string) => validDate(value) ? <time dateTime={value}>{value.split('-').reverse().join('.')}</time> : 'Termin prüfen';

export default function ServerOrderExpectedDateDialog({ order, onClose, onSave }: Props) {
  const formId = useId();
  const originalDate = order.expectedDate?.slice(0, 10) ?? "";
  const [expectedDate, setExpectedDate] = useState(originalDate);
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const changes = useFormChanges({ expectedDate, reason, confirmed });
  const inFlight = useRef(false);
  const writeAttempted = useRef(false);
  const mounted = useRef(true);
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const controlsLocked = () => inFlight.current || writeAttempted.current || attempted;
  const changed = (update: () => void) => { if (controlsLocked()) return; update(); setConfirmed(false); };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (controlsLocked()) return;
    const normalizedReason = reason.trim();
    if ((expectedDate && !validDate(expectedDate)) || expectedDate === originalDate) {
      setError({ message: "Einen gültigen, geänderten Liefertermin wählen oder den vorhandenen Termin bewusst entfernen." });
      return;
    }
    if (!normalizedReason || normalizedReason.length > 500 || !confirmed) {
      setError({ message: "Begründung angeben und die Terminänderung ausdrücklich bestätigen." });
      return;
    }
    inFlight.current = true;
    writeAttempted.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave({ expectedVersion: order.version, expectedDate: expectedDate || null, reason: normalizedReason, confirmation: "CHANGE_ORDER_EXPECTED_DATE" });
      if (!mounted.current) return;
      changes.markSaved();
      setAttempted(true);
    } catch {
      if (!mounted.current) return;
      setAttempted(true);
      setError({ message: "Terminänderung nicht bestätigt. Dialog schließen und den Serverbestand neu laden, bevor Sie erneut ändern." });
    } finally {
      inFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  return <DocumentDialog open busy={saving} dirty={changes.dirty} onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title="Liefertermin ändern" summary="Termin und Begründung prüfen."
    description={`${order.number}. Die Änderung gilt für die aktive Bestellung und wird vollständig auditiert.`}
    cancelLabel="Schließen" footer={<Button type="submit" form={formId} disabled={saving || attempted}>{saving ? "Wird geändert…" : "Liefertermin verbindlich ändern"}</Button>}>
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
      {attempted && !error ? <p role="status" className="rounded-lg border bg-muted/20 p-4">Liefertermin geändert. Bei veralteter Anzeige den Serverbestand aktualisieren; nicht erneut ändern.</p> : null}
      <dl role="group" aria-label="Terminvergleich" className="grid min-w-0 gap-3 rounded-lg border bg-muted/20 p-4 dialog-sm:grid-cols-2">
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Bisheriger Termin</dt><dd className="mt-1">{originalDate ? dateText(originalDate) : 'Nicht hinterlegt'}</dd></div>
        <div className="min-w-0"><dt className="text-xs text-muted-foreground">Geplanter Termin</dt><dd className="mt-1 font-semibold">{expectedDate ? dateText(expectedDate) : originalDate ? 'Termin wird entfernt' : 'Noch kein Termin gewählt'}</dd></div>
      </dl>
      <form id={formId} noValidate onSubmit={event => void submit(event)} className="min-w-0 space-y-4">
        <fieldset disabled={saving || attempted} className="min-w-0 space-y-4">
          <legend className="sr-only">Lieferterminänderung</legend>
          <label className="block min-w-0 space-y-1 font-medium">Erwarteter Liefertermin<Input aria-label="Neuer erwarteter Liefertermin" type="date" value={expectedDate} onChange={event => changed(() => setExpectedDate(event.target.value))} /></label>
          <p className="text-xs leading-relaxed text-muted-foreground">Das Feld darf leer bleiben, wenn der bisherige Termin bewusst entfernt werden soll.</p>
          <label className="block min-w-0 space-y-1 font-medium">Begründung<Textarea aria-label="Grund der Lieferterminänderung" aria-required="true" aria-invalid={Boolean(error && (!reason.trim() || reason.trim().length > 500))} rows={3} maxLength={500} value={reason} onChange={event => changed(() => setReason(event.target.value))} /></label>
          <label className="flex items-start gap-2 rounded-lg border p-3"><input aria-label="Lieferterminänderung bestätigen" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={confirmed} onChange={event => { if (!controlsLocked()) setConfirmed(event.target.checked); }} /><span>Ich bestätige die Änderung dieses Liefertermins.</span></label>
        </fieldset>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">Es wird keine Nachricht an den Lieferanten versendet. Status, Mengen und Preise bleiben unverändert.</p>
    </div>
  </DocumentDialog>;
}
