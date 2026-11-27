import type { ProcurementMigrationSource } from '@/domain/procurementMigration';

export const PROCUREMENT_REHEARSAL_SCHEMA_VERSION = 1 as const;

export interface ProcurementMigrationRehearsalFixture {
  schemaVersion: typeof PROCUREMENT_REHEARSAL_SCHEMA_VERSION;
  kind: 'bauplan-procurement-migration-rehearsal';
  generatedAt: string;
  sourceRecordCount: {
    purchaseOrders: number;
    goodsReceipts: number;
    supplierInvoices: number;
  };
  syntheticProjectIds: string[];
  source: ProcurementMigrationSource;
}

const sequence = (prefix: string, index: number) =>
  `${prefix}-${String(index + 1).padStart(4, '0')}`;

const safeUnits = new Set([
  'Stk', 'm', 'cm', 'mm', 'm²', 'm2', 'm³', 'm3', 'kg', 't', 'l', 'h', 'Std', 'Psch',
]);
const anonymizeUnit = (unit: string) => safeUnits.has(unit) ? unit : 'Einh';

const createIdentityMap = (values: Array<string | null>, prefix: string) => {
  const map = new Map<string, string>();
  values.forEach((value) => {
    if (value && !map.has(value)) map.set(value, sequence(prefix, map.size));
  });
  return map;
};

const createShiftedDate = (values: Array<string | null>) => {
  const validDates = values
    .filter((value): value is string => Boolean(value))
    .map((value) => new Date(value))
    .filter((value) => !Number.isNaN(value.getTime()));
  const earliest = Math.min(...validDates.map((value) => value.getTime()));
  const target = Date.UTC(2035, 0, 1, 8, 0, 0);
  return (value: string | null) => {
    if (!value) return null;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime()) || !Number.isFinite(earliest)) return value;
    const shifted = new Date(target + parsed.getTime() - earliest).toISOString();
    return /^\d{4}-\d{2}-\d{2}$/.test(value) ? shifted.slice(0, 10) : shifted;
  };
};

export const buildProcurementMigrationRehearsal = (
  source: ProcurementMigrationSource,
): ProcurementMigrationRehearsalFixture => {
  const orderIds = createIdentityMap(source.purchaseOrders.map((item) => item.id), 'SYN-ORDER');
  const orderLineIds = createIdentityMap(
    source.purchaseOrders.flatMap((item) => item.lines.map((line) => line.id)),
    'SYN-ORDER-LINE',
  );
  const materials = createIdentityMap(
    source.purchaseOrders.flatMap((item) => item.lines.map((line) => line.id)),
    'SYN-MATERIAL',
  );
  const invoiceLineIds = createIdentityMap(
    source.supplierInvoices.flatMap((item) => item.lines.map((line) => line.id)),
    'SYN-INVOICE-LINE',
  );
  const projectIds = createIdentityMap(source.purchaseOrders.map((item) => item.projectId), 'SYN-PROJECT');
  const phaseIds = createIdentityMap(
    source.purchaseOrders.flatMap((item) => item.lines.map((line) => line.projectPhaseId)),
    'SYN-PHASE',
  );
  const suppliers = createIdentityMap([
    ...source.purchaseOrders.map((item) => item.supplierName),
    ...source.supplierInvoices.map((item) => item.supplierName),
  ], 'SYN-SUPPLIER');
  const costCenters = createIdentityMap(
    source.purchaseOrders.map((item) => item.costCenterId),
    'SYN-COST-CENTER',
  );
  const deliveryAddresses = createIdentityMap(
    source.purchaseOrders.map((item) => item.deliveryAddress),
    'SYN-DELIVERY',
  );
  const people = createIdentityMap([
    ...source.purchaseOrders.flatMap((item) => [item.requestedBy, item.approvedBy]),
    ...source.goodsReceipts.map((item) => item.receivedBy),
    ...source.supplierInvoices.flatMap((item) => [item.createdBy, item.approvedBy]),
  ], 'SYN-PERSON');
  const shiftDate = createShiftedDate([
    source.exportedAt,
    ...source.purchaseOrders.flatMap((item) => [
      item.orderDate,
      item.requiredDate,
      item.confirmedDeliveryDate,
      item.createdAt,
      item.updatedAt,
    ]),
    ...source.goodsReceipts.map((item) => item.receivedAt),
    ...source.supplierInvoices.flatMap((item) => [
      item.invoiceDate,
      item.dueDate,
      item.paidAt,
      item.createdAt,
      item.updatedAt,
    ]),
  ]);

  const anonymizedSource: ProcurementMigrationSource = {
    schemaVersion: 1,
    exportedAt: shiftDate(source.exportedAt)!,
    purchaseOrders: source.purchaseOrders.map((order, orderIndex) => ({
      ...order,
      id: orderIds.get(order.id)!,
      number: sequence('BE-TEST', orderIndex),
      projectId: order.projectId ? projectIds.get(order.projectId)! : null,
      costCenterId: costCenters.get(order.costCenterId)!,
      supplierName: suppliers.get(order.supplierName)!,
      orderDate: shiftDate(order.orderDate)!,
      requiredDate: shiftDate(order.requiredDate)!,
      confirmedDeliveryDate: shiftDate(order.confirmedDeliveryDate),
      deliveryAddress: deliveryAddresses.get(order.deliveryAddress)!,
      requestedBy: people.get(order.requestedBy)!,
      approvedBy: order.approvedBy ? people.get(order.approvedBy)! : null,
      notes: order.notes ? 'SYNTHETIC-NOTE' : '',
      createdAt: shiftDate(order.createdAt)!,
      updatedAt: shiftDate(order.updatedAt)!,
      lines: order.lines.map((line) => ({
        ...line,
        id: orderLineIds.get(line.id)!,
        description: materials.get(line.id)!,
        unit: anonymizeUnit(line.unit),
        projectPhaseId: line.projectPhaseId ? phaseIds.get(line.projectPhaseId)! : null,
      })),
    })),
    goodsReceipts: source.goodsReceipts.map((receipt, index) => ({
      ...receipt,
      id: sequence('SYN-RECEIPT', index),
      number: sequence('WE-TEST', index),
      purchaseOrderId: orderIds.get(receipt.purchaseOrderId)!,
      supplierDeliveryNoteNumber: sequence('LS-TEST', index),
      receivedAt: shiftDate(receipt.receivedAt)!,
      receivedBy: people.get(receipt.receivedBy)!,
      notes: receipt.notes ? 'SYNTHETIC-NOTE' : '',
      lines: receipt.lines.map((line) => ({
        ...line,
        purchaseOrderLineId: orderLineIds.get(line.purchaseOrderLineId)!,
      })),
    })),
    supplierInvoices: source.supplierInvoices.map((invoice, invoiceIndex) => ({
      ...invoice,
      id: sequence('SYN-INVOICE', invoiceIndex),
      number: sequence('ER-TEST', invoiceIndex),
      supplierName: suppliers.get(invoice.supplierName)!,
      purchaseOrderId: orderIds.get(invoice.purchaseOrderId)!,
      invoiceDate: shiftDate(invoice.invoiceDate)!,
      dueDate: shiftDate(invoice.dueDate)!,
      createdBy: people.get(invoice.createdBy)!,
      approvedBy: invoice.approvedBy ? people.get(invoice.approvedBy)! : null,
      paidAt: shiftDate(invoice.paidAt),
      createdAt: shiftDate(invoice.createdAt)!,
      updatedAt: shiftDate(invoice.updatedAt)!,
      lines: invoice.lines.map((line) => ({
        ...line,
        id: invoiceLineIds.get(line.id)!,
        purchaseOrderLineId: orderLineIds.get(line.purchaseOrderLineId)!,
        description: materials.get(line.purchaseOrderLineId)!,
        unit: anonymizeUnit(line.unit),
      })),
    })),
  };

  return {
    schemaVersion: PROCUREMENT_REHEARSAL_SCHEMA_VERSION,
    kind: 'bauplan-procurement-migration-rehearsal',
    generatedAt: anonymizedSource.exportedAt,
    sourceRecordCount: {
      purchaseOrders: anonymizedSource.purchaseOrders.length,
      goodsReceipts: anonymizedSource.goodsReceipts.length,
      supplierInvoices: anonymizedSource.supplierInvoices.length,
    },
    syntheticProjectIds: [...projectIds.values()],
    source: anonymizedSource,
  };
};
