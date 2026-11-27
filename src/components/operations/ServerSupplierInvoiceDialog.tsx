import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { useFormChanges } from "@/hooks/useFormChanges";
import type { CreateSupplierInvoiceInput, ProcurementOrderRecord, SupplierInvoiceRecord } from "@/services/api/procurement.api";
import InvoiceOcrService from "@/services/invoiceOcrService";

type Props = {
  order: ProcurementOrderRecord;
  invoices: SupplierInvoiceRecord[];
  onClose: () => void;
  onSave: (input: CreateSupplierInvoiceInput, original: File) => Promise<void>;
};

const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

function decimal(value: string, digits: number): number | null {
  const raw = value.trim().replace(",", ".");
  if (!new RegExp(`^\\d+(?:\\.\\d{1,${digits}})?$`).test(raw)) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed * 10 ** digits <= Number.MAX_SAFE_INTEGER ? parsed : null;
}

export default function ServerSupplierInvoiceDialog({ order, invoices, onClose, onSave }: Props) {
  const formId = useId();
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceDate, setInvoiceDate] = useState(localToday);
  const [dueDate, setDueDate] = useState("");
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(order.lines.map((line) => [line.id, line.unitPrice])));
  const [saving, setSaving] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState<{ message: string } | null>(null);
  const fields = { invoiceNumber, invoiceDate, dueDate, quantities, prices };
  const fieldChanges = useFormChanges(fields);
  const changes = useFormChanges({ ...fields,
    source: sourceFile ? { name: sourceFile.name, size: sourceFile.size, lastModified: sourceFile.lastModified } : null });
  const inFlight = useRef(false);
  const scanInFlight = useRef(false);
  const writeAttempted = useRef(false);
  const mounted = useRef(true);
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);
  const controlsLocked = () => inFlight.current || scanInFlight.current || writeAttempted.current || attempted;
  const priorQuantities = new Map<string, number>();
  for (const invoice of invoices) {
    if (invoice.purchaseOrderId !== order.id || invoice.status === "REJECTED") continue;
    for (const line of invoice.lines) priorQuantities.set(line.purchaseOrderLineId,
      (priorQuantities.get(line.purchaseOrderLineId) ?? 0) + Number(line.quantity));
  }

  const selectOriginal = (file: File | undefined) => {
    if (!file || controlsLocked()) return;
    setSourceFile(file);
    setScanNotice(null);
    setError(null);
  };

  const scanInvoice = async () => {
    const file = sourceFile;
    if (!file || controlsLocked()) return;
    if (fieldChanges.dirty && !window.confirm("Die lokale Auswertung kann vorhandene Rechnungsangaben ersetzen. Möchten Sie die ausgewählte Originalrechnung wirklich neu auslesen?")) return;
    scanInFlight.current = true;
    setScanning(true);
    setError(null);
    setScanNotice(null);
    try {
      const result = await InvoiceOcrService.getInstance().processInvoicePdf(file);
      if (!mounted.current) return;
      if (!result.success || !result.data) throw new Error(result.error || "Rechnung konnte nicht gelesen werden.");
      const data = result.data;
      if (data.invoiceNumber) setInvoiceNumber(data.invoiceNumber.slice(0, 120));
      if (data.invoiceDate && validDate(data.invoiceDate)) setInvoiceDate(data.invoiceDate);
      if (data.dueDate && validDate(data.dueDate)) setDueDate(data.dueDate);

      const positions = data.positions ?? [];
      if (positions.length === order.lines.length) {
        setQuantities(Object.fromEntries(order.lines.flatMap((line, index) => {
          const value = positions[index]?.quantity;
          return typeof value === "number" && value > 0 ? [[line.id, String(value)]] : [];
        })));
        setPrices((current) => ({ ...current, ...Object.fromEntries(order.lines.flatMap((line, index) => {
          const value = positions[index]?.unitPrice;
          return typeof value === "number" && value >= 0 ? [[line.id, String(value)]] : [];
        })) }));
      }
      const confidence = Number.isFinite(data.confidence) ? `${Math.round(Math.max(0, Math.min(1, data.confidence)) * 100)} % Erkennungssicherheit` : "Erkennungssicherheit unbekannt";
      setScanNotice(`Dokumentauswertung abgeschlossen (${confidence}). ${positions.length === order.lines.length ? "Positionen wurden nach Reihenfolge vorgeschlagen." : "Positionen konnten nicht eindeutig zugeordnet werden."} Vor dem Speichern alles mit dem Originalbeleg vergleichen.`);
    } catch (scanError) {
      if (mounted.current) setError({ message: scanError instanceof Error ? scanError.message : "Rechnung konnte nicht gelesen werden." });
    } finally {
      scanInFlight.current = false;
      if (mounted.current) setScanning(false);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (controlsLocked()) return;
    const number = invoiceNumber.trim();
    if (!number || number.length > 120) {
      setError({ message: "Bitte eine Lieferanten-Rechnungsnummer mit höchstens 120 Zeichen angeben." });
      return;
    }
    if (!sourceFile) {
      setError({ message: "Bitte zuerst die Originalrechnung auswählen. Ohne Originalbeleg ist keine Erfassung möglich." });
      return;
    }
    if (invoices.some((invoice) => invoice.supplierId === order.supplierId && invoice.invoiceNumber.trim() === number)) {
      setError({ message: "Diese Rechnungsnummer ist für den Lieferanten bereits vorhanden. Vorhandenen Beleg prüfen." });
      return;
    }
    if (!validDate(invoiceDate) || !validDate(dueDate) || dueDate < invoiceDate) {
      setError({ message: "Bitte gültige Datumswerte angeben. Die Fälligkeit darf nicht vor dem Rechnungsdatum liegen." });
      return;
    }
    const lines: CreateSupplierInvoiceInput["lines"] = [];
    for (const line of order.lines) {
      const raw = quantities[line.id] ?? "";
      if (!raw.trim()) continue;
      const quantity = decimal(raw, 3);
      const unitPrice = decimal(prices[line.id] ?? "", 4);
      if (quantity === null || quantity <= 0 || unitPrice === null) {
        setError({ message: "Rechnungsmengen müssen größer als null sein (maximal drei Nachkommastellen). Nettopreise dürfen nicht negativ sein (maximal vier Nachkommastellen)." });
        return;
      }
      lines.push({ purchaseOrderLineId: line.id, quantity, unitPrice });
    }
    if (!lines.length) {
      setError({ message: "Bitte mindestens eine Rechnungsmenge eingeben. Leere Mengenfelder werden nicht erfasst." });
      return;
    }
    const net = lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
    if (!Number.isFinite(net) || net * 100 > Number.MAX_SAFE_INTEGER) {
      setError({ message: "Der Rechnungsbetrag ist zu groß. Mengen und Preise prüfen." });
      return;
    }
    inFlight.current = true;
    writeAttempted.current = true;
    setSaving(true);
    setError(null);
    try {
      await onSave({ purchaseOrderId: order.id, expectedOrderVersion: order.version,
        invoiceNumber: number, invoiceDate, dueDate, currency: order.currency, lines }, sourceFile);
      if (!mounted.current) return;
      setAttempted(true);
      changes.markSaved();
      fieldChanges.markSaved();
    } catch {
      if (!mounted.current) return;
      setAttempted(true);
      setError({ message: "Erfassung nicht bestätigt. Dialog schließen und Serverbestand sowie Rechnungsnummer prüfen, bevor erneut erfasst wird." });
    } finally {
      inFlight.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  return (
    <DocumentDialog open busy={saving || scanning} dirty={changes.dirty} onOpenChange={open => { if (!open && !inFlight.current && !scanInFlight.current) onClose(); }}
      title={`Lieferantenrechnung zu ${order.number}`} summary="Netto erfassen."
      description={`Tatsächliche Rechnungswerte in ${order.currency} netto erfassen. Bestellpreise sind vorbelegt und müssen geprüft werden. Der Server gleicht Bestellung, Wareneingang und Rechnung ab. Keine automatische Freigabe oder Zahlung. Grundlage: Serverrevision ${order.version}.`}
      cancelLabel="Schließen"
      footer={<Button type="submit" form={formId} disabled={saving || scanning || attempted || !order.lines.length}>{saving ? "Wird erfasst…" : "Rechnung mit Original zur Prüfung erfassen"}</Button>}>
      <div className="min-w-0 space-y-4 text-sm [overflow-wrap:anywhere]">
        {error ? <p ref={errorRef} role="alert" tabIndex={-1} className="rounded-lg border border-destructive/50 bg-destructive/5 p-4 focus-visible:ring-2 focus-visible:ring-ring">{error.message}</p> : null}
        {scanning ? <p role="status">Rechnung wird lokal gelesen…</p> : null}
        {scanNotice ? <p role="status" className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4">{scanNotice}</p> : null}
        {attempted && !error ? <p role="status" className="rounded-lg border bg-muted/20 p-4">Lieferantenrechnung zur Prüfung erfasst. Keine automatische Freigabe oder Zahlung.</p> : null}
        <form id={formId} noValidate onSubmit={event => void submit(event)} className="min-w-0 space-y-4">
          <fieldset disabled={saving || scanning || attempted} className="space-y-4">
            <div className="rounded-md border border-dashed p-3">
              <label className="block space-y-2 text-sm font-medium">
                Originalrechnung auswählen
                <Input
                  aria-label="Rechnungsdatei zum Auslesen"
                  type="file"
                  accept="application/xml,text/xml,application/pdf,image/png,image/jpeg,image/tiff,.xml,.pdf,.png,.jpg,.jpeg,.tif,.tiff"
                  disabled={scanning || saving || attempted}
                  onChange={event => selectOriginal(event.target.files?.[0])}
                />
              </label>
              {sourceFile ? <div role="note" aria-label="Gewählter Originalbeleg" className="my-3 rounded-md bg-muted/30 p-3"><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{sourceFile.name}</p></div> : null}
              <p className="my-2 text-xs text-muted-foreground">Die Dateiauswahl ändert keine Rechnungsangaben. Zum Auslesen die separate Aktion starten; vor der Erfassung alles mit dem gewählten Original vergleichen.</p>
              <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={!sourceFile || scanning || saving || attempted} onClick={() => void scanInvoice()}>{scanning ? "Wird lokal ausgelesen…" : "Rechnung lokal auslesen"}</Button>
              <p className="mt-2 text-xs text-muted-foreground">XRechnung/XML und PDF-Text werden direkt gelesen, Scans und Bilder lokal per OCR verarbeitet. Der Beleg wird dadurch nicht automatisch freigegeben.</p>
            </div>
            <label className="block space-y-1 text-sm font-medium">Lieferanten-Rechnungsnummer
              <Input aria-label="Lieferanten-Rechnungsnummer" maxLength={120} required value={invoiceNumber} onChange={event => { if (controlsLocked()) return; setInvoiceNumber(event.target.value); }} />
            </label>
            <div className="grid gap-3 dialog-sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium">Rechnungsdatum
                <Input aria-label="Rechnungsdatum" type="date" required value={invoiceDate} onChange={event => { if (controlsLocked()) return; setInvoiceDate(event.target.value); }} />
              </label>
              <label className="space-y-1 text-sm font-medium">Fällig am
                <Input aria-label="Fällig am" type="date" required min={invoiceDate} value={dueDate} onChange={event => { if (controlsLocked()) return; setDueDate(event.target.value); }} />
              </label>
            </div>
            {order.lines.map((line) => {
              const name = line.inventoryItem?.name ?? line.inventoryItemId;
              return <div key={line.id} className="space-y-2 rounded-md border p-3 text-sm">
                <p className="font-medium">{name}</p>
                <p className="text-muted-foreground">Bestellt {line.quantity} · Erhalten {line.receivedQuantity} · Bereits berechnet {Math.round((priorQuantities.get(line.id) ?? 0) * 1000) / 1000} {line.inventoryItem?.unit ?? ""}</p>
                <div className="grid gap-3 dialog-sm:grid-cols-2">
                  <label>Rechnungsmenge
                    <Input aria-label={`Rechnungsmenge ${name}`} inputMode="decimal" placeholder="Leer = nicht enthalten" value={quantities[line.id] ?? ""} onChange={event => { if (controlsLocked()) return; setQuantities(current => ({ ...current, [line.id]: event.target.value })); }} />
                  </label>
                  <label>Nettopreis je Einheit ({order.currency})
                    <Input aria-label={`Nettopreis ${name}`} inputMode="decimal" value={prices[line.id] ?? ""} onChange={event => { if (controlsLocked()) return; setPrices(current => ({ ...current, [line.id]: event.target.value })); }} />
                  </label>
                </div>
              </div>;
            })}
          </fieldset>
          <p className="text-xs text-muted-foreground">Abweichende Mengen und Preise werden unverändert zur Prüfung übermittelt. Dies ist die Netto-Erfassung für den Einkaufsabgleich, keine vollständige Steuerbuchung.</p>
        </form>
      </div>
    </DocumentDialog>
  );
}
