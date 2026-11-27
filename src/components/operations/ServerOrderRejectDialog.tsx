import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { useFormChanges } from "@/hooks/useFormChanges";
import type { RejectProcurementOrderInput, ProcurementOrderRecord } from "@/services/api/procurement.api";

type Props = { order: Pick<ProcurementOrderRecord, "id" | "number" | "version"> & { supplier?: ProcurementOrderRecord["supplier"] }; onClose: () => void; onSave: (input: RejectProcurementOrderInput) => Promise<void> };

export default function ServerOrderRejectDialog({ order, onClose, onSave }: Props) {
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
    if (!normalizedReason || normalizedReason.length > 500 || !confirmed) { setError({ message: "Begründung angeben und die Ablehnung ausdrücklich bestätigen." }); return; }
    inFlight.current = true; writeAttempted.current = true; setSaving(true); setError(null);
    try {
      await onSave({ expectedVersion: order.version, reason: normalizedReason, confirmation: "REJECT_PURCHASE_ORDER" });
      if (!mounted.current) return;
      changes.markSaved(); setAttempted(true);
    } catch { if (!mounted.current) return; setAttempted(true); setError({ message: "Ablehnung nicht bestätigt. Dialog schließen, Serverbestand neu laden und den Bestellstatus prüfen." }); }
    finally { inFlight.current = false; if (mounted.current) setSaving(false); }
  };
  return <DocumentDialog open busy={saving} dirty={changes.dirty} width="max-w-xl" onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title="Bestellanforderung ablehnen" summary="Ablehnung begründen."
    description={`${order.number} · Revision ${order.version} · ${order.supplier?.name ?? "Lieferant"}. Prüfen Sie die Anforderung und begründen Sie die Ablehnung.`} cancelLabel="Schließen"
    footer={<Button type="submit" form={formId} variant="destructive" disabled={saving || attempted}>{saving ? "Wird abgelehnt…" : "Bestellanforderung verbindlich ablehnen"}</Button>}>
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
      {attempted && !error ? <p role="status" className="rounded-lg border bg-muted/20 p-4">Bestellanforderung abgelehnt. Den bestätigten Status im Serverbestand prüfen; nicht erneut ablehnen.</p> : null}
      <section aria-label="Folgen der Aktion" className="min-w-0 space-y-2 rounded-lg border bg-muted/20 p-4"><h3 className="text-base font-semibold leading-6">Folgen der Ablehnung</h3><p className="leading-relaxed">Die Anforderung bleibt als abgelehnter Beleg erhalten und wird nicht an den Lieferanten gesendet. Nur Anforderungen, die noch auf Freigabe warten, können abgelehnt werden.</p></section>
      <form id={formId} noValidate onSubmit={event => void submit(event)} className="min-w-0 space-y-4">
        <fieldset disabled={saving || attempted} className="min-w-0 space-y-4">
          <legend className="sr-only">Bestellablehnung</legend>
          <label className="block min-w-0 space-y-1 font-medium">Begründung<Textarea aria-label="Bestellablehnungsgrund" aria-required="true" aria-invalid={Boolean(error && (!reason.trim() || reason.trim().length > 500))} rows={4} maxLength={500} value={reason} onChange={event => { if (controlsLocked()) return; setReason(event.target.value); setConfirmed(false); }} /></label>
          <label className="flex items-start gap-2 rounded-lg border p-3"><input aria-label="Bestellablehnung bestätigen" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={confirmed} onChange={event => { if (!controlsLocked()) setConfirmed(event.target.checked); }} /><span>Ich bestätige die Ablehnung dieser Bestellanforderung.</span></label>
        </fieldset>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">Es wird nichts gelöscht, bestellt oder im Lager gebucht. Grund, Bearbeiter und Revision werden zentral protokolliert.</p>
    </div>
  </DocumentDialog>;
}
