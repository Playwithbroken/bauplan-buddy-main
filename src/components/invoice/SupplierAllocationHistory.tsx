import { Button } from '@/components/ui/button';
import { formatReportMoney } from '@/domain/reportMoney';
import type { SupplierAllocationGroup } from '@/services/api/supplierBankReviewApi';

export function SupplierAllocationHistory({ groups, invoiceId, truncated, onReverse }: {
  groups: SupplierAllocationGroup[]; invoiceId?: string; truncated?: boolean; onReverse?: (group: SupplierAllocationGroup) => void;
}) {
  if (!groups.length) return null;
  return <section className="space-y-3" aria-label="Historie der Zahlungsverteilungen">
    <h3 className="text-base font-semibold">Historie der Zahlungsverteilungen</h3>
    {truncated && <p className="text-sm text-muted-foreground">Die letzten 50 Verteilungen werden angezeigt.</p>}
    <ul className="space-y-2">{groups.map(group => <li key={group.id} className="space-y-2 rounded-lg border p-4 text-sm [overflow-wrap:anywhere]">
      <p className="flex flex-wrap justify-between gap-2 font-semibold"><span>{group.reversal ? 'Verteilung aufgehoben' : 'Verteilung gebucht'}</span><span>{formatReportMoney(group.amount)}</span></p>
      <p>Bankbuchung {group.bookingId}{group.camtDetailNumber !== undefined && ` · Einzelumsatz ${group.camtDetailNumber}`} vom {group.paymentDate.split('-').reverse().join('.')} · {group.bookedBy}</p>
      {group.bookingReason && <p>{group.bookingReason}</p>}
      <ul className="space-y-2">{group.lines.filter(line => !invoiceId || line.invoiceId === invoiceId).map(line => <li key={line.invoiceId} className="space-y-1">
        <div className="flex flex-wrap justify-between gap-2"><span>Rechnung {line.supplierInvoiceNumber}</span><strong className="tabular-nums">{line.discount ? 'Überwiesen ' : ''}{formatReportMoney(line.amount)}</strong></div>
        {line.discount && <p className="text-muted-foreground">Skonto {formatReportMoney(line.discount.amount)} · {line.discount.percent.replace('.', ',')} % auf {formatReportMoney(line.discount.baseAmount)} bis {line.discount.deadline.split('-').reverse().join('.')}</p>}
      </li>)}</ul>
      {group.reversal ? <div className="space-y-1 border-t pt-2"><p>{group.reversal.reversedBy} · {new Date(group.reversal.reversedAt).toLocaleString('de-DE')}</p><p>{group.reversal.reason}</p></div>
        : onReverse && <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => onReverse(group)}>Verteilung aufheben</Button>}
    </li>)}</ul>
  </section>;
}
