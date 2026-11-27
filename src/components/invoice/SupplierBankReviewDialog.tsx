import { useEffect, useState } from 'react';
import { ManagementDocumentDialog } from '@/components/dashboard/ManagementDocumentDialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatReportMoney } from '@/domain/reportMoney';
import { getSupplierBankReview, type SupplierBankCandidate, type SupplierBankEntry, type SupplierBankReview, type SupplierBankReviewFilters } from '@/services/api/supplierBankReviewApi';
import { ApiError } from '@/services/apiClient';
import { DocumentDialog } from './DocumentDialog';
import { SupplierPaymentAction, type SupplierPaymentSelection } from './SupplierPaymentAction';
import { SupplierPaymentHistory } from './SupplierPaymentHistory';
import { SupplierAllocationReviewDialog } from './SupplierAllocationReviewDialog';
import { SupplierAllocationHistory } from './SupplierAllocationHistory';

const date = (value: string) => value.split('-').reverse().join('.');

export function SupplierBankReviewDialog({ organizationId, entry, onClose }: { organizationId: string; entry: SupplierBankEntry; onClose: () => void }) {
  const [invoiceNumber, setInvoiceNumber] = useState(''), [supplierName, setSupplierName] = useState('');
  const [query, setQuery] = useState<SupplierBankReviewFilters>({});
  const [data, setData] = useState<SupplierBankReview | null>(null), [error, setError] = useState('');
  const [selected, setSelected] = useState<SupplierBankCandidate | null>(null);
  const [paymentAction, setPaymentAction] = useState<SupplierPaymentSelection | null>(null);
  const [notice, setNotice] = useState('');
  const [allocationOpen, setAllocationOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setError(''); setData(null);
    void getSupplierBankReview(organizationId, entry, query, controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result);
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure instanceof ApiError && failure.statusCode === 403
        ? 'Für die Prüfung von Lieferantenrechnungen fehlt die Berechtigung.'
        : 'Die Bankbuchung und ihre Belegvorschläge konnten nicht verlässlich geladen werden.');
    });
    return () => controller.abort();
  }, [organizationId, entry, query]);

  if (selected) return <ManagementDocumentDialog organizationId={organizationId} type="supplier_invoice" id={selected.id} number={selected.number}
    expectedAmount={selected.netAmount} expectedStatus={selected.status} expectedDueDate={selected.dueDate} basis="net"
    onSupplierPayableChange={() => setQuery(previous => ({ ...previous }))}
    returnLabel="Zurück zur Lieferantenprüfung" onClose={() => setSelected(null)} onRefresh={() => { setSelected(null); setQuery({ ...query }); }} />;
  const reloadPayments = () => { setPaymentAction(null); setQuery(previous => ({ ...previous })); };
  const closeAllocation = () => { setAllocationOpen(false); setQuery(previous => ({ ...previous })); };
  if (allocationOpen && data) return <SupplierAllocationReviewDialog review={data} onClose={closeAllocation}
    onSaved={group => {
      setNotice(group.reversal ? 'Verteilung bereits aufgehoben.' : group.lines.some(line => line.discount) ? 'Zahlungsverteilung mit Skonto gebucht.' : 'Zahlungsverteilung gebucht.');
      closeAllocation();
    }} />;
  if (paymentAction && data) return <SupplierPaymentAction review={data} selection={paymentAction} onBack={reloadPayments}
    onSaved={payment => { setNotice(payment.reversal ? 'Zahlungszuordnung aufgehoben.' : 'Lieferantenzahlung erfasst.'); reloadPayments(); }} />;

  return <DocumentDialog open onOpenChange={open => { if (!open) onClose(); }} title={`Lieferantenrechnung prüfen · ${entry.bookingId}`}
    description="Bankausgang und gespeicherte Eingangsrechnung vergleichen." footer={null} cancelLabel="Zurück zur Importliste">
    {notice && <p role="status" className="rounded-lg border p-3 text-sm">{notice}</p>}
    {error ? <div role="alert" className="space-y-2 rounded-lg border p-3 text-sm"><p>{error}</p><Button variant="outline" onClick={() => setQuery({ ...query })}>Erneut laden</Button></div> : !data ? <p role="status">Bankausgang wird geprüft…</p> : <>
      <section className="space-y-2 rounded-lg border p-4" aria-label="Bankausgang">
        <div className="flex flex-wrap items-baseline justify-between gap-2"><h3 className="text-base font-semibold">Bankausgang</h3><strong className="tabular-nums">{formatReportMoney(data.entry.amount)}</strong></div>
        <p className="text-sm">{date(data.entry.bookingDate)}</p>
        <p className="font-medium [overflow-wrap:anywhere]">{data.entry.name || 'Empfängername fehlt'}</p>
        <p className="whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]">{data.entry.purpose || 'Verwendungszweck fehlt'}</p>
      </section>
      <SupplierPaymentHistory payments={data.payments ?? []} truncated={data.paymentsTruncated}
        onReverse={data.canReversePayment ? payment => { setNotice(''); setPaymentAction({ kind: 'reverse', payment }); } : undefined} />
      <SupplierAllocationHistory groups={data.allocations ?? []} truncated={data.allocationsTruncated}
        onReverse={data.canReverseAllocation ? group => { setNotice(''); setPaymentAction({ kind: 'reverseAllocation', group }); } : undefined} />
      {data.occupiedByCustomerRefund ? <p role="status" className="rounded-lg border p-3 text-sm">Diese Bankbuchung ist bereits in einer Kundenrückzahlung erfasst. Prüfe zuerst deren Zuordnung.</p> : <>
        <form className="space-y-3" onSubmit={event => { event.preventDefault(); setQuery({ invoiceNumber: invoiceNumber.trim(), supplierName: supplierName.trim() }); }}>
          <div className="grid gap-3 dialog-sm:grid-cols-2">
            <label className="min-w-0 space-y-2 text-sm">Genaue Rechnungsnummer<Input value={invoiceNumber} maxLength={128} onChange={event => setInvoiceNumber(event.target.value)} /></label>
            <label className="min-w-0 space-y-2 text-sm">Genauer Lieferantenname<Input value={supplierName} maxLength={200} onChange={event => setSupplierName(event.target.value)} /></label>
          </div>
          <Button type="submit" variant="outline" className="h-auto min-h-11 w-full whitespace-normal dialog-sm:w-auto">Belege suchen</Button>
        </form>
        <section className="space-y-3" aria-label="Belegvorschläge">
          <h3 className="text-base font-semibold">{data.filters.invoiceNumber || data.filters.supplierName ? 'Suchergebnisse' : 'Treffer aus dem Verwendungszweck'}</h3>
          <p className="text-sm text-muted-foreground">Vergleiche den Bankbetrag mit dem bestätigten Zahlbetrag laut Original.</p>
          {!data.payments?.some(payment => !payment.reversal) && !data.allocations?.some(group => !group.reversal) && <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => { setNotice(''); setAllocationOpen(true); }}>Teil- und Sammelzahlung prüfen</Button>}
          {data.requiresProcurementWrite && <p className="rounded-lg border p-3 text-sm">Für die Zahlungserfassung braucht diese Firma die Schreibfreigabe im zentralen Einkauf.</p>}
          {data.candidatesTruncated && <p className="rounded-lg border p-3 text-sm">Die ersten 20 Treffer werden angezeigt. Grenze die Suche mit Rechnungsnummer und Lieferantenname ein.</p>}
          {data.candidates.length ? <ul className="space-y-3">{data.candidates.map(row => <li key={row.id} className="min-w-0 space-y-2 rounded-lg border p-4 text-sm">
            <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0 [overflow-wrap:anywhere]"><strong>{row.invoiceNumber}</strong><p>{row.supplierName}</p></div><Badge variant={row.status === 'PAID' ? 'secondary' : 'outline'}>{row.status === 'PAID' ? 'Als bezahlt erfasst' : 'Freigegeben'}</Badge></div>
            <p>Rechnung {date(row.invoiceDate)} · fällig {date(row.dueDate)} · {formatReportMoney(row.netAmount)} netto</p>
            {row.payableAmount ? <p className="break-words">Zahlbetrag bestätigt · <strong className="tabular-nums">{formatReportMoney(row.payableAmount)}</strong>{row.status === 'APPROVED'
              ? <> · {data.entry.amount.slice(1) === (row.openAmount ?? row.payableAmount) ? 'Bankbetrag stimmt überein' : 'Bankbetrag weicht ab'}</> : null}</p>
              : <p className="text-muted-foreground">Zahlbetrag noch nicht bestätigt</p>}
            {row.status === 'APPROVED' && row.openAmount && row.openAmount !== row.payableAmount && <p>Aktuell offen <strong>{formatReportMoney(row.openAmount)}</strong></p>}
            {row.paidOn && <p>Als bezahlt erfasst am {date(row.paidOn)}</p>}
            <div className="flex flex-wrap gap-2">{row.referenceInPurpose && <Badge variant="outline">Nummer im Verwendungszweck</Badge>}
              <Badge variant="outline">{row.recipientMatches ? 'Empfängername stimmt überein' : 'Empfängername prüfen'}</Badge>
              {data.entry.bookingDate < row.invoiceDate && <Badge variant="outline">Bankdatum vor Rechnungsdatum</Badge>}
            </div>
            <Button variant="outline" className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => setSelected(row)}>{row.originalAvailable ? 'Beleg und Original ansehen' : 'Belegdetails ansehen'}</Button>
            {row.bookingReview && <Button className="h-auto min-h-11 max-w-full whitespace-normal" onClick={() => { setNotice(''); setPaymentAction({ kind: 'book', invoice: row }); }}>Zahlung erfassen</Button>}
          </li>)}</ul> : <p className="rounded-lg border p-3 text-sm">Keine freigegebene oder als bezahlt erfasste EUR-Lieferantenrechnung gefunden.</p>}
        </section>
      </>}
    </>}
  </DocumentDialog>;
}
