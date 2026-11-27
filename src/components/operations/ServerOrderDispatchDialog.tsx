import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { useFormChanges } from "@/hooks/useFormChanges";
import type { ProcurementOrderRecord, RecordPurchaseOrderDispatchInput } from "@/services/api/procurement.api";
import { readDefaultDocumentOrientation } from "@/domain/documentOrientation";

type Props = {
  order: ProcurementOrderRecord;
  onClose: () => void;
  onSave: (input: RecordPurchaseOrderDispatchInput) => Promise<void>;
};

export default function ServerOrderDispatchDialog({ order, onClose, onSave }: Props) {
  const formId = useId();
  const [channel, setChannel] = useState<RecordPurchaseOrderDispatchInput["channel"]>("EMAIL");
  const [recipient, setRecipient] = useState(order.supplier?.email ?? "");
  const [note, setNote] = useState("");
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(readDefaultDocumentOrientation);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const changes = useFormChanges({ channel, recipient, note, orientation, confirmed });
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
    const normalizedRecipient = recipient.trim();
    const normalizedNote = note.trim();
    if (!normalizedRecipient || normalizedRecipient.length > 320 || normalizedNote.length > 500 || !confirmed) {
      setError({ message: "Empfänger angeben und den bereits erfolgten Versand ausdrücklich bestätigen." });
      return;
    }
    inFlight.current = true; writeAttempted.current = true; setSaving(true); setError(null);
    try {
      await onSave({ expectedOrderVersion: order.version, channel, recipient: normalizedRecipient, note: normalizedNote || undefined, orientation, confirmation: "RECORD_ORDER_DISPATCH" });
      if (!mounted.current) return;
      changes.markSaved();
      setAttempted(true);
    } catch {
      if (!mounted.current) return;
      setAttempted(true);
      setError({ message: "Versandprotokoll nicht bestätigt. Dialog schließen und den Serverbestand neu laden, bevor Sie erneut protokollieren." });
    } finally { inFlight.current = false; if (mounted.current) setSaving(false); }
  };

  return <DocumentDialog open busy={saving} dirty={changes.dirty} onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title="Bestellversand protokollieren" summary="Erfolgten Versand dokumentieren."
    description={`${order.number} · Revision ${order.version}. Die Angaben beziehen sich auf diese Bestellrevision.`}
    cancelLabel="Schließen" footer={<Button type="submit" form={formId} disabled={saving || attempted}>{saving ? "Wird protokolliert…" : "Versand verbindlich protokollieren"}</Button>}>
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
      {attempted && !error ? <p role="status" className="rounded-lg border bg-muted/20 p-4">Versandprotokoll gespeichert. Bei veralteter Anzeige den Serverbestand aktualisieren; nicht erneut protokollieren.</p> : null}
      <p className="rounded-lg border bg-muted/20 p-4 leading-relaxed">Diese Aktion versendet keine E-Mail. Sie dokumentiert einen außerhalb von Bauplan Buddy erfolgten Versand.</p>
      <form id={formId} noValidate onSubmit={event => void submit(event)} className="min-w-0 space-y-4">
        <fieldset disabled={saving || attempted} className="min-w-0 space-y-4">
          <legend className="sr-only">Versandangaben</legend>
          <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
            <label className="block min-w-0 space-y-1 font-medium">Versandweg<select aria-label="Versandweg" className="min-h-11 w-full min-w-0 max-w-full rounded-md border bg-background px-3 py-2 text-sm" value={channel} onChange={event => changed(() => setChannel(event.target.value as RecordPurchaseOrderDispatchInput['channel']))}><option value="EMAIL">E-Mail</option><option value="PORTAL">Lieferantenportal</option><option value="HANDOVER">Persönliche Übergabe</option><option value="OTHER">Anderer Weg</option></select></label>
            <label className="block min-w-0 space-y-1 font-medium">PDF-Seitenformat<select aria-label="PDF-Seitenformat" className="min-h-11 w-full min-w-0 max-w-full rounded-md border bg-background px-3 py-2 text-sm" value={orientation} onChange={event => changed(() => setOrientation(event.target.value as 'portrait' | 'landscape'))}><option value="portrait">Hochformat</option><option value="landscape">Querformat</option></select></label>
          </div>
          <label className="block min-w-0 space-y-1 font-medium">Empfänger<Input aria-label="Empfänger des Bestellversands" aria-required="true" aria-invalid={Boolean(error && (!recipient.trim() || recipient.trim().length > 320))} maxLength={320} value={recipient} onChange={event => changed(() => setRecipient(event.target.value))} /></label>
          <dl role="group" aria-label="Erfasster Versandempfänger" className="min-w-0 space-y-1 rounded-md bg-muted/30 p-3"><dt className="text-xs text-muted-foreground">Empfänger im Protokoll</dt><dd>{recipient.trim() || 'Noch kein Empfänger angegeben'}</dd></dl>
          <label className="block min-w-0 space-y-1 font-medium">Versandnotiz<Textarea aria-label="Notiz zum Bestellversand" rows={3} maxLength={500} value={note} onChange={event => changed(() => setNote(event.target.value))} /></label>
          <label className="flex items-start gap-2 rounded-lg border p-3"><input aria-label="Bestellversand bestätigen" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={confirmed} onChange={event => { if (!controlsLocked()) setConfirmed(event.target.checked); }} /><span>Ich bestätige, dass diese Bestellrevision bereits an den genannten Empfänger versendet oder übergeben wurde.</span></label>
        </fieldset>
      </form>
    </div>
  </DocumentDialog>;
}
