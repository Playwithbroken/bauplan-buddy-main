import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { InvoiceHandoverReviewDialog } from './InvoiceHandoverReviewDialog';
import { saveDownload } from '@/lib/utils';
import { ApiError } from '@/services/apiClient';
import { bankHandoverFilename, datevInvoiceHandoverFilename, datevInvoiceHandoverManifestFilename,
  invoiceHandoverBundleFilename, invoiceHandoverFilename } from '../../../backend/common/src/invoiceHandover';
import { bankHandoverApi, downloadDatevInvoiceHandover, downloadDatevInvoiceHandoverManifest, downloadInvoiceHandover,
  downloadInvoiceHandoverBundle, finishInvoiceHandover, handoverPeriodKey, listInvoiceHandover, listInvoiceHandoverHistory,
  prepareInvoiceHandover, readDatevInvoiceHandover,
  type HandoverHistoryPage, type HandoverKind, type InvoiceHandover, type InvoiceHandoverState } from '@/services/api/invoiceHandover.api';

type Props = { organizationId: string; year: number; month?: number; periodLabel: string; kind?: HandoverKind };
const timestamp = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' });
const invoiceApi = { list: listInvoiceHandover, prepare: prepareInvoiceHandover, finish: finishInvoiceHandover, download: downloadInvoiceHandover };

export function AccountingHandoverPanel(props: Props) {
  const { organizationId, kind = 'INVOICES', year, month } = props;
  return <ScopedHandoverPanel key={`${organizationId}/${kind}/${handoverPeriodKey({ year, month })}`} {...props} kind={kind} />;
}

function ScopedHandoverPanel({ organizationId, year, month, periodLabel, kind = 'INVOICES' }: Props) {
  const [state, setState] = useState<InvoiceHandoverState | null>(null);
  const [revision, setRevision] = useState(0);
  const [action, setAction] = useState<'confirm' | 'discard' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reviewEntry, setReviewEntry] = useState<InvoiceHandover | null>(null);
  const [datevEntry, setDatevEntry] = useState<InvoiceHandover | null>(null);
  const [datevPreview, setDatevPreview] = useState<Awaited<ReturnType<typeof readDatevInvoiceHandover>> | null>(null);
  const [datevPart, setDatevPart] = useState(1);
  const operation = useRef<AbortController | null>(null);
  const period = { year, month };
  const bank = kind === 'BANK';
  const datevPartCount = datevPreview?.parts.length ?? 0;
  const api = bank ? bankHandoverApi : invoiceApi;
  const fileName = bank ? bankHandoverFilename : invoiceHandoverFilename;
  useEffect(() => {
    const request = new AbortController();
    setState(null); setError(''); setNotice('');
    void api.list(organizationId, { year, month }, { signal: request.signal })
      .then(data => { if (!request.signal.aborted) setState(data); })
      .catch(() => { if (!request.signal.aborted) setError('Der Übergabestand konnte nicht geladen werden.'); });
    return () => { request.abort(); operation.current?.abort(); };
  }, [api, organizationId, year, month, revision]);

  const run = async (execute: (signal: AbortSignal) => Promise<void>, failure: string) => {
    if (operation.current) return;
    const request = new AbortController();
    operation.current = request;
    setBusy(true); setError(''); setNotice('');
    try { await execute(request.signal); }
    catch (caught) {
      if (!request.signal.aborted) {
        const code = caught instanceof ApiError && (caught.details as { error?: string } | null)?.error;
        if (code === 'invoice_bundle_limit') setError('Das ZIP-Paket überschreitet die Dateigrenze. Wähle einen kürzeren Zeitraum oder lade die CSV.');
        else setError(caught instanceof ApiError && caught.statusCode === 409
          ? 'Der Stand hat sich geändert oder die Datei ist zu groß. Bitte aktualisieren. Bei großen Jahreslisten können Sie einzelne Monate wählen.'
          : failure);
      }
    } finally {
      operation.current = null;
      if (!request.signal.aborted) setBusy(false);
    }
  };
  const prepare = () => {
    if (!state) return;
    void run(async signal => {
      const { state: next, unchanged } = await api.prepare(organizationId, period, state.confirmed?.id ?? null, { signal });
      if (signal.aborted) return;
      setState(next);
      if (unchanged) setNotice(next.confirmed
        ? `Seit der letzten bestätigten Übergabe gibt es keine Änderungen an den ${bank ? 'Banknachweisen' : 'exportierten Rechnungsdaten'}.`
        : `Für diesen Zeitraum sind keine ${bank ? 'bestätigten Banknachweise' : 'Rechnungsbelege'} zur Übergabe vorhanden.`);
    }, 'Die Übergabe konnte nicht vorbereitet werden.');
  };
  const download = (entry: InvoiceHandover, format: 'csv' | 'zip' = 'csv') => void run(async signal => {
    const fetchFile = format === 'csv' ? api.download : downloadInvoiceHandoverBundle;
    const blob = await fetchFile(period, entry, { signal });
    if (signal.aborted) return;
    const filename = format === 'csv' ? fileName : invoiceHandoverBundleFilename;
    saveDownload(blob, filename(handoverPeriodKey(period), entry.revision, entry.id));
  }, format === 'csv' ? 'Die CSV konnte nicht geladen werden.' : 'Das Belegpaket konnte nicht vollständig geladen werden. Die CSV ist separat abrufbar.');
  const openDatev = (entry: InvoiceHandover) => {
    setDatevEntry(entry); setDatevPreview(null); setDatevPart(1);
    void run(async signal => {
      const preview = await readDatevInvoiceHandover(period, entry, { signal });
      if (!signal.aborted) setDatevPreview(preview);
    }, 'Die DATEV-Vorschau konnte nicht geladen werden.');
  };
  const downloadDatev = (entry: InvoiceHandover, part?: number) => void run(async signal => {
    const blob = part === undefined ? await downloadDatevInvoiceHandoverManifest(period, entry, { signal })
      : await downloadDatevInvoiceHandover(period, entry, part, { signal });
    if (signal.aborted) return;
    const key = handoverPeriodKey(period);
    const filename = part === undefined ? datevInvoiceHandoverManifestFilename(key, entry.revision, entry.id)
      : datevInvoiceHandoverFilename(key, entry.revision, entry.id, part, datevPartCount);
    saveDownload(blob, filename);
  }, part === undefined ? 'Die DATEV-Belegliste konnte nicht geladen werden.' : 'Das DATEV-ZIP konnte nicht vollständig geladen werden.');
  const finish = () => {
    if (!state?.pending || !action) return;
    const id = state.pending.id;
    void run(async signal => {
      const next = await api.finish(organizationId, period, id, action, { signal });
      if (signal.aborted) return;
      setState(next); setAction(null);
      setNotice(action === 'confirm' ? 'Übergabe bestätigt. Diese Version ist jetzt der Vergleichsstand.' : 'Vorbereitete Datei verworfen.');
    }, 'Die Aktion wurde nicht bestätigt. Bitte prüfen Sie den aktuellen Übergabestand.');
  };

  return <section aria-label={bank ? 'Übergabe der Banknachweise' : 'Rechnungsübergabe für die Buchhaltung'} className="space-y-3 rounded-lg border p-3 sm:p-4">
    <p className="text-sm">{periodLabel}. {bank ? 'Die erste Übergabe enthält alle bestätigten EUR-Banknachweise. Bankbetrag und Skonto stehen in eigenen Spalten.'
      : 'Die erste Übergabe enthält alle Belege dieser Auswertung.'} Folgende Dateien enthalten Änderungen seit der letzten bestätigten Übergabe dieses Zeitraums.</p>
    {!bank && <p className="text-xs text-muted-foreground">Das ZIP enthält die CSV, verfügbare Dateien zu neuen oder geänderten Belegen und eine Belegliste. Fehlende Dateien stehen in der Belegliste.</p>}
    {!state && !error && <p role="status" className="text-sm text-muted-foreground">Übergabestand wird geladen …</p>}
    {notice && <p role="status" className="text-sm font-medium">{notice}</p>}
    {error && !action && !datevEntry && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {state?.confirmed && <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
      <p>Letzte bestätigte Übergabe am {timestamp.format(new Date(state.confirmed.finishedAt!))} · Version {state.confirmed.revision}</p>
      <div className="flex flex-wrap gap-2">
        {!bank && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setReviewEntry(state.confirmed!)}>Letzte Übergabe prüfen</Button>}
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => download(state.confirmed!)}>Letzte CSV erneut laden</Button>
        {!bank && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => download(state.confirmed!, 'zip')}>Letztes Belegpaket</Button>}
        {!bank && <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => openDatev(state.confirmed!)}>Letzte DATEV-Belege</Button>}
      </div>
    </div>}
    {state?.confirmed && state.confirmed.revision > 1 && <details className="rounded-md border p-3" open={historyOpen}
      onToggle={event => setHistoryOpen(event.currentTarget.open)}>
      <summary className="w-fit cursor-pointer text-sm font-medium">{bank ? 'Verlauf der Bankübergaben' : 'Verlauf der Rechnungsübergaben'}</summary>
      {historyOpen && <ConfirmedHistory key={state.confirmed.id} organizationId={organizationId} year={year} month={month}
        bank={bank} latest={state.confirmed} busy={busy} onDownload={download} onDatev={openDatev} onReview={setReviewEntry} />}
    </details>}
    {state?.pending && <div className="space-y-2 rounded-md border bg-muted/30 p-3">
      <div>
        <p className="text-sm font-semibold">Vorbereitet · Version {state.pending.revision}</p>
        <p className="text-sm text-muted-foreground">{timestamp.format(new Date(state.pending.preparedAt))} · {state.pending.addedCount} neu · {state.pending.changedCount} geändert · {state.pending.removedCount} entfallen</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!bank && <Button type="button" disabled={busy} variant="outline" onClick={() => setReviewEntry(state.pending!)}>Belege prüfen</Button>}
        <Button type="button" disabled={busy} onClick={() => download(state.pending!)}>CSV zur Übergabe laden</Button>
        {!bank && <Button type="button" disabled={busy} variant="outline" onClick={() => download(state.pending!, 'zip')}>Belegpaket als ZIP</Button>}
        {!bank && <Button type="button" disabled={busy} variant="outline" onClick={() => openDatev(state.pending!)}>DATEV-Belege</Button>}
        <Button type="button" disabled={busy} variant="outline" onClick={() => setAction('confirm')}>Übergabe bestätigen</Button>
        <Button type="button" disabled={busy} variant="ghost" onClick={() => setAction('discard')}>Entwurf verwerfen</Button>
      </div>
    </div>}
    <div className="flex flex-wrap gap-2">
      {state && !state.pending && <Button type="button" disabled={busy} onClick={prepare}>{state.confirmed ? 'Änderungsdatei vorbereiten' : 'Erste Übergabe vorbereiten'}</Button>}
      {(state || error) && <Button type="button" disabled={busy} size="sm" variant="outline" onClick={() => setRevision(value => value + 1)}>Übergabestand aktualisieren</Button>}
      {busy && <span role="status" className="self-center text-sm text-muted-foreground">Bitte warten …</span>}
    </div>
    {reviewEntry && <InvoiceHandoverReviewDialog key={reviewEntry.id} organizationId={organizationId} year={year} month={month}
      periodLabel={periodLabel} entry={reviewEntry} onClose={() => setReviewEntry(null)} />}
    {action && state?.pending && <DocumentDialog open busy={busy} onOpenChange={open => { if (!open && !busy) setAction(null); }}
      title={action === 'confirm' ? bank ? 'Bankübergabe bestätigen' : 'Rechnungsübergabe bestätigen' : 'Vorbereitete Datei verwerfen'}
      description={action === 'confirm' ? 'Bestätigen Sie die Übergabe, sobald diese Version bei der Buchhaltung ist. Sie wird der nächste Vergleichsstand.'
        : 'Die vorbereitete Datei wird verworfen. Sie können einen aktuellen Stand vorbereiten.'}
      cancelLabel="Abbrechen" footer={<Button type="button" disabled={busy} onClick={finish}>
        {action === 'confirm' ? 'Als übergeben bestätigen' : 'Datei verwerfen'}
      </Button>}>
      <p className="text-sm">{periodLabel} · Version {state.pending.revision}</p>
      <p className="break-all text-xs text-muted-foreground">{fileName(state.period, state.pending.revision, state.pending.id)}</p>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </DocumentDialog>}
    {datevEntry && <DocumentDialog open dirty={false} busy={busy} onOpenChange={open => { if (!open && !busy) { setDatevEntry(null); setError(''); } }}
      title="DATEV-Belege herunterladen" description="Die ZIP-Dateien sind für DATEV Belegtransfer. Die separate Belegliste dient zur Kontrolle."
      cancelLabel="Schließen" footer={<Button type="button" disabled={busy || !datevPartCount} onClick={() => downloadDatev(datevEntry, datevPart)}>
        {datevPartCount > 1 ? `Teil ${datevPart} laden` : 'DATEV-ZIP laden'}
      </Button>}>
      <div className="space-y-2 text-sm">
        <p>{periodLabel} · Version {datevEntry.revision}</p>
        {datevPreview ? <>
          <p className="font-medium">{datevPartCount > 1 ? `${datevPreview.pdfCount} neue PDF-Belege in ${datevPartCount} ZIP-Dateien`
            : datevPreview.pdfCount === 1 ? '1 neuer PDF-Beleg im Paket'
              : datevPreview.pdfCount > 1 ? `${datevPreview.pdfCount} neue PDF-Belege im Paket` : 'Keine neuen PDF-Belege für dieses Paket.'}</p>
          {datevPartCount > 1 && <label className="block space-y-1">
            <span className="block font-medium">ZIP-Paket</span>
            <select className="h-9 w-full rounded-md border bg-background px-2" value={datevPart} disabled={busy}
              onChange={event => setDatevPart(Number(event.target.value))}>
              {datevPreview.parts.map(({ pdfCount }, index) => <option key={index + 1} value={index + 1}>
                Teil {index + 1} von {datevPartCount} · {pdfCount} {pdfCount === 1 ? 'Beleg' : 'Belege'}
              </option>)}
            </select>
          </label>}
          {(datevPreview.newWithoutPdfCount > 0 || datevPreview.oversizedPdfCount > 0 || datevEntry.changedCount > 0 || datevEntry.removedCount > 0) &&
            <p className="text-muted-foreground">{datevPreview.newWithoutPdfCount} ohne verfügbares PDF · {datevPreview.oversizedPdfCount} PDF über 20 MB · {datevEntry.changedCount} geändert · {datevEntry.removedCount} entfallen. Diese Fälle stehen zur Prüfung in der DATEV-Belegliste.</p>}
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => downloadDatev(datevEntry)}>DATEV-Belegliste laden</Button>
        </> : !error && <p role="status" className="text-muted-foreground">DATEV-Vorschau wird geladen …</p>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
      </div>
    </DocumentDialog>}
  </section>;
}

function ConfirmedHistory({ organizationId, year, month, bank, latest, busy, onDownload, onDatev, onReview }: {
  organizationId: string; year: number; month?: number; bank: boolean; latest: InvoiceHandover; busy: boolean;
  onDownload: (entry: InvoiceHandover, format: 'csv' | 'zip') => void;
  onDatev: (entry: InvoiceHandover) => void;
  onReview: (entry: InvoiceHandover) => void;
}) {
  const [cursors, setCursors] = useState([latest.revision]);
  const [result, setResult] = useState<HandoverHistoryPage | 'error' | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);
  const cursor = cursors[cursors.length - 1];
  useEffect(() => {
    const request = new AbortController();
    const load = bank ? bankHandoverApi.history : listInvoiceHandoverHistory;
    void load(organizationId, { year, month }, cursor, { signal: request.signal }).then(page => {
      if (!request.signal.aborted) {
        setResult(cursor === latest.revision && page.entries[0]?.id !== latest.previousId ? 'error' : page);
      }
    }, () => { if (!request.signal.aborted) setResult('error'); });
    return () => request.abort();
  }, [organizationId, year, month, bank, cursor, requestNumber, latest.revision, latest.previousId]);

  if (result === null) return <p role="status" className="mt-3 text-sm text-muted-foreground">Frühere Übergaben werden geladen …</p>;
  if (result === 'error') return <div className="mt-3 space-y-2 text-sm">
    <p role="alert">Der Übergabeverlauf konnte nicht geladen werden.</p>
    <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => { setResult(null); setRequestNumber(value => value + 1); }}>Verlauf erneut laden</Button>
  </div>;
  return <div className="mt-3 space-y-3">
    <ul className="divide-y" aria-label="Frühere bestätigte Übergaben">
      {result.entries.map(entry => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
        <div className="min-w-0 break-words">
          <p className="font-medium">Version {entry.revision} · {timestamp.format(new Date(entry.finishedAt))}</p>
          {entry.confirmedBy && <p className="text-muted-foreground">Bestätigt von {entry.confirmedBy}</p>}
          <p className="text-xs text-muted-foreground">{entry.addedCount} neu · {entry.changedCount} geändert · {entry.removedCount} entfallen</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!bank && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onReview(entry)}
            aria-label={`Belege für Version ${entry.revision} prüfen`}>Belege prüfen</Button>}
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onDownload(entry, 'csv')}
            aria-label={`CSV für Version ${entry.revision} laden`}>CSV laden</Button>
          {!bank && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onDownload(entry, 'zip')}
            aria-label={`ZIP für Version ${entry.revision} laden`}>ZIP laden</Button>}
          {!bank && <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onDatev(entry)}
            aria-label={`DATEV-Belege für Version ${entry.revision}`}>DATEV-Belege</Button>}
        </div>
      </li>)}
    </ul>
    {(cursors.length > 1 || result.nextBeforeRevision !== null) && <nav aria-label="Seiten des Übergabeverlaufs" className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" disabled={busy || cursors.length === 1}
        onClick={() => { setResult(null); setCursors(current => current.slice(0, -1)); }}>Neuere Versionen</Button>
      <Button type="button" size="sm" variant="outline" disabled={busy || result.nextBeforeRevision === null}
        onClick={() => {
          if (result.nextBeforeRevision === null) return;
          const next = result.nextBeforeRevision;
          setResult(null);
          setCursors(current => [...current, next]);
        }}>Ältere Versionen</Button>
    </nav>}
  </div>;
}
