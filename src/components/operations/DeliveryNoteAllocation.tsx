import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { procurementApi, type DeliveryNoteReview } from '@/services/api/procurement.api';

const explanations: Record<string, string> = {
  ALLOCATION_INCOMPLETE: 'Nicht alle Lieferpositionen sind zugeordnet.',
  ALLOCATION_TARGET_INVALID: 'Eine ausgewählte Bestellposition gehört nicht zur passenden Bestellung.',
  DELIVERY_POSITION_REUSED: 'Eine Lieferposition wurde mehrfach zugeordnet.',
  ORDER_LINE_REUSED: 'Eine Bestellposition wurde mehrfach verwendet.',
  REFERENCED_ORDER_UNALLOCATED: 'Eine referenzierte Bestellung hat noch keine zugeordnete Lieferposition.',
  QUANTITY_EXCEEDS_OPEN: 'Die Liefermenge überschreitet die offene Bestellmenge.',
  MULTIPLE_SUPPLIERS_NOT_ALLOWED: 'Die Bestellungen gehören zu unterschiedlichen Lieferanten.',
  UNIT_MISMATCH: 'Die Einheiten stimmen nicht überein.',
  POSITION_NOT_UNIQUE: 'Die Position passt nicht eindeutig zur ausgewählten Bestellposition.',
  ORDER_NOT_UNIQUE: 'Eine Bestellreferenz ist nicht eindeutig.',
  ORDER_NOT_RECEIVABLE: 'Eine Bestellung kann derzeit keinen Wareneingang erhalten.',
  DELIVERY_NOTE_ALREADY_RECEIVED: 'Die Lieferscheinnummer wurde bereits erfasst.',
  TEXT_CONFIDENCE_REVIEW: 'Die Texterkennung ist zu unsicher.',
};

type BatchInput = Parameters<typeof procurementApi.bookDeliveryNoteBatch>[1];
const quantity = (value: number | null | undefined) => typeof value === 'number' && Number.isFinite(value)
  ? new Intl.NumberFormat('de-DE', { maximumFractionDigits: 20 }).format(value) : 'ungeklärt';
export default function DeliveryNoteAllocation({ review, canWrite, onBusy, onBooked, onDirtyChange }: {
  review: DeliveryNoteReview; canWrite: boolean; onBusy: (busy: boolean) => void; onBooked: () => Promise<void>; onDirtyChange?: (dirty: boolean) => void;
}) {
  const selectionReadoutId = useId();
  const options = (review.allocationCandidates ?? []).flatMap(order => order.lines.map(line => ({ ...line, orderId: order.orderId, orderNumber: order.number })));
  const [selected, setSelected] = useState<Record<number, string>>({});
  const [result, setResult] = useState<DeliveryNoteReview['multiOrderProposal']>(null);
  const [checking, setChecking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [snapshot, setSnapshot] = useState<BatchInput | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [booking, setBooking] = useState(false);
  const [booked, setBooked] = useState(false);
  const [bookingError, setBookingError] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const bookingLock = useRef(false);
  const request = useRef(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => () => { request.current += 1; }, []);
  useEffect(() => { onDirtyChange?.(!booked && (confirmed || Object.values(selected).some(value => value !== ''))); }, [selected, confirmed, booked, onDirtyChange]);
  const complete = review.extraction.positions.length > 0 && review.extraction.positions.every((_, index) => selected[index] !== undefined && selected[index] !== '');
  const check = async () => {
    if (!complete || checking || booking || booked || bookingError) return;
    const sequence = ++request.current; setChecking(true); setFailed(false); setResult(null); setConfirmed(false); setSnapshot(null);
    try {
      const assignments = review.extraction.positions.map((position, index) => {
        const target = options[Number(selected[index])];
        return { deliveryLineNumber: position.lineNumber, orderId: target.orderId, orderLineId: target.orderLineId };
      });
      const response = await procurementApi.reviewDeliveryNoteAllocation(review.itemId, {
        expectedSha256: review.sha256, expectedExtractionHash: review.extractionHash,
        assignments,
      });
      if (response.itemId !== review.itemId || response.sha256 !== review.sha256 || response.extractionHash !== review.extractionHash) throw new Error('delivery_review_changed');
      if (sequence === request.current) {
        setResult(response.multiOrderProposal); setAllowed(response.multiOrderBookingEnabled === true);
        if (response.multiOrderProposal?.decision === 'READY_FOR_CONFIRMATION') setSnapshot({
          assignments, expectedSha256: response.sha256, expectedExtractionHash: response.extractionHash,
          expectedOrderVersions: response.multiOrderProposal.expectedOrderVersions, confirmation: 'CONFIRM_MULTI_ORDER_GOODS_RECEIPT',
        });
      }
    } catch { if (sequence === request.current) setFailed(true); }
    finally { if (sequence === request.current) setChecking(false); }
  };
  const mayBook = canWrite && allowed && snapshot && !booked && !bookingError;
  const book = async () => {
    if (!mayBook || !confirmed || !snapshot || bookingLock.current) return;
    bookingLock.current = true; setBooking(true); onBusy(true);
    try {
      await procurementApi.bookDeliveryNoteBatch(review.itemId, snapshot);
    } catch {
      if (!mounted.current) return;
      setBookingError(true); setSnapshot(null); setBooking(false); onBusy(false); bookingLock.current = false;
      return;
    }
    if (!mounted.current) return;
    setBooked(true); setConfirmed(false); setBooking(false); onBusy(false);
    try { await onBooked(); } catch { /* A refresh error must not offer another booking. */ }
  };
  return <section className="min-w-0 space-y-3 rounded-lg border p-4 [overflow-wrap:anywhere]" aria-label="Mehrere Bestellungen zuordnen">
    <h3 className="text-base font-semibold leading-6">Lieferpositionen mehreren Bestellungen zuordnen</h3>
    <p className="text-sm">Jede Lieferposition genau einer Bestellposition zuordnen. Diese Prüfung speichert und bucht nichts.</p>
    {review.extraction.positions.map((position, index) => {
      const target = selected[index] !== undefined && selected[index] !== '' ? options[Number(selected[index])] : undefined;
      const readoutId = `${selectionReadoutId}-${index}`;
      return <div key={`${position.lineNumber}-${index}`} className="space-y-2 text-sm"><label className="block space-y-1">
      <span>Zuordnung Position {position.lineNumber} · {position.description} · {quantity(position.deliveredQuantity)} {position.unit}</span>
      <select className="min-h-11 w-full min-w-0 max-w-full rounded-md border bg-background p-2" data-autosave-ignore disabled={checking || booking || booked || bookingError}
        aria-describedby={target ? readoutId : undefined}
        value={selected[index] ?? ''} onChange={event => { if (checking || booking || booked || bookingError || bookingLock.current) return; request.current += 1; setSelected(previous => ({ ...previous, [index]: event.target.value })); setResult(null); setFailed(false); setSnapshot(null); setConfirmed(false); }}>
        <option value="">Bestellposition auswählen</option>
        {options.map((target, targetIndex) => <option key={`${target.orderId}-${target.orderLineId}`} value={targetIndex}>
          {target.orderNumber} · {target.description} · offen {quantity(target.openQuantity)} {target.unit}
        </option>)}
      </select>
    </label>{target && <div role="note" aria-label={`Gewählte Bestellposition für Lieferposition ${position.lineNumber}`} data-selected-order-line className="rounded-md bg-muted/30 p-3 [overflow-wrap:anywhere]"><div id={readoutId} className="space-y-1"><p className="whitespace-pre-wrap">{target.orderNumber} · {target.description}</p><p className="text-xs text-muted-foreground">Offen laut Auswahlstand: {quantity(target.openQuantity)} {target.unit}</p></div></div>}</div>;
    })}
    {!booked && !bookingError && <Button type="button" variant="outline" disabled={!complete || checking || booking} onClick={() => void check()}>{checking ? 'Zuordnung wird geprüft…' : 'Zuordnung prüfen'}</Button>}
    {failed && <p role="alert">Zuordnung konnte nicht geprüft werden. Bitte den Dialog neu öffnen und den aktuellen Beleg erneut prüfen.</p>}
    {result && !booked && <div role="status" className="space-y-2 text-sm">
      <p className="font-medium">{bookingError ? 'Buchungsstand unbestätigt – Bestand aktualisieren.' : result.decision === 'READY_FOR_CONFIRMATION' ? 'Mehrbestellungs-Zuordnung plausibel – nicht gebucht.' : 'Mehrbestellungs-Zuordnung muss geklärt werden.'}</p>
      {result.reasons.length > 0 && <ul className="list-disc pl-5">{[...new Set(result.reasons)].map(reason => <li key={reason}>{explanations[reason] || 'Weitere fachliche Prüfung erforderlich.'}</li>)}</ul>}
      {result.lines.map((line, index) => <p key={index}>Position {line.deliveryLineNumber} → {line.orderNumber}: Rest {quantity(line.remainingQuantity)}</p>)}
      {bookingError && <p className="text-xs text-muted-foreground">Restmengen stammen aus der Prüfung vor dem Buchungsversuch und zeigen keinen bestätigten aktuellen Bestand.</p>}
    </div>}
    {(mayBook || (!booked && bookingError && confirmed)) && <label className="flex items-start gap-3 text-sm"><input className="mt-1 shrink-0" type="checkbox" data-autosave-ignore checked={confirmed} disabled={booking || bookingError}
      onChange={event => { if (!mayBook || booking || bookingLock.current) return; setConfirmed(event.target.checked); }} /><span>Ich bestätige den tatsächlichen Warenempfang, den geprüften Warenzustand und die Zuordnung aller Lieferpositionen zu den angezeigten Bestellungen.</span></label>}
    {mayBook && <Button type="button" className="h-auto min-h-11 max-w-full whitespace-normal text-left" disabled={!confirmed || booking} onClick={() => void book()}>{booking ? 'Sammelbuchung läuft…' : 'Alle Wareneingänge gemeinsam buchen'}</Button>}
    {booked && <p role="status">Alle Wareneingänge wurden gemeinsam gebucht und mit dem Original verknüpft.</p>}
    {bookingError && <div role="alert" className="space-y-2 rounded-lg border border-destructive/40 p-4"><p>Sammelbuchung nicht bestätigt. Bitte schließen, Bestand aktualisieren und erneut prüfen; bei einem Verbindungsabbruch nicht blind erneut buchen.</p><p className="text-xs">Die lokalen Prüfangaben bleiben hier sichtbar. Sie werden nicht automatisch zwischengespeichert.</p></div>}
    {!canWrite || !review.multiOrderBookingEnabled ? <p className="text-sm text-muted-foreground">Gemeinsame Buchung hier nicht verfügbar. Schreibberechtigung, Schreibbetrieb und erforderliche Datenbankmigration prüfen.</p> : null}
  </section>;
}
