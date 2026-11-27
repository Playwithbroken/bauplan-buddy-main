import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { procurementApi, type ProcurementOrderOptions, type SupplierOrderDocumentReview } from '@/services/api/procurement.api';

const key = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
const unitKey = (value: string) => ['stk', 'stück', 'stueck', 'pcs', 'c62'].includes(key(value).replace(/\.$/, '')) ? 'piece' : key(value).replace(/\.$/, '');
const number = (value: number | null | undefined, digits = 3) => typeof value === 'number' && Number.isFinite(value) ? new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits }).format(value) : 'Ungeklärt';
const money = (value: number | null | undefined, currency?: string, missingCurrency = 'Währung ungeklärt') => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'Ungeklärt';
  const options = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  try { if (currency) return new Intl.NumberFormat('de-DE', { ...options, style: 'currency', currency }).format(value); } catch { /* Never invent a currency. */ }
  return `${new Intl.NumberFormat('de-DE', options).format(value)} · ${currency || missingCurrency}`;
};
const isoDate = (value: string | undefined | null) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value);
const date = (value: string | undefined | null) => isoDate(value) ? value!.split('-').reverse().join('.') : 'Nicht erkannt';
const labels: Record<string, string> = {
  MIXED_DOCUMENT: 'Mehrere Dokumentarten in einer Datei. Bitte getrennte Belege verwenden.',
  HEADER_NOT_UNIQUE: 'Kopfangaben sind mehrfach oder widersprüchlich vorhanden.',
  UNSUPPORTED_POSITION_COLUMNS: 'Die Positionsspalten werden noch nicht sicher unterstützt.',
  UNREADABLE_POSITION: 'Mindestens eine Position konnte nicht vollständig gelesen werden.',
  INVALID_POSITION: 'Eine Position enthält ungültige oder widersprüchliche Werte.',
  DOCUMENT_NUMBER_MISSING: 'Die Belegnummer fehlt.', DOCUMENT_DATE_MISSING: 'Das Belegdatum fehlt oder ist ungültig.',
  SUPPLIER_MISSING: 'Der Lieferant wurde nicht eindeutig erkannt.', CURRENCY_UNCLEAR: 'Die Währung ist nicht eindeutig.',
  NET_AMOUNT_MISSING: 'Die Nettosumme wurde nicht eindeutig erkannt.', POSITIONS_MISSING_OR_TOO_MANY: 'Es werden 1 bis 100 vollständig lesbare Positionen benötigt.',
  TOTAL_MISMATCH: 'Die Positionssumme stimmt nicht mit der Nettosumme überein.',
  DELIVERY_DATE_UNRESOLVED: 'Der Liefertermin ist unklar, beispielsweise nur als Kalenderwoche angegeben.',
  DELIVERY_DATE_MISSING: 'Ein Liefertermin fehlt. Die App erfindet keinen Termin.',
  ORDER_REFERENCE_NOT_UNIQUE: 'Die Bestellreferenz fehlt oder ist nicht eindeutig.', TEXT_CONFIDENCE_REVIEW: 'Die Texterkennung ist zu unsicher.',
  ORDER_NOT_UNIQUE: 'Es wurde keine eindeutige Bestellung gefunden.', SUPPLIER_MISMATCH: 'Der Lieferant stimmt nicht mit der Bestellung überein.',
  ORDER_NOT_DISPATCHED: 'Die Bestellung ist noch nicht als bestellt dokumentiert.', DISPATCH_MISSING: 'Ein Nachweis der versendeten Bestellung fehlt.',
  DISPATCH_EVIDENCE_INVALID: 'Der Bestellversandnachweis ist nicht verlässlich.', DISPATCH_REVISION_NOT_CURRENT: 'Die Bestätigung bezieht sich auf eine ältere, geänderte Bestellfassung.',
  POSITION_NOT_UNIQUE: 'Eine Position ist nicht eindeutig zugeordnet.', ORDER_POSITIONS_MISSING: 'Nicht alle Bestellpositionen sind in der Bestätigung enthalten.',
  ORDER_SEARCH_LIMIT_REACHED: 'Der Bestellbestand ist zu groß für eine vollständige automatische Suche.',
  QUANTITY_CHANGED: 'Menge abweichend', PRICE_CHANGED: 'Preis abweichend', DELIVERY_DATE_CHANGED: 'Liefertermin abweichend',
  CURRENCY_CHANGED: 'Währung abweichend', TOTAL_CHANGED: 'Nettosumme abweichend',
};
type Props = { itemId: string; fileName: string; canWrite: boolean; onClose: () => void; onBooked: () => Promise<void> };
export default function OrderDocumentReviewDialog(props: Props) {
  return <OrderDocumentReviewContent key={props.itemId} {...props} />;
}
function OrderDocumentReviewContent({ itemId, fileName, canWrite, onClose, onBooked }: Props) {
  const projectReadoutId = useId();
  const [review, setReview] = useState<SupplierOrderDocumentReview | null>(null);
  const [options, setOptions] = useState<ProcurementOrderOptions | null>(null);
  const [projectId, setProjectId] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [loadingFailed, setLoadingFailed] = useState(false);
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (saved || inFlight.current) return;
    let active = true;
    setReview(null); setOptions(null); setLoadingFailed(false); setOptionsFailed(false); setConfirmed(false); setProjectId('');
    void (async () => {
      try {
        const result = await procurementApi.getOrderDocumentReview(itemId);
        if (!active) return;
        if (result.itemId !== itemId) { setLoadingFailed(true); return; }
        setReview(result);
        if (result.extraction.kind === 'PURCHASE_ORDER' && canWrite && result.bookingEnabled && result.schemaReady) {
          try {
            const masterData = await procurementApi.getOrderOptions({ retries: 0 });
            if (active) setOptions(masterData);
          } catch { if (active) setOptionsFailed(true); }
        }
      } catch { if (active) setLoadingFailed(true); }
    })();
    return () => { active = false; };
  }, [itemId, canWrite, saved, revision]);
  const document = review?.extraction;
  const isOrder = document?.kind === 'PURCHASE_ORDER';
  const supplierMatches = options?.suppliers.filter(supplier => key(supplier.name) === key(document?.supplierName ?? '')) ?? [];
  const mappedLines = document?.positions.map(position => {
    const matches = options?.inventoryItems.filter(item => key(item.name) === key(position.description) && unitKey(item.unit) === unitKey(position.unit)) ?? [];
    return { position, itemId: matches.length === 1 ? matches[0].id : null };
  }) ?? [];
  const masterDataValid = supplierMatches.length === 1 && mappedLines.length > 0 && mappedLines.every(line => line.itemId)
    && new Set(mappedLines.map(line => line.itemId)).size === mappedLines.length;
  const headerReady = document && Boolean(document.documentNumber && isoDate(document.documentDate) && document.supplierName && document.currency
    && Number.isFinite(document.netAmount) && document.netAmount! >= 0 && document.positions.length > 0 && document.positions.length <= 100
    && new Set(document.positions.map(position => position.lineNumber)).size === document.positions.length
    && document.positions.every(position => Number.isSafeInteger(position.lineNumber) && position.lineNumber > 0 && position.description && position.unit
      && Number.isFinite(position.quantity) && position.quantity > 0 && Number.isFinite(position.unitPrice) && position.unitPrice >= 0 && Number.isFinite(position.netAmount) && position.netAmount >= 0));
  const comparisonFor = (position: SupplierOrderDocumentReview['extraction']['positions'][number]) => {
    if (!review?.proposal || !document || document.positions.filter(other => other.lineNumber === position.lineNumber).length !== 1) return null;
    const matches = review.proposal.lines.filter(line => line.lineNumber === position.lineNumber);
    const line = matches.length === 1 ? matches[0] : null;
    return line?.orderLineId && key(line.description) === key(position.description) && unitKey(line.unit) === unitKey(position.unit)
      && line.quantity === position.quantity && line.unitPrice === position.unitPrice && line.netAmount === position.netAmount
      && line.orderedQuantity !== null && Number.isFinite(line.orderedQuantity) && line.orderedQuantity > 0
      && line.orderedUnitPrice !== null && Number.isFinite(line.orderedUnitPrice) && line.orderedUnitPrice >= 0
      && isoDate(line.confirmedExpectedDate) && line.confirmedExpectedDate === (position.expectedDate ?? document.expectedDate)
      ? line : null;
  };
  const confirmationReady = document && review?.proposal?.decision === 'READY_FOR_CONFIRMATION'
    && review.proposal.orderId && review.proposal.dispatchId && Number.isSafeInteger(review.proposal.expectedOrderVersion) && review.proposal.expectedOrderVersion! > 0
    && Number.isSafeInteger(review.proposal.dispatchOrderVersion) && review.proposal.dispatchOrderVersion! > 0
    && review.proposal.lines.length === document.positions.length && document.positions.every(position => comparisonFor(position))
    && new Set(review.proposal.lines.map(line => line.orderLineId)).size === review.proposal.lines.length;
  const projectReady = !projectId || options?.projects.filter(project => project.id === projectId).length === 1;
  const selectedProject = projectId && projectReady ? options?.projects.find(project => project.id === projectId) : undefined;
  const reasons = [...new Set([...(document?.reviewReasons ?? []), ...(review?.proposal?.reasons ?? [])])];
  const maySave = canWrite && review?.bookingEnabled && review.schemaReady && headerReady && review.sha256 && review.extractionHash
    && !reasons.length && !loadingFailed && !optionsFailed && !saved && !error
    && (isOrder ? masterDataValid && projectReady : confirmationReady);
  const save = async () => {
    if (!review || !document || !maySave || !confirmed || inFlight.current) return;
    inFlight.current = true; setSaving(true);
    let success = false;
    try {
      if (isOrder) {
        await procurementApi.createOrder({ supplierId: supplierMatches[0].id, currency: document.currency!,
          ...(document.expectedDate ? { expectedDate: document.expectedDate } : {}),
          ...(projectId ? { projectId, deliveryAddress: options?.projects.find(project => project.id === projectId)?.deliveryAddress || undefined } : {}),
          sourceDocument: { itemId, expectedSha256: review.sha256, expectedExtractionHash: review.extractionHash, confirmation: 'IMPORT_PURCHASE_ORDER_DOCUMENT' },
          lines: mappedLines.map(({ itemId: inventoryItemId, position }) => ({ inventoryItemId: inventoryItemId!, quantity: position.quantity, unitPrice: position.unitPrice,
            ...(position.expectedDate ? { requiredDate: position.expectedDate } : {}) })),
        });
      } else {
        const proposal = review.proposal!;
        await procurementApi.importSupplierConfirmation(itemId, { orderId: proposal.orderId!, dispatchId: proposal.dispatchId!, expectedOrderVersion: proposal.expectedOrderVersion!,
          expectedSha256: review.sha256, expectedExtractionHash: review.extractionHash, confirmation: 'IMPORT_SUPPLIER_CONFIRMATION_DOCUMENT' });
      }
      if (!mounted.current) return;
      setSaved(true); setLoadingFailed(false); setConfirmed(false); success = true;
    } catch { if (mounted.current) setError('Übernahme nicht bestätigt. Bitte schließen, den Serverbestand aktualisieren und Beleg sowie Bestellung erneut prüfen. Nicht blind erneut übernehmen.'); }
    finally { inFlight.current = false; if (mounted.current) setSaving(false); }
    // Refresh is separate from the write. A failed refresh must never offer a duplicate booking.
    if (success && mounted.current) try { await onBooked(); }
    catch { if (mounted.current) setError('Übernahme gespeichert, Übersicht nicht aktualisiert. Nicht erneut übernehmen; Serverbestand neu laden.'); }
  };
  const masterDataLoading = isOrder && canWrite && review?.bookingEnabled && review.schemaReady && !options && !optionsFailed;
  const comparisonCurrencyChanged = review?.proposal?.deviations.includes('CURRENCY_CHANGED');
  const dirty = !saved && (confirmed || Boolean(projectId));
  return <DocumentDialog open onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title={document ? isOrder ? 'Bestellung aus Datei übernehmen' : 'Lieferanten-AB prüfen' : 'Bestellung / Lieferanten-AB prüfen'}
    description="Angaben mit dem Original prüfen. Die Übernahme versendet nichts und bucht keinen Warenempfang."
    summary="Belegdaten prüfen."
    busy={saving} dirty={dirty} cancelLabel="Schließen"
    footer={maySave ? <Button type="button" disabled={!confirmed || saving} onClick={() => void save()}>{saving ? 'Wird übernommen…' : isOrder ? 'Bestellung zur Freigabe übernehmen' : 'Lieferanten-AB übernehmen'}</Button> : null}>
    <div className="dialog-container min-w-0 space-y-5 text-sm [overflow-wrap:anywhere]">
      <p className="text-xs text-muted-foreground">{fileName}</p>
      {!review && !loadingFailed && <p role="status">Datei wird ausgelesen…</p>}
      {loadingFailed && !saved && <p role="alert" className="rounded-lg border p-4">Beleg konnte nicht sicher gelesen werden. Unterstützte PDF-/Bilddatei, Dokumentart und Serververbindung prüfen. Es wurde nichts übernommen.</p>}
      {optionsFailed && !saved && <p role="alert" className="rounded-lg border p-4">Die Firmenstammdaten konnten nicht vollständig geladen werden. Eine Zuordnung oder Übernahme ist nicht möglich. Es wurde nichts übernommen.</p>}
      {!saved && !error && (loadingFailed || optionsFailed) && <Button type="button" variant="outline" onClick={() => setRevision(value => value + 1)}>Erneut prüfen</Button>}
      {saved && <p role="status" className="rounded-lg border bg-muted/20 p-4">{isOrder ? 'Bestellung zur Freigabe angelegt.' : 'Lieferantenbestätigung gespeichert. Die Bestellung wurde nicht kommerziell geändert.'} Der Originalbeleg bleibt verknüpft.</p>}
      {error && <div role="alert" className="space-y-2 rounded-lg border border-destructive/40 p-4"><p>{error}</p>{dirty && <p className="text-xs">Die lokale Zuordnung und Prüfbestätigung bleiben hier sichtbar. Sie werden nicht automatisch zwischengespeichert.</p>}</div>}
      {review?.schemaReady === false && <p role="alert" className="rounded-lg border p-4">Das erforderliche Datenbankupdate für unveränderliche Belegnachweise fehlt. Auslesen ist möglich; die Übernahme bleibt gesperrt.</p>}
      {document && <>
        {!saved && <section aria-label="Prüfstand des Bestellbelegs" className="space-y-3 rounded-lg border bg-muted/20 p-4"><h3 className="text-base font-semibold leading-6">{!canWrite ? 'Schreibgeschützte Belegprüfung' : masterDataLoading ? 'Firmenstammdaten werden geprüft' : maySave ? 'Zuordnung plausibel – noch nicht übernommen' : 'Prüfpunkte klären'}</h3>
          <p className="font-medium">{document.documentNumber || 'Belegnummer nicht erkannt'} · {document.supplierName || 'Lieferant nicht erkannt'}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">{isOrder ? 'Die Bestelldatei wird erst nach Ihrer Bestätigung als Bestellung zur Freigabe angelegt. Dokumentpreise werden verwendet, keine abweichenden Katalogpreise.' : 'Der Vergleich bezieht sich auf den dokumentierten Bestellversand. Abweichungen werden festgehalten, nicht automatisch in Mengen, Preise oder Wunschtermine der Bestellung übernommen.'}</p>
        </section>}
        <section aria-label="Erkannte Bestellbelegdaten" className="space-y-3 rounded-lg border p-4"><h3 className="text-base font-semibold leading-6">Daten aus dem Original</h3>
          <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
            <div><dt className="text-muted-foreground">Belegnummer</dt><dd>{document.documentNumber || 'Nicht erkannt'}</dd></div>
            <div><dt className="text-muted-foreground">Lieferant</dt><dd>{document.supplierName || 'Nicht erkannt'}</dd></div>
            <div><dt className="text-muted-foreground">Belegdatum</dt><dd>{date(document.documentDate)}</dd></div>
            <div><dt className="text-muted-foreground">Vergleichsgrundlage</dt><dd>{isOrder ? 'Importierte Bestelldatei' : review?.proposal?.dispatchOrderVersion ? `Versendete Bestellrevision ${review.proposal.dispatchOrderVersion}` : 'Kein belastbarer Versandnachweis'}</dd></div>
            <div><dt className="text-muted-foreground">Bestellbezug</dt><dd>{review?.proposal?.orderNumber ?? ([...new Set(document.orderReferences)].join(', ') || 'Nicht erkannt')}</dd></div>
            <div><dt className="text-muted-foreground">Nettosumme laut Beleg</dt><dd className="font-semibold tabular-nums">{money(document.netAmount, document.currency)}</dd></div>
          </dl>
        </section>
        {reasons.length > 0 && <div role="alert" className="space-y-2 rounded-lg border p-4"><p className="font-semibold">Klärung erforderlich – keine Übernahme.</p><ul className="list-disc space-y-1 pl-5">{reasons.map(reason => <li key={reason}>{labels[reason] || 'Weitere fachliche Prüfung erforderlich.'}</li>)}</ul></div>}
        {!isOrder && canWrite && !confirmationReady && !reasons.length && !saved && <p role="alert" className="rounded-lg border p-4">Die Positionszuordnung oder der Versandnachweis ist nicht vollständig und eindeutig. Keine Übernahme möglich.</p>}
        {review?.proposal?.deviations.length ? <section aria-label="Lieferantenabweichungen" className="space-y-3 rounded-lg border border-amber-300/60 bg-amber-500/10 p-4"><h3 className="text-base font-semibold leading-6">Abweichungen zur versendeten Bestellung</h3><ul className="list-disc space-y-1 pl-5">{[...new Set(review.proposal.deviations)].map(value => <li key={value}>{labels[value] || 'Weitere Abweichung prüfen'}</li>)}</ul><p>Die Bestätigung wird als abweichend dokumentiert. Mengen, Preise und Wunschtermine der Bestellung bleiben unverändert.</p></section> : null}
        {document.positions.length === 0 && <p className="rounded-lg border p-4">Keine vollständig erkannten Positionen. Keine Übernahme möglich.</p>}
        {document.positions.map((position, index) => {
          const comparison = comparisonFor(position);
          return <section key={`${position.lineNumber}-${index}`} aria-label={`Position ${position.lineNumber}: ${position.description}`} className="min-w-0 space-y-3 rounded-lg border p-4">
            <div className="flex min-w-0 flex-wrap items-start justify-between gap-2"><div className="min-w-0 flex-1 basis-40"><p className="text-xs text-muted-foreground">Position {position.lineNumber}</p><h3 className="whitespace-pre-wrap text-base font-semibold leading-6">{position.description}</h3></div><Badge className="max-w-full whitespace-normal" variant="outline">{isOrder ? options ? mappedLines[index]?.itemId ? 'Artikel zugeordnet' : 'Artikel ungeklärt' : masterDataLoading ? 'Stammdaten werden geprüft' : 'Kein Stammdatenabgleich' : !comparison ? 'Zuordnung ungeklärt' : comparison.deviations.length ? 'Abweichend' : 'Zugeordnet'}</Badge></div>
            <dl className="grid min-w-0 gap-3 rounded-md bg-muted/30 p-3 dialog-sm:grid-cols-2">
              {!isOrder && <div><dt className="text-muted-foreground">Bestellt laut Versandnachweis</dt><dd className="tabular-nums">{comparison ? `${number(comparison.orderedQuantity)} ${position.unit}` : 'Ungeklärt'}</dd></div>}
              <div><dt className="text-muted-foreground">{isOrder ? 'Menge laut Datei' : 'Bestätigt laut Beleg'}</dt><dd className="tabular-nums">{number(position.quantity)} {position.unit}</dd></div>
              {!isOrder && <div><dt className="text-muted-foreground">Bestellpreis netto je Einheit</dt><dd className="tabular-nums">{comparison ? comparisonCurrencyChanged ? money(comparison.orderedUnitPrice, undefined, 'Bestellwährung im Versandnachweis prüfen') : money(comparison.orderedUnitPrice, document.currency) : 'Ungeklärt'}</dd></div>}
              <div><dt className="text-muted-foreground">{isOrder ? 'Nettopreis je Einheit laut Datei' : 'Bestätigter Nettopreis je Einheit'}</dt><dd className="tabular-nums">{money(position.unitPrice, document.currency)}</dd></div>
              <div><dt className="text-muted-foreground">Liefertermin laut Beleg</dt><dd>{date(position.expectedDate ?? document.expectedDate)}</dd></div>
              <div><dt className="text-muted-foreground">Positionsnetto laut Beleg</dt><dd className="tabular-nums">{money(position.netAmount, document.currency)}</dd></div>
            </dl>
            {comparison?.deviations.length ? <p className="text-xs font-medium">{[...new Set(comparison.deviations)].map(value => labels[value] || 'Weitere Abweichung prüfen').join(' · ')}</p> : null}
            {[position.unitPrice, comparison?.orderedUnitPrice].some(value => typeof value === 'number' && Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) > 0.00001) && <details className="rounded-md border p-3"><summary className="min-h-8 cursor-pointer font-medium">Genauere Rechenwerte je Einheit</summary><p className="mt-2 text-xs">Laut Beleg: {number(position.unitPrice, 4)} {document.currency || 'Währung ungeklärt'}{comparison ? ` · Bestellt: ${number(comparison.orderedUnitPrice, 4)} ${comparisonCurrencyChanged ? '(Bestellwährung prüfen)' : document.currency || 'Währung ungeklärt'}` : ''}. Die Anzeige rundet Geldbeträge, nicht die hinterlegten Rechenwerte.</p></details>}
          </section>;
        })}
        {document.positions.length > 0 && <p className="text-xs leading-relaxed text-muted-foreground">Genannte Liefertermine sind Angaben aus dem Beleg, kein Nachweis einer tatsächlichen Lieferung. Ein Wareneingang wird separat erfasst.</p>}
        {isOrder && canWrite && !saved && <section aria-label="Bestellzuordnung" className="space-y-3 rounded-lg border p-4"><h3 className="text-base font-semibold leading-6">Bestellung zuordnen</h3>
          {options && !masterDataValid && <p role="alert">Lieferant oder Artikel sind nicht eindeutig im Firmenbestand vorhanden. Zuerst Stammdaten klären; die App legt keine Artikel oder Lieferanten auf Verdacht an.</p>}
          <label className="block space-y-2"><span>Zuordnung der importierten Bestellung</span><select aria-label="Zuordnung der importierten Bestellung" aria-describedby={selectedProject ? projectReadoutId : undefined} data-autosave-ignore disabled={saving || Boolean(error) || !options} className="min-h-11 w-full min-w-0 max-w-full rounded-md border bg-background px-3" value={projectId} onChange={event => { if (saving || error || saved || !canWrite || inFlight.current) return; setProjectId(event.target.value); setConfirmed(false); }}>
            <option value="">Unternehmen (ohne Projekt)</option>{options?.projects.map(project => <option key={project.id} value={project.id}>{project.number} · {project.name}</option>)}</select></label>
          {selectedProject && <div role="note" aria-label="Gewähltes Projekt" data-selected-project className="space-y-1 rounded-md bg-muted/30 p-3 [overflow-wrap:anywhere]"><div id={projectReadoutId} className="space-y-1"><p className="whitespace-pre-wrap">{selectedProject.number} · {selectedProject.name}</p>{selectedProject.deliveryAddress && <p className="whitespace-pre-wrap text-xs text-muted-foreground">Lieferadresse: {selectedProject.deliveryAddress}</p>}</div></div>}
          <p className="text-xs text-muted-foreground">Ohne Projektauswahl bleibt die Bestellung dem Unternehmen zugeordnet. Ein Wechsel erfordert eine neue Bestätigung.</p>
        </section>}
        {(maySave || (!saved && Boolean(error) && confirmed)) && <section aria-label="Übernahme prüfen und bestätigen" className="space-y-3 rounded-lg border bg-muted/20 p-4"><h3 className="text-base font-semibold leading-6">Übernahme bewusst bestätigen</h3><label className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-1 h-4 w-4 !min-h-0 !min-w-0 shrink-0" data-autosave-ignore checked={confirmed} disabled={saving || Boolean(error)} onChange={event => { if (!maySave || saving || inFlight.current) return; setConfirmed(event.target.checked); }} aria-label="Belegübernahme bestätigen" />
          <span>Ich habe Lieferant, Positionen, Mengen, Preise, Termine und Zuordnung mit dem Original geprüft{review?.proposal?.deviations.length ? ' und bestätige die Dokumentation der gezeigten Abweichungen' : ''}. Es wird kein Warenempfang gebucht.</span></label></section>}
        {!canWrite && <p className="text-muted-foreground">Schreibgeschützte Ansicht – keine Übernahme.</p>}
      </>}
    </div>
  </DocumentDialog>;
}
