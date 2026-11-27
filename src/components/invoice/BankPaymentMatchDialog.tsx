import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '@/services/apiClient';
import { getBankPaymentMatches, writeBankPaymentMatch, getBankRefundMatches, writeBankRefundMatch, type BankReceiptAllocation, type BankRefundAllocation, type BankMatchOperation, type BankPaymentMatches } from '@/services/api/bankPaymentMatchApi';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DocumentDialog } from './DocumentDialog';
import { formatReportMoney } from '@/domain/reportMoney';
import { BankAllocationAction, BankAllocationPanel, BankReceiptCreatePanel } from './BankReceiptCreatePanel';
const errors: Record<string, string> = {
  bank_refund_match_pilot_disabled: 'Die Rückzahlungs-Zuordnung ist in diesem Testbetrieb noch deaktiviert.',
  bank_match_receipt_mismatch: 'Betrag, Datum oder Zahlungsart passen nicht mehr. Bitte den Stand neu laden.',
  bank_match_payment_already_linked: 'Dieser Zahlungseingang ist bereits mit einer anderen Bankbuchung verbunden. Zuerst die bestehende Zuordnung prüfen.',
  bank_match_not_linkable: 'Für diesen Stand ist keine neue Zuordnung möglich. Bitte den Stand neu laden.',
  bank_match_already_unlinked: 'Die Zuordnung wurde bereits aufgehoben. Bitte den Stand neu laden.',
  bank_match_limit: 'Die Pilotgrenze ist erreicht. Bestehende aktive Verbindungen können noch aufgehoben werden.',
  bank_match_input_invalid: 'Bitte Zahlung auswählen, eine Begründung mit mindestens fünf Zeichen angeben und ausdrücklich bestätigen.',
  bank_match_idempotency_conflict: 'Die Anfragekennung wurde bereits für einen anderen Vorgang verwendet. Bitte den Stand neu laden.',
  bank_match_receipt_origin_mismatch: 'Der Eingang stammt aus einer anderen Bankbuchung oder diese Buchung wurde bereits als Zahlung erfasst. Zuerst den Ursprungsnachweis prüfen.',
};
const message = (error: unknown) => {
  const payload = error instanceof ApiError ? error.details as { error?: string } | undefined : undefined;
  if (error instanceof ApiError && error.statusCode === 403) return 'Für diese Zuordnung fehlt die Berechtigung.';
  return payload?.error && errors[payload.error] || 'Der Zuordnungsstand konnte nicht verlässlich bestätigt werden. Es wird kein Erfolg angenommen.';
};
const displayDate = (date: string) => date.split('-').reverse().join('.');

function DateComparison({ bankDate, paymentDate }: { bankDate: string; paymentDate: string }) {
  return <dl aria-label="Vergleich der Datumsangaben" className="grid grid-cols-2 gap-3 rounded-lg border bg-muted/30 p-3 text-sm">
    <div><dt className="text-xs text-muted-foreground">Bankbuchungsdatum</dt><dd className="font-medium tabular-nums">{displayDate(bankDate)}</dd></div>
    <div><dt className="text-xs text-muted-foreground">Erfasstes Zahlungsdatum</dt><dd className="font-medium tabular-nums">{displayDate(paymentDate)}</dd></div>
  </dl>;
}
export type BankAllocationPaymentKey = { refundId: string; paymentId?: never } | { paymentId: string; refundId?: never };
export type BankAllocationInvoiceTarget = BankAllocationPaymentKey & {
  entryId: string;
  allocationId: string;
  invoiceId: string;
  invoiceNumber: string;
  bookingId?: string;
};

export function BankPaymentMatchDialog({
  organizationId, entryId, bookingId, onClose, refundMode = false,
  returnLabel = 'Zurück zur Importliste', allocationTarget, renderInvoice,
}: {
  organizationId: string; entryId: string; bookingId: string; onClose: () => void; refundMode?: boolean;
  returnLabel?: string;
  allocationTarget?: BankAllocationPaymentKey & { id: string; invoiceId: string };
  renderInvoice?: (target: BankAllocationInvoiceTarget, onBack: () => void) => ReactNode;
}) {
  const [data, setData] = useState<BankPaymentMatches | null>(null); const [error, setError] = useState(''); const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState(''); const [selected, setSelected] = useState(''); const [reason, setReason] = useState(''); const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState<BankMatchOperation | null>(null); const active = useRef(true); const lock = useRef(false); const version = useRef(0);
  const [creationDirty,setCreationDirty]=useState(false);
  const [reviewingAllocation,setReviewingAllocation]=useState(false);
  const [allocationSource,setAllocationSource]=useState<BankRefundAllocation|null>(null);
  const [correctingAllocation,setCorrectingAllocation]=useState(false);
  const [correctingReceiptId,setCorrectingReceiptId]=useState<string|null>(null);
  const [creatingReceipt, setCreatingReceipt] = useState(false); const [receiptBusy, setReceiptBusy] = useState(false);
  const [inspectedInvoice, setInspectedInvoice] = useState<BankAllocationInvoiceTarget | null>(null);
  const [returnTarget, setReturnTarget] = useState<BankAllocationInvoiceTarget | null>(null);
  const pendingRef = useRef(pending); pendingRef.current = pending;
  const noticeRef = useRef<HTMLParagraphElement>(null);
  const focusedTarget = useRef(false);
  const targetId = allocationTarget?.id;
  const targetInvoiceId = allocationTarget?.invoiceId;
  const targetRefundId = allocationTarget?.refundId;
  const targetPaymentId = allocationTarget?.paymentId;
  const historyId = returnTarget?.allocationId ?? targetId;
  const selectedPaymentId = returnTarget?.paymentId ?? targetPaymentId;
  // Scroll only the content pane, keeping the fixed dialog header and footer visible.
  useEffect(() => { if (notice) noticeRef.current?.closest<HTMLElement>('[data-dialog-body]')?.scrollTo?.({ top: 0 }); }, [notice]);
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const focusAllocation = useCallback((element: HTMLElement | null) => {
    if (!element || focusedTarget.current) return;
    focusedTarget.current = true;
    if (element instanceof HTMLDetailsElement) element.open = true;
    const pane = element.closest<HTMLElement>('[data-dialog-body]');
    pane?.scrollTo?.({ top: pane.scrollTop + element.getBoundingClientRect().top - pane.getBoundingClientRect().top - 16 });
    element.querySelector<HTMLElement>('summary, h3[tabindex]')?.focus({ preventScroll: true });
  }, []);
  const load = useCallback(async (invoiceNumber?: string) => {
    if (lock.current || pendingRef.current) return; const request = ++version.current; lock.current = true; setBusy(true); setData(null); setError(''); setNotice(''); setSelected(''); setConfirmed(false); setReason('');
    focusedTarget.current = false;
    try {
      const result = await (refundMode ? getBankRefundMatches : getBankPaymentMatches)(organizationId, entryId, invoiceNumber);
      if (!active.current || request !== version.current) return;
      const targetFound = refundMode ? result.allocations?.some(group => group.id === targetId && group.rows.some(row => row.invoiceId === targetInvoiceId && row.refundId === targetRefundId))
        : result.receiptAllocations?.some(group => group.id === targetId && group.rows.some(row => row.invoiceId === targetInvoiceId && row.paymentId === targetPaymentId));
      if (targetId && (result.entry.id !== entryId || result.entry.bookingId !== bookingId || !targetFound)) {
        setError(refundMode ? 'Die zugehörige Sammelrückzahlung konnte nicht bestätigt werden. Bitte den Rückzahlungsstand erneut laden.'
          : 'Die zugehörige Sammelzahlung konnte nicht bestätigt werden. Bitte den Zuordnungsstand erneut laden.');
        return;
      }
      setData(result);
    }
    catch (err) { if (active.current && request === version.current) setError(message(err)); }
    finally { lock.current = false; if (active.current && request === version.current) setBusy(false); }
  }, [organizationId, entryId, refundMode, bookingId, targetId, targetInvoiceId, targetRefundId, targetPaymentId]);
  useEffect(() => { void load(); }, [load]);
  const store = (retry?: BankMatchOperation) => {
    if (lock.current || !data) return; const current = data.events.find(row => row.id === data.activeMatchId); const candidate = data.candidates.find(row => row.paymentId === selected);
    if (!retry && (!confirmed || reason.trim().length < 5 || (!current && (!candidate || !data.canLink)))) return;
    const operation: BankMatchOperation = retry ?? (current ? { kind: 'UNLINK', matchId: current.id, reason: reason.trim(), idempotencyKey: crypto.randomUUID() } : {
      kind: 'LINK', invoiceId: candidate!.invoiceId, paymentId: candidate!.paymentId, reason: reason.trim(), idempotencyKey: crypto.randomUUID(),
      ...(!refundMode && candidate!.paymentDate !== data.entry.bookingDate ? { reviewedPaymentDate: candidate!.paymentDate } : {}),
    });
    lock.current = true; setBusy(true); setError(''); setNotice(''); setPending(operation);
    void (refundMode?writeBankRefundMatch:writeBankPaymentMatch)(organizationId, entryId, operation).then(result => {
      if (!active.current) return; setData(result.data); setPending(null); setReason(''); setConfirmed(false); setSelected('');
      setNotice(result.replayed ? 'Dieser Vorgang war bereits gespeichert. Keine zusätzliche Zahlung erfasst.' : operation.kind === 'LINK' ? refundMode?'Vorhandene Rückzahlung verknüpft. Offenes Guthaben und Umsatz bleiben unverändert.':'Vorhandenen Zahlungseingang verknüpft. Restbetrag und Umsatz bleiben unverändert.' : 'Nur die Zuordnung wurde aufgehoben. Die Zahlung bleibt erfasst; alle bisherigen Nachweise bleiben erhalten.');
    }).catch(err => {
      if (!active.current) return; setError(message(err));
      if (err instanceof ApiError && err.statusCode >= 400 && err.statusCode < 500 && err.statusCode !== 408 && err.statusCode !== 429) setPending(null);
    }).finally(() => { lock.current = false; if (active.current) setBusy(false); });
  };
  const creatingAny=creatingReceipt||reviewingAllocation||correctingAllocation||Boolean(correctingReceiptId);
  const allocation=data?.allocations?.find(row=>row.id===data.activeAllocationId);
  const scopedReceipt = Boolean(targetPaymentId);
  const visibleReceiptAllocations = data?.receiptAllocations?.filter(group => !scopedReceipt || group.id === targetId) ?? [];
  const activeReceiptGroups = visibleReceiptAllocations.filter(row => !row.reversed);
  const locked = busy || Boolean(pending) || receiptBusy; const current = data?.events.find(row => row.id === data.activeMatchId);
  const selectedCandidate = data?.candidates.find(row => row.paymentId === selected);
  const reviewedDate = !refundMode && selectedCandidate && selectedCandidate.paymentDate !== data?.entry.bookingDate ? selectedCandidate.paymentDate : null;
  const startAllocation=(source:BankRefundAllocation|null=null)=>{
    if(locked||creatingAny||!(refundMode?data?.canReviewAllocation:data?.canReviewReceiptAllocation)||source&&!source.reversed)return;
    setAllocationSource(source);setReviewingAllocation(true);setSelected('');setConfirmed(false);setReason('');setNotice('');setError('');
  };
  const invoiceLink = (groupId: string, row: BankRefundAllocation['rows'][number] | BankReceiptAllocation['rows'][number]) => {
    if (!renderInvoice) return row.invoiceNumber;
    return (
      <Button
        type="button"
        variant="link"
        className="h-auto min-h-11 min-w-0 max-w-full justify-start whitespace-normal break-all px-0 text-left underline"
        aria-label={`${'refundId' in row ? 'Rückzahlungen' : 'Zahlungen'} zu Rechnung ${row.invoiceNumber} ansehen`}
        disabled={locked || creatingAny}
        onClick={() => setInspectedInvoice({
          entryId, allocationId: groupId, invoiceId: row.invoiceId,
          invoiceNumber: row.invoiceNumber, ...('refundId' in row ? { refundId: row.refundId } : { paymentId: row.paymentId, bookingId }),
        })}
      >
        {row.invoiceNumber}
      </Button>
    );
  };
  if (inspectedInvoice && renderInvoice) return renderInvoice(inspectedInvoice, () => {
    focusedTarget.current = false;
    setReturnTarget(inspectedInvoice);
    setInspectedInvoice(null);
  });
  return <DocumentDialog open busy={busy || receiptBusy} onOpenChange={open => { if (!open) onClose(); }} dirty={(refundMode||reviewingAllocation||correctingAllocation||correctingReceiptId)&&Boolean(filter||selected||reason||confirmed||pending||creationDirty)} title={`${refundMode?'Bankabgleich Rückzahlung':'Bankzuordnung'} · ${bookingId}`} description={refundMode?"Vorhandene Rückzahlung verbinden oder einen noch nicht erfassten Ausgang übernehmen. Keine Überweisung.":"Vorhandenen Eingang verknüpfen oder neuen erfassen. Keine Geldüberweisung, kein Bankabruf und keine unabhängige Bankbestätigung."} cancelLabel={returnLabel} footer={null}>
    {error ? <p role="alert" className="rounded-lg border border-destructive/40 p-3 text-sm text-destructive">{error}</p> : null}
    {notice ? <p ref={noticeRef} role="status" className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">{notice}</p> : null}
    {pending ? <section className="space-y-3 rounded-lg border p-3"><p className="text-sm">Die Antwort ist noch nicht bestätigt. Nur denselben Vorgang mit derselben Kennung wiederholen.</p><Button className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={busy} onClick={() => store(pending)}>Zuordnung sicher erneut prüfen</Button></section> : null}
    {!data ? <section className="space-y-3"><p className="text-sm text-muted-foreground">{busy ? 'Zuordnungsstand wird geladen…' : 'Kein verlässlicher Zuordnungsstand verfügbar.'}</p><Button disabled={locked} variant="outline" onClick={() => void load()}>Stand neu laden</Button></section> : <>
      <section className="space-y-3 rounded-lg border p-4" aria-label="Bankbuchung"><div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-base font-semibold">Importierte Buchung</h3><strong className="break-words tabular-nums">{formatReportMoney(data.entry.amount)}</strong></div><p className="text-sm">{data.entry.bookingDate.split('-').reverse().join('.')} · Konto {data.entry.accountIban.slice(0, 2)} ···· {data.entry.accountIban.slice(-4)}</p><p className="break-words text-sm font-medium">{data.entry.name || 'Kein Name angegeben'}</p><p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{data.entry.purpose || 'Kein Verwendungszweck'}</p><details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Quellnachweis</summary><div className="mt-2 space-y-2 break-all"><p>{data.entry.sourceFileName}</p><p>SHA-256: {data.entry.sourceSha256}</p><p>Import: {data.entry.sourceImportId}</p></div></details></section>
      {data.occupiedBySupplierPayment && <p role="status" className="rounded-lg border p-3 text-sm">Dieser Bankausgang ist einer Lieferantenrechnung zugeordnet.</p>}
      {allocation?<section ref={allocation.id===historyId?focusAllocation:undefined} aria-label="Gebuchte Sammelrückzahlung" className="space-y-3 rounded-lg border p-4"><h3 tabIndex={-1} className="text-base font-semibold">Gemeinsam erfasste Rückzahlung</h3><p className="text-sm">{formatReportMoney(allocation.totalAmount)} auf {allocation.rows.length} Stornobelege verteilt.</p><ul className="space-y-2">{allocation.rows.map(row=><li key={row.refundId} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="min-w-0 break-words">{invoiceLink(allocation.id, row)} · {row.customerName}</span><strong className="tabular-nums">{formatReportMoney(row.amount)}</strong></li>)}</ul>{correctingAllocation?<><BankAllocationAction organizationId={organizationId} entry={data.entry} allocation={allocation} onBusyChange={setReceiptBusy} onDirtyChange={setCreationDirty} onSaved={result=>{setData(result.data);setCorrectingAllocation(false);setNotice(result.replayed?"Die gemeinsame Korrektur war bereits gespeichert. Keine zweite Korrektur erfasst.":"Gesamte Verteilung korrigiert. Alle betroffenen Guthaben sind wieder entsprechend offen. Die bisherigen Nachweise bleiben erhalten.");}}/><Button variant="ghost" disabled={locked} onClick={()=>setCorrectingAllocation(false)}>Korrektur verwerfen</Button></>:<Button variant="outline" disabled={locked} onClick={()=>setCorrectingAllocation(true)}>Verteilung korrigieren</Button>}</section>:null}
      {scopedReceipt ? null : current ? <section className="space-y-3" aria-label="Aktuelle Zuordnung"><h3 className="text-base font-semibold">{refundMode?'Verknüpfte Rückzahlung':'Verknüpfter Zahlungseingang'}</h3><div className="space-y-2 rounded-lg border p-4"><p className="break-words font-medium">{current.invoiceNumber} · {current.customerName}</p><p className="break-words text-sm">Belegbezug: {current.paymentReference}</p>{current.reviewedPaymentDate && <DateComparison bankDate={data.entry.bookingDate} paymentDate={current.reviewedPaymentDate} />}<p className="text-xs text-muted-foreground">{refundMode?'Bereits erfasste Rückzahlung. Der offene Erstattungsbetrag ändert sich durch diese Verbindung nicht.':'Bereits erfasste Zahlung. Keine zusätzliche Buchung durch diese Verbindung.'}</p></div></section> : creatingAny || allocation || activeReceiptGroups.length > 0 ? null : data.canLink ? <section className="space-y-4" aria-label={refundMode?"Vorhandene Rückzahlung auswählen":"Vorhandenen Zahlungseingang auswählen"}><h3 className="text-base font-semibold">{refundMode?'Passende vorhandene Rückzahlung auswählen':'Passende vorhandene Zahlung auswählen'}</h3><p className="text-sm leading-relaxed text-muted-foreground">{refundMode?'Nur nicht korrigierte Rückzahlungen per Überweisung mit exakt gleichem Betrag und Buchungsdatum.':data.nearDateEnabled?'Mit der genauen Rechnungsnummer lassen sich auch gleich hohe Überweisungen mit bis zu sieben Kalendertagen Datumsabstand prüfen.':'Nur nicht korrigierte Überweisungen mit exakt gleichem Betrag und Buchungsdatum.'} Ein gleicher Betrag allein beweist keine Zugehörigkeit. Kunde, Belegbezug und Bankoriginal selbst prüfen; nichts wird automatisch ausgewählt.</p><div className="flex flex-col gap-2 dialog-sm:flex-row"><label className="min-w-0 flex-1 space-y-2 text-sm">Genaue Rechnungsnummer · optional<Input value={filter} disabled={locked} maxLength={128} onChange={event => setFilter(event.target.value)} /></label><Button variant="outline" className="dialog-sm:self-end" disabled={locked} onClick={() => void load(filter.trim() || undefined)}>Kandidaten prüfen</Button></div>
        {data.candidatesTruncated ? <p className="rounded-lg border p-3 text-sm">Mehr als 50 mögliche {refundMode?'Rückzahlungen':'Eingänge'}. Die Liste ist begrenzt; bitte mit der genauen Rechnungsnummer eingrenzen.</p> : null}
        {data.candidates.length ? <fieldset className="space-y-2"><legend className="sr-only">{refundMode?'Rückzahlung wählen':'Zahlungseingang wählen'}</legend>{data.candidates.map(candidate => <label key={candidate.paymentId} className="flex min-w-0 cursor-pointer items-start gap-3 rounded-lg border p-3"><input type="radio" name="bank-payment-candidate" className="mt-1 h-4 w-4 shrink-0" disabled={locked} checked={selected === candidate.paymentId} onChange={() => { setSelected(candidate.paymentId); setConfirmed(false); }} /><span className="min-w-0 space-y-1"><span className="block break-words text-sm font-medium">{candidate.invoiceNumber} · {candidate.customerName}</span><span className="block break-words text-sm">{candidate.paymentReference} · {formatReportMoney(candidate.amount)}</span><span className="block break-words text-xs text-muted-foreground">{candidate.paymentDate !== data.entry.bookingDate ? "Abweichendes Zahlungsdatum" : "Zahlungsdatum"} · {displayDate(candidate.paymentDate)}</span></span></label>)}</fieldset> : <p className="rounded-lg border p-3 text-sm">{refundMode?'Keine passende, noch unverknüpfte Rückzahlung gefunden. Vorhandene Einzelrückzahlungen müssen Betrag und Buchungsdatum dieser Buchung genau entsprechen. Mehrere bereits erfasste Rückzahlungen lassen sich hier noch nicht gemeinsam zuordnen.':'Kein passender, noch unverknüpfter Zahlungseingang gefunden.'}</p>}
      </section> : <p className="rounded-lg border p-3 text-sm">{data.linkLimitReached ? 'Die Grenze von 100 Zuordnungen pro Bankbuchung ist erreicht. Eine bestehende aktive Verbindung bleibt aufhebbar.' : refundMode&&(data.allocations?.length??0)>=50?'Die Grenze von 50 Sammelverteilungen für diese Bankbuchung ist erreicht. Vorhandene Verteilungen bleiben nachvollziehbar und gemeinsam korrigierbar.':refundMode?data.enabled===false?'Neue Rückzahlungs-Zuordnungen sind in diesem Testbetrieb deaktiviert. Bestehende Verbindungen können weiterhin geprüft und aufgehoben werden.':'Nur negative EUR-Buchungen für bereits erfasste Kunden-Rückzahlungen werden unterstützt.':'Nur positive EUR-Buchungen für Kunden-Überweisungen werden unterstützt. Lieferantenzahlungen sind hier nicht unterstützt.'}</p>}
      {!scopedReceipt && !creatingAny && (current || data.canLink && data.candidates.length) ? <section className="space-y-4">{reviewedDate && <DateComparison bankDate={data.entry.bookingDate} paymentDate={reviewedDate} />}<label className="block space-y-2 text-sm">{current ? 'Grund für das Aufheben' : 'Prüfvermerk zur Zuordnung'}<Input value={reason} disabled={locked} maxLength={1000} onChange={event => setReason(event.target.value)} /></label><p className="text-xs text-muted-foreground">Mindestens fünf Zeichen. Die Begründung bleibt in der Historie erhalten.</p><label className="flex items-start gap-2 text-sm leading-relaxed"><input className="mt-1 h-4 w-4 !min-h-0 !min-w-0 shrink-0" type="checkbox" checked={confirmed} disabled={locked} onChange={event => setConfirmed(event.target.checked)} />{current ? refundMode?'Nur diese Verknüpfung aufheben. Die Rückzahlung und das offene Kundenguthaben bleiben unverändert.':'Nur diese Verknüpfung aufheben. Der Zahlungseingang und der Rechnungsrestbetrag bleiben unverändert.' : refundMode?'Bankoriginal, Kunde und vorhandene Rückzahlung geprüft. Diese Rückzahlung verbinden, keine zweite Rückzahlung erfassen.':reviewedDate?'Bankoriginal und Belegbezug geprüft. Beide Daten gehören zum selben Zahlungseingang.':'Bankoriginal und vorhandenen Zahlungseingang geprüft. Diesen Eingang verbinden, keine zweite Zahlung erfassen.'}</label><Button className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={locked || !confirmed || reason.trim().length < 5 || (!current && !selected)} onClick={() => store()}>{current ? 'Zuordnung begründet aufheben' : refundMode?'Vorhandene Rückzahlung verknüpfen':'Vorhandene Zahlung verknüpfen'}</Button></section> : null}
      {scopedReceipt ? null : reviewingAllocation?<BankAllocationPanel receiptMode={!refundMode} remainingBankAmount={data.receiptRemainingAmount} key={allocationSource?.id??"new"} initialAllocations={allocationSource?.rows.map(row=>({invoiceNumber:row.invoiceNumber,amount:row.amount}))} organizationId={organizationId} entry={data.entry} onBusyChange={setReceiptBusy} onDirtyChange={setCreationDirty} onCancel={()=>{setReviewingAllocation(false);setAllocationSource(null);}} onSaved={result=>{setData(result.data);setReviewingAllocation(false);setAllocationSource(null);setNotice(refundMode?(result.replayed?"Dieser Sammelvorgang war bereits gespeichert. Keine weiteren Rückzahlungen angelegt.":"Sammelrückzahlung vollständig erfasst und mit der Bankbuchung verbunden. Die Guthaben aller ausgewählten Belege wurden aktualisiert."):(result.replayed?"Die Sammelbuchung war bereits gespeichert.":result.data.receiptRemainingAmount && result.data.receiptRemainingAmount!=="0.00" ? "Teilbetrag gebucht. Der übrige Bankbetrag kann weiter zugeordnet werden." : "Zuordnung gebucht. Die offenen Beträge der Rechnungen wurden aktualisiert."));}}/>:creatingReceipt ? <BankReceiptCreatePanel refundMode={refundMode} onDirtyChange={setCreationDirty} organizationId={organizationId} entry={data.entry} onBusyChange={setReceiptBusy} onCancel={() => setCreatingReceipt(false)} onCreated={result => { setData(result.data); setReceiptBusy(false); setCreatingReceipt(false); setSelected(''); setConfirmed(false); setReason(''); setNotice(refundMode?`${result.replayed?'Vorgang bereits gespeichert – keine weitere Rückzahlung angelegt.':'Neue Rückzahlung einmal erfasst und verknüpft.'} Noch zur Erstattung offen: ${formatReportMoney(result.payment.refunds!.outstandingAmount)}.`:`${result.replayed ? 'Vorgang bereits gespeichert – keine weitere Zahlung angelegt.' : 'Neuen Eingang einmal erfasst und verknüpft.'} Aktueller Rechnungsrestbetrag: ${formatReportMoney(result.payment.balanceAmount)}. Der fakturierte Umsatz bleibt unverändert.`); }} /> : (refundMode?data.canCreateRefund:data.canCreateReceipt) ? <section className="space-y-3 rounded-lg border p-4"><h3 className="text-sm font-semibold">{refundMode?'Diese Rückzahlung ist noch nicht erfasst?':'Dieser Eingang ist noch nicht erfasst?'}</h3><p className="text-sm text-muted-foreground">{refundMode?'Zuerst vorhandene Rückzahlungen prüfen. Nur für einen tatsächlich noch nicht erfassten Ausgang den Stornobeleg auswählen und das offene Guthaben bestätigen.':'Erst vorhandene Zahlungen prüfen. Nur für einen tatsächlich neuen Eingang eine Rechnung auswählen und den Restbetrag bestätigen.'}</p><Button variant="outline" className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={locked} onClick={() => { setCreatingReceipt(true); setSelected(''); setConfirmed(false); setReason(''); setNotice(''); }}>{refundMode?'Neue Rückzahlung aus Bankbuchung':'Neue Zahlung aus Bankbuchung'}</Button></section> : (refundMode?data.originRefundId:data.originReceiptId) && !current ? <p className="rounded-lg border p-3 text-sm">{refundMode?'Aus dieser Buchung wurde bereits eine Rückzahlung erfasst. Aufheben der Verbindung löscht diese Rückzahlung nicht. Vorhandenen Eintrag erneut verbinden oder seine Erfassung gesondert korrigieren.':'Aus dieser Buchung wurde bereits ein Eingang erfasst. Eine aufgehobene Verbindung löscht die Zahlung nicht. Vorhandenen Eingang erneut verknüpfen oder seine Erfassung gesondert korrigieren.'}</p> : null}
      {refundMode&&!creatingAny&&data.canReviewAllocation?<section className="space-y-3 rounded-lg border p-4"><h3 className="text-sm font-semibold">Ein Ausgang für mehrere Stornobelege?</h3><p className="text-sm text-muted-foreground">Teilbeträge und Guthaben desselben Kunden gemeinsam prüfen. Erst prüfen; anschließend lässt sich die gesamte Verteilung im freigeschalteten Testbetrieb gemeinsam erfassen.</p><Button variant="outline" className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={locked} onClick={()=>startAllocation()}>Sammelrückzahlung prüfen</Button></section>:null}
      {!scopedReceipt && !refundMode && !creatingAny && data.canReviewReceiptAllocation ? <section className="space-y-3 rounded-lg border p-4">
        <h3 className="text-sm font-semibold">{activeReceiptGroups.length ? 'Rest der Überweisung zuordnen' : 'Eine Überweisung für mehrere Rechnungen?'}</h3>
        <p className="text-sm text-muted-foreground">Teilbeträge für Rechnungen desselben Kunden prüfen.</p>
        <Button variant="outline" className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={locked} onClick={() => startAllocation()}>{activeReceiptGroups.length ? 'Restbetrag prüfen' : 'Sammelzahlung prüfen'}</Button>
      </section> : null}
      {!scopedReceipt && activeReceiptGroups.length > 0 && data.receiptRemainingAmount !== undefined && <p className="rounded-lg border bg-muted/30 p-3 text-sm">Noch verfügbar aus dieser Bankbuchung <strong className="tabular-nums">{formatReportMoney(data.receiptRemainingAmount)}</strong></p>}
      {activeReceiptGroups.map(receiptAllocation => {
        const partial = receiptAllocation.totalAmount !== data.entry.amount;
        const title = partial ? 'Gebuchte Teilzuordnung' : 'Gebuchte Sammelzahlung';
        return <section key={receiptAllocation.id} ref={receiptAllocation.id===historyId?focusAllocation:undefined} aria-label={title} className="space-y-3 rounded-lg border p-4">
        <h3 tabIndex={-1} className="text-base font-semibold">{title}</h3>
        <p className="text-sm">{formatReportMoney(receiptAllocation.totalAmount)} auf {receiptAllocation.rows.length === 1 ? 'eine Rechnung' : `${receiptAllocation.rows.length} Rechnungen`} verteilt.</p>
        <ul className="divide-y">{receiptAllocation.rows.map(row => <li key={row.paymentId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span className="min-w-0 [overflow-wrap:anywhere]">{invoiceLink(receiptAllocation.id, row)} · {row.customerName}{row.paymentId===selectedPaymentId && <span className="block text-xs font-medium text-primary">Ausgewählter Teilbetrag</span>}</span><strong className="tabular-nums">{formatReportMoney(row.amount)}</strong>
        </li>)}</ul>
        {correctingReceiptId===receiptAllocation.id ? <>
          <BankAllocationAction receiptMode organizationId={organizationId} entry={data.entry} allocation={receiptAllocation} onBusyChange={setReceiptBusy} onDirtyChange={setCreationDirty}
            onSaved={result => { setData(result.data); setCorrectingReceiptId(null); setNotice(result.replayed ? 'Die Aufhebung war bereits gespeichert.' : partial ? 'Teilzuordnung aufgehoben. Der Betrag ist im Bankabgleich wieder verfügbar.' : 'Sammelzahlung aufgehoben. Die entsprechenden Rechnungsbeträge sind wieder offen.'); }}/>
          <Button variant="ghost" disabled={locked} onClick={() => setCorrectingReceiptId(null)}>Korrektur verwerfen</Button>
        </> : <Button variant="outline" disabled={locked||creatingAny} onClick={() => setCorrectingReceiptId(receiptAllocation.id)}>{partial?'Teilzuordnung korrigieren':'Sammelzahlung korrigieren'}</Button>}
      </section>;
      })}
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-semibold">Nachvollziehbare Historie</h3><Button variant="ghost" disabled={locked||creatingAny} onClick={()=>void load()}>Stand neu laden</Button></div>
      {visibleReceiptAllocations.length > 0 && <section aria-label="Historie der Sammelzahlungen" className="space-y-2">
        {[...visibleReceiptAllocations].reverse().map(group => <details key={group.id} ref={group.id===historyId&&group.reversed?focusAllocation:undefined} className="rounded-lg border p-3 text-sm">
          <summary className="cursor-pointer font-medium">{group.totalAmount === data.entry.amount ? 'Sammelzahlung' : 'Teilzuordnung'} {group.reversed ? 'aufgehoben' : 'gebucht'} · {formatReportMoney(group.totalAmount)}</summary>
          <div className="mt-3 space-y-2 [overflow-wrap:anywhere]">
            <p>{group.reason} · {new Date(group.createdAt).toLocaleString('de-DE')} · {group.recordedBy}</p>
            <ul className="divide-y">{group.rows.map(row => <li key={row.paymentId} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="min-w-0">{invoiceLink(group.id, row)}{group.id===historyId&&group.reversed&&row.paymentId===selectedPaymentId && <span className="block text-xs font-medium text-primary">Ausgewählter Teilbetrag</span>}</span>
              <strong className="tabular-nums">{formatReportMoney(row.amount)}</strong>
            </li>)}</ul>
            {group.reversal && <p>Aufhebung · {group.reversal.reason} · {new Date(group.reversal.createdAt).toLocaleString('de-DE')} · {group.reversal.recordedBy}</p>}
          </div>
        </details>)}
      </section>}
      {data.allocations?.length?<section aria-label="Historie der Sammelrückzahlungen" className="space-y-3">
        <h4 className="text-sm font-medium text-muted-foreground">Sammelrückzahlungen</h4>
        {[...data.allocations].reverse().map(group=><article key={group.id} className="space-y-3 rounded-lg border p-4">
          <details ref={group.id === historyId && group.id !== allocation?.id ? focusAllocation : undefined}>
            <summary className="cursor-pointer text-sm"><span className="ml-1 font-semibold">{group.reversed?'Gemeinsam korrigiert':'Gemeinsam erfasst'} · {formatReportMoney(group.totalAmount)}</span><span className="mt-1 block pl-5 text-xs text-muted-foreground">{new Date(group.createdAt).toLocaleString('de-DE')} · {group.rows.length} Belege</span></summary>
            <div className="mt-4 space-y-3">
              <p className="break-words text-sm">{group.reason}</p>
              <ul className="space-y-1 text-sm">{group.rows.map(row=><li key={row.refundId} className="flex flex-wrap items-center justify-between gap-2"><span className="min-w-0 break-words">{invoiceLink(group.id, row)}</span><strong className="tabular-nums">{formatReportMoney(row.amount)}</strong></li>)}</ul>
              {group.reversal?<p className="break-words text-sm">Korrekturgrund: {group.reversal.reason}</p>:null}
              <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Nachweis und Bearbeiter</summary><p className="mt-2 break-all">{new Date(group.createdAt).toLocaleString('de-DE')} · {group.recordedBy} · {group.id}</p>{group.reversal?<p className="mt-2 break-all">Korrektur: {new Date(group.reversal.createdAt).toLocaleString('de-DE')} · {group.reversal.recordedBy} · {group.reversal.id}</p>:null}</details>
            </div>
          </details>
          {group.reversed&&data.canReviewAllocation?<Button variant="outline" className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto" disabled={locked||creatingAny} onClick={()=>startAllocation(group)}>Verteilung als Vorlage übernehmen</Button>:null}
        </article>)}
      </section>:null}
      {!scopedReceipt && (data.events.length>0 || (!data.allocations?.length&&!visibleReceiptAllocations.length))?<section className="space-y-3" aria-label="Zuordnungshistorie">
        {data.events.length?<><h4 className="text-sm font-medium text-muted-foreground">Einzelzuordnungen</h4><ol className="space-y-2">{[...data.events].reverse().map(event=><li key={event.id} className="space-y-2 rounded-lg border p-3"><p className="break-words text-sm font-medium">{event.kind==='LINK'?refundMode?'Rückzahlung verknüpft':'Zahlung verknüpft':'Verknüpfung aufgehoben'} · {event.invoiceNumber}</p><p className="break-words text-sm">{event.reason}</p>{event.reviewedPaymentDate && <DateComparison bankDate={data.entry.bookingDate} paymentDate={event.reviewedPaymentDate} />}<details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Bearbeiter und Zeitpunkt</summary><div className="mt-2 space-y-1 break-all"><p>{new Date(event.createdAt).toLocaleString('de-DE')}</p><p>Bearbeiter: {event.recordedBy}</p><p>Vorgang: {event.id}</p><p>Zahlung: {event.paymentId}</p></div></details></li>)}</ol></>:<p className="text-sm text-muted-foreground">Noch keine Zuordnung vorhanden.</p>}
      </section>:null}
    </>}
  </DocumentDialog>;
}
