import assert from 'node:assert/strict';
import test from 'node:test';
import type { Prisma } from '@bauplan/database';
import { loadDocumentInboxLinks } from '../src/domain/documentInboxLinks';

function setup(kind: string | null = 'PurchaseOrder', changes: Record<string, unknown> = {}) {
  const calls: Array<{ model: string; input: any }> = [];
  const values: Record<string, any> = {
    documentInboxItem: { status: 'LINKED', linkedEntityType: kind, linkedEntityId: 'target-1' },
    purchaseOrder: [{ id: 'order-1', number: 'BE-1', status: 'ORDERED', projectId: 'project-1' }],
    project: [{ id: 'project-1', number: 'BV-1', name: 'Baustelle Nord' }],
    supplierInvoice: { number: 'ER-1', invoiceNumber: 'SUP-1', status: 'APPROVED', purchaseOrderId: 'order-1', lines: [], orderAllocations: [], ancillaryCosts: [] },
    supplierOrderConfirmation: { confirmationNumber: 'AB-1', purchaseOrderId: 'order-1', status: 'CONFIRMED', isCurrentRevision: false },
    goodsReceipt: { number: 'WE-1', purchaseOrderId: 'order-1', status: 'COMPLETED', supplierDeliveryNoteNumber: 'LS-1' },
    goodsReceiptBatch: { receipts: [{ number: 'WE-1', purchaseOrderId: 'order-1', status: 'COMPLETED', supplierDeliveryNoteNumber: 'LS-1' }] },
    ...changes,
  };
  const tx = Object.fromEntries(Object.keys(values).map(model => [model, Object.fromEntries(['findFirst', 'findMany'].map(method => [method, async (input: any) => {
    calls.push({ model, input }); const value = values[model]; return method === 'findFirst' && Array.isArray(value) ? value[0] ?? null : value;
  }]))])) as unknown as Prisma.TransactionClient;
  return { tx, calls, run: () => loadDocumentInboxLinks(tx, 'company-a', 'doc-1') };
}
test('never looks up another entity for missing, unlinked, inconsistent or unknown inbox links', async () => {
  for (const [documentInboxItem, state] of [[null, null], [{ status: 'RECEIVED', linkedEntityId: null, linkedEntityType: null }, 'UNLINKED'],
    [{ status: 'LINKED', linkedEntityId: null, linkedEntityType: null }, 'UNAVAILABLE'],
    [{ status: 'REVIEW_REQUIRED', linkedEntityId: 'target', linkedEntityType: 'PurchaseOrder' }, 'UNAVAILABLE'],
    [{ status: 'LINKED', linkedEntityId: 'target', linkedEntityType: 'LEGACY' }, 'UNSUPPORTED']] as const) {
    const lab = setup(null, { documentInboxItem }); const result = await lab.run(); assert.equal(result?.state ?? null, state);
    assert.equal(lab.calls.length, 1); assert.deepEqual(lab.calls[0].input.where, { id: 'doc-1', organizationId: 'company-a' });
  }
});
test('resolves each supported entity using tenant-scoped projected metadata, no prices or original payloads', async () => {
  for (const kind of ['PurchaseOrder', 'SupplierInvoice', 'SupplierOrderConfirmation', 'GoodsReceipt', 'GoodsReceiptBatch']) {
    const lab = setup(kind); const result = await lab.run(); assert.equal(result?.state, 'RESOLVED'); assert.equal(result?.target?.kind, kind);
    assert.equal(result?.orders[0].project?.name, 'Baustelle Nord');
    for (const { input } of lab.calls) { assert.equal(input.where.organizationId, 'company-a'); assert(input.select); assert(!input.include); }
    for (const forbidden of ['netAmount', 'unitPrice', 'totalAmount', 'content', 'extraction', 'originalDocument', 'budget']) assert(!JSON.stringify(lab.calls).includes(`"${forbidden}"`));
    if (kind === 'SupplierOrderConfirmation') assert.equal(result?.target?.isCurrentRevision, false);
    if (kind === 'GoodsReceiptBatch') assert.equal(lab.calls.find(call => call.model === 'goodsReceiptBatch')?.input.where.documentInboxItemId, 'doc-1');
  }
});
test('collects primary, line, allocated and ancillary invoice orders once and keeps company/project gaps distinct', async () => {
  const lab = setup('SupplierInvoice', { supplierInvoice: { number: 'ER-1', invoiceNumber: 'SUP-1', status: 'PENDING_REVIEW', purchaseOrderId: 'order-1',
    lines: [{ purchaseOrderLine: { purchaseOrderId: 'order-2' } }], orderAllocations: [{ purchaseOrderId: 'order-1' }],
    ancillaryCosts: [{ allocations: [{ purchaseOrderId: 'order-3', projectId: 'missing-project' }] }] },
    purchaseOrder: [{ id: 'order-1', number: 'BE-1', projectId: 'project-1' }, { id: 'order-2', number: 'BE-2', projectId: null }, { id: 'order-3', number: 'BE-3', projectId: 'missing-project' }],
  });
  const result = await lab.run(); assert.equal(result?.state, 'RESOLVED');
  assert.deepEqual(result?.orders.map(order => order.projectAssignment), ['PROJECT', 'COMPANY', 'UNAVAILABLE']);
  assert.deepEqual(lab.calls.find(call => call.model === 'purchaseOrder')?.input.where.id.in, ['order-1', 'order-2', 'order-3']);
});
test('reports unavailable rather than partial success when linked target/order is missing or ancillary snapshot disagrees', async () => {
  for (const lab of [setup('SupplierInvoice', { supplierInvoice: null }), setup('PurchaseOrder', { purchaseOrder: [] }),
    setup('GoodsReceiptBatch', { goodsReceiptBatch: { receipts: [] } }),
    setup('SupplierInvoice', { supplierInvoice: { number: 'ER-1', invoiceNumber: 'SUP-1', status: 'APPROVED', purchaseOrderId: 'order-1', lines: [], orderAllocations: [], ancillaryCosts: [{ allocations: [{ purchaseOrderId: 'order-1', projectId: 'other-project' }] }] } }),
    setup('SupplierOrderConfirmation', { purchaseOrder: [] })]) {
    const result = await lab.run(); assert.equal(result?.state, 'UNAVAILABLE'); assert.equal(result?.target, null); assert.deepEqual(result?.orders, []);
  }
});
test('resolves every order of a multi-order delivery and fails closed at hard limits', async () => {
  const second = { number: 'WE-2', purchaseOrderId: 'order-2', status: 'COMPLETED', supplierDeliveryNoteNumber: 'LS-1' };
  const lab = setup('GoodsReceiptBatch', { goodsReceiptBatch: { receipts: [{ ...second, number: 'WE-1', purchaseOrderId: 'order-1' }, second] }, purchaseOrder: [{ id: 'order-1', number: 'BE-1', projectId: null }, { id: 'order-2', number: 'BE-2', projectId: null }] });
  assert.equal((await lab.run())?.orders.length, 2);
  await assert.rejects(setup('GoodsReceiptBatch', { goodsReceiptBatch: { receipts: Array(201).fill(second) } }).run(), /document_links_limit/);
  await assert.rejects(setup('SupplierInvoice', { supplierInvoice: { lines: Array(2001).fill({}), orderAllocations: [], ancillaryCosts: [] } }).run(), /document_links_limit/);
});
