import { useEffect, useId, useRef, useState } from 'react';
import { ApiError } from '@/services/apiClient';
import { getBankReceiptTarget, recordBankReceipt, getBankRefundTarget, recordBankRefund, type BankPaymentMatches, type BankReceiptOperation, type BankReceiptResult, type BankReceiptTarget } from '@/services/api/bankPaymentMatchApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {checkBankReceiptAllocation,checkBankRefundAllocation,getBankReceiptAllocationDraft,saveBankReceiptAllocationDraft,writeBankReceiptAllocation,writeBankRefundAllocation,type BankAllocationInput,type BankReceiptAllocation,type BankReceiptAllocationDraft,type BankReceiptAllocationReview,type BankRefundAllocation,type BankRefundAllocationOperation,type BankRefundAllocationResult,type BankRefundAllocationReview} from '@/services/api/bankPaymentMatchApi';
import {parseReceiptAmount} from '@/services/api/invoicePaymentsApi';
import { formatReportMoney } from '@/domain/reportMoney';
const invoiceMoney = (amount: string, currency: string) => formatReportMoney(amount).replace(/€$/, currency === 'EUR' ? '€' : currency);
const refundBlocked:Record<string,string>={bank_unavailable:'Die Bankbuchung ist nicht mehr für eine neue Rückzahlung verfügbar. Bitte den Zuordnungsstand neu laden.',existing_receipt:'Eine Rückzahlung mit gleichem Betrag und Datum ist bereits erfasst. Zuerst den vorhandenen Eintrag prüfen und verbinden.',invoice_not_recordable:'Dieser Beleg kann keine weitere Rückzahlung aufnehmen. Storno, Währung, offenes Guthaben und Erfassungsgrenze prüfen.',date_before_invoice:'Das Buchungsdatum liegt vor dem Stornobuchungsdatum. Bitte den Beleg prüfen.',exceeds_balance:'Der Bankbetrag übersteigt das noch offene Kundenguthaben. Sammelbuchungen und Überzahlungen werden hier nicht unterstützt.'};
const refundReasons={existing_refund:'existing_receipt',invoice_not_refundable:'invoice_not_recordable',date_before_cancellation:'date_before_invoice',exceeds_credit:'exceeds_balance',bank_unavailable:'bank_unavailable'} as const;
const blocked: Record<string, string> = {
  bank_unavailable: 'Die Bankbuchung ist nicht mehr für einen neuen Eingang verfügbar. Bitte den Zuordnungsstand neu laden.',
  existing_receipt: 'Für diese Rechnung gibt es bereits einen nicht korrigierten Überweisungseingang mit gleichem Betrag und Datum. Zuerst den vorhandenen Eingang prüfen und verknüpfen; keine zweite Erfassung.',
  invoice_not_recordable: 'Diese Rechnung kann keinen weiteren Eingang aufnehmen: Status, Währung, Restbetrag oder Erfassungsgrenze prüfen.',
  date_before_invoice: 'Das Buchungsdatum liegt vor dem Rechnungsdatum. Vorauszahlungen werden hier noch nicht unterstützt.',
  exceeds_balance: 'Der Bankbetrag ist größer als der Rechnungsrestbetrag. Skonto, Überzahlungen und Sammelzahlungen werden hier noch nicht unterstützt.',
};
const allocationBlocked: Record<string, string> = {
  ...blocked,
  existing_receipt: 'Ein Eingang mit gleichem Teilbetrag und Datum ist bereits erfasst. Bitte die Zahlungshistorie und den Kontoauszug prüfen.',
  near_date_receipt: 'Ein gleich hoher Eingang mit ähnlichem Datum ist bereits erfasst. Bitte die Zahlungshistorie und den Kontoauszug prüfen.',
  invoice_already_allocated: 'Für diese Rechnung ist bereits ein Teil derselben Überweisung gebucht. Prüfe die bestehende Zuordnung im Bankabgleich.',
  exceeds_balance: 'Der geplante Teilbetrag übersteigt den offenen Rechnungsbetrag.',
  existing_refund: refundBlocked.existing_receipt,
  invoice_not_refundable: refundBlocked.invoice_not_recordable,
  date_before_cancellation: refundBlocked.date_before_invoice,
  exceeds_credit: refundBlocked.exceeds_balance,
};
const draftConflict = 'Inzwischen wurde ein neuerer Entwurf gespeichert. Lade ihn, bevor du Änderungen übernimmst.';
function failure(error: unknown,refundMode=false) {
  if (error instanceof ApiError && error.statusCode === 403) return refundMode?'Für diese Rückzahlung fehlt die Berechtigung.':'Für diesen Zahlungseingang fehlt die Berechtigung.';
  const code = error instanceof ApiError ? (error.details as { error?: string } | undefined)?.error : undefined;
  if(code?.startsWith('bank_refund_')){const reason=code.slice(12);if(reason in refundReasons)return refundBlocked[refundReasons[reason as keyof typeof refundReasons]];if(reason==='credit_changed')return 'Das offene Kundenguthaben hat sich geändert. Bitte den Stornobeleg neu prüfen und erneut bestätigen.';if(reason==='source_changed')return 'Der geprüfte Banknachweis stimmt nicht überein. Bitte neu laden.';if(reason==='idempotency_conflict')return 'Die Vorgangskennung gehört bereits zu anderen Daten. Bitte den Stand neu laden.';}
  if (code === 'invoice_not_found') return 'Keine zugängliche Rechnung mit dieser genauen Nummer gefunden.';
  if (code?.startsWith('bank_receipt_') && blocked[code.slice(13)]) return blocked[code.slice(13)];
  if (code === 'bank_receipt_balance_changed') return 'Der Restbetrag hat sich geändert. Rechnung erneut prüfen und neu bestätigen.';
  if (code === 'bank_receipt_near_date_review_changed') return 'Die Prüfung der ähnlichen Zahlungen fehlt oder ist veraltet. Rechnung erneut prüfen und bestätigen.';
  if (code === 'bank_receipt_source_changed') return 'Die geprüfte Quelle stimmt nicht überein. Bitte den Banknachweis neu laden.';
  if (code === 'bank_receipt_idempotency_conflict') return 'Die Vorgangskennung gehört bereits zu anderen Daten. Kein Erfolg wird angenommen.';
  return refundMode?'Die Rückzahlung konnte nicht verlässlich bestätigt werden. Es wird keine Speicherung angenommen.':'Der Eingang konnte nicht verlässlich bestätigt werden. Es wird keine Speicherung angenommen.';
}
export function BankReceiptCreatePanel({ organizationId, entry, onCreated, onCancel, onBusyChange,refundMode=false,onDirtyChange }: {
  organizationId: string; entry: BankPaymentMatches['entry']; onCreated: (result: BankReceiptResult) => void; onCancel: () => void; onBusyChange: (busy: boolean) => void;refundMode?:boolean;onDirtyChange?:(dirty:boolean)=>void;
}) {
  const [number, setNumber] = useState(''); const [target, setTarget] = useState<BankReceiptTarget | null>(null); const [reason, setReason] = useState(''); const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [pending, setPending] = useState<BankReceiptOperation | null>(null); const active = useRef(true); const lock = useRef(false);
  const nearDateReview = refundMode ? null : target?.nearDateReview;
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  useEffect(()=>{onDirtyChange?.(Boolean(number||reason||confirmed||pending));},[number,reason,confirmed,pending,onDirtyChange]);
  useEffect(()=>()=>onDirtyChange?.(false),[onDirtyChange]);
  const start = () => { if (lock.current) return false; lock.current = true; setBusy(true); setError(''); onBusyChange(true); return true; };
  const finish = () => { lock.current = false; if (active.current) { setBusy(false); onBusyChange(false); } };
  const check = async () => {
    if (pending || !number.trim() || !start()) return; setTarget(null); setConfirmed(false); setReason('');
    try { let next:BankReceiptTarget;if(refundMode){const refund=await getBankRefundTarget(organizationId,entry,number.trim());next={...refund,grossAmount:refund.originalAmount,balanceAmount:refund.outstandingAmount,balanceAfterAmount:refund.outstandingAfterAmount,existingReceiptCount:refund.existingRefundCount,blockedReason:refund.blockedReason?refundReasons[refund.blockedReason]:null};}else next=await getBankReceiptTarget(organizationId,entry,number.trim());if(active.current)setTarget(next); }
    catch (err) { if (active.current) setError(failure(err,refundMode)); }
    finally { finish(); }
  };
  const store = async () => {
    if (!pending && (!target?.canRecord || !confirmed || reason.trim().length < 5)) return;
    if (!start()) return;
    const operation = pending ?? { invoiceId: target!.invoiceId, reason: reason.trim(), idempotencyKey: crypto.randomUUID(), expectedBalanceAmount: target!.balanceAmount, expectedSourceSha256: target!.sourceSha256,
      ...(nearDateReview ? { reviewedNearDateFingerprint: nearDateReview.fingerprint } : {}) };
    setPending(operation);
    try { const {expectedBalanceAmount,...rest}=operation;const result = refundMode?await recordBankRefund(organizationId,entry,{...rest,expectedOutstandingAmount:expectedBalanceAmount}):await recordBankReceipt(organizationId, entry, operation); if (active.current) { setPending(null); onCreated(result); } }
    catch (err) {
      if (!active.current) return; setError(failure(err,refundMode));
      if (err instanceof ApiError && err.statusCode >= 400 && err.statusCode < 500 && err.statusCode !== 408 && err.statusCode !== 429) { setPending(null); setTarget(null); setConfirmed(false); }
    } finally { finish(); }
  };
  const locked = busy || Boolean(pending);
  return <section className="space-y-4" aria-label={refundMode?"Neue Rückzahlung aus Bankbuchung erfassen":"Neuen Eingang aus Bankbuchung erfassen"}><h3 className="text-base font-semibold">{refundMode?'Neue Rückzahlung aus dieser Bankbuchung':'Neue Zahlung aus dieser Bankbuchung'}</h3><p className="text-sm leading-relaxed text-muted-foreground">{refundMode?'Nur wenn diese tatsächliche Rückzahlung noch nicht erfasst wurde. Die gesamte negative EUR-Buchung wird einem gebuchten Storno zugeordnet. Betrag und Datum stammen aus dem Import; es wird keine Überweisung ausgelöst.':'Nur wenn dieser tatsächliche Eingang noch nicht erfasst wurde. Die gesamte positive EUR-Buchung geht an eine Rechnung. Betrag und Datum stammen unverändert aus dem Import; es wird kein Geld überwiesen.'}</p>
    {error ? <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</p> : null}
    <div className="flex flex-col gap-2 dialog-sm:flex-row"><label className="min-w-0 flex-1 space-y-2 text-sm">{refundMode?'Genaue Rechnungsnummer für Rückzahlung':'Genaue Rechnungsnummer für neuen Eingang'}<Input value={number} disabled={locked} maxLength={128} onChange={event => { setNumber(event.target.value); setTarget(null); setConfirmed(false); setReason(''); }} /></label><Button variant="outline" className="dialog-sm:self-end" disabled={locked || !number.trim()} onClick={() => void check()}>{refundMode?'Stornobeleg und Guthaben prüfen':'Rechnung und Restbetrag prüfen'}</Button></div>
    {target ? <section className="space-y-3 rounded-lg border p-4" aria-label={refundMode?"Geprüfter Stornobeleg":"Geprüfte Zielrechnung"}><p className="break-words font-medium">{target.invoiceNumber} · {target.customerName}</p><div className="grid gap-3 dialog-sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">{refundMode?'Erstattungsanspruch':'Rechnungsbetrag brutto'}</p><p className="break-words font-semibold tabular-nums">{invoiceMoney(target.grossAmount, target.currency)}</p></div><div><p className="text-xs text-muted-foreground">{refundMode?'Bisher zur Erstattung offen':'Bisher offen'}</p><p className="break-words font-semibold tabular-nums">{invoiceMoney(target.balanceAmount, target.currency)}</p></div><div><p className="text-xs text-muted-foreground">{refundMode?'Nach dieser Rückzahlung offen':'Nach diesem Eingang offen'}</p><p className="break-words font-semibold tabular-nums">{target.balanceAfterAmount !== null ? formatReportMoney(target.balanceAfterAmount) : 'Keine Erfassung möglich'}</p></div></div>{target.blockedReason ? <p className="text-sm leading-relaxed">{(refundMode?refundBlocked:blocked)[target.blockedReason]}</p> : <p className="text-xs text-muted-foreground">{refundMode?'Der ursprüngliche Stornobeleg und die Zahlungseingänge bleiben erhalten. Nur die neue Rückzahlung und das noch offene Kundenguthaben werden aktualisiert.':'Der Rechnungsbetrag und der fakturierte Umsatz ändern sich nicht. Nur der erfasste Eingang und der offene Restbetrag werden aktualisiert.'}</p>}</section> : null}
    {nearDateReview ? <section aria-label="Mögliche doppelte Zahlungen" className="min-w-0 space-y-2 rounded-lg border bg-muted/30 p-4 text-sm">
      <h4 className="font-semibold">Gleicher Betrag, anderes Datum</h4>
      <p>Die Bankbuchung vom {entry.bookingDate.split('-').reverse().join('.')} über {formatReportMoney(entry.amount)} ähnelt bereits erfassten Eingängen dieser Rechnung. Vergleiche die Bezüge mit dem Kontoauszug.</p>
      <ul className="divide-y rounded-md border bg-background">
        {nearDateReview.receipts.map(row => <li key={row.id} className="flex flex-wrap gap-x-3 gap-y-1 px-3 py-2">
          <time className="shrink-0 font-medium tabular-nums" dateTime={row.paymentDate}>{row.paymentDate.split('-').reverse().join('.')}</time>
          <span className="min-w-0 [overflow-wrap:anywhere]">{row.reference}</span>
        </li>)}
      </ul>
    </section> : null}
    {target?.canRecord ? <>
      <label className="block space-y-2 text-sm">{refundMode?'Prüfvermerk zur neuen Rückzahlung':'Prüfvermerk zum neuen Eingang'}<Input value={reason} disabled={locked} maxLength={1000} onChange={event => setReason(event.target.value)} /></label>
      <label className="flex items-start gap-2 text-sm leading-relaxed">
        <input type="checkbox" className="mt-1 h-4 w-4 !min-h-0 !min-w-0 shrink-0" checked={confirmed} disabled={locked} onChange={event => setConfirmed(event.target.checked)} />
        {refundMode?'Tatsächliche Rückzahlung, Bankoriginal, Kunde und Stornobeleg geprüft. Noch nicht erfasst. Jetzt genau eine neue Rückzahlung anlegen und mit dieser Buchung verbinden.'
          :nearDateReview?'Kontoauszug, Rechnung und die ähnlichen Zahlungen geprüft. Diese Buchung ist ein eigener, bisher nicht erfasster Eingang.'
          :'Tatsächlichen Eingang, Bankoriginal, Kunde und Rechnung geprüft. Noch nicht erfasst. Jetzt genau eine neue Zahlung anlegen und mit dieser Buchung verbinden.'}
      </label>
      <Button className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={locked || !confirmed || reason.trim().length < 5} onClick={() => void store()}>{refundMode?'Neue Rückzahlung erfassen und verknüpfen':'Neuen Eingang erfassen und verknüpfen'}</Button>
    </> : null}
    {pending ? <section className="space-y-3 rounded-lg border p-3"><p className="text-sm">Die Antwort ist noch nicht bestätigt. Nicht erneut als manuelle {refundMode?'Rückzahlung':'Zahlung'} erfassen. Nur denselben Vorgang mit derselben Kennung prüfen.</p><Button className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={busy} onClick={() => void store()}>{refundMode?'Diesen Rückzahlungsvorgang sicher erneut prüfen':'Diesen Zahlungsvorgang sicher erneut prüfen'}</Button></section> : null}
    <Button variant="ghost" disabled={locked} onClick={onCancel}>{refundMode?'Zur Auswahl vorhandener Rückzahlungen':'Zur Auswahl vorhandener Zahlungen'}</Button>
  </section>;
}

export function BankAllocationPanel({organizationId,entry,onCancel,onBusyChange,onDirtyChange,onSaved,initialAllocations,receiptMode=false,remainingBankAmount}:{organizationId:string;entry:BankPaymentMatches['entry'];onCancel:()=>void;onBusyChange:(busy:boolean)=>void;onDirtyChange:(dirty:boolean)=>void;onSaved?:(result:BankRefundAllocationResult)=>void;initialAllocations?:BankAllocationInput[];receiptMode?:boolean;remainingBankAmount?:string}){
  // Copy only editable identifiers and amounts. A historical review, reason or
  // confirmation never becomes an approval for a new booking.
  const [rows,setRows]=useState(()=>initialAllocations?.length>=2&&initialAllocations.length<=20?initialAllocations.map((row,key)=>({key,invoiceNumber:row.invoiceNumber,amount:row.amount.replace('.',',')})):[{key:0,invoiceNumber:'',amount:''},{key:1,invoiceNumber:'',amount:''}]);
  const counter=useRef(rows.length),active=useRef(true),writing=useRef(false),resultRef=useRef<HTMLElement>(null);
  const fromHistory=useRef(Boolean(initialAllocations?.length>=2&&initialAllocations.length<=20));
  const headingRef=useRef<HTMLHeadingElement>(null);
  const [preview,setPreview]=useState<BankReceiptAllocationReview|BankRefundAllocationReview|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [actionDirty,setActionDirty]=useState(false),[actionBusy,setActionBusy]=useState(false);
  const [savedDraft,setSavedDraft]=useState<BankReceiptAllocationDraft|null>(null);
  const [draftReady,setDraftReady]=useState(!receiptMode),[draftLoading,setDraftLoading]=useState(receiptMode),[draftSaving,setDraftSaving]=useState(false);
  const [draftError,setDraftError]=useState(''),[draftReload,setDraftReload]=useState(0);
  const [checkedBankAmount,setCheckedBankAmount]=useState<string|null>(null);
  const locked=busy||actionBusy||draftLoading||draftSaving;
  const formId = useId();
  const remainderInput = useRef<HTMLInputElement>(null);
  const draft = rows.map(row => ({
    invoiceNumber: row.invoiceNumber.trim(),
    amount: parseReceiptAmount(row.amount),
  }));
  const receiptRows = draft.filter((row, index) => row.invoiceNumber || rows[index].amount.trim());
  const sameAsSaved = Boolean(savedDraft && receiptRows.length === savedDraft.allocations.length && receiptRows.every((row, index) =>
    row.invoiceNumber === savedDraft.allocations[index].invoiceNumber && row.amount === savedDraft.allocations[index].amount));
  const dirty = receiptMode ? (receiptRows.length > 0 || savedDraft !== null) && !sameAsSaved : rows.length!==2||rows.some(row=>Boolean(row.invoiceNumber||row.amount));
  const numbers = draft.map(row => row.invoiceNumber.toUpperCase());
  const distinctNumbers = numbers.every(Boolean) && new Set(numbers).size === numbers.length;
  const invalidAmounts = rows.some((row, index) => row.amount.trim() && draft[index].amount === null);
  const missingAmounts = rows.filter(row => !row.amount.trim());
  const bankAmount = (checkedBankAmount ?? remainingBankAmount ?? entry.amount).replace(/^-/, '');
  const assigned = draft.reduce((sum, row) => sum + (row.amount ? BigInt(row.amount.replace('.', '')) : 0n), 0n);
  const remaining = BigInt(bankAmount.replace('.', '')) - assigned;
  const remainderRow = distinctNumbers && !invalidAmounts && missingAmounts.length === 1 && remaining > 0n
    ? missingAmounts[0].key
    : null;
  const differenceLabel = remaining < 0n ? 'Zu viel verteilt' : 'Noch zu verteilen';
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  useEffect(() => {
    if (!receiptMode) return;
    let current = true;
    setDraftLoading(true); setDraftReady(false); setDraftError('');
    void getBankReceiptAllocationDraft(organizationId, entry).then(saved => {
      if (!current) return;
      const restored = (saved?.allocations ?? []).map((row, key) => ({ key, invoiceNumber: row.invoiceNumber, amount: row.amount.replace('.', ',') }));
      while (restored.length < 2) restored.push({ key: restored.length, invoiceNumber: '', amount: '' });
      counter.current = restored.length;
      setSavedDraft(saved); setRows(restored); setPreview(null); setError(''); setDraftReady(true);
    }).catch(() => {
      if (current) setDraftError('Der gespeicherte Entwurf konnte nicht geladen werden. Bitte erneut versuchen.');
    }).finally(() => { if (current) setDraftLoading(false); });
    return () => { current = false; };
  }, [receiptMode, organizationId, entry, draftReload]);
  useEffect(()=>{
    if((!fromHistory.current&&!receiptMode)||!headingRef.current)return;
    const heading=headingRef.current,pane=heading.closest<HTMLElement>('[data-dialog-body]');
    pane?.scrollTo?.({top:pane.scrollTop+heading.getBoundingClientRect().top-pane.getBoundingClientRect().top-16});
    heading.focus({preventScroll:true});
  },[receiptMode]);
  useEffect(()=>{onDirtyChange(actionDirty||dirty);},[dirty,actionDirty,onDirtyChange]);
  useEffect(()=>()=>onDirtyChange(false),[onDirtyChange]);
  useEffect(()=>{if(!preview||!resultRef.current)return;const result=resultRef.current,pane=result.closest<HTMLElement>('[data-dialog-body]');if(pane)pane.scrollTo?.({top:pane.scrollTop+result.getBoundingClientRect().top-pane.getBoundingClientRect().top-16});},[preview]);
  const change=(key:number,field:'invoiceNumber'|'amount',value:string)=>{setRows(current=>current.map(row=>row.key===key?{...row,[field]:value}:row));setPreview(null);setError('');};
  const check=async()=>{
    if(writing.current||locked)return;
    const submitted = receiptMode ? receiptRows : draft;
    const submittedNumbers = submitted.map(row => row.invoiceNumber.toUpperCase());
    if(!submitted.length || new Set(submittedNumbers).size !== submitted.length || submitted.some(row => !row.invoiceNumber || row.amount === null)){setError('Bitte unterschiedliche Rechnungsnummern und je einen positiven Teilbetrag mit höchstens zwei Nachkommastellen angeben.');return;}
    writing.current=true;setBusy(true);onBusyChange(true);setPreview(null);setError('');
    try {
      const result = await (receiptMode ? checkBankReceiptAllocation : checkBankRefundAllocation)(organizationId, entry, submitted as BankAllocationInput[]);
      if (!active.current) return;
      if ('kind' in result) {
        setCheckedBankAmount(result.bankRemainingAmount);
        if (draftReady && result.draftRevision !== (savedDraft?.revision ?? null)) { setDraftReady(false); setDraftError(draftConflict); }
      }
      setPreview(result);
    }
    catch(failure){if(active.current){const code=failure instanceof ApiError?(failure.details as {error?:string}|undefined)?.error:undefined;setError(code==='invoice_not_found'?'Mindestens eine Rechnungsnummer ist für diese Firma nicht zugänglich. Bitte alle Nummern prüfen.':code==='bank_refund_allocation_unavailable'||code==='bank_receipt_allocation_unavailable'?'Diese Bankbuchung ist für die Verteilungsprüfung nicht mehr verfügbar. Bitte den Bankabgleich neu laden.':code==='bank_refund_source_changed'||code==='bank_receipt_source_changed'?'Der Banknachweis stimmt nicht mehr mit der Auswahl überein. Bitte neu laden.':code==='bank_receipt_allocation_review_disabled'?'Die Prüfung von Sammelzahlungen ist hier deaktiviert.':failure instanceof ApiError&&failure.statusCode===403?'Für diese Prüfung fehlt die Berechtigung.':'Die Verteilung konnte nicht verlässlich geprüft werden. Bitte erneut prüfen.');}}
    finally{writing.current=false;if(active.current){setBusy(false);onBusyChange(false);}}
  };
  const receiptPreview = preview && 'kind' in preview ? preview : null;
  const partialDraft = Boolean(receiptPreview?.canSaveDraft && !receiptPreview.ready);
  const saveDraft = async () => {
    if (!receiptPreview?.canSaveDraft || !draftReady || sameAsSaved || locked || writing.current) return;
    writing.current = true; setDraftSaving(true); setDraftError(''); onBusyChange(true);
    try {
      const saved = await saveBankReceiptAllocationDraft(organizationId, entry, receiptPreview, savedDraft?.revision ?? null);
      if (active.current) { setSavedDraft(saved); setPreview(null); }
    } catch (failure) {
      if (!active.current) return;
      const code = failure instanceof ApiError ? (failure.details as { error?: string } | undefined)?.error : undefined;
      if (code === 'bank_receipt_allocation_draft_conflict') {
        setDraftReady(false);
        setDraftError(draftConflict);
      } else if (code === 'bank_receipt_allocation_stale' || code === 'bank_receipt_allocation_draft_blocked') {
        setPreview(null);
        setDraftError('Die offenen Beträge haben sich geändert. Prüfe die Verteilung erneut.');
      } else setDraftError('Die Speicherung konnte nicht bestätigt werden. Bitte denselben Entwurf erneut speichern.');
    } finally {
      writing.current = false;
      if (active.current) { setDraftSaving(false); onBusyChange(false); }
    }
  };
  return <section aria-label={receiptMode?'Sammelzahlung prüfen':'Sammelrückzahlung prüfen'} className="space-y-4">
    <h3 ref={headingRef} tabIndex={-1} className="text-base font-semibold">{receiptMode?'Einen Eingang auf mehrere Rechnungen verteilen':'Einen Ausgang auf mehrere Stornobelege verteilen'}</h3>
    <p className="text-sm leading-relaxed text-muted-foreground">{receiptMode?'Trage die bereits geklärten Teilbeträge für bis zu 20 Rechnungen desselben Kunden ein. Offene Beträge kannst du später ergänzen.':'Teilbeträge aus dem Zahlungsavis für 2 bis 20 stornierte Rechnungen desselben Kunden eintragen. Diese Prüfung erfasst noch keine Rückzahlungen.'}</p>
    {receiptMode && draftLoading && <p role="status" className="text-sm">Entwurf wird geladen…</p>}
    {receiptMode && savedDraft && !draftLoading && <p className="rounded-lg border p-3 text-sm">Entwurf gespeichert am {new Date(savedDraft.updatedAt).toLocaleString('de-DE')}. {preview ? null : 'Prüfe die Verteilung vor dem Weiterarbeiten erneut.'}</p>}
    {receiptMode && draftError && <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm">{draftError}</p>}
    {receiptMode && !draftReady && !draftLoading && <Button type="button" variant="outline" disabled={locked} onClick={() => setDraftReload(value => value + 1)}>Gespeicherten Entwurf laden{dirty ? ' und Eingaben ersetzen' : ''}</Button>}
    {fromHistory.current?<p className="rounded-lg border bg-muted/20 p-3 text-sm">Belege und Teilbeträge wurden aus einer korrigierten Verteilung übernommen. Bitte anpassen und die aktuellen Guthaben erneut prüfen.</p>:null}
    <section aria-label="Betragskontrolle" className="rounded-lg border bg-muted/20 p-3 text-sm">
      <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-3">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 dialog-sm:block">
          <dt className="text-xs text-muted-foreground">{receiptMode ? (bankAmount === entry.amount ? 'Bankeingang' : 'Noch verfügbarer Bankbetrag') : 'Bankausgang'}</dt>
          <dd className="break-words font-semibold tabular-nums">{formatReportMoney(bankAmount)}</dd>
        </div>
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 dialog-sm:block">
          <dt className="text-xs text-muted-foreground">Eingetragen</dt>
          <dd className="break-words font-semibold tabular-nums">{invalidAmounts ? '—' : formatReportMoney(unsignedAmount(assigned))}</dd>
        </div>
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 dialog-sm:block" aria-live="polite" aria-atomic="true">
          <dt className="text-xs text-muted-foreground">{invalidAmounts ? 'Betragskontrolle' : differenceLabel}</dt>
          <dd className="break-words font-semibold tabular-nums">
            {invalidAmounts ? 'Teilbeträge prüfen' : formatReportMoney(unsignedAmount(remaining < 0n ? -remaining : remaining))}
          </dd>
        </div>
      </dl>
    </section>
    <fieldset disabled={locked} className="space-y-3">
      <legend className="sr-only">Belege und Teilbeträge</legend>
      {rows.map((row, index) => {
        const amountInvalid = Boolean(row.amount.trim() && draft[index].amount === null);
        const errorId = formId + '-amount-' + row.key;
        return (
          <section key={row.key} className="space-y-3 rounded-lg border p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold">Beleg {index + 1}</h4>
              <Button type="button" variant="ghost" size="sm" disabled={rows.length <= (receiptMode ? 1 : 2)} onClick={() => {
                setRows(current => current.filter(value => value.key !== row.key));
                setPreview(null);
                setError('');
              }}>Beleg {index + 1} entfernen</Button>
            </div>
            <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
              <label className="min-w-0 space-y-2 text-sm">
                Rechnungsnummer {index + 1}
                <Input maxLength={128} value={row.invoiceNumber} onChange={event => change(row.key, 'invoiceNumber', event.target.value)} placeholder={receiptMode?'Nummer der Rechnung':'Nummer der stornierten Rechnung'}/>
              </label>
              <div className="min-w-0 space-y-2">
                <label className="block space-y-2 text-sm">
                  Teilbetrag in Euro {index + 1}
                  <Input ref={remainderRow === row.key ? remainderInput : undefined} inputMode="decimal" value={row.amount}
                    variant={amountInvalid ? 'error' : 'default'}
                    aria-invalid={amountInvalid || undefined} aria-describedby={amountInvalid ? errorId : undefined}
                    onChange={event => change(row.key, 'amount', event.target.value)} placeholder="z. B. 50,00"/>
                </label>
                {amountInvalid ? <p id={errorId} className="text-xs text-destructive">Positiven Betrag mit bis zu zwei Nachkommastellen eingeben.</p> : null}
                {remainderRow === row.key ? (
                  <Button type="button" variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => {
                    remainderInput.current?.focus();
                    change(row.key, 'amount', unsignedAmount(remaining).replace('.', ','));
                  }}>Restbetrag übernehmen · {formatReportMoney(unsignedAmount(remaining))}</Button>
                ) : null}
              </div>
            </div>
          </section>
        );
      })}
    </fieldset>
    <div className="flex flex-wrap gap-2"><Button variant="outline" disabled={locked||rows.length>=20} onClick={()=>{setRows(current=>[...current,{key:counter.current++,invoiceNumber:'',amount:''}]);setPreview(null);setError('');}}>Weiteren Beleg hinzufügen</Button><Button className="h-auto min-h-11 whitespace-normal" disabled={locked} onClick={()=>void check()}>{busy?'Verteilung wird geprüft…':receiptMode?'Verteilung und Restbeträge prüfen':'Verteilung und Guthaben prüfen'}</Button></div>
    {error?<p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm">{error}</p>:null}
    {preview?<section ref={resultRef} aria-label="Geprüfte Verteilung" className="space-y-4">
      <div role="status" className="space-y-2 rounded-lg border bg-muted/20 p-4">
        <h3 className="text-base font-semibold">{partialDraft ? 'Teilbeträge geprüft, Rest noch offen' : preview.ready ? (receiptMode ? 'Verteilung passt zu den offenen Beträgen' : 'Summe und Guthaben passen – noch nicht gebucht') : 'Verteilung muss geklärt werden – nichts gebucht'}</h3>
        <p className="text-sm">Verteilt <strong className="tabular-nums">{formatReportMoney(preview.totalAllocatedAmount)}</strong></p>
        {preview.differenceAmount !== '0.00' && <p className="text-sm">{preview.differenceAmount.startsWith('-') ? 'Zu viel verteilt' : 'Noch zu verteilen'} <strong className="tabular-nums">{formatReportMoney(preview.differenceAmount.replace(/^-/, ''))}</strong></p>}
        {preview.blockedReason === 'different_customers' && <p className="text-sm">Bitte Rechnungen desselben Kunden wählen.</p>}
        {preview.blockedReason === 'single_invoice' && <p className="text-sm">Wenn der gesamte Betrag zu einer Rechnung gehört, verwende „Neue Zahlung aus Bankbuchung“.</p>}
        <p className="text-sm leading-relaxed">{receiptPreview?.bookingMode === 'PARTIAL' ? 'Die geprüften Teilbeträge können jetzt gebucht werden. Ein verbleibender Bankrest bleibt für weitere Rechnungen verfügbar.' : partialDraft ? 'Als Entwurf speichern und später weitere Rechnungen ergänzen.' : preview.bookAvailable ? 'Vor der gemeinsamen Buchung prüft die App die offenen Beträge erneut.' : receiptMode ? 'Vorschau der geplanten Verteilung.' : 'Dies ist eine Prüfung. In diesem Testbetrieb ist die gemeinsame Erfassung noch deaktiviert.'}</p>
      </div>
      {preview.rows.map(row=><article key={row.invoiceId} className="space-y-3 rounded-lg border p-4"><h4 className="break-words text-sm font-semibold">{row.invoiceNumber} · {row.customerName}</h4><div className="grid min-w-0 gap-3 dialog-sm:grid-cols-3"><div><p className="text-xs text-muted-foreground">Bisher offen</p><p className="break-words font-semibold tabular-nums">{invoiceMoney(row.outstandingAmount,row.currency)}</p></div><div><p className="text-xs text-muted-foreground">Geplanter Teilbetrag</p><p className="break-words font-semibold tabular-nums">{formatReportMoney(row.amount)}</p></div><div><p className="text-xs text-muted-foreground">Danach noch offen</p><p className="break-words font-semibold tabular-nums">{row.outstandingAfterAmount===null?'Keine Erfassung möglich':formatReportMoney(row.outstandingAfterAmount)}</p></div></div>{row.blockedReason?<p className="text-sm leading-relaxed">{allocationBlocked[row.blockedReason]}</p>:null}</article>)}
      <details className="rounded-lg border p-3 text-xs text-muted-foreground"><summary className="cursor-pointer">Prüfnachweis</summary><p className="mt-2 break-all">Geprüft: {new Date(preview.checkedAt).toLocaleString('de-DE')} · Prüfstand: {preview.fingerprint}</p></details>
      {receiptPreview?.canSaveDraft && <Button type="button" variant="outline" disabled={locked || !draftReady || sameAsSaved} onClick={() => void saveDraft()}>{draftSaving ? 'Entwurf wird gespeichert…' : 'Verteilung als Entwurf speichern'}</Button>}
      {preview.bookAvailable&&onSaved&&(!receiptMode||draftReady)?<BankAllocationAction receiptMode={receiptMode} organizationId={organizationId} entry={entry} preview={preview} onSaved={onSaved} onInvalid={message=>{setPreview(null);setError(message);}} onDirtyChange={setActionDirty} onBusyChange={value=>{setActionBusy(value);onBusyChange(value);}}/>:null}
    </section>:null}
    <Button variant="ghost" disabled={locked} onClick={onCancel}>{receiptMode ? (dirty ? 'Ungespeicherte Änderungen verwerfen' : 'Zurück zum Bankabgleich') : 'Verteilung verwerfen'}</Button>
  </section>;
}

function unsignedAmount(cents: bigint) {
  return `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`;
}

export function BankAllocationAction({organizationId,entry,preview,allocation,onSaved,onInvalid,onBusyChange,onDirtyChange,receiptMode=false}:{organizationId:string;entry:BankPaymentMatches['entry'];preview?:BankRefundAllocationReview|BankReceiptAllocationReview;allocation?:BankRefundAllocation|BankReceiptAllocation;onSaved:(result:BankRefundAllocationResult)=>void;onInvalid?:(message:string)=>void;onBusyChange:(busy:boolean)=>void;onDirtyChange:(dirty:boolean)=>void;receiptMode?:boolean}){
  const [reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[pending,setPending]=useState<BankRefundAllocationOperation|null>(null);
  const active=useRef(true),writing=useRef(false),callbacks=useRef({onBusyChange,onDirtyChange});callbacks.current={onBusyChange,onDirtyChange};
  const partial = receiptMode && (allocation ? allocation.totalAmount !== entry.amount : preview && 'kind' in preview && preview.bookingMode === 'PARTIAL');
  useEffect(()=>{active.current=true;return()=>{active.current=false;callbacks.current.onBusyChange(false);callbacks.current.onDirtyChange(false);};},[]);
  useEffect(()=>{callbacks.current.onDirtyChange(Boolean(reason||confirmed||pending));callbacks.current.onBusyChange(busy||Boolean(pending));},[reason,confirmed,pending,busy]);
  const store=async()=>{
    if(writing.current||!pending&&(!confirmed||reason.trim().length<5))return;
    const operation=pending??(allocation?{kind:'REVERSAL' as const,allocationId:allocation.id,expectedFingerprint:allocation.fingerprint,reason:reason.trim(),idempotencyKey:crypto.randomUUID()}:{kind:'BOOK' as const,allocations:preview!.rows.map(row=>({invoiceNumber:row.invoiceNumber,amount:row.amount})),expectedSourceSha256:entry.sourceSha256,expectedFingerprint:preview!.fingerprint,reason:reason.trim(),idempotencyKey:crypto.randomUUID(),...(partial?{partial:true as const}:{})});
    writing.current=true;setBusy(true);setPending(operation);setError('');
    try{const result=await (receiptMode?writeBankReceiptAllocation:writeBankRefundAllocation)(organizationId,entry,operation);if(active.current){setPending(null);onSaved(result);}}
    catch(failure){if(active.current){const code=failure instanceof ApiError?(failure.details as {error?:string}|undefined)?.error:undefined;
      const rejected=failure instanceof ApiError&&failure.statusCode>=400&&failure.statusCode<500&&![408,429].includes(failure.statusCode);
      const message=code==='bank_receipt_allocation_stale'?'Offene Beträge oder Zuordnungen haben sich seit der Prüfung geändert. Bitte die Verteilung erneut prüfen.':code==='bank_refund_allocation_stale'?'Die Guthaben oder der Bankabgleich haben sich seit der Prüfung geändert. Bitte die Verteilung erneut prüfen.':code==='bank_refund_allocation_already_reversed'||code==='bank_receipt_allocation_already_reversed'?'Diese Verteilung wurde bereits korrigiert. Bitte den Bankabgleich neu öffnen.':rejected?'Die gemeinsame Erfassung wurde abgelehnt. Bitte Berechtigung, Belege und Bankabgleich erneut prüfen.':'Die Antwort ist noch offen. Bitte denselben Vorgang erneut prüfen.';
      setError(message);if(rejected){setPending(null);onInvalid?.(message);}
    }}finally{writing.current=false;if(active.current)setBusy(false);}
  };
  const locked=busy||Boolean(pending);
  return <section aria-label={allocation?'Gesamte Verteilung korrigieren':'Gemeinsame Erfassung bestätigen'} className="space-y-4 rounded-lg border p-4">
    <p className="text-sm leading-relaxed">{partial ? (allocation ? 'Der Betrag dieser Teilzuordnung wird im Bankabgleich wieder verfügbar.' : 'Die ausgewählten Teilbeträge werden auf den Rechnungen erfasst.') : receiptMode?(allocation?'Die erfassten Teilbeträge werden gemeinsam aufgehoben. Dadurch werden die entsprechenden Forderungen wieder offen.':'Den geprüften Bankeingang in einem Schritt auf alle ausgewählten Rechnungen buchen.'):(allocation?'Alle Teilbeträge und ihre Zuordnungen werden gemeinsam korrigiert. Die Guthaben werden wieder offen; der bisherige Nachweis bleibt erhalten. Es wird kein Geld zurückgebucht.':'Den vorhandenen Bankausgang auf alle geprüften Stornobelege verteilen. Alle Teilbeträge werden gemeinsam erfasst. Es wird keine Überweisung ausgelöst.')}</p>
    <label className="block space-y-2 text-sm">{allocation ? (partial ? 'Grund für die Aufhebung' : 'Grund für die gemeinsame Korrektur') : partial ? 'Prüfvermerk zur Teilbuchung' : receiptMode ? 'Prüfvermerk zur Sammelzahlung' : 'Prüfvermerk zur Sammelrückzahlung'}<Input value={reason} disabled={locked} maxLength={1000} onChange={event=>setReason(event.target.value)}/></label>
    <label className="flex items-start gap-2 text-sm leading-relaxed"><input type="checkbox" className="mt-1 h-4 w-4 !min-h-0 !min-w-0 shrink-0" checked={confirmed} disabled={locked} onChange={event=>setConfirmed(event.target.checked)}/>{partial ? (allocation ? 'Ich bestätige die Aufhebung dieser Teilzuordnung.' : 'Ich habe Bankoriginal, Kunde und Teilbeträge geprüft und bestätige die Teilbuchung.') : receiptMode?(allocation?'Ich bestätige die Aufhebung aller Teilbeträge dieser Sammelzahlung.':'Ich habe Bankoriginal, Kunde und alle Teilbeträge geprüft und bestätige die gemeinsame Buchung.'):(allocation?'Gesamte Verteilung geprüft. Alle zugehörigen Rückzahlungserfassungen gemeinsam korrigieren.':'Bankoriginal, Kunde und alle Teilbeträge geprüft. Diese Rückzahlung wurde noch nicht erfasst. Gesamte Verteilung gemeinsam erfassen.')}</label>
    {error?<p role="alert" className="text-sm text-destructive">{error}</p>:null}
    {pending?<p className="text-sm">Die Bestätigung steht noch aus. Ausschließlich denselben Vorgang erneut prüfen.</p>:null}
    <Button className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={busy||!pending&&(!confirmed||reason.trim().length<5)} onClick={()=>void store()}>{pending?'Diesen Sammelvorgang sicher erneut prüfen':partial?(allocation?'Teilbuchung aufheben':'Teilbetrag buchen'):receiptMode?(allocation?'Gesamte Sammelzahlung aufheben':'Sammelzahlung buchen'):(allocation?'Gesamte Verteilung gemeinsam korrigieren':'Sammelrückzahlung gemeinsam erfassen')}</Button>
  </section>;
}
