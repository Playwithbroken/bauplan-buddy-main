import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DocumentDialog } from '@/components/invoice/DocumentDialog';
import { procurementApi, type DeliveryNoteReview } from '@/services/api/procurement.api';
import DeliveryNoteAllocation from './DeliveryNoteAllocation';

const messages: Record<string, string> = {
  QUANTITY_EXCEEDS_OPEN: 'Die Liefermenge überschreitet die noch offene Bestellmenge.',
  POSITION_NOT_UNIQUE: 'Eine Position ist nicht eindeutig zugeordnet.',
  ORDER_NOT_UNIQUE: 'Keine eindeutige Bestellung gefunden.',
  SUPPLIER_MISMATCH: 'Der Lieferant stimmt nicht überein.',
  UNIT_MISMATCH: 'Die Einheiten stimmen nicht überein.',
  DELIVERY_NOTE_ALREADY_RECEIVED: 'Diese Lieferscheinnummer wurde bereits erfasst.',
  TEXT_CONFIDENCE_REVIEW: 'Die Texterkennung ist zu unsicher.',
  ORDER_NOT_RECEIVABLE: 'Die Bestellung kann derzeit keinen Wareneingang erhalten.',
  MULTIPLE_ORDERS_REQUIRE_ALLOCATION: 'Mehrere Bestellungen müssen positionsweise zugeordnet werden.',
  SINGLE_ORDER_REFERENCE_REQUIRED: 'Eine eindeutige Bestellreferenz fehlt.',
  ORDER_SEARCH_LIMIT_REACHED: 'Die Bestellsuche ist unvollständig. Manuelle Klärung erforderlich.',
  UNSUPPORTED_QUANTITY_COLUMNS: 'Die Mengenspalten müssen manuell geprüft werden.',
};

type Props = { itemId: string; label: string; canWrite: boolean; onClose: () => void; onBooked: () => Promise<void> };
export default function DeliveryNoteReviewDialog(props: Props) {
  return <DeliveryNoteReviewContent key={props.itemId} {...props} />;
}
function DeliveryNoteReviewContent({ itemId, label, canWrite, onClose, onBooked }: Props) {
  const [review, setReview] = useState<DeliveryNoteReview | null>(null);
  const [failed, setFailed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [booking, setBooking] = useState(false);
  const [bookingError, setBookingError] = useState(false);
  const [booked, setBooked] = useState(false);
  const [revision, setRevision] = useState(0);
  const [allocationDirty, setAllocationDirty] = useState(false);
  const inFlight = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    let active = true;
    setReview(null); setFailed(false); setConfirmed(false); setAllocationDirty(false);
    void procurementApi.getDeliveryNoteReview(itemId).then(value => {
      if (!active) return;
      if (value.itemId !== itemId) setFailed(true); else setReview(value);
    })
      .catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [itemId, revision]);
  const referenceCount = new Set(review?.extraction.orderReferences ?? []).size;
  const multipleOrders = referenceCount > 1;
  const singleReferenceReady = review?.proposal.decision === 'READY_FOR_CONFIRMATION'
    && referenceCount === 1 && review.extraction.positions.length > 0
    && review.proposal.orderId && review.proposal.expectedOrderVersion !== null;
  const remainingFor = (position: DeliveryNoteReview['extraction']['positions'][number]): number | null => {
    if (!singleReferenceReady || !review || !Number.isSafeInteger(position.lineNumber) || position.lineNumber < 1
      || !Number.isFinite(position.deliveredQuantity) || position.deliveredQuantity <= 0
      || review.extraction.positions.filter(other => other.lineNumber === position.lineNumber).length !== 1) return null;
    const matches = review.proposal.lines.filter(line => line.deliveryLineNumber === position.lineNumber);
    const line = matches.length === 1 ? matches[0] : null;
    return line?.orderLineId && !line.issues.length && line.deliveredQuantity === position.deliveredQuantity
      && line.remainingQuantity !== null && Number.isFinite(line.remainingQuantity) && line.remainingQuantity >= 0 ? line.remainingQuantity : null;
  };
  const singleReady = singleReferenceReady && review.proposal.lines.length === review.extraction.positions.length
    && review.extraction.positions.every(position => remainingFor(position) !== null);
  const mayBook = canWrite && review?.bookingEnabled && singleReady && !bookingError && !booked;
  const book = async () => {
    if (!mayBook || !confirmed || !review || inFlight.current) return;
    inFlight.current = true; setBooking(true);
    try {
      await procurementApi.bookDeliveryNoteReceipt(itemId, { orderId: review.proposal.orderId!,
        expectedOrderVersion: review.proposal.expectedOrderVersion!, expectedSha256: review.sha256,
        expectedExtractionHash: review.extractionHash, confirmation: 'CONFIRM_DELIVERY_NOTE_GOODS_RECEIPT' });
    } catch {
      if (!mounted.current) return;
      setBookingError(true); setBooking(false); inFlight.current = false;
      return;
    }
    if (!mounted.current) return;
    setBooked(true); setBooking(false); setConfirmed(false); inFlight.current = false;
    // A refresh failure must not present the successful booking as failed or offer a retry.
    try { await onBooked(); } catch { /* Success remains visible; reopen the board to refresh. */ }
  };
  return <DocumentDialog open onOpenChange={open => { if (!open && !inFlight.current) onClose(); }}
    title={`Lieferschein prüfen · ${label}`} description="Erkannte Daten mit dem tatsächlichen Warenempfang vergleichen. Erst die ausdrückliche Bestätigung bucht einen Wareneingang."
    summary="Warenempfang prüfen."
    busy={booking} dirty={!booked && (confirmed || allocationDirty)} cancelLabel="Schließen"
    footer={mayBook ? <Button type="button" disabled={!confirmed || booking} onClick={() => void book()}>{booking ? 'Wird gebucht…' : 'Wareneingang verbindlich buchen'}</Button> : null}>
    <div className="dialog-container min-w-0 space-y-5 text-sm [overflow-wrap:anywhere]">
      {bookingError && <div role="alert" className="space-y-2 rounded-lg border border-destructive/40 p-4"><p>Buchung nicht bestätigt. Möglicherweise wurde der Prüfstand geändert oder die Verbindung unterbrochen. Bitte schließen, Bestand aktualisieren und erneut prüfen; nicht blind erneut buchen.</p><p className="text-xs">Die lokalen Prüfangaben bleiben hier sichtbar. Sie werden nicht automatisch zwischengespeichert.</p></div>}
      {booked && <p role="status" className="rounded-lg border bg-muted/20 p-4">{multipleOrders ? 'Sammel-Wareneingang erfolgreich gebucht.' : 'Wareneingang erfolgreich gebucht.'} Der Originalbeleg ist verknüpft. Bei veralteter Anzeige bitte den Bestand aktualisieren.</p>}
      {!review && !failed && <p role="status">Original wird ausgelesen und mit Bestellungen verglichen…</p>}
      {failed && <div role="alert" className="space-y-3 rounded-lg border p-4"><p>Der Lieferschein konnte nicht geprüft werden. Möglicherweise ist der Beleg nicht verfügbar, nicht lesbar oder kein unterstützter Lieferschein. Bitte Original und Dokumentart prüfen.</p><Button type="button" variant="outline" onClick={() => setRevision(value => value + 1)}>Erneut prüfen</Button></div>}
      {review && <>
        <section className="space-y-3 rounded-lg border bg-muted/20 p-4" aria-label="Erkannte Belegdaten"><h3 className="text-base font-semibold leading-6">Daten aus dem Original</h3><dl className="grid min-w-0 grid-cols-1 gap-3 text-sm dialog-sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Lieferschein</dt><dd>{review.extraction.deliveryNoteNumber || 'Nicht erkannt'}</dd></div>
          <div><dt className="text-muted-foreground">Lieferdatum</dt><dd>{review.extraction.deliveryDate || 'Nicht erkannt'}</dd></div>
          <div><dt className="text-muted-foreground">Lieferant</dt><dd>{review.extraction.supplierName || 'Nicht erkannt'}</dd></div>
          <div><dt className="text-muted-foreground">Bestellbezug</dt><dd>{[...new Set(review.extraction.orderReferences)].join(', ') || 'Nicht erkannt'}</dd></div>
        </dl><p className="text-xs text-muted-foreground">Erkennung ist noch kein Nachweis des tatsächlichen Warenempfangs. Original und Ware müssen geprüft werden.</p></section>
        {!booked && !multipleOrders && <section aria-label="Prüfstand" className="space-y-3 rounded-lg border p-4"><p className="font-semibold">{bookingError ? 'Buchungsstand unbestätigt – Bestand aktualisieren.' : singleReady
          ? 'Zuordnung plausibel – noch nicht gebucht.' : 'Klärung erforderlich – keine Buchung.'}</p>
          {review.proposal.reasons.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm">{[...new Set(review.proposal.reasons)].map(reason => <li key={reason}>{messages[reason] || 'Weitere fachliche Prüfung erforderlich.'}</li>)}</ul>}
        </section>}
        <section className="min-w-0 space-y-3" aria-label="Erkannte Lieferpositionen"><h3 className="text-base font-semibold leading-6">Erkannte Lieferpositionen</h3>
          {review.extraction.positions.length === 0 ? <p className="rounded-lg border p-4">Keine Lieferpositionen erkannt. Keine Wareneingangsbuchung möglich.</p> : <div className="overflow-x-auto rounded-lg border" role="region" aria-label="Lieferpositionen, bei Bedarf seitlich scrollen" tabIndex={0}><table className="w-full min-w-[560px] text-left text-sm">
            <caption className="sr-only">Erkannte Mengen ohne Preise, noch kein tatsächlicher Empfangsnachweis</caption>
            <thead className="bg-muted/30"><tr><th scope="col" className="whitespace-nowrap p-3">Pos.</th><th scope="col" className="p-3">Bezeichnung</th><th scope="col" className="p-3 text-right">Laut Beleg geliefert</th>{!multipleOrders && <th scope="col" className="p-3 text-right">Rest laut Abgleich</th>}</tr></thead>
            <tbody>{review.extraction.positions.map((position, index) => {
              const remaining = remainingFor(position);
              return <tr key={`${position.lineNumber}-${index}`} className="border-t align-top">
                <td className="p-3 tabular-nums">{position.lineNumber}</td><th scope="row" className="min-w-44 whitespace-pre-wrap p-3 font-normal">{position.description}</th>
                <td className="whitespace-nowrap p-3 text-right tabular-nums">{quantity(position.deliveredQuantity)} {position.unit}</td>
                {!multipleOrders && <td className="whitespace-nowrap p-3 text-right tabular-nums">{remaining === null ? 'Ungeklärt' : `${quantity(remaining)} ${position.unit}`}</td>}
              </tr>;
            })}</tbody>
          </table></div>}
          {review.extraction.positions.length > 0 && <p className="text-xs text-muted-foreground">Positionstabelle bei Bedarf seitlich verschieben.</p>}
          <p className="text-xs leading-relaxed text-muted-foreground">{multipleOrders ? 'Restmengen werden erst nach der positionsweisen Zuordnung zu den Bestellungen unten geprüft.' : 'Restmengen beziehen sich auf die noch offene Bestellmenge nach dieser Lieferung, nicht auf die ursprünglich bestellte Gesamtmenge. Unklare Zuordnungen bleiben offen.'}</p>
          {bookingError && <p className="text-xs text-muted-foreground">Restmengen stammen aus der Prüfung vor dem Buchungsversuch und zeigen keinen bestätigten aktuellen Bestand.</p>}
        </section>
        {!booked && multipleOrders && <DeliveryNoteAllocation key={review.itemId} review={review} canWrite={canWrite} onDirtyChange={setAllocationDirty}
          onBusy={value => { inFlight.current = value; setBooking(value); }} onBooked={async () => { if (!mounted.current) return; setBooked(true); await onBooked(); }} />}
        {(mayBook || (!booked && bookingError && confirmed)) && <section className="space-y-2 rounded-lg border bg-muted/20 p-4" aria-label="Warenempfang bestätigen"><h3 className="text-base font-semibold leading-6">Warenempfang bestätigen</h3><label className="flex items-start gap-3 text-sm"><input className="mt-1 shrink-0" type="checkbox" data-autosave-ignore checked={confirmed} disabled={booking || bookingError}
          onChange={event => { if (!mayBook || booking || inFlight.current) return; setConfirmed(event.target.checked); }} /><span>Ich bestätige den tatsächlichen Warenempfang und habe Lieferant, Positionen, Mengen sowie Zustand der Ware geprüft.</span></label></section>}
        {!canWrite && <p className="text-xs text-muted-foreground">Schreibgeschützte Ansicht. Es wird kein Wareneingang gebucht.</p>}
      </>}
    </div>
  </DocumentDialog>;
}
const quantity = (value: number) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 }).format(value);
