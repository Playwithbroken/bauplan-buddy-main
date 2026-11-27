import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { BANK_PAYMENT_EXPORT_LIMIT } from '../../../backend/common/src/bankPaymentExport';
import { formatReportMoney as money } from '@/domain/reportMoney';
import { downloadManagementBankEvidence, getManagementBankEvidence, managementBankEvidenceAmount, type ManagementBankEvidence, type ManagementBankEvidenceQuery, type ManagementBankEvidenceRow } from '@/services/api/managementReportApi';
import type { BankEntrySourceKey } from '@/services/api/bankStatementApi';
import { ManagementBankSourceDialog } from './ManagementBankSourceDialog';
import { ManagementDocumentDialog } from './ManagementDocumentDialog';

const formatter = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' });
const date = (value: string) => formatter.format(new Date(value + 'T00:00:00Z'));
const exportNames = { customerReceipts: 'Kundenzahlungen', customerRefunds: 'Kundenrueckzahlungen', supplierPayments: 'Lieferantenzahlungen', supplierDiscounts: 'Lieferantenskonto' } as const;

export function ManagementBankEvidencePanel({ organizationId, target, label, expectedAmount, onClose, onRefreshOverview }: {
  organizationId: string; target: Omit<ManagementBankEvidenceQuery, 'page'>; label: string; expectedAmount: string;
  onClose: () => void; onRefreshOverview: () => void;
}) {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [data, setData] = useState<ManagementBankEvidence | null>(null);
  const [error, setError] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportFailed, setExportFailed] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);
  const [selected, setSelected] = useState<ManagementBankEvidenceRow | null>(null);
  const [source, setSource] = useState<BankEntrySourceKey | null>(null);
  const sourceTrigger = useRef<HTMLButtonElement | null>(null);
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const { year, month, period, kind } = target;
  const displayYear = period === 'previous' ? year - 1 : year;
  const supplier = kind === 'supplierPayments' || kind === 'supplierDiscounts';
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView?.({ block: 'nearest' });
  }, []);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    activeRequest.current = controller;
    setData(null);
    setError(false);
    setExporting(false);
    setExportFailed(false);
    void getManagementBankEvidence({ year, month, period, kind, page }, organizationId, { signal: controller.signal }).then(next => {
      if (!active) return;
      if (page > 0 && page * next.pageSize >= next.totalCount) { setPage(0); return; }
      setData(next);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; controller.abort(); activeRequest.current = null; };
  }, [organizationId, year, month, period, kind, page, revision]);

  const reload = () => { setPage(0); setRevision(value => value + 1); };
  const exportCsv = async () => {
    const request = activeRequest.current;
    if (!request || !data?.totalCount || data.totalCount > BANK_PAYMENT_EXPORT_LIMIT || exporting) return;
    setExporting(true);
    setExportFailed(false);
    try {
      const blob = await downloadManagementBankEvidence({ year, month, period, kind }, { signal: request.signal });
      if (request.signal.aborted || activeRequest.current !== request) return;
      const url = URL.createObjectURL(blob);
      const revokeUrl = URL.revokeObjectURL.bind(URL);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `Zahlungsnachweise-${exportNames[kind]}-${displayYear}${month === undefined ? '' : '-' + String(month).padStart(2, '0')}.csv`;
      try { anchor.click(); } finally { window.setTimeout(() => revokeUrl(url), 1000); }
    } catch { if (!request.signal.aborted) setExportFailed(true); }
    finally { if (!request.signal.aborted) setExporting(false); }
  };
  const closeSource = () => {
    setSource(null);
    const trigger = sourceTrigger.current;
    window.requestAnimationFrame(() => (trigger?.isConnected ? trigger : heading.current)?.focus({ preventScroll: true }));
  };
  return <section aria-labelledby={headingId} className="scroll-mt-4 space-y-4 rounded-lg border p-4">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <h4 id={headingId} tabIndex={-1} ref={heading} className="break-words text-base font-semibold">Zahlungsnachweis · {label}</h4>
        <p className="text-sm text-muted-foreground">{month === undefined ? displayYear : `${String(month).padStart(2, '0')}/${displayYear}`}{period === 'previous' ? ' · Vorjahresvergleich' : ''}</p>
      </div>
      <Button variant="ghost" size="sm" onClick={onClose}>Zahlungsnachweis schließen</Button>
    </header>
    {error ? <div role="alert" className="space-y-2"><p className="text-sm">Der Zahlungsnachweis konnte nicht geladen werden.</p><Button variant="outline" onClick={reload}>Erneut laden</Button></div>
      : !data ? <p role="status" className="text-sm">Zahlungen werden geladen…</p> : <>
        {data.totalAmount !== expectedAmount && <div role="status" className="space-y-2 rounded-lg border border-amber-600/40 bg-amber-500/10 p-3 text-sm">
          <p>Die Summe hat sich seit der Übersicht geändert. Der Nachweis zeigt den aktuellen Stand.</p>
          <Button variant="outline" size="sm" onClick={onRefreshOverview}>Übersicht aktualisieren</Button>
        </div>}
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm text-muted-foreground">{data.totalCount} {data.totalCount === 1 ? 'Nachweis' : 'Nachweise'} · Bankdatum bis {date(data.through)}</p>
          <p className="break-words text-lg font-semibold tabular-nums">{money(data.totalAmount)}</p>
          {data.totalCount > 0 && data.totalCount <= BANK_PAYMENT_EXPORT_LIMIT &&
            <Button type="button" variant="outline" size="sm" disabled={exporting} onClick={() => void exportCsv()}>{exporting ? 'CSV wird erstellt…' : 'Zahlungsnachweise als CSV'}</Button>}
        </div>
        {data.totalCount > BANK_PAYMENT_EXPORT_LIMIT && <p className="text-sm text-muted-foreground">Für den CSV-Export bitte einen kürzeren Zeitraum auswählen.</p>}
        {exportFailed && <p role="alert" className="text-sm text-destructive">CSV konnte nicht heruntergeladen werden. Lade den Nachweis neu und versuche es erneut.</p>}
        {data.rows.length > 0 ? <ul className="divide-y overflow-hidden rounded-lg border">
          {data.rows.map(row => {
            const { entryId, bookingId, bookingDate, detailNumber } = row;
            return <li key={row.id} className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2 p-3 text-sm">
              <div className="min-w-0 flex-[1_1_14rem] space-y-0.5 [overflow-wrap:anywhere]">
                <button type="button" className="min-h-10 max-w-full text-left font-semibold underline underline-offset-4" aria-label={`Rechnung öffnen: ${row.reference || row.number}`}
                  onClick={() => setSelected(row)}>{row.reference || row.number}</button>
                {row.partnerName && <p>{row.partnerName}</p>}
                <p className="text-xs text-muted-foreground">{date(bookingDate)} · Bankreferenz {bookingId}{detailNumber !== null && ` · Einzelumsatz ${detailNumber}`}</p>
                {entryId && <button type="button" className="min-h-10 text-left text-xs font-medium underline underline-offset-4"
                  aria-label={`Bankbuchung ansehen: ${bookingId}`}
                  onClick={event => {
                    sourceTrigger.current = event.currentTarget;
                    setSource({ entryId, bookingId, bookingDate, detailNumber });
                  }}>
                  Bankbuchung ansehen
                </button>}
              </div>
              <div className="min-w-0 max-w-full shrink-0 text-right tabular-nums [overflow-wrap:anywhere]">
                <p className="font-semibold">{money(managementBankEvidenceAmount(row, kind))}</p>
                {row.discountAmount !== '0.00' && <p className="text-xs text-muted-foreground">{kind === 'supplierDiscounts' ? `Überwiesen ${money(row.amount)}` : `Skonto ${money(row.discountAmount)}`}</p>}
              </div>
            </li>;
          })}
        </ul> : <p className="text-sm text-muted-foreground">Für diesen Zeitraum sind keine bestätigten Zahlungen dieser Art erfasst.</p>}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {data.totalCount > data.pageSize && <p className="text-xs text-muted-foreground">Seite {page + 1} von {Math.ceil(data.totalCount / data.pageSize)}</p>}
          <div className="flex flex-wrap gap-2">
            {data.totalCount > data.pageSize && <>
              <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(value => value - 1)}>Zurück</Button>
              <Button variant="outline" size="sm" disabled={(page + 1) * data.pageSize >= data.totalCount} onClick={() => setPage(value => value + 1)}>Weiter</Button>
            </>}
            <Button variant="ghost" size="sm" onClick={reload}>Nachweis neu laden</Button>
          </div>
        </div>
      </>}
    {selected && <ManagementDocumentDialog organizationId={organizationId} type={supplier ? 'supplier_invoice' : 'invoice'} id={selected.invoiceId}
      number={selected.number} basis={supplier ? 'net' : 'gross'} onClose={() => setSelected(null)} onRefresh={reload} returnLabel="Zurück zum Zahlungsnachweis" />}
    {source && <ManagementBankSourceDialog organizationId={organizationId} selection={source} onClose={closeSource} />}
  </section>;
}
