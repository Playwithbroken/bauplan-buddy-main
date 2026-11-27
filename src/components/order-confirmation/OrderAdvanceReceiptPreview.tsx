import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { customerOrderConfirmationApi as api, type OrderBillingProgressResponse } from '@/services/api/customerOrderConfirmationApi';
import { documentAmount } from './documentAmount';

type ReceiptPreview = NonNullable<OrderBillingProgressResponse['receiptPreview']>;
const money = (value: string) => `${documentAmount(value)} €`;

export function OrderAdvanceReceiptPreview({ orderId, serviceCompletedOn, onLoaded }: { orderId: string; serviceCompletedOn: string; onLoaded?: (response: OrderBillingProgressResponse | null) => void }) {
  const callback = useRef(onLoaded); callback.current = onLoaded;
  const [loaded, setLoaded] = useState<{ orderId: string; date: string; view: ReceiptPreview } | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const view = loaded?.orderId === orderId && loaded.date === serviceCompletedOn ? loaded.view : null;
  useEffect(() => {
    const request = new AbortController();
    setLoaded(null); setFailed(false);
    callback.current?.(null);
    const timer = setTimeout(() => {
      void api.billingProgress(orderId, request.signal, serviceCompletedOn).then(response => {
        if (request.signal.aborted) return;
        if (!response.receiptPreview || response.receiptPreview.serviceCompletedOn !== serviceCompletedOn) throw new Error('receipt preview mismatch');
        setLoaded({ orderId, date: serviceCompletedOn, view: response.receiptPreview });
        callback.current?.(response);
      }).catch(() => { if (!request.signal.aborted) setFailed(true); });
    }, 250);
    return () => { clearTimeout(timer); request.abort(); callback.current?.(null); };
  }, [orderId, serviceCompletedOn, revision]);

  return <section aria-label="Vorschau nach Zahlungseingängen" className="min-w-0 space-y-3 rounded-lg border p-4 text-sm">
    <h4 className="font-medium">Vorschau nach Zahlungseingängen</h4>
    {!view && !failed && <p role="status">Gebuchte Zahlungen werden zum Leistungsdatum geprüft …</p>}
    {failed && <div role="alert" className="space-y-2"><p>Die Zahlungsvorschau konnte nicht geladen werden.</p><Button type="button" variant="outline" size="sm" onClick={() => setRevision(value => value + 1)}>Zahlungsvorschau neu laden</Button></div>}
    {view && <>
      <ul className="divide-y" aria-label="Zahlungseingänge je Abschlag">{view.advances.map(row => <li key={row.invoiceId} className="min-w-0 space-y-2 py-3">
        <p className="font-medium">{row.number}</p>
        <dl className="grid min-w-0 gap-3 dialog-sm:grid-cols-2">
          <div><dt className="text-muted-foreground">Bisher eingegangen brutto</dt><dd className="tabular-nums">{money(row.receivedGross)}</dd></div>
          <div><dt className="text-muted-foreground">Offener Rest des Abschlags</dt><dd className="tabular-nums">{money(row.outstandingGross)}</dd></div>
          {row.beforeService && <div className="dialog-sm:col-span-2"><dt className="text-muted-foreground">Vor dem Leistungstag eingegangen</dt><dd className="tabular-nums">{money(row.beforeService.net)} netto · {money(row.beforeService.tax)} Steuer · {money(row.beforeService.gross)} brutto</dd></div>}
          {row.onServiceDayGross !== '0.00' && <div><dt className="text-muted-foreground">Am Leistungstag eingegangen</dt><dd className="tabular-nums">{money(row.onServiceDayGross)}</dd></div>}
          {row.afterServiceGross !== '0.00' && <div><dt className="text-muted-foreground">Nach dem Leistungstag eingegangen</dt><dd className="tabular-nums">{money(row.afterServiceGross)}</dd></div>}
        </dl>
      </li>)}</ul>
      {view.state === 'REVIEW' ? <p role="alert">Die Buchungen oder Steuerangaben benötigen einen Abgleich.</p> : view.deducted && view.payable && <dl className="space-y-3 rounded-md bg-muted/30 p-3">
        <div><dt className="text-muted-foreground">Abzug aus Zahlungen vor dem Leistungstag</dt><dd className="tabular-nums">{money(view.deducted.net)} netto · {money(view.deducted.tax)} Steuer · {money(view.deducted.gross)} brutto</dd></div>
        <div><dt>Auftragsbetrag abzüglich dieser Zahlungen</dt><dd className="font-semibold tabular-nums">{money(view.payable.net)} netto · {money(view.payable.tax)} Steuer · {money(view.payable.gross)} brutto</dd></div>
      </dl>}
      {view.state === 'SAME_DAY_REVIEW' && <p>Für Zahlungen am Leistungstag ist zusätzlich der Uhrzeitnachweis erforderlich.</p>}
      {view.advances.some(row => row.afterServiceGross !== '0.00') && <p>Spätere Zahlungseingänge mindern den offenen Zahlbetrag der Schlussrechnung. In der Steuerauskunft werden sie separat von den Vorauszahlungen ausgewiesen.</p>}
      <p className="text-muted-foreground">Bei der Schlussrechnung werden die geprüften Zahlungen abgezogen. Noch offene Abschlagsbeträge werden mit ihrem Versand in die Schlussrechnung übernommen. Weitere Zahlungen gehören dann zur Schlussrechnung.</p>
    </>}
  </section>;
}
