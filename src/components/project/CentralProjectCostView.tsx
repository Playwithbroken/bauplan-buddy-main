import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ManagementDocumentDialog } from '@/components/dashboard/ManagementDocumentDialog';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import ServerInvoiceReviewDialog from '@/components/operations/ServerInvoiceReviewDialog';
import { ApiError } from '@/services/apiClient';
import { getProjectCostReport, getProjectInvoiceCostEvidence, type ProjectCostCategory, type ProjectCostEntry,
  type ProjectCostReport, type ProjectInvoiceCostEvidence } from '@/services/api/projectCosts.api';
import { formatReportMoney } from '@/domain/reportMoney';
import { buildActualCostLearningBasis } from '@/domain/actualCostLearning';
import PurchaseSectionEditor from './PurchaseSectionEditor';
import { getPurchasePositions, type PurchasePositionReport } from '@/services/api/projectPurchasePositions.api';
import { PurchaseOfferComparison, PurchaseOfferEditor } from './PurchaseOfferPositions';
import { PositionExperienceReviewDialog } from './PositionExperienceReviewDialog';

const categories: Record<ProjectCostCategory, string> = { PURCHASE_POSITION: 'Bestellpositionen', FREIGHT: 'Fracht / Transport', SETUP: 'Rüstkosten', COATING: 'Beschichtung', MATERIAL_SURCHARGE: 'Materialzuschläge', DIRECT_INVOICE: 'Rechnungen ohne Bestellung' };
const methods = { ORDER_LINE: 'Bestellposition', DIRECT: 'Direkt zugeordnet', EQUAL_ORDERS: 'Gleichmäßig je Bestellung', PROPORTIONAL_NET: 'Nach Bestell-Nettowert', DIRECT_PROJECT: 'Direkt zum Bauvorhaben' };
const statuses = { APPROVED: 'Freigegeben', PAID: 'Als bezahlt markiert', PENDING_REVIEW: 'In Prüfung – keine Istkosten' };
const money = (value: string, currency: string) => currency === 'EUR' ? formatReportMoney(value) : formatReportMoney(value).replace('€', currency);
type Props = { projectId: string; organizationId: string };
export default function CentralProjectCostView(props: Props) {
  return <ProjectCostContent key={`${props.organizationId}/${props.projectId}`} {...props} />;
}
function ProjectCostContent({ projectId, organizationId }: Props) {
  const [data, setData] = useState<ProjectCostReport | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [currency, setCurrency] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('approved');
  const [detail, setDetail] = useState<ProjectCostEntry | null>(null);
  const [purchaseInvoiceId, setPurchaseInvoiceId] = useState<string | null>(null);
  const [learningOpen, setLearningOpen] = useState(false);
  const [positions, setPositions] = useState<PurchasePositionReport | 'error' | null>(null);
  const [positionRevision, setPositionRevision] = useState(0);
  const [positionRow, setPositionRow] = useState<ProjectCostEntry | null>(null);
  const [positionOpen, setPositionOpen] = useState(false);
  const [positionNotice, setPositionNotice] = useState(false);
  const [materialReview, setMaterialReview] = useState<{ positionId: string; title: string } | null>(null);
  useEffect(() => {
    let active = true; const controller = new AbortController();
    setData(null); setFailed(false); setDetail(null); setPurchaseInvoiceId(null);
    void getProjectCostReport(projectId, organizationId, { signal: controller.signal }).then(report => {
      if (active) { setData(report); setCurrency(previous => report.totals.some(total => total.currency === previous) ? previous : report.totals[0]?.currency ?? ''); }
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; controller.abort(); };
  }, [projectId, organizationId, revision]);
  useEffect(() => {
    const request = new AbortController();
    setPositions(null); setPositionRow(null);
    void getPurchasePositions(projectId, organizationId, { signal: request.signal }).then(
      report => { if (!request.signal.aborted) setPositions(report); },
      () => { if (!request.signal.aborted) setPositions('error'); },
    );
    return () => request.abort();
  }, [projectId, organizationId, revision, positionRevision]);
  const refresh = () => setRevision(value => value + 1);
  if (failed) return <div role="alert" className="space-y-3 rounded-lg border p-4"><p>Die zentralen Projektkosten konnten nicht verlässlich geladen werden. Berechtigung, Verbindung und Belegzuordnung prüfen. Es werden keine lokalen Ersatzwerte oder Nullkosten angezeigt.</p><Button variant="outline" onClick={refresh}>Erneut laden</Button></div>;
  if (!data) return <p role="status">Zentrale Rechnungen und Kostenanteile werden geprüft…</p>;
  const total = data.totals.find(total => total.currency === currency);
  const positionReport = positions === 'error' ? null : positions;
  const positionEntries = new Map(positionReport?.entries.map(entry => [entry.entryId, entry]));
  const selectedPositionEntry = positionRow ? positionEntries.get(positionRow.id) : undefined;
  const visible = data.entries.filter(row => row.currency === currency && (filter === 'all' || (filter === 'review') === (row.status === 'PENDING_REVIEW'))
    && `${row.invoiceNumber} ${row.supplierInvoiceNumber} ${row.supplierName} ${row.orderNumber} ${row.description} ${row.supplierDeliveryNoteNumbers.join(' ')}`.toLocaleLowerCase('de-DE').includes(query.toLocaleLowerCase('de-DE')));
  const firstApprovedRow = new Map<string, string>();
  for (const row of visible) {
    if (row.currency === 'EUR' && row.status !== 'PENDING_REVIEW' && row.actualNet !== '0.00' && !firstApprovedRow.has(row.invoiceId)) {
      firstApprovedRow.set(row.invoiceId, row.id);
    }
  }
  return <div data-autosave-ignore className="dialog-container min-w-0 space-y-5 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><h3 className="text-lg font-semibold">Einkaufs-Nachkalkulation</h3><p className="break-words text-sm text-muted-foreground">{data.project.number} · {data.project.name}</p></div><Button variant="outline" onClick={refresh}>Kosten aktualisieren</Button></div>
    <p className="rounded-lg border bg-muted/20 p-3 text-sm leading-relaxed">Istkosten stammen ausschließlich aus freigegebenen oder als bezahlt markierten Eingangsrechnungen. Bestellungen, ABs und Wareneingänge werden nicht zusätzlich als Kosten gebucht. Alle Beträge netto.</p>
    {positionReport && <PurchaseOfferComparison report={positionReport} open={positionOpen} onOpenChange={setPositionOpen} onReview={setMaterialReview} />}
    {positions === 'error' && <p role="status" className="text-sm text-muted-foreground">Die Zuordnung zu Angebotspositionen konnte nicht geladen werden.</p>}
    {positionNotice && <p role="status" className="text-sm">Zuordnung zu Angebotspositionen gespeichert.</p>}
    {data.totals.length > 1 && <label className="block text-sm">Währung<select className="ml-3 h-10 rounded-md border bg-background px-3" aria-label="Projektkosten-Währung" value={currency} onChange={event => setCurrency(event.target.value)}>{data.totals.map(total => <option key={total.currency}>{total.currency}</option>)}</select><span className="mt-1 block text-xs text-muted-foreground">Währungen bleiben getrennt; keine automatische Umrechnung.</span></label>}
    {!total ? <p className="rounded-lg border p-4 text-sm">Noch keine zugeordneten Einkaufsbelege oder ausgelösten Bestellungen vorhanden.</p> : <>
      <dl className="grid gap-3 dialog-sm:grid-cols-3">
        <Metric label="Freigegebene Einkaufs-Istkosten" value={money(total.approvedNet, currency)} note={`${total.approvedInvoiceCount} Rechnung(en) · Nebenkosten enthalten`} />
        <Metric label="Noch in Rechnungsprüfung" value={money(total.reviewNet, currency)} note={`${total.reviewInvoiceCount} Rechnung(en) · nicht in Istkosten enthalten`} />
        <Metric label="Preisabweichung der Positionen" value={money(total.priceVarianceNet, currency)} note="Für dieselbe berechnete Menge, einschließlich Positions-Zu-/Abschlägen. Nebenkosten separat." />
      </dl>
      <section className="space-y-2 rounded-lg border p-4" aria-label="Nachvollziehbare Kostenarten"><h4 className="break-words text-base font-semibold leading-6">Wo die freigegebenen Kosten entstehen</h4>
        <dl className="space-y-2 text-sm">{total.categories.map(row => <div key={row.category} className="flex flex-wrap justify-between gap-2"><dt>{categories[row.category]}</dt><dd className="font-medium tabular-nums">{money(row.netAmount, currency)}</dd></div>)}</dl>
        <p className="pt-2 text-xs text-muted-foreground">Bestellpreis für die tatsächlich berechneten Mengen: {money(total.orderBasisNet, currency)}. Die Nebenkosten sind bereits im Istgesamtbetrag enthalten.</p>
      </section>
      <details className="rounded-lg border p-4 text-sm"><summary className="cursor-pointer font-medium">Noch offene Kostenrisiken – getrennte Schätzwerte</summary><dl className="mt-3 space-y-2">
        <div className="flex flex-wrap justify-between gap-2"><dt>Noch nicht gelieferte Bestellmenge</dt><dd>{money(total.openCommitmentNet, currency)}</dd></div>
        <div className="flex flex-wrap justify-between gap-2"><dt>Angenommen, noch nicht freigegeben berechnet</dt><dd>{money(total.receivedUninvoicedNet, currency)}</dd></div></dl>
        <p className="mt-3 text-xs text-muted-foreground">Bewertung zum Bestellpreis, keine weiteren Istkosten. Der zweite Schätzwert kann Rechnungen enthalten, die noch in Prüfung sind – diese Werte deshalb nicht blind addieren.</p></details>
      <fieldset className="grid min-w-0 grid-cols-1 gap-3 rounded-lg border bg-muted/20 p-3 dialog-sm:grid-cols-2">
        <legend className="sr-only">Einkaufsbelege suchen und filtern</legend>
        <label className="min-w-0 space-y-1 text-xs font-medium">Suche<Input className="h-11 min-w-0" aria-label="Projektkosten durchsuchen" placeholder="Rechnung, Lieferant, Bestellung oder Position" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label className="min-w-0 space-y-1 text-xs font-medium">Bearbeitungsstand<select className="h-11 w-full min-w-0 rounded-md border bg-background px-3 text-sm" aria-label="Projektkosten-Status" value={filter} onChange={event => setFilter(event.target.value)}><option value="approved">Freigegebene Kosten</option><option value="review">In Rechnungsprüfung</option><option value="all">Alle Beleganteile</option></select></label>
      </fieldset>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p aria-live="polite">{visible.length} von {data.entries.filter(row => row.currency === currency).length} geladenen Beleganteilen · {currency}</p>
        {(query || filter !== 'approved') && <Button type="button" variant="ghost" size="sm" className="min-h-11 whitespace-normal" onClick={() => { setQuery(''); setFilter('approved'); }}>Kostenfilter zurücksetzen</Button>}
      </div>
      {visible.length ? <div className="overflow-x-auto rounded-lg border" role="region" aria-label="Projektkosten-Belegnachweis, seitlich scrollbar" tabIndex={0}><table className="w-full min-w-[760px] break-normal text-sm"><caption className="sr-only">Projektanteile der Eingangsrechnungen in {currency}, netto</caption>
        <thead className="bg-muted/30"><tr><th className="p-3 text-left">Quelle / Position</th><th className="p-3 text-left">Kostenart / Zuordnung</th><th className="p-3 text-right">Bestellbasis*</th><th className="p-3 text-right">Rechnungsanteil</th><th className="p-3 text-right">Abweichung*</th><th className="p-3 text-left">Nachweis</th></tr></thead>
        <tbody>{visible.map(row => {
          const entry = positionEntries.get(row.id);
          return <tr key={row.id} className="border-t align-top"><th scope="row" className="min-w-56 p-3 text-left font-normal"><p className="whitespace-pre-wrap break-words font-medium">{row.description}</p><p className="mt-1 text-xs text-muted-foreground">{row.supplierName} · {row.supplierInvoiceNumber}</p><p className="text-xs text-muted-foreground">{row.orderNumber} · {row.date.split('-').reverse().join('.')}</p>{row.quantity !== null && <p className="text-xs text-muted-foreground">{row.quantity.replace('.', ',')} {row.unit}</p>}<p className="mt-1 text-xs">{statuses[row.status]}</p>
          {firstApprovedRow.get(row.invoiceId) === row.id && <Button type="button" variant="outline" size="sm" className="mt-2"
            aria-label={`Rechnung ${row.invoiceNumber} Bauabschnitten zuordnen`} onClick={() => setPurchaseInvoiceId(row.invoiceId)}>Bauabschnitten zuordnen</Button>}</th>
          <td className="p-3"><p>{categories[row.category]}</p><p className="mt-1 text-xs text-muted-foreground">{methods[row.allocationMethod]}</p>
            {entry?.needsReview && <p className="mt-1 text-xs font-medium">Positionszuordnung erneut prüfen</p>}
            {entry && !entry.needsReview && entry.splits.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Angebotspositionen · {entry.splits.length} zugeordnet</p>}
            {positionReport?.canWrite && row.currency === 'EUR' && row.status !== 'PENDING_REVIEW' &&
              entry?.invoiceId === row.invoiceId && entry.amount === row.actualNet && <Button type="button" variant="link" size="sm"
                className="h-auto min-h-9 whitespace-normal px-0 text-left"
                aria-label={`Angebotspositionen für ${row.description} zuordnen`}
                onClick={() => { setPositionNotice(false); setPositionRow(row); }}>
                {entry.splits.length > 0 ? 'Positionszuordnung ändern' : 'Angebotspositionen zuordnen'}
              </Button>}
          </td>
          <td className="whitespace-nowrap p-3 text-right tabular-nums">{row.orderBasisNet === null ? 'Nicht hinterlegt' : money(row.orderBasisNet, currency)}</td><td className="whitespace-nowrap p-3 text-right font-medium tabular-nums">{money(row.actualNet, currency)}</td><td className="whitespace-nowrap p-3 text-right tabular-nums">{row.priceVarianceNet === null ? 'Kein Planvergleich' : money(row.priceVarianceNet, currency)}</td>
          <td className="min-w-44 p-3"><Button variant="outline" size="sm" onClick={() => setDetail(row)} aria-label={`Beleg ${row.invoiceNumber} ansehen`}>Beleg ansehen</Button><p className="mt-2 text-xs text-muted-foreground">{row.original ? 'Original verknüpft' : 'Original fehlt'}</p><p className="mt-1 text-xs text-muted-foreground">{row.supplierDeliveryNoteNumbers.length ? `Lieferschein: ${row.supplierDeliveryNoteNumbers.join(', ')}` : 'Keine Lieferscheinnummer gespeichert'}</p></td></tr>;
        })}</tbody>
      </table></div> : <p className="rounded-lg border p-3 text-sm text-muted-foreground">Keine passenden Beleganteile.</p>}
      <p className="text-xs text-muted-foreground">* Bestellbasis und Preisabweichung beziehen sich nur auf identische berechnete Positionsmengen. Nebenkosten haben hier keinen erfundenen Planpreis. Eine Sammelrechnung zeigt ausschließlich den diesem Projekt zugeordneten Anteil.</p>
    </>}
    {currency === 'EUR' && (() => {
      const learningBasis = buildActualCostLearningBasis(data.entries);
      if (!learningBasis.length) return null;
      return <details className="rounded-lg border p-4 text-sm" open={learningOpen} onToggle={event => setLearningOpen(event.currentTarget.open)}>
        <summary className="cursor-pointer font-medium">Belegte Positions-Istkosten als Lernbasis ({learningBasis.length})</summary>
        {learningOpen && <>
          <p className="mt-2 text-xs text-muted-foreground">Aus freigegebenen/bezahlten EUR-Eingangsrechnungen mit Menge und Einheit berechnet. Historische Verkaufspreise ersetzen keine Einkaufskostenbasis.</p>
          <ul className="mt-3 space-y-2">{learningBasis.map(row => <li key={row.key} className="rounded-md border bg-muted/20 p-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-foreground">{row.description}</span>
              <span className="font-semibold tabular-nums">Median {money(row.medianUnitCostNet.toFixed(2), 'EUR')} / {row.unit}</span>
            </div>
            <p className="mt-1 text-muted-foreground">Spanne: {money(row.minUnitCostNet.toFixed(2), 'EUR')} – {money(row.maxUnitCostNet.toFixed(2), 'EUR')} · {row.distinctInvoiceCount} Rechnung(en) · Letzter Beleg: {row.latestDate || 'unbekannt'}{row.stale ? ' (älter als 180 Tage)' : ''} · {row.allOriginalsPresent ? 'Original belegt' : 'Original fehlt teilweise'}</p>
          </li>)}</ul>
        </>}
      </details>;
    })()}
    <section className="space-y-2 rounded-lg border p-4 text-sm"><h4 className="break-words text-base font-semibold leading-6">Datenbasis und Grenzen</h4><p>Noch keine vollständige Projekt-Nachkalkulation und kein Gewinnnachweis. Nicht enthalten: {data.quality.missingSources.join(' · ')}.</p>
      {data.quality.legacyAllocationCount > 0 && <p>{data.quality.legacyAllocationCount} Altbeleg(e): eindeutige Einzelbestellung, ohne zusätzliche gespeicherte Verteilung.</p>}
      {data.quality.missingOriginalCount > 0 && <p role="status">Bei {data.quality.missingOriginalCount} Beleg(en) fehlt die Originaldatei.</p>}
      {data.quality.futureInvoiceCount > 0 && <p role="status">{data.quality.futureInvoiceCount} Rechnung(en) mit zukünftigem Belegdatum sind nicht eingerechnet.</p>}
      <p className="text-xs text-muted-foreground">Zentraler Stand: {new Date(data.generatedAt).toLocaleString('de-DE', { timeZone: 'Europe/Berlin' })}. Keine Kopie in lokale Kostenlisten; Aktualisieren liest die Quellen erneut.</p>
    </section>
    {detail && <ProjectInvoiceEvidenceDialog key={detail.id} projectId={projectId} organizationId={organizationId} entry={detail}
      listedProjectNet={data.entries.filter(row => row.invoiceId === detail.invoiceId)
        .reduce((sum, row) => sum + BigInt(row.actualNet.replace('.', '')), 0n)}
      onClose={() => setDetail(null)} onRefresh={refresh} />}
    {purchaseInvoiceId && <PurchaseSectionEditor projectId={projectId} organizationId={organizationId} invoiceId={purchaseInvoiceId} onClose={() => setPurchaseInvoiceId(null)} />}
    {materialReview && <PositionExperienceReviewDialog kind="material" projectId={projectId} organizationId={organizationId}
      positionId={materialReview.positionId} title={materialReview.title} onClose={() => setMaterialReview(null)} />}
    {positionRow && selectedPositionEntry && positionReport?.canWrite && <PurchaseOfferEditor key={positionRow.id} projectId={projectId}
      description={`${positionRow.supplierInvoiceNumber} · ${positionRow.description}`} entry={selectedPositionEntry} positions={positionReport.positions}
      onClose={() => setPositionRow(null)} onRefresh={refresh} onSaved={() => {
        setPositionRow(null); setPositionOpen(true); setPositionNotice(true); setPositionRevision(value => value + 1);
      }} />}
  </div>;
}

function ProjectInvoiceEvidenceDialog({ projectId, organizationId, entry, listedProjectNet, onClose, onRefresh }: Props & {
  entry: ProjectCostEntry; listedProjectNet: bigint; onClose: () => void; onRefresh: () => void;
}) {
  const [request, setRequest] = useState<{ view: 'invoice' | 'review' }>({ view: 'invoice' });
  const [result, setResult] = useState<{ request: typeof request; data: ProjectInvoiceCostEvidence | 'missing' | 'error' } | null>(null);
  const { invoiceId, id: entryId } = entry;
  useEffect(() => {
    const controller = new AbortController();
    void getProjectInvoiceCostEvidence(projectId, organizationId, invoiceId, entryId, { signal: controller.signal }).then(
      data => { if (!controller.signal.aborted) setResult({ request, data }); },
      error => {
        if (!controller.signal.aborted) setResult({ request, data: error instanceof ApiError && error.statusCode === 404 ? 'missing' : 'error' });
      },
    );
    return () => controller.abort();
  }, [projectId, organizationId, invoiceId, entryId, request]);
  const state = result?.request === request ? result.data : null;
  if (!state || state === 'error' || state === 'missing') return <DocumentDialog open dirty={false}
    onOpenChange={open => { if (!open) onClose(); }} title={`Belegdetails · ${entry.invoiceNumber}`}
    description="Anteil der Eingangsrechnung am Bauvorhaben" cancelLabel="Schließen"
    footer={state === 'missing' ? <Button type="button" onClick={onRefresh}>Kosten aktualisieren</Button>
      : state === 'error' ? <Button type="button" onClick={() => setRequest({ ...request })}>Erneut laden</Button> : null}>
    {state ? <p role="alert" className="text-sm">{state === 'missing'
      ? 'Für dieses Bauvorhaben liegt aktuell kein Anteil dieser Rechnung vor.'
      : 'Der Projektanteil konnte nicht geprüft werden.'}</p>
      : <p role="status" className="text-sm">Projektbezug wird geprüft …</p>}
  </DocumentDialog>;

  if (request.view === 'review') return <ServerInvoiceReviewDialog invoiceId={invoiceId} returnLabel="Zurück zum Beleg"
    onClose={() => setRequest({ view: 'invoice' })} />;

  const changed = state.status !== entry.status || state.currency !== entry.currency || state.fullInvoiceNet !== entry.fullInvoiceNet
    || BigInt(state.projectNet.replace('.', '')) !== listedProjectNet || state.selectedEntry?.netAmount !== entry.actualNet
    || state.originalSha256 !== (entry.original?.sha256 ?? null);
  const content = <section aria-label="Projektanteil" className="min-w-0 space-y-3 rounded-lg border p-4 text-sm [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div><h3 className="font-semibold">Anteil dieses Bauvorhabens</h3><p className="text-muted-foreground">{state.project.number} · {state.project.name}</p></div>
      <p className="text-xs text-muted-foreground">{statuses[state.status]}</p>
    </div>
    <dl className="grid gap-3 sm:grid-cols-2">
      <div><dt className="text-muted-foreground">Projektanteil netto</dt><dd className="text-lg font-semibold tabular-nums">{money(state.projectNet, state.currency)}</dd></div>
      <div><dt className="text-muted-foreground">Gesamte Rechnung netto</dt><dd className="text-lg font-semibold tabular-nums">{money(state.fullInvoiceNet, state.currency)}</dd></div>
    </dl>
    {state.categories.length > 1 && <dl className="space-y-1 border-t pt-2">{state.categories.map(row => <div key={row.category} className="flex flex-wrap justify-between gap-x-3">
      <dt>{categories[row.category]}</dt><dd className="tabular-nums">{money(row.netAmount, state.currency)}</dd>
    </div>)}</dl>}
    {state.selectedEntry && state.selectedEntry.netAmount !== state.projectNet &&
      <p className="text-muted-foreground">Gewählter Beleganteil · {state.selectedEntry.description} · {money(state.selectedEntry.netAmount, state.currency)}</p>}
    {changed && <p role="status" className="text-muted-foreground">Die Kostenliste zeigt einen früheren Stand. Hier siehst du die aktuelle Zuordnung.</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" onClick={() => setRequest({ view: 'review' })}>Rechnungsprüfung ansehen</Button>
      {changed && <Button type="button" variant="ghost" size="sm" onClick={onRefresh}>Kostenliste aktualisieren</Button>}
    </div>
  </section>;
  return <ManagementDocumentDialog organizationId={organizationId} type="supplier_invoice" id={invoiceId} number={entry.invoiceNumber}
    expectedAmount={state.fullInvoiceNet} expectedStatus={state.status} basis="net" onClose={onClose} onRefresh={onRefresh}
    projectCostEvidence={{ currency: state.currency, originalSha256: state.originalSha256, content }} />;
}

function Metric({ label, value, note }: { label: string; value: string; note: string }) {
  return <div className="min-w-0 space-y-2 rounded-lg border p-4"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="break-words text-2xl font-semibold tabular-nums">{value}</dd><p className="text-xs leading-relaxed text-muted-foreground">{note}</p></div>;
}
