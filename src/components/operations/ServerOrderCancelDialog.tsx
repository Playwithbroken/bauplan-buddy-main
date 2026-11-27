import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { useFormChanges } from "@/hooks/useFormChanges";
import type { CancelProcurementOrderInput, ProcurementOrderRecord } from "@/services/api/procurement.api";

type Props = { order: Pick<ProcurementOrderRecord, "id" | "number" | "version">; onClose: () => void; onSave: (input: CancelProcurementOrderInput) => Promise<void> };

export default function ServerOrderCancelDialog({ order, onClose, onSave }: Props) {
  const formId = useId();
  const [reason, setReason] = useState(""); const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false); const [attempted, setAttempted] = useState(false); const [error, setError] = useState<{ message: string } | null>(null);
  const changes = useFormChanges({ reason, confirmed });
  const inFlight = useRef(false); const writeAttempted = useRef(false); const mounted = useRef(true); const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const controlsLocked = () => inFlight.current || writeAttempted.current || attempted;
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (controlsLocked()) return;
    const normalizedReason = reason.trim();
    if (!normalizedReason || normalizedReason.length > 500 || !confirmed) { setError({ message: "Begründung angeben und das Storno ausdrücklich bestätigen." }); return; }
    inFlight.current = true; writeAttempted.current = true; setSaving(true); setError(null);
    try {
      await onSave({ expectedVersion: order.version, reason: normalizedReason, confirmation: "CANCEL_PURCHASE_ORDER" });
      if (!mounted.current) return;
      changes.markSaved(); setAttempted(true);
    } catch { if (!mounted.current) return; setAttempted(true); setError({ message: "Storno nicht bestätigt. Dialog schließen, Serverbestand neu laden und Bestellstatus sowie Folgebelege prüfen." }); }
    finally { inFlight.current = false; if (mounted.current) setSaving(false); }
  };
  return <DocumentDialog open busy={saving} dirty={changes.dirty} width="max-w-xl" onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title="Bestellung stornieren" summary="Storno begründen."
    description={`${order.number} · Revision ${order.version}. Prüfen Sie die Bestellung und begründen Sie das Storno.`} cancelLabel="Schließen"
    footer={<Button type="submit" form={formId} variant="destructive" disabled={saving || attempted}>{saving ? "Wird storniert…" : "Bestellung verbindlich stornieren"}</Button>}>
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
      {attempted && !error ? <p role="status" className="rounded-lg border bg-muted/20 p-4">Bestellung storniert. Den bestätigten Status im Serverbestand prüfen; nicht erneut stornieren.</p> : null}
      <section aria-label="Folgen der Aktion" className="min-w-0 space-y-2 rounded-lg border bg-muted/20 p-4"><h3 className="text-base font-semibold leading-6">Folgen des Stornos</h3><p className="leading-relaxed">Die Bestellung wird als storniert geführt. Beleg und Positionen bleiben erhalten. Bereits erfasste Wareneingänge oder zugeordnete Rechnungen verhindern das Storno.</p></section>
      <form id={formId} noValidate onSubmit={event => void submit(event)} className="min-w-0 space-y-4">
        <fieldset disabled={saving || attempted} className="min-w-0 space-y-4">
          <legend className="sr-only">Bestellstorno</legend>
          <label className="block min-w-0 space-y-1 font-medium">Begründung<Textarea aria-label="Stornogrund" aria-required="true" aria-invalid={Boolean(error && (!reason.trim() || reason.trim().length > 500))} rows={4} maxLength={500} value={reason} onChange={event => { if (controlsLocked()) return; setReason(event.target.value); setConfirmed(false); }} /></label>
          <label className="flex items-start gap-2 rounded-lg border p-3"><input aria-label="Bestellstorno bestätigen" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={confirmed} onChange={event => { if (!controlsLocked()) setConfirmed(event.target.checked); }} /><span>Ich bestätige das Storno dieser Bestellung.</span></label>
        </fieldset>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">Es wird keine Bestellung oder Position gelöscht und keine Nachricht versendet. Das Storno wird zentral protokolliert.</p>
    </div>
  </DocumentDialog>;
}
