import { useEffect, useRef, useState, type ReactNode } from 'react';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import InvoicePdfControls from '@/components/invoice/InvoicePdfControls';
import { Button } from '@/components/ui/button';
import { downloadManagementOriginal, getManagementDocument, type ManagementDocument, type ManagementDocumentType } from '@/services/api/managementReportApi';
import { formatReportMoney } from '@/domain/reportMoney';
import { SupplierPayablePanel } from './SupplierPayablePanel';
import { SupplierPaymentHistory } from '@/components/invoice/SupplierPaymentHistory';
import { SupplierAllocationHistory } from '@/components/invoice/SupplierAllocationHistory';

const statuses: Record<string, string> = { DRAFT: 'Entwurf', SENT: 'Versendet', PAID: 'Bezahlt', OVERDUE: 'Überfällig', CANCELLED: 'Storniert', PENDING_REVIEW: 'In Prüfung', APPROVED: 'Freigegeben', REJECTED: 'Abgelehnt' };
const date = (value: string) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(new Date(value + 'T00:00:00Z'));
const currencyMoney = (value: string, currency: string) => currency === 'EUR' ? formatReportMoney(value) : `${value.replace('.', ',')} ${currency}`;
export function ManagementDocumentDialog({ organizationId, type, id, number, expectedAmount, expectedStatus, expectedDueDate, expectedOriginalSha256, outstanding = false, basis, onClose, onRefresh, onPayments, onSupplierPayableChange, returnLabel = 'Schließen', projectCostEvidence }: {
  organizationId: string; type: ManagementDocumentType; id: string; number: string; expectedAmount?: string; expectedStatus?: string; expectedDueDate?: string; outstanding?: boolean; basis: 'net' | 'gross'; onClose: () => void; onRefresh: () => void; onPayments?: () => void; onSupplierPayableChange?: () => void; returnLabel?: string;
  expectedOriginalSha256?: string;
  projectCostEvidence?: { currency: string; originalSha256: string | null; content: ReactNode };
}) {
  const [data, setData] = useState<ManagementDocument | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  const togglePreview = async () => {
    if (previewUrl) { URL.revokeObjectURL(previewUrl); setPreviewUrl(null); return; }
    const controller = request.current;
    if (!data?.original || !controller || previewing) return;
    setPreviewing(true); setDownloadFailed(false);
    try {
      const blob = await downloadManagementOriginal(id, { signal: controller.signal });
      if (controller.signal.aborted || request.current !== controller) return;
      const typed = new Blob([blob], { type: data.original.fileName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : blob.type || 'application/pdf' });
      setPreviewUrl(URL.createObjectURL(typed));
    } catch { if (!controller.signal.aborted) setDownloadFailed(true); }
    finally { if (!controller.signal.aborted) setPreviewing(false); }
  };
  useEffect(() => {
    let active = true; const controller = new AbortController(); request.current = controller;
    setData(null); setFailed(false);
    void getManagementDocument(type, id, { signal: controller.signal }).then(next => {
      if (!active) return;
      if (next.organizationId !== organizationId || (expectedOriginalSha256 && next.original?.sha256 !== expectedOriginalSha256)) setFailed(true);
      else setData(next);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; controller.abort(); request.current = null; };
  }, [organizationId, type, id, revision, expectedOriginalSha256]);
  const download = async () => {
    const controller = request.current;
    if (!data?.original || !controller || downloading) return;
    setDownloading(true); setDownloadFailed(false);
    try {
      const blob = await downloadManagementOriginal(id, { signal: controller.signal });
      if (controller.signal.aborted || request.current !== controller) return;
      if (!(blob instanceof Blob) || blob.size !== data.original.byteSize) throw new Error('Invalid original');
      const url = URL.createObjectURL(blob); const anchor = document.createElement('a');
      anchor.href = url; anchor.download = Array.from(data.original.fileName, character => character.charCodeAt(0) < 32 || character === '/' || character === '\\' ? '_' : character).join(''); anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { if (!controller.signal.aborted) setDownloadFailed(true); }
    finally { if (!controller.signal.aborted) setDownloading(false); }
  };
  const changed = data && (data.currency !== (projectCostEvidence?.currency ?? 'EUR') || (expectedStatus !== undefined && data.status !== expectedStatus)
    || (expectedDueDate !== undefined && data.dueDate !== expectedDueDate)
    || (expectedAmount !== undefined && (outstanding ? data.balanceAmount ?? data.grossAmount : basis === 'gross' ? data.grossAmount : data.netAmount) !== expectedAmount)
    || (projectCostEvidence && (data.original?.sha256 ?? null) !== projectCostEvidence.originalSha256));
  const projectEvidenceVisible = projectCostEvidence && !changed;
  return <DocumentDialog open onOpenChange={open => { if (!open) onClose(); }} title={`Belegdetails · ${number}`} description={type === 'invoice' ? 'Gespeicherte Kundenrechnung mit Positionen und PDF-Ausgabe.' : 'Gespeicherte Lieferantenrechnung mit Positionen und Originaldatei.'} cancelLabel={returnLabel} footer={null}>
    {failed ? <div role="alert" className="space-y-3"><p>{expectedOriginalSha256 ? 'Der gespeicherte Originalbeleg konnte nicht bestätigt werden.' : 'Belegdetails konnten nicht geladen werden. Bitte Verfügbarkeit und Berechtigung prüfen.'}</p><Button variant="outline" onClick={() => setRevision(value => value + 1)}>Erneut laden</Button></div> : !data ? <p role="status">Belegdetails werden geladen…</p> : <>
      {changed
        ? <div role="status" className="rounded-lg border border-amber-600/40 bg-amber-500/10 p-3 text-sm"><p>Der Beleg hat sich seit dem Laden der Liste geändert. Hier sehen Sie den aktuellen Stand.</p><Button variant="outline" size="sm" className="mt-3" onClick={onRefresh}>Belegnachweis aktualisieren</Button></div> : null}
      {projectEvidenceVisible && projectCostEvidence.content}
      <dl className="grid gap-4 text-sm sm:grid-cols-2">
        <Info name={type === 'invoice' ? 'Kunde' : 'Lieferant'} value={data.partnerName} /><Info name="Status" value={statuses[data.status]} />
        <Info name="Rechnungsdatum" value={date(data.date)} /><Info name="Fälligkeit" value={date(data.dueDate)} />
        {data.reference ? <Info name="Lieferanten-Rechnungsnummer" value={data.reference} /> : null}
        {data.projectName ? <Info name="Projekt" value={data.projectName} /> : null}
        {data.orderNumber ? <Info name="Zugeordnete Hauptbestellung" value={data.orderNumber} /> : null}
        {data.customerOrderNumber ? <Info name="Ihre Bestellnummer" value={data.customerOrderNumber} /> : null}
        {data.customerReference ? <Info name="Ihr Zeichen / Ansprechpartner" value={data.customerReference} /> : null}
      </dl>
      <div className={`grid gap-3 rounded-lg border bg-muted/20 p-4 ${projectEvidenceVisible ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        {!projectEvidenceVisible && <Amount name="Netto" value={data.netAmount} currency={data.currency} />}
        <Amount name="Umsatzsteuer" value={data.taxAmount} currency={data.currency} /><Amount name="Brutto" value={data.grossAmount} currency={data.currency} />
      </div>
      {type === 'invoice' && onPayments ? <section className="space-y-3 rounded-lg border p-4"><h3 className="text-base font-semibold">Zahlungsstand</h3>{data.balanceAmount !== undefined ? <p className="text-sm">Aktuell offen: <span className="font-semibold tabular-nums">{currencyMoney(data.balanceAmount, data.currency)}</span></p> : null}
        {data.partialCorrection && <p className="text-sm [overflow-wrap:anywhere]">Gebuchtes Teilstorno {data.partialCorrection.number} · {currencyMoney(`-${data.partialCorrection.amount}`, data.currency)}</p>}
        {data.transferToFinal && <p className="text-sm [overflow-wrap:anywhere]">Restforderung {currencyMoney(data.transferToFinal.amount,data.currency)} übernommen in Schlussrechnung {data.transferToFinal.number}. Weitere Zahlungseingänge gehören zur Schlussrechnung.</p>}
        <Button variant="outline" onClick={onPayments}>Zahlungseingänge & Restbetrag</Button><p className="text-xs text-muted-foreground">Manuelle Erfassung und Korrekturen ansehen. Kein Bankabgleich.</p></section> : null}
      {data.refundDueAmount&&data.refundDueAmount!=='0.00'?<p className="rounded-lg border p-3 text-sm">
        Ursprünglicher Erstattungsanspruch {currencyMoney(data.refundDueAmount,data.currency)}.{data.outstandingRefundAmount!==undefined?<> Noch zur Erstattung offen: {currencyMoney(data.outstandingRefundAmount,data.currency)}. Erfasste Rückzahlungen: {currencyMoney(data.refundedAmount??'0.00',data.currency)}.</>:<> Die tatsächliche Rückzahlung ist gesondert nachzuweisen.</>}
      </p>:null}
      {data.type === 'supplier_invoice' && <>
        <p className="text-xs leading-relaxed text-muted-foreground">Die Positions- und Kostenansicht verwendet Netto. Umsatzsteuer und Brutto entnehmen Sie dem Original.</p>
        {data.original ? <section className="space-y-3 rounded-lg border p-4"><h3 className="text-base font-semibold">Originaldatei</h3><p className="break-words text-sm text-muted-foreground">{data.original.fileName}</p><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={downloading} onClick={() => void download()}>{downloading ? 'Original wird geladen…' : 'Originaldatei herunterladen'}</Button><Button variant="outline" disabled={previewing} onClick={() => void togglePreview()}>{previewing ? 'Vorschau wird geladen…' : previewUrl ? 'Original-Vorschau ausblenden' : 'Original-Vorschau ansehen'}</Button></div>{previewUrl ? <iframe title={`Originalvorschau ${data.original.fileName}`} src={previewUrl} className="h-[58vh] w-full rounded-md border bg-white" /> : null}{downloadFailed ? <p role="alert" className="text-sm text-destructive">Originaldatei konnte nicht bestätigt werden. Bitte erneut versuchen.</p> : null}</section> : <p className="rounded-lg border p-3 text-sm text-muted-foreground">Zu dieser Eingangsrechnung ist keine Originaldatei gespeichert.</p>}
        {(data.canConfirmPayable || data.payableConfirmation) && <SupplierPayablePanel document={data} signal={request.current?.signal} onReload={() => setRevision(value => value + 1)}
          onConfirmed={onSupplierPayableChange ? value => { setData({ ...data, payableConfirmation: value }); onSupplierPayableChange(); } : undefined} />}
        <SupplierPaymentHistory payments={data.supplierPayments ?? []} truncated={data.supplierPaymentsTruncated} />
        {data.supplierOpenAmount && <p className="text-sm">Aktuell offen <strong>{formatReportMoney(data.supplierOpenAmount)}</strong></p>}
        <SupplierAllocationHistory groups={data.supplierAllocations ?? []} truncated={data.supplierAllocationsTruncated} invoiceId={data.id} />
      </>}
      {data.taxTreatment === 'REVERSE_CHARGE_13B' ? <p className="rounded-lg border p-3 text-sm">§ 13b · Steuerschuldnerschaft des Leistungsempfängers{data.taxNote ? ` · ${data.taxNote}` : ''}</p> : null}
      <section className="space-y-3" aria-label="Gespeicherte Positionen"><h3 className="text-base font-semibold">Positionen</h3>
        {data.lines.length ? <div className="overflow-x-auto rounded-lg border" role="region" aria-label="Belegpositionen, bei Bedarf seitlich scrollen" tabIndex={0}><table className="w-full min-w-[560px] text-sm"><caption className="sr-only">Gespeicherte Belegpositionen · Preise netto in {data.currency}</caption><thead><tr className="border-b bg-muted/30"><th className="p-3 text-left">Bezeichnung / Leistung</th><th className="p-3 text-right">Menge</th><th className="p-3 text-right">Einzelpreis</th><th className="p-3 text-right">Betrag netto</th></tr></thead><tbody>{data.lines.map(line => <tr key={line.id} className="border-b last:border-0"><th scope="row" className="min-w-56 p-3 text-left font-normal">{line.title ? <strong className="mb-1 block">{line.title}</strong> : null}<span className="whitespace-pre-wrap break-words">{line.description}</span></th><td className="whitespace-nowrap p-3 text-right tabular-nums">{line.quantity.replace('.', ',')} {line.unit}</td><td className="whitespace-nowrap p-3 text-right tabular-nums">{currencyMoney(line.unitPrice, data.currency)}*</td><td className="whitespace-nowrap p-3 text-right tabular-nums">{currencyMoney(line.netAmount, data.currency)}</td></tr>)}</tbody></table></div> : <p className="rounded-lg border p-3 text-sm text-muted-foreground">Keine Einzelpositionen gespeichert.</p>}
        {data.lines.length ? <p className="text-xs leading-relaxed text-muted-foreground">* Einzelpreise werden mit zwei Nachkommastellen angezeigt. Gespeicherte Beträge können auf genauer hinterlegten Einzelpreisen und Zu-/Abschlägen beruhen.</p> : null}
      </section>
      {data.ancillaryCosts.length ? <section className="space-y-2"><h3 className="text-base font-semibold">Gespeicherte Nebenkosten</h3><p className="text-xs text-muted-foreground">Im Nettobetrag enthalten; nicht zusätzlich addieren.</p>{data.ancillaryCosts.map((cost, index) => <p key={index} className="flex flex-wrap justify-between gap-2 rounded-lg border p-3 text-sm"><span className="min-w-0 break-words">{cost.description}</span><span className="tabular-nums">{currencyMoney(cost.netAmount, data.currency)}</span></p>)}</section> : null}
      {type === 'invoice' && <InvoicePdfControls id={id} number={data.number} />}
      <p className="text-xs text-muted-foreground">Belegstand: {new Date(data.updatedAt).toLocaleString('de-DE')}</p>
    </>}
  </DocumentDialog>;
}
function Info({ name, value }: { name: string; value: string }) { return <div className="min-w-0 space-y-1"><dt className="text-muted-foreground">{name}</dt><dd className="break-words font-medium">{value}</dd></div>; }
function Amount({ name, value, currency }: { name: string; value: string | null; currency: string }) { return <div className="space-y-1"><p className="text-xs text-muted-foreground">{name}</p><p className="break-words font-semibold tabular-nums">{value === null ? 'Nicht gespeichert' : currencyMoney(value, currency)}</p></div>; }
