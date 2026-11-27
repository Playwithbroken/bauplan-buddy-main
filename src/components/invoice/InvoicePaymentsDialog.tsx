import { useCallback, useEffect, useRef, useState } from 'react';
import { DocumentDialog } from './DocumentDialog';
import { BankPaymentMatchDialog, type BankAllocationInvoiceTarget, type BankAllocationPaymentKey } from './BankPaymentMatchDialog';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/services/apiClient';
import { getInvoicePayments, parseReceiptAmount, paymentMethods, paymentReceiptLimit, recordInvoiceReceipt, reverseInvoiceReceipt, recordInvoiceRefund, reverseInvoiceRefund, type InvoicePayments, type InvoiceRefundAllocationLink, type RecordReceipt } from '@/services/api/invoicePaymentsApi';
import { formatReportMoney } from '@/domain/reportMoney';

const methods = { BANK_TRANSFER: 'Überweisung', CASH: 'Barzahlung', CARD: 'Kartenzahlung', OTHER: 'Sonstige Zahlungsart' };
const statuses = { DRAFT: 'Entwurf', SENT: 'Versendet', OVERDUE: 'Überfällig', PAID: 'Bezahlt', CANCELLED: 'Storniert' };
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const date = (value: string) => new Date(value + 'T00:00:00Z').toLocaleDateString('de-DE', { timeZone: 'UTC' });
const messages: Record<string, string> = {
  order_advance_payment_transferred: 'Die Restforderung gehört bereits zur Schlussrechnung. Bitte dort den Zahlungseingang erfassen.',
  order_advance_late_receipt_locked: 'Diese Zahlung ist Teil einer freigegebenen Schlussrechnung. Eine Korrektur muss mit der Schlussrechnung abgestimmt werden.',
  invoice_refund_bank_duplicate_review: 'Eine Rückzahlung aus einem Bankimport mit gleichem Betrag und Datum ist bereits erfasst. Bitte zuerst diesen Nachweis prüfen; keine zweite Erfassung.',
  invoice_refund_unlink_bank_match_first: 'Diese Rückzahlung ist mit einer Bankbuchung verbunden. Bitte unter „Bankimport · Prüfliste“ zuerst die Zuordnung begründet aufheben und danach die Rückzahlungserfassung korrigieren.',
  invoice_refund_reverse_allocation_together: 'Diese Rückzahlung gehört zu einer Sammelbuchung. Bitte unter „Bankimport · Prüfliste“ die gesamte Verteilung gemeinsam korrigieren.',
  invoice_payment_reverse_allocation_together: 'Dieser Eingang gehört zu einer Sammelzahlung. Bitte die gesamte Verteilung im Bankabgleich aufheben.',
  invoice_refund_pilot_disabled: 'Die Erfassung von Rückzahlungen ist für diesen Testbetrieb noch nicht aktiviert.',
  invoice_refund_stale: 'Der offene Erstattungsbetrag hat sich geändert. Bitte den Stand neu laden und erneut prüfen.',
  invoice_refund_exceeds_credit: 'Der Betrag übersteigt das noch offene Kundenguthaben.',
  invoice_refund_duplicate: 'Diese Rückzahlung ist bereits erfasst. Bitte den Belegbezug prüfen.',
  invoice_refund_date_before_booking: 'Das Rückzahlungsdatum darf nicht vor dem Stornobuchungsdatum liegen.',
  invoice_refund_input_invalid: 'Bitte Betrag, tatsächliches Rückzahlungsdatum und Belegbezug prüfen.',
  invoice_refund_not_recordable: 'Für diesen Stand kann keine weitere Rückzahlung erfasst werden.',
  invoice_refund_limit: 'Die Obergrenze der Rückzahlungshistorie ist erreicht.',
  invoice_refund_already_reversed: 'Diese Rückzahlungserfassung wurde bereits korrigiert.',
  invoice_payment_unlink_bank_match_first: 'Dieser Eingang ist mit einer Bankbuchung verbunden. Bitte unter „Bankimport · Prüfliste“ zuerst die Zuordnung begründet aufheben und danach die Zahlungserfassung korrigieren.',
  invoice_payment_bank_duplicate_review: 'Zu dieser Rechnung ist bereits ein Eingang aus einem Bankimport mit gleichem Betrag und Datum erfasst. Bitte den Ursprungsnachweis prüfen; eine zweite Erfassung ist gesperrt.',
  invoice_payment_limit: 'Die Obergrenze von 500 Zahlungserfassungen je Rechnung ist erreicht. Bestehende Eingänge können weiterhin begründet korrigiert werden; neue Eingänge benötigen einen gesonderten geprüften Ablauf.',
  invoice_payment_duplicate: 'Diese Zahlung ist bereits erfasst. Für einen tatsächlich anderen Eingang verwenden Sie dessen eigenen Belegbezug.',
  invoice_payment_exceeds_balance: 'Der Betrag übersteigt den aktuellen Restbetrag. Bitte den Stand neu laden.',
  invoice_payment_not_recordable: 'Für diesen Rechnungsstand ist kein weiterer Zahlungseingang möglich. Bitte den Stand neu laden.',
  invoice_payment_already_reversed: 'Dieser Eintrag wurde bereits korrigiert. Bitte den Stand neu laden.',
  invoice_payment_date_before_invoice: 'Das Zahlungsdatum darf nicht vor dem Rechnungsdatum liegen. Vorauszahlungen sind hier noch nicht unterstützt.',
  invoice_payment_input_invalid: 'Bitte Betrag, Datum und Belegbezug prüfen. Nur Zahlungseingänge bis heute sind erlaubt.',
};
function errorMessage(error: unknown) {
  if (error instanceof ApiError) {
    const detail = error.details as { error?: string } | null;
    if (detail?.error && messages[detail.error]) return messages[detail.error];
    if (error.statusCode === 403) return 'Sie haben keine Berechtigung für Zahlungen.';
    if (error.statusCode === 409) return 'Der Rechnungsstand hat sich geändert. Bitte den Stand neu laden.';
  }
  return 'Die Speicherung konnte nicht bestätigt werden. Wiederholen Sie denselben Vorgang mit „Vorgang erneut bestätigen“. So wird er nicht doppelt erfasst.';
}
export function BankAllocationInvoiceDialog({ organizationId, target, onBack }: {
  organizationId: string; target: BankAllocationInvoiceTarget; onBack: () => void;
}) {
  return (
    <InvoicePaymentsDialog
      key={target.refundId ?? target.paymentId}
      organizationId={organizationId}
      invoiceId={target.invoiceId}
      number={target.invoiceNumber}
      inspectionTarget={target}
      onClose={onBack}
    />
  );
}

export function InvoicePaymentsDialog({
  organizationId, invoiceId, number, onClose, onChanged, inspectionTarget,
}: {
  organizationId: string; invoiceId: string; number: string; onClose: () => void; onChanged?: () => void;
  inspectionTarget?: BankAllocationInvoiceTarget;
}) {
  const [data, setData] = useState<InvoicePayments | null>(null); const [loadFailed, setLoadFailed] = useState(false);
  const [allocation, setAllocation] = useState<(InvoiceRefundAllocationLink & BankAllocationPaymentKey) | null>(null);
  const [revision, setRevision] = useState(0); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [amount, setAmount] = useState(''); const [paymentDate, setPaymentDate] = useState(today); const [method, setMethod] = useState<RecordReceipt['method']>('BANK_TRANSFER');
  const initialPaymentDate = useRef(paymentDate);
  const [reference, setReference] = useState(''); const [note, setNote] = useState(''); const [confirmed, setConfirmed] = useState(false);
  const [reversingRefund,setReversingRefund]=useState(false);
  const [reversalId, setReversalId] = useState(''); const [reason, setReason] = useState('');
  const [uncertain, setUncertain] = useState<(() => Promise<InvoicePayments>) | null>(null);
  const active = useRef(true); const writing = useRef(false);
  const returnEntryId = useRef<string | null>(null);
  const inspectionRefundId = inspectionTarget?.refundId;
  const inspectionPaymentId = inspectionTarget?.paymentId;
  const inspectionAllocationId = inspectionTarget?.allocationId;
  const inspectionEntryId = inspectionTarget?.entryId;
  const inspectionBookingId = inspectionTarget?.bookingId;
  const inspecting = Boolean(inspectionTarget);
  const focusInspectedPayment = useCallback((label: HTMLParagraphElement | null) => {
    if (!label) return;
    const pane = label.closest<HTMLElement>('[data-dialog-body]');
    pane?.scrollTo?.({ top: pane.scrollTop + label.getBoundingClientRect().top - pane.getBoundingClientRect().top - 24 });
    label.focus({ preventScroll: true });
  }, []);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(() => {
    let current = true; const controller = new AbortController(); setData(null); setLoadFailed(false);
    void getInvoicePayments(organizationId, invoiceId, { signal: controller.signal }).then(value => {
      if (!current) return;
      const refundFound = inspectionRefundId && value.refunds?.entries.some(row =>
        row.kind === 'REFUND' && row.id === inspectionRefundId
        && row.allocation?.id === inspectionAllocationId && row.allocation?.entryId === inspectionEntryId);
      const receiptFound = inspectionPaymentId && value.entries.some(row =>
        row.kind === 'RECEIPT' && row.id === inspectionPaymentId && row.allocation?.id === inspectionAllocationId
        && row.allocation?.entryId === inspectionEntryId && row.allocation?.bookingId === inspectionBookingId);
      if (inspecting && (value.invoiceId !== invoiceId || value.number !== number || (!refundFound && !receiptFound))) {
        setLoadFailed(true);
        return;
      }
      setData(value);
    }).catch(() => { if (current) setLoadFailed(true); });
    return () => { current = false; controller.abort(); };
  }, [organizationId, invoiceId, number, revision, inspecting, inspectionRefundId, inspectionPaymentId, inspectionAllocationId, inspectionEntryId, inspectionBookingId]);
  const perform = async (operation: () => Promise<InvoicePayments>) => {
    if (writing.current) return; writing.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const next = await operation(); if (!active.current) return;
      setData(next); setUncertain(null); setAmount(''); setReference(''); setNote(''); setConfirmed(false); setReversalId(''); setReason(''); setReversingRefund(false);
      setNotice('Gespeichert. Restbetrag und Zahlungsstand wurden aktualisiert.'); onChanged?.();
    } catch (failure) {
      if (!active.current) return; setError(errorMessage(failure));
      if (!(failure instanceof ApiError) || failure.statusCode >= 500 || failure.statusCode === 408) setUncertain(() => operation);
      else setUncertain(null);
    } finally { writing.current = false; if (active.current) setBusy(false); }
  };
  const save = () => {
    const parsed = parseReceiptAmount(amount);
    if (!parsed || !confirmed || reference.trim().length < 3) { setError('Bitte einen positiven Betrag mit höchstens zwei Nachkommastellen, einen Belegbezug und die Bestätigung angeben.'); return; }
    const input: RecordReceipt = { amount: parsed, paymentDate, method, reference: reference.trim(), ...(note.trim() ? { note: note.trim() } : {}), idempotencyKey: crypto.randomUUID(), confirmation: 'RECORD_MANUAL_PAYMENT' };
    if(data?.refunds?.canRecord){
      const refund={...input,confirmation:'RECORD_MANUAL_REFUND' as const,expectedOutstandingAmount:data.refunds.outstandingAmount};
      void perform(()=>recordInvoiceRefund(organizationId,invoiceId,refund));
    }else void perform(() => recordInvoiceReceipt(organizationId, invoiceId, input));
  };
  const reverse = () => {
    if (reason.trim().length < 5 || !reversalId) { setError('Bitte den Korrekturgrund mit mindestens fünf Zeichen angeben.'); return; }
    const key = crypto.randomUUID(); const paymentId = reversalId; const correction = reason.trim();
    if(reversingRefund&&data?.refunds){const expected=data.refunds.outstandingAmount;void perform(()=>reverseInvoiceRefund(organizationId,invoiceId,paymentId,correction,key,expected));}
    else void perform(() => reverseInvoiceReceipt(organizationId, invoiceId, paymentId, correction, key));
  };
  const recordingRefund=Boolean(data?.refunds?.canRecord);
  const locked = busy || Boolean(uncertain);
  // Loading/reloading central history adds fields, but is not a user edit.
  // Keep every editable input and an unconfirmed operation under the close guard.
  const dirty = Boolean(amount || reference || note || confirmed || reversalId || reason || uncertain || paymentDate !== initialPaymentDate.current || method !== 'BANK_TRANSFER');
  if (allocation) return (
    <BankPaymentMatchDialog
      organizationId={organizationId}
      entryId={allocation.entryId}
      bookingId={allocation.bookingId}
      refundMode={Boolean(allocation.refundId)}
      allocationTarget={{ ...allocation, invoiceId }}
      returnLabel={allocation.refundId ? 'Zurück zu den Rückzahlungen' : 'Zurück zu den Zahlungseingängen'}
      renderInvoice={(target, onBack) => <BankAllocationInvoiceDialog organizationId={organizationId} target={target} onBack={onBack} />}
      onClose={() => {
        setAllocation(null);
        setData(null);
        setConfirmed(false);
        setError('');
        setNotice('');
        setRevision(value => value + 1);
        onChanged?.();
      }}
    />
  );
  return <DocumentDialog open busy={busy} dirty={dirty} onOpenChange={open => { if (!open) onClose(); }}
    title={`${inspectionRefundId || !inspecting && data?.cancellationBooked ? 'Rückzahlungen' : 'Zahlungseingänge'} · ${number}`}
    description={inspectionPaymentId ? 'Zahlungshistorie und offener Betrag der ausgewählten Rechnung.' : inspecting ? 'Guthaben und Rückzahlungshistorie des ausgewählten Stornobelegs.' : 'Zahlungseingänge und erfolgte Rückzahlungen mit Belegbezug. Eine Erfassung löst keine Überweisung aus.'}
    cancelLabel={inspecting ? 'Zurück zum Bankabgleich' : 'Schließen'} footer={null}>
    {loadFailed ? <div role="alert" className="space-y-3"><p>{inspectionPaymentId ? 'Der Zahlungseingang für diesen Teilbetrag konnte nicht bestätigt werden.' : inspecting ? 'Der Rückzahlungsstand für diesen Teilbetrag konnte nicht bestätigt werden.' : 'Zahlungsstand konnte nicht geladen werden. Es werden keine Ersatzbeträge angezeigt.'}</p><Button variant="outline" onClick={() => setRevision(value => value + 1)}>Erneut laden</Button></div> : !data ? <p role="status">Zahlungsstand wird geladen…</p> : <>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted-foreground">{statuses[data.status]} · {data.currency}</p><Button variant="outline" size="sm" disabled={locked} onClick={() => setRevision(value => value + 1)}>Stand neu laden</Button></div>
      <div className="grid gap-3 rounded-xl border bg-muted/20 p-4 dialog-sm:grid-cols-3">
        <Balance label="Rechnungsbetrag brutto" amount={data.grossAmount} currency={data.currency} /><Balance label="Zahlungen erfasst" amount={data.receivedAmount} currency={data.currency} /><Balance label="Noch offen" amount={data.balanceAmount} currency={data.currency} />
      </div>
      {data.partialCorrection && <p className="rounded-lg border p-3 text-sm [overflow-wrap:anywhere]">
        Gebuchtes Teilstorno <strong>{data.partialCorrection.number}</strong> · {formatReportMoney(`-${data.partialCorrection.amount}`)}
      </p>}
      {data.transferToFinal && <p className="rounded-lg border p-3 text-sm leading-relaxed">
        Restforderung {formatReportMoney(data.transferToFinal.amount)} {data.transferToFinal.active ? 'übernommen in' : 'vorgemerkt für'} Schlussrechnung <strong>{data.transferToFinal.number}</strong>.
        Weitere Zahlungen bitte auf der Schlussrechnung erfassen. Die bisherige Zahlungshistorie bleibt erhalten.
      </p>}
      {data.receiptReversalLocked && <p className="rounded-lg border p-3 text-sm leading-relaxed">{messages.order_advance_late_receipt_locked}</p>}
      {data.refundDueAmount&&data.refundDueAmount!=='0.00'?<section aria-label="Kundenguthaben" className="space-y-3 rounded-lg border p-4">
        <h3 className="text-base font-semibold">Kundenguthaben aus dem Storno</h3>
        {data.refunds?<><div className="grid gap-3 dialog-sm:grid-cols-3"><Balance label="Ursprünglicher Erstattungsanspruch" amount={data.refundDueAmount} currency="EUR"/><Balance label="Rückzahlungen erfasst" amount={data.refunds.refundedAmount} currency="EUR"/><Balance label="Zur Erstattung offen" amount={data.refunds.outstandingAmount} currency="EUR"/></div>
          {data.refunds.outstandingAmount==='0.00'?<p className="text-sm">Rückzahlung vollständig erfasst. Die Beleg- und Zahlungshistorie bleibt erhalten.</p>:null}
          {!inspecting && !data.refunds.enabled?<p className="text-sm text-muted-foreground">Die Erfassung tatsächlicher Rückzahlungen ist in diesem Testbetrieb noch deaktiviert.</p>:null}
        </>:<p className="text-sm">Zur Erstattung vorgemerkt {formatReportMoney(data.refundDueAmount)}. Die tatsächliche Rückzahlung ist gesondert abzuwickeln und nachzuweisen.</p>}
      </section>:null}
      {data.legacyPaid ? <p className="rounded-lg border border-amber-600/40 bg-amber-500/10 p-3 text-sm leading-relaxed">Altdaten: Die Rechnung steht auf „Bezahlt“, aber ein zentraler Zahlungsnachweis fehlt. Es wird kein Zahlungseingang erfunden. Eine nachträgliche Übernahme benötigt einen gesonderten, geprüften Ablauf.</p> : null}
      {!inspecting && (data.canRecord || recordingRefund) ? <section aria-label={recordingRefund?"Rückzahlung erfassen":"Zahlung erfassen"} className="space-y-4"><h3 className="text-base font-semibold">{recordingRefund?'Erfolgte Rückzahlung erfassen':'Zahlungseingang erfassen'}</h3>
        <fieldset disabled={locked} className="grid min-w-0 gap-4 dialog-sm:grid-cols-2">
          <Field label="Betrag in Euro"><input aria-label="Betrag in Euro" inputMode="decimal" className="h-11 w-full rounded-md border bg-background px-3" placeholder="z. B. 250,00" value={amount} onChange={event => setAmount(event.target.value)} /></Field>
          <Field label="Zahlungsdatum"><input aria-label="Zahlungsdatum" type="date" max={today()} className="h-11 w-full min-w-0 rounded-md border bg-background px-3" value={paymentDate} onChange={event => setPaymentDate(event.target.value)} /></Field>
          <Field label="Zahlungsart"><select aria-label="Zahlungsart" className="h-11 w-full rounded-md border bg-background px-3" value={method} onChange={event => setMethod(event.target.value as RecordReceipt['method'])}>{paymentMethods.map(key => <option key={key} value={key}>{methods[key]}</option>)}</select></Field>
          <Field label="Belegbezug / Referenz"><input aria-label="Belegbezug / Referenz" maxLength={200} className="h-11 w-full rounded-md border bg-background px-3" placeholder="Kontoauszug- oder Quittungsbezug" value={reference} onChange={event => setReference(event.target.value)} /></Field>
          <label className="space-y-2 text-sm dialog-sm:col-span-2">Notiz (optional)<textarea aria-label="Zahlungsnotiz" maxLength={1000} className="block min-h-20 w-full rounded-md border bg-background p-3" value={note} onChange={event => setNote(event.target.value)} /></label>
          <label className="flex items-start gap-3 text-sm leading-relaxed dialog-sm:col-span-2"><input aria-label={recordingRefund?"Tatsächliche Rückzahlung bestätigen":"Tatsächlichen Zahlungseingang bestätigen"} type="checkbox" className="mt-1 h-4 w-4 shrink-0" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />{recordingRefund?'Ich habe die tatsächlich erfolgte Rückzahlung anhand des Belegs geprüft. Es wird keine Überweisung ausgelöst.':'Ich habe den tatsächlichen Eingang geprüft. Dies ist keine angekündigte oder geplante Zahlung.'}</label>
        </fieldset>
        <Button className="min-h-11 w-full dialog-sm:w-auto" disabled={locked || !confirmed} onClick={save}>{busy ? 'Wird gespeichert…' : recordingRefund?'Geprüfte Rückzahlung speichern':'Geprüften Eingang speichern'}</Button>
      </section> : !inspecting && !data.legacyPaid && !data.cancellationBooked && !data.transferToFinal && !data.receiptReversalLocked ? <p className="rounded-lg border p-3 text-sm leading-relaxed">{data.entries.filter(row => row.kind === 'RECEIPT').length >= paymentReceiptLimit ? messages.invoice_payment_limit : data.status === 'PAID' ? 'Der Rechnungsbetrag ist vollständig erfasst. Einzelne Einträge können mit Begründung korrigiert werden.' : 'Zahlungseingänge sind nur für versendete, positive EUR-Kundenrechnungen möglich. Entwürfe, stornierte Belege, Gutschriften und Fremdwährungen bleiben gesperrt.'}</p> : null}
      {error ? <div role="alert" className="space-y-3 rounded-lg border border-destructive/40 p-3 text-sm"><p>{error}</p>{uncertain ? <Button disabled={busy} onClick={() => void perform(uncertain)}>Vorgang erneut bestätigen</Button> : null}</div> : null}
      {notice ? <p role="status" className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">{notice}</p> : null}
      <section aria-label="Zahlungshistorie" className="space-y-3"><h3 className="text-base font-semibold">Nachvollziehbare Historie</h3>
        {!data.entries.length ? <p className="text-sm text-muted-foreground">Noch keine zentralen Zahlungseinträge.</p> : [...data.entries].reverse().map(entry => <article key={entry.id} className={`space-y-2 rounded-lg border p-4 text-sm ${entry.id===inspectionPaymentId ? 'border-primary/50 bg-primary/5' : ''}`}>
          <div className="flex flex-wrap justify-between gap-2"><h4 className="text-sm font-medium">{entry.kind === 'REVERSAL' ? 'Korrektur der Erfassung' : entry.reversed ? 'Zahlungseingang · korrigiert' : 'Zahlungseingang'}</h4><p className="font-semibold tabular-nums">{entry.kind === 'REVERSAL' ? '−' : ''}{formatReportMoney(entry.amount)}</p></div>
          <p className="break-words text-muted-foreground">{date(entry.paymentDate)} · {methods[entry.method]} · {entry.reference}</p>
          {entry.note ? <p className="break-words">{entry.note}</p> : null}
          <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Erfassungsnachweis</summary><p className="mt-2 break-all">Erfasst: {new Date(entry.createdAt).toLocaleString('de-DE')} · Benutzer-ID: {entry.recordedBy} · Eintrag: {entry.id}{entry.reversalOfId ? ` · Korrigiert: ${entry.reversalOfId}` : ''}</p></details>
          {entry.id === inspectionPaymentId && <p ref={focusInspectedPayment} tabIndex={-1} className="text-xs font-medium text-primary">Ausgewählter Teilbetrag</p>}
          {entry.allocation && <p className="text-xs text-muted-foreground">Sammelzahlung · Bankbuchung {entry.allocation.bookingId}</p>}
          {!inspecting && entry.allocation && <Button variant="outline" size="sm" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={locked}
            ref={entry.id === returnEntryId.current ? button => {
              if (!button) return;
              returnEntryId.current = null;
              const pane = button.closest<HTMLElement>('[data-dialog-body]');
              pane?.scrollTo?.({ top: pane.scrollTop + button.getBoundingClientRect().top - pane.getBoundingClientRect().top - 24 });
              button.focus({ preventScroll: true });
            } : undefined}
            onClick={() => {
              if (!entry.allocation || writing.current) return;
              returnEntryId.current = entry.id;
              setAllocation({ ...entry.allocation, paymentId: entry.reversalOfId ?? entry.id });
            }}>Sammelzahlung ansehen</Button>}
          {!inspecting && !data.transferToFinal && !data.receiptReversalLocked && data.status !== 'CANCELLED' && entry.kind === 'RECEIPT' && !entry.reversed && !entry.allocation ? <Button variant="outline" size="sm" disabled={locked} onClick={() => { setReversalId(entry.id); setReversingRefund(false); setReason(''); setError(''); }}>Erfassung korrigieren</Button> : null}
          {!reversingRefund && entry.id === reversalId ? <fieldset disabled={locked} className="space-y-3 border-t pt-3"><p className="text-xs leading-relaxed text-muted-foreground">Nur die Erfassung wird aufgehoben; es wird kein Geld zurücküberwiesen. Der Originaleintrag bleibt erhalten.</p><label className="block space-y-2">Korrekturgrund<input aria-label="Korrekturgrund" maxLength={1000} className="block h-11 w-full rounded-md border bg-background px-3" value={reason} onChange={event => setReason(event.target.value)} /></label><div className="flex flex-wrap gap-3"><Button variant="destructive" onClick={reverse}>Erfassung begründet aufheben</Button><Button variant="outline" onClick={() => setReversalId('')}>Korrektur abbrechen</Button></div></fieldset> : null}
        </article>)}
      </section>
      {data.refunds&&data.refunds.entries.length?<section aria-label="Rückzahlungshistorie" className="space-y-3"><h3 className="text-base font-semibold">Rückzahlungen und Korrekturen</h3>
        {[...data.refunds.entries].reverse().map(entry=><article key={entry.id} className="space-y-2 rounded-lg border p-4 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <h4 className="text-sm font-medium">
              {entry.kind === 'REVERSAL'
                ? (entry.allocation ? 'Korrektur innerhalb der Sammelrückzahlung' : 'Korrektur der Rückzahlungserfassung')
                : (entry.allocation ? 'Teil einer Sammelrückzahlung' : 'Rückzahlung')}
              {entry.kind === 'REFUND' && entry.reversed ? ' · korrigiert' : ''}
            </h4>
            <p className="font-semibold tabular-nums">{formatReportMoney(entry.amount)}</p>
          </div>
          <p className="break-words text-muted-foreground">{date(entry.paymentDate)} · {methods[entry.method]} · {entry.reference}</p>{entry.note?<p className="break-words">{entry.note}</p>:null}
          <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Erfassungsnachweis</summary><p className="mt-2 break-all">Erfasst: {new Date(entry.createdAt).toLocaleString('de-DE')} · Benutzer-ID: {entry.recordedBy} · Eintrag: {entry.id}{entry.reversalOfId?` · Korrigiert: ${entry.reversalOfId}`:''}</p></details>
          {entry.id === inspectionRefundId ? <p className="text-xs font-medium text-primary">Ausgewählter Teilbetrag</p> : null}
          {!inspecting && entry.allocation ? (
            <Button variant="outline" size="sm" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={locked}
              onClick={() => {
                if (!entry.allocation || writing.current) return;
                setAllocation({ ...entry.allocation, refundId: entry.reversalOfId ?? entry.id });
              }}>
              Sammelrückzahlung ansehen
            </Button>
          ) : !inspecting && data.refunds?.enabled && data.refunds.entries.length < 1000 && entry.kind === 'REFUND' && !entry.reversed ? (
            <Button variant="outline" size="sm" disabled={locked} onClick={() => {
              setReversalId(entry.id); setReversingRefund(true); setReason(''); setError('');
            }}>Rückzahlungserfassung korrigieren</Button>
          ) : null}
          {reversingRefund&&reversalId===entry.id?<fieldset disabled={locked} className="space-y-3 border-t pt-3"><p className="text-xs leading-relaxed text-muted-foreground">Nur eine fehlerhafte Erfassung aufheben. Die ursprüngliche Rückzahlung bleibt sichtbar; der offene Erstattungsbetrag steigt wieder. Es wird kein Geld bewegt.</p><Field label="Korrekturgrund der Rückzahlung"><input aria-label="Korrekturgrund der Rückzahlung" maxLength={1000} className="h-11 w-full rounded-md border bg-background px-3" value={reason} onChange={event=>setReason(event.target.value)}/></Field><div className="flex flex-wrap gap-3"><Button variant="destructive" onClick={reverse}>Rückzahlungserfassung begründet aufheben</Button><Button variant="outline" onClick={()=>setReversalId('')}>Korrektur abbrechen</Button></div></fieldset>:null}
        </article>)}
      </section>:null}
      {!inspecting ? <p className="text-xs leading-relaxed text-muted-foreground">Zahlungen ändern offene Posten, nicht den ursprünglichen Rechnungsbetrag oder den fakturierten Umsatz. Unter Rechnungen → Bankimport · Prüfliste können Sie vorhandene Überweisungen verknüpfen oder einen tatsächlich noch nicht erfassten Eingang nach Rechnungsprüfung ausdrücklich anlegen. Niemals denselben Eingang erneut manuell erfassen. Lieferantenzahlungen, Vorauszahlungen, Skonto und Finanzbuchführung sind hier noch nicht enthalten.</p> : null}
    </>}
  </DocumentDialog>;
}
function Field({ label, children }: { label: string; children: React.ReactNode }) { return <label className="min-w-0 space-y-2 text-sm"><span className="block">{label}</span>{children}</label>; }
function Balance({ label, amount, currency }: { label: string; amount: string; currency: string }) { return <div className="min-w-0 space-y-2"><p className="text-xs text-muted-foreground">{label}</p><p className="break-words text-lg font-semibold tabular-nums">{currency === 'EUR' ? formatReportMoney(amount) : `${amount.replace('.', ',')} ${currency}`}</p></div>; }
