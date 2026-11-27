import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { DocumentInboxRecord, ReprocessDocumentInboxInput } from "@/services/api/procurement.api";

type Props = {
  item: Pick<DocumentInboxRecord, "fileName" | "updatedAt">;
  onClose: () => void;
  onSave: (input: ReprocessDocumentInboxInput) => Promise<void>;
};

export default function DocumentInboxReprocessDialog({ item, onClose, onSave }: Props) {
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
    if (normalizedReason.length < 3 || normalizedReason.length > 500 || !confirmed) {
      setError("Begründung angeben und das erneute Auslesen ausdrücklich bestätigen.");
      return;
    }
    inFlight.current = true; setSaving(true); setError(null);
    try {
      await onSave({ expectedUpdatedAt: item.updatedAt, reason: normalizedReason, confirmation: "REPROCESS_DOCUMENT_INBOX_ITEM" });
      setAttempted(true);
    } catch {
      setAttempted(true);
      setError("Neustart nicht bestätigt. Dialog schließen und den Dokumenteneingang neu laden, bevor Sie erneut handeln.");
    } finally { inFlight.current = false; setSaving(false); }
  };

  return <Dialog open onOpenChange={(open) => { if (!open && !inFlight.current) onClose(); }}>
    <DialogContent className="max-w-lg">
      <DialogHeader>
        <DialogTitle>Dokument erneut auslesen</DialogTitle>
        <DialogDescription>{item.fileName}. Das unveränderte Original wird erneut durch PDF-Textanalyse oder OCR verarbeitet.</DialogDescription>
      </DialogHeader>
      <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
        <fieldset disabled={saving || attempted} className="space-y-3">
          <label className="block text-sm">Begründung
            <Input aria-label="Begründung für erneutes Auslesen" maxLength={500} value={reason} onChange={(event) => { setReason(event.target.value); setConfirmed(false); }} placeholder="z. B. Scan gedreht oder Positionen unvollständig" />
          </label>
          <label className="flex items-start gap-2 text-sm"><input aria-label="Erneutes Auslesen bestätigen" type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span>Ich bestätige, dass dieser Beleg erneut ausgelesen werden soll.</span></label>
        </fieldset>
        <p className="text-xs text-muted-foreground">Originaldatei und Prüfsumme bleiben unverändert. Grund, Bearbeiter und vorheriger Erkennungsstand werden zentral protokolliert. Es erfolgt keine automatische Buchung.</p>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={saving} onClick={onClose}>Schließen</Button>
          <Button type="submit" disabled={saving || attempted}>{saving ? "Wird eingereiht…" : "Erneut sicher auslesen"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
