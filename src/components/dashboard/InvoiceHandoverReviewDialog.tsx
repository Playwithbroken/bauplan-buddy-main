import { useEffect, useId, useRef, useState } from 'react';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatReportMoney } from '@/domain/reportMoney';
import { saveDownload } from '@/lib/utils';
import { downloadInvoiceHandoverEvidence, readInvoiceHandoverReview, type HandoverPeriod, type InvoiceHandover } from '@/services/api/invoiceHandover.api';
import { INVOICE_HANDOVER_REVIEW_FILTERS, INVOICE_HANDOVER_REVIEW_PAGE_SIZE, invoiceHandoverEvidenceFilename,
  type InvoiceHandoverEvidenceSide, type InvoiceHandoverReviewEntry,
  type InvoiceHandoverReviewFilter, type InvoiceHandoverReviewQuery, type InvoiceHandoverReviewResult } from '../../../backend/common/src/invoiceHandover';

const statusLabels: Record<string, string> = {
  SENT: 'Versendet', OVERDUE: 'Überfällig', PAID: 'Bezahlt', APPROVED: 'Freigegeben', CANCELLED: 'Storniert',
  CANCELLATION_BOOKED: 'Stornobuchung', PARTIAL_CANCELLATION_BOOKED: 'Teilstorno', ADVANCE_TRANSFERRED: 'Übernahme in Schlussrechnung',
};
const taxLabels: Record<string, string> = { STANDARD: 'Standardbesteuerung', REVERSE_CHARGE_13B: '§ 13b UStG' };
const formatDate = (value: string) => value.split('-').reverse().join('.');

function displayField(field: InvoiceHandoverReviewEntry['fields'][number]['field'], value: string) {
  if (!value) return '—';
  switch (field) {
    case 'Belegdatum':
    case 'Fällig am':
      return formatDate(value);
    case 'Nettobetrag EUR':
    case 'Umsatzsteuer EUR':
    case 'Bruttobetrag EUR':
      return formatReportMoney(value);
    case 'Status':
      return statusLabels[value] ?? value;
    case 'Steuerbehandlung':
      return taxLabels[value] ?? value;
    default:
      return value;
  }
}

function InvoiceReviewEntry({ entry, period, version }: { entry: InvoiceHandoverReviewEntry; period: HandoverPeriod; version: InvoiceHandover }) {
  const [downloading, setDownloading] = useState<InvoiceHandoverEvidenceSide | null>(null);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  const previousFile = entry.evidence?.previous;
  const currentFile = entry.evidence?.current;
  const sameFile = Boolean(previousFile && currentFile?.sha256 === previousFile.sha256);
  useEffect(() => () => request.current?.abort(), []);

  const download = async (side: InvoiceHandoverEvidenceSide) => {
    const file = entry.evidence?.[side];
    if (!file || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setDownloading(side);
    setDownloadFailed(false);
    try {
      const blob = await downloadInvoiceHandoverEvidence(period, version, entry.key, side, { signal: controller.signal });
      if (!controller.signal.aborted) saveDownload(blob, invoiceHandoverEvidenceFilename(version.revision, side, file.filename));
    } catch {
      if (!controller.signal.aborted) setDownloadFailed(true);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setDownloading(null);
    }
  };

  return <li className="min-w-0">
    <details className="rounded-lg border">
      <summary className="cursor-pointer rounded-lg p-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring">
        <span className="ml-1 inline-flex max-w-[calc(100%-1.5rem)] flex-wrap items-baseline gap-x-2 gap-y-1 align-top">
          <strong className="[overflow-wrap:anywhere]">{entry.number}</strong>
          <span className="rounded-md bg-muted px-1.5 py-0.5 text-xs font-medium">{entry.change}</span>
          <span className="text-xs text-muted-foreground">{entry.kind === 'INCOMING' ? 'Eingangsrechnung' : 'Ausgangsrechnung'} · {formatDate(entry.documentDate)}</span>
        </span>
        <span className="ml-5 mt-1 flex flex-wrap gap-x-2 text-muted-foreground [overflow-wrap:anywhere]">
          <span>{entry.partner}</span>{entry.projects && <span>{entry.projects}</span>}
          <span className="font-medium tabular-nums text-foreground">{formatReportMoney(entry.netAmount)} netto</span>
        </span>
      </summary>
      <div className="space-y-2 border-t p-3 text-sm">
        <div className="flex flex-wrap gap-2">
          {previousFile && !sameFile && <Button type="button" size="sm" variant="outline" disabled={downloading !== null}
            loading={downloading === 'previous'} onClick={() => void download('previous')}>Bisheriges Original laden</Button>}
          {currentFile && <Button type="button" size="sm" variant="outline" disabled={downloading !== null}
            loading={downloading === 'current'} onClick={() => void download('current')}>
            {entry.change === 'Geändert' && !sameFile ? 'Neues Original laden' : 'Original laden'}
          </Button>}
          {!previousFile && !currentFile && <p className="text-muted-foreground">Für diesen Beleg ist in der Übergabe keine Originaldatei hinterlegt.</p>}
        </div>
        {downloadFailed && <p role="alert" className="text-destructive">Die Originaldatei konnte nicht vollständig geladen werden.</p>}
      </div>
      <dl className="divide-y border-t px-3 text-sm [overflow-wrap:anywhere]">
        {entry.fields.map(({ field, previous, current }) => <div key={field} className="grid gap-1 py-2 sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
          <dt className="font-medium">{field}</dt>
          <dd className={entry.change === 'Geändert' ? 'grid grid-cols-2 gap-3' : undefined}>
            {entry.change === 'Geändert' ? <>
              <span><span className="block text-xs text-muted-foreground">Bisher</span><span>{displayField(field, previous)}</span></span>
              <span><span className="block text-xs text-muted-foreground">Neu</span><span>{displayField(field, current)}</span></span>
            </> : displayField(field, entry.change === 'Entfallen' ? previous : current)}
          </dd>
        </div>)}
      </dl>
    </details>
  </li>;
}

export function InvoiceHandoverReviewDialog({ organizationId, year, month, periodLabel, entry, onClose }: {
  organizationId: string; year: number; month?: number; periodLabel: string; entry: InvoiceHandover; onClose: () => void;
}) {
  const [query, setQuery] = useState<InvoiceHandoverReviewQuery>({ page: 1, filter: 'Alle', search: '' });
  const [searchText, setSearchText] = useState('');
  const [result, setResult] = useState<InvoiceHandoverReviewResult | 'error' | null>(null);
  const filterId = useId();

  useEffect(() => {
    const request = new AbortController();
    void readInvoiceHandoverReview(organizationId, { year, month }, entry, query, { signal: request.signal })
      .then(data => { if (!request.signal.aborted) setResult(data); },
        () => { if (!request.signal.aborted) setResult('error'); });
    return () => request.abort();
  }, [organizationId, year, month, entry, query]);

  const load = (next: InvoiceHandoverReviewQuery) => {
    setResult(null);
    setQuery(next);
  };
  const data = result && result !== 'error' ? result : null;
  const pages = Math.ceil((data?.total ?? 0) / INVOICE_HANDOVER_REVIEW_PAGE_SIZE);

  return <DocumentDialog open dirty={false} onOpenChange={open => { if (!open) onClose(); }}
    title="Rechnungsübergabe prüfen" description={`${periodLabel} · Version ${entry.revision}`}
    cancelLabel="Schließen" footer={null}>
    <div className="space-y-3">
      <form className="grid items-end gap-3 sm:grid-cols-[minmax(8rem,0.55fr)_minmax(0,1fr)]" onSubmit={event => {
        event.preventDefault();
        load({ ...query, search: searchText.trim(), page: 1 });
      }}>
        <div className="grid min-w-0 gap-1 text-sm">
          <label htmlFor={filterId} className="font-medium">Änderung</label>
          <select id={filterId} className="h-9 w-full rounded-md border bg-background px-2" value={query.filter}
            onChange={event => load({ ...query, filter: event.target.value as InvoiceHandoverReviewFilter, page: 1 })}>
            {INVOICE_HANDOVER_REVIEW_FILTERS.map(filter => <option key={filter}>{filter}</option>)}
          </select>
        </div>
        <div className="flex items-end gap-2">
          <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
            Beleg suchen
            <Input type="search" value={searchText} maxLength={120} className="h-9" placeholder="Nr., Firma oder Bauvorhaben"
              onChange={event => setSearchText(event.target.value)} />
          </label>
          <Button type="submit" size="sm">Suchen</Button>
        </div>
      </form>
      {query.filter === 'Entfallen' && <p className="text-sm text-muted-foreground">Diese Belege waren in der vorigen Übergabe enthalten.</p>}

      {result === null && <p role="status" className="text-sm text-muted-foreground">Belege werden geladen …</p>}
      {result === 'error' && <div className="space-y-2">
        <p role="alert" className="text-sm">Diese Version konnte nicht geladen werden.</p>
        <Button type="button" size="sm" variant="outline" onClick={() => load({ ...query })}>Erneut laden</Button>
      </div>}
      {data && <>
        <p role="status" className="text-sm text-muted-foreground">
          {data.total === 0 ? 'Keine passenden Belege.' : data.total === 1 ? '1 Beleg' : `${data.total} Belege`}
          {query.search && <> für „{query.search}“</>}
        </p>
        {data.entries.length > 0 && <ul aria-label="Belege dieser Version" className="space-y-2">
          {data.entries.map(item => <InvoiceReviewEntry key={item.key} entry={item} period={{ year, month }} version={entry} />)}
        </ul>}
        {pages > 1 && <nav aria-label="Seiten des Belegvergleichs" className="flex flex-wrap items-center gap-2 text-sm">
          <Button type="button" size="sm" variant="outline" disabled={query.page <= 1} onClick={() => load({ ...query, page: query.page - 1 })}>Zurück</Button>
          <span>Seite {query.page} von {pages}</span>
          <Button type="button" size="sm" variant="outline" disabled={query.page >= pages} onClick={() => load({ ...query, page: query.page + 1 })}>Weiter</Button>
        </nav>}
      </>}
    </div>
  </DocumentDialog>;
}
