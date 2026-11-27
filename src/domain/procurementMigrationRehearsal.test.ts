import { buildProcurementMigrationSource } from '@/domain/procurementMigration';
import { buildProcurementMigrationRehearsal } from '@/domain/procurementMigrationRehearsal';
import type { GoodsReceipt, PurchaseOrder, SupplierInvoice } from '@/domain/operations';

const order: PurchaseOrder = {
  id: 'real-order-id',
  number: 'BE-INTERN-99',
  scope: 'project',
  projectId: 'kunde-projekt-geheim',
  costCenterId: 'KST-GEHEIM',
  supplierName: 'Muster Lieferant GmbH',
  status: 'partially_received',
  priority: 'high',
  orderDate: '2026-08-01',
  requiredDate: '2026-08-20',
  deliveryAddress: 'Echte Baustellenadresse 1',
  requestedBy: 'Max Mustermann',
  approvedBy: 'Erika Musterfrau',
  notes: 'Vertraulicher Bestelltext',
  createdAt: '2026-08-01T08:00:00.000Z',
  updatedAt: '2026-08-02T08:00:00.000Z',
  lines: [{
    id: 'real-line-id',
    description: 'Spezialteil Kundengeheimnis',
    quantity: 10,
    receivedQuantity: 4,
    unit: 'Spezial-Einheit Kunde',
    unitPrice: 123.45,
    projectPhaseId: 'echte-phase',
  }],
};
const receipt: GoodsReceipt = {
  id: 'real-receipt-id',
  number: 'WE-INTERN-1',
  purchaseOrderId: order.id,
  projectId: order.projectId,
  supplierDeliveryNoteNumber: 'LIEFERSCHEIN-ECHT',
  receivedAt: '2026-08-05T08:00:00.000Z',
  receivedBy: 'Max Mustermann',
  notes: 'Vertraulicher Wareneingang',
  lines: [{ purchaseOrderLineId: 'real-line-id', quantity: 4 }],
};
const invoice: SupplierInvoice = {
  id: 'real-invoice-id',
  number: 'RECHNUNG-ECHT',
  supplierName: order.supplierName,
  purchaseOrderId: order.id,
  projectId: order.projectId,
  invoiceDate: '2026-08-06',
  dueDate: '2026-09-05',
  taxRate: 19,
  status: 'approved',
  createdBy: 'Buchhaltung Echt',
  approvedBy: 'Erika Musterfrau',
  createdAt: '2026-08-06T08:00:00.000Z',
  updatedAt: '2026-08-06T09:00:00.000Z',
  lines: [{
    id: 'real-invoice-line',
    purchaseOrderLineId: 'real-line-id',
    description: 'Spezialteil Kundengeheimnis',
    quantity: 4,
    unit: 'Spezial-Einheit Kunde',
    unitPrice: 123.45,
  }],
};

test('removes identities and free text while preserving business relationships and values', () => {
  const source = buildProcurementMigrationSource(
    [order], [receipt], [invoice], '2026-08-07T08:00:00.000Z',
  );
  const fixture = buildProcurementMigrationRehearsal(source);
  const serialized = JSON.stringify(fixture);

  for (const sensitive of [
    'Muster Lieferant GmbH', 'Max Mustermann', 'Erika Musterfrau',
    'Echte Baustellenadresse', 'KST-GEHEIM', 'Kundengeheimnis',
    'kunde-projekt-geheim', 'LIEFERSCHEIN-ECHT', 'Vertraulicher',
    'Spezial-Einheit Kunde',
  ]) {
    expect(serialized).not.toContain(sensitive);
  }
  expect(fixture.syntheticProjectIds).toEqual(['SYN-PROJECT-0001']);
  expect(fixture.source.goodsReceipts[0].purchaseOrderId).toBe('SYN-ORDER-0001');
  expect(fixture.source.goodsReceipts[0].lines[0].purchaseOrderLineId).toBe('SYN-ORDER-LINE-0001');
  expect(fixture.source.supplierInvoices[0].purchaseOrderId).toBe('SYN-ORDER-0001');
  expect(fixture.source.purchaseOrders[0].lines[0].quantity).toBe(10);
  expect(fixture.source.purchaseOrders[0].lines[0].unitPrice).toBe(123.45);
  expect(fixture.source.purchaseOrders[0].lines[0].unit).toBe('Einh');
  expect(fixture.source.supplierInvoices[0].status).toBe('approved');
  expect(source.purchaseOrders[0].supplierName).toBe('Muster Lieferant GmbH');
});
