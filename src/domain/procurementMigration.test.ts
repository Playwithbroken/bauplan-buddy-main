import { buildProcurementMigrationSource } from '@/domain/procurementMigration';
import type { GoodsReceipt, PurchaseOrder, SupplierInvoice } from '@/domain/operations';

const order: PurchaseOrder = {
  id: 'order-local-1',
  number: 'BE-2026-0001',
  scope: 'project',
  projectId: 'project-1',
  costCenterId: 'KST-PROJ',
  supplierName: 'Stahlhandel Nord',
  status: 'partially_received',
  priority: 'high',
  orderDate: '2026-08-01',
  requiredDate: '2026-08-20',
  deliveryAddress: 'Baustelle 1',
  requestedBy: 'Bauleitung',
  notes: '',
  createdAt: '2026-08-01T08:00:00.000Z',
  updatedAt: '2026-08-02T08:00:00.000Z',
  lines: [{
    id: 'order-line-1',
    description: 'Stahltraeger',
    quantity: 10,
    receivedQuantity: 4,
    unit: 'Stk',
    unitPrice: 100,
    projectPhaseId: 'phase-1',
  }],
};

const receipt: GoodsReceipt = {
  id: 'receipt-local-1',
  number: 'WE-2026-0001',
  purchaseOrderId: order.id,
  projectId: order.projectId,
  supplierDeliveryNoteNumber: 'LS-1',
  receivedAt: '2026-08-02T08:00:00.000Z',
  receivedBy: 'Bauleitung',
  notes: '',
  lines: [{ purchaseOrderLineId: 'order-line-1', quantity: 4 }],
};

const invoice: SupplierInvoice = {
  id: 'invoice-local-1',
  number: 'ER-1',
  supplierName: order.supplierName,
  purchaseOrderId: order.id,
  projectId: order.projectId,
  invoiceDate: '2026-08-02',
  dueDate: '2026-09-01',
  taxRate: 19,
  status: 'approved',
  createdBy: 'Buchhaltung',
  approvedBy: 'Chef',
  createdAt: '2026-08-02T09:00:00.000Z',
  updatedAt: '2026-08-02T10:00:00.000Z',
  lines: [{
    id: 'invoice-line-1',
    purchaseOrderLineId: 'order-line-1',
    description: 'Stahltraeger',
    quantity: 4,
    unit: 'Stk',
    unitPrice: 100,
  }],
};

test('builds a deterministic migration payload without trusting derived receipt totals', () => {
  const source = buildProcurementMigrationSource(
    [order],
    [receipt],
    [invoice],
    '2026-08-30T12:00:00.000Z',
  );
  expect(source.schemaVersion).toBe(1);
  expect(source.exportedAt).toBe('2026-08-30T12:00:00.000Z');
  expect(source.purchaseOrders[0].lines[0]).not.toHaveProperty('receivedQuantity');
  expect(source.goodsReceipts[0].lines[0].quantity).toBe(4);
  expect(source.supplierInvoices[0].approvedBy).toBe('Chef');
});
