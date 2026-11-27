import {
  parseProcurementMigrationSource,
  type ProcurementMigrationSource,
} from '../services/procurement-service/src/domain/procurementMigration';

export const PROCUREMENT_REHEARSAL_KIND = 'bauplan-procurement-migration-rehearsal' as const;

export interface ProcurementRehearsalFixture {
  schemaVersion: 1;
  kind: typeof PROCUREMENT_REHEARSAL_KIND;
  generatedAt: string;
  sourceRecordCount: {
    purchaseOrders: number;
    goodsReceipts: number;
    supplierInvoices: number;
  };
  syntheticProjectIds: string[];
  source: ProcurementMigrationSource;
}

type ParseResult =
  | { ok: true; value: ProcurementRehearsalFixture }
  | { ok: false; errors: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const sequential = (value: string, prefix: string) =>
  new RegExp(`^${prefix}-\\d{4}$`).test(value);

const syntheticDate = (value: string | null) => {
  if (value === null) return true;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getUTCFullYear() >= 2035;
};

const safeUnits = new Set([
  'Stk', 'm', 'cm', 'mm', 'm²', 'm2', 'm³', 'm3', 'kg', 't', 'l', 'h', 'Std', 'Psch', 'Einh',
]);

export const parseProcurementRehearsalFixture = (input: unknown): ParseResult => {
  if (!isRecord(input)) return { ok: false, errors: ['Fixture must be an object'] };
  const errors: string[] = [];
  const allowed = new Set([
    'schemaVersion', 'kind', 'generatedAt', 'sourceRecordCount',
    'syntheticProjectIds', 'source',
  ]);
  Object.keys(input).filter((key) => !allowed.has(key)).forEach((key) => {
    errors.push(`Unknown field: ${key}`);
  });
  if (input.schemaVersion !== 1) errors.push('schemaVersion must be 1');
  if (input.kind !== PROCUREMENT_REHEARSAL_KIND) errors.push('kind is invalid');
  if (typeof input.generatedAt !== 'string' || !syntheticDate(input.generatedAt)) {
    errors.push('generatedAt must be a shifted synthetic date');
  }
  if (!isRecord(input.sourceRecordCount)) {
    errors.push('sourceRecordCount must be an object');
  } else {
    Object.keys(input.sourceRecordCount)
      .filter((key) => !['purchaseOrders', 'goodsReceipts', 'supplierInvoices'].includes(key))
      .forEach((key) => errors.push(`Unknown sourceRecordCount field: ${key}`));
  }
  if (!Array.isArray(input.syntheticProjectIds)) errors.push('syntheticProjectIds must be an array');

  const parsedSource = parseProcurementMigrationSource(input.source);
  if (parsedSource.ok === false) {
    errors.push(...parsedSource.errors.map((error) => `source.${error}`));
    return { ok: false, errors };
  }
  const source = parsedSource.value;
  const counts = input.sourceRecordCount as Record<string, unknown> | undefined;
  if (
    !counts
    || counts.purchaseOrders !== source.purchaseOrders.length
    || counts.goodsReceipts !== source.goodsReceipts.length
    || counts.supplierInvoices !== source.supplierInvoices.length
  ) {
    errors.push('sourceRecordCount must match the source arrays');
  }
  const projectIds = Array.isArray(input.syntheticProjectIds)
    ? input.syntheticProjectIds.filter((value): value is string => typeof value === 'string')
    : [];
  if (projectIds.length !== (input.syntheticProjectIds as unknown[] | undefined)?.length) {
    errors.push('syntheticProjectIds must contain text values only');
  }
  projectIds.forEach((id, index) => {
    if (id !== `SYN-PROJECT-${String(index + 1).padStart(4, '0')}`) {
      errors.push(`Unsafe or non-sequential synthetic project ID: ${id}`);
    }
  });
  const projectSet = new Set(projectIds);

  source.purchaseOrders.forEach((order, index) => {
    if (!sequential(order.id, 'SYN-ORDER')) errors.push(`purchaseOrders[${index}].id is not synthetic`);
    if (!sequential(order.number, 'BE-TEST')) errors.push(`purchaseOrders[${index}].number is not synthetic`);
    if (!sequential(order.costCenterId, 'SYN-COST-CENTER')) errors.push(`purchaseOrders[${index}].costCenterId is not synthetic`);
    if (!sequential(order.supplierName, 'SYN-SUPPLIER')) errors.push(`purchaseOrders[${index}].supplierName is not synthetic`);
    if (!sequential(order.deliveryAddress, 'SYN-DELIVERY')) errors.push(`purchaseOrders[${index}].deliveryAddress is not synthetic`);
    if (!sequential(order.requestedBy, 'SYN-PERSON')) errors.push(`purchaseOrders[${index}].requestedBy is not synthetic`);
    if (order.approvedBy && !sequential(order.approvedBy, 'SYN-PERSON')) errors.push(`purchaseOrders[${index}].approvedBy is not synthetic`);
    if (!['', 'SYNTHETIC-NOTE'].includes(order.notes)) errors.push(`purchaseOrders[${index}].notes is not synthetic`);
    if (order.projectId && !projectSet.has(order.projectId)) errors.push(`purchaseOrders[${index}].projectId is not declared`);
    [order.orderDate, order.requiredDate, order.confirmedDeliveryDate, order.createdAt, order.updatedAt]
      .forEach((date) => { if (!syntheticDate(date)) errors.push(`purchaseOrders[${index}] contains an unshifted date`); });
    order.lines.forEach((line, lineIndex) => {
      if (!sequential(line.id, 'SYN-ORDER-LINE')) errors.push(`purchaseOrders[${index}].lines[${lineIndex}].id is not synthetic`);
      if (!sequential(line.description, 'SYN-MATERIAL')) errors.push(`purchaseOrders[${index}].lines[${lineIndex}].description is not synthetic`);
      if (!safeUnits.has(line.unit)) errors.push(`purchaseOrders[${index}].lines[${lineIndex}].unit is not approved for rehearsal`);
      if (line.projectPhaseId && !sequential(line.projectPhaseId, 'SYN-PHASE')) errors.push(`purchaseOrders[${index}].lines[${lineIndex}].projectPhaseId is not synthetic`);
    });
  });
  source.goodsReceipts.forEach((receipt, index) => {
    if (!sequential(receipt.id, 'SYN-RECEIPT')) errors.push(`goodsReceipts[${index}].id is not synthetic`);
    if (!sequential(receipt.number, 'WE-TEST')) errors.push(`goodsReceipts[${index}].number is not synthetic`);
    if (!sequential(receipt.supplierDeliveryNoteNumber, 'LS-TEST')) errors.push(`goodsReceipts[${index}].supplierDeliveryNoteNumber is not synthetic`);
    if (!sequential(receipt.receivedBy, 'SYN-PERSON')) errors.push(`goodsReceipts[${index}].receivedBy is not synthetic`);
    if (!['', 'SYNTHETIC-NOTE'].includes(receipt.notes)) errors.push(`goodsReceipts[${index}].notes is not synthetic`);
    if (!syntheticDate(receipt.receivedAt)) errors.push(`goodsReceipts[${index}].receivedAt is not shifted`);
  });
  source.supplierInvoices.forEach((invoice, index) => {
    if (!sequential(invoice.id, 'SYN-INVOICE')) errors.push(`supplierInvoices[${index}].id is not synthetic`);
    if (!sequential(invoice.number, 'ER-TEST')) errors.push(`supplierInvoices[${index}].number is not synthetic`);
    if (!sequential(invoice.supplierName, 'SYN-SUPPLIER')) errors.push(`supplierInvoices[${index}].supplierName is not synthetic`);
    if (!sequential(invoice.createdBy, 'SYN-PERSON')) errors.push(`supplierInvoices[${index}].createdBy is not synthetic`);
    if (invoice.approvedBy && !sequential(invoice.approvedBy, 'SYN-PERSON')) errors.push(`supplierInvoices[${index}].approvedBy is not synthetic`);
    [invoice.invoiceDate, invoice.dueDate, invoice.paidAt, invoice.createdAt, invoice.updatedAt]
      .forEach((date) => { if (!syntheticDate(date)) errors.push(`supplierInvoices[${index}] contains an unshifted date`); });
    invoice.lines.forEach((line, lineIndex) => {
      if (!sequential(line.id, 'SYN-INVOICE-LINE')) errors.push(`supplierInvoices[${index}].lines[${lineIndex}].id is not synthetic`);
      if (!sequential(line.description, 'SYN-MATERIAL')) errors.push(`supplierInvoices[${index}].lines[${lineIndex}].description is not synthetic`);
      if (!safeUnits.has(line.unit)) errors.push(`supplierInvoices[${index}].lines[${lineIndex}].unit is not approved for rehearsal`);
    });
  });

  if (errors.length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      schemaVersion: 1,
      kind: PROCUREMENT_REHEARSAL_KIND,
      generatedAt: String(input.generatedAt),
      sourceRecordCount: {
        purchaseOrders: source.purchaseOrders.length,
        goodsReceipts: source.goodsReceipts.length,
        supplierInvoices: source.supplierInvoices.length,
      },
      syntheticProjectIds: projectIds,
      source,
    },
  };
};
