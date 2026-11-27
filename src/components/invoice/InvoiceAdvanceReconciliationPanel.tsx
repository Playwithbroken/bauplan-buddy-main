import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatReportMoney } from '@/domain/reportMoney';
import { advanceReconciliationError, invoiceAdvanceReconciliationApi as api, type AdvanceReconciliation } from '@/services/api/invoiceAdvanceReconciliation.api';
import { emptySameDayAdvanceEvidence, SameDayAdvanceEvidenceFields } from './SameDayAdvanceEvidenceFields';
import { parseSameDayAdvanceEvidence, sameDayAdvanceEvidenceInOrder } from '../../../backend/common/src/sameDayAdvanceEvidence';

const labels = { OPEN: 'Offen', PARTIAL: 'Teilweise bezahlt', PAID: 'Bezahlt', REVIEW: 'Zahlung prüfen', CANCELLED: 'Storniert' };
const displayDate = (value: string) => value.split('-').reverse().join('.');

export function InvoiceAdvanceReconciliationPanel({ invoiceId, number, onSaved }: { invoiceId: string; number: string; onSaved: (revised: boolean) => void }) {
  const [view, setView] = useState<AdvanceReconciliation | null>(null);
  const [date, setDate] = useState('');
  const [reviewedDate, setReviewedDate] = useState('');
  const [sameDayEvidence, setSameDayEvidence] = useState(emptySameDayAdvanceEvidence);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const controller = useRef<AbortController | null>(null);
  const load = useCallback(async (requestedDate?: string) => {
    const request = new AbortController();
    controller.current?.abort();
    controller.current = request;
    setBusy(true); setView(null); setError('');
    try {
      const next = await api.load(invoiceId, request.signal, requestedDate);
      if (next.invoiceNumber !== number) throw new Error('invoice mismatch');
      if (!request.signal.aborted) {
        const checked = next.serviceCompletedOn ?? requestedDate ?? '';
        setView(next); setDate(checked); setReviewedDate(checked); setSameDayEvidence(emptySameDayAdvanceEvidence);
      }
    } catch (cause) {
      if (!request.signal.aborted) setError(advanceReconciliationError(cause));
    } finally {
      if (!request.signal.aborted) { controller.current = null; setBusy(false); }
    }
  }, [invoiceId, number]);

  useEffect(() => {
    void load();
    return () => controller.current?.abort();
  }, [load]);

  const dateIssue = view && date && date > view.maxServiceDate ? 'order_billing_service_date_invalid' : null;
  const needsSameDayEvidence = date === reviewedDate && view?.sameDayEvidenceRequired === true;
  const sameDayProof = needsSameDayEvidence ? parseSameDayAdvanceEvidence(sameDayEvidence) : null;
  const sameDayDateIssue = sameDayProof && !sameDayAdvanceEvidenceInOrder(date, sameDayProof) ? 'order_billing_same_day_evidence_time' : null;
  const issue = view?.issue && !['order_billing_service_date_required','order_billing_same_day_evidence_required'].includes(view.issue) ? view.issue : dateIssue || sameDayDateIssue;
  const revision = view?.revision;
  const needsDateCheck = view?.issue === 'order_billing_service_date_required' || date !== reviewedDate;
  const canSave = Boolean(view && !issue && !view.current && !error && !needsDateCheck && (!needsSameDayEvidence || sameDayProof) && (revision ? date === (revision.serviceCompletedOn ?? '') : date));
  const save = async () => {
    if (!view || !canSave || controller.current) return;
    const request = new AbortController();
    controller.current = request; setBusy(true); setError('');
    try {
      const result = sameDayProof
        ? await api.save(invoiceId, revision?.reviewHash ?? view.reviewHash, date, request.signal, Boolean(revision), sameDayProof)
        : revision
        ? await api.save(invoiceId, revision.reviewHash, revision.serviceCompletedOn, request.signal, true)
        : await api.save(invoiceId, view.reviewHash, date, request.signal);
      if (result.invoiceNumber !== number) throw new Error('invoice mismatch');
      if (!request.signal.aborted) onSaved(Boolean(revision));
    } catch (cause) {
      if (!request.signal.aborted) setError(advanceReconciliationError(cause));
    } finally {
      if (!request.signal.aborted) { controller.current = null; setBusy(false); }
    }
  };

  return <section aria-label="Zahlungsabgleich für Abschläge" className="min-w-0 space-y-3 rounded-md border p-3">
    <h3 className="text-base font-semibold">Zahlungsabgleich für Abschläge</h3>
    {busy && !view && <p role="status">Gebuchte Zahlungseingänge werden geladen …</p>}
    {view && <>
      <p><span className="font-medium">Abzug im Entwurf</span> · {formatReportMoney(view.deduction.gross)}</p>
      {view.payments.length > 0 && <ul className="divide-y rounded border px-3" aria-label="Zahlungsstand der Abschläge">{view.payments.map(payment => <li key={payment.invoiceId} className="flex flex-wrap justify-between gap-2 py-2">
        <span>{payment.number}</span><span>{labels[payment.state]}{payment.state !== 'CANCELLED' && ` · ${formatReportMoney(Number(payment.receivedAmount))}`}{payment.lastPaidOn && ` · ${displayDate(payment.lastPaidOn)}`}</span>
      </li>)}</ul>}
      {(!revision || revision.serviceCompletedOn) && <label className="block max-w-64 space-y-2">Datum der Leistungsausführung<Input type="date" value={date} max={view.maxServiceDate} readOnly={Boolean(view.serviceCompletedOn)} disabled={busy} onChange={event => setDate(event.target.value)}/></label>}
      {needsSameDayEvidence && <SameDayAdvanceEvidenceFields evidence={sameDayEvidence} onChange={setSameDayEvidence} />}
      {revision && view.payable && <dl aria-label="Beträge vor und nach der Korrektur" className="grid gap-3 rounded-md bg-muted/30 p-3 dialog-sm:grid-cols-2">
        <div><dt>Bisheriger Zahlbetrag</dt><dd className="tabular-nums">{formatReportMoney(view.payable.gross)}</dd></div>
        <div><dt>Bereits erfasste Zahlungen</dt><dd className="tabular-nums">{formatReportMoney(revision.deduction.gross)}</dd></div>
        {revision.afterServiceGross && revision.afterServiceGross !== '0.00' && <div><dt>Davon nach Leistungsausführung</dt><dd className="tabular-nums">{formatReportMoney(revision.afterServiceGross)}</dd></div>}
        <div className="dialog-sm:col-span-2"><dt>Neuer Zahlbetrag</dt><dd className="font-semibold tabular-nums">{formatReportMoney(revision.payable.gross)}</dd></div>
      </dl>}
      {view.current && <p role="status">Der gespeicherte Zahlungsnachweis ist aktuell. Lade die Datengrundlage für den XML-Prüflauf neu.</p>}
    </>}
    {(error || issue) && <p role="alert" className="text-destructive">{error || advanceReconciliationError(issue)}</p>}
    <div className="flex flex-wrap gap-2">
      {needsDateCheck || revision && date !== (revision.serviceCompletedOn ?? '')
        ? <Button type="button" disabled={busy || !date || Boolean(dateIssue)} onClick={() => void load(date)}>Beträge prüfen</Button>
        : <Button type="button" disabled={busy || !canSave} onClick={() => void save()}>{busy && view ? 'Abgleich wird gespeichert …' : revision ? 'Korrigierte Beträge speichern' : 'Zahlungsnachweis speichern'}</Button>}
      <Button type="button" variant="outline" disabled={busy} onClick={() => void load(date || undefined)}>Zahlungsabgleich neu laden</Button>
    </div>
  </section>;
}
