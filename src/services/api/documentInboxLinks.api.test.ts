import { apiClient } from '@/services/apiClient';
import { getDocumentInboxLinks, type DocumentInboxLinks } from './documentInboxLinks.api';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn() } }));
const get = jest.mocked(apiClient.get);
const fixture = (): DocumentInboxLinks => ({ schemaVersion: 1, organizationId: 'company-a', documentId: 'doc-1', state: 'RESOLVED', target: { kind: 'SupplierInvoice', number: 'ER-1', reference: 'SUP-1', status: 'APPROVED', isCurrentRevision: null }, orders: [{ id: 'order-1', number: 'BE-1', projectAssignment: 'PROJECT', project: { id: 'project-1', number: 'BV-1', name: 'Nord' } }], receipts: [] });
beforeEach(() => get.mockReset());
it('uses a scoped read with cancellation, no supplied parameters and no automatic retries', async () => {
  get.mockResolvedValue({ data: fixture() }); const signal = new AbortController().signal;
  expect(await getDocumentInboxLinks('doc-1', 'company-a', { signal, retries: 5, params: { organizationId: 'b' } })).toEqual(fixture());
  expect(get).toHaveBeenCalledWith('/procurement/document-inbox/doc-1/links', { signal, retries: 0, params: undefined });
});
it.each(['company', 'document', 'state', 'extra price', 'extra bytes', 'duplicate', 'wrong project', 'unknown status', 'unknown target', 'empty resolved', 'bad revision', 'partial unavailable', 'unexpected receipts'])("rejects inconsistent or unexpected metadata: %s", async corruption => {
  const value = fixture();
  if (corruption === 'company') value.organizationId = 'company-b';
  if (corruption === 'document') value.documentId = 'doc-2';
  if (corruption === 'state') value.state = 'OTHER' as never;
  if (corruption === 'extra price') Object.assign(value.orders[0], { netAmount: '10.00' });
  if (corruption === 'extra bytes') Object.assign(value, { content: 'private' });
  if (corruption === 'duplicate') value.orders.push(value.orders[0]);
  if (corruption === 'wrong project') value.orders[0].projectAssignment = 'COMPANY';
  if (corruption === 'unknown status') value.target!.status = 'UNKNOWN';
  if (corruption === 'unknown target') value.target!.kind = 'constructor' as never;
  if (corruption === 'empty resolved') value.orders = [];
  if (corruption === 'bad revision') value.target!.isCurrentRevision = true;
  if (corruption === 'partial unavailable') value.state = 'UNAVAILABLE';
  if (corruption === 'unexpected receipts') value.receipts = [{ number: 'WE-1', status: 'COMPLETED', supplierDeliveryNoteNumber: null }];
  get.mockResolvedValue({ data: value }); await expect(getDocumentInboxLinks('doc-1', 'company-a')).rejects.toThrow('document_links_invalid');
});
it.each(['UNLINKED', 'UNAVAILABLE', 'UNSUPPORTED'] as const)('accepts explicit non-resolution: %s', async state => {
  const value = { ...fixture(), state, target: null, orders: [], receipts: [] }; get.mockResolvedValue({ data: value }); expect(await getDocumentInboxLinks('doc-1', 'company-a')).toEqual(value);
});
it('accepts bounded multi-order receipts but rejects duplicated receipt numbers', async () => {
  const value = fixture(); value.target = { kind: 'GoodsReceiptBatch', number: null, reference: null, status: null, isCurrentRevision: null };
  value.receipts = [{ number: 'WE-1', status: 'COMPLETED', supplierDeliveryNoteNumber: 'LS-1' }]; get.mockResolvedValue({ data: value }); expect(await getDocumentInboxLinks('doc-1', 'company-a')).toEqual(value);
  value.receipts.push(value.receipts[0]); await expect(getDocumentInboxLinks('doc-1', 'company-a')).rejects.toThrow();
});
it('rejects path injection before transport and propagates failed reads', async () => {
  await expect(getDocumentInboxLinks('../other', 'company-a')).rejects.toThrow('document_links_context_invalid'); expect(get).not.toHaveBeenCalled();
  get.mockRejectedValue(new Error('offline')); await expect(getDocumentInboxLinks('doc-1', 'company-a')).rejects.toThrow('offline');
});
