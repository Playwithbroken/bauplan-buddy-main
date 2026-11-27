import { useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DialogCancelButton } from "@/components/ui/dialog-safety";
import { useFormChanges } from "@/hooks/useFormChanges";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { CreateProcurementOrderInput, ProcurementOrderOptions } from "@/services/api/procurement.api";

type Props = {
  options: ProcurementOrderOptions;
  onClose: () => void;
  onSave: (input: CreateProcurementOrderInput) => Promise<void>;
};
type Line = { key: number; inventoryItemId: string; quantity: string; unitPrice: string };
const blankLine = (key: number): Line => ({ key, inventoryItemId: "", quantity: "", unitPrice: "" });
const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";
const parseDecimal = (raw: string, digits: number) => {
  const normalized = raw.trim().replace(",", ".");
  const value = Number(normalized);
  return new RegExp(`^\\d+(?:\\.\\d{1,${digits}})?$`).test(normalized) && Number.isFinite(value)
    && value * 10 ** digits <= Number.MAX_SAFE_INTEGER ? value : null;
};

export default function ServerPurchaseOrderDialog({ options, onClose, onSave }: Props) {
  const [supplierId, setSupplierId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [expectedDate, setExpectedDate] = useState("");
  const [costCenter, setCostCenter] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState<NonNullable<CreateProcurementOrderInput["priority"]>>("MEDIUM");
  const [lines, setLines] = useState<Line[]>([blankLine(0)]);
  const nextKey = useRef(1);
  const inFlight = useRef(false);
  const [saving, setSaving] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changes = useFormChanges({ supplierId, projectId, expectedDate, costCenter, deliveryAddress, notes, priority, lines });
  const missingMasterData = !options.suppliers.length || !options.inventoryItems.length;
  const updateLine = (key: number, patch: Partial<Line>) => setLines((current) => current.map((line) => line.key === key ? { ...line, ...patch } : line));
  const parsedLines = lines.map((line) => ({ ...line, quantity: parseDecimal(line.quantity, 3), unitPrice: parseDecimal(line.unitPrice, 4) }));
  const preview = parsedLines.length && parsedLines.every((line) => line.inventoryItemId && line.quantity !== null && line.quantity > 0 && line.unitPrice !== null)
    ? parsedLines.reduce((sum, line) => sum + line.quantity! * line.unitPrice!, 0) : null;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (inFlight.current || attempted) return;
    if (!options.suppliers.some((supplier) => supplier.id === supplierId)) {
      setError("Bitte einen aktiven Lieferanten aus dem Serverbestand auswählen.");
      return;
    }
    if (projectId && !options.projects.some((project) => project.id === projectId)) {
      setError("Bitte ein verfügbares Serverprojekt oder Unternehmen auswählen.");
      return;
    }
    if (expectedDate && (!/^\d{4}-\d{2}-\d{2}$/.test(expectedDate) || Number.isNaN(Date.parse(expectedDate)) || new Date(expectedDate).toISOString().slice(0, 10) !== expectedDate)) {
      setError("Bitte einen gültigen Liefertermin angeben oder das Feld leer lassen.");
      return;
    }
    if (!parsedLines.length || parsedLines.length > 100 || parsedLines.some((line) =>
      !options.inventoryItems.some((item) => item.id === line.inventoryItemId) || line.quantity === null || line.quantity <= 0 || line.unitPrice === null)) {
      setError("Bitte 1 bis 100 vollständige Positionen erfassen: Artikel, positive Menge (maximal drei Nachkommastellen) und nicht negativer Nettopreis (maximal vier Nachkommastellen).");
      return;
    }
    if (new Set(parsedLines.map((line) => line.inventoryItemId)).size !== parsedLines.length) {
      setError("Jeden Artikel nur einmal auswählen; Mengen in einer Position zusammenfassen.");
      return;
    }
    if (preview === null || !Number.isFinite(preview) || preview * 100 > Number.MAX_SAFE_INTEGER) {
      setError("Die Bestellsumme ist zu groß. Mengen und Preise prüfen.");
      return;
    }
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave({ supplierId, ...(projectId ? { projectId } : {}), ...(expectedDate ? { expectedDate } : {}),
        ...(deliveryAddress.trim() ? { deliveryAddress: deliveryAddress.trim() } : {}),
        ...(costCenter.trim() ? { costCenter: costCenter.trim() } : {}), ...(notes.trim() ? { notes: notes.trim() } : {}),
        priority, currency: "EUR", lines: parsedLines.map((line) => ({ inventoryItemId: line.inventoryItemId, quantity: line.quantity!, unitPrice: line.unitPrice! })) });
      setAttempted(true);
      changes.markSaved();
    } catch {
      setAttempted(true);
      setError("Anlage nicht bestätigt. Dialog schließen und Serverbestand prüfen, bevor erneut bestellt wird.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return <Dialog open busy={saving} dirty={changes.dirty} onOpenChange={(open) => { if (!open && !inFlight.current) onClose(); }}>
    <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Zentrale Bestellung anlegen</DialogTitle>
        <DialogDescription>Nur zentrale Stammdaten verwenden. Die Bestellung wird zur Freigabe angelegt; es wird keine Nachricht an den Lieferanten versendet. Alle Preise netto in EUR.</DialogDescription>
      </DialogHeader>
      {missingMasterData ? <p role="alert" className="text-sm text-destructive">Es fehlen aktive Lieferanten oder Artikel im Serverbestand. Diese müssen zuerst zentral angelegt werden.</p> : null}
      <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
        <fieldset disabled={saving || attempted || missingMasterData} className="space-y-4">
          <div className="grid gap-3 dialog-sm:grid-cols-2">
            <label className="text-sm">Lieferant
              <select aria-label="Lieferant" className={selectClass} value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
                <option value="">Bitte auswählen</option>
                {options.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name} · {supplier.code}</option>)}
              </select>
            </label>
            <label className="text-sm">Zuordnung
              <select aria-label="Zuordnung" className={selectClass} value={projectId} onChange={(event) => {
                const nextProjectId = event.target.value;
                setProjectId(nextProjectId);
                setDeliveryAddress(options.projects.find((project) => project.id === nextProjectId)?.deliveryAddress ?? "");
              }}>
                <option value="">Unternehmen (ohne Projekt)</option>
                {options.projects.map((project) => <option key={project.id} value={project.id}>{project.number} · {project.name}</option>)}
              </select>
            </label>
            <label className="text-sm">Gewünschter Liefertermin
              <Input aria-label="Gewünschter Liefertermin" type="date" value={expectedDate} onChange={(event) => setExpectedDate(event.target.value)} />
            </label>
            <label className="text-sm">Kostenstelle (optional)
              <Input aria-label="Kostenstelle" maxLength={120} value={costCenter} onChange={(event) => setCostCenter(event.target.value)} />
            </label>
            <label className="text-sm dialog-sm:col-span-2">Lieferadresse
              <Input aria-label="Lieferadresse" maxLength={500} value={deliveryAddress} onChange={(event) => setDeliveryAddress(event.target.value)} placeholder="Projekt-/Baustellenadresse oder abweichender Lieferort" />
              <span className="mt-1 block text-xs text-muted-foreground">Wird auf Bestellung und Versand-PDF ausgegeben; bei Projektwahl aus der Lieferadresse vorbelegt.</span>
            </label>
            <label className="text-sm">Priorität
              <select aria-label="Priorität" className={selectClass} value={priority} onChange={(event) => setPriority(event.target.value as typeof priority)}>
                <option value="LOW">Niedrig</option><option value="MEDIUM">Normal</option><option value="HIGH">Hoch</option><option value="URGENT">Dringend</option>
              </select>
            </label>
          </div>
          {lines.map((line, index) => <div key={line.key} className="space-y-2 rounded-md border p-3">
            <label className="text-sm">Artikel · Position {index + 1}
              <select aria-label={`Artikel ${index + 1}`} className={selectClass} value={line.inventoryItemId} onChange={(event) => {
                const item = options.inventoryItems.find((candidate) => candidate.id === event.target.value);
                updateLine(line.key, { inventoryItemId: event.target.value, unitPrice: item?.unitPrice ?? "" });
              }}>
                <option value="">Bitte auswählen</option>
                {options.inventoryItems.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.sku} · {item.unit}</option>)}
              </select>
            </label>
            <div className="grid gap-3 dialog-sm:grid-cols-2">
              <label className="text-sm">Menge
                <Input aria-label={`Menge ${index + 1}`} inputMode="decimal" value={line.quantity} onChange={(event) => updateLine(line.key, { quantity: event.target.value })} />
              </label>
              <label className="text-sm">Nettopreis je Einheit (EUR)
                <Input aria-label={`Nettopreis ${index + 1}`} inputMode="decimal" value={line.unitPrice} onChange={(event) => updateLine(line.key, { unitPrice: event.target.value })} />
              </label>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setLines((current) => current.filter((candidate) => candidate.key !== line.key))}>Position {index + 1} entfernen</Button>
          </div>)}
          <Button type="button" variant="outline" disabled={lines.length >= 100} onClick={() => setLines((current) => [...current, blankLine(nextKey.current++)])}>Position hinzufügen</Button>
          <label className="block text-sm">Bestellnotiz
            <Input aria-label="Bestellnotiz" maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </label>
        </fieldset>
        <p className="text-sm font-medium">Nettosumme (Vorschau): {preview !== null && Number.isFinite(preview) ? new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }).format(preview) : "—"}</p>
        <p className="text-xs text-muted-foreground">Vorbelegte Artikelpreise prüfen. Der Server prüft Firmenzugehörigkeit, Stammdaten und Schreibfreigabe beim Speichern erneut.</p>
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        <DialogFooter>
          <DialogCancelButton variant="outline" disabled={saving} onCancel={onClose}>Schließen</DialogCancelButton>
          <Button type="submit" disabled={saving || attempted || missingMasterData}>{saving ? "Wird angelegt…" : "Bestellung zur Freigabe anlegen"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}
