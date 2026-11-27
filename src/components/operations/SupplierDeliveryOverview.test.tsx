import { fireEvent, render, screen, within } from '@testing-library/react';
import SupplierDeliveryOverview from './SupplierDeliveryOverview';
import type { ProcurementOrderRecord, SupplierOrderConfirmationRecord } from '@/services/api/procurement.api';
const order: ProcurementOrderRecord = { id: 'o1', number: 'BE-1', supplierId: 's1', projectId: 'p1', status: 'PARTIALLY_RECEIVED', expectedDate: '2026-10-01', totalAmount: '1000', currency: 'EUR', version: 5, updatedAt: '2026-10-04', supplier: { id: 's1', name: 'Metall GmbH', code: 'L1' },
  lines: [{ id: 'l1', inventoryItemId: 'i1', quantity: '100', receivedQuantity: '60', unitPrice: '10', totalPrice: '1000', inventoryItem: { id: 'i1', name: 'Träger', unit: 'Stk.' } }] };
describe('SupplierDeliveryOverview', () => {
  it('shows open quantities and labels unconfirmed dates truthfully without prices', () => {
    render(<SupplierDeliveryOverview orders={[order]} today="2026-10-04" />);
    expect(screen.getByRole('table')).toHaveTextContent('100 Stk.'); expect(screen.getByRole('table')).toHaveTextContent('60 Stk.'); expect(screen.getByRole('table')).toHaveTextContent('40 Stk.');
    expect(within(screen.getByRole('table')).getByText('Wunschtermin – nicht zugesagt')).toBeInTheDocument(); expect(screen.getByRole('table')).not.toHaveTextContent('1000');
  });
  it('filters by status and searches supplier, order, project and description', () => {
    render(<SupplierDeliveryOverview orders={[order]} today="2026-10-04" />);
    fireEvent.change(screen.getByLabelText('Lieferstatus filtern'), { target: { value: 'complete' } }); expect(screen.getByText('Keine passenden Bestellpositionen.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Lieferstatus filtern'), { target: { value: 'overdue' } }); expect(screen.getByRole('table')).toHaveTextContent('Träger');
    fireEvent.change(screen.getByLabelText('Lieferübersicht durchsuchen'), { target: { value: 'unbekannt' } }); expect(screen.queryByRole('table')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Lieferübersicht durchsuchen'), { target: { value: 'METALL' } }); expect(screen.getByRole('table')).toHaveTextContent('Metall GmbH');
  });

  const confirmation = (patch: Partial<SupplierOrderConfirmationRecord> = {}): SupplierOrderConfirmationRecord => ({ id: 'c1', purchaseOrderId: 'o1', dispatchId: 'd1', confirmationNumber: 'AB-1', status: 'DEVIATION', confirmedExpectedDate: '2026-10-03', confirmedTotalAmount: '1000', confirmedCurrency: 'EUR', notes: null, receivedAt: '2026-10-02', recordedBy: 'user-1', isCurrentRevision: true, appliesToCurrentOrder: true, confirmedLines: [{ orderLineId: 'l1', quantity: 90, unit: 'Stk.', unitPrice: 10, confirmedExpectedDate: '2026-10-03', deviations: ['QUANTITY_CHANGED'] }], ...patch });
  const withAB = (...confirmations: SupplierOrderConfirmationRecord[]): ProcurementOrderRecord => ({ ...order, dispatches: [{ id: 'd1', orderVersion: 5, channel: 'EMAIL', status: 'SENT', recipient: 'orders@example.test', subject: null, note: null, snapshotHash: 'hash', attempts: 1, maxAttempts: 5, nextAttemptAt: null, lastError: null, providerMessageId: null, sentAt: null, sentBy: 'user-1', createdAt: '2026-10-01', updatedAt: '2026-10-01', confirmations }] });
  const card = () => screen.getByRole('article', { name: 'Lieferposition BE-1 · Träger', exact: true });

  it('keeps quantities labelled and prices out of the compact delivery card', () => {
    render(<SupplierDeliveryOverview orders={[order]} today="2026-10-04" />);
    expect(within(card()).getByRole('group', { name: 'Liefermengen', exact: true })).toHaveTextContent('Bestellt100 Stk.BestätigtNicht erfasstAngekommen60 Stk.Offen40 Stk.');
    expect(card()).toHaveTextContent('Wunschtermin – nicht zugesagt'); expect(card()).toHaveTextContent('Wunschtermin überschritten'); expect(card()).toHaveTextContent('Teillieferung');
    expect(card()).not.toHaveTextContent('1000'); expect(card()).not.toHaveTextContent('EUR');
  });

  it('shows confirmed quantities and dates independently of booked receipts in both representations', () => {
    render(<SupplierDeliveryOverview orders={[withAB(confirmation())]} today="2026-10-04" />);
    for (const representation of [screen.getByRole('table'), card()]) { expect(representation).toHaveTextContent('90 Stk.'); expect(representation).toHaveTextContent('60 Stk.'); expect(representation).toHaveTextContent('40 Stk.'); expect(representation).toHaveTextContent('03.10.2026'); expect(representation).toHaveTextContent('Vom Lieferanten bestätigt'); expect(representation).toHaveTextContent('Bestätigter Termin überschritten'); expect(representation).toHaveTextContent('Menge abweichend'); }
  });

  it('does not invent confirmed quantities for a header-only supplier confirmation', () => {
    render(<SupplierDeliveryOverview orders={[withAB(confirmation({ confirmedLines: null }))]} today="2026-10-04" />);
    expect(card()).toHaveTextContent('BestätigtNicht erfasst'); expect(card()).toHaveTextContent('Angekommen60 Stk.'); expect(card()).toHaveTextContent('Offen40 Stk.'); expect(card()).toHaveTextContent('Vom Lieferanten bestätigt');
  });

  it('shows rejection and the requested date without reusing an older accepted quantity', () => {
    render(<SupplierDeliveryOverview orders={[withAB(confirmation(), confirmation({ id: 'c2', status: 'REJECTED', receivedAt: '2026-10-03' }))]} today="2026-10-04" />);
    expect(card()).toHaveTextContent('Lieferant hat abgelehnt'); expect(card()).toHaveTextContent('BestätigtNicht erfasst'); expect(card()).toHaveTextContent('01.10.2026'); expect(card()).toHaveTextContent('Wunschtermin – nicht zugesagt'); expect(card()).not.toHaveTextContent('90 Stk.');
  });

  it('does not label invalid or over-received quantities as complete or invent an open zero', () => {
    render(<SupplierDeliveryOverview orders={[{ ...order, lines: [{ ...order.lines[0], receivedQuantity: '101' }] }]} today="2026-10-04" />);
    expect(card()).toHaveTextContent('Mengen prüfen'); expect(card()).toHaveTextContent('OffenNicht erfasst'); expect(card()).not.toHaveTextContent('Vollständig angekommen'); expect(card()).not.toHaveTextContent('Offen0');
  });

  it('trims search input, reports filtered counts and clears search and status together without changing orders', () => {
    const orders = [order], before = JSON.stringify(orders); render(<SupplierDeliveryOverview orders={orders} today="2026-10-04" />);
    fireEvent.change(screen.getByLabelText('Lieferübersicht durchsuchen'), { target: { value: '  METALL  ' } }); expect(screen.getByRole('status')).toHaveTextContent('1 von 1 Positionen');
    fireEvent.change(screen.getByLabelText('Lieferstatus filtern'), { target: { value: 'complete' } }); expect(screen.getByRole('status')).toHaveTextContent('0 von 1 Positionen'); expect(screen.getByText('Keine passenden Bestellpositionen.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Filter zurücksetzen', exact: true })); expect(screen.getByLabelText('Lieferübersicht durchsuchen')).toHaveValue(''); expect(screen.getByLabelText('Lieferstatus filtern')).toHaveValue('all'); expect(screen.getByRole('status')).toHaveTextContent('1 von 1 Positionen'); expect(card()).toBeInTheDocument(); expect(JSON.stringify(orders)).toBe(before);
  });

  it('distinguishes an empty source from an empty filtered result', () => {
    render(<SupplierDeliveryOverview orders={[]} today="2026-10-04" />);
    expect(screen.getByText('Noch keine Bestellpositionen vorhanden.')).toBeInTheDocument(); expect(screen.getByRole('status')).toHaveTextContent('0 von 0 Positionen'); expect(screen.queryByText('Keine passenden Bestellpositionen.')).not.toBeInTheDocument();
  });

  it('provides an accessible delivery region and a focusable labelled table scroll region', () => {
    render(<SupplierDeliveryOverview orders={[order]} today="2026-10-04" />);
    expect(screen.getByRole('region', { name: 'Lieferübersicht', exact: true })).toBeInTheDocument(); expect(screen.getByRole('region', { name: 'Lieferpositionen als Tabelle', exact: true })).toHaveAttribute('tabindex', '0'); expect(screen.getByRole('list', { name: 'Lieferpositionen', exact: true })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').every(header => header.getAttribute('scope') === 'col')).toBe(true);
  });

  it('keeps filters while a fresh snapshot changes a partial delivery to complete', () => {
    const view = render(<SupplierDeliveryOverview orders={[order]} today="2026-10-04" />); fireEvent.change(screen.getByLabelText('Lieferübersicht durchsuchen'), { target: { value: 'Metall' } }); fireEvent.change(screen.getByLabelText('Lieferstatus filtern'), { target: { value: 'open' } });
    view.rerender(<SupplierDeliveryOverview orders={[{ ...order, lines: [{ ...order.lines[0], receivedQuantity: '100' }] }]} today="2026-10-04" />);
    expect(screen.getByLabelText('Lieferübersicht durchsuchen')).toHaveValue('Metall'); expect(screen.getByLabelText('Lieferstatus filtern')).toHaveValue('open'); expect(screen.getByText('Keine passenden Bestellpositionen.')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Lieferstatus filtern'), { target: { value: 'complete' } }); expect(card()).toHaveTextContent('Vollständig angekommen'); expect(card()).toHaveTextContent('Angekommen100 Stk.'); expect(card()).toHaveTextContent('Offen0 Stk.');
  });
});
