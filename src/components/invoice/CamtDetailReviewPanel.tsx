import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/services/apiClient';
import { bookCamtCustomerReceipt, bookCamtSupplierPayment, checkCamtSupplierDiscount, getCamtDetailReview, saveCamtDetailDecision, type CamtDetailReview, type CamtDetailScope } from '@/services/api/bankCamtDetailApi';
import { parseReceiptAmount, reverseInvoiceReceipt } from '@/services/api/invoicePaymentsApi';
import { isSupplierDiscountTerms, writeSupplierAllocation, writeSupplierPayment, type SupplierDiscountStatus } from '@/services/api/supplierBankReviewApi';

const blockedMessages = {
  near_date_receipt: 'In den sieben Tagen davor oder danach gibt es eine Überweisung mit demselben Betrag. Prüfe zuerst den Zahlungsverlauf der Rechnung.',
  existing_receipt: 'Für diese Rechnung gibt es am Buchungstag bereits eine Überweisung mit demselben Betrag.',
  invoice_not_recordable: 'Der aktuelle Rechnungsstatus oder Zahlungsstand lässt keine weitere Zahlung zu.',
  date_before_invoice: 'Das Bankdatum liegt vor dem Rechnungsdatum.',
  exceeds_balance: 'Der Einzelumsatz ist höher als der offene Rechnungsbetrag.',
};
const supplierBlockedMessages = {
  admin_required: 'Die Zahlungsbuchung ist für Administratoren freigegeben.',
  invoice_not_recordable: 'Rechnungsstatus oder vorhandene Zahlungen lassen keine weitere Zahlung zu.',
  missing_evidence: 'Für die Buchung fehlt ein geprüfter Zahlbetrag mit Rechnungsoriginal.',
  recipient_mismatch: 'Der Empfänger im Bankauszug stimmt nicht mit dem Lieferanten überein.',
  amount_mismatch: 'Der Einzelumsatz ist höher als der offene Betrag.',
  invalid_date: 'Das Bankdatum passt nicht zum Rechnungsdatum.',
  procurement_not_active: 'Die Lieferantenzahlung ist für diese Firma noch nicht freigegeben.',
  discount_not_applicable: 'Prüfe die Skontobedingungen vor der Buchung.',
};
const discountMessages: Record<SupplierDiscountStatus, string> = {
  invoice_not_eligible: 'Für diese Rechnung kann kein Skonto erfasst werden.',
  previous_payment: 'Für diese Rechnung wurden bereits Zahlungen erfasst.',
  deadline_before_invoice: 'Die Skontofrist liegt vor dem Rechnungsdatum.',
  base_exceeds_payable: 'Die Skontobasis ist höher als der bestätigte Zahlbetrag.',
  invalid_discount_amount: 'Der Skontobetrag passt nicht zum Zahlbetrag.',
  expired: 'Die Skontofrist war am Bankdatum abgelaufen.',
  matches: 'Bankbetrag und Zahlbetrag nach Skonto stimmen überein.',
  amount_mismatch: 'Bankbetrag und Zahlbetrag nach Skonto weichen voneinander ab.',
};
type DiscountDraft = { percent: string; baseAmount: string; deadline: string; confirmed: boolean };

function message(error: unknown) {
  if (error instanceof ApiError && error.statusCode === 403) return 'Für diese Aktion fehlt die Berechtigung.';
  if (error instanceof ApiError && error.statusCode === 409) return 'Der Einzelumsatz oder die Rechnung hat sich geändert. Lade den aktuellen Stand.';
  return 'Der Stand konnte nicht bestätigt werden. Lade ihn erneut, bevor du weiterarbeitest.';
}

export function CamtDetailReviewPanel({ organizationId, entryId, detailNumber, contentSha256, documentType, formatMoney, onPaymentChanged }: CamtDetailScope & {
  formatMoney: (amount: string) => string; onPaymentChanged?: () => void;
}) {
  const scope = useMemo(() => ({ organizationId, entryId, detailNumber, contentSha256, documentType }), [organizationId, entryId, detailNumber, contentSha256, documentType]);
  const [review, setReview] = useState<CamtDetailReview | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [searched, setSearched] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [discountDraft, setDiscountDraft] = useState<DiscountDraft | null>(null);
  const operation = useRef(false);
  const mounted = useRef(false);
  const radioName = useId();
  const load = useCallback(async (number = '') => {
    if (operation.current) return;
    operation.current = true;
    setBusy(true); setError(''); setNotice(''); setSelectedId(''); setSearched(number);
    try {
      const data = await getCamtDetailReview(scope, number);
      if (mounted.current) setReview(data);
    } catch (error) {
      if (mounted.current) { setReview(null); setError(message(error)); }
    } finally {
      operation.current = false;
      if (mounted.current) setBusy(false);
    }
  }, [scope]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => { mounted.current = false; };
  }, [load]);

  const latest = review?.history[0];
  const active = latest?.kind === 'LINK' ? latest : null;
  const receipt = review?.receiptReview;
  const supplierPayment = review?.supplierReview;
  const payment = receipt ?? supplierPayment;
  const activePaymentId = payment?.activePaymentId ?? supplierPayment?.activeAllocationId;
  const termsDraft = discountDraft?.confirmed ? { percent: parseReceiptAmount(discountDraft.percent), baseAmount: parseReceiptAmount(discountDraft.baseAmount),
    deadline: discountDraft.deadline, confirmedOnOriginal: true as const } : null;
  const terms = isSupplierDiscountTerms(termsDraft) ? termsDraft : null;
  const checkedDiscount = supplierPayment?.discount;
  const checked = Boolean(terms && checkedDiscount && terms.percent === checkedDiscount.terms.percent
    && terms.baseAmount === checkedDiscount.terms.baseAmount && terms.deadline === checkedDiscount.terms.deadline);
  const paymentReady = Boolean(payment?.canReverse || (payment?.fingerprint && (!discountDraft || checked)));
  const selected = review?.candidates.find(candidate => candidate.id === selectedId);
  const ready = reason.trim().length >= 5 && Boolean(active || selected);

  const save = async () => {
    if (operation.current || !review || !ready) return;
    const justification = reason.trim();
    const decision = active ? { confirmation: 'UNLINK_CAMT_DETAIL' as const, reason: justification }
      : selected ? { confirmation: 'LINK_CAMT_DETAIL' as const, documentId: selected.id, expectedTargetSha256: selected.sha256, reason: justification } : null;
    if (!decision) return;
    operation.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      const data = await saveCamtDetailDecision(scope, review.revision, decision);
      if (!mounted.current) return;
      setReview(data); setReason(''); setSelectedId('');
      setDiscountDraft(null);
      if (active) { setInvoiceNumber(''); setSearched(''); }
      setNotice(active ? 'Zuordnung aufgehoben.' : 'Belegzuordnung gespeichert.');
    } catch (error) {
      if (mounted.current) { setReview(null); setError(message(error)); }
    } finally {
      operation.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const checkDiscount = async () => {
    if (operation.current || !supplierPayment || !terms) return;
    operation.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      const data = await checkCamtSupplierDiscount(scope, supplierPayment, terms);
      if (mounted.current) setReview(data);
    } catch (error) {
      if (mounted.current) { setReview(null); setError(message(error)); }
    } finally {
      operation.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const changePayment = async () => {
    if (operation.current || !payment || !ready || !paymentReady) return;
    operation.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      const key = crypto.randomUUID();
      let data: CamtDetailReview;
      if (supplierPayment) {
        if (supplierPayment.activeAllocationId && supplierPayment.canReverse) {
          const { activeAllocationId, invoiceId, bookingId, bookingDate, amount } = supplierPayment;
          const reversed = await writeSupplierAllocation(organizationId, { id: entryId, bookingId, bookingDate, amount: '-' + amount },
            { kind: 'reverse', group: { id: activeAllocationId }, reason: reason.trim() }, key);
          if (reversed.camtDetailNumber !== detailNumber || reversed.lines[0]?.invoiceId !== invoiceId) throw new Error('bank_camt_supplier_payment_not_reversed');
          data = await getCamtDetailReview(scope);
        } else if (supplierPayment.activePaymentId && supplierPayment.canReverse) {
          const { activePaymentId, invoiceId, bookingId, bookingDate, amount } = supplierPayment;
          const reversed = await writeSupplierPayment(organizationId, { id: entryId, bookingId, bookingDate, amount: '-' + amount },
            { kind: 'reverse', payment: { id: activePaymentId, invoiceId }, reason: reason.trim() }, key);
          if (reversed.camtDetailNumber !== detailNumber) throw new Error('bank_camt_supplier_payment_not_reversed');
          data = await getCamtDetailReview(scope);
        } else {
          data = await bookCamtSupplierPayment(scope, supplierPayment, reason.trim(), key);
        }
      } else if (receipt?.activePaymentId && receipt.canReverse) {
        const reversed = await reverseInvoiceReceipt(organizationId, receipt.invoiceId, receipt.activePaymentId, reason.trim(), key);
        if (!reversed.entries.some(row => row.id === receipt.activePaymentId && row.reversed)) throw new Error('bank_camt_receipt_not_reversed');
        data = await getCamtDetailReview(scope);
      } else if (receipt) {
        data = await bookCamtCustomerReceipt(scope, receipt, reason.trim(), key);
      } else {
        return;
      }
      if (!mounted.current) return;
      setReview(data); setReason(''); setDiscountDraft(null);
      setNotice(activePaymentId ? 'Zahlung korrigiert.' : supplierPayment ? 'Lieferantenzahlung erfasst.' : 'Kundenzahlung erfasst.');
      onPaymentChanged?.();
    } catch (error) {
      if (mounted.current) { setReview(null); setError(message(error)); }
    } finally {
      operation.current = false;
      if (mounted.current) setBusy(false);
    }
  };

  const invoiceType = documentType === 'SUPPLIER' ? 'Lieferantenrechnung' : 'Kundenrechnung';
  return <section aria-label={`Belegzuordnung für Einzelumsatz ${detailNumber}`} className="w-full min-w-0 space-y-3 rounded-lg border bg-background p-3 text-sm [overflow-wrap:anywhere]">
    <div><h4 className="font-semibold">{invoiceType} zuordnen</h4>{!active && <p className="text-muted-foreground">Die Zuordnung ändert den Zahlungsstatus der Rechnung nicht.</p>}</div>
    {busy && <p role="status" className="text-muted-foreground">Wird verarbeitet…</p>}
    {notice && <p role="status" className="font-medium">{notice}</p>}
    {error && <div className="space-y-2"><p role="alert" className="text-destructive">{error}</p>
      <Button type="button" variant="outline" disabled={busy} onClick={() => void load(searched)}>Stand neu laden</Button>
    </div>}
    {review && (active
      ? <div className="rounded-md border p-2.5"><p className="text-xs text-muted-foreground">Zugeordnete Rechnung</p><p className="font-medium">{active.invoiceNumber} · {active.partyName}</p></div>
      : <div className="space-y-3">
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); void load(invoiceNumber.trim()); }}>
          <label className="min-w-0 flex-[1_1_12rem] space-y-1"><span>Rechnungsnummer</span><Input value={invoiceNumber} maxLength={128} disabled={busy} onChange={event => setInvoiceNumber(event.target.value)} /></label>
          <Button type="submit" variant="outline" disabled={busy}>Rechnung suchen</Button>
        </form>
        {review.candidates.length ? <fieldset className="min-w-0 space-y-2" disabled={busy}>
          <legend className="mb-1 font-medium">{searched ? 'Suchergebnisse' : 'Treffer aus dem Verwendungszweck'}</legend>
          {review.candidates.map(candidate => <label key={candidate.id} className="flex items-start gap-2 rounded-md border p-2.5">
            <input type="radio" name={radioName} className="mt-1 shrink-0" checked={selectedId === candidate.id} onChange={() => setSelectedId(candidate.id)} />
            <span className="min-w-0">
              <strong className="block">{candidate.invoiceNumber} · {candidate.partyName}</strong>
              <span className="block text-muted-foreground">{candidate.date.split('-').reverse().join('.')} · {documentType === 'SUPPLIER' ? 'Nettobetrag' : 'Rechnungsbetrag'} {formatMoney(candidate.amount)}</span>
              <span className="block text-xs text-muted-foreground">{[
                candidate.referenceInPurpose && 'Rechnungsnummer im Verwendungszweck',
                candidate.nameMatches && 'Name stimmt überein',
              ].filter(Boolean).join(' · ') || 'Rechnungsdaten bitte prüfen'}</span>
            </span>
          </label>)}
          {review.candidatesTruncated && <p className="text-muted-foreground">Die Liste zeigt bis zu 20 Treffer. Prüfe die Rechnungsnummer.</p>}
        </fieldset> : <p className="text-muted-foreground">{searched ? 'Für diese Rechnungsnummer wurde kein passender Beleg gefunden.' : 'Keine Rechnung aus dem Verwendungszweck gefunden. Suche nach der Rechnungsnummer.'}</p>}
      </div>)}
    {receipt && <div aria-label="Zahlungsprüfung" className="space-y-1.5 rounded-md border p-2.5">
      <h5 className="font-medium">{receipt.activePaymentId ? 'Kundenzahlung erfasst' : 'Kundenzahlung prüfen'}</h5>
      <p>{formatMoney(receipt.amount)} · Bankdatum {receipt.bookingDate.split('-').reverse().join('.')}</p>
      <p>Offen {formatMoney(receipt.balanceAmount)}{receipt.balanceAfterAmount !== null && ` · Nach Buchung ${formatMoney(receipt.balanceAfterAmount)}`}</p>
      {receipt.blockedReason && receipt.blockedReason !== 'already_recorded' && <p className="text-muted-foreground">{blockedMessages[receipt.blockedReason]}</p>}
      {receipt.activePaymentId && !receipt.canReverse && <p className="text-muted-foreground">Die Rechnung wurde storniert. Der Zahlungseintrag bleibt im Verlauf erhalten.</p>}
    </div>}
    {supplierPayment && <div aria-label="Zahlungsprüfung" className="space-y-1.5 rounded-md border p-2.5">
      <h5 className="font-medium">{activePaymentId ? 'Lieferantenzahlung erfasst' : 'Lieferantenzahlung prüfen'}</h5>
      <p>{formatMoney(supplierPayment.amount)} · Bankdatum {supplierPayment.bookingDate.split('-').reverse().join('.')}</p>
      {supplierPayment.payableAmount !== null && <p>Bestätigter Zahlbetrag {formatMoney(supplierPayment.payableAmount)}</p>}
      {supplierPayment.openAmount != null && <p>Offen {formatMoney(supplierPayment.openAmount)}
        {supplierPayment.openAfterAmount != null && (!discountDraft || checked) && ` · Nach Buchung ${formatMoney(supplierPayment.openAfterAmount)}`}</p>}
      {supplierPayment.bookedDiscountAmount && <p>Gebuchtes Skonto {formatMoney(supplierPayment.bookedDiscountAmount)}</p>}
      {supplierPayment.blockedReason && supplierPayment.blockedReason !== 'already_recorded' && (supplierPayment.blockedReason !== 'discount_not_applicable' || checked)
        && <p className="text-muted-foreground">{supplierBlockedMessages[supplierPayment.blockedReason]}</p>}
      {activePaymentId && !supplierPayment.canReverse && <p className="text-muted-foreground">Für diese Zahlung steht hier keine Korrektur zur Verfügung.</p>}
      {!activePaymentId && supplierPayment.openAmount !== undefined && (supplierPayment.fingerprint || discountDraft) && (
        <div className="space-y-2 pt-2">
          {!discountDraft ? <Button type="button" variant="outline" disabled={busy} onClick={() => setDiscountDraft({
            percent: '', baseAmount: supplierPayment.payableAmount?.replace('.', ',') ?? '', deadline: '', confirmed: false,
          })}>Skonto erfassen</Button>
            : <fieldset className="min-w-0 space-y-2 rounded-md border p-2.5" disabled={busy}>
              <legend className="px-1 font-medium">Skonto laut Rechnung</legend>
              <div className="grid gap-2 dialog-sm:grid-cols-2">
                <label className="space-y-1">Skontosatz in %<Input inputMode="decimal" maxLength={5} value={discountDraft.percent}
                  onChange={event => setDiscountDraft({ ...discountDraft, percent: event.target.value })} /></label>
                <label className="space-y-1">Skontobasis in €<Input inputMode="decimal" maxLength={19} value={discountDraft.baseAmount}
                  onChange={event => setDiscountDraft({ ...discountDraft, baseAmount: event.target.value })} /></label>
                <label className="min-w-0 space-y-1">Skontofrist<Input type="date" min="1900-01-01" max="9999-12-31" value={discountDraft.deadline}
                  onChange={event => setDiscountDraft({ ...discountDraft, deadline: event.target.value })} /></label>
              </div>
              <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 shrink-0" checked={discountDraft.confirmed}
                onChange={event => setDiscountDraft({ ...discountDraft, confirmed: event.target.checked })} />Bedingungen am Rechnungsoriginal geprüft</label>
              {checked && checkedDiscount && <div role="status">
                <p>{discountMessages[checkedDiscount.status]}</p>
                {checkedDiscount.discountAmount !== null && <p>Skonto {formatMoney(checkedDiscount.discountAmount)} · Zahlbetrag {formatMoney(checkedDiscount.expectedPayment!)}</p>}
              </div>}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" disabled={!terms} onClick={() => void checkDiscount()}>Skonto prüfen</Button>
                <Button type="button" variant="ghost" onClick={() => { setDiscountDraft(null); void load(); }}>Ohne Skonto fortfahren</Button>
              </div>
            </fieldset>}
        </div>
      )}
    </div>}
    {review && (selected || active && (!activePaymentId || payment?.canReverse)) && <div className="space-y-2">
      <label className="block space-y-1"><span>Begründung</span><Input value={reason} onChange={event => setReason(event.target.value)} maxLength={supplierPayment ? 500 : 1000} placeholder="Mindestens 5 Zeichen" disabled={busy} /></label>
      <div className="flex flex-wrap gap-2">
        {(payment?.fingerprint || payment?.canReverse) && <Button type="button" variant={activePaymentId ? 'outline' : 'default'}
          className="h-auto min-h-11 max-w-full whitespace-normal" disabled={busy || !ready || !paymentReady} onClick={() => void changePayment()}>
          {activePaymentId ? 'Zahlung korrigieren' : 'Zahlung erfassen'}
        </Button>}
        {!activePaymentId && <Button type="button" variant={active ? 'outline' : 'default'} className="h-auto min-h-11 max-w-full whitespace-normal" disabled={busy || !ready} onClick={() => void save()}>
          {active ? 'Zuordnung aufheben' : 'Zuordnung speichern'}
        </Button>}
      </div>
    </div>}
    {review && review.history.length > 0 && <details className="rounded-md border p-2.5">
      <summary className="cursor-pointer font-medium">Verlauf der Zuordnung</summary>
      {review.revision > review.history.length && <p className="text-muted-foreground">Die letzten 20 Einträge</p>}
      <ol className="mt-1 divide-y">{review.history.map(event => <li key={event.id} className="space-y-0.5 py-2">
        <p>{event.kind === 'LINK' ? 'Zugeordnet' : 'Aufgehoben'} · {event.invoiceNumber} · {event.partyName}</p>
        <p className="text-muted-foreground">{event.reason}</p>
        <p className="text-xs text-muted-foreground">{new Date(event.createdAt).toLocaleString('de-DE')} · Bearbeiter-ID {event.recordedBy}</p>
      </li>)}</ol>
    </details>}
  </section>;
}
