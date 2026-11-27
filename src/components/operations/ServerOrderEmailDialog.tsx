import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { useFormChanges } from "@/hooks/useFormChanges";
import type { ProcurementOrderRecord, QueuePurchaseOrderEmailInput } from "@/services/api/procurement.api";
import { readDefaultDocumentOrientation } from "@/domain/documentOrientation";

type Props = { order: ProcurementOrderRecord; onClose: () => void; onSave: (input: QueuePurchaseOrderEmailInput) => Promise<void> };
const createIdempotencyKey = () => typeof globalThis.crypto?.randomUUID === "function"
  ? globalThis.crypto.randomUUID()
  : `email-${Date.now()}-${Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), (value) => value.toString(16).padStart(2, "0")).join("")}`;

export default function ServerOrderEmailDialog({ order, onClose, onSave }: Props) {
  const formId = useId();
  const [idempotencyKey] = useState(createIdempotencyKey);
  const inFlight = useRef(false);
  const writeAttempted = useRef(false);
  const mounted = useRef(true);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const [recipient, setRecipient] = useState(order.supplier?.email ?? "");
  const [subject, setSubject] = useState(`Bestellung ${order.number} – Revision ${order.version}`);
  const [note, setNote] = useState("");
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(readDefaultDocumentOrientation);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const changes = useFormChanges({ recipient, subject, note, orientation, confirmed });
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const controlsLocked = () => inFlight.current || writeAttempted.current || attempted;
  const changed = (update: () => void) => { if (controlsLocked()) return; update(); setConfirmed(false); };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (controlsLocked()) return;
    const normalizedRecipient = recipient.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedRecipient) || normalizedRecipient.length > 254 || subject.trim().length > 200 || note.trim().length > 500 || !confirmed) {
      setError({ message: "Gültige E-Mail-Adresse angeben und den Versandauftrag ausdrücklich bestätigen." }); return;
    }
    inFlight.current = true; writeAttempted.current = true; setSaving(true); setError(null);
    try {
      await onSave({ expectedOrderVersion: order.version, idempotencyKey, recipient: normalizedRecipient, subject: subject.trim() || undefined, note: note.trim() || undefined, orientation, confirmation: "QUEUE_ORDER_EMAIL" });
      if (!mounted.current) return;
      setAttempted(true);
      changes.markSaved();
    } catch { if (!mounted.current) return; setAttempted(true); setError({ message: "Versandauftrag nicht bestätigt. Bitte schließen und den Serverbestand neu laden." }); }
    finally { inFlight.current = false; if (mounted.current) setSaving(false); }
  };
  return <DocumentDialog open busy={saving} dirty={changes.dirty} onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title="Bestellung per E-Mail senden" summary="Empfänger und Versandauftrag prüfen."
    description={`${order.number} · Revision ${order.version}. Sie beauftragen den Versand dieser Bestellrevision als PDF per E-Mail.`}
    cancelLabel="Schließen" footer={<Button type="submit" form={formId} disabled={saving || attempted}>{saving ? "Wird eingeplant…" : "PDF erstellen und Versand beauftragen"}</Button>}>
    <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
      {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
      {attempted && !error ? <p role="status" className="rounded-lg border bg-muted/20 p-4">Versandauftrag gespeichert. Den tatsächlichen Versandstatus in der Bestellung prüfen; nicht erneut beauftragen.</p> : null}
      <p className="rounded-lg border bg-muted/20 p-4 leading-relaxed">Ein gespeicherter Versandauftrag ist noch keine bestätigte Zustellung. Den Versandstatus prüfen Sie anschließend in der Bestellung.</p>
      <form id={formId} noValidate onSubmit={event => void submit(event)} className="min-w-0 space-y-4">
        <fieldset disabled={saving || attempted} className="min-w-0 space-y-4">
          <legend className="sr-only">E-Mail-Versandauftrag</legend>
          <label className="block min-w-0 space-y-1 font-medium">Empfänger<Input aria-label="E-Mail-Empfänger" type="email" aria-required="true" aria-invalid={Boolean(error && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.trim()) || recipient.trim().length > 254))} maxLength={254} value={recipient} onChange={event => changed(() => setRecipient(event.target.value))} /></label>
          <label className="block min-w-0 space-y-1 font-medium">Betreff<Input aria-label="E-Mail-Betreff" maxLength={200} value={subject} onChange={event => changed(() => setSubject(event.target.value))} /></label>
          <dl role="group" aria-label="Versandangaben prüfen" className="grid min-w-0 gap-3 rounded-md bg-muted/30 p-3 dialog-sm:grid-cols-2"><div className="min-w-0"><dt className="text-xs text-muted-foreground">Empfänger im Versandauftrag</dt><dd className="mt-1">{recipient.trim().toLowerCase() || 'Noch kein Empfänger angegeben'}</dd></div><div className="min-w-0"><dt className="text-xs text-muted-foreground">Betreff im Versandauftrag</dt><dd className="mt-1">{subject.trim() || 'Wird aus der Bestellung ergänzt'}</dd></div></dl>
          <label className="block min-w-0 space-y-1 font-medium">Begleitnotiz<Textarea aria-label="E-Mail-Begleitnotiz" rows={3} maxLength={500} value={note} onChange={event => changed(() => setNote(event.target.value))} /></label>
          <label className="block min-w-0 space-y-1 font-medium">PDF-Seitenformat<select aria-label="PDF-Seitenformat" className="min-h-11 w-full min-w-0 max-w-full rounded-md border bg-background px-3 py-2 text-sm" value={orientation} onChange={event => changed(() => setOrientation(event.target.value as 'portrait' | 'landscape'))}><option value="portrait">Hochformat</option><option value="landscape">Querformat</option></select></label>
          <label className="flex items-start gap-2 rounded-lg border p-3"><input aria-label="E-Mail-Versand bestätigen" type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={confirmed} onChange={event => { if (!controlsLocked()) setConfirmed(event.target.checked); }} /><span>Ich beauftrage den Versand dieser Bestellrevision an den genannten Empfänger.</span></label>
        </fieldset>
      </form>
    </div>
  </DocumentDialog>;
}
