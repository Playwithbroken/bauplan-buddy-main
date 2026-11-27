import { procurementApi, type DocumentInboxPage } from './procurement.api';
import { apiClient } from '@/services/apiClient';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn() } }));
const get = jest.mocked(apiClient.get);
const fixture = (): DocumentInboxPage => ({ items: [{ id: 'doc-1', source: 'UPLOAD', status: 'REVIEW_REQUIRED', fileName: 'rechnung.pdf', mimeType: 'application/pdf', byteSize: 2048, sha256: 'a'.repeat(64), senderEmail: null, emailSubject: null, documentType: 'SUPPLIER_INVOICE', extractionScore: 0.9, linkedEntityType: null, linkedEntityId: null, createdBy: 'u1', receivedAt: '2026-10-16T09:00:00Z', updatedAt: '2026-10-16T09:00:00Z' }], page: { total: 1, limit: 50, hasMore: false, nextCursor: null } });
beforeEach(() => get.mockReset());
it('uses only a bounded GET with exact search parameters, cancellation and no automatic retries', async () => {
  const value = fixture(); get.mockResolvedValue({ data: value }); const signal = new AbortController().signal;
  expect(await procurementApi.getDocumentInboxPage({ query: 'Nord', status: 'REVIEW_REQUIRED', kind: 'SUPPLIER_INVOICE' }, { signal, retries: 4 })).toEqual(value);
  expect(get).toHaveBeenCalledWith('/procurement/document-inbox/search', { signal, retries: 0, params: { query: 'Nord', status: 'REVIEW_REQUIRED', kind: 'SUPPLIER_INVOICE' } });
});
it.each(['negative total', 'wrong limit', 'duplicate id', 'missing cursor', 'leaked bytes', 'bad hash', 'unknown status', 'invalid score', 'invalid date'])("rejects malformed metadata: %s", async corruption => {
  const value = fixture();
  if (corruption === 'negative total') value.page.total = -1;
  if (corruption === 'wrong limit') value.page.limit = 500;
  if (corruption === 'duplicate id') { value.items.push(value.items[0]); value.page.total = 2; }
  if (corruption === 'missing cursor') value.page.hasMore = true;
  if (corruption === 'leaked bytes') Object.assign(value.items[0], { content: 'private' });
  if (corruption === 'bad hash') value.items[0].sha256 = 'invalid';
  if (corruption === 'unknown status') value.items[0].status = 'UNKNOWN' as never;
  if (corruption === 'invalid score') value.items[0].extractionScore = Infinity;
  if (corruption === 'invalid date') value.items[0].receivedAt = 'invalid';
  get.mockResolvedValue({ data: value }); await expect(procurementApi.getDocumentInboxPage()).rejects.toThrow('document_inbox_page_invalid');
});
it('accepts an authoritative empty result but propagates a network error', async () => {
  get.mockResolvedValue({ data: { items: [], page: { total: 0, limit: 50, hasMore: false, nextCursor: null } } }); expect((await procurementApi.getDocumentInboxPage()).items).toEqual([]);
  get.mockRejectedValue(new Error('offline')); await expect(procurementApi.getDocumentInboxPage()).rejects.toThrow('offline');
});
