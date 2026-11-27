import { Button } from '@/components/ui/button';
import { formatReportMoney } from '@/domain/reportMoney';
import type { SupplierBankPayment } from '@/services/api/supplierBankReviewApi';

const displayDay = (value: string) => value.split('-').reverse().join('.');
const displayTime = (value: string) => new Date(value).toLocaleString('de-DE');

export function SupplierPaymentHistory({ payments, truncated, onReverse }: {
  payments: SupplierBankPayment[]; truncated?: boolean; onReverse?: (payment: SupplierBankPayment) => void;
}) {
  if (!payments.length) return null;
  return <section className="space-y-3" aria-label="Zahlungshistorie">
    <h3 className="text-base font-semibold">Zahlungshistorie</h3>
    {truncated && <p className="text-sm text-muted-foreground">Die letzten 50 Zuordnungen werden angezeigt.</p>}
    <ul className="space-y-2">
      {payments.map(payment => <li key={payment.id} className="min-w-0 space-y-2 rounded-lg border p-4 text-sm [overflow-wrap:anywhere]">
        <p className="flex flex-wrap justify-between gap-2 font-semibold"><span>{payment.reversal ? 'Aufgehoben' : 'Als bezahlt erfasst'}</span><span className="tabular-nums">{formatReportMoney(payment.amount)}</span></p>
        <p>Rechnung {payment.supplierInvoiceNumber} · Bankbuchung {payment.bookingId}{payment.camtDetailNumber !== undefined && ` · Einzelumsatz ${payment.camtDetailNumber}`} vom {displayDay(payment.paymentDate)}</p>
        <p className="text-muted-foreground">Erfasst am {displayTime(payment.bookedAt)} · {payment.bookedBy}</p>
        {payment.bookingReason && <p>{payment.bookingReason}</p>}
        {payment.reversal ? <div className="border-t pt-2"><p className="text-muted-foreground">Aufgehoben am {displayTime(payment.reversal.reversedAt)} · {payment.reversal.reversedBy}</p><p>{payment.reversal.reason}</p></div>
          : onReverse && <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => onReverse(payment)}>Zahlungszuordnung aufheben</Button>}
      </li>)}
    </ul>
  </section>;
}
