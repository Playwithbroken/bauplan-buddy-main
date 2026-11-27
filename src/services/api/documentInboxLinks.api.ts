import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

export type InboxProjectLink = { id: string; number: string; name: string };
export type DocumentInboxLinks = {
  schemaVersion: 1; organizationId: string; documentId: string;
  state: 'UNLINKED' | 'RESOLVED' | 'UNAVAILABLE' | 'UNSUPPORTED';
  target: { kind: 'PurchaseOrder' | 'SupplierInvoice' | 'SupplierOrderConfirmation' | 'GoodsReceipt' | 'GoodsReceiptBatch'; number: string | null; reference: string | null; status: string | null; isCurrentRevision: boolean | null } | null;
  orders: Array<{ id: string; number: string; projectAssignment: 'PROJECT' | 'COMPANY' | 'UNAVAILABLE'; project: InboxProjectLink | null }>;
  receipts: Array<{ number: string; supplierDeliveryNoteNumber: string | null; status: string }>;
  directProject?: InboxProjectLink;
};
const statuses = {
  PurchaseOrder: ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'],
  SupplierInvoice: ['PENDING_REVIEW', 'APPROVED', 'PAID', 'REJECTED'],
  SupplierOrderConfirmation: ['CONFIRMED', 'DEVIATION', 'REJECTED'],
  GoodsReceipt: ['PENDING', 'COMPLETED', 'REJECTED'], GoodsReceiptBatch: [],
};
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const keys = (value: Record<string, unknown>, expected: string[]) => Object.keys(value).length === expected.length && expected.every(key => key in value);
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 4096;
const id = (value: unknown): value is string => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(value);
const nullableText = (value: unknown) => value === null || text(value);
export function isDocumentInboxLinks(value: unknown, documentId: string, organizationId: string): value is DocumentInboxLinks {
  if (!record(value) || !keys(value, ['schemaVersion', 'organizationId', 'documentId', 'state', 'target', 'orders', 'receipts', ...(value.directProject === undefined ? [] : ['directProject'])]) || value.schemaVersion !== 1
    || value.organizationId !== organizationId || value.documentId !== documentId || !['UNLINKED', 'RESOLVED', 'UNAVAILABLE', 'UNSUPPORTED'].includes(String(value.state))
    || !Array.isArray(value.orders) || value.orders.length > 200 || !Array.isArray(value.receipts) || value.receipts.length > 200) return false;
  if (value.state !== 'RESOLVED') return value.target === null && !value.orders.length && !value.receipts.length && value.directProject === undefined;
  const target = value.target;
  if (!record(target) || !keys(target, ['kind', 'number', 'reference', 'status', 'isCurrentRevision']) || !Object.prototype.hasOwnProperty.call(statuses, String(target.kind))
    || !nullableText(target.number) || !nullableText(target.reference)) return false;
  if (value.directProject !== undefined) {
    const project = value.directProject;
    if (target.kind !== 'SupplierInvoice' || value.orders.length || !record(project) || !keys(project, ['id', 'number', 'name'])
      || !id(project.id) || !text(project.number) || !text(project.name)) return false;
  } else if (!value.orders.length) return false;
  if (target.kind === 'GoodsReceiptBatch') {
    if (target.number !== null || target.reference !== null || target.status !== null || target.isCurrentRevision !== null || !value.receipts.length) return false;
  } else if (!text(target.number) || !statuses[target.kind as keyof typeof statuses].includes(String(target.status))
    || (target.kind === 'SupplierOrderConfirmation' ? typeof target.isCurrentRevision !== 'boolean' : target.isCurrentRevision !== null)) return false;
  if (target.kind === 'GoodsReceipt' ? value.receipts.length !== 1 : target.kind !== 'GoodsReceiptBatch' && value.receipts.length > 0) return false;
  const seen = new Set<string>();
  const projects = new Map<string, string>();
  for (const order of value.orders) {
    if (!record(order) || !keys(order, ['id', 'number', 'projectAssignment', 'project']) || !id(order.id) || seen.has(order.id) || !text(order.number)
      || !['PROJECT', 'COMPANY', 'UNAVAILABLE'].includes(String(order.projectAssignment))) return false;
    seen.add(order.id);
    const project = order.project;
    if (order.projectAssignment !== 'PROJECT') { if (project !== null) return false; }
    else {
      if (!record(project) || !keys(project, ['id', 'number', 'name']) || !id(project.id) || !text(project.number) || !text(project.name)) return false;
      const previous = projects.get(project.id); const identity = JSON.stringify([project.number, project.name]);
      if (previous && previous !== identity) return false;
      projects.set(project.id, identity);
    }
  }
  const receiptNumbers = new Set<string>();
  for (const receipt of value.receipts) {
    if (!record(receipt) || !keys(receipt, ['number', 'supplierDeliveryNoteNumber', 'status']) || !text(receipt.number) || receiptNumbers.has(receipt.number)
      || !nullableText(receipt.supplierDeliveryNoteNumber) || !statuses.GoodsReceipt.includes(String(receipt.status))) return false;
    receiptNumbers.add(receipt.number);
  }
  if (target.kind === 'GoodsReceipt' && (value.receipts[0].number !== target.number || value.receipts[0].supplierDeliveryNoteNumber !== target.reference || value.receipts[0].status !== target.status)) return false;
  return true;
}

export async function getDocumentInboxLinks(documentId: string, organizationId: string, options?: ApiRequestOptions): Promise<DocumentInboxLinks> {
  if (!id(documentId) || !text(organizationId)) throw new Error('document_links_context_invalid');
  const response = await apiClient.get<{ data: DocumentInboxLinks }>(`/procurement/document-inbox/${encodeURIComponent(documentId)}/links`, { ...options, params: undefined, retries: 0 });
  if (!isDocumentInboxLinks(response.data, documentId, organizationId)) throw new Error('document_links_invalid');
  return response.data;
}
