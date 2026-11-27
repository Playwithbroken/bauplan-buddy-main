import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { documentAdjustmentLabel } from '@/domain/documentAdjustment';
import { useAuth } from '@/contexts/AuthContext';
import { customerOrderConfirmationApi as api, customerConfirmationError, type CustomerConfirmation, type ConfirmationAddress, type OrderBillingProgressResponse } from '@/services/api/customerOrderConfirmationApi';
import { calculateAdvanceOrderInvoice, calculateFinalOrderInvoice, type ExistingOrderBillingInvoice } from '../../../backend/common/src/orderBillingSchedule';
import { allocateAdvanceReceipt } from '../../../backend/common/src/advanceReceiptAllocation';
import type { Project } from '@/services/api/projects.api';
import { Button } from '@/components/ui/button';
import PdfLetterheadToggle from '@/components/settings/PdfLetterheadToggle';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { Input } from '@/components/ui/input';
import { emptySameDayAdvanceEvidence, SameDayAdvanceEvidenceFields } from '@/components/invoice/SameDayAdvanceEvidenceFields';
import { parseSameDayAdvanceEvidence, sameDayAdvanceEvidenceInOrder } from '../../../backend/common/src/sameDayAdvanceEvidence';
import { Badge } from '@/components/ui/badge';
import { documentAmount } from './documentAmount';
import { OrderAdvanceReceiptPreview } from './OrderAdvanceReceiptPreview';

import { parseDocumentTemplate, type DocumentTemplate, type DocumentPaper } from '@/domain/documentTemplates';
import DocumentTemplateOverrideEditor from '@/components/settings/DocumentTemplateOverrideEditor';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const money = (value: string) => `${documentAmount(value)} €`;
const labels = { DRAFT: 'Entwurf', CONFIRMED: 'Freigegeben', INVOICED: 'Zur Rechnung übernommen' };
const advancePaymentLabels = { OPEN: 'Offen', PARTIAL: 'Teilweise bezahlt', PAID: 'Bezahlt', REVIEW: 'Zahlung prüfen', CANCELLED: 'Storniert' };
type FilterStatus = 'all' | CustomerConfirmation['status'];
type Listing = { key: string; records: CustomerConfirmation[]; nextCursor: string | null };
function issueDateLabel(value: string) {
  const date = value?.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(`${date}T00:00:00Z`)) || new Date(`${date}T00:00:00Z`).toISOString().slice(0, 10) !== date) return 'Nicht angegeben';
  return date.split('-').reverse().join('.');
}

export function CustomerOrderConfirmationBoard({ projects, onInvoiceCreated, active = true }: { projects: Project[]; onInvoiceCreated: () => void; active?: boolean }) {
  const { user, hasRole } = useAuth(); const allowed = hasRole(['ADMIN', 'MANAGER']);
  const identity = `${user?.organizationId}:${user?.id}:${user?.role}:${allowed}`;
  const currentIdentity = useRef(identity); currentIdentity.current = identity;
  const requestVersion = useRef(0); const writing = useRef(false);
  const [listing, setListing] = useState<Listing | null>(null); const [selected, setSelected] = useState<CustomerConfirmation | null>(null);
  const [listFailure, setListFailure] = useState<string | null>(null);
  const listRequest = useRef<AbortController>();
  const billingRequest = useRef<AbortController>();
  const [loading, setLoading] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [unconfirmed, setUnconfirmed] = useState<Set<string>>(() => new Set());
  const needsCheck = Boolean(selected && unconfirmed.has(selected.id));
  const [checked, setChecked] = useState(false); const [projectId, setProjectId] = useState(''); const [issueDate, setIssueDate] = useState(today()); const [dueDate, setDueDate] = useState(today());
  const [evidence, setEvidence] = useState(''); const [reverseChecked, setReverseChecked] = useState(false); const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [paper, setPaper] = useState<DocumentPaper>('digital'); const [invoiceTemplate, setInvoiceTemplate] = useState<DocumentTemplate>();
  const [billingMode, setBillingMode] = useState<'FULL' | 'ADVANCE' | 'FINAL'>('FULL');
  const [advanceInputMode, setAdvanceInputMode] = useState<'PERCENTAGE' | 'FIXED_NET'>('PERCENTAGE');
  const [advancePercentage, setAdvancePercentage] = useState('30');
  const [advanceNetAmount, setAdvanceNetAmount] = useState('');
  const [advanceDescription, setAdvanceDescription] = useState('');
  const [serviceCompletedOn, setServiceCompletedOn] = useState('');
  const [sameDayEvidence, setSameDayEvidence] = useState(emptySameDayAdvanceEvidence);
  const [billingProgress, setBillingProgress] = useState<OrderBillingProgressResponse | null>(null);
  const [receiptReview, setReceiptReview] = useState<OrderBillingProgressResponse | null>(null);
  const [receiptRevision,setReceiptRevision] = useState(0);
  const receiveReceiptReview=useCallback((response:OrderBillingProgressResponse|null)=>{
    setReceiptReview(response);setSameDayEvidence(emptySameDayAdvanceEvidence);setChecked(false);
  },[]);
  const [billingProgressError, setBillingProgressError] = useState(false);
  const [billingKey, setBillingKey] = useState('');
  const [search, setSearch] = useState(''); const [status, setStatus] = useState<FilterStatus>('all');
  const query = search.trim();
  const listKey = JSON.stringify([identity, query, status]);
  const currentListKey = useRef(listKey); currentListKey.current = listKey;
  const loaded = listing?.key === listKey ? listing : null;
  const filteredRecords = loaded?.records.filter(record => status === 'all' || record.status === status) ?? [];
  const searchFailed = listFailure === listKey;
  const listPending = loading || (!loaded && !searchFailed);
  const openedDate = useRef('');
  const load = useCallback(async (cursor?: string) => {
    listRequest.current?.abort();
    const request = new AbortController();
    listRequest.current = request;
    const current = () => !request.signal.aborted && currentIdentity.current === identity && currentListKey.current === listKey;
    setListFailure(null); setLoading(true);
    if (!cursor) setListing(null);
    try {
      const page = await api.search({ search: query || undefined, status: status === 'all' ? undefined : status, cursor }, request.signal);
      if (!current()) return;
      setListing(previous => {
        const earlier = cursor && previous?.key === listKey ? previous.records : [];
        const seen = new Set(earlier.map(row => row.id));
        return { key: listKey, records: [...earlier, ...page.data.filter(row => !seen.has(row.id))], nextCursor: page.nextCursor };
      });
    } catch {
      if (current()) setListFailure(listKey);
    } finally {
      if (current()) setLoading(false);
    }
  }, [identity, listKey, query, status]);
  const cancelRequests = useCallback(() => { requestVersion.current++; currentIdentity.current = ''; billingRequest.current?.abort(); }, []);
  useEffect(() => {
    currentIdentity.current = identity;
    setListing(null); setListFailure(null); setLoading(false); setSelected(null); setError(''); setNotice(''); setSearch(''); setStatus('all');
    setUnconfirmed(new Set());
    return cancelRequests;
  }, [identity, cancelRequests]);
  useEffect(() => {
    if (!allowed || !active) return;
    const timer = setTimeout(() => void load(), query ? 250 : 0);
    return () => { clearTimeout(timer); listRequest.current?.abort(); };
  }, [allowed, active, load, query]);
  const replaceRecord = (next: CustomerConfirmation) => {
    setListing(previous => previous?.key === listKey
      ? { ...previous, records: previous.records.map(row => row.id === next.id ? next : row) } : previous);
    setSelected(next);
  };
  const newBillingKey = () => `ab-bill-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const loadBillingProgress = useCallback(async (record: CustomerConfirmation) => {
    setReceiptReview(null);
    setReceiptRevision(value=>value+1);
    billingRequest.current?.abort();
    const request = new AbortController();
    billingRequest.current = request;
    const { signal } = request;
    if (record.status === 'DRAFT' || typeof api.billingProgress !== 'function') { setBillingProgress(null); setBillingProgressError(false); return; }
    try {
      const response = await api.billingProgress(record.id, signal);
      if (signal.aborted) return;
      setBillingProgress(response);
      setSameDayEvidence(emptySameDayAdvanceEvidence);
      setBillingProgressError(false);
      if (response.progress.billedAdvanceCount > 0 && response.progress.canCreateAdvance) {
        setBillingMode(prev => (prev === 'FULL' ? 'ADVANCE' : prev));
      } else if (response.progress.billedAdvanceCount > 0 && !response.progress.canCreateAdvance && response.progress.canCreateFinal) {
        setBillingMode('FINAL');
      }
    } catch {
      if (!signal.aborted) { setBillingProgress(null); setBillingProgressError(true); }
    }
  }, []);
  const open = (record: CustomerConfirmation) => {
    const date = today(); openedDate.current = date; setSelected(record); setInvoiceTemplate(undefined); setChecked(false); setReverseChecked(false); setEvidence('');
    setIssueDate(date); setDueDate(date); setProjectId(record.projectId || ''); setError(''); setNotice('');
    setBillingMode('FULL'); setAdvanceInputMode('PERCENTAGE'); setAdvancePercentage('30'); setAdvanceNetAmount(''); setAdvanceDescription('');
    setServiceCompletedOn('');
    setSameDayEvidence(emptySameDayAdvanceEvidence);
    setBillingProgress(null); setBillingProgressError(false); setBillingKey(newBillingKey());
    void loadBillingProgress(record);
  };
  const projectsForOrder = selected ? projects.filter(project => project.quoteId === selected.quoteId && project.customerId === selected.customerId && project.status !== 'cancelled' && (!selected.projectId || project.id === selected.projectId)) : [];
  const existingBillingEntries: ExistingOrderBillingInvoice[] = (billingProgress?.billingInvoices ?? []).map(row => ({
    id: row.invoiceId, number: row.invoiceNumber, status: row.invoiceStatus, billingType: row.billingType,
    currency: selected?.snapshot.currency ?? 'EUR', taxTreatment: selected?.snapshot.taxTreatment ?? 'STANDARD',
    taxRate: selected?.snapshot.taxRate ?? '19.00', subtotalAmount: row.subtotalAmount, taxAmount: row.taxAmount, totalAmount: row.totalAmount,
  }));
  const advancePreview = selected && billingMode === 'ADVANCE'
    ? calculateAdvanceOrderInvoice(selected.snapshot, existingBillingEntries, advanceInputMode === 'PERCENTAGE'
      ? { mode: 'PERCENTAGE', percentage: advancePercentage.trim().replace(',', '.') }
      : { mode: 'FIXED_NET', netAmount: advanceNetAmount.trim().replace(',', '.') })
    : null;
  const hasUnsettledAdvance = Boolean(billingProgress?.advancePayments?.some(row =>
    ['PARTIAL','OPEN'].includes(row.state) || Boolean(serviceCompletedOn && row.lastPaidOn && row.lastPaidOn > serviceCompletedOn)));
  const receivedPreview = receiptReview?.receiptPreview?.serviceCompletedOn === serviceCompletedOn ? receiptReview.receiptPreview : null;
  const savedRate=selected?.snapshot.taxRate??'';
  const allocationRate=savedRate.includes('.')?savedRate.padEnd(savedRate.indexOf('.')+3,'0'):`${savedRate}.00`;
  const receiptAllocations=new Map(receivedPreview?.advances.map(paid=>{
    const source=existingBillingEntries.find(row=>row.id===paid.invoiceId);
    return [paid.invoiceId,source?allocateAdvanceReceipt({net:String(source.subtotalAmount),tax:String(source.taxAmount),gross:String(source.totalAmount)},allocationRate,paid.receivedGross)?.received:null] as const;
  }));
  const receiptAfterInvoiceDate = receivedPreview?.advances.some(row => row.lastReceivedOn && row.lastReceivedOn > issueDate);
  const receiptReviewReady = Boolean(hasUnsettledAdvance && receivedPreview && ['READY','SAME_DAY_REVIEW'].includes(receivedPreview.state) && receiptReview?.advancePaymentReviewHash
    && !receiptAfterInvoiceDate
    && receivedPreview.advances.every(row=>receiptAllocations.get(row.invoiceId))
    && receiptReview.advancePayments?.every(row => ['PAID','PARTIAL','OPEN','CANCELLED'].includes(row.state)));
  const finalEntries = hasUnsettledAdvance && receiptReviewReady ? existingBillingEntries.flatMap(row => {
    const received = receiptAllocations.get(row.id);
    if(received?.gross === '0.00')return [];
    return [received ? { ...row, subtotalAmount: received.net, taxAmount: received.tax, totalAmount: received.gross } : row];
  }) : existingBillingEntries;
  const finalPreview = selected && billingMode === 'FINAL'
    ? calculateFinalOrderInvoice(selected.snapshot, finalEntries)
    : null;
  const relevantAdvancePayments = billingProgress?.advancePayments?.filter(row => row.state !== 'CANCELLED') ?? [];
  const finalHasAdvances = Boolean(billingProgress?.progress.billedAdvanceCount || relevantAdvancePayments.length);
  const needsSameDayEvidence = receiptReviewReady ? receivedPreview?.state === 'SAME_DAY_REVIEW' : Boolean(serviceCompletedOn && relevantAdvancePayments.some(row => row.lastPaidOn === serviceCompletedOn)
    && relevantAdvancePayments.every(row => row.state === 'PAID' && row.lastPaidOn && row.lastPaidOn <= serviceCompletedOn));
  const paymentReviewHash=receiptReviewReady?receiptReview?.advancePaymentReviewHash:billingProgress?.advancePaymentReviewHash;
  const sameDayProof = needsSameDayEvidence ? parseSameDayAdvanceEvidence(sameDayEvidence) : null;
  let finalPaymentProblem = '';
  if (finalHasAdvances) {
    if (!billingProgress?.advancePayments || relevantAdvancePayments.some(row => row.state === 'REVIEW')) finalPaymentProblem = 'order_billing_advance_payment_review';
    else if (receiptAfterInvoiceDate) finalPaymentProblem = 'order_billing_payment_after_invoice_date';
    else if (hasUnsettledAdvance && !receiptReviewReady) finalPaymentProblem = 'order_billing_advance_payment_open';
    else if (!serviceCompletedOn) finalPaymentProblem = 'order_billing_service_date_required';
    else if (serviceCompletedOn > issueDate || serviceCompletedOn > today()) finalPaymentProblem = 'order_billing_service_date_invalid';
    else if (!receiptReviewReady && relevantAdvancePayments.some(row => !row.lastPaidOn || row.lastPaidOn > serviceCompletedOn)) finalPaymentProblem = 'order_billing_advance_payment_date';
    else if (needsSameDayEvidence && !paymentReviewHash) finalPaymentProblem = 'order_billing_same_day_review_stale';
    else if (needsSameDayEvidence && !sameDayProof) finalPaymentProblem = 'order_billing_same_day_evidence_required';
    else if (sameDayProof && !sameDayAdvanceEvidenceInOrder(serviceCompletedOn, sameDayProof)) finalPaymentProblem = 'order_billing_same_day_evidence_time';
  }
  const billingModeValid = billingMode === 'FULL'
    ? (!billingProgress || billingProgress.progress.canCreateFull)
    : billingMode === 'ADVANCE'
      ? Boolean(advancePreview?.ok && (!billingProgress || billingProgress.progress.canCreateAdvance))
      : Boolean(finalPreview?.ok && !finalPaymentProblem && billingProgress?.progress.canCreateFinal);
  const canInvoice = selected?.status === 'CONFIRMED' && checked && billingModeValid && projectsForOrder.some(project => project.id === projectId) && Boolean(issueDate && dueDate && dueDate >= issueDate)
    && (selected.snapshot.taxTreatment !== 'REVERSE_CHARGE_13B' || reverseChecked && evidence.trim().length >= 3) && (!invoiceTemplate || Boolean(parseDocumentTemplate(invoiceTemplate)));
  // Reading disclosures, resizing and changing print preferences are not unsaved business input.
  const detailDirty = Boolean(selected && (selected.status === 'DRAFT' && checked || selected.status === 'CONFIRMED' && (checked || reverseChecked || evidence || invoiceTemplate
    || billingMode !== 'FULL' || advanceNetAmount.trim() !== '' || advanceDescription.trim() !== '' || serviceCompletedOn
    || projectId !== (selected.projectId || '') || issueDate !== openedDate.current || dueDate !== openedDate.current)));
  const write = async (invoice: boolean) => {
    if (!selected || !allowed || !checked || writing.current || loading || needsCheck || (invoice ? !canInvoice : selected.status !== 'DRAFT')) return;
    const startedFor = identity; writing.current = true; setBusy(true); setError(''); setNotice('');
    try {
      if (!invoice) {
        const next = await api.confirm(selected.id, selected.version);
        if (currentIdentity.current !== startedFor) return;
        replaceRecord(next); setChecked(false);
        setNotice(`${next.number} wurde freigegeben. Kein E-Mail-Versand.`);
        void loadBillingProgress(next);
      } else if (billingMode === 'ADVANCE') {
        const created = await api.createAdvanceInvoice(selected.id, {
          documentTemplate: invoiceTemplate, expectedVersion: selected.version, projectId, issueDate, dueDate,
          taxTreatment: selected.snapshot.taxTreatment,
          ...(selected.snapshot.taxTreatment === 'REVERSE_CHARGE_13B' ? { taxEvidence: evidence.trim(), reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' as const } : {}),
          mode: advanceInputMode,
          ...(advanceInputMode === 'PERCENTAGE' ? { percentage: advancePercentage.trim().replace(',', '.') } : { netAmount: advanceNetAmount.trim().replace(',', '.') }),
          ...(advanceDescription.trim() ? { description: advanceDescription.trim() } : {}),
          idempotencyKey: billingKey || newBillingKey(),
          confirmation: 'CREATE_ADVANCE_ORDER_INVOICE',
        });
        if (currentIdentity.current !== startedFor) return;
        setChecked(false); setBillingKey(newBillingKey());
        setNotice(`${created.invoiceNumber} (Abschlagsrechnung) wurde als Entwurf zentral erstellt. Kein E-Mail-Versand.`);
        void loadBillingProgress(selected);
        onInvoiceCreated();
      } else if (billingMode === 'FINAL') {
        const result = await api.createFinalInvoice(selected.id, {
          documentTemplate: invoiceTemplate, expectedVersion: selected.version, projectId, issueDate, dueDate,
          ...(finalHasAdvances ? { serviceCompletedOn } : {}),
          ...(hasUnsettledAdvance && receiptReviewReady ? { transferAdvanceBalances: 'TRANSFER_UNPAID_ADVANCE_BALANCES' as const, paymentReviewHash: receiptReview!.advancePaymentReviewHash } : {}),
          ...(sameDayProof ? { sameDayEvidence: sameDayProof, sameDayReviewHash: paymentReviewHash } : {}),
          taxTreatment: selected.snapshot.taxTreatment,
          ...(selected.snapshot.taxTreatment === 'REVERSE_CHARGE_13B' ? { taxEvidence: evidence.trim(), reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' as const } : {}),
          idempotencyKey: billingKey || newBillingKey(),
          confirmation: 'CREATE_FINAL_ORDER_INVOICE',
        });
        if (currentIdentity.current !== startedFor) return;
        if (result.orderConfirmation) replaceRecord(result.orderConfirmation);
        setChecked(false); setBillingKey(newBillingKey());
        setNotice(`${result.data.invoiceNumber} (Schlussrechnung) wurde als Entwurf zentral erstellt. Kein E-Mail-Versand.`);
        void loadBillingProgress(result.orderConfirmation ?? selected);
        onInvoiceCreated();
      } else {
        const next = await api.invoice(selected.id, { documentTemplate: invoiceTemplate, expectedVersion: selected.version, projectId, issueDate, dueDate, taxTreatment: selected.snapshot.taxTreatment,
          ...(selected.snapshot.taxTreatment === 'REVERSE_CHARGE_13B' ? { taxEvidence: evidence.trim(), reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B' as const } : {}), confirmation: 'CREATE_FULL_ORDER_INVOICE' });
        if (currentIdentity.current !== startedFor) return;
        replaceRecord(next); setChecked(false);
        setNotice(`${next.invoice?.number || 'Rechnung'} wurde als Entwurf zentral erstellt. Kein E-Mail-Versand.`);
        onInvoiceCreated();
      }
    } catch (cause) { if (currentIdentity.current === startedFor) { setChecked(false); setUnconfirmed(previous => new Set(previous).add(selected.id)); setError(customerConfirmationError(cause)); } }
    finally { writing.current = false; setBusy(false); }
  };
  const checkSaved = async () => {
    if (!selected || !allowed || !needsCheck || writing.current || loading) return;
    const startedFor = identity; const version = ++requestVersion.current; const source = selected;
    writing.current = true; setBusy(true); setError(''); setNotice('');
    try {
      const next = (await api.list(source.quoteId)).find(row => row.id === source.id);
      if (currentIdentity.current !== startedFor || requestVersion.current !== version) return;
      if (!next) { setError('Der gespeicherte Beleg konnte nicht gefunden werden. Bitte den Stand erneut prüfen. Die Übernahme bleibt gesperrt.'); return; }
      replaceRecord(next); setChecked(false); setReverseChecked(false);
      setUnconfirmed(previous => { const remaining = new Set(previous); remaining.delete(source.id); return remaining; });
      setNotice(next.invoice ? `${next.invoice.number} ist bereits zentral gespeichert. Bitte diese Rechnung verwenden. Kein E-Mail-Versand.`
        : next.status === 'CONFIRMED' && source.status === 'DRAFT' ? `${next.number} ist bereits freigegeben. Es wurde keine Rechnung erstellt.`
          : 'Gespeicherter Stand geladen. Bitte vor einer erneuten Übernahme nochmals prüfen und bestätigen.');
      if (next.invoice && !source.invoice) onInvoiceCreated();
    } catch { if (currentIdentity.current === startedFor && requestVersion.current === version) setError('Der gespeicherte Stand konnte nicht geladen werden. Bitte erneut prüfen. Die Übernahme bleibt gesperrt.'); }
    finally { writing.current = false; setBusy(false); }
  };
  const download = async (record: CustomerConfirmation) => {
    if (writing.current || !allowed) return; const startedFor = identity; writing.current = true; setBusy(true); setError('');
    try {
      const blob = await api.pdf(record.id, orientation, paper); if (currentIdentity.current !== startedFor) return;
      const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `${record.number}-${orientation}.pdf`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (cause) { if (currentIdentity.current === startedFor) setError(customerConfirmationError(cause)); }
    finally { writing.current = false; setBusy(false); }
  };
  if (!allowed) return null;
  return <section aria-label="Kunden-Auftragsbestätigungen" className="min-w-0 space-y-5"><header className="flex min-w-0 flex-wrap items-start justify-between gap-3"><div className="min-w-0 flex-1 basis-80"><h2 className="text-lg font-semibold">Kunden-Auftragsbestätigungen</h2><p className="mt-1 max-w-prose text-sm text-muted-foreground">Gespeicherten Beleg prüfen, freigeben und bei vollständig erbrachter Leistung zur Rechnung weiterführen.</p></div><Button type="button" className="h-auto min-h-11 max-w-full whitespace-normal" variant="outline" disabled={loading || busy || Boolean(selected)} onClick={() => { setError(''); void load(); }}><RefreshCw aria-hidden="true" />Auftragsbestätigungen aktualisieren</Button></header>
    <details className="min-w-0 rounded-lg border bg-card px-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Hinweise zum Belegablauf</summary><div className="pb-4">
    <p className="text-sm text-muted-foreground">Angebot → geprüfte Auftragsbestätigung → vollständiger Rechnungsentwurf. Teil- und Abschlagsabrechnung sowie AB-E-Mail-Versand sind hier noch nicht verfügbar.</p>
    <p className="mt-2 text-xs text-muted-foreground">Die Suche prüft den zentralen Firmenbestand. Weitere Treffer werden bei Bedarf geladen.</p></div></details>
    <fieldset disabled={Boolean(selected)} aria-label="Auftragsbestätigungen filtern" className="grid min-w-0 gap-3 rounded-lg border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(10rem,14rem)_auto] sm:items-end">
      <label className="min-w-0 space-y-2 text-sm font-medium">Auftragsbestätigungen durchsuchen<span className="relative block"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Auftragsbestätigungen durchsuchen" className="h-11 !pl-9" placeholder="Nummer, Kunde, Angebot oder Kundenreferenz" maxLength={160} value={search} onChange={event => setSearch(event.target.value)} /></span></label>
      <label className="min-w-0 space-y-2 text-sm font-medium">Belegstatus<select aria-label="Auftragsbestätigungsstatus filtern" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3 text-sm font-normal" value={status} onChange={event => setStatus(event.target.value as FilterStatus)}><option value="all">Alle Status</option>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      {search || status !== 'all' ? <Button type="button" variant="ghost" className="h-auto min-h-11 whitespace-normal" onClick={() => { setSearch(''); setStatus('all'); }}>Auftragsbestätigungsfilter zurücksetzen</Button> : null}
    </fieldset>
    {listPending ? <p role="status">Auftragsbestätigungen werden geladen…</p> : null}
    {searchFailed ? <p role="alert" className="text-destructive">Auftragsbestätigungen konnten nicht geladen werden. Bitte erneut versuchen.</p> : null}
    {error ? <p role="alert" className="text-destructive">{error}</p> : null}{notice ? <p role="status">{notice}</p> : null}
    {!listPending && loaded && !searchFailed ? <p role="status" className="text-sm text-muted-foreground">
      {filteredRecords.length} {filteredRecords.length === 1 ? 'Auftragsbestätigung' : 'Auftragsbestätigungen'} angezeigt{loaded.nextCursor ? ' · weitere Treffer verfügbar' : ''}
    </p> : null}
    {!listPending && loaded && !loaded.nextCursor && !searchFailed && !filteredRecords.length ? (query || status !== 'all'
      ? <p className="rounded-md border border-dashed p-6 text-sm text-muted-foreground">Keine Auftragsbestätigungen passen zu diesen Filtern.</p>
      : <p className="text-sm">Noch keine Auftragsbestätigung. Bei einem angenommenen zentralen Angebot „Auftragsbestätigung“ auswählen.</p>) : null}
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{filteredRecords.map(record => <Card key={record.id} role="article" aria-label={`Auftragsbestätigung ${record.number}`} className="dialog-container flex min-w-0 flex-col [overflow-wrap:anywhere]"><CardHeader className="gap-2 p-4 pb-3"><div className="flex min-w-0 flex-wrap items-start justify-between gap-2"><CardTitle className="min-w-0 text-base leading-snug">{record.number}</CardTitle><Badge variant="outline" className="max-w-full whitespace-normal">{labels[record.status] || 'Status nicht angegeben'}</Badge></div><p className="text-sm text-muted-foreground">{record.snapshot.customer.name}</p></CardHeader><CardContent className="flex flex-1 flex-col gap-4 p-4 pt-0 text-sm">
      <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-2"><div><dt className="text-xs text-muted-foreground">Projekt / Vorhaben</dt><dd className="mt-1">{record.snapshot.quote.projectName || 'Nicht angegeben'}</dd></div><div><dt className="text-xs text-muted-foreground">Belegdatum</dt><dd className="mt-1 tabular-nums">{issueDateLabel(record.snapshot.issueDate)}</dd></div><div><dt className="text-xs text-muted-foreground">Angebot</dt><dd className="mt-1">{record.snapshot.quote.number}</dd></div></dl>
      {record.snapshot.customerOrderNumber || record.snapshot.customerReference ? <details className="min-w-0 border-t"><summary className="min-h-11 cursor-pointer py-3 font-medium">Kundenreferenzen</summary><dl className="space-y-3 pb-2">{record.snapshot.customerOrderNumber ? <div><dt className="text-xs text-muted-foreground">Ihre Bestellnummer</dt><dd className="mt-1">{record.snapshot.customerOrderNumber}</dd></div> : null}{record.snapshot.customerReference ? <div><dt className="text-xs text-muted-foreground">Ihr Zeichen / Ansprechpartner</dt><dd className="mt-1">{record.snapshot.customerReference}</dd></div> : null}</dl></details> : null}
      {record.invoice ? <p>Verknüpfte Rechnung: <span className="font-medium">{record.invoice.number}</span></p> : null}
      <div className="mt-auto space-y-1"><p className="text-xs text-muted-foreground">Auftragsbetrag gesamt</p><p className="text-xl font-semibold tabular-nums">{money(record.snapshot.totalAmount)}</p></div>
      <div role="group" aria-label={`Aktionen für Auftragsbestätigung ${record.number}`} className="flex min-w-0 flex-wrap gap-2 border-t pt-3"><Button type="button" className="h-auto min-h-11 max-w-full whitespace-normal" disabled={busy || loading || Boolean(selected)} onClick={() => open(record)}>Prüfen / weiterführen</Button></div>
    </CardContent></Card>)}</div>
    {loaded?.nextCursor ? <Button type="button" variant="outline" disabled={listPending || busy || Boolean(selected)}
      onClick={() => void load(loaded.nextCursor ?? undefined)}>Weitere Auftragsbestätigungen laden</Button> : null}
    <DocumentDialog open={Boolean(selected)} busy={busy} dirty={detailDirty} onOpenChange={next => { if (!next && !writing.current) { billingRequest.current?.abort(); setSelected(null); } }}
      title={selected ? `${selected.number} – ${labels[selected.status]}` : 'Auftragsbestätigung'} className="max-w-5xl" cancelLabel="Schließen"
      description="Gespeicherten Belegstand prüfen. Freigabe und Rechnungsübernahme sind getrennte Schritte; es wird keine E-Mail versendet."
      footer={selected ? <>
        <Button type="button" variant="outline" disabled={busy || loading} onClick={() => void download(selected)}>PDF herunterladen</Button>
        {needsCheck ? <Button type="button" disabled={busy || loading} onClick={() => void checkSaved()}>Gespeicherten Stand prüfen</Button> : null}
        {selected.status === 'DRAFT' ? <Button type="button" disabled={busy || loading || needsCheck || !checked} onClick={() => void write(false)}>Auftragsbestätigung freigeben</Button> : null}
        {selected.status === 'CONFIRMED' ? <Button type="button" disabled={busy || loading || needsCheck || !canInvoice} onClick={() => void write(true)}>
          {billingMode === 'ADVANCE' ? 'Abschlagsrechnung erstellen' : billingMode === 'FINAL' ? 'Schlussrechnung erstellen' : 'Vollständigen Rechnungsentwurf erstellen'}
        </Button> : null}
      </> : null}>
      {selected ? <div className="min-w-0 space-y-6 [overflow-wrap:anywhere]">
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}{notice ? <p role="status" className="text-sm">{notice}</p> : null}
        {needsCheck ? <p className="text-sm">Der letzte Speicherversuch wurde nicht bestätigt. Die Änderung kann bereits gespeichert sein. Bitte zuerst den gespeicherten Stand prüfen.</p> : null}
        <section aria-label="Gespeicherte Belegdaten" className="min-w-0 space-y-4">
          <h3 className="text-base font-semibold">1. Beleg und Kunde</h3>
          <dl className="grid min-w-0 gap-4 rounded-lg border bg-muted/20 p-4 text-sm dialog-sm:grid-cols-2">
            <div><dt className="text-xs text-muted-foreground">Kunde</dt><dd className="mt-1 font-medium">{selected.snapshot.customer.name}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Projekt / Vorhaben</dt><dd className="mt-1">{selected.snapshot.quote.projectName || 'Nicht angegeben'}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Angebot</dt><dd className="mt-1">{selected.snapshot.quote.number}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Belegdatum</dt><dd className="mt-1">{issueDateLabel(selected.snapshot.issueDate)}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Liefer-/Leistungstermin</dt><dd className="mt-1">{issueDateLabel(selected.snapshot.deliveryDate ?? '')}</dd></div>
            <div><dt className="text-xs text-muted-foreground">Gespeicherte Version</dt><dd className="mt-1">{selected.version}</dd></div>
          </dl>
          {selected.snapshot.customerOrderNumber || selected.snapshot.customerReference ? <div className="min-w-0 space-y-2 rounded-lg border p-4 text-sm">{selected.snapshot.customerOrderNumber ? <p>Ihre Bestellnummer: {selected.snapshot.customerOrderNumber}</p> : null}{selected.snapshot.customerReference ? <p>Ihr Zeichen / Ansprechpartner: {selected.snapshot.customerReference}</p> : null}<p className="text-xs text-muted-foreground">Gespeicherte Kundenreferenzen – werden unverändert in die daraus erstellte Rechnung übernommen.</p></div> : null}
          <details className="min-w-0 rounded-lg border px-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Anschriften ansehen</summary><div className="grid min-w-0 gap-4 pb-4 dialog-sm:grid-cols-2"><Address title="Aussteller" data={selected.snapshot.issuer} /><Address title="Rechnungsadresse" data={{ name: selected.snapshot.customer.name, ...selected.snapshot.customer.address }} />{selected.snapshot.deliveryAddress ? <Address title="Abweichende Lieferadresse" data={selected.snapshot.deliveryAddress} /> : null}</div></details>
        </section>
        <section aria-label="Gespeicherte Positionen und Summen" className="min-w-0 space-y-4">
          <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2"><h3 className="text-base font-semibold">2. Positionen und Beträge</h3><p className="text-xs text-muted-foreground">{selected.snapshot.lines.length} Position(en) · gespeicherter Belegstand</p></div>
          <ol aria-label="Gespeicherte Auftragspositionen" className="min-w-0 divide-y rounded-lg border px-4">{selected.snapshot.lines.map(line => <li key={line.position} aria-label={`Position ${line.position}`} className="grid min-w-0 gap-4 py-4 dialog-md:grid-cols-[minmax(0,1fr)_16rem]">
            <div className="min-w-0 space-y-2"><p className="text-xs text-muted-foreground">Pos. {line.position}</p>{line.title ? <h4 className="font-semibold">{line.title}</h4> : null}<p className="whitespace-pre-wrap text-sm leading-relaxed">{line.description}</p></div>
            <dl className="grid min-w-0 grid-cols-2 content-start gap-3 text-sm"><div><dt className="text-xs text-muted-foreground">Menge</dt><dd className="mt-1 tabular-nums">{documentAmount(line.quantity, 0)}</dd></div><div><dt className="text-xs text-muted-foreground">Einheit</dt><dd className="mt-1">{line.unit}</dd></div><div><dt className="text-xs text-muted-foreground">Einzelpreis netto</dt><dd className="mt-1 tabular-nums">{money(line.unitPrice)}</dd></div><div><dt className="text-xs text-muted-foreground">Position netto</dt><dd className="mt-1 font-medium tabular-nums">{money(line.netAmount)}</dd></div></dl>
          </li>)}</ol>
          {selected.snapshot.documentAdjustment ? <div aria-label="Gespeicherte Belegkondition" className="min-w-0 space-y-3 rounded-lg border p-4 text-sm"><dl className="space-y-3"><div className="grid min-w-0 gap-1 dialog-sm:grid-cols-2"><dt>Positionssumme netto</dt><dd className="tabular-nums dialog-sm:text-right">{money(selected.snapshot.documentAdjustment.baseAmount)}</dd></div><div className="grid min-w-0 gap-1 dialog-sm:grid-cols-2"><dt>{documentAdjustmentLabel(selected.snapshot.documentAdjustment)}</dt><dd className="tabular-nums dialog-sm:text-right">{selected.snapshot.documentAdjustment.type === 'discount' ? '-' : '+'}{money(selected.snapshot.documentAdjustment.amount)}</dd></div></dl><p className="text-xs text-muted-foreground">Gespeicherte Belegkondition. Wird einmal und unverändert in die vollständige Rechnung übernommen.</p></div> : null}
          <dl aria-label="Gespeicherte Belegsummen" className="grid min-w-0 gap-4 rounded-lg border bg-muted/20 p-4 text-sm dialog-sm:grid-cols-3"><div><dt className="text-xs text-muted-foreground">Auftrag netto</dt><dd className="mt-1 font-medium tabular-nums">{money(selected.snapshot.subtotalAmount)}</dd></div><div><dt className="text-xs text-muted-foreground">Umsatzsteuer ({selected.snapshot.taxRate} %)</dt><dd className="mt-1 tabular-nums">{money(selected.snapshot.taxAmount)}</dd></div><div><dt className="text-xs text-muted-foreground">Auftragsbetrag gesamt</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{money(selected.snapshot.totalAmount)}</dd></div></dl>
          {selected.snapshot.taxNote ? <p className="whitespace-pre-wrap rounded-lg border p-4 text-sm">{selected.snapshot.taxNote}</p> : null}
          <details className="min-w-0 rounded-lg border px-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Konditionen und gespeicherte Belegtexte</summary><dl className="space-y-4 pb-4 text-sm"><div><dt className="font-medium">Zahlungsbedingungen</dt><dd className="mt-1 whitespace-pre-wrap">{selected.snapshot.paymentTerms || 'Nicht angegeben'}</dd></div><div><dt className="font-medium">Lieferbedingungen</dt><dd className="mt-1 whitespace-pre-wrap">{selected.snapshot.deliveryTerms || 'Nicht angegeben'}</dd></div>{selected.snapshot.documentTemplate ? <><div><dt className="font-medium">Gespeicherter Text vor den Positionen</dt><dd className="mt-1 whitespace-pre-wrap">{selected.snapshot.documentTemplate.beforeText || 'Kein Text hinterlegt'}</dd></div><div><dt className="font-medium">Gespeicherter Text nach den Positionen</dt><dd className="mt-1 whitespace-pre-wrap">{selected.snapshot.documentTemplate.afterText || 'Kein Text hinterlegt'}</dd></div></> : null}</dl></details>
        </section>
        <section aria-label="PDF und Druck" className="min-w-0 space-y-3">
          <h3 className="text-base font-semibold">3. PDF und Druck</h3>
          <details className="min-w-0 rounded-lg border px-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Druckoptionen · {orientation === 'portrait' ? 'Hochformat' : 'Querformat'} · {paper === 'digital' ? 'Mit Briefpapier' : 'Ohne Briefpapier'}</summary>
            <fieldset data-autosave-ignore disabled={busy || loading} className="grid min-w-0 gap-4 pb-4 text-sm dialog-sm:grid-cols-2">
              <label className="min-w-0 space-y-2">PDF-Format<select aria-label="PDF-Format" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3 text-sm" value={orientation} onChange={e => setOrientation(e.target.value as typeof orientation)}><option value="portrait">A4 Hochformat</option><option value="landscape">A4 Querformat</option></select></label>
              <PdfLetterheadToggle paper={paper} onChange={setPaper} disabled={busy || loading} label="Mit Briefpapier für Auftragsbestätigung" />
            </fieldset>
          </details><p className="text-xs text-muted-foreground">Der PDF-Download ist unten jederzeit erreichbar. Die Druckwahl verändert keine gespeicherten Belegdaten.</p>
        </section>
        {selected.status === 'DRAFT' ? <section aria-label="Auftragsbestätigung prüfen und freigeben" className="min-w-0 space-y-3"><h3 className="text-base font-semibold">4. Prüfung und Freigabe</h3><p className="text-sm text-muted-foreground">Die Freigabe bestätigt diesen gespeicherten Belegstand. Dabei entsteht weder eine Rechnung noch ein E-Mail-Versand.</p><fieldset disabled={busy || loading || needsCheck}><label className="flex min-h-11 items-start gap-3 rounded-lg border p-4 text-sm leading-relaxed"><input className="mt-1 shrink-0" type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />Belegstand, Kundenreferenzen, Preise, Anschriften und Konditionen geprüft. Auftragsbestätigung verbindlich freigeben.</label></fieldset></section> : null}
        {selected.status === 'CONFIRMED' ? <section aria-label="Rechnungsübernahme vorbereiten" className="min-w-0 space-y-4">
          <h3 className="text-base font-semibold">4. Rechnungsübernahme vorbereiten</h3><p className="text-sm text-muted-foreground">Vollständigen Rechnungsentwurf, Abschlagsrechnung oder Schlussrechnung mit Abzug geleisteter Abschläge vorbereiten. Kein automatischer Versand.</p>
          {billingProgress ? <div aria-label="Abrechnungsstand" className="space-y-3 rounded-lg border bg-muted/20 p-4 text-sm">
            <div className="grid min-w-0 gap-3 dialog-sm:grid-cols-3">
              <div><dt className="text-xs text-muted-foreground">Auftrag netto</dt><dd className="mt-1 font-medium tabular-nums">{money(billingProgress.progress.orderSubtotalAmount)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Bereits abgerechnet (Abschläge)</dt><dd className="mt-1 font-medium tabular-nums">{money(billingProgress.progress.billedAdvanceSubtotalAmount)} ({billingProgress.progress.billedAdvanceCount})</dd></div>
              <div><dt className="text-xs text-muted-foreground">Verbleibend netto</dt><dd className="mt-1 font-medium tabular-nums">{money(billingProgress.progress.remainingBillableNetAmount)}</dd></div>
            </div>
            {billingProgress.billingInvoices.length > 0 ? <ul aria-label="Bisherige Abschlags- und Schlussrechnungen" className="divide-y rounded border bg-background px-3 text-xs">
              {billingProgress.billingInvoices.map(row => {
                const payment = billingProgress.advancePayments?.find(entry => entry.invoiceId === row.invoiceId);
                return <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>{row.invoiceNumber} · {row.billingType === 'ADVANCE' ? `${row.sequenceNumber}. Abschlag` : 'Schlussrechnung'}</span>
                  <span className="font-medium tabular-nums">{money(row.totalAmount)}{payment && <> · {advancePaymentLabels[payment.state]}{payment.state === 'PAID' && payment.lastPaidOn ? ` am ${issueDateLabel(payment.lastPaidOn)}` : payment.state === 'PARTIAL' ? ` (${money(payment.receivedAmount)})` : ''}</>}</span>
                </li>;
              })}
            </ul> : null}
            {billingProgress.billingInvoices.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => void loadBillingProgress(selected)}><RefreshCw />Zahlungsstand aktualisieren</Button>}
          </div> : billingProgressError ? <p className="text-xs text-muted-foreground">Abrechnungsstand konnte nicht geladen werden; der Server prüft bestehende Abschläge beim Speichern.</p> : null}
          <fieldset disabled={busy || loading || needsCheck} className="min-w-0 space-y-4">
            <label className="block min-w-0 space-y-2 text-sm">Abrechnungsart<select aria-label="Abrechnungsart" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3" value={billingMode} onChange={e => { setBillingMode(e.target.value as 'FULL' | 'ADVANCE' | 'FINAL'); setChecked(false); }}>
              <option value="FULL" disabled={Boolean(billingProgress && !billingProgress.progress.canCreateFull)}>Vollständige Rechnung (einmalig)</option>
              <option value="ADVANCE" disabled={Boolean(billingProgress && !billingProgress.progress.canCreateAdvance)}>Abschlagsrechnung</option>
              <option value="FINAL" disabled={Boolean(billingProgress && !billingProgress.progress.canCreateFinal)}>Schlussrechnung (abzüglich Abschläge)</option>
            </select></label>
            {billingMode === 'ADVANCE' ? <div className="space-y-4 rounded-lg border p-4 text-sm">
              <div className="grid min-w-0 gap-4 dialog-sm:grid-cols-2">
                <label className="min-w-0 space-y-2">Berechnungsbasis<select aria-label="Abschlagsbasis" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3" value={advanceInputMode} onChange={e => { setAdvanceInputMode(e.target.value as 'PERCENTAGE' | 'FIXED_NET'); setChecked(false); }}><option value="PERCENTAGE">Prozentsatz vom Auftrag (%)</option><option value="FIXED_NET">Fester Nettobetrag (EUR)</option></select></label>
                {advanceInputMode === 'PERCENTAGE'
                  ? <label className="min-w-0 space-y-2">Prozentsatz (%)<Input aria-label="Abschlag Prozentsatz" inputMode="decimal" value={advancePercentage} onChange={e => { setAdvancePercentage(e.target.value); setChecked(false); }} /></label>
                  : <label className="min-w-0 space-y-2">Nettobetrag (EUR)<Input aria-label="Abschlag Nettobetrag" inputMode="decimal" value={advanceNetAmount} onChange={e => { setAdvanceNetAmount(e.target.value); setChecked(false); }} /></label>}
              </div>
              <label className="block min-w-0 space-y-2">Bezeichnung (optional)<Input aria-label="Abschlagsbezeichnung" maxLength={300} placeholder="z. B. 1. Abschlagszahlung nach Rohbauabnahme" value={advanceDescription} onChange={e => { setAdvanceDescription(e.target.value); setChecked(false); }} /></label>
              {advancePreview?.ok ? <dl aria-label="Vorschau Abschlagsrechnung" className="grid min-w-0 gap-3 rounded bg-muted/20 p-3 dialog-sm:grid-cols-3">
                <div><dt className="text-xs text-muted-foreground">Abschlag netto</dt><dd className="mt-1 font-medium tabular-nums">{money(advancePreview.value.subtotalAmount)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Umsatzsteuer</dt><dd className="mt-1 tabular-nums">{money(advancePreview.value.taxAmount)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Abschlag brutto</dt><dd className="mt-1 font-semibold tabular-nums">{money(advancePreview.value.totalAmount)}</dd></div>
              </dl> : advancePreview && !advancePreview.ok ? <p role="alert" className="text-xs text-destructive">{customerConfirmationError((advancePreview as { code: string }).code)}</p> : null}
            </div> : null}
            {billingMode === 'FINAL' && finalHasAdvances && <label className="block min-w-0 space-y-2 text-sm">Datum der Leistungsausführung<Input type="date" max={issueDate < today() ? issueDate : today()} value={serviceCompletedOn} onChange={e => { setServiceCompletedOn(e.target.value); setSameDayEvidence(emptySameDayAdvanceEvidence); setChecked(false); }} /></label>}
            {billingMode === 'FINAL' && needsSameDayEvidence && <SameDayAdvanceEvidenceFields evidence={sameDayEvidence} onChange={next => { setSameDayEvidence(next); setChecked(false); }} />}
            {billingMode === 'FINAL' && hasUnsettledAdvance && serviceCompletedOn && serviceCompletedOn <= issueDate && serviceCompletedOn <= today()
              && <OrderAdvanceReceiptPreview key={`${identity}:${selected.id}:${receiptRevision}`} orderId={selected.id} serviceCompletedOn={serviceCompletedOn} onLoaded={receiveReceiptReview} />}
            {billingMode === 'FINAL' && finalPaymentProblem && !['order_billing_service_date_required','order_billing_same_day_evidence_required'].includes(finalPaymentProblem) && <p role="alert" className="text-sm text-destructive">{customerConfirmationError(finalPaymentProblem)}</p>}
            {billingMode === 'FINAL' && !finalPaymentProblem && finalPreview?.ok ? <dl aria-label="Vorschau Schlussrechnung" className="grid min-w-0 gap-3 rounded-lg border bg-muted/20 p-4 text-sm dialog-sm:grid-cols-3">
              <div><dt className="text-xs text-muted-foreground">Auftrag brutto</dt><dd className="mt-1 tabular-nums">{money(finalPreview.value.orderTotalAmount)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Abzüglich erfasster Zahlungen</dt><dd className="mt-1 tabular-nums">{finalPreview.value.deductedAdvanceTotalAmount !== '0.00' && '−'}{money(finalPreview.value.deductedAdvanceTotalAmount)}</dd></div>
              <div><dt className="text-xs text-muted-foreground">Zahlbetrag Schlussrechnung</dt><dd className="mt-1 font-semibold tabular-nums">{money(finalPreview.value.payableTotalAmount)}</dd></div>
            </dl> : finalPreview && !finalPreview.ok ? <p role="alert" className="text-xs text-destructive">{customerConfirmationError((finalPreview as { code: string }).code)}</p> : null}
            <label className="block min-w-0 space-y-2 text-sm">Zugehöriges Projekt<select aria-label="Zugehöriges Projekt" className="block h-11 w-full min-w-0 rounded-md border bg-background px-3" value={projectId} onChange={e => { setProjectId(e.target.value); setChecked(false); }}><option value="">Projekt auswählen…</option>{projectsForOrder.map(project => <option value={project.id} key={project.id}>{project.name}</option>)}</select></label>
            {!projectsForOrder.length ? <p role="alert" className="text-sm text-destructive">Zuerst aus diesem Angebot ein zentrales Projekt anlegen. Fremde Projekte sind nicht zulässig.</p> : null}
            <div aria-label="Rechnungsdaten" className="grid min-w-0 gap-4 dialog-sm:grid-cols-2"><label className="min-w-0 space-y-2 text-sm">Rechnungsdatum<Input type="date" value={issueDate} onChange={e => { setIssueDate(e.target.value); setChecked(false); }} /></label><label className="min-w-0 space-y-2 text-sm">Fälligkeitsdatum<Input type="date" min={issueDate} value={dueDate} onChange={e => { setDueDate(e.target.value); setChecked(false); }} /></label></div>
            {selected.snapshot.taxTreatment === 'REVERSE_CHARGE_13B' ? <div className="min-w-0 space-y-4 rounded-lg border p-4"><p className="text-sm font-medium">§ 13b – Nachweis und Prüfung</p><label className="block min-w-0 space-y-2 text-sm">Grundlage / Nachweis für § 13b<Input maxLength={500} value={evidence} onChange={e => { setEvidence(e.target.value); setReverseChecked(false); setChecked(false); }} /></label><label className="flex min-h-11 items-start gap-3 text-sm leading-relaxed"><input className="mt-1 shrink-0" type="checkbox" checked={reverseChecked} onChange={e => { setReverseChecked(e.target.checked); setChecked(false); }} />Anwendbarkeit von § 13b für diesen Auftrag geprüft.</label></div> : null}
            <details className="min-w-0 rounded-lg border px-4"><summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Rechnungstexte und Briefpapier anpassen</summary><div className="pb-4"><DocumentTemplateOverrideEditor scopeKey={identity} kind="invoice" customerId={selected.customerId} value={invoiceTemplate} disabled={busy || loading} onChange={next => { setInvoiceTemplate(next); setChecked(false); }} /></div></details>
            <label className="flex min-h-11 items-start gap-3 rounded-lg border p-4 text-sm leading-relaxed"><input className="mt-1 shrink-0" type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} />Gesamten bestätigten Auftrag als Rechnungsentwurf übernehmen. Leistung und bisherige Abrechnung geprüft.</label>
          </fieldset>
        </section> : null}
        {selected.invoice ? <section aria-label="Verknüpfte Rechnung" className="min-w-0 space-y-2 rounded-lg border p-4"><h3 className="text-base font-semibold">4. Verknüpfte Rechnung</h3><p role="status" className="text-sm">Verknüpfte Rechnung: {selected.invoice.number}. Den aktuellen Rechnungsstand in der Rechnungsübersicht prüfen.</p><p className="text-xs text-muted-foreground">Aus dieser Auftragsbestätigung wird hier kein weiterer Rechnungsentwurf erstellt.</p></section> : null}
      </div> : null}
    </DocumentDialog>
  </section>;
}
function Address({ title, data }: { title: string; data: ConfirmationAddress & { name?: string } }) {
  return <div className="min-w-0 rounded-md bg-muted/20 p-3 text-sm [overflow-wrap:anywhere]"><h4 className="mb-2 font-medium">{title}</h4><p>{data.name}</p>{data.legacyAddress ? <p className="whitespace-pre-wrap">{data.legacyAddress}</p> : <><p>{data.street}</p>{data.additionalLine ? <p>{data.additionalLine}</p> : null}<p>{data.postalCode} {data.city}</p></>}</div>;
}
