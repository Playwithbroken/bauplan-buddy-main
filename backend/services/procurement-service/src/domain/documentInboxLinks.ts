import type { Prisma } from '@bauplan/database';

const limit = 200;
const detailLimit = 2000;
const kinds = ['PurchaseOrder', 'SupplierInvoice', 'SupplierOrderConfirmation', 'GoodsReceipt', 'GoodsReceiptBatch'] as const;
type Kind = typeof kinds[number];
type Project = { id: string; number: string; name: string };
type Receipt = { number: string; supplierDeliveryNoteNumber: string | null; status: string };
export type DocumentInboxLinks = {
  schemaVersion: 1; organizationId: string; documentId: string;
  state: 'UNLINKED' | 'RESOLVED' | 'UNAVAILABLE' | 'UNSUPPORTED';
  target: { kind: Kind; number: string | null; reference: string | null; status: string | null; isCurrentRevision: boolean | null } | null;
  orders: Array<{ id: string; number: string; projectAssignment: 'PROJECT' | 'COMPANY' | 'UNAVAILABLE'; project: Project | null }>;
  receipts: Receipt[];
  directProject?: Project;
};

/** Read-only, bounded projection. No amounts, extraction, original bytes or inferred assignments. */
export async function loadDocumentInboxLinks(tx: Prisma.TransactionClient, organizationId: string, documentId: string): Promise<DocumentInboxLinks | null> {
  const item = await tx.documentInboxItem.findFirst({ where: { id: documentId, organizationId }, select: { status: true, linkedEntityType: true, linkedEntityId: true } });
  if (!item) return null;
  const result: DocumentInboxLinks = { schemaVersion: 1, organizationId, documentId, state: 'UNAVAILABLE', target: null, orders: [], receipts: [] };
  if (!item.linkedEntityId && !item.linkedEntityType && item.status !== 'LINKED') return { ...result, state: 'UNLINKED' };
  if (!item.linkedEntityId || !item.linkedEntityType || item.status !== 'LINKED') return result;
  if (!kinds.includes(item.linkedEntityType as Kind)) return { ...result, state: 'UNSUPPORTED' };
  const kind = item.linkedEntityType as Kind;
  const where = { id: item.linkedEntityId, organizationId };
  const orderIds = new Set<string>();
  const snapshots: Array<{ purchaseOrderId: string; projectId: string | null }> = [];
  let target: DocumentInboxLinks['target'] = null;
  let receipts: Receipt[] = [];
  if (kind === 'PurchaseOrder') {
    const order = await tx.purchaseOrder.findFirst({ where, select: { id: true, number: true, status: true } });
    if (!order) return result;
    orderIds.add(order.id);
    target = { kind, number: order.number, reference: null, status: order.status, isCurrentRevision: null };
  } else if (kind === 'SupplierInvoice') {
    const invoice = await tx.supplierInvoice.findFirst({ where, select: { number: true, invoiceNumber: true, status: true, purchaseOrderId: true,
      directProject: { select: { id: true, number: true, name: true } },
      lines: { take: detailLimit + 1, select: { purchaseOrderLine: { select: { purchaseOrderId: true } } } },
      orderAllocations: { take: limit + 1, select: { purchaseOrderId: true } },
      ancillaryCosts: { take: limit + 1, select: { allocations: { take: limit + 1, select: { purchaseOrderId: true, projectId: true } } } },
    } });
    if (!invoice) return result;
    if (invoice.lines.length > detailLimit || invoice.orderAllocations.length > limit || invoice.ancillaryCosts.length > limit
      || invoice.ancillaryCosts.some(cost => cost.allocations.length > limit)) throw new Error('document_links_limit');
    if (invoice.directProject) {
      if (invoice.purchaseOrderId || invoice.lines.length || invoice.orderAllocations.length || invoice.ancillaryCosts.length) return result;
      return { ...result, state: 'RESOLVED', target: { kind, number: invoice.number, reference: invoice.invoiceNumber, status: invoice.status, isCurrentRevision: null },
        directProject: invoice.directProject };
    }
    if (!invoice.purchaseOrderId) return result;
    orderIds.add(invoice.purchaseOrderId);
    invoice.lines.forEach(line => orderIds.add(line.purchaseOrderLine.purchaseOrderId));
    invoice.orderAllocations.forEach(allocation => orderIds.add(allocation.purchaseOrderId));
    invoice.ancillaryCosts.forEach(cost => cost.allocations.forEach(allocation => { orderIds.add(allocation.purchaseOrderId); snapshots.push(allocation); }));
    if (snapshots.length > detailLimit) throw new Error('document_links_limit');
    target = { kind, number: invoice.number, reference: invoice.invoiceNumber, status: invoice.status, isCurrentRevision: null };
  } else if (kind === 'SupplierOrderConfirmation') {
    const confirmation = await tx.supplierOrderConfirmation.findFirst({ where, select: { confirmationNumber: true, status: true, purchaseOrderId: true, isCurrentRevision: true } });
    if (!confirmation) return result;
    orderIds.add(confirmation.purchaseOrderId);
    target = { kind, number: confirmation.confirmationNumber, reference: null, status: confirmation.status, isCurrentRevision: confirmation.isCurrentRevision };
  } else if (kind === 'GoodsReceipt') {
    const receipt = await tx.goodsReceipt.findFirst({ where, select: { number: true, status: true, purchaseOrderId: true, supplierDeliveryNoteNumber: true } });
    if (!receipt) return result;
    orderIds.add(receipt.purchaseOrderId);
    receipts = [{ number: receipt.number, supplierDeliveryNoteNumber: receipt.supplierDeliveryNoteNumber, status: receipt.status }];
    target = { kind, number: receipt.number, reference: receipt.supplierDeliveryNoteNumber, status: receipt.status, isCurrentRevision: null };
  } else {
    const batch = await tx.goodsReceiptBatch.findFirst({ where: { ...where, documentInboxItemId: documentId }, select: {
      receipts: { where: { organizationId }, take: limit + 1, orderBy: { number: 'asc' }, select: { number: true, status: true, purchaseOrderId: true, supplierDeliveryNoteNumber: true } },
    } });
    if (!batch || !batch.receipts.length) return result;
    if (batch.receipts.length > limit) throw new Error('document_links_limit');
    batch.receipts.forEach(receipt => orderIds.add(receipt.purchaseOrderId));
    receipts = batch.receipts.map(({ number, supplierDeliveryNoteNumber, status }) => ({ number, supplierDeliveryNoteNumber, status }));
    target = { kind, number: null, reference: null, status: null, isCurrentRevision: null };
  }
  if (orderIds.size > limit) throw new Error('document_links_limit');
  const orders = await tx.purchaseOrder.findMany({ where: { organizationId, id: { in: [...orderIds] } }, select: { id: true, number: true, projectId: true }, orderBy: { number: 'asc' }, take: limit + 1 });
  // Never silently omit a dangling or cross-tenant relation and call the remainder complete.
  if (orders.length !== orderIds.size || snapshots.some(snapshot => orders.find(order => order.id === snapshot.purchaseOrderId)?.projectId !== snapshot.projectId)) return result;
  const projectIds = [...new Set(orders.map(order => order.projectId).filter((id): id is string => Boolean(id)))];
  const projects = projectIds.length ? await tx.project.findMany({ where: { organizationId, id: { in: projectIds } }, select: { id: true, number: true, name: true }, take: limit + 1 }) : [];
  return { ...result, state: 'RESOLVED', target, receipts, orders: orders.map(order => {
    const project = projects.find(project => project.id === order.projectId) ?? null;
    return { id: order.id, number: order.number, projectAssignment: order.projectId ? project ? 'PROJECT' : 'UNAVAILABLE' : 'COMPANY', project };
  }) };
}
