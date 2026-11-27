import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { PublicInvoiceValidatorLink } from './PublicInvoiceValidatorLink';
import PdfLetterheadToggle from '@/components/settings/PdfLetterheadToggle';
import type { DocumentPaper } from '@/domain/documentTemplates';
import { formatReportMoney } from '@/domain/reportMoney';
import { invoiceXmlPreviewApi, type PartialCancellationDraftView, type PartialCancellationView, type PartialCancellationXmlCheck, type SavePartialCancellationInput } from '@/services/api/invoiceXmlPreview.api';
import { ApiError } from '@/services/apiClient';

const errors: Record<string, string> = {
  invoice_partial_scope: 'Die Vorschau benötigt mindestens zwei abrechenbare Positionen. Ein Nachlass oder Zuschlag auf die gesamte Rechnung erfordert eine gesonderte Prüfung.',
  invoice_partial_source: 'Die Originalrechnung ist für diese Vorschau nicht verfügbar. Prüfe den Rechnungsstand, bestehende Stornos und Zahlungseingänge.',
  invoice_partial_rounding: 'Bei dieser Auswahl stimmen die gerundeten Steuerbeträge nicht mit der Originalrechnung überein. Wähle andere Positionen oder lasse den Fall fachlich prüfen.',
  invoice_partial_review_stale: 'Der Prüfstand hat sich geändert. Prüfe die ausgewählten Positionen erneut.',
  invoice_partial_draft_exists: 'Für diese Rechnung gibt es bereits einen Teilstornoentwurf.',
};

type PartialAction = { source: string; selected: number[] } | { save: SavePartialCancellationInput } | 'saved' | undefined;
type Props = { invoiceId: string; invoiceNumber: string; hasDraft?: boolean; canSave?: boolean;
  onSaved?: () => void; onBooked?: () => void; onPayments?: () => void; onDirty?: (dirty: boolean) => void; onSaving?: (saving: boolean) => void;
  onEmail?: (number:string,orientation:'portrait'|'landscape') => void };
function saveFile(documentBytes: Blob, filename: string) {
  const url = URL.createObjectURL(documentBytes);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  try { link.click(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

export function PartialCancellationPreview({ invoiceId, invoiceNumber, hasDraft, canSave, onSaved, onBooked, onPayments, onDirty, onSaving, onEmail }: Props) {
  const controller = useRef<AbortController | null>(null);
  const viewForRetry = useRef(false);
  const events = useRef({ onSaved, onBooked, onDirty, onSaving });
  events.current = { onSaved, onBooked, onDirty, onSaving };
  const [view, setView] = useState<PartialCancellationView | null>(null);
  const [draft, setDraft] = useState<PartialCancellationDraftView | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [preview, setPreview] = useState<PartialCancellationView['preview']>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [readSaved, setReadSaved] = useState(Boolean(hasDraft));
  const [xmlCheck, setXmlCheck] = useState<PartialCancellationXmlCheck | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [reloadRequired, setReloadRequired] = useState<'approval'|'booking'|null>(null);
  const [orientation, setOrientation] = useState<'portrait'|'landscape'>('portrait');
  const [paper, setPaper] = useState<DocumentPaper>('digital');

  const load = useCallback(async (request?: PartialAction) => {
    if (controller.current) return;
    const active = new AbortController();
    const saving = Boolean(request && request !== 'saved' && 'save' in request);
    controller.current = active;
    setBusy(true);
    setError('');
    setXmlCheck(null);
    setConfirmed(false);
    if (saving) events.current.onSaving?.(true);
    else setPreview(null);
    try {
      if (request === 'saved' || request && 'save' in request) {
        const response = request === 'saved'
          ? await invoiceXmlPreviewApi.partialCancellationDraft(invoiceId, active.signal)
          : await invoiceXmlPreviewApi.savePartialCancellationDraft(invoiceId, request.save, active.signal);
        if (active.signal.aborted) return;
        if (response.invoiceNumber !== invoiceNumber) throw new Error('invoice mismatch');
        setDraft(response);
        setReloadRequired(null);
        setReadSaved(true);
        events.current.onDirty?.(false);
        events.current.onSaved?.();
        if (response.booking) events.current.onBooked?.();
      } else {
        const selection = request && 'source' in request ? request : undefined;
        const response = await invoiceXmlPreviewApi.partialCancellation(invoiceId, active.signal, selection);
        if (active.signal.aborted) return;
        if (response.invoiceNumber !== invoiceNumber) throw new Error('invoice mismatch');
        setView(response);
        setPreview(response.preview);
        setReadSaved(false);
      }
    } catch (failure) {
      if (active.signal.aborted) return;
      const code = failure instanceof ApiError ? failure.code : '';
      if (code === 'invoice_partial_draft_exists') {
        setReadSaved(true);
        setView(null);
        setPreview(null);
      } else if (!request || code === 'invoice_partial_source') {
        setView(null);
        setSelected([]);
        setPreview(null);
      }
      if (code === 'invoice_partial_review_stale') setPreview(null);
      if (saving && !errors[code]) {
        setReadSaved(true);
        setError('Das Speichern wurde nicht bestätigt. Prüfe den gespeicherten Entwurf, bevor du erneut speicherst.');
      } else if (request === 'saved' && code === 'invoice_partial_draft_not_found' && viewForRetry.current) {
        setReadSaved(false);
        setError('Es wurde kein gespeicherter Entwurf gefunden. Prüfe die Auswahl erneut.');
      } else {
        setError(errors[code] ?? 'Der Teilstorno konnte nicht sicher geladen werden.');
      }
    } finally {
      if (controller.current === active) {
        controller.current = null;
        setBusy(false);
        if (saving) events.current.onSaving?.(false);
      }
    }
  }, [invoiceId, invoiceNumber]);
  viewForRetry.current = Boolean(view);

  useEffect(() => {
    void load(hasDraft ? 'saved' : undefined);
    return () => {
      controller.current?.abort();
      controller.current = null;
    };
  }, [hasDraft, load]);

  async function runCorrectionAction(action: 'check'|'approve'|'book' = 'check') {
    if (!draft || controller.current) return;
    const fingerprint = xmlCheck?.approvalFingerprint;
    if (action !== 'check' && (!canSave || !confirmed || reloadRequired)) return;
    if (action === 'approve' && (!draft.approvalAvailable || !fingerprint)) return;
    if (action === 'book' && !draft.bookingAvailable) return;
    const active = new AbortController();
    controller.current = active;
    setBusy(true);
    setError('');
    setXmlCheck(null);
    setConfirmed(false);
    if (action !== 'check') events.current.onSaving?.(true);
    try {
      if (action === 'book') {
        const booked = await invoiceXmlPreviewApi.bookPartialCancellation(draft, active.signal);
        if (!active.signal.aborted) { setDraft(booked); onBooked?.(); }
      } else if (action === 'approve' && fingerprint) {
        const approved = await invoiceXmlPreviewApi.approvePartialCancellation(draft, fingerprint, active.signal);
        if (!active.signal.aborted) setDraft(approved);
      } else {
        const result = await invoiceXmlPreviewApi.checkPartialCancellationXml(draft, active.signal);
        if (!active.signal.aborted) setXmlCheck(result);
      }
    } catch (failure) {
      if (!active.signal.aborted) {
        const code = failure instanceof ApiError ? failure.code : '';
        if (action !== 'check' || code === 'invoice_partial_approval_exists') setReloadRequired(action==='book'?'booking':'approval');
        setError(code === 'invoice_partial_review_stale' || code === 'invoice_partial_booking_stale'
          ? 'Der Rechnungs- oder Zahlungsstand hat sich geändert. Prüfe die Originalrechnung und ihre Zahlungshistorie.'
          : code === 'invoice_xml_preview_busy' ? 'Eine XML-Prüfung läuft bereits. Versuche es gleich erneut.'
          : code === 'invoice_partial_approval_exists' ? 'Für diesen Teilstorno liegt bereits eine Freigabe vor.'
          : code === 'invoice_partial_approval_xml_rejected' ? 'KoSIT hat die XML-Datei für die Freigabe abgewiesen.'
          : code === 'invoice_partial_booking_unavailable' ? 'Die Buchung ist für diesen Testbetrieb deaktiviert.'
          : action==='book' ? 'Die Buchung wurde nicht bestätigt. Lade den gespeicherten Buchungsstand erneut.'
          : action==='approve' ? 'Die Freigabe wurde nicht bestätigt. Lade den gespeicherten Freigabestand erneut.'
          : 'Die technische XML-Prüfung konnte nicht bestätigt werden.');
      }
    } finally {
      if (controller.current === active) {
        controller.current = null;
        setBusy(false);
        if (action !== 'check') events.current.onSaving?.(false);
      }
    }
  }

  async function download(format: 'xml'|'pdf') {
    if (!draft?.exportAvailable || !draft.approval || controller.current) return;
    const active = new AbortController();
    controller.current = active;
    setBusy(true);
    setError('');
    try {
      const file = await invoiceXmlPreviewApi.downloadPartialCancellation(draft, active.signal, format==='pdf'?{orientation,paper}:undefined);
      if (!active.signal.aborted) saveFile(file, `Teilstorno-${draft.approval.number}.${format}`);
    } catch {
      if (!active.signal.aborted) setError(`Der gebuchte Beleg konnte als ${format.toUpperCase()} nicht sicher geladen werden.`);
    } finally {
      if (controller.current === active) {
        controller.current = null;
        setBusy(false);
      }
    }
  }

  const allSelected = Boolean(view && selected.length === view.positions.length);
  return <section aria-label="Teilstorno-Vorschau" className="space-y-4 rounded-md border p-3 text-sm">
    <div className="space-y-1">
      <h3 className="font-semibold">{draft?.booking ? 'Teilstorno gebucht' : draft?.approval ? 'Teilstorno intern freigegeben' : draft ? 'Teilstornoentwurf gespeichert' : 'Teilstorno vorbereiten'}</h3>
      {!draft && !hasDraft && <p>Wähle vollständige Positionen aus der Originalrechnung.{canSave && ' Nach der Prüfung kannst du die Auswahl als Entwurf speichern.'}</p>}
    </div>
    {busy && <p role="status">Teilstorno wird verarbeitet …</p>}
    {error && <p role="alert">{error}</p>}
    {readSaved && !draft && !busy && <Button type="button" variant="outline" onClick={() => void load('saved')}>Gespeicherten Entwurf prüfen</Button>}
    {!view && !readSaved && !busy && <Button type="button" variant="outline" onClick={() => void load()}>Originalrechnung erneut prüfen</Button>}
    {draft && <>
      <p>Gespeichert am {new Date(draft.draft.createdAt).toLocaleString('de-DE')} · Originalrechnung {draft.invoiceNumber}</p>
      <div>
        <p className="font-semibold">Grund</p>
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{draft.draft.reason}</p>
      </div>
      <ul className="divide-y rounded-md border px-3">
        {draft.positions.map(line => <li key={line.position} className="grid gap-1 py-2 sm:grid-cols-[minmax(0,1fr)_auto]">
          <span className="[overflow-wrap:anywhere]"><strong>{line.position}. {line.label}</strong>
            {line.description && <span className="block whitespace-pre-line">{line.description}</span>}
            <span className="block text-muted-foreground">{line.quantity.replace('.', ',')} {line.unit}</span>
          </span>
          <span className="tabular-nums">{formatReportMoney(line.net)} netto</span>
        </li>)}
      </ul>
      <p className="text-muted-foreground">Die Beträge zeigen den Stand beim Speichern des Entwurfs.</p>
      <PartialAmounts preview={draft.preview}/>
      {draft.approval ? <div className="space-y-2 rounded-md border p-3">
        <p className="font-semibold [overflow-wrap:anywhere]">Belegnummer {draft.approval.number}</p>
        <p>Freigegeben am {new Date(draft.approval.approvedAt).toLocaleString('de-DE')}</p>
        {draft.booking ? <>
          <p>Buchungsdatum {new Date(`${draft.booking.date}T00:00:00Z`).toLocaleDateString('de-DE',{timeZone:'UTC'})}</p>
          <p>Forderung nach Teilstorno <strong>{formatReportMoney(draft.preview.remainingGross)}</strong> vor Zahlungseingängen.</p>
          {onPayments && <Button type="button" variant="outline" onClick={onPayments}>Zahlungshistorie öffnen</Button>}
          {draft.exportAvailable && <div className="space-y-3 border-t pt-3">
            <h4 className="font-semibold">Gebuchter Beleg</h4>
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid gap-1">PDF-Format
                <select className="min-h-10 rounded-md border bg-background px-3" disabled={busy} value={orientation}
                  onChange={event=>setOrientation(event.target.value==='landscape'?'landscape':'portrait')}>
                  <option value="portrait">A4 Hochformat</option>
                  <option value="landscape">A4 Querformat</option>
                </select>
              </label>
              <Button type="button" variant="outline" disabled={busy} onClick={() => void download('pdf')}>Teilstorno-PDF herunterladen</Button>
            </div>
            <PdfLetterheadToggle paper={paper} onChange={setPaper} disabled={busy}/>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" disabled={busy} onClick={() => void download('xml')}>Teilstorno-XML herunterladen</Button>
              <PublicInvoiceValidatorLink />
            </div>
          </div>}
          {onEmail && <Button type="button" variant="outline" disabled={busy} onClick={() => {
            if (draft.approval) onEmail(draft.approval.number,orientation);
          }}>Teilstornorechnung per E-Mail</Button>}
        </> : <>
          <p>Die geprüfte XML-Datei und die Prüfberichte sind gespeichert.</p>
          {reloadRequired==='booking' ? <Button type="button" variant="outline" disabled={busy} onClick={() => void load('saved')}>Buchungsstand neu laden</Button>
            : canSave && draft.bookingAvailable && <>
              <label className="flex min-h-11 items-start gap-2 py-2">
                <input type="checkbox" className="mt-1 h-4 w-4 !min-h-0 !min-w-0 shrink-0" checked={confirmed} disabled={busy}
                  onChange={event => setConfirmed(event.target.checked)}/>
                <span>Ich bestätige die Korrektur der Forderung auf {formatReportMoney(draft.preview.remainingGross)} brutto.</span>
              </label>
              <Button type="button" disabled={busy || !confirmed} onClick={() => void runCorrectionAction('book')}>Teilstorno buchen</Button>
            </>}
        </>}
      </div> : <div className="space-y-2 border-t pt-3">
        <p className="text-muted-foreground">Der XML-Entwurf dient der internen Prüfung. Freigabe und Buchung folgen als eigene Schritte.</p>
        {reloadRequired==='approval'
          ? <Button type="button" variant="outline" disabled={busy} onClick={() => void load('saved')}>Freigabestand neu laden</Button>
          : <Button type="button" variant="outline" disabled={busy} onClick={() => void runCorrectionAction()}>Korrektur-XML prüfen</Button>}
        {xmlCheck && <div role="status" className="space-y-2 rounded-md border p-3">
          <p className="font-semibold">{xmlCheck.accepted ? 'Korrektur-XML technisch akzeptiert' : 'Korrektur-XML abgewiesen'}</p>
          <p>{xmlCheck.errors} Fehler · {xmlCheck.warnings} Hinweise</p>
          {xmlCheck.diagnostics.length > 0 && <ul className="list-disc space-y-1 ps-5 [overflow-wrap:anywhere]">
            {xmlCheck.diagnostics.map((item, index) => <li key={`${item.code}:${index}`}>{item.message}</li>)}
          </ul>}
          {xmlCheck.accepted && xmlCheck.document && <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => {
              if (!xmlCheck.document) return;
              saveFile(xmlCheck.document, `Teilstorno-ENTWURF-${invoiceNumber.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 80)}.xml`);
            }}>Geprüften XML-Entwurf herunterladen</Button>
            <PublicInvoiceValidatorLink />
          </div>}
        </div>}
        {canSave && draft.approvalAvailable && xmlCheck?.approvalFingerprint && !reloadRequired && <div className="space-y-2 border-t pt-3">
          <label className="flex min-h-11 items-start gap-2 py-2">
            <input type="checkbox" className="mt-1 h-4 w-4 !min-h-0 !min-w-0 shrink-0" checked={confirmed} disabled={busy}
              onChange={event => setConfirmed(event.target.checked)}/>
            <span>Ich bestätige die interne Freigabe über {formatReportMoney(draft.preview.gross)} brutto.</span>
          </label>
          <Button type="button" disabled={busy || !confirmed} onClick={() => void runCorrectionAction('approve')}>Teilstorno intern freigeben</Button>
        </div>}
      </div>}
    </>}
    {view && !draft && !readSaved && <>
      <p>Originalbetrag <strong className="tabular-nums">{formatReportMoney(view.originalGross)}</strong></p>
      <fieldset disabled={busy} className="min-w-0 divide-y rounded-md border px-3">
        <legend className="px-1 font-medium">Positionen der Originalrechnung</legend>
        {view.positions.map(line => <label key={line.position} className="!grid min-h-11 grid-cols-[auto_minmax(0,1fr)] !items-start gap-x-3 gap-y-1 py-2 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
          <input type="checkbox" className="mt-1 h-4 w-4 !min-h-0 !min-w-0" checked={selected.includes(line.position)} onChange={event => {
            const checked = event.target.checked;
            setSelected(previous => checked ? [...previous, line.position].sort((a, b) => a - b) : previous.filter(position => position !== line.position));
            setPreview(null);
            setError('');
          }}/>
          <span className="[overflow-wrap:anywhere]">
            <strong>{line.position}. {line.label}</strong>
            {line.description && <span className="block whitespace-pre-line">{line.description}</span>}
            <span className="block text-muted-foreground">{line.quantity.replace('.', ',')} {line.unit}</span>
          </span>
          <span className="col-start-2 whitespace-nowrap tabular-nums sm:col-start-3">{formatReportMoney(line.net)} netto</span>
        </label>)}
      </fieldset>
      {allSelected && <p>Für alle Positionen steht der Ablauf zum Vollstorno bereit. Wähle für das Teilstorno nur einen Teil aus.</p>}
      <Button type="button" variant="outline" disabled={busy || !selected.length || allSelected}
        onClick={() => void load({ source: view.source, selected })}>Korrekturbetrag prüfen</Button>
      {preview && <PartialAmounts preview={preview}/>}
      {canSave && (preview || reason) && <div className="space-y-2">
        <label className="block font-medium">Grund für das Teilstorno
          <textarea className="mt-1 block w-full rounded-md border bg-background p-3" maxLength={500} rows={3}
            disabled={busy} value={reason} onChange={event => {
              setReason(event.target.value);
              events.current.onDirty?.(Boolean(event.target.value.trim()));
            }}/>
        </label>
        <Button type="button" disabled={busy || !preview || !view.reviewHash || reason.trim().length < 8}
          onClick={() => {
            if (preview && view.reviewHash) void load({ save: { reviewHash: view.reviewHash, selected: preview.selected, reason: reason.trim() } });
          }}>
          Teilstornoentwurf speichern
        </Button>
      </div>}
    </>}
  </section>;
}

function PartialAmounts({ preview }: { preview: NonNullable<PartialCancellationView['preview']> }) {
  return <dl aria-label="Berechnete Teilstorno-Beträge" className="grid grid-cols-2 gap-3 rounded-md bg-muted p-3 sm:grid-cols-4">
    {([
      ['Korrektur netto', preview.net], ['Steuer', preview.tax],
      ['Korrektur brutto', preview.gross], ['Rechnerische Restforderung', preview.remainingGross],
    ] as const).map(([label, amount]) => <div key={label} className="[overflow-wrap:anywhere]">
      <dt className="text-muted-foreground">{label}</dt><dd className="font-semibold tabular-nums">{formatReportMoney(amount)}</dd>
    </div>)}
  </dl>;
}
