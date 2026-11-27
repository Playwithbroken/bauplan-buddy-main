import { useEffect, useState } from 'react';
import { ManagementDocumentDialog } from '@/components/dashboard/ManagementDocumentDialog';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { formatReportMoney } from '@/domain/reportMoney';
import { quotesApi, type QuotePurchaseCostSources } from '@/services/api/quotes.api';
import { useAuth } from '@/contexts/AuthContext';
import { CalculationArchiveControls } from './CalculationArchiveControls';
import { useCalculationArchive } from '@/hooks/useCalculationArchive';

type Props = { organizationId: string; quoteId: string; quoteNumber: string; onClose: () => void };
type InvoicePointer = Pick<QuotePurchaseCostSources['sources'][number]['evidence'], 'invoiceId' | 'invoiceNumber' | 'originalSha256'>;
const unitPrice = new Intl.NumberFormat('de-DE', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 4,
});
const decimal = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 8 });

function CalculationDetails({ row, onShowInvoice }: { row: NonNullable<QuotePurchaseCostSources['calculations']>[number];
  onShowInvoice: (invoice: InvoicePointer) => void }) {
  const { basis, position, title, unit } = row;
  const { inputs } = basis;
  const fields: [string, string][] = [
    ['Material je Einheit', unitPrice.format(Number(inputs.materialCost))],
    ['Arbeitszeit je Einheit', `${decimal.format(Number(inputs.laborHours))} h`],
    ['Lohnkostensatz je Stunde', formatReportMoney(inputs.laborRate)],
    ['Geräte je Einheit', unitPrice.format(Number(inputs.equipmentCost))],
    ['Fremdleistung je Einheit', unitPrice.format(Number(inputs.subcontractorCost))],
    ['Gemeinkosten je Einheit', `${formatReportMoney(basis.overheadPerUnit)} · ${decimal.format(Number(inputs.overheadPercent))} %`],
    ['Risiko je Einheit', `${formatReportMoney(basis.riskPerUnit)} · ${decimal.format(Number(inputs.riskPercent))} %`],
    ['Verkaufspreis je Einheit', unitPrice.format(Number(basis.salesPerUnit))],
    ['Verkauf netto', formatReportMoney(basis.salesNet)],
  ];
  if (basis.markupPerUnit !== null) fields.push(
    ['Gewinnzuschlag je Einheit', `${formatReportMoney(basis.markupPerUnit)} · ${decimal.format(Number(inputs.marginPercent))} %`],
  );
  if (basis.plannedNet !== null && basis.plannedResult !== null) fields.push(
    ['Sollkosten der Position', formatReportMoney(basis.plannedNet)],
    ['Geplantes Ergebnis', formatReportMoney(basis.plannedResult)],
  );
  return <details className="rounded-lg border p-3">
    <summary className="cursor-pointer font-semibold">Position {position} · {title}</summary>
    <p className="mt-2 text-muted-foreground">{decimal.format(Number(basis.quantity))} {unit} · {basis.salesMode === 'direct' ? 'Direkter Verkaufspreis' : 'Aus Kosten kalkuliert'}</p>
    {basis.plannedNet === null && <p className="mt-2 text-muted-foreground">Keine Sollkosten erfasst.</p>}
    {basis.laborExperience && <p className="mt-2 text-muted-foreground">
      Arbeitszeit aus {basis.laborExperience.projectNumber} · {basis.laborExperience.quoteNumber} · Position {basis.laborExperience.position}
      {Array.isArray(basis.laborExperience.bookingIds) && ` · ${basis.laborExperience.bookingIds.length} freigegebene Buchungen`}
    </p>}
    {basis.materialExperience && Array.isArray(basis.materialExperience.evidence) && <div className="mt-2 space-y-1">
      <p className="text-muted-foreground">Materialansatz aus {basis.materialExperience.projectNumber} · {basis.materialExperience.quoteNumber} · Position {basis.materialExperience.position}</p>
      <ul className="space-y-1">{basis.materialExperience.evidence.map(proof => <li key={proof.entryId} className="flex flex-wrap items-center gap-x-2">
        <span>{formatReportMoney(proof.assignedNet)} · {proof.supplierInvoiceNumber}</span>
        <Button type="button" size="sm" variant="link" className="min-h-9 px-0"
          onClick={() => onShowInvoice(proof)}>Eingangsrechnung öffnen</Button>
      </li>)}</ul>
    </div>}
    <dl className="mt-3 grid gap-3 dialog-sm:grid-cols-2">{fields.map(([label, amount]) => <div key={label}>
      <dt className="text-muted-foreground">{label}</dt><dd className="font-medium tabular-nums">{amount}</dd>
    </div>)}</dl>
  </details>;
}

export function QuotePurchaseCostSourcesDialog({ organizationId, quoteId, quoteNumber, onClose }: Props) {
  const { user } = useAuth();
  const archive = useCalculationArchive(organizationId, user?.id);
  const [data, setData] = useState<QuotePurchaseCostSources | 'error' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [invoice, setInvoice] = useState<InvoicePointer | null>(null);
  useEffect(() => {
    const request = new AbortController();
    void quotesApi.getPurchaseCostSources(organizationId, quoteId, { signal: request.signal }).then(
      result => { if (!request.signal.aborted) setData(result); },
      () => { if (!request.signal.aborted) setData('error'); },
    );
    return () => request.abort();
  }, [organizationId, quoteId, attempt]);

  if (invoice) return <ManagementDocumentDialog
    organizationId={organizationId} type="supplier_invoice" id={invoice.invoiceId} number={invoice.invoiceNumber}
    basis="net" expectedOriginalSha256={invoice.originalSha256} returnLabel="Zurück zu den Einkaufsbelegen"
    onClose={() => setInvoice(null)} onRefresh={() => setInvoice(null)}
  />;
  return <DocumentDialog open dirty={false} onOpenChange={open => { if (!open) onClose(); }}
    title="Kalkulation und Einkaufsbelege" description={data && data !== 'error' ? data.quoteNumber : quoteNumber}
    cancelLabel="Schließen" footer={null}>
    <div className="space-y-3 text-sm [overflow-wrap:anywhere]">
      {data === null && <p role="status">Kalkulation und Einkaufsbelege werden geladen …</p>}
      {data === 'error' && <div role="alert" className="space-y-2">
        <p>Die internen Nachweise konnten nicht geladen werden. Prüfe bitte die Verbindung und deine Berechtigung.</p>
        <Button type="button" variant="outline" onClick={() => { setData(null); setAttempt(value => value + 1); }}>Erneut laden</Button>
      </div>}
      {data && data !== 'error' && <>
        <section aria-label="Gespeicherte Kalkulation" className="space-y-2">
          <h3 className="font-semibold">Gespeicherte Kalkulation</h3>
          {data.calculations?.length ? <>
            <p className="text-muted-foreground">Sollwerte aus den beim Speichern erfassten Ansätzen.</p>
            {data.calculations.map(row => <CalculationDetails key={row.positionId} row={row} onShowInvoice={setInvoice} />)}
          </> : <p className="text-muted-foreground">Für dieses Angebot ist keine Kalkulationsgrundlage hinterlegt.</p>}
        </section>
        {data.calculations?.length ? <CalculationArchiveControls controller={archive} quoteId={quoteId} /> : null}
        {(data.sources.length > 0 || !data.calculations?.some(row => row.basis.materialExperience)) && <section aria-label="Einkaufsbelege" className="space-y-2 border-t pt-3">
        <h3 className="font-semibold">Einkaufsbelege</h3>
        {data.sources.length ? <>
        <p className="text-muted-foreground">Interne Materialpreise zum Zeitpunkt der Übernahme in die Kalkulation.</p>
        <ul className="space-y-3">{data.sources.map(({ positionId, position, evidence }) => <li key={positionId} className="space-y-2 rounded-lg border p-3">
          <div className="flex flex-wrap justify-between gap-2">
            <p className="font-semibold">Position {position} · {evidence.sku} · {evidence.itemName}</p>
            <p className="font-semibold tabular-nums">{unitPrice.format(Number(evidence.effectiveUnitNet))} je {evidence.unit}</p>
          </div>
          <p>{evidence.supplierName} · {evidence.supplierInvoiceNumber} · {evidence.invoiceDate.split('-').reverse().join('.')}</p>
          <p className="text-muted-foreground">{evidence.quantity.replace('.', ',')} {evidence.unit} berechnet · {formatReportMoney(evidence.lineNet)} netto</p>
          <Button type="button" variant="outline" onClick={() => setInvoice(evidence)}>Eingangsrechnung öffnen</Button>
        </li>)}</ul>
      </> : <p>Für dieses Angebot sind keine Einkaufsbelege hinterlegt.</p>}
        </section>}
      </>}
    </div>
  </DocumentDialog>;
}
