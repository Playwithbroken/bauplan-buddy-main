import { useEffect, useState } from 'react';
import { ManagementDocumentDialog } from '@/components/dashboard/ManagementDocumentDialog';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatReportMoney } from '@/domain/reportMoney';
import { normalizeCalculationUnit } from '@/domain/tenderTechnicalMatch';
import { searchCalculationPurchasePrices, type CalculationPurchasePrice, type CalculationPurchasePriceResult } from '@/services/api/projectCosts.api';

const dateLabel = (value: string) => value.split('-').reverse().join('.');
const unitPriceLabel = (value: string) => {
  const [whole, fraction] = value.split('.');
  return `${whole},${fraction.replace(/0+$/, '').padEnd(2, '0')} €`;
};
const ageDays = (date: string, asOfDate: string) => (Date.parse(asOfDate) - Date.parse(date)) / 86400000;

export function CalculationPurchasePricesDialog({ organizationId, title, unit, materialCost, priceOverride, initialSource, onClose, onUse }: {
  organizationId: string; title: string; unit: string; materialCost: string; priceOverride: boolean;
  initialSource?: CalculationPurchasePrice;
  onClose: () => void; onUse: (source: CalculationPurchasePrice) => void;
}) {
  const initialSearch = (initialSource?.item.sku ?? title).trim().slice(0, 100);
  const [search, setSearch] = useState(initialSearch);
  const [request, setRequest] = useState<{ search: string } | null>(initialSearch.length >= 2 ? { search: initialSearch } : null);
  const [result, setResult] = useState<CalculationPurchasePriceResult | 'error' | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [detail, setDetail] = useState<CalculationPurchasePrice | null>(initialSource ?? null);
  const targetUnit = normalizeCalculationUnit(unit);
  const data = result && result !== 'error' ? result : null;
  const selected = data?.entries.find(row => row.id === selectedId);

  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    void searchCalculationPurchasePrices(organizationId, request.search, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult(data); },
      () => { if (!controller.signal.aborted) setResult('error'); },
    );
    return () => controller.abort();
  }, [organizationId, request]);

  const load = (term: string) => {
    setResult(null); setSelectedId(null); setConfirmed(false); setRequest({ search: term });
  };
  const compatible = (source: CalculationPurchasePrice) => Boolean(targetUnit && targetUnit === normalizeCalculationUnit(source.unit));
  const validPrice = (source: CalculationPurchasePrice) => Number(source.effectiveUnitNet) > 0 && Number(source.effectiveUnitNet) <= 1000000;
  const canUse = selected && compatible(selected) && validPrice(selected) && !priceOverride && confirmed;
  if (detail) return <ManagementDocumentDialog organizationId={organizationId} type="supplier_invoice"
    id={detail.invoiceId} number={detail.invoiceNumber} basis="net" returnLabel="Zurück zu Einkaufspreisen"
    onClose={() => setDetail(null)} onRefresh={() => { setDetail(null); if (request) load(request.search); }} />;

  return <DocumentDialog open dirty={false} onOpenChange={open => { if (!open) onClose(); }}
    title="Belegte Einkaufspreise" description={title.trim() || 'Materialkosten für diese Kalkulationsposition'}
    cancelLabel="Schließen" footer={<Button type="button" disabled={!canUse} onClick={() => { if (selected && canUse) onUse(selected); }}>
      Als Materialkosten übernehmen
    </Button>}>
    <div className="min-w-0 space-y-3 text-sm [overflow-wrap:anywhere]">
      <form className="flex items-end gap-2" onSubmit={event => {
        event.preventDefault();
        if (search.trim().length >= 2) load(search.trim());
      }}>
        <label className="grid min-w-0 flex-1 gap-1 font-medium">
          Artikel suchen
          <Input type="search" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} placeholder="Artikelnummer oder Bezeichnung" />
        </label>
        <Button type="submit" disabled={search.trim().length < 2}>Suchen</Button>
      </form>
      <p className="text-muted-foreground">Historisches Rechnungsnetto pro berechneter Einheit. Positionsrabatte und Zuschläge sind enthalten. Separat berechnete Nebenkosten bleiben außen vor.</p>
      {priceOverride && <p className="rounded-md border p-3">Für diese Position ist ein direkter Verkaufspreis hinterlegt. Entferne ihn, wenn du aus den Materialkosten kalkulieren möchtest.</p>}
      {request && !result && <p role="status">Einkaufspreise werden gesucht …</p>}
      {result === 'error' && <p role="alert">Die Einkaufspreise konnten nicht geprüft werden. Starte die Suche erneut.</p>}
      {data && <>
        <p role="status" className="text-muted-foreground">{data.entries.length === 0 ? 'Keine passenden Einkaufspositionen mit Originalbeleg gefunden.'
          : data.hasMore ? 'Die neuesten 25 Treffer. Mit einer genaueren Suche kannst du die Auswahl eingrenzen.'
            : data.entries.length === 1 ? '1 belegter Treffer' : `${data.entries.length} belegte Treffer`}</p>
        <ul className="space-y-2" aria-label="Belegte Einkaufspositionen">{data.entries.map(source => <li key={source.id} className="space-y-2 rounded-lg border p-3">
          <div className="flex flex-wrap justify-between gap-2">
            <div className="min-w-0"><p className="font-semibold">{source.item.sku} · {source.item.name}</p>
              {source.description !== source.item.name && <p className="text-muted-foreground">{source.description}</p>}</div>
            <p className="font-semibold tabular-nums">{unitPriceLabel(source.effectiveUnitNet)} je {source.unit}</p>
          </div>
          <p>{source.supplierName} · {source.supplierInvoiceNumber} · {dateLabel(source.invoiceDate)}</p>
          <p className="text-muted-foreground">{source.quantity.replace('.', ',')} {source.unit} · {formatReportMoney(source.lineNet)} netto
            {source.project && <> · {source.project.number} · {source.project.name}</>}</p>
          {ageDays(source.invoiceDate, data.asOfDate) > 180 && <p className="text-xs text-muted-foreground">Preisstand älter als 180 Tage.</p>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setDetail(source)}>Beleg ansehen</Button>
            {compatible(source) && validPrice(source) && !priceOverride ? <Button type="button" size="sm" variant={selectedId === source.id ? 'default' : 'outline'}
              aria-pressed={selectedId === source.id} onClick={() => { setSelectedId(source.id); setConfirmed(false); }}>
              {selectedId === source.id ? 'Ausgewählt' : 'Für Kalkulation auswählen'}
            </Button> : !compatible(source) && <p className="self-center text-xs text-muted-foreground">Andere Einheit als in der Kalkulation.</p>}
          </div>
        </li>)}</ul>
      </>}
      {selected && <div className="space-y-2 rounded-lg border bg-muted/20 p-3">
        <p className="font-medium">Materialansatz {unitPriceLabel(selected.effectiveUnitNet)} je {selected.unit}</p>
        {materialCost.trim() && <p className="text-muted-foreground">Dieser Wert ersetzt den vorhandenen Materialansatz.</p>}
        <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={confirmed}
          onChange={event => setConfirmed(event.target.checked)} />Ich habe Material, Einheit und aktuelle Konditionen geprüft.</label>
      </div>}
    </div>
  </DocumentDialog>;
}
