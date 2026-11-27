import { buildSupplierDeliveryRows } from '@/domain/supplierDeliveryOverview';
import type { ProcurementOrderRecord, SupplierOrderConfirmationRecord } from '@/services/api/procurement.api';
export const order: ProcurementOrderRecord = { id: 'o1', number: 'BE-1', supplierId: 's1', projectId: 'p1', status: 'PARTIALLY_RECEIVED', expectedDate: '2026-10-01', totalAmount: '1000', currency: 'EUR', version: 5, updatedAt: '2026-10-04', supplier: { id: 's1', name: 'Metall GmbH', code: 'L1' },
  lines: [{ id: 'l1', inventoryItemId: 'i1', quantity: '100', receivedQuantity: '60', unitPrice: '10', totalPrice: '1000', inventoryItem: { id: 'i1', name: 'Träger', unit: 'Stk.' } }] };
const confirmation = (patch: Partial<SupplierOrderConfirmationRecord> = {}): SupplierOrderConfirmationRecord => ({ id: 'c1', purchaseOrderId: 'o1', dispatchId: 'd1', confirmationNumber: 'AB1', status: 'CONFIRMED', confirmedExpectedDate: '2026-10-06', confirmedTotalAmount: '1000', confirmedCurrency: 'EUR', notes: null, receivedAt: '2026-10-03', recordedBy: 'u1', isCurrentRevision: true, appliesToCurrentOrder: true, confirmedLines: [{ orderLineId: 'l1', quantity: 100, unit: 'Stk.', unitPrice: 10, confirmedExpectedDate: '2026-10-06', deviations: [] }], ...patch });
const withAB = (...records: SupplierOrderConfirmationRecord[]): ProcurementOrderRecord => ({ ...order, dispatches: [{ id: 'd1', orderVersion: 4, channel: 'EMAIL', status: 'SENT', recipient: 'lieferant', subject: null, note: null, snapshotHash: 'hash', attempts: 1, maxAttempts: 5, nextAttemptAt: null, lastError: null, providerMessageId: null, sentAt: null, sentBy: 'u1', createdAt: '2026-10-01', updatedAt: '2026-10-01', confirmations: records }] });
describe('supplierDeliveryOverview', () => {
  it('keeps confirmed and received quantities separate and computes the true open quantity', () => {
    expect(buildSupplierDeliveryRows([withAB(confirmation())], '2026-10-04')[0]).toMatchObject({ ordered: 100, confirmed: 100, received: 60, open: 40, dateSource: 'confirmed', overdue: false, status: 'partial' });
  });
  it('does not invent confirmed quantities from manual header-only confirmations', () => {
    expect(buildSupplierDeliveryRows([withAB(confirmation({ confirmedLines: null }))], '2026-10-07')[0]).toMatchObject({ confirmed: null, received: 60, open: 40, overdue: true });
  });
  it('marks requested dates as wishes, not promises', () => expect(buildSupplierDeliveryRows([order], '2026-10-04')[0]).toMatchObject({ dateSource: 'requested', overdue: true, confirmed: null }));
  it('uses each position date and quantity from the latest applicable confirmation', () => {
    const ab = confirmation({ status: 'DEVIATION', confirmedExpectedDate: null, confirmedLines: [{ orderLineId: 'l1', quantity: 90, unit: 'Stk.', unitPrice: 10, confirmedExpectedDate: '2026-10-03', deviations: ['QUANTITY_CHANGED'] }] });
    expect(buildSupplierDeliveryRows([withAB(ab)], '2026-10-04')[0]).toMatchObject({ confirmed: 90, open: 40, expectedDate: '2026-10-03', quantityDeviation: true, overdue: true });
  });
  it('does not reuse an older accepted confirmation after the supplier rejects the order', () => {
    expect(buildSupplierDeliveryRows([withAB(confirmation(), confirmation({ id: 'c2', receivedAt: '2026-10-04', status: 'REJECTED' }))], '2026-10-04')[0]).toMatchObject({ confirmed: null, dateSource: 'requested', confirmationStatus: 'REJECTED' });
  });
  it('excludes obsolete commercial confirmations but supports receipt-only version changes', () => {
    expect(buildSupplierDeliveryRows([withAB(confirmation({ appliesToCurrentOrder: false }))], '2026-10-04')[0].confirmed).toBeNull();
    expect(buildSupplierDeliveryRows([withAB(confirmation({ isCurrentRevision: false, appliesToCurrentOrder: true }))], '2026-10-04')[0].confirmed).toBe(100);
  });
  it('never treats malformed or over-received quantities as valid completion', () => {
    for (const receivedQuantity of ['101', 'NaN', '', '-1', '1.0001']) expect(buildSupplierDeliveryRows([{ ...order, lines: [{ ...order.lines[0], receivedQuantity }] }], '2026-10-04')[0]).toMatchObject({ open: null, overdue: false, status: 'invalid' });
  });
  it('does not count cancelled, rejected, complete or not yet ordered positions as overdue', () => {
    expect(buildSupplierDeliveryRows([{ ...order, status: 'CANCELLED' }, { ...order, status: 'REJECTED' }], '2026-10-04')).toHaveLength(0);
    expect(buildSupplierDeliveryRows([{ ...order, status: 'RECEIVED', lines: [{ ...order.lines[0], receivedQuantity: '100' }] }], '2026-10-04')[0]).toMatchObject({ status: 'complete', open: 0, overdue: false });
    expect(buildSupplierDeliveryRows([{ ...order, status: 'PENDING_APPROVAL' }], '2026-10-04')[0]).toMatchObject({ status: 'not_ordered', overdue: false });
  });
});
