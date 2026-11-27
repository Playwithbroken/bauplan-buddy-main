import { Prisma } from '@bauplan/database';
import { extractDocumentText } from './documentTextExtraction';
import { extractSupplierOrderDocument, hashSupplierOrderDocument, type ConfirmationOrderCandidate } from './supplierOrderDocument';
import { hashPurchaseOrderDispatchSnapshot, type PurchaseOrderDispatchSnapshot } from './purchaseOrderDispatch';

export async function supplierOrderEvidenceReady(client: Prisma.TransactionClient) {
  const result = await client.$queryRaw<Array<{ ready: boolean }>>(Prisma.sql`SELECT
    (SELECT count(*) = 3 FROM pg_trigger WHERE NOT tgisinternal AND tgenabled IN ('O', 'A')
      AND ((tgrelid = to_regclass('"DocumentInboxItem"') AND tgname = 'DocumentInboxItem_supplier_order_evidence')
        OR (tgrelid = to_regclass('"SupplierOrderConfirmation"') AND tgname = 'SupplierOrderConfirmation_document_evidence')
        OR (tgrelid = to_regclass('"PurchaseOrder"') AND tgname = 'PurchaseOrder_document_evidence_delete')))
    AND EXISTS (SELECT 1 FROM pg_index WHERE indexrelid = to_regclass('"DocumentInboxItem_supplier_order_target_key"') AND indisvalid AND indisunique)
    AS ready`);
  return result[0]?.ready === true;
}
export async function assertSupplierOrderEvidenceSchema(client: Prisma.TransactionClient) {
  if (!await supplierOrderEvidenceReady(client)) throw new Error('order_document_schema_unavailable');
}

export async function readSupplierOrderOriginal(client: Prisma.TransactionClient, organizationId: string, itemId: string) {
  const item = await client.documentInboxItem.findFirst({ where: { id: itemId, organizationId } });
  if (!item) throw new Error('document_inbox_item_not_found');
  if (!['RECEIVED', 'REVIEW_REQUIRED'].includes(item.status) || item.linkedEntityId) throw new Error('document_inbox_already_linked');
  const text = await extractDocumentText(Buffer.from(item.content), item.mimeType);
  const extraction = extractSupplierOrderDocument(text.text, text.source, text.confidence);
  if (!extraction) throw new Error('order_document_not_recognized');
  return { item, extraction, extractionHash: hashSupplierOrderDocument(extraction) };
}
export const loadConfirmationOrders = (client: Prisma.TransactionClient, organizationId: string) => client.purchaseOrder.findMany({
  where: { organizationId }, take: 501, orderBy: { id: 'asc' },
  include: { supplier: true, lines: { include: { inventoryItem: true } }, dispatches: { orderBy: { createdAt: 'desc' } } },
});
type Order = Awaited<ReturnType<typeof loadConfirmationOrders>>[number];
export function dispatchMatchesCurrentOrder(snapshot: PurchaseOrderDispatchSnapshot, order: Pick<Order, 'id' | 'number' | 'supplierId' | 'currency' | 'expectedDate' | 'totalAmount' | 'lines'>) {
  return snapshot?.schemaVersion === 1 && Boolean(snapshot.order && snapshot.supplier && Array.isArray(snapshot.lines))
    && snapshot.order.id === order.id && snapshot.order.number === order.number
    && snapshot.supplier.id === order.supplierId && snapshot.order.currency === order.currency
    && snapshot.order.expectedDate?.slice(0, 10) === order.expectedDate?.toISOString().slice(0, 10)
    && Number(snapshot.order.totalAmount) === Number(order.totalAmount)
    && snapshot.lines.length === order.lines.length && snapshot.lines.every(line => order.lines.some(current => current.id === line.id
      && current.inventoryItemId === line.inventoryItemId && Number(current.quantity) === Number(line.quantity) && Number(current.unitPrice) === Number(line.unitPrice)));
}
export const confirmationCandidates = (orders: Order[]): ConfirmationOrderCandidate[] => orders.map(order => ({
  id: order.id, number: order.number, organizationId: order.organizationId, version: order.version, status: order.status, supplierName: order.supplier.name,
  dispatches: order.dispatches.map(dispatch => {
    const snapshot = dispatch.snapshot as unknown as PurchaseOrderDispatchSnapshot;
    return { id: dispatch.id, orderVersion: dispatch.orderVersion, status: dispatch.status, snapshotHash: dispatch.snapshotHash, snapshot,
      createdAt: dispatch.createdAt.toISOString(), commerciallyCurrent: dispatchMatchesCurrentOrder(snapshot, order)
        && hashPurchaseOrderDispatchSnapshot(snapshot) === dispatch.snapshotHash };
  }),
}));
