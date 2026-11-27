import { priceClarificationAction } from './supplierInvoicePriceClarification';

export const supplierInvoiceHistoryActions = [
  'SUPPLIER_INVOICE_CREATED',
  'SUPPLIER_INVOICE_ORIGINAL_STORED',
  'SUPPLIER_INVOICE_DIRECT_PROJECT_CHANGED',
  'SUPPLIER_INVOICE_APPROVED',
  'SUPPLIER_INVOICE_REJECTED',
  'SUPPLIER_INVOICE_PAID',
  priceClarificationAction,
] as const;

type HistoryAction = typeof supplierInvoiceHistoryActions[number];
type AuditEvent = {
  id: string;
  action: string;
  actorId: string;
  actorRole: string;
  occurredAt: Date;
  payload: unknown;
};

const record = (value: unknown): Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
  ? value as Record<string, unknown>
  : {};
const text = (value: unknown) => typeof value === 'string' ? value : null;
const integer = (value: unknown) => typeof value === 'number' && Number.isInteger(value) ? value : null;
const boolean = (value: unknown) => typeof value === 'boolean' ? value : null;
const project = (value: unknown) => {
  const { id, number, name } = record(value);
  return typeof id === 'string' && typeof number === 'string' && typeof name === 'string' ? { id, number, name } : null;
};

export const projectSupplierInvoiceHistory = (event: AuditEvent) => {
  if (!supplierInvoiceHistoryActions.includes(event.action as HistoryAction)) {
    throw new Error('supplier_invoice_history_action_invalid');
  }
  const payload = record(event.payload);
  const action = event.action as HistoryAction;
  const isClarification = action === priceClarificationAction;
  const inferredStatuses = action === 'SUPPLIER_INVOICE_APPROVED'
    ? { from: 'PENDING_REVIEW', to: 'APPROVED' }
    : action === 'SUPPLIER_INVOICE_PAID'
      ? { from: 'APPROVED', to: 'PAID' }
      : { from: null, to: null };
  const originalEvidence = action === 'SUPPLIER_INVOICE_ORIGINAL_STORED' ? {
    originalFileName: text(payload.fileName),
    originalMimeType: text(payload.mimeType),
    originalByteSize: integer(payload.byteSize),
    originalSha256: text(payload.sha256),
  } : {};
  return {
    id: event.id,
    action,
    actorId: event.actorId,
    actorRole: event.actorRole,
    occurredAt: event.occurredAt.toISOString(),
    fromStatus: isClarification ? null : text(payload.previousStatus) ?? inferredStatuses.from,
    toStatus: isClarification ? null : text(payload.status) ?? inferredStatuses.to,
    previousVersion: integer(payload.previousVersion),
    version: integer(payload.version),
    savedMatchStatus: text(payload.previousMatchStatus) ?? text(payload.matchStatus),
    currentMatchStatus: text(payload.currentMatchStatus) ?? text(payload.matchStatus),
    reason: text(payload.reason),
    orderVersion: integer(payload.orderVersion),
    priceDeviationOverride: boolean(payload.priceDeviationOverride),
    ...originalEvidence,
    ...(isClarification ? { priceClarificationStatus: text(payload.status), position: text(payload.position), actorName: text(payload.actorName) } : {}),
    ...(action === 'SUPPLIER_INVOICE_DIRECT_PROJECT_CHANGED' ? {
      previousProject: project(payload.previousProject), project: project(payload.project),
    } : {}),
  };
};
