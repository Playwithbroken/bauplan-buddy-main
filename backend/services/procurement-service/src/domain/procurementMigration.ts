import { createHash } from 'node:crypto';
import { buildThreeWayMatch } from './threeWayMatch';

export const PROCUREMENT_MIGRATION_SCHEMA_VERSION = 1 as const;
export const PROCUREMENT_MIGRATION_CONFIRMATION = 'IMPORT_LOCAL_PROCUREMENT' as const;
export const PROCUREMENT_MIGRATION_CANONICALIZATION = 'bauplan-procurement-import-v1' as const;

type LocalOrderStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'ordered'
  | 'partially_received'
  | 'received'
  | 'cancelled';
type LocalInvoiceStatus = 'pending_review' | 'approved' | 'rejected' | 'paid';

export interface ProcurementMigrationSource {
  schemaVersion: typeof PROCUREMENT_MIGRATION_SCHEMA_VERSION;
  exportedAt: string;
  purchaseOrders: Array<{
    id: string;
    number: string;
    scope: 'company' | 'project';
    projectId: string | null;
    costCenterId: string;
    supplierName: string;
    status: LocalOrderStatus;
    priority: 'low' | 'medium' | 'high' | 'critical';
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
    status: LocalInvoiceStatus;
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

type ParseResult =
  | { ok: true; value: ProcurementMigrationSource }
  | { ok: false; errors: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const rejectUnknown = (
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  errors: string[],
) => {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (!allowedSet.has(key)) errors.push(`${path}.${key} is unknown`);
  }
};

const text = (
  value: unknown,
  path: string,
  errors: string[],
  maximumLength = 500,
) => {
  if (typeof value !== 'string') {
    errors.push(`${path} must be text`);
    return '';
  }
  const normalized = value.trim();
  if (!normalized || normalized.length > maximumLength) {
    errors.push(`${path} must contain 1 to ${maximumLength} characters`);
  }
  return normalized;
};

const optionalText = (
  value: unknown,
  path: string,
  errors: string[],
  maximumLength = 500,
) => value === undefined || value === null || value === ''
  ? null
  : text(value, path, errors, maximumLength);

const boundedText = (
  value: unknown,
  path: string,
  errors: string[],
  maximumLength: number,
) => {
  if (typeof value !== 'string' || value.length > maximumLength) {
    errors.push(`${path} must be text with at most ${maximumLength} characters`);
    return '';
  }
  return value;
};

const number = (
  value: unknown,
  path: string,
  errors: string[],
  minimum: number,
  maximum: number,
) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    errors.push(`${path} must be a finite number between ${minimum} and ${maximum}`);
    return 0;
  }
  return value;
};

const dateTime = (value: unknown, path: string, errors: string[]) => {
  const normalized = text(value, path, errors, 40);
  const date = new Date(normalized);
  if (!normalized || Number.isNaN(date.getTime())) errors.push(`${path} must be an ISO date`);
  return normalized;
};

const optionalDateTime = (value: unknown, path: string, errors: string[]) =>
  value === undefined || value === null || value === ''
    ? null
    : dateTime(value, path, errors);

const oneOf = <T extends string>(
  value: unknown,
  values: readonly T[],
  path: string,
  errors: string[],
): T => {
  if (typeof value !== 'string' || !values.includes(value as T)) {
    errors.push(`${path} must be one of ${values.join(', ')}`);
    return values[0];
  }
  return value as T;
};

const array = (
  value: unknown,
  path: string,
  errors: string[],
  maximum: number,
) => {
  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array`);
    return [];
  }
  if (value.length > maximum) errors.push(`${path} must not exceed ${maximum} entries`);
  return value.slice(0, maximum);
};

const parseOrderLine = (value: unknown, path: string, errors: string[]) => {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object`);
    return null;
  }
  rejectUnknown(value, ['id', 'description', 'quantity', 'unit', 'unitPrice', 'projectPhaseId'], path, errors);
  return {
    id: text(value.id, `${path}.id`, errors, 160),
    description: text(value.description, `${path}.description`, errors, 1_000),
    quantity: number(value.quantity, `${path}.quantity`, errors, 0.001, 1_000_000_000),
    unit: text(value.unit, `${path}.unit`, errors, 40),
    unitPrice: number(value.unitPrice, `${path}.unitPrice`, errors, 0, 1_000_000_000),
    projectPhaseId: optionalText(value.projectPhaseId, `${path}.projectPhaseId`, errors, 160),
  };
};

const parsePurchaseOrder = (value: unknown, path: string, errors: string[]) => {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object`);
    return null;
  }
  rejectUnknown(value, [
    'id', 'number', 'scope', 'projectId', 'costCenterId', 'supplierName', 'status',
    'priority', 'orderDate', 'requiredDate', 'confirmedDeliveryDate', 'deliveryAddress',
    'requestedBy', 'approvedBy', 'notes', 'createdAt', 'updatedAt', 'lines',
  ], path, errors);
  const lines = array(value.lines, `${path}.lines`, errors, 1_000)
    .map((line, index) => parseOrderLine(line, `${path}.lines[${index}]`, errors))
    .filter((line): line is NonNullable<ReturnType<typeof parseOrderLine>> => Boolean(line));
  if (lines.length === 0) errors.push(`${path}.lines must contain at least one line`);
  return {
    id: text(value.id, `${path}.id`, errors, 160),
    number: text(value.number, `${path}.number`, errors, 80),
    scope: oneOf(value.scope, ['company', 'project'] as const, `${path}.scope`, errors),
    projectId: optionalText(value.projectId, `${path}.projectId`, errors, 160),
    costCenterId: text(value.costCenterId, `${path}.costCenterId`, errors, 160),
    supplierName: text(value.supplierName, `${path}.supplierName`, errors, 300),
    status: oneOf(value.status, [
      'draft', 'pending_approval', 'approved', 'ordered', 'partially_received', 'received', 'cancelled',
    ] as const, `${path}.status`, errors),
    priority: oneOf(value.priority, ['low', 'medium', 'high', 'critical'] as const, `${path}.priority`, errors),
    orderDate: dateTime(value.orderDate, `${path}.orderDate`, errors),
    requiredDate: dateTime(value.requiredDate, `${path}.requiredDate`, errors),
    confirmedDeliveryDate: optionalDateTime(value.confirmedDeliveryDate, `${path}.confirmedDeliveryDate`, errors),
    deliveryAddress: text(value.deliveryAddress, `${path}.deliveryAddress`, errors, 1_000),
    requestedBy: text(value.requestedBy, `${path}.requestedBy`, errors, 300),
    approvedBy: optionalText(value.approvedBy, `${path}.approvedBy`, errors, 300),
    notes: boundedText(value.notes, `${path}.notes`, errors, 4_000),
    createdAt: dateTime(value.createdAt, `${path}.createdAt`, errors),
    updatedAt: dateTime(value.updatedAt, `${path}.updatedAt`, errors),
    lines,
  };
};

const parseReceipt = (value: unknown, path: string, errors: string[]) => {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object`);
    return null;
  }
  rejectUnknown(value, [
    'id', 'number', 'purchaseOrderId', 'supplierDeliveryNoteNumber', 'receivedAt',
    'receivedBy', 'notes', 'lines',
  ], path, errors);
  const lines = array(value.lines, `${path}.lines`, errors, 1_000).map((line, index) => {
    const linePath = `${path}.lines[${index}]`;
    if (!isRecord(line)) {
      errors.push(`${linePath} must be an object`);
      return null;
    }
    rejectUnknown(line, ['purchaseOrderLineId', 'quantity'], linePath, errors);
    return {
      purchaseOrderLineId: text(line.purchaseOrderLineId, `${linePath}.purchaseOrderLineId`, errors, 160),
      quantity: number(line.quantity, `${linePath}.quantity`, errors, 0.001, 1_000_000_000),
    };
  }).filter((line): line is NonNullable<typeof line> => Boolean(line));
  if (lines.length === 0) errors.push(`${path}.lines must contain at least one line`);
  return {
    id: text(value.id, `${path}.id`, errors, 160),
    number: text(value.number, `${path}.number`, errors, 80),
    purchaseOrderId: text(value.purchaseOrderId, `${path}.purchaseOrderId`, errors, 160),
    supplierDeliveryNoteNumber: text(
      value.supplierDeliveryNoteNumber,
      `${path}.supplierDeliveryNoteNumber`,
      errors,
      160,
    ),
    receivedAt: dateTime(value.receivedAt, `${path}.receivedAt`, errors),
    receivedBy: text(value.receivedBy, `${path}.receivedBy`, errors, 300),
    notes: boundedText(value.notes, `${path}.notes`, errors, 4_000),
    lines,
  };
};

const parseInvoice = (value: unknown, path: string, errors: string[]) => {
  if (!isRecord(value)) {
    errors.push(`${path} must be an object`);
    return null;
  }
  rejectUnknown(value, [
    'id', 'number', 'supplierName', 'purchaseOrderId', 'invoiceDate', 'dueDate',
    'taxRate', 'status', 'createdBy', 'approvedBy', 'paidAt', 'createdAt', 'updatedAt', 'lines',
  ], path, errors);
  const lines = array(value.lines, `${path}.lines`, errors, 1_000).map((line, index) => {
    const linePath = `${path}.lines[${index}]`;
    if (!isRecord(line)) {
      errors.push(`${linePath} must be an object`);
      return null;
    }
    rejectUnknown(line, ['id', 'purchaseOrderLineId', 'description', 'quantity', 'unit', 'unitPrice'], linePath, errors);
    return {
      id: text(line.id, `${linePath}.id`, errors, 160),
      purchaseOrderLineId: text(line.purchaseOrderLineId, `${linePath}.purchaseOrderLineId`, errors, 160),
      description: text(line.description, `${linePath}.description`, errors, 1_000),
      quantity: number(line.quantity, `${linePath}.quantity`, errors, 0.001, 1_000_000_000),
      unit: text(line.unit, `${linePath}.unit`, errors, 40),
      unitPrice: number(line.unitPrice, `${linePath}.unitPrice`, errors, 0, 1_000_000_000),
    };
  }).filter((line): line is NonNullable<typeof line> => Boolean(line));
  if (lines.length === 0) errors.push(`${path}.lines must contain at least one line`);
  return {
    id: text(value.id, `${path}.id`, errors, 160),
    number: text(value.number, `${path}.number`, errors, 160),
    supplierName: text(value.supplierName, `${path}.supplierName`, errors, 300),
    purchaseOrderId: text(value.purchaseOrderId, `${path}.purchaseOrderId`, errors, 160),
    invoiceDate: dateTime(value.invoiceDate, `${path}.invoiceDate`, errors),
    dueDate: dateTime(value.dueDate, `${path}.dueDate`, errors),
    taxRate: number(value.taxRate, `${path}.taxRate`, errors, 0, 100),
    status: oneOf(value.status, ['pending_review', 'approved', 'rejected', 'paid'] as const, `${path}.status`, errors),
    createdBy: text(value.createdBy, `${path}.createdBy`, errors, 300),
    approvedBy: optionalText(value.approvedBy, `${path}.approvedBy`, errors, 300),
    paidAt: optionalDateTime(value.paidAt, `${path}.paidAt`, errors),
    createdAt: dateTime(value.createdAt, `${path}.createdAt`, errors),
    updatedAt: dateTime(value.updatedAt, `${path}.updatedAt`, errors),
    lines,
  };
};

const duplicateErrors = (
  values: string[],
  label: string,
  errors: string[],
) => {
  const seen = new Set<string>();
  for (const value of values) {
    const normalized = value.trim().toLocaleUpperCase('de-DE');
    if (seen.has(normalized)) errors.push(`${label} must be unique: ${value}`);
    seen.add(normalized);
  }
};

export const parseProcurementMigrationSource = (input: unknown): ParseResult => {
  if (!isRecord(input)) return { ok: false, errors: ['source must be an object'] };
  const errors: string[] = [];
  rejectUnknown(input, ['schemaVersion', 'exportedAt', 'purchaseOrders', 'goodsReceipts', 'supplierInvoices'], 'source', errors);
  if (input.schemaVersion !== PROCUREMENT_MIGRATION_SCHEMA_VERSION) {
    errors.push(`source.schemaVersion must be ${PROCUREMENT_MIGRATION_SCHEMA_VERSION}`);
  }
  const purchaseOrders = array(input.purchaseOrders, 'source.purchaseOrders', errors, 2_000)
    .map((value, index) => parsePurchaseOrder(value, `source.purchaseOrders[${index}]`, errors))
    .filter((value): value is NonNullable<ReturnType<typeof parsePurchaseOrder>> => Boolean(value));
  const goodsReceipts = array(input.goodsReceipts, 'source.goodsReceipts', errors, 10_000)
    .map((value, index) => parseReceipt(value, `source.goodsReceipts[${index}]`, errors))
    .filter((value): value is NonNullable<ReturnType<typeof parseReceipt>> => Boolean(value));
  const supplierInvoices = array(input.supplierInvoices, 'source.supplierInvoices', errors, 10_000)
    .map((value, index) => parseInvoice(value, `source.supplierInvoices[${index}]`, errors))
    .filter((value): value is NonNullable<ReturnType<typeof parseInvoice>> => Boolean(value));

  if (purchaseOrders.length === 0 && goodsReceipts.length === 0 && supplierInvoices.length === 0) {
    errors.push('source must contain at least one procurement record');
  }

  duplicateErrors(purchaseOrders.map((item) => item.id), 'purchase order id', errors);
  duplicateErrors(purchaseOrders.map((item) => item.number), 'purchase order number', errors);
  duplicateErrors(goodsReceipts.map((item) => item.id), 'goods receipt id', errors);
  duplicateErrors(goodsReceipts.map((item) => item.number), 'goods receipt number', errors);
  duplicateErrors(supplierInvoices.map((item) => item.id), 'supplier invoice id', errors);
  duplicateErrors(supplierInvoices.map((item) => item.number), 'supplier invoice number', errors);
  const orderById = new Map(purchaseOrders.map((order) => [order.id, order]));
  const lineToOrder = new Map<string, string>();
  for (const order of purchaseOrders) {
    if (order.scope === 'project' && !order.projectId) errors.push(`project order ${order.id} requires projectId`);
    duplicateErrors(order.lines.map((line) => line.id), `line id in order ${order.id}`, errors);
    for (const line of order.lines) {
      if (lineToOrder.has(line.id)) errors.push(`purchase order line id must be globally unique: ${line.id}`);
      lineToOrder.set(line.id, order.id);
    }
  }

  const receivedByLine = new Map<string, number>();
  for (const receipt of goodsReceipts) {
    const order = orderById.get(receipt.purchaseOrderId);
    if (!order) {
      errors.push(`goods receipt ${receipt.id} references unknown order ${receipt.purchaseOrderId}`);
      continue;
    }
    const seenLines = new Set<string>();
    for (const line of receipt.lines) {
      if (seenLines.has(line.purchaseOrderLineId)) errors.push(`goods receipt ${receipt.id} repeats line ${line.purchaseOrderLineId}`);
      seenLines.add(line.purchaseOrderLineId);
      if (lineToOrder.get(line.purchaseOrderLineId) !== order.id) {
        errors.push(`goods receipt ${receipt.id} references a line outside its order`);
        continue;
      }
      receivedByLine.set(
        line.purchaseOrderLineId,
        (receivedByLine.get(line.purchaseOrderLineId) ?? 0) + line.quantity,
      );
    }
  }
  for (const order of purchaseOrders) {
    for (const line of order.lines) {
      if ((receivedByLine.get(line.id) ?? 0) > line.quantity + 0.0005) {
        errors.push(`received quantity exceeds order ${order.number}, line ${line.id}`);
      }
    }
  }

  const previousInvoicesByOrder = new Map<string, ProcurementMigrationSource['supplierInvoices']>();
  for (const invoice of [...supplierInvoices].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const order = orderById.get(invoice.purchaseOrderId);
    if (!order) {
      errors.push(`supplier invoice ${invoice.id} references unknown order ${invoice.purchaseOrderId}`);
      continue;
    }
    if (invoice.supplierName.trim().toLocaleUpperCase('de-DE') !== order.supplierName.trim().toLocaleUpperCase('de-DE')) {
      errors.push(`supplier invoice ${invoice.id} supplier differs from its order`);
    }
    const previous = previousInvoicesByOrder.get(order.id) ?? [];
    try {
      const match = buildThreeWayMatch(
        order.lines.map((line) => ({
          id: line.id,
          quantity: line.quantity,
          receivedQuantity: receivedByLine.get(line.id) ?? 0,
          unitPrice: line.unitPrice,
        })),
        previous.map((item) => ({
          status: ({
            pending_review: 'PENDING_REVIEW', approved: 'APPROVED', rejected: 'REJECTED', paid: 'PAID',
          } as const)[item.status],
          lines: item.lines.map((line) => ({
            purchaseOrderLineId: line.purchaseOrderLineId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
          })),
        })),
        invoice.lines.map((line) => ({
          purchaseOrderLineId: line.purchaseOrderLineId,
          quantity: line.quantity,
          unitPrice: line.unitPrice,
        })),
      );
      if (match.status === 'BLOCKED' && ['approved', 'paid'].includes(invoice.status)) {
        errors.push(`approved supplier invoice ${invoice.id} exceeds received quantity`);
      }
    } catch (error) {
      errors.push(`supplier invoice ${invoice.id}: ${error instanceof Error ? error.message : 'invalid'}`);
    }
    previousInvoicesByOrder.set(order.id, [...previous, invoice]);
  }

  const exportedAt = dateTime(input.exportedAt, 'source.exportedAt', errors);
  return errors.length > 0
    ? { ok: false, errors: errors.slice(0, 200) }
    : {
        ok: true,
        value: {
          schemaVersion: PROCUREMENT_MIGRATION_SCHEMA_VERSION,
          exportedAt,
          purchaseOrders,
          goodsReceipts,
          supplierInvoices,
        },
      };
};

const canonicalize = (value: unknown): string => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map((key) => `${JSON.stringify(key)}:${canonicalize(record[key])}`).join(',')}}`;
};

export const calculateProcurementMigrationHash = (source: ProcurementMigrationSource) =>
  createHash('sha256').update(canonicalize(source), 'utf8').digest('hex');

export const stableProcurementCode = (prefix: 'SUP' | 'SKU', value: string) =>
  `${prefix}-${createHash('sha256').update(value.trim().toLocaleUpperCase('de-DE'), 'utf8').digest('hex').slice(0, 16).toUpperCase()}`;
