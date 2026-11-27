import type {
  GoodsReceipt,
  PurchaseOrder,
  SupplierInvoice,
} from '@/domain/operations';

export const PROCUREMENT_MIGRATION_SCHEMA_VERSION = 1 as const;
export const PROCUREMENT_MIGRATION_CONFIRMATION = 'IMPORT_LOCAL_PROCUREMENT' as const;
export const PROCUREMENT_ROLLOUT_AUTHORIZE_CONFIRMATION =
  'AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT' as const;
export const PROCUREMENT_ROLLOUT_REVOKE_CONFIRMATION =
  'REVOKE_PROCUREMENT_SERVER_ROLLOUT' as const;
export const PROCUREMENT_WRITE_AUTHORIZE_CONFIRMATION =
  'AUTHORIZE_PROCUREMENT_SERVER_WRITES' as const;
export const PROCUREMENT_WRITE_REVOKE_CONFIRMATION =
  'REVOKE_PROCUREMENT_SERVER_WRITES' as const;

export interface ProcurementMigrationSource {
  schemaVersion: typeof PROCUREMENT_MIGRATION_SCHEMA_VERSION;
  exportedAt: string;
  purchaseOrders: Array<{
    id: string;
    number: string;
    scope: PurchaseOrder['scope'];
    projectId: string | null;
    costCenterId: string;
    supplierName: string;
    status: PurchaseOrder['status'];
    priority: PurchaseOrder['priority'];
    orderDate: string;
    requiredDate: string;
    confirmedDeliveryDate: string | null;
    deliveryAddress: string;
    requestedBy: string;
    approvedBy: string | null;
    notes: string;
    createdAt: string;
    updatedAt: string;
    lines: Array<{
      id: string;
      description: string;
      quantity: number;
      unit: string;
      unitPrice: number;
      projectPhaseId: string | null;
    }>;
  }>;
  goodsReceipts: Array<{
    id: string;
    number: string;
    purchaseOrderId: string;
    supplierDeliveryNoteNumber: string;
    receivedAt: string;
    receivedBy: string;
    notes: string;
    lines: Array<{ purchaseOrderLineId: string; quantity: number }>;
  }>;
  supplierInvoices: Array<{
    id: string;
    number: string;
    supplierName: string;
    purchaseOrderId: string;
    invoiceDate: string;
    dueDate: string;
    taxRate: number;
    status: SupplierInvoice['status'];
    createdBy: string;
    approvedBy: string | null;
    paidAt: string | null;
    createdAt: string;
    updatedAt: string;
    lines: Array<{
      id: string;
      purchaseOrderLineId: string;
      description: string;
      quantity: number;
      unit: string;
      unitPrice: number;
    }>;
  }>;
}

export const buildProcurementMigrationSource = (
  purchaseOrders: PurchaseOrder[],
  goodsReceipts: GoodsReceipt[],
  supplierInvoices: SupplierInvoice[],
  exportedAt = new Date().toISOString(),
): ProcurementMigrationSource => ({
  schemaVersion: PROCUREMENT_MIGRATION_SCHEMA_VERSION,
  exportedAt,
  purchaseOrders: purchaseOrders.map((order) => ({
    id: order.id,
    number: order.number,
    scope: order.scope,
    projectId: order.projectId ?? null,
    costCenterId: order.costCenterId,
    supplierName: order.supplierName,
    status: order.status,
    priority: order.priority,
    orderDate: order.orderDate,
    requiredDate: order.requiredDate,
    confirmedDeliveryDate: order.confirmedDeliveryDate ?? null,
    deliveryAddress: order.deliveryAddress,
    requestedBy: order.requestedBy,
    approvedBy: order.approvedBy ?? null,
    notes: order.notes,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    lines: order.lines.map((line) => ({
      id: line.id,
      description: line.description,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: line.unitPrice,
      projectPhaseId: line.projectPhaseId ?? null,
    })),
  })),
  goodsReceipts: goodsReceipts.map((receipt) => ({
    id: receipt.id,
    number: receipt.number,
    purchaseOrderId: receipt.purchaseOrderId,
    supplierDeliveryNoteNumber: receipt.supplierDeliveryNoteNumber,
    receivedAt: receipt.receivedAt,
    receivedBy: receipt.receivedBy,
    notes: receipt.notes,
    lines: receipt.lines.map((line) => ({ ...line })),
  })),
  supplierInvoices: supplierInvoices.map((invoice) => ({
    id: invoice.id,
    number: invoice.number,
    supplierName: invoice.supplierName,
    purchaseOrderId: invoice.purchaseOrderId,
    invoiceDate: invoice.invoiceDate,
    dueDate: invoice.dueDate,
    taxRate: invoice.taxRate,
    status: invoice.status,
    createdBy: invoice.createdBy,
    approvedBy: invoice.approvedBy ?? null,
    paidAt: invoice.paidAt ?? null,
    createdAt: invoice.createdAt,
    updatedAt: invoice.updatedAt,
    lines: invoice.lines.map((line) => ({
      id: line.id,
      purchaseOrderLineId: line.purchaseOrderLineId,
      description: line.description,
      quantity: line.quantity,
      unit: line.unit,
      unitPrice: line.unitPrice,
    })),
  })),
});
