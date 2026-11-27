import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from '@/components/ui/textarea';
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import { OriginalDocumentPreviewDialog } from '@/components/invoice/OriginalDocumentPreviewDialog';
import type { DirectInvoiceConfirmation, DirectInvoiceOptions, ProcurementInvoiceReview, ProcurementPriceClarification, ProcurementRecentInvoicePrice, SupplierInvoiceMatchStatus, SupplierInvoiceStatus } from "@/services/api/procurement.api";
import { formatReportMoney } from "@/domain/reportMoney";

const labels: Record<SupplierInvoiceMatchStatus, string> = { MATCHED: "Passend", REVIEW_REQUIRED: "Preisprüfung erforderlich", BLOCKED: "Gesperrt" };
const statusLabel = (status: SupplierInvoiceMatchStatus | null) => status && labels[status] ? labels[status] : "Kein belastbares Gesamtergebnis";
const invoiceLabels: Record<SupplierInvoiceStatus, string> = { PENDING_REVIEW: "In Prüfung", APPROVED: "Freigegeben", REJECTED: "Abgelehnt", PAID: "Als bezahlt markiert" };
const number = (value: number | undefined | null) => typeof value === "number" && Number.isFinite(value)
  ? new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 }).format(value) : "Nicht verfügbar";
const money = (value: string | number | undefined, currency: string, missingCurrency = "Währung fehlt", maximumFractionDigits = 2) => {
  if (value === undefined || value === null || (typeof value === "string" && !/^-?\d+(?:\.\d+)?$/.test(value))) return "Nicht verfügbar";
  const amount = Number(value);
  if (!Number.isFinite(amount)) return "Nicht verfügbar";
  const options = { minimumFractionDigits: 2, maximumFractionDigits };
  try { if (currency) return new Intl.NumberFormat("de-DE", { ...options, style: "currency", currency }).format(amount); }
  catch { /* An invalid currency must never silently become EUR. */ }
  return `${new Intl.NumberFormat("de-DE", options).format(amount)} · ${currency || missingCurrency}`;
};
const impactMoney = (value: string, currency: string) => {
  if (currency === 'EUR') return formatReportMoney(value);
  const parts = /^(\d+)\.(\d{2})$/.exec(value);
  return parts ? `${new Intl.NumberFormat('de-DE').format(BigInt(parts[1]))},${parts[2]}\u00a0${currency}` : money(value, currency);
};
const needsPriceDetail = (value: number | undefined) => typeof value === "number" && Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) > 0.00001;
const checkedAt = (value: string) => Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("de-DE") : "Nicht verfügbar";
// Same Stück/C62 mapping as the existing e-invoice export; retain the original
// code for traceability. This is a label, never a quantity/unit conversion.
const unitLabel = (unit: string) => unit === "C62" ? "Stück (C62)" : unit;

type PriceOriginal = NonNullable<Extract<ProcurementRecentInvoicePrice, { state: 'compared' }>['original']> & { invoiceNumber: string };

function RecentInvoicePrice({ reference, unit, currency, quantity, days, onOpenOriginal }: {
  reference: ProcurementRecentInvoicePrice; unit: string; currency: string; quantity: number; days: number;
  onOpenOriginal: (original: PriceOriginal, trigger: HTMLButtonElement) => void;
}) {
  return <div className="space-y-1 rounded-md bg-muted/40 p-3">
    <h4 className="font-semibold">Preisverlauf beim selben Lieferanten</h4>
    {reference.state === 'ambiguous' ? <p className="text-muted-foreground">Die jüngsten Vergleichspositionen haben am selben Tag unterschiedliche Preise. Bitte die Belege prüfen.</p> : <>
      <p className="tabular-nums"><strong>{reference.direction === 'unchanged' ? 'Preis unverändert' :
        `${reference.direction === 'increased' ? 'Teurer' : 'Günstiger'} · ${new Intl.NumberFormat('de-DE', { signDisplay: 'always', maximumFractionDigits: 4 }).format(reference.changePercent)} %`}</strong>
        {' · '}{money(reference.previousUnitNet, currency, undefined, 4)} → {money(reference.currentUnitNet, currency, undefined, 4)} netto je {unitLabel(unit)}</p>
      {reference.netImpact && reference.netImpact !== '0.00' && <p className="tabular-nums">Bei {number(quantity)} {unitLabel(unit)} rechnerisch <strong>
        {impactMoney(reference.netImpact.replace(/^-/, ''), currency)} {reference.netImpact.startsWith('-') ? 'weniger' : 'mehr'} netto</strong>.</p>}
      <p className="text-xs text-muted-foreground">Vergleichsbeleg {reference.invoiceNumber} vom {new Date(reference.invoiceDate).toLocaleDateString('de-DE', { timeZone: 'UTC' })} · Zeitraum {days} Tage</p>
      {reference.quantityDiffers && <p className="text-xs text-muted-foreground">Rechnungsmenge {number(Number(reference.previousQuantity))} → {number(quantity)} {unitLabel(unit)}. Mengenstaffel prüfen.</p>}
      {reference.original && <Button type="button" size="sm" variant="outline" className="mt-2 h-auto min-h-11 max-w-full whitespace-normal"
        onClick={event => onOpenOriginal({ ...reference.original!, invoiceNumber: reference.invoiceNumber }, event.currentTarget)}>
        Vergleichsbeleg öffnen
      </Button>}
    </>}
  </div>;
}

type Props = {
  invoiceId: string; onClose: () => void; onApproveDirect?: (version: number, confirmation: DirectInvoiceConfirmation) => Promise<void>;
  onApproveOrdered?: (version: number) => Promise<void>; allowOrderPriceOverride?: boolean; approvalBusy?: boolean;
  allowPriceClarification?: boolean;
  onPriceClarificationSaved?: () => Promise<void>;
  onDirectProjectChanged?: () => Promise<void>; returnLabel?: string;
};
export default function ServerInvoiceReviewDialog(props: Props) {
  // A new invoice must never show the previous one's data, even for one render.
  return <InvoiceReviewContent key={props.invoiceId} {...props} />;
}
type PriceClarificationDraft = {
  lineId: string; expectedVersion: number; expectedClarificationId: string | null; status: ProcurementPriceClarification['status']; note: string;
};

function InvoiceReviewContent({ invoiceId, onClose, onApproveDirect, onApproveOrdered, allowOrderPriceOverride, approvalBusy, allowPriceClarification, onPriceClarificationSaved,
  onDirectProjectChanged, returnLabel = "Schließen" }: Props) {
  const [review, setReview] = useState<ProcurementInvoiceReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [directConfirmed, setDirectConfirmed] = useState(false);
  const [approving, setApproving] = useState(false);
  const [correction, setCorrection] = useState<{ projectId: string; reason: string } | null>(null);
  const [projectOptions, setProjectOptions] = useState<DirectInvoiceOptions["projects"] | "error" | null>(null);
  const [optionAttempt, setOptionAttempt] = useState(0);
  const [correcting, setCorrecting] = useState(false);
  const [correctionFailed, setCorrectionFailed] = useState(false);
  const [corrected, setCorrected] = useState(false);
  const [priceOriginal, setPriceOriginal] = useState<PriceOriginal | null>(null);
  const [priceDraft, setPriceDraft] = useState<PriceClarificationDraft | null>(null);
  const [savingPriceClarification, setSavingPriceClarification] = useState(false);
  const [priceClarificationError, setPriceClarificationError] = useState(false);
  const priceOriginalTrigger = useRef<HTMLButtonElement | null>(null);
  const correctionFormId = useId();
  const projectSelectId = useId();
  const clarificationNoteId = useId();
  const editingProject = correction !== null;
  const actionInFlight = useRef(false);
  const requestId = useRef(0);
  const load = useCallback(async () => {
    const current = ++requestId.current;
    setLoading(true); setReview(null); setError(false); setDirectConfirmed(false);
    setCorrection(null); setCorrectionFailed(false); setCorrected(false);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      if (current !== requestId.current) return;
      const result = await procurementApi.getInvoiceReview(invoiceId);
      if (current !== requestId.current) return;
      if (result.invoiceId !== invoiceId) setError(true); else setReview(result);
    } catch { if (current === requestId.current) setError(true); }
    finally { if (current === requestId.current) setLoading(false); }
  }, [invoiceId]);
  useEffect(() => { void load(); return () => { requestId.current += 1; }; }, [load]);
  useEffect(() => {
    if (!editingProject) return;
    const request = new AbortController();
    setProjectOptions(null);
    void import("@/services/api/procurement.api").then(({ procurementApi }) =>
      procurementApi.getDirectInvoiceOptions({ signal: request.signal })).then(
      data => { if (!request.signal.aborted) setProjectOptions(data.projects); },
      () => { if (!request.signal.aborted) setProjectOptions("error"); },
    );
    return () => request.abort();
  }, [editingProject, optionAttempt]);

  const financial = review?.financialConsistency;
  const currencyMismatch = review?.warnings.includes("CURRENCY_MISMATCH");
  const financialAvailable = financial && [financial.lineNetAmount, financial.ancillaryNetAmount, financial.allocatedNetAmount, financial.invoiceNetAmount].every(Number.isFinite)
    && typeof financial.totalsMatch === "boolean";
  const needsClarification = review && (review.currentMatchStatus !== "MATCHED" || review.warnings.length > 0
    || !review.lines.length || !financialAvailable || !financial?.totalsMatch);
  if (review?.directProject) {
    const project = review.directProject;
    const sha256 = review.originalSha256;
    const approvalAvailable = onApproveDirect && review.invoiceStatus === "PENDING_REVIEW" && sha256 && financial?.totalsMatch;
    const correctionAvailable = onDirectProjectChanged && review.invoiceStatus === "PENDING_REVIEW" && sha256;
    const canSaveCorrection = correctionAvailable && correction && !correctionFailed && !correcting &&
      Array.isArray(projectOptions) && projectOptions.some(option => option.id === correction.projectId && option.id !== project.id) &&
      correction.reason.trim().length >= 5 && !/[\x00-\x1f\x7f]/.test(correction.reason);
    const saveCorrection = async () => {
      if (!canSaveCorrection || !correction || !sha256 || !onDirectProjectChanged || actionInFlight.current) return;
      const currentRequest = requestId.current;
      actionInFlight.current = true;
      setCorrecting(true);
      try {
        const { procurementApi } = await import("@/services/api/procurement.api");
        if (currentRequest !== requestId.current) return;
        const result = await procurementApi.changeDirectInvoiceProject(invoiceId, {
          expectedVersion: review.invoiceVersion, previousProjectId: project.id, projectId: correction.projectId,
          originalSha256: sha256, reason: correction.reason.trim(),
        });
        if (currentRequest !== requestId.current) return;
        setReview({ ...review, ...result });
        setCorrection(null); setDirectConfirmed(false); setCorrected(true);
        await onDirectProjectChanged();
      } catch {
        if (currentRequest === requestId.current) setCorrectionFailed(true);
      } finally {
        actionInFlight.current = false;
        if (currentRequest === requestId.current) setCorrecting(false);
      }
    };
    return <DocumentDialog open onOpenChange={open => { if (!open && !actionInFlight.current) onClose(); }}
      title="Rechnung ohne Bestellung" description={review.invoiceNumber} busy={approving || correcting} cancelLabel={returnLabel}
      dirty={Boolean(correction?.projectId || correction?.reason)}
      footer={editingProject ? <Button type="submit" form={correctionFormId} disabled={!canSaveCorrection}>Zuordnung speichern</Button>
        : approvalAvailable ? <Button type="button" disabled={!directConfirmed || approving || correcting} onClick={async () => {
        if (actionInFlight.current) return;
        actionInFlight.current = true;
        setApproving(true);
        try { await onApproveDirect(review.invoiceVersion, { projectId: project.id, netAmount: review.invoiceNetAmount, originalSha256: sha256 }); }
        finally { actionInFlight.current = false; setApproving(false); }
      }}>Rechnung freigeben</Button> : null}>
      <div className="space-y-4 break-words text-sm">
        <dl className="grid gap-3 rounded-lg border p-4">
          <div><dt className="text-muted-foreground">Bauvorhaben</dt><dd className="font-medium">{project.number} · {project.name}</dd></div>
          <div><dt className="text-muted-foreground">Rechnungsnetto</dt><dd className="font-semibold">{review.invoiceCurrency === "EUR" ? formatReportMoney(review.invoiceNetAmount) : money(review.invoiceNetAmount, review.invoiceCurrency)}</dd></div>
          <div><dt className="text-muted-foreground">Grund der Zuordnung</dt><dd>{review.directAssignmentReason}</dd></div>
          <div><dt className="text-muted-foreground">Status</dt><dd>{invoiceLabels[review.invoiceStatus]}</dd></div>
        </dl>
        {corrected && <p role="status">Die Zuordnung wurde gespeichert. Die Rechnung ist weiterhin in Prüfung.</p>}
        {correctionAvailable && !editingProject && <Button type="button" size="sm" variant="outline" disabled={approving || correcting}
          onClick={() => { setDirectConfirmed(false); setCorrected(false); setProjectOptions(null); setCorrection({ projectId: "", reason: "" }); }}>Bauvorhaben ändern</Button>}
        {correction && <form id={correctionFormId} className="space-y-3 rounded-lg border p-3" onSubmit={event => {
          event.preventDefault(); void saveCorrection();
        }}>
          {projectOptions === null && <p role="status">Bauvorhaben werden geladen …</p>}
          {projectOptions === "error" && <div role="alert" className="space-y-2">
            <p>Die Bauvorhaben konnten nicht geladen werden.</p>
            <Button type="button" size="sm" variant="outline" onClick={() => setOptionAttempt(attempt => attempt + 1)}>Erneut laden</Button>
          </div>}
          {correctionFailed && <div role="alert" className="space-y-2">
            <p>Die Änderung konnte nicht bestätigt werden. Lade den aktuellen Prüfstand vor einem neuen Versuch.</p>
            <Button type="button" size="sm" variant="outline" onClick={() => void load()}>Prüfstand neu laden</Button>
          </div>}
          <fieldset disabled={correcting || correctionFailed} className="space-y-2 min-w-0">
            <div className="space-y-1">
              <label htmlFor={projectSelectId} className="block font-medium">Neues Bauvorhaben</label>
              <select id={projectSelectId} className="h-10 w-full min-w-0 rounded-md border bg-background px-2"
                value={correction.projectId} disabled={!Array.isArray(projectOptions)}
                onChange={event => setCorrection({ ...correction, projectId: event.target.value })}>
                <option value="">Bauvorhaben auswählen</option>
                {Array.isArray(projectOptions) && projectOptions.filter(option => option.id !== project.id).map(option =>
                  <option key={option.id} value={option.id}>{option.number} · {option.name}</option>)}
              </select>
            </div>
            <label className="block space-y-1 font-medium">Grund für die Korrektur
              <Input maxLength={240} value={correction.reason} onChange={event => setCorrection({ ...correction, reason: event.target.value })} />
            </label>
          </fieldset>
          <Button type="button" size="sm" variant="ghost" disabled={correcting || correctionFailed}
            onClick={() => setCorrection(null)}>Bearbeitung abbrechen</Button>
        </form>}
        {approvalAvailable && !editingProject && <label className="flex items-start gap-2"><input type="checkbox" className="mt-1 size-4 shrink-0" checked={directConfirmed}
          disabled={approving || correcting} onChange={event => setDirectConfirmed(event.target.checked)} />Ich habe den Originalbeleg, das Bauvorhaben und den Nettobetrag geprüft.</label>}
        {!financial?.totalsMatch && <p role="alert">Original oder Zuordnung konnte nicht geprüft werden. Die Freigabe ist gesperrt.</p>}
      </div>
    </DocumentDialog>;
  }
  const isApprovalReview = Boolean(onApproveOrdered);
  const requiresPriceOverride = review?.currentMatchStatus === "REVIEW_REQUIRED";
  const canApprove = review && onApproveOrdered && review.invoiceStatus === "PENDING_REVIEW" && review.warnings.length === 0
    && review.lines.length > 0 && financialAvailable && financial.totalsMatch
    && (review.currentMatchStatus === "MATCHED" || (requiresPriceOverride && allowOrderPriceOverride));
  const priceChanges = review?.lines.reduce((counts, line) => {
    if (line.recentPrice?.state === 'ambiguous') counts.ambiguous++;
    if (line.recentPrice?.state === 'compared' && line.recentPrice.direction !== 'unchanged') counts[line.recentPrice.direction]++;
    return counts;
  }, { increased: 0, decreased: 0, ambiguous: 0 });
  const priceSummary = priceChanges && [
    priceChanges.increased > 0 && `${priceChanges.increased} teurer`,
    priceChanges.decreased > 0 && `${priceChanges.decreased} günstiger`,
    priceChanges.ambiguous > 0 && `${priceChanges.ambiguous} mit uneindeutigem Vergleichspreis`,
  ].filter(Boolean).join(' · ');
  const priceImpact = review?.priceHistory?.impact;
  const canRecordPriceClarification = Boolean(allowPriceClarification && review?.priceClarificationsAvailable);
  const unresolvedPrices = review?.lines.filter(line => line.priceClarification?.status === 'OPEN').length ?? 0;
  const editedLine = review?.lines.find(line => line.id === priceDraft?.lineId);
  const matchingPriceDraft = priceDraft && review && editedLine && priceDraft.expectedVersion === review.invoiceVersion
    && priceDraft.expectedClarificationId === (editedLine.priceClarification?.id ?? null);
  const savePriceClarification = async () => {
    if (!canRecordPriceClarification || !matchingPriceDraft || !priceDraft || !priceDraft.note.trim() || priceClarificationError || approvalBusy || actionInFlight.current) return;
    const request = requestId.current;
    const { lineId, ...input } = priceDraft;
    actionInFlight.current = true;
    setSavingPriceClarification(true);
    setPriceClarificationError(false);
    try {
      const { procurementApi } = await import('@/services/api/procurement.api');
      if (request !== requestId.current) return;
      const note = await procurementApi.recordPriceClarification(invoiceId, lineId, { ...input, note: input.note.trim() });
      if (request !== requestId.current) return;
      if (note.lineId !== lineId || note.status !== input.status) throw new Error('supplier_invoice_price_clarification_mismatch');
      setReview(previous => previous && { ...previous, lines: previous.lines.map(line => line.id === lineId ? { ...line, priceClarification: note } : line) });
      setPriceDraft(null);
      await onPriceClarificationSaved?.();
    } catch { if (request === requestId.current) setPriceClarificationError(true); }
    finally {
      actionInFlight.current = false;
      if (request === requestId.current) setSavingPriceClarification(false);
    }
  };
  const approveOrdered = async () => {
    if (!canApprove || !review || !onApproveOrdered || approvalBusy || priceOriginal || priceDraft || actionInFlight.current) return;
    actionInFlight.current = true;
    setApproving(true);
    try { await onApproveOrdered(review.invoiceVersion); }
    finally { actionInFlight.current = false; setApproving(false); }
  };
  return <DocumentDialog open busy={approving || savingPriceClarification} onOpenChange={open => { if (!open && !actionInFlight.current) onClose(); }}
    title={`Rechnungsabgleich${review ? ` · ${review.invoiceNumber}` : ""}`}
    description={isApprovalReview ? "Prüfe Bestellung, Wareneingang und die Hinweise zum Preisverlauf. Bei der Freigabe prüft der Server Mengen und Preise erneut."
      : canRecordPriceClarification ? 'Rechnungsabgleich ansehen und interne Preisvermerke festhalten.'
        : "Nur lesende Prüfung von Bestellung, Wareneingang und Rechnung. Keine Freigabe, Zahlung oder Änderung des gespeicherten Prüfstatus."}
    summary={isApprovalReview ? "Rechnung vor der Freigabe prüfen." : canRecordPriceClarification ? 'Rechnung und Preisvermerke' : "Nur lesender Abgleich."}
    dirty={Boolean(priceDraft?.note.trim())} cancelLabel={returnLabel}
    footer={<>
      <Button type="button" variant="outline" disabled={loading || approving || savingPriceClarification || Boolean(priceOriginal)} onClick={() => { setPriceClarificationError(false); void load(); }}>{loading ? "Vergleich wird geladen…" : "Vergleich neu laden"}</Button>
      {isApprovalReview && <Button type="button" disabled={!canApprove || approvalBusy || approving || Boolean(priceOriginal || priceDraft)} onClick={() => void approveOrdered()}>
        {approving ? "Freigabe läuft…" : "Rechnung freigeben"}
      </Button>}
    </>}>
    <div className="dialog-container min-w-0 space-y-5 text-sm [overflow-wrap:anywhere]">
      {loading && <p role="status">Rechnungsabgleich wird geladen…</p>}
      {error && <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-destructive">Der aktuelle Rechnungsabgleich konnte nicht vollständig geladen werden. Es wurde kein Beleg geändert.</p>}
      {review && <>
        {priceDraft && !editedLine && <div role="alert" className="space-y-2 rounded-lg border p-3">
          <p>Die Position ist im aktuellen Prüfstand nicht vorhanden.</p>
          <p className="whitespace-pre-wrap">{priceDraft.note}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => setPriceDraft(null)}>Entwurf schließen</Button>
        </div>}
        {priceSummary && <section aria-label="Änderungen zu früheren Einkaufspreisen" className={`space-y-1 rounded-lg border p-3 ${priceChanges?.increased || priceChanges?.ambiguous ? 'border-amber-400/60 bg-amber-500/10' : 'bg-muted/30'}`}>
          <h3 className="font-semibold">Preisverlauf beim Lieferanten</h3>
          <p>Positionen beim selben Lieferanten · {priceSummary}</p>
          {priceImpact && (priceImpact.extraNet !== '0.00' || priceImpact.savingsNet !== '0.00') && <>
            <dl className="flex flex-wrap gap-x-6 gap-y-2 py-1">
              {priceImpact.extraNet !== '0.00' && <div><dt className="text-xs text-muted-foreground">Rechnerische Mehrkosten netto</dt>
                <dd className="text-base font-semibold tabular-nums">{impactMoney(priceImpact.extraNet, review.invoiceCurrency)}</dd></div>}
              {priceImpact.savingsNet !== '0.00' && <div><dt className="text-xs text-muted-foreground">Rechnerische Ersparnis netto</dt>
                <dd className="text-base font-semibold tabular-nums">{impactMoney(priceImpact.savingsNet, review.invoiceCurrency)}</dd></div>}
            </dl>
            <p className="text-xs text-muted-foreground">Vergleichspreis für {priceImpact.comparedPositions} von {review.lines.length} Positionen. Berechnet mit den aktuellen Mengen.</p>
          </>}
        </section>}
        <section aria-label="Prüfstand des Rechnungsabgleichs" className="space-y-3 rounded-lg border bg-muted/20 p-4">
          <h3 className="text-base font-semibold leading-6">{needsClarification ? "Prüfpunkte klären" : isApprovalReview ? "Abgleich plausibel" : "Abgleich plausibel – keine Freigabe"}</h3>
          <p className="font-medium">{review.invoiceNumber} · {invoiceLabels[review.invoiceStatus] ?? "Unbekannter Rechnungsstatus"}</p>
          <p>Gespeicherter Prüfstatus: <strong>{statusLabel(review.savedMatchStatus)}</strong></p>
          <p>Aktueller Vergleich: <strong>{statusLabel(review.currentMatchStatus)}</strong><span className="text-xs text-muted-foreground"> · Mengen und Preise</span></p>
          {unresolvedPrices > 0 && <p role="status" className="font-medium">Offene Preisklärungen · {unresolvedPrices}</p>}
          {isApprovalReview && requiresPriceOverride && <p className="text-sm font-medium">{allowOrderPriceOverride ? 'Die Abweichung zur Bestellung erfordert eine Sonderfreigabe.' : 'Die Abweichung zur Bestellung kann nur ein Admin freigeben.'}</p>}
          {!isApprovalReview && <p className="text-xs leading-relaxed text-muted-foreground">Der aktuelle Vergleich ist keine Freigabe. Auch Summenprüfung und Hinweise berücksichtigen.</p>}
        </section>

        <section aria-label="Rechnungsbezug" className="space-y-3 rounded-lg border p-4">
          <h3 className="text-base font-semibold leading-6">Beleg und Prüfzeitpunkt</h3>
          <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Bestellbezug</dt><dd>{review.orderNumber}</dd></div>
            <div><dt className="text-muted-foreground">Rechnungsnetto</dt><dd className="font-semibold tabular-nums">{money(review.invoiceNetAmount, review.invoiceCurrency)}</dd></div>
            <div><dt className="text-muted-foreground">Abgerufen am</dt><dd>{checkedAt(review.checkedAt)}</dd></div>
            <div><dt className="text-muted-foreground">Belegrevisionen</dt><dd>Rechnung {review.invoiceVersion} · Hauptbestellung {review.orderVersion}</dd></div>
          </dl>
          <details className="rounded-md border p-3"><summary className="min-h-8 cursor-pointer font-medium">Gespeicherten und aktuellen Prüfstand verstehen</summary><p className="mt-2 text-xs leading-relaxed text-muted-foreground">Der aktuelle Vergleich berücksichtigt alle anderen nicht abgelehnten Rechnungen der zugeordneten Bestellungen – auch später erfasste. Die betrachtete Rechnung wird nicht doppelt gezählt. Spätere Lieferungen oder Teilrechnungen können Abweichungen zum gespeicherten Prüfstatus erklären; der damalige Prüfstand wird hier nicht rekonstruiert. Die angezeigte Bestellrevision gilt nur für die Hauptbestellung.</p></details>
        </section>

        <section aria-label="Summenprüfung" className="space-y-3 rounded-lg border p-4">
          <h3 className="text-base font-semibold leading-6">Summenprüfung</h3>
          {!financialAvailable ? <p className="text-muted-foreground">Keine vollständige Summenprüfung verfügbar. Fehlende Angaben werden nicht als null oder als bestanden behandelt.</p> : <>
            <p className={financial.totalsMatch ? "font-medium" : "font-medium text-destructive"} role={financial.totalsMatch ? undefined : "alert"}>{financial.totalsMatch ? "Summen laut Server rechnerisch stimmig – keine fachliche Freigabe." : "Summen widersprüchlich. Positionsbeträge, Nebenkosten und Bestellaufteilung müssen geklärt werden."}</p>
            <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
              <div><dt className="text-muted-foreground">Positionsnetto</dt><dd className="tabular-nums">{money(financial.lineNetAmount, review.invoiceCurrency)}</dd></div>
              <div><dt className="text-muted-foreground">Nebenkosten netto</dt><dd className="tabular-nums">{money(financial.ancillaryNetAmount, review.invoiceCurrency)}</dd></div>
              <div><dt className="text-muted-foreground">Auf Bestellungen verteilt</dt><dd className="tabular-nums">{money(financial.allocatedNetAmount, review.invoiceCurrency)}</dd></div>
              <div><dt className="text-muted-foreground">Rechnungsnetto</dt><dd className="tabular-nums">{money(financial.invoiceNetAmount, review.invoiceCurrency)}</dd></div>
            </dl>
          </>}
          <p className="text-xs leading-relaxed text-muted-foreground">Vom Server berechnete Werte der gesamten Rechnung einschließlich Nebenkosten. Diese Ansicht verteilt keine Kosten neu und führt keine Währungsumrechnung aus.</p>
        </section>

        {currencyMismatch && <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-destructive">Unterschiedliche Währungen im Bestellbezug: keine Preisbewertung oder Umrechnung möglich. Die Bestellwährung wird vom Server nur für die Hauptbestellung geliefert, nicht für jede Position. Bitte die zugehörigen Bestellbelege prüfen.</p>}
        {review.warnings.includes("DUPLICATE_INVOICE_POSITION") && <p role="alert" className="rounded-lg border border-destructive/40 p-4 text-destructive">Mehrere Rechnungszeilen beziehen sich auf dieselbe Bestellposition. Manuelle Prüfung erforderlich; kein automatisches Gesamtergebnis.</p>}
        {review.lines.length === 0 && <p className="rounded-lg border p-4">Keine Positionsdaten verfügbar. Ein vollständiger Positionsabgleich ist nicht belegt.</p>}
        {review.priceHistory && !review.lines.some(line => line.recentPrice) && <p className="rounded-lg border p-3 text-muted-foreground">{review.priceHistory.unavailable
          ? 'Der historische Preisvergleich ist für diese Rechnung derzeit nicht verfügbar.'
          : `Keine geeigneten Vergleichspositionen beim selben Lieferanten in den ${review.priceHistory.lookbackDays} Tagen vor dem Rechnungsdatum.`}</p>}
        {isApprovalReview && !review.priceHistory && <p className="rounded-lg border p-3 text-muted-foreground">Der Preisverlauf ist für diese Rechnung derzeit nicht verfügbar.</p>}
        {review.lines.map((line, index) => <section key={`${line.id}-${index}`} aria-label={`Position ${index + 1}: ${line.description}`} className="min-w-0 space-y-4 rounded-lg border p-4">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1 basis-40"><p className="text-xs text-muted-foreground">Position {index + 1}</p><h3 className="whitespace-pre-wrap text-base font-semibold leading-6">{line.description}</h3></div><Badge className="max-w-full whitespace-normal" variant={line.currentMatchStatus === "BLOCKED" ? "destructive" : "outline"}>{statusLabel(line.currentMatchStatus)}</Badge></div>
          <div className="space-y-2"><h4 className="text-sm font-semibold leading-6">Mengenabgleich · {unitLabel(line.unit)}</h4>
            <dl className="grid min-w-0 gap-3 rounded-md bg-muted/30 p-3 dialog-sm:grid-cols-2">
              {([["Bestellt", line.orderedQuantity], ["Erhalten", line.receivedQuantity], ["Andere Rechnungen", line.otherInvoicedQuantity], ["Verfügbar für diese Rechnung", line.availableQuantity], ["Diese Rechnung", line.invoiceQuantity]] as const).map(([label, value]) => <div key={label}><dt className="text-muted-foreground">{label}</dt><dd className="tabular-nums">{number(value)} {unitLabel(line.unit)}</dd></div>)}
            </dl><p className="text-xs leading-relaxed text-muted-foreground">Verfügbar = gebuchter Wareneingang abzüglich anderer, nicht abgelehnter Rechnungen. Das ist keine offene Liefermenge.</p>
          </div>
          <div className="space-y-3 border-t pt-3"><h4 className="text-sm font-semibold leading-6">Preisabgleich · netto je Einheit</h4>
            <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-2"><div><dt className="text-muted-foreground">Bestellpreis</dt><dd className="tabular-nums">{money(line.orderUnitPrice, currencyMismatch ? "" : review.orderCurrency ?? "", "Bestellwährung prüfen")}</dd></div><div><dt className="text-muted-foreground">Rechnungspreis</dt><dd className="tabular-nums">{money(line.invoiceUnitPrice, review.invoiceCurrency)}</dd></div></dl>
            {line.adjustments?.length ? <div className="space-y-2 rounded-md bg-muted/30 p-3">
              <p>Positionsrabatte: {money(line.allowanceNetAmount, review.invoiceCurrency)} · Zuschläge: {money(line.chargeNetAmount, review.invoiceCurrency)}</p>
              <p>Effektiver Vergleichspreis: {money(line.effectiveUnitPrice, review.invoiceCurrency)} je Einheit · Positionsnetto: {money(line.netAmount, review.invoiceCurrency)}</p>
              <details><summary className="min-h-8 cursor-pointer font-medium">Rabatte und Zuschläge ({line.adjustments.length})</summary><ul className="mt-2 space-y-2">{line.adjustments.map((adjustment, adjustmentIndex) => <li key={adjustmentIndex}>{adjustment.kind === 'ALLOWANCE' ? 'Rabatt' : 'Zuschlag'}: {money(adjustment.amount, review.invoiceCurrency)}{adjustment.reason ? ` · ${adjustment.reason}` : ''}</li>)}</ul></details>
            </div> : null}
            {(needsPriceDetail(line.orderUnitPrice) || needsPriceDetail(line.invoiceUnitPrice) || needsPriceDetail(line.effectiveUnitPrice)) && <details className="rounded-md border p-3"><summary className="min-h-8 cursor-pointer font-medium">Genauere Rechenwerte je Einheit</summary><p className="mt-2 text-xs text-muted-foreground">Die Geldanzeige ist auf zwei Nachkommastellen gerundet; der Server rechnet unverändert mit den hinterlegten Werten.</p><p className="mt-2 text-xs">Bestellung: {number(line.orderUnitPrice)} {currencyMismatch ? "· Bestellwährung prüfen" : review.orderCurrency} · Rechnung: {number(line.invoiceUnitPrice)} {review.invoiceCurrency}{line.adjustments?.length ? ` · Effektiv: ${number(line.effectiveUnitPrice)} ${review.invoiceCurrency}` : ""}</p></details>}
            <p>Preisabweichung: {line.priceDeviationPercent === null ? "Nicht als Prozentwert berechenbar" : `${number(line.priceDeviationPercent)} %`} · Toleranz: {number(review.priceTolerancePercent)} %</p>
            {line.orderUnitPrice === 0 && !currencyMismatch && review.orderCurrency === review.invoiceCurrency && <p className="text-xs text-muted-foreground">Bestellpreis ist null: Eine prozentuale Preisabweichung ist nicht definiert. Ein abweichender Rechnungspreis verlangt eine Preisprüfung.</p>}
          </div>
          {line.recentPrice && review.priceHistory && <RecentInvoicePrice reference={line.recentPrice} unit={line.unit} currency={review.invoiceCurrency}
            quantity={line.invoiceQuantity} days={review.priceHistory.lookbackDays} onOpenOriginal={(original, trigger) => {
              priceOriginalTrigger.current = trigger;
              setPriceOriginal(original);
            }} />}
          {line.priceClarification && <div className="space-y-1 rounded-md border p-3">
            <p className="font-semibold">{line.priceClarification.status === 'OPEN' ? 'Preisklärung offen' : 'Preisklärung abgeschlossen'}</p>
            <p className="whitespace-pre-wrap">{line.priceClarification.note}</p>
            <p className="text-xs text-muted-foreground">{line.priceClarification.actorName} · {checkedAt(line.priceClarification.updatedAt)}</p>
          </div>}
          {priceDraft?.lineId === line.id ? <form className="space-y-2 rounded-md border p-3" onSubmit={event => { event.preventDefault(); void savePriceClarification(); }}>
            {!matchingPriceDraft && <p role="alert" className="text-sm text-destructive">Die Rechnung oder der Vermerk wurde geändert. Prüfe den aktuellen Stand, bevor du einen neuen Vermerk beginnst.</p>}
            {priceClarificationError && <p role="alert" className="text-sm text-destructive">Der Vermerk konnte nicht bestätigt werden. Lade den Vergleich neu und prüfe den gespeicherten Stand.</p>}
            <label htmlFor={clarificationNoteId} className="block font-medium">{priceDraft.status === 'OPEN' ? 'Was soll geklärt werden?' : 'Wie wurde der Preis geklärt?'}</label>
            <Textarea id={clarificationNoteId} value={priceDraft.note} maxLength={500} disabled={savingPriceClarification} autoFocus
              onChange={event => setPriceDraft({ ...priceDraft, note: event.target.value })} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" size="sm" disabled={!canRecordPriceClarification || !matchingPriceDraft || !priceDraft.note.trim() || approvalBusy || savingPriceClarification || priceClarificationError}>
                {savingPriceClarification ? 'Vermerk wird gespeichert…' : 'Vermerk speichern'}
              </Button>
              <Button type="button" size="sm" variant="ghost" disabled={savingPriceClarification}
                onClick={() => { setPriceDraft(null); setPriceClarificationError(false); }}>Abbrechen</Button>
            </div>
          </form> : canRecordPriceClarification && (line.priceClarification || line.priceOutsideTolerance === true ||
            (line.recentPrice && (line.recentPrice.state === 'ambiguous' || line.recentPrice.direction !== 'unchanged'))) &&
            <Button type="button" size="sm" variant="outline" disabled={approvalBusy || approving || Boolean(priceDraft)}
              onClick={() => setPriceDraft({ lineId: line.id, expectedVersion: review.invoiceVersion, expectedClarificationId: line.priceClarification?.id ?? null,
                status: line.priceClarification?.status === 'OPEN' ? 'RESOLVED' : 'OPEN', note: '' })}>
              {line.priceClarification?.status === 'OPEN' ? 'Klärung abschließen' : line.priceClarification ? 'Klärung erneut öffnen' : 'Preis zur Klärung markieren'}
            </Button>}
          {line.exceedsReceivedQuantity && <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3">Rechnungsmenge überschreitet den nach anderen Rechnungen verfügbaren Wareneingang. Lieferbelege und weitere Teilrechnungen prüfen.</p>}
          {line.priceOutsideTolerance && <p className="rounded-md border border-amber-300/60 bg-amber-500/10 p-3">Rechnungspreis liegt außerhalb der Bestellpreistoleranz. Preisvereinbarung prüfen; Sonderfreigaben sind Admins vorbehalten.</p>}
        </section>)}
      </>}
      {priceOriginal && <OriginalDocumentPreviewDialog key={priceOriginal.invoiceId} open renderPdfInApp
        title={`Vergleichsbeleg · ${priceOriginal.invoiceNumber}`} description="Gespeicherte Originalrechnung zum früheren Preis."
        fileName={priceOriginal.fileName} mimeType={priceOriginal.mimeType} sha256={priceOriginal.sha256} expectedByteSize={priceOriginal.byteSize}
        returnLabel="Zurück zum Abgleich" loadBlob={async () => {
          const { procurementApi } = await import('@/services/api/procurement.api');
          return procurementApi.downloadSupplierInvoiceOriginal(priceOriginal.invoiceId);
        }} onClose={() => {
          setPriceOriginal(null);
          requestAnimationFrame(() => priceOriginalTrigger.current?.focus());
        }} />}
    </div>
  </DocumentDialog>;
}
