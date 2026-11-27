import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { formatReportMoney } from '@/domain/reportMoney';
import { parseReceiptAmount } from '@/services/api/invoicePaymentsApi';
import { checkSupplierAllocation, getSupplierBankReview, writeSupplierAllocation, type SupplierAllocationGroup, type SupplierAllocationInput, type SupplierAllocationIssue, type SupplierAllocationReview, type SupplierBankCandidate, type SupplierBankReview, type SupplierDiscountReview, type SupplierDiscountStatus, type SupplierDiscountTerms } from '@/services/api/supplierBankReviewApi';
import { ApiError } from '@/services/apiClient';
import { DocumentDialog } from './DocumentDialog';

const issues: Record<SupplierAllocationIssue, string> = {
  other_currency: 'Die Rechnung ist in einer anderen Währung ausgestellt.',
  already_paid: 'Die Rechnung ist bereits als bezahlt erfasst.',
  not_approved: 'Die Rechnung braucht eine Freigabe.',
  original_missing: 'Die Originaldatei fehlt.',
  payable_unconfirmed: 'Bestätige zuerst den Zahlbetrag am Original.',
  recipient_mismatch: 'Der Empfänger im Kontoauszug stimmt nicht mit dem Lieferantennamen überein.',
  before_invoice: 'Das Bankdatum liegt vor dem Rechnungsdatum.',
  exceeds_open: 'Der zugeteilte Betrag übersteigt den offenen Rechnungsbetrag.',
};

type DiscountDraft = { percent: string; baseAmount: string; deadline: string; confirmed: boolean };
type DraftRow = { invoice: SupplierBankCandidate; amount: string; discount?: DiscountDraft };
const cents = (amount: string) => BigInt(amount.replace('.', ''));
const asInput = (value: bigint) => `${value / 100n},${String(value % 100n).padStart(2, '0')}`;

function confirmedDiscount(draft: DiscountDraft): SupplierDiscountTerms | null {
  const percent = parseReceiptAmount(draft.percent);
  const baseAmount = parseReceiptAmount(draft.baseAmount);
  if (!draft.confirmed || !percent || cents(percent) >= 10000n || !baseAmount || !/^\d{4}-\d{2}-\d{2}$/.test(draft.deadline) || draft.deadline < '1900-01-01') return null;
  return { percent, baseAmount, deadline: draft.deadline, confirmedOnOriginal: true };
}

const discountStatus: Record<SupplierDiscountStatus, string> = {
  invoice_not_eligible: 'Klär zuerst den Hinweis zur Rechnung.',
  previous_payment: 'Für diese Rechnung sind bereits Teilzahlungen erfasst. Prüfe die Skontobedingungen für diesen Fall gesondert.',
  deadline_before_invoice: 'Die eingegebene Skontofrist liegt vor dem Rechnungsdatum.',
  base_exceeds_payable: 'Die Skontobasis übersteigt den bestätigten Zahlbetrag.',
  invalid_discount_amount: 'Aus diesen Angaben ergibt sich kein verwendbarer Skontobetrag.',
  expired: 'Das Bankdatum liegt nach der eingegebenen Skontofrist.',
  matches: 'Der zugeteilte Betrag entspricht dem berechneten Skontozahlbetrag.',
  amount_mismatch: 'Der zugeteilte Betrag weicht vom berechneten Skontozahlbetrag ab.',
};

function DiscountResult({ discount }: { discount: SupplierDiscountReview }) {
  return <div className="space-y-1 border-t pt-2">
    <p className="font-medium">Skontoprüfung · {discount.terms.percent.replace('.', ',')} % bis {discount.terms.deadline.split('-').reverse().join('.')}</p>
    {discount.discountAmount && discount.expectedPayment && <p className="tabular-nums">Abzug {formatReportMoney(discount.discountAmount)} · Zahlbetrag mit Skonto {formatReportMoney(discount.expectedPayment)}</p>}
    <p>{discountStatus[discount.status]}</p>
    {discount.difference && discount.difference !== '0.00' && <p>Differenz {formatReportMoney(discount.difference.replace(/^-/, ''))} {discount.difference.startsWith('-') ? 'über' : 'unter'} dem Skontozahlbetrag.</p>}
  </div>;
}

export function SupplierAllocationReviewDialog({ review, onClose, onSaved }: { review: SupplierBankReview; onClose: () => void; onSaved: (group: SupplierAllocationGroup) => void }) {
  const [rows, setRows] = useState<DraftRow[]>([]);
  const [candidates, setCandidates] = useState(review.candidates);
  const [candidateId, setCandidateId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [searchStatus, setSearchStatus] = useState('');
  const [searching, setSearching] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SupplierAllocationReview | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(false);
  const [bookingKey, setBookingKey] = useState<string | null>(null);
  const searchRequest = useRef<AbortController | null>(null);
  const checkRequest = useRef<AbortController | null>(null);
  const bookingRequest = useRef<AbortController | null>(null);
  useEffect(() => () => { searchRequest.current?.abort(); checkRequest.current?.abort(); bookingRequest.current?.abort(); }, []);

  const bankAmount = review.entry.amount.slice(1);
  const allocated = rows.map(row => ({ invoiceId: row.invoice.id, amount: parseReceiptAmount(row.amount), discount: row.discount ? confirmedDiscount(row.discount) : undefined }));
  const assigned = allocated.reduce((sum, row) => sum + (row.amount ? cents(row.amount) : 0n), 0n);
  const remaining = cents(bankAmount) - assigned;
  const available = candidates.filter(candidate => !rows.some(row => row.invoice.id === candidate.id));
  const allocations: SupplierAllocationInput[] = allocated.flatMap(row => row.amount && row.discount !== null
    ? [{ invoiceId: row.invoiceId, amount: row.amount, ...(row.discount ? { discount: row.discount } : {}) }] : []);
  const valid = allocated.length > 0 && allocated.length === allocations.length;
  const locked = saving || retry;
  const hasDiscountReview = result?.rows.some(row => row.discount) ?? false;

  const changeRows = (next: DraftRow[]) => { setRows(next); setResult(null); setError(''); setConfirmed(false); setBookingKey(null); };
  const updateRow = (index: number, update: (row: DraftRow) => DraftRow) => changeRows(rows.map((row, position) => position === index ? update(row) : row));
  const updateDiscount = (index: number, patch: Partial<DiscountDraft>) => updateRow(index, row => row.discount
    ? { ...row, discount: { ...row.discount, confirmed: false, ...patch } } : row);
  const add = () => {
    const invoice = available.find(candidate => candidate.id === candidateId);
    if (!invoice || rows.length >= 20) return;
    const availableAmount = invoice.openAmount ?? invoice.payableAmount;
    const open = invoice.status === 'APPROVED' && availableAmount ? cents(availableAmount) : 0n;
    const suggested = remaining < open ? remaining : open;
    changeRows([...rows, { invoice, amount: suggested > 0n ? asInput(suggested) : '' }]);
    setCandidateId('');
  };

  const search = async () => {
    if (!invoiceNumber.trim() || searchRequest.current) return;
    const controller = new AbortController();
    searchRequest.current = controller;
    setSearching(true); setSearchStatus('');
    try {
      const response = await getSupplierBankReview(review.organizationId, review.entry, { invoiceNumber: invoiceNumber.trim() }, controller.signal);
      if (controller.signal.aborted) return;
      if (response.occupiedByCustomerRefund || response.payments?.some(payment => !payment.reversal) || response.allocations?.some(group => !group.reversal) || response.entry.sourceSha256 !== review.entry.sourceSha256) {
        setCandidates([]); setCandidateId(''); setResult(null);
        setSearchStatus('Dieser Bankausgang steht für die Verteilung nicht mehr zur Verfügung.');
        return;
      }
      setCandidates(response.candidates);
      const matches = response.candidates.filter(candidate => !rows.some(row => row.invoice.id === candidate.id));
      setCandidateId(matches.length === 1 ? matches[0].id : '');
      setSearchStatus(matches.length ? `${matches.length} passende Rechnung${matches.length === 1 ? '' : 'en'} zur Auswahl.`
        : response.candidates.length ? 'Die gefundenen Rechnungen stehen bereits in der Verteilung.' : 'Keine passende Rechnung gefunden.');
    } catch {
      if (!controller.signal.aborted) setSearchStatus('Die Suche konnte nicht abgeschlossen werden.');
    } finally {
      searchRequest.current = null;
      if (!controller.signal.aborted) setSearching(false);
    }
  };

  const check = async () => {
    if (!valid || checkRequest.current) return;
    const controller = new AbortController();
    checkRequest.current = controller;
    setChecking(true); setResult(null); setError(''); setConfirmed(false); setBookingKey(null);
    try {
      const checked = await checkSupplierAllocation(review.organizationId, review.entry, allocations, controller.signal);
      if (!controller.signal.aborted) setResult(checked);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof ApiError && failure.statusCode === 409
        ? 'Die Bankbuchung steht für diese Prüfung nicht mehr zur Verfügung. Lade die Lieferantenprüfung neu.'
        : failure instanceof ApiError && failure.statusCode === 404 ? 'Eine Rechnung wurde nicht gefunden. Suche sie erneut.'
          : 'Die Verteilung konnte nicht geprüft werden.');
    } finally {
      checkRequest.current = null;
      if (!controller.signal.aborted) setChecking(false);
    }
  };

  const book = async () => {
    if (!result?.bookAvailable || !result.fingerprint || !confirmed || !valid || bookingRequest.current) return;
    const controller = new AbortController();
    bookingRequest.current = controller;
    const key = bookingKey ?? crypto.randomUUID();
    setBookingKey(key); setSaving(true); setError('');
    try {
      const saved = await writeSupplierAllocation(review.organizationId, review.entry, { kind: 'book', preview: result, allocations }, key, controller.signal);
      if (!controller.signal.aborted) onSaved(saved);
    } catch (failure) {
      if (controller.signal.aborted) return;
      const conflict = failure instanceof ApiError && [400, 403, 404, 409].includes(failure.statusCode);
      setRetry(!conflict);
      setError(conflict ? 'Der Belegstand hat sich geändert oder die Zahlungsfreigabe fehlt. Prüfe die Verteilung erneut.'
        : 'Der Speicherstand ist unklar. Prüfe dieselbe Buchung erneut.');
      if (conflict) { setResult(null); setConfirmed(false); setBookingKey(null); }
    } finally {
      bookingRequest.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  };

  return <DocumentDialog open onOpenChange={open => { if (!open) onClose(); }} title="Teil- und Sammelzahlung prüfen" cancelLabel="Zurück zur Lieferantenprüfung"
    dirty={rows.length > 0} busy={saving} description="Verteile den Bankbetrag auf eine oder mehrere Rechnungen desselben Lieferanten und prüfe die offenen Beträge." footer={null}>
    <div className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border p-3 text-sm">
      <span>Bankbuchung {review.entry.bookingId} vom {review.entry.bookingDate.split('-').reverse().join('.')} · {review.entry.name || 'Empfänger fehlt'}</span><strong className="tabular-nums">{formatReportMoney(bankAmount)}</strong>
    </div>
    <section className="space-y-3" aria-label="Rechnung auswählen">
      <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void search(); }}>
        <label className="min-w-0 flex-1 basis-52 space-y-1 text-sm">Weitere Rechnung per Nummer suchen
          <Input value={invoiceNumber} onChange={event => setInvoiceNumber(event.target.value)} maxLength={128} disabled={searching || checking || locked} />
        </label>
        <Button type="submit" variant="outline" disabled={!invoiceNumber.trim() || searching || checking || locked} className="min-h-11">{searching ? 'Suche läuft…' : 'Suchen'}</Button>
      </form>
      {searchStatus && <p role="status" className="text-sm text-muted-foreground">{searchStatus}</p>}
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 basis-52 space-y-1 text-sm">Rechnung auswählen
          <select className="block min-h-11 w-full max-w-full rounded-md border bg-background px-3" value={candidateId} onChange={event => setCandidateId(event.target.value)} disabled={checking || searching || locked}>
            <option value="">{available.length ? 'Bitte auswählen' : 'Keine weiteren Vorschläge'}</option>
            {available.map(candidate => <option key={candidate.id} value={candidate.id}>{candidate.invoiceNumber} · {candidate.supplierName}{candidate.status === 'PAID' ? ' · bezahlt' : ''}</option>)}
          </select>
        </label>
        <Button type="button" variant="outline" onClick={add} disabled={!candidateId || rows.length >= 20 || checking || searching || locked} className="h-auto min-h-11 whitespace-normal">Rechnung hinzufügen</Button>
      </div>
    </section>
    {rows.length > 0 && <form className="space-y-3" onSubmit={event => { event.preventDefault(); void check(); }}>
      <fieldset className="min-w-0 space-y-3" disabled={checking || searching || locked}>
        <legend className="text-base font-semibold">Geplante Verteilung</legend>
        {rows.map((row, index) => <div key={row.invoice.id} className="space-y-3 rounded-lg border p-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1 basis-52 space-y-1 text-sm [overflow-wrap:anywhere]">
              Betrag für {row.invoice.invoiceNumber} · {row.invoice.supplierName}
              <Input inputMode="decimal" value={row.amount} maxLength={19} placeholder="0,00" onChange={event => updateRow(index, previous => ({ ...previous, amount: event.target.value }))} />
            </label>
            <Button type="button" variant="ghost" className="min-h-11" aria-expanded={Boolean(row.discount)} onClick={() => updateRow(index, previous => ({ ...previous,
              discount: previous.discount ? undefined : { percent: '', baseAmount: previous.invoice.payableAmount?.replace('.', ',') ?? '', deadline: '', confirmed: false },
            }))}>{row.discount ? 'Skontoprüfung entfernen' : 'Skonto prüfen'}</Button>
            <Button type="button" variant="ghost" onClick={() => changeRows(rows.filter((_, position) => position !== index))} aria-label={`Rechnung ${row.invoice.invoiceNumber} entfernen`}>Entfernen</Button>
          </div>
          {row.discount && <fieldset className="min-w-0 space-y-2 border-t pt-2" aria-label={`Skontobedingungen für ${row.invoice.invoiceNumber}`}>
            <div className="grid gap-2 dialog-sm:grid-cols-3">
              <label className="min-w-0 space-y-1 text-sm">Skontosatz in %<Input inputMode="decimal" maxLength={5} value={row.discount.percent} onChange={event => updateDiscount(index, { percent: event.target.value })} /></label>
              <label className="min-w-0 space-y-1 text-sm">Skontobasis in EUR<Input inputMode="decimal" maxLength={19} value={row.discount.baseAmount} onChange={event => updateDiscount(index, { baseAmount: event.target.value })} /></label>
              <label className="min-w-0 space-y-1 text-sm">Skontofrist<Input className="min-w-0" type="date" min="1900-01-01" max="9999-12-31" value={row.discount.deadline} onChange={event => updateDiscount(index, { deadline: event.target.value })} /></label>
            </div>
            <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5 shrink-0" checked={row.discount.confirmed} onCheckedChange={value => updateDiscount(index, { confirmed: value === true })} />Ich habe Satz, Basis und Frist im Original geprüft.</label>
          </fieldset>}
        </div>)}
      </fieldset>
      <p className="text-sm">{remaining < 0n ? 'Zu viel verteilt' : 'Noch zu verteilen'} <strong className="tabular-nums">{formatReportMoney(asInput(remaining < 0n ? -remaining : remaining).replace(',', '.'))}</strong></p>
      <Button type="submit" disabled={!valid || checking || searching || locked} className="h-auto min-h-11 whitespace-normal">{checking ? 'Verteilung wird geprüft…' : 'Verteilung prüfen'}</Button>
    </form>}
    {error && <p role="alert" className="rounded-lg border p-3 text-sm text-destructive">{error}</p>}
    {result && <section className="space-y-3" aria-label="Geprüfte Verteilung" aria-live="polite">
      <h3 className="text-base font-semibold">Geprüfte Verteilung</h3>
      <p className="text-sm">Geplant {formatReportMoney(result.allocatedAmount)} · {result.bankDifference === '0.00' ? 'Bankbetrag vollständig verteilt' : result.bankDifference.startsWith('-')
        ? `Bankbetrag um ${formatReportMoney(result.bankDifference.slice(1))} überschritten` : `Bankrest ${formatReportMoney(result.bankDifference)}`}</p>
      {!result.sameSupplier && <p className="rounded-lg border p-3 text-sm">Wähle für eine Sammelzahlung Rechnungen desselben Lieferanten.</p>}
      <ul className="space-y-2">
        {result.rows.map(row => <li key={row.invoiceId} className="space-y-1 rounded-lg border p-3 text-sm [overflow-wrap:anywhere]">
          <p className="font-medium">{row.invoiceNumber} · {row.supplierName}</p>
          <p>Offen {row.openAmount === null ? 'unbestätigt' : formatReportMoney(row.openAmount)} · geplant {formatReportMoney(row.amount)}</p>
          {row.issue ? <p className="text-destructive">{issues[row.issue]}</p> : <p>{row.discount ? 'Rest nach Überweisung' : 'Danach offen'} <strong>{formatReportMoney(row.openAfterAmount!)}</strong></p>}
          {row.discount && <DiscountResult discount={row.discount} />}
          {row.discount?.status === 'matches' && result.bookAvailable && <p>Nach Buchung mit Skonto offen <strong>{formatReportMoney('0.00')}</strong></p>}
        </li>)}
      </ul>
      {hasDiscountReview && !result.bookAvailable && <p className="rounded-lg border p-3 text-sm">Zum Buchen müssen alle geprüften Skontobeträge passen, der Bankbetrag vollständig verteilt und die Zahlungsfreigabe aktiv sein.</p>}
      {!hasDiscountReview && result.bankDifference === '0.00' && result.openAfterAmount && result.openAfterAmount !== '0.00' && <p className="rounded-lg border p-3 text-sm">
        {formatReportMoney(result.openAfterAmount)} bleiben in der Vorschau offen. Einen möglichen Skontoabzug bitte anhand der Zahlungsbedingungen prüfen.
      </p>}
      {result.bookAvailable && <div className="space-y-3 rounded-lg border p-3 text-sm">
        <label className="flex items-start gap-2"><Checkbox className="mt-0.5 shrink-0" checked={confirmed} disabled={locked || searching} onCheckedChange={value => setConfirmed(value === true)} />{hasDiscountReview ? 'Ich bestätige den Bankausgang und die angezeigten Skontoabzüge.' : 'Ich habe den Bankausgang und die Teilbeträge geprüft.'}</label>
        <Button type="button" disabled={!confirmed || saving || searching} onClick={() => void book()} className="h-auto min-h-11 whitespace-normal">
          {saving ? 'Wird gebucht…' : retry ? 'Buchung erneut prüfen' : hasDiscountReview ? 'Verteilung mit Skonto buchen' : 'Verteilung buchen'}
        </Button>
      </div>}
    </section>}
  </DocumentDialog>;
}
