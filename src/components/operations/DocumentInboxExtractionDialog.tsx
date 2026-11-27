import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { DocumentDialog } from "@/components/invoice/DocumentDialog";
import DirectSupplierInvoiceDialog from "./DirectSupplierInvoiceDialog";
import type { DocumentInboxInvoiceExtraction, DocumentInboxMatchProposal } from "@/services/api/procurement.api";

type Props = { itemId: string; label: string; canWrite: boolean; directInvoiceSha256?: string; onCreated: () => void | Promise<void>; onClose: () => void };

const missingFieldLabels: Record<string, string> = {
  invoiceNumber: "Rechnungsnummer", invoiceDate: "Rechnungsdatum", dueDate: "Fälligkeit", supplierName: "Lieferant",
  currency: "Währung", netAmount: "Nettobetrag", grossAmount: "Bruttobetrag", taxRate: "Steuersatz", positions: "Rechnungspositionen",
};
const extractionFormatLabels: Record<DocumentInboxInvoiceExtraction["extraction"]["format"], string> = {
  UBL: "E-Rechnung · UBL", CII: "E-Rechnung · CII", ZUGFERD: "E-Rechnung · ZUGFeRD / Factur-X", PDF_TEXT: "Digitales PDF", OCR: "Scan / Bild-OCR",
};
const ancillaryTypeLabels = { FREIGHT: "Fracht / Transport", SETUP: "Rüst- / Einrichtungskosten", COATING: "Lackierung / Beschichtung", MATERIAL_SURCHARGE: "Material- / Energiezuschlag" } as const;
const ancillaryMethodLabels = { DIRECT: "Direkte Zuordnung", EQUAL_ORDERS: "Gleichmäßig je Bestellung", PROPORTIONAL_NET: "Nach zugeordnetem Nettowert" } as const;
const show = (value: string | number | undefined) => value === undefined || value === "" ? "Nicht erkannt" : String(value);
const quantity = (value: number | undefined) => value === undefined || !Number.isFinite(value) ? "Nicht erkannt" : new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 }).format(value);
const money = (value: number | undefined, currency?: string) => {
  if (value === undefined || !Number.isFinite(value)) return "Nicht erkannt";
  const amount = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  if (!currency) return `${amount} · Währung fehlt`;
  try { return new Intl.NumberFormat("de-DE", { style: "currency", currency }).format(value); }
  catch { return `${amount} ${currency}`; }
};

export default function DocumentInboxExtractionDialog(props: Props) {
  // Data, selections and explicit authorizations belong to exactly one document.
  return <DocumentInboxExtractionContent key={props.itemId} {...props} />;
}

function DocumentInboxExtractionContent({ itemId, label, canWrite, directInvoiceSha256, onCreated, onClose }: Props) {
  const [data, setData] = useState<DocumentInboxInvoiceExtraction | null>(null);
  const [proposal, setProposal] = useState<DocumentInboxMatchProposal | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [convertError, setConvertError] = useState<string | null>(null);
  const [converting, setConverting] = useState(false);
  const [reverseChargeConfirmed, setReverseChargeConfirmed] = useState(false);
  const [taxEvidence, setTaxEvidence] = useState("");
  const [projectReviewReason, setProjectReviewReason] = useState("");
  const [ancillarySelections, setAncillarySelections] = useState<Record<number, keyof typeof ancillaryMethodLabels>>({});
  const [ancillaryConfirmed, setAncillaryConfirmed] = useState(false);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState(false);
  const [directOpen, setDirectOpen] = useState(false);
  const inFlight = useRef(false);
  const reportInFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const downloadValidationReport = async (format: 'xml' | 'html') => {
    if (!data?.eInvoiceValidation || reportInFlight.current) return;
    reportInFlight.current = true; setReportBusy(true); setReportError(false);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      const blob = await procurementApi.downloadEInvoiceValidationReport(itemId, data.eInvoiceValidation.id, format);
      if (!mounted.current) return;
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement("a");
        anchor.href = url; anchor.download = `Normpruefbericht-${data.eInvoiceValidation.id}.${format}`; anchor.click();
      } finally { window.setTimeout(() => URL.revokeObjectURL(url), 0); }
    } catch { if (mounted.current) setReportError(true); }
    finally { reportInFlight.current = false; if (mounted.current) setReportBusy(false); }
  };

  useEffect(() => {
    let active = true;
    setData(null); setProposal(null); setError(false);
    setAncillarySelections({}); setAncillaryConfirmed(false); setTaxEvidence(""); setReverseChargeConfirmed(false); setProjectReviewReason("");
    void import("@/services/api/procurement.api").then(({ procurementApi }) => Promise.all([
      procurementApi.getDocumentInboxExtraction(itemId), procurementApi.getDocumentInboxMatchProposal(itemId),
    ])).then(([result, matchProposal]) => {
      if (!active) return;
      if (result.id !== itemId) { setError(true); return; }
      setData(result); setProposal(matchProposal);
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [itemId, revision]);

  const result = data?.extraction;
  const reverseCharge = result?.taxRate === 0;
  const recommendedCandidate = proposal?.candidates.find(candidate => candidate.orderId === proposal.recommendedOrderId);
  const validCandidate = (orderId: string | undefined) => {
    const candidates = proposal?.candidates.filter(candidate => candidate.orderId === orderId) ?? [];
    return candidates.length === 1 && Number.isSafeInteger(candidates[0].orderVersion) && candidates[0].orderVersion >= 0;
  };
  const ancillaryLineNumbers = new Set(proposal?.ancillaryCostSuggestions.map(suggestion => suggestion.invoiceLineNumber) ?? []);
  const headerReady = Boolean(result?.invoiceNumber && result.invoiceDate && result.dueDate && result.currency
    && result.netAmount !== undefined && Number.isFinite(result.netAmount) && result.netAmount >= 0
    && result.taxRate !== undefined && Number.isFinite(result.taxRate) && result.positions.length > 0
    && result.positions.every(position => position.quantity !== undefined && Number.isFinite(position.quantity) && position.quantity > 0
      && position.unitPrice !== undefined && Number.isFinite(position.unitPrice) && position.unitPrice >= 0));
  const validationReady = Boolean(result && (!["UBL", "CII", "ZUGFERD"].includes(result.format) || data?.eInvoiceValidation?.accepted === true));
  // The conversion route pairs positions in original order. Never show a safe action
  // for a missing, duplicate or reordered comparison, even if its overall flag is likely.
  const linesReady = Boolean(result && proposal && proposal.lineComparisons.length === result.positions.length
    && new Set(result.positions.map(position => position.lineNumber)).size === result.positions.length
    && ancillaryLineNumbers.size === proposal.ancillaryCostSuggestions.length
    && proposal.ancillaryCostSuggestions.every(suggestion => proposal.lineComparisons.some(line => line.invoiceLineNumber === suggestion.invoiceLineNumber && line.status === "UNASSIGNED"))
    && result.positions.every((position, index) => {
      const line = proposal.lineComparisons[index];
      return Number.isSafeInteger(position.lineNumber) && position.lineNumber > 0 && line.invoiceLineNumber === position.lineNumber
        && (line.status === "MATCHED" ? Boolean(line.orderId && line.orderLineId && validCandidate(line.orderId))
          : line.status === "UNASSIGNED" && ancillaryLineNumbers.has(line.invoiceLineNumber));
    })
    && new Set(proposal.lineComparisons.filter(line => line.status === "MATCHED").map(line => line.orderLineId)).size
      === proposal.lineComparisons.filter(line => line.status === "MATCHED").length);
  const proposalSafe = Boolean(data?.status === "REVIEW_REQUIRED" && validationReady && headerReady && linesReady && proposal
    && ["LIKELY_MATCH", "LIKELY_MULTI_MATCH"].includes(proposal.decision) && recommendedCandidate && validCandidate(recommendedCandidate.orderId)
    && proposal.documentChecks.every(check => check.severity === "INFO" || (check.severity === "REVIEW_REQUIRED"
      && ((reverseCharge && check.code === "ZERO_TAX_REVIEW") || (proposal.ancillaryCostSuggestions.length > 0 && check.code === "ANCILLARY_COST_ALLOCATION_REQUIRED")))));
  const selectedAncillaryOptions = proposal?.ancillaryCostSuggestions.flatMap(suggestion => suggestion.options.filter(option => option.method === ancillarySelections[suggestion.invoiceLineNumber])) ?? [];
  const ancillaryReady = Boolean(proposal && (proposal.ancillaryCostSuggestions.length === 0 || (ancillaryConfirmed
    && proposal.ancillaryCostSuggestions.every(suggestion => {
      const selected = suggestion.options.filter(option => option.method === ancillarySelections[suggestion.invoiceLineNumber]);
      return selected.length === 1 && selected[0].allocations.length > 0 && selected[0].allocations.every(allocation => validCandidate(allocation.orderId));
    }))));
  const taxReady = !reverseCharge || (reverseChargeConfirmed && taxEvidence.trim().length >= 3);
  const orderIds = [...new Set([
    ...(proposal?.lineComparisons.filter(line => line.status === "MATCHED").map(line => line.orderId!) ?? []),
    ...selectedAncillaryOptions.flatMap(option => option.allocations.map(allocation => allocation.orderId)),
  ])];
  const orderProjects = new Set(proposal?.candidates.filter(candidate => orderIds.includes(candidate.orderId)).map(candidate => candidate.projectId));
  const conflictingProjectIds = [...new Set(proposal?.projectMatches?.flatMap(match =>
    match.project && !orderProjects.has(match.project.id) ? [match.project.id] : []))];
  const projectReady = !conflictingProjectIds.length || (projectReviewReason.trim().length >= 5
    && !/[\u0000-\u001f\u007f]/.test(projectReviewReason.trim()));
  const mayConvert = canWrite && proposalSafe && !convertError;
  const mayConvertDirect = canWrite && !!directInvoiceSha256 && data?.status === "REVIEW_REQUIRED" && validationReady;
  const dirty = Boolean(projectReviewReason || taxEvidence || reverseChargeConfirmed || ancillaryConfirmed || Object.keys(ancillarySelections).length);
  const controlsDisabled = converting || Boolean(convertError) || !canWrite;
  const convert = async () => {
    if (!mayConvert || inFlight.current || !proposal || !result || !taxReady || !ancillaryReady || !projectReady) return;
    inFlight.current = true; setConverting(true);
    try {
      const { procurementApi } = await import("@/services/api/procurement.api");
      if (!mounted.current) return;
      await procurementApi.convertDocumentInboxToSupplierInvoice(itemId, {
        expectedOrderVersions: orderIds.map(orderId => ({ orderId, version: proposal.candidates.find(candidate => candidate.orderId === orderId)!.orderVersion })),
        ancillaryCostSelections: proposal.ancillaryCostSuggestions.map(suggestion => ({
          invoiceLineNumber: suggestion.invoiceLineNumber, allocationMethod: ancillarySelections[suggestion.invoiceLineNumber],
        })),
        ancillaryCostConfirmation: proposal.ancillaryCostSuggestions.length ? "CONFIRM_ANCILLARY_COST_ALLOCATIONS" : undefined,
        taxTreatment: reverseCharge ? "REVERSE_CHARGE_13B" : "STANDARD",
        taxEvidence: reverseCharge ? taxEvidence.trim() : undefined,
        reverseChargeConfirmation: reverseCharge ? "CONFIRM_REVERSE_CHARGE_13B" : undefined,
        ...(conflictingProjectIds.length ? { projectReview: { reason: projectReviewReason.trim(), conflictingProjectIds } } : {}),
        confirmation: "CREATE_SUPPLIER_INVOICE_FROM_INBOX",
      });
    } catch (caught) {
      if (!mounted.current) return;
      const details = typeof caught === "object" && caught && "details" in caught ? (caught as { details?: { error?: string } }).details : undefined;
      setConvertError(details?.error === "version_conflict"
        ? "Die Bestellung wurde inzwischen geändert. Bitte Ansicht schließen und erneut prüfen."
        : details?.error === "document_inbox_project_review_required"
          ? "Die Bauvorhaben-Zuordnung muss erneut geprüft werden. Bitte Ansicht schließen und erneut öffnen."
        : details?.error === "document_inbox_already_linked"
          ? "Dieser Beleg wurde bereits übernommen. Bitte Ansicht schließen und Bestand aktualisieren."
          : "Übernahme nicht bestätigt. Möglicherweise wurde der Prüfstand geändert oder die Verbindung unterbrochen. Bitte schließen, Bestand aktualisieren und erneut prüfen; nicht blind erneut übernehmen.");
      setConverting(false); inFlight.current = false;
      return;
    }
    if (!mounted.current) return;
    // Only a confirmed server success closes the view. A subsequent refresh error
    // must not turn it into a failed conversion with a repeatable mutation button.
    onClose();
    try { await onCreated(); } catch { /* Reopening the inbox refreshes its state. */ }
  };

  return <DocumentDialog open onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title={`Erkannte Rechnungsdaten · ${label}`}
    description="Rechnungsdaten prüfen – keine Freigabe und keine Zahlung."
    summary="Keine Freigabe / Zahlung."
    busy={converting} dirty={dirty} cancelLabel="Schließen"
    footer={mayConvert ? <Button type="button" disabled={converting || !taxReady || !ancillaryReady || !projectReady} onClick={() => void convert()}>{converting ? "Wird übernommen…" : "Als Eingangsrechnung übernehmen"}</Button> : null}>
    <div className="dialog-container min-w-0 space-y-5 text-sm [overflow-wrap:anywhere]">
      {!data && !error && <p role="status">Rechnungsdaten und Belegabgleich werden geladen…</p>}
      {error && <div role="alert" className="space-y-3 rounded-lg border p-4"><p>Die erkannten Rechnungsdaten und der Abgleich konnten nicht vollständig geladen werden. Keine Übernahme möglich.</p><Button type="button" variant="outline" onClick={() => setRevision(value => value + 1)}>Erneut prüfen</Button></div>}
      {result && proposal && <>
        {mayConvertDirect && <section className="space-y-2 rounded-lg border p-4">
          <Button type="button" className="h-auto min-h-10 whitespace-normal" variant="outline" disabled={converting || !!convertError} onClick={() => setDirectOpen(true)}>Ohne Bestellung zuordnen</Button>
          <p className="text-xs text-muted-foreground">Für Rechnungen, zu denen keine Bestellung vorliegt.</p>
        </section>}
        <section aria-label="Prüfstand der Eingangsrechnung" className="space-y-3 rounded-lg border bg-muted/20 p-4">
          <div className="flex flex-wrap items-start justify-between gap-2"><h3 className="text-base font-semibold leading-6">{proposalSafe ? "Abgleich plausibel – noch nicht übernommen" : mayConvertDirect ? "Bestellbezug klären" : "Klärung erforderlich – Übernahme gesperrt"}</h3><Badge className="max-w-full whitespace-normal" variant="outline">{extractionFormatLabels[result.format]}</Badge></div>
          <p className="font-medium">{show(result.invoiceNumber)} · {show(result.supplierName)}</p>
          <p><span className="text-muted-foreground">Nächster Schritt: </span>{!canWrite ? "Nur lesender Zugriff" : !proposalSafe ? "Angaben klären" : !taxReady || !ancillaryReady || !projectReady ? "Bestätigungen ergänzen" : "Zur Prüfung übernehmen"}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">Original, Beträge und Positionen vergleichen. Die Übernahme legt eine Eingangsrechnung zur Prüfung an. Die spätere Rechnungsfreigabe bleibt ein eigener Schritt.</p>
        </section>

        <section aria-label="Erkannte Rechnungsdaten" className="space-y-3 rounded-lg border p-4">
          <h3 className="text-base font-semibold leading-6">Daten aus dem Original</h3>
          {(result.format === "OCR" || result.format === "PDF_TEXT") && <p className="rounded-md bg-muted/40 p-3 text-xs leading-relaxed">Automatisch aus einem unstrukturierten Beleg gelesen. Zahlen, Steuerfall, Lieferant, Bestellbezug und jede Position müssen mit dem Original verglichen werden.{Number.isFinite(result.confidence) ? ` Erkennungssicherheit: ${quantity(result.confidence * 100)} %; keine Freigabesicherheit.` : ""}</p>}
          {result.missingFields.length > 0 && <p className="rounded-md border border-amber-300/60 bg-amber-500/10 p-3">Bitte ergänzen oder prüfen: {[...new Set(result.missingFields.map(field => missingFieldLabels[field] ?? "Weitere Pflichtangabe"))].join(", ")}. Fehlende Werte werden hier nicht automatisch ergänzt.</p>}
          <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Rechnungsnummer</dt><dd className="font-medium">{show(result.invoiceNumber)}</dd></div>
            <div><dt className="text-muted-foreground">Lieferant</dt><dd className="font-medium">{show(result.supplierName)}</dd></div>
            <div><dt className="text-muted-foreground">Rechnungsdatum</dt><dd>{show(result.invoiceDate)}</dd></div>
            <div><dt className="text-muted-foreground">Fällig am</dt><dd>{show(result.dueDate)}</dd></div>
            <div><dt className="text-muted-foreground">Bestellbezug</dt><dd>{[...new Set(result.orderReferences)].join(", ") || "Nicht erkannt"}</dd></div>
            <div><dt className="text-muted-foreground">Leitweg-/Käuferreferenz</dt><dd>{show(result.buyerReference)}</dd></div>
          </dl>
          {result.projectReferences?.length ? <div className="space-y-2 border-t pt-3">
            <h4 className="font-medium">Bauvorhaben aus dem Beleg</h4>
            <ul className="space-y-1">
              {result.projectReferences.map(reference => {
                const match = proposal.projectMatches?.find(entry => entry.reference === reference);
                return <li key={reference}><span className="font-medium">{reference}</span> · {match?.project
                  ? `${match.project.number} · ${match.project.name}`
                  : match?.ambiguous ? "Mehrere passende Bauvorhaben" : "Kein eindeutiges Bauvorhaben gefunden"}</li>;
              })}
            </ul>
            <p className="text-xs text-muted-foreground">Die Kosten folgen den bestätigten Bestellungen. Im Einkauf können Sie Rechnungsdaten auch manuell zur passenden Bestellung erfassen.</p>
            {conflictingProjectIds.length > 0 && proposalSafe && <label className="block space-y-2 rounded-md border border-amber-500/60 p-3">
              <span className="block font-medium">Das erkannte Bauvorhaben weicht von der Bestellung ab</span>
              <span className="block text-xs">Wenn die Bestellung sachlich korrekt ist, begründen Sie die Zuordnung vor der Übernahme.</span>
              <textarea data-autosave-ignore className="w-full rounded-md border bg-background p-2" maxLength={240} rows={2}
                value={projectReviewReason} onChange={event => setProjectReviewReason(event.target.value)} disabled={controlsDisabled} />
            </label>}
          </div> : null}
          <dl className="grid min-w-0 gap-3 border-t pt-3 dialog-sm:grid-cols-3">
            <div><dt className="text-muted-foreground">Netto</dt><dd className="tabular-nums">{money(result.netAmount, result.currency)}</dd></div>
            <div><dt className="text-muted-foreground">Steuer{result.taxRate !== undefined ? ` · ${quantity(result.taxRate)} %` : ""}</dt><dd className="tabular-nums">{money(result.taxAmount, result.currency)}</dd></div>
            <div><dt className="text-muted-foreground">Brutto</dt><dd className="font-semibold tabular-nums">{money(result.grossAmount, result.currency)}</dd></div>
          </dl>
        </section>

        {(data.eInvoiceValidation || ["UBL", "CII", "ZUGFERD"].includes(result.format)) && <section aria-label="Normprüfung" className="space-y-3 rounded-lg border p-4">
          <h3 className="text-base font-semibold leading-6">Normprüfung</h3>
          {data.eInvoiceValidation ? <>
            <p className={data.eInvoiceValidation.accepted ? "font-medium" : "font-medium text-destructive"}>Normprüfung {data.eInvoiceValidation.standard}: {data.eInvoiceValidation.accepted ? "bestanden" : "nicht bestanden"}</p>
            <p className="text-xs text-muted-foreground">Technische Prüfung des E-Rechnungsformats; keine Bestätigung der Leistung oder steuerlichen Einordnung.</p>
            <details className="rounded-md border p-3"><summary className="min-h-8 cursor-pointer font-medium">Prüfberichte und Regelstand</summary>
              <p className="mt-2 text-xs">Regelstand {data.eInvoiceValidation.policy.validatorConfigurationRelease ?? "unbekannt"} · geprüft {new Date(data.eInvoiceValidation.validatedAt).toLocaleString("de-DE")}</p>
              <div className="mt-3 flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={reportBusy} onClick={() => void downloadValidationReport('xml')}>XML-Prüfbericht</Button><Button type="button" size="sm" variant="outline" disabled={reportBusy} onClick={() => void downloadValidationReport('html')}>HTML-Prüfbericht</Button></div>
              {reportError && <p role="alert" className="mt-2 text-destructive">Der Prüfbericht konnte nicht geladen werden. Die Rechnung wurde nicht geändert.</p>}
            </details>
          </> : <p className="text-destructive">Die verpflichtende Normprüfung fehlt. Eine Übernahme ist gesperrt.</p>}
        </section>}

        <section aria-label="Erkannte Rechnungspositionen" className="min-w-0 space-y-3">
          <h3 className="text-base font-semibold leading-6">Erkannte Positionen ({result.positions.length})</h3>
          {result.positions.length ? <ol className="space-y-2">{result.positions.map((position, index) => <li key={`${position.lineNumber}-${index}`} className="min-w-0 space-y-2 rounded-lg border p-4">
            <div className="grid min-w-0 gap-2 dialog-sm:grid-cols-[minmax(0,1fr)_auto]"><div className="min-w-0"><p className="text-xs text-muted-foreground">Pos. {position.lineNumber}</p><p className="whitespace-pre-wrap font-semibold">{position.description}</p></div><p className="font-medium tabular-nums dialog-sm:text-right">{money(position.netAmount, result.currency)}</p></div>
            <p className="text-xs text-muted-foreground">{quantity(position.quantity)} {position.unit ?? ""}{position.unitPrice !== undefined ? ` × ${money(position.unitPrice, result.currency)}` : " · Einzelpreis nicht erkannt"}</p>
            {position.priceBasis && <p className="text-xs text-muted-foreground">Originalpreis: {money(position.priceBasis.amount, result.currency)} je {quantity(position.priceBasis.quantity)} {position.priceBasis.unit ?? position.unit ?? ""} · {position.priceBasis.reviewRequired ? "Preisbasis muss geprüft werden" : "Einzelpreis auf eine Einheit umgerechnet"}</p>}
          </li>)}</ol> : <p className="rounded-lg border p-4 text-muted-foreground">Keine Positionen erkannt.</p>}
        </section>

        <section aria-label="Automatischer Belegabgleich" className="min-w-0 space-y-3 rounded-lg border p-4">
          <h3 className="text-base font-semibold leading-6">Automatischer Belegabgleich</h3>
          <p>{proposal.decision === "LIKELY_MULTI_MATCH" ? `Sammelrechnung mit ${proposal.orderAllocations.length} passenden Bestellungen erkannt` : proposal.decision === "LIKELY_MATCH" ? `Wahrscheinliche Bestellung: ${proposal.recommendedOrderNumber}` : proposal.decision === "REVIEW_REQUIRED" ? `Mögliche Bestellung: ${proposal.recommendedOrderNumber ?? "noch offen"} – Klärung erforderlich` : "Keine Bestellung konnte sicher zugeordnet werden."}</p>
          {proposal.documentChecks.length > 0 && <ul className="space-y-2">{proposal.documentChecks.map((check, index) => <li key={`${check.code}-${index}`} className={check.severity === "INFO" ? "rounded-md bg-muted/40 p-3" : check.severity === "BLOCKED" ? "rounded-md border border-destructive/50 bg-destructive/5 p-3" : "rounded-md border border-amber-300/60 bg-amber-500/10 p-3"}><span className="font-medium">{check.severity === "INFO" ? "Hinweis: " : check.severity === "BLOCKED" ? "Gesperrt: " : "Prüfen: "}</span>{check.message}</li>)}</ul>}
          {proposal.orderAllocations.length > 1 && <div className="space-y-2 border-t pt-3"><p className="font-medium">Vorgeschlagene Aufteilung</p>{proposal.orderAllocations.map(allocation => <p key={allocation.orderId}>{allocation.orderNumber}: {money(allocation.allocatedNetAmount, result.currency)} · {allocation.lineCount} Position(en)</p>)}</div>}
          {proposal.candidates.length > 0 && <details className="rounded-md border p-3"><summary className="min-h-8 cursor-pointer font-medium">Bestellbezüge und Lieferbelege ({proposal.candidates.length})</summary><ul className="mt-3 space-y-3">{proposal.candidates.map((candidate, index) => <li key={`${candidate.orderId}-${index}`} className="space-y-1 border-t pt-3"><p className="font-medium">{candidate.orderNumber} · {candidate.supplierName}</p><p className="text-xs text-muted-foreground">Bestellrevision {candidate.orderVersion} · {candidate.score} Abgleichpunkte (keine Freigabe)</p>{candidate.reasons.length > 0 && <p className="text-xs text-muted-foreground">{candidate.reasons.join(" · ")}</p>}<p className="text-xs">{candidate.deliveryNoteNumbers.length ? `Gebuchte Lieferscheine: ${candidate.deliveryNoteNumbers.join(", ")}` : "Noch kein Lieferanten-Lieferschein gebucht"}</p></li>)}</ul></details>}
          {proposal.lineComparisons.length > 0 && <div className="space-y-2"><h4 className="text-sm font-semibold leading-6">Positionsabgleich</h4><ul className="space-y-2">{proposal.lineComparisons.map((line, index) => <li key={`${line.invoiceLineNumber}-${index}`} className="min-w-0 space-y-2 rounded-md border p-3"><div className="flex flex-wrap items-start justify-between gap-2"><p className="min-w-0 flex-1 basis-40">Pos. {line.invoiceLineNumber} · {line.description}</p><Badge variant={line.status === "BLOCKED" ? "destructive" : line.status === "MATCHED" ? "secondary" : "outline"}>{line.status === "MATCHED" ? "Plausibel" : line.status === "BLOCKED" ? "Gesperrt" : line.status === "UNASSIGNED" ? "Nicht zugeordnet" : "Prüfen"}</Badge></div>
            {line.orderDescription && <p className="text-xs">Bestellung {line.orderNumber ? `${line.orderNumber} · ` : ""}{line.orderDescription}</p>}
            {line.availableQuantity !== undefined && <p className="text-xs">Frei geliefert: {quantity(line.availableQuantity)} · Rechnungsmenge: {quantity(line.invoiceQuantity)} · bereits berechnet: {quantity(line.alreadyInvoicedQuantity)}</p>}
            <p className="text-xs text-muted-foreground">{line.reason}</p>
          </li>)}</ul><p className="text-xs text-muted-foreground">„Frei geliefert“ ist der gebuchte Wareneingang abzüglich bereits anderweitig berechneter Mengen – nicht die noch ausstehende Liefermenge.</p></div>}
          {canWrite && !proposalSafe && <p className="rounded-md border border-amber-300/60 bg-amber-500/10 p-3">Eine Übernahme ist erst möglich, wenn Pflichtfelder, Bestellung, Summen und sämtliche Positionen eindeutig passen. Offene Angaben müssen vorher geklärt werden.</p>}
        </section>

        {proposal.ancillaryCostSuggestions.length > 0 && <section aria-label="Nebenkosten verteilen" className="min-w-0 space-y-3 rounded-lg border p-4">
          <h3 className="text-base font-semibold leading-6">Nebenkosten bewusst verteilen</h3><p className="text-xs text-muted-foreground">Wählen Sie für jede Position einen sachlich passenden Schlüssel. Nichts ist vorgewählt. Der Server berechnet die Cent-Beträge neu und speichert Auswahl und Prüfer.</p>
          {proposal.ancillaryCostSuggestions.map((suggestion, index) => <fieldset key={`${suggestion.invoiceLineNumber}-${index}`} disabled={controlsDisabled} className="min-w-0 space-y-2 rounded-md border p-3"><legend className="px-1 font-medium">Verteilung für Position {suggestion.invoiceLineNumber}</legend>
            <div className="flex flex-wrap justify-between gap-2"><p className="font-medium">{ancillaryTypeLabels[suggestion.costType]}</p><p className="tabular-nums">{money(suggestion.netAmount, result.currency)}</p></div><p className="text-xs text-muted-foreground">{suggestion.description}</p>
            {suggestion.options.map(option => <label key={option.method} className="flex min-h-11 min-w-0 cursor-pointer items-start gap-3 rounded-md border p-3"><input type="radio" data-autosave-ignore className="mt-1 shrink-0" name={`ancillary-${suggestion.invoiceLineNumber}`} checked={ancillarySelections[suggestion.invoiceLineNumber] === option.method} onChange={() => { setAncillarySelections(current => ({ ...current, [suggestion.invoiceLineNumber]: option.method })); setAncillaryConfirmed(false); }} /><span className="min-w-0"><span className="font-medium">{ancillaryMethodLabels[option.method]}{option.method === suggestion.recommendedMethod ? " · Vorschlag" : ""}</span>{option.allocations.map(allocation => <span key={allocation.orderId} className="mt-1 block text-xs">{allocation.orderNumber}{allocation.projectId ? ` · Projekt ${allocation.projectId}` : " · ohne Projekt"}: {money(allocation.allocatedNetAmount, result.currency)} ({quantity(allocation.sharePercent)} %)</span>)}</span></label>)}
          </fieldset>)}
          <label className="flex min-h-11 items-start gap-3 rounded-md border p-3"><Checkbox data-autosave-ignore disabled={controlsDisabled} checked={ancillaryConfirmed} onCheckedChange={checked => setAncillaryConfirmed(checked === true)} /><span>Ich habe Verteilung und Projektbezug geprüft und bestätige die ausgewählten Nebenkostenschlüssel.</span></label>
          <p className="text-xs text-muted-foreground">Nebenkosten bleiben bis zur ausdrücklichen Auswahl und Bestätigung des Verteilungsschlüssels gesperrt.</p>
        </section>}

        {canWrite && reverseCharge && proposalSafe && <section aria-label="Steuerfall bestätigen" className="space-y-3 rounded-lg border p-4">
          <h3 className="text-base font-semibold leading-6">§ 13b vor der Übernahme bestätigen</h3><p className="text-xs text-muted-foreground">0 % allein ist kein Nachweis für § 13b. Der Steuerfall wird nicht automatisch bestätigt.</p>
          <label className="block space-y-2"><span className="font-medium">Nachweis für § 13b</span><Input data-autosave-ignore disabled={converting || !canWrite} readOnly={Boolean(convertError)} value={taxEvidence} onChange={event => { if (controlsDisabled || inFlight.current) return; setTaxEvidence(event.target.value); setReverseChargeConfirmed(false); }} maxLength={500} placeholder="Nachweis oder Prüfgrund angeben" /></label>
          <label className="flex min-h-11 items-start gap-3"><Checkbox data-autosave-ignore disabled={controlsDisabled} checked={reverseChargeConfirmed} onCheckedChange={checked => setReverseChargeConfirmed(checked === true)} /><span>Ich habe den Steuerfall geprüft und bestätige die Steuerschuldnerschaft des Leistungsempfängers nach § 13b UStG.</span></label>
        </section>}
        {convertError && <div role="alert" className="space-y-2 rounded-lg border border-destructive/50 bg-destructive/5 p-4"><p>{convertError}</p>{dirty ? <p className="text-xs">Die lokalen Prüfangaben bleiben hier sichtbar. Sie werden nicht automatisch zwischengespeichert.</p> : null}</div>}
        {!canWrite && <p className="text-xs text-muted-foreground">Schreibgeschützte Ansicht. Es wird keine Eingangsrechnung angelegt.</p>}
      </>}
    </div>
    {directOpen && canWrite && directInvoiceSha256 && result && <DirectSupplierInvoiceDialog itemId={itemId} label={label} sha256={directInvoiceSha256}
      extraction={result} projectMatches={proposal?.projectMatches}
      onClose={() => setDirectOpen(false)} onCreated={async () => { onClose(); await onCreated(); }} />}
  </DocumentDialog>;
}
