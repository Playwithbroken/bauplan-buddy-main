import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DocumentDialog } from './DocumentDialog';
import { BankPaymentMatchDialog } from './BankPaymentMatchDialog';
import { BankAllocationInvoiceDialog } from './InvoicePaymentsDialog';
import { BankCsvProfiles } from './BankCsvProfiles';
import { SupplierBankReviewDialog } from './SupplierBankReviewDialog';
import { CamtDetailReviewPanel } from './CamtDetailReviewPanel';
import type { SupplierBankEntry } from '@/services/api/supplierBankReviewApi';
import type { BankCsvProfile } from '@/services/api/bankCsvProfileApi';
import { ApiError } from '@/services/apiClient';
import { bankCsvByteLimit, bankFileFormat, getBankImport, getBankImportReconciliation, importBankStatement, listBankImports, previewBankStatement, type BankCamtBatch, type BankImport, type BankImportList, type BankPreview, type BankReconciliationRow, type BankSource } from '@/services/api/bankStatementApi';

const money = (value: string) => { const [whole, fraction] = value.replace(/^-/, '').split('.'); return `${value.startsWith('-') ? '-' : ''}${BigInt(whole).toLocaleString('de-DE')},${fraction}\u00a0€`; };
const maskedAccount = (value: string) => `${value.slice(0, 2)} ···· ${value.slice(-4)}`;
const formatLabel = (source: Pick<BankPreview, 'sourceFormat' | 'profile'>) => source.sourceFormat === 'CAMT_053' ? 'camt.053 · Version 08' : source.profile?.name ?? 'Standard · sechs Pflichtspalten';
const messages: Record<string, string> = {
  bank_input_invalid: 'Bitte eine CSV- oder CAMT-Datei und eine IBAN mit gültiger Prüfziffer angeben.',
  bank_header_invalid: 'Die Spalten sind nicht eindeutig. Benötigt: Buchungs-ID, Datum, Name, Verwendungszweck, Betrag, Währung.',
  bank_csv_invalid: 'Die CSV-Struktur ist ungültig. Bitte Anführungszeichen und Trennzeichen prüfen.',
  bank_row_invalid: 'Eine Zeile enthält einen ungültigen Betrag oder Text. Beträge dürfen höchstens zwei Nachkommastellen haben.',
  bank_booking_id_invalid: 'Jede Zeile benötigt eine stabile Buchungs-ID der Bank. Fehlende IDs nicht durch Zeilennummern ersetzen.',
  bank_booking_id_duplicate: 'Eine Buchungs-ID kommt innerhalb der Datei mehrfach vor. Es wurde nichts importiert.',
  bank_booking_id_conflict: 'Eine bekannte Buchungs-ID enthält abweichende Daten. Der gesamte Import bleibt gesperrt; bitte das Bankoriginal prüfen.',
  bank_date_invalid: 'Ein Buchungsdatum ist ungültig oder liegt in der Zukunft.',
  bank_currency_unsupported: 'Diese erste Importstufe unterstützt nur ausdrücklich angegebene EUR-Buchungen. Es wird keine Zeile übersprungen.',
  bank_rows_empty: 'Die Datei enthält keine Buchungen.',
  bank_file_limit: 'Die Datei darf höchstens 256 KiB groß sein.', bank_row_limit: 'Höchstens 500 Buchungen pro Datei. Bitte einen kleineren Zeitraum exportieren.',
  bank_storage_limit: 'Das Pilotlimit von 5.000 Buchungen oder 1.000 Importen ist erreicht. Es wurden keine Daten abgeschnitten.',
  bank_idempotency_conflict: 'Diese Importanfrage wurde bereits mit anderen Daten verwendet. Bitte neu prüfen.',
  bank_confirmation_invalid: 'Die geprüfte Datei stimmt nicht mehr mit der Bestätigung überein. Bitte erneut prüfen.',
  bank_profile_invalid: 'Das Spaltenprofil ist unvollständig oder uneindeutig. Bitte die Zuordnung prüfen.',
  bank_profile_not_found: 'Dieses Spaltenprofil ist in dieser Firma nicht verfügbar. Profile neu laden und neu prüfen.',
  bank_profile_changed: 'Die Profil-Prüfsumme stimmt nicht mehr. Bitte Profile neu laden; nichts wird ungeprüft übernommen.',
  bank_source_profile_conflict: 'Diese Originaldatei wurde bereits mit einem anderen Profil gespeichert. Bitte den ursprünglichen Import ansehen; keine neue Interpretation derselben Quelle.',
  bank_camt_xml_invalid: 'Die XML-Datei konnte nicht sicher gelesen werden. Bitte prüfe das Original aus dem Onlinebanking.',
  bank_camt_structure_invalid: 'Die XML-Struktur ist für diesen Import nicht eindeutig.',
  bank_camt_version_unsupported: 'Dieser Import unterstützt camt.053.001.08. Wähle einen Kontoauszug in dieser Version.',
  bank_camt_account_mismatch: 'Die IBAN im CAMT-Auszug passt nicht zum gewählten Konto. Prüfe Datei und IBAN.',
  bank_camt_profile_invalid: 'CAMT verwendet sein eigenes Format. Wähle die XML-Datei erneut ohne CSV-Spaltenprofil.',
  bank_camt_entry_unsupported: 'Der Auszug enthält einen ungebuchten oder stornierten Posten. Prüfe den Kontoauszug.',
  bank_camt_batch_conflict: 'Anzahl, Beträge oder Buchungsrichtung eines CAMT-Postens passen nicht zur Gesamtsumme. Prüfe das Bankoriginal.',
  bank_camt_batch_overlap: 'Ein Sammelposten könnte eine bereits erfasste Buchung enthalten oder dieselbe Summe abbilden. Prüfe beide Bankoriginale vor dem Import.',
  bank_camt_partial_statement: 'Die Datei ist als Teil eines mehrseitigen Kontoauszugs gekennzeichnet. Exportiere einen vollständigen Auszug.',
  bank_cross_format_overlap: 'Datum und Betrag überschneiden sich mit einem Import im anderen Format, die Buchungsreferenz weicht ab. Prüfe beide Originale vor dem Import.',
};
function failure(error: unknown) {
  if (error instanceof Error && error.message === 'bank_file_invalid') return 'Bitte eine CSV- oder CAMT-Datei in UTF-8 bis höchstens 256 KiB auswählen.';
  if (error instanceof Error && error.message === 'bank_file_encoding_invalid') return 'Die Datei konnte nicht verlustfrei als UTF-8 gelesen werden. Bitte einen UTF-8-Export verwenden.';
  if (error instanceof ApiError && error.statusCode === 403) return 'Für Bankimporte fehlen die Berechtigungen.';
  const payload = error instanceof ApiError ? error.details as { error?: string; row?: number } | undefined : undefined;
  return (payload?.error && messages[payload.error] || 'Bankdaten konnten nicht verlässlich geladen oder gespeichert werden. Es wird kein Erfolg angenommen.') + (Number.isInteger(payload?.row) ? ` Buchung ${Number(payload?.row) - 1}.` : '');
}
const batchStatus: Record<BankCamtBatch['detailStatus'], string> = {
  complete: 'Vollständig aufgeschlüsselt',
  partial: 'Teilweise aufgeschlüsselt',
  aggregate: 'Nur Gesamtsumme',
};
function BatchDetails({ batch, reviewSource, onPaymentChanged }: { batch: BankCamtBatch;
  reviewSource?: { organizationId: string; entryId: string; contentSha256: string }; onPaymentChanged: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [shown, setShown] = useState(20);
  const [reviewNumber, setReviewNumber] = useState<number | null>(null);
  const count = batch.transactionCount;
  return <div className="space-y-2">
    <p className="text-sm font-medium">Bank-Sammelposten</p>
    <p className="text-xs text-muted-foreground">{batchStatus[batch.detailStatus]} · {count === null ? 'Gesamtzahl unbekannt' : `${count} ${count === 1 ? 'Einzelumsatz' : 'Einzelumsätze'} laut Bank`}</p>
    {batch.details.length > 0 && <details className="rounded-md bg-muted/50 p-2.5" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer break-words text-sm font-medium">Einzelumsätze anzeigen ({batch.details.length})</summary>
      {open && <>
        <ol className="mt-2 divide-y">
          {batch.details.slice(0, shown).map((detail, index) => <li key={index} className="space-y-2 py-2 text-sm">
            <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
              <div className="min-w-0 flex-[2_1_12rem] break-words">
                <p className="font-medium">{detail.name || 'Name nicht angegeben'}</p>
                {detail.purpose && <p className="whitespace-pre-wrap text-muted-foreground">{detail.purpose}</p>}
              </div>
              <span className="tabular-nums">{detail.amount === null ? 'Betrag fehlt' : money(detail.amount)}</span>
            </div>
            {reviewSource && detail.amount !== null && <>
              <Button type="button" variant="outline" size="sm" className="min-h-10" aria-expanded={reviewNumber === index + 1}
                aria-label={reviewNumber === index + 1 ? `Belegzuordnung für Einzelumsatz ${index + 1} schließen` : `Belegzuordnung für Einzelumsatz ${index + 1} öffnen`}
                onClick={() => setReviewNumber(current => current === index + 1 ? null : index + 1)}>
                {reviewNumber === index + 1 ? 'Prüfung schließen' : 'Beleg zuordnen'}
              </Button>
              {reviewNumber === index + 1 && <CamtDetailReviewPanel {...reviewSource} detailNumber={index + 1} documentType={detail.amount.startsWith('-') ? 'SUPPLIER' : 'CUSTOMER'} formatMoney={money} onPaymentChanged={onPaymentChanged} />}
            </>}
          </li>)}
        </ol>
        {shown < batch.details.length && <Button variant="outline" size="sm" onClick={() => setShown(value => value + 20)}>Weitere Einzelumsätze anzeigen</Button>}
      </>}
    </details>}
    {!batch.details.some(detail => detail.amount !== null) && <p className="text-xs text-muted-foreground">Für die Belegzuordnung fehlt ein Einzelumsatz mit Betrag.</p>}
  </div>;
}
type ReviewFilter = 'all' | 'remaining' | 'confirmed';
type ReviewSelection = { filter: ReviewFilter; query: string };
const initialReview: ReviewSelection = { filter: 'all', query: '' };

function StatementRows({ data, saved, selection = initialReview, onSelection, onMatch, onSupplierReview }: {
  data: BankPreview; saved?: BankImport; selection?: ReviewSelection; onSelection?: (value: ReviewSelection) => void;
  onMatch?: (entryId: string, bookingId: string, refundMode: boolean) => void; onSupplierReview?: (entry: SupplierBankEntry) => void;
}) {
  const [shown, setShown] = useState(20);
  const [progress, setProgress] = useState<BankReconciliationRow[] | null>(null);
  const [pending, setPending] = useState(Boolean(saved));
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const refreshProgress = () => setRevision(value => value + 1);
  useEffect(() => {
    if (!saved) return;
    const controller = new AbortController();
    setFailed(false);
    setPending(true);
    void getBankImportReconciliation(saved, controller.signal).then(next => {
      if (!controller.signal.aborted) setProgress(next);
    }).catch(() => {
      if (!controller.signal.aborted) { setProgress(null); setFailed(true); }
    }).finally(() => {
      if (!controller.signal.aborted) setPending(false);
    });
    return () => controller.abort();
  }, [saved, revision]);

  const byId = new Map(progress?.map(row => [row.entryId, row]));
  const remainingCount = progress?.filter(row => row.remainingAmount !== '0.00').length;
  const query = selection.query.trim().toLocaleLowerCase('de-DE');
  const visible = data.entries.filter(row => {
    const status = row.entryId ? byId.get(row.entryId) : undefined;
    if (status && selection.filter !== 'all' && (status.remainingAmount === '0.00') !== (selection.filter === 'confirmed')) return false;
    if (!query) return true;
    const matches = (value: string) => value.toLocaleLowerCase('de-DE').includes(query);
    return matches(row.bookingId) || matches(row.name) || matches(row.purpose)
      || row.camtBatch?.details.some(detail => matches(detail.name) || matches(detail.purpose));
  });
  const select = (next: ReviewSelection) => { setShown(20); onSelection?.(next); };
  return <section className="space-y-3" aria-label="Buchungen zur Prüfung">
    <p className="text-sm text-muted-foreground">{data.rowCount} {data.rowCount === 1 ? 'Buchung' : 'Buchungen'} · {data.newCount} neu · {data.duplicateCount} bereits vorhanden</p>
    <div className="grid gap-3 dialog-sm:grid-cols-2"><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Positive Dateibeträge · kein Kontostand</p><p className="break-words text-lg font-semibold tabular-nums">{money(data.creditsAmount)}</p></div><div className="rounded-lg border p-3"><p className="text-xs text-muted-foreground">Negative Dateibeträge · keine Kostenbuchung</p><p className="break-words text-lg font-semibold tabular-nums">{money(data.debitsAmount)}</p></div></div>
    <p className="text-xs leading-relaxed text-muted-foreground">Summen beziehen sich auf alle Zeilen dieser Datei, einschließlich bereits vorhandener Buchungen. Nicht als Zahlungseingang, Umsatz oder Liquidität auswerten.</p>
    {saved && <div className="space-y-2 rounded-lg border p-3">
      <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
        <label className="space-y-1 text-sm">Buchung suchen
          <Input type="search" value={selection.query} placeholder="Name, Verwendungszweck oder Buchungs-ID" maxLength={200}
            onChange={event => select({ ...selection, query: event.target.value })} />
        </label>
        <label className="space-y-1 text-sm">Abgleichstand
          <select className="block h-10 w-full min-w-0 rounded-md border border-input bg-background px-2" value={progress ? selection.filter : 'all'}
            disabled={!progress} onChange={event => select({ ...selection, filter: event.target.value as ReviewFilter })}>
            <option value="all">Alle Buchungen</option>
            <option value="remaining">Mit Restbetrag{remainingCount === undefined ? '' : ` (${remainingCount})`}</option>
            <option value="confirmed">Vollständig bestätigt{remainingCount === undefined ? '' : ` (${data.rowCount - remainingCount})`}</option>
          </select>
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-xs text-muted-foreground">{pending ? 'Abgleichstand wird geladen…'
          : failed ? 'Abgleichstand konnte nicht geladen werden. Die Buchungen bleiben zur Prüfung verfügbar.'
            : `${visible.length} von ${data.rowCount} Buchungen angezeigt`}</p>
        <Button variant="outline" size="sm" disabled={pending} onClick={refreshProgress}>Abgleichstand aktualisieren</Button>
      </div>
      {progress && <p className="text-xs text-muted-foreground">Der Restbetrag kann auch Buchungen ohne Rechnungsbezug enthalten.</p>}
    </div>}
    {visible.length === 0 && <p className="text-sm text-muted-foreground">Keine Buchungen für diese Auswahl.</p>}
    <ol className="space-y-2">{visible.slice(0, shown).map(row => {
      const status = row.entryId ? byId.get(row.entryId) : undefined;
      return <li key={row.bookingId} className="min-w-0 space-y-2 rounded-lg border p-3"><div className="flex flex-wrap items-baseline justify-between gap-2"><span className="text-sm">{row.bookingDate.split('-').reverse().join('.')} · {row.duplicate ? 'Bereits vorhanden' : 'Neu in dieser Datei'}</span><strong className="break-words tabular-nums">{money(row.amount)}</strong></div>
      {status && <p className="break-words rounded-md bg-muted/50 px-2 py-1.5 text-xs tabular-nums">{status.remainingAmount === '0.00' ? 'Vollständig bestätigt'
        : status.confirmedAmount === '0.00' ? `Unbestätigt · Rest ${money(status.remainingAmount)}`
          : `${money(status.confirmedAmount)} bestätigt · Rest ${money(status.remainingAmount)}`}</p>}
      {row.camtBatch ? <BatchDetails batch={row.camtBatch} reviewSource={onMatch && row.entryId ? { organizationId: data.organizationId, entryId: row.entryId, contentSha256: row.contentSha256 } : undefined}
        onPaymentChanged={refreshProgress} /> : <p className="break-words text-sm font-medium">{row.name || 'Name nicht angegeben'}</p>}
      {(!row.camtBatch || row.purpose) && <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{row.purpose || 'Kein Verwendungszweck'}</p>}
      <p className="break-all text-xs text-muted-foreground">Buchungs-ID: {row.bookingId}</p>{!row.camtBatch && (onMatch && row.entryId ? <div className="flex flex-wrap gap-2">
      <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => onMatch(row.entryId!, row.bookingId, row.amount.startsWith('-'))}>Zuordnung prüfen</Button>
      {onSupplierReview && row.amount.startsWith('-') && <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => onSupplierReview({ id: row.entryId!, bookingId: row.bookingId, amount: row.amount })}>Lieferantenrechnung prüfen</Button>}
    </div> : <p className="text-xs text-muted-foreground">Zuordnungsstand hier nicht geprüft.</p>)}</li>;
    })}</ol>
    {shown < visible.length ? <Button variant="outline" onClick={() => setShown(value => value + 20)}>Weitere 20 Buchungen anzeigen</Button> : null}
  </section>;
}
export function BankStatementImportDialog({ organizationId, onClose }: { organizationId: string; onClose: () => void }) {
  const [account, setAccount] = useState(''); const [source, setSource] = useState<BankSource | null>(null); const [preview, setPreview] = useState<BankPreview | null>(null);
  const [saved, setSaved] = useState<BankImport | null>(null); const [history, setHistory] = useState<BankImportList | null>(null); const [page, setPage] = useState(0);
  const [reviewSelection, setReviewSelection] = useState(initialReview);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [historyError, setHistoryError] = useState(''); const [notice, setNotice] = useState(''); const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<{ source: BankSource; sha: string; key: string } | null>(null);
  const [profile, setProfile] = useState<BankCsvProfile | null>(null); const [profileBusy, setProfileBusy] = useState(false);
  const [matchEntry, setMatchEntry] = useState<{ entryId: string; bookingId: string; refundMode:boolean } | null>(null);
  const [supplierEntry, setSupplierEntry] = useState<SupplierBankEntry | null>(null);
  const active = useRef(true); const lock = useRef(false); const historyRequest = useRef(0);
  const savedProofRef = useRef<HTMLParagraphElement>(null);
  // Keep header/footer fixed and bring the saved result back into the content pane.
  useEffect(() => { if (saved) savedProofRef.current?.parentElement?.scrollTo?.({ top: 0 }); }, [saved]);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const refresh = useCallback(async () => {
    const version = ++historyRequest.current;
    setHistoryError(''); setHistory(null);
    try { const next = await listBankImports(organizationId, page); if (active.current && historyRequest.current === version) setHistory(next); }
    catch (err) { if (active.current && historyRequest.current === version) setHistoryError(failure(err)); }
  }, [organizationId, page]);
  useEffect(() => { void refresh(); }, [refresh]);
  const run = async (task: () => Promise<void>) => {
    if (lock.current) return; lock.current = true; setBusy(true); setError('');
    try { await task(); } catch (err) { if (active.current) setError(failure(err)); }
    finally { lock.current = false; if (active.current) setBusy(false); }
  };
  const chooseFile = (file?: File) => {
    if (lock.current || profileBusy || pending) return;
    setPreview(null); setSaved(null); setSource(null); setConfirmed(false); setNotice('');
    if (!file) return;
    void run(async () => {
      const format = bankFileFormat(file.name);
      if (!format || file.size > bankCsvByteLimit) throw new Error('bank_file_invalid');
      const bytes = await file.arrayBuffer();
      // Preserve UTF-8 BOM in the stored original, reject lossy decoding.
      let original: string;
      try { original = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { throw new Error('bank_file_encoding_invalid'); }
      if (active.current) setSource(format === 'CAMT_053' ? { accountIban: '', fileName: file.name, sourceXml: original } : { accountIban: '', fileName: file.name, sourceCsv: original });
    });
  };
  const sourceForAccount = (selected: BankSource): BankSource => selected.sourceCsv !== undefined && profile
    ? { fileName: selected.fileName, accountIban: account, sourceCsv: selected.sourceCsv, profileId: profile.id, expectedProfileSha256: profile.sha256 }
    : { ...selected, accountIban: account };
  const check = () => void run(async () => {
    if (!source || profileBusy) return; setPreview(null); setSaved(null); setConfirmed(false); setNotice('');
    const next = await previewBankStatement(organizationId, sourceForAccount(source)); if (active.current) setPreview(next);
  });
  const store = () => {
    if (profileBusy || !pending && (!source || !preview || !confirmed)) return;
    const operation = pending ?? { source: sourceForAccount(source!), sha: preview!.sourceSha256, key: crypto.randomUUID() };
    void run(async () => {
      setPending(operation);
      try {
        const result = await importBankStatement(organizationId, operation.source, operation.sha, operation.key);
        if (!active.current) return;
        setSaved(result.data); setReviewSelection(initialReview); setPreview(null); setPending(null); setConfirmed(false);
        setNotice(result.replayed ? 'Dieser Import ist bereits gespeichert. Keine Buchung wurde doppelt angelegt.' : 'Zur Prüfung gespeichert. Rechnungen und Zahlungsstände wurden nicht verändert.');
        await refresh();
      } catch (err) {
        if (active.current && err instanceof ApiError && err.statusCode >= 400 && err.statusCode < 500 && err.statusCode !== 408 && err.statusCode !== 429) { setPending(null); setPreview(null); setConfirmed(false); }
        throw err;
      }
    });
  };
  const openSaved = (id: string) => { if (profileBusy) return; void run(async () => { const result = await getBankImport(organizationId, id); if (active.current) { setSaved(result); if (id !== saved?.id) setReviewSelection(initialReview); setPreview(null); setNotice(''); setConfirmed(false); } }); };
  if (supplierEntry) return <SupplierBankReviewDialog organizationId={organizationId} entry={supplierEntry} onClose={() => setSupplierEntry(null)} />;
  if (matchEntry) return <BankPaymentMatchDialog key={matchEntry.entryId} organizationId={organizationId} {...matchEntry}
    renderInvoice={(target, onBack) => <BankAllocationInvoiceDialog organizationId={organizationId} target={target} onBack={onBack} />}
    onClose={() => setMatchEntry(null)} />;
  return <DocumentDialog open busy={busy} onOpenChange={open => { if (!open) onClose(); }} title="Bankimport · Prüfliste" description="Bankdateien prüfen und unverändert speichern. Keine Bankverbindung oder automatische Zahlungserfassung." cancelLabel="Schließen" footer={null}>
    {!saved ? <section className="space-y-4" aria-label="Bankdatei importieren"><div><h3 className="text-base font-semibold">1. Konto und Datei wählen</h3><p className="mt-1 text-sm leading-relaxed text-muted-foreground">IBAN des Kontos, aus dem die Datei stammt. Die Prüfziffer bestätigt nicht den Kontoinhaber. Nur berechtigte Firmenkonten importieren.</p></div>
      <label className="block space-y-2 text-sm">IBAN des importierten Kontos<Input value={account} disabled={busy || profileBusy || Boolean(pending)} autoComplete="off" maxLength={64} onChange={event => { setAccount(event.target.value); setPreview(null); setConfirmed(false); setSaved(null); setNotice(''); }} /></label>
      <label className="block space-y-2 text-sm">Bankdatei · CSV oder CAMT<Input type="file" accept=".csv,.xml,.camt,.camt053,text/csv,application/xml,text/xml" disabled={busy || profileBusy || Boolean(pending)} onChange={event => chooseFile(event.target.files?.[0])} className="h-auto min-h-11 min-w-0 py-2 file:mr-2 file:text-sm" /></label>
      {source ? <p className="break-words text-xs text-muted-foreground">Gewählt: {source.fileName}</p> : null}
      {source?.sourceXml === undefined && <BankCsvProfiles organizationId={organizationId} value={profile} disabled={busy || Boolean(pending)} onLockChange={setProfileBusy} onChange={next => { setProfile(next); setPreview(null); setConfirmed(false); setNotice(''); }} />}
      <details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm font-medium">Unterstützte Formate</summary><p className="mt-3 text-sm leading-relaxed">CSV mit Buchungs-ID, Datum, Name, Verwendungszweck, Betrag und Währung. Abweichende Spaltennamen lassen sich über Firmenprofile zuordnen.</p><p className="mt-2 text-sm leading-relaxed">CAMT als XML in Version camt.053.001.08 für das gewählte Konto. Unterstützt werden gebuchte Einzel- und Sammelposten mit Bankreferenz.</p><p className="mt-2 text-xs text-muted-foreground">UTF-8, EUR, höchstens 256 KiB und 500 Buchungen. Bei einem Fehler bleibt der gesamte Import in der Prüfung.</p></details>
      <Button variant="outline" className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={!source || !account.trim() || busy || profileBusy || Boolean(pending)} onClick={check}>{busy ? 'Wird geprüft…' : 'Datei prüfen – noch nicht speichern'}</Button>
    </section> : <Button variant="outline" disabled={busy} onClick={() => { setSaved(null); setSource(null); setPreview(null); setConfirmed(false); setNotice(''); }}>Weitere Datei prüfen</Button>}
    {error ? <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</p> : null}
    {pending ? <section className="space-y-3 rounded-lg border p-3"><p className="text-sm">Der Ausgang der Speicherung ist noch nicht bestätigt. Dieselbe Datei mit derselben Importkennung erneut abfragen; kein neuer Import nötig.</p><Button className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={busy} onClick={store}>Speicherung sicher erneut prüfen</Button></section> : null}
    {notice ? <p role="status" className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">{notice}</p> : null}
    {saved ? <p ref={savedProofRef} className="break-words text-sm text-muted-foreground">Gelesen mit: {formatLabel(saved)}{saved.profile ? <span className="mt-1 block break-all text-xs">Profil-Prüfsumme: {saved.profile.sha256}</span> : null}</p> : null}
    {preview ? <section className="space-y-4"><h3 className="text-base font-semibold">2. Vorschau prüfen und bestätigen</h3><p className="break-words text-sm text-muted-foreground">Gelesen mit: {formatLabel(preview)}</p>{preview.sourceFormat === 'CAMT_053' && <p className="text-sm">Konto {maskedAccount(preview.accountIban)} stimmt mit der XML-Datei überein.</p>}<StatementRows key={preview.sourceSha256} data={preview} /><label className="flex items-start gap-2 text-sm leading-relaxed"><input className="mt-1 shrink-0" type="checkbox" checked={confirmed} disabled={busy || profileBusy || Boolean(pending)} onChange={event => setConfirmed(event.target.checked)} />Konto, Buchungs-IDs und Dateiinhalte geprüft. Nur als Prüfliste speichern, keine Rechnung als bezahlt markieren.</label><Button className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={!confirmed || busy || profileBusy || Boolean(pending)} onClick={store}>Zur Prüfung in der Firma speichern</Button></section> : null}
    {saved ? <section className="space-y-4" aria-label="Gespeicherter Import"><h3 className="break-words text-base font-semibold">Gespeichert: {saved.fileName}</h3><p className="text-sm">Konto {maskedAccount(saved.accountIban)} · {new Date(saved.createdAt).toLocaleString('de-DE')}</p><p className="text-xs text-muted-foreground">Die Anzahl neuer und bereits vorhandener Buchungen stammt aus dem ursprünglichen Import.</p><StatementRows key={saved.id} data={saved} saved={saved} selection={reviewSelection} onSelection={setReviewSelection} onMatch={(entryId, bookingId,refundMode) => { if (!busy && !pending) setMatchEntry({ entryId, bookingId,refundMode }); }} onSupplierReview={entry => { if (!busy && !pending) setSupplierEntry(entry); }} /><details className="rounded-lg border p-3"><summary className="cursor-pointer text-sm">Importnachweis</summary><div className="mt-3 space-y-2 break-all text-xs text-muted-foreground"><p>Import: {saved.id}</p><p>Erfasst durch: {saved.importedBy}</p><p>SHA-256 der UTF-8-Quelldatei: {saved.sourceSha256}</p><p>Original und Buchungen bleiben unverändert. Der Import allein bestätigt weder Bankguthaben noch eine Rechnungszuordnung.</p></div></details></section> : null}
    <section className="space-y-3" aria-label="Importhistorie"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-semibold">Bisherige Importe</h3><Button variant="ghost" disabled={busy || Boolean(pending)} onClick={() => void refresh()}>Neu laden</Button></div>
      {historyError ? <p role="alert" className="text-sm text-destructive">{historyError}</p> : !history ? <p className="text-sm text-muted-foreground">Importhistorie wird geladen…</p> : !history.imports.length ? <p className="text-sm text-muted-foreground">Noch kein Import in dieser Firma.</p> : <ul className="space-y-2">{history.imports.map(item => <li key={item.id} className="min-w-0 rounded-lg border p-3"><p className="break-words text-sm font-medium">{item.fileName}</p><p className="mt-1 text-xs text-muted-foreground">{maskedAccount(item.accountIban)} · {item.newCount} neu · {item.duplicateCount} bereits vorhanden</p><Button className="mt-2" variant="outline" disabled={busy || Boolean(pending)} onClick={() => openSaved(item.id)}>Import ansehen</Button></li>)}</ul>}
      {history && history.total > 20 ? <div className="flex flex-wrap items-center gap-2"><Button variant="outline" disabled={page === 0 || busy || Boolean(pending)} onClick={() => setPage(value => value - 1)}>Zurück</Button><p className="text-xs">Seite {page + 1} von {Math.ceil(history.total / 20)}</p><Button variant="outline" disabled={(page + 1) * 20 >= history.total || busy || Boolean(pending)} onClick={() => setPage(value => value + 1)}>Weiter</Button></div> : null}
    </section>
  </DocumentDialog>;
}
