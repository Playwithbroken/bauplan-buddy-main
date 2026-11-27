import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { formatReportMoney } from '@/domain/reportMoney';
import { writeSupplierAllocation, writeSupplierPayment, type SupplierAllocationGroup, type SupplierBankCandidate, type SupplierBankPayment, type SupplierBankReview } from '@/services/api/supplierBankReviewApi';
import { ApiError } from '@/services/apiClient';
import { DocumentDialog } from './DocumentDialog';

export type SupplierPaymentSelection = { kind: 'book'; invoice: SupplierBankCandidate } | { kind: 'reverse'; payment: SupplierBankPayment } | { kind: 'reverseAllocation'; group: SupplierAllocationGroup };

export function SupplierPaymentAction({ review, selection, onBack, onSaved }: {
  review: SupplierBankReview; selection: SupplierPaymentSelection; onBack: () => void; onSaved: (payment: SupplierBankPayment | SupplierAllocationGroup) => void;
}) {
  const [key] = useState(() => crypto.randomUUID());
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<'retry' | 'reload' | 'permission' | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  const booking = selection.kind === 'book';
  const ready = selection.kind === 'book' ? Boolean(selection.invoice.bookingReview && checked) : reason.trim().length >= 5;
  const subject = selection.kind === 'book' ? `Rechnung ${selection.invoice.invoiceNumber}` : selection.kind === 'reverse'
    ? `Rechnung ${selection.payment.supplierInvoiceNumber}` : `Verteilung auf ${selection.group.lines.length} ${selection.group.lines.length === 1 ? 'Rechnung' : 'Rechnungen'}`;
  const save = async () => {
    if (request.current || !ready || error === 'reload' || error === 'permission') return;
    if (selection.kind === 'book' && !selection.invoice.bookingReview) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true); setError(null);
    try {
      const payment = selection.kind === 'reverseAllocation'
        ? await writeSupplierAllocation(review.organizationId, review.entry, { kind: 'reverse', group: selection.group, reason: reason.trim() }, key, controller.signal)
        : await writeSupplierPayment(review.organizationId, review.entry, selection.kind === 'reverse' ? { kind: 'reverse', payment: selection.payment, reason: reason.trim() }
          : { kind: 'book', invoiceId: selection.invoice.id, review: selection.invoice.bookingReview!, sourceSha256: review.entry.sourceSha256 }, key, controller.signal);
      if (!controller.signal.aborted) onSaved(payment);
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof ApiError && failure.statusCode === 403 ? 'permission'
        : failure instanceof ApiError && [400, 404, 409].includes(failure.statusCode) ? 'reload' : 'retry');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPending(false);
    }
  };

  return <DocumentDialog open onOpenChange={open => { if (!open) onBack(); }} busy={pending}
    title={booking ? 'Lieferantenzahlung erfassen' : selection.kind === 'reverseAllocation' ? 'Verteilung aufheben' : 'Zahlungszuordnung aufheben'} cancelLabel="Zurück zur Lieferantenprüfung"
    description={booking ? 'Erfasse die bereits ausgeführte Überweisung zur passenden Eingangsrechnung.' : 'Die App berechnet die offenen Rechnungsbeträge nach der Aufhebung neu.'}
    footer={<Button type="submit" form="supplier-payment-action" disabled={!ready || pending || error === 'reload' || error === 'permission'} className="h-auto min-h-11 whitespace-normal">
      {pending ? 'Wird gespeichert…' : error === 'retry' ? 'Speicherung erneut prüfen' : booking ? 'Zahlung erfassen' : 'Aufhebung speichern'}
    </Button>}>
    <form id="supplier-payment-action" className="space-y-4" onSubmit={event => { event.preventDefault(); void save(); }}>
      <div className="space-y-1 rounded-lg border p-4 text-sm [overflow-wrap:anywhere]">
        <p className="font-semibold">{subject} · {formatReportMoney(review.entry.amount.slice(1))}</p>
        <p>{review.entry.name} · Bankbuchung {review.entry.bookingId} vom {review.entry.bookingDate.split('-').reverse().join('.')}</p>
      </div>
      {booking ? <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5 shrink-0" checked={checked} disabled={pending || error === 'retry'} onCheckedChange={value => setChecked(value === true)} />Ich habe Empfänger, Zahlbetrag und Rechnung geprüft.</label>
        : <label className="block space-y-2 text-sm">Grund der Aufhebung<Input value={reason} minLength={5} maxLength={500} disabled={pending || error === 'retry'} onChange={event => setReason(event.target.value)} /></label>}
      {error && <p role="alert" className="text-sm text-destructive">{error === 'retry' ? 'Der Speicherstand ist unklar. Prüfe dieselbe Speicherung erneut.' : error === 'permission' ? 'Für diesen Vorgang fehlt die Zahlungsberechtigung.' : 'Der Belegstand hat sich geändert oder die Zahlungsfreigabe fehlt. Gehe zurück und prüfe den aktuellen Stand.'}</p>}
    </form>
  </DocumentDialog>;
}
