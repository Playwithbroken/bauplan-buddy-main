import { act, renderHook } from '@testing-library/react';
import { useDocumentInboxSearch } from './useDocumentInboxSearch';
import { procurementApi, type DocumentInboxPage } from '@/services/api/procurement.api';
jest.mock('@/services/api/procurement.api', () => ({ procurementApi: { getDocumentInboxPage: jest.fn(), getDocumentInboxEmails: jest.fn() } }));
const api = jest.mocked(procurementApi);
const filters = { query: '', status: 'all', kind: 'all' };
const page = (ids = ['doc-1'], nextCursor: string | null = null): DocumentInboxPage => ({ items: ids.map(id => ({ id } as never)), page: { total: nextCursor ? 100 : ids.length, limit: 50, hasMore: Boolean(nextCursor), nextCursor } });
const tick = () => act(async () => { jest.advanceTimersByTime(251); });
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };
beforeEach(() => { jest.useFakeTimers(); jest.resetAllMocks(); api.getDocumentInboxPage.mockResolvedValue(page()); api.getDocumentInboxEmails.mockResolvedValue([]); });
afterEach(() => jest.useRealTimers());
it('debounces server searches and requests bounded pages with cancellation', async () => {
  const { result, rerender } = renderHook(props => useDocumentInboxSearch(props), { initialProps: filters });
  rerender({ ...filters, query: 'N' }); rerender({ ...filters, query: ' NORD ' }); expect(result.current.loading).toBe(true); expect(api.getDocumentInboxPage).not.toHaveBeenCalled();
  await tick(); expect(api.getDocumentInboxPage).toHaveBeenCalledTimes(1); expect(api.getDocumentInboxPage).toHaveBeenCalledWith({ query: 'nord', status: 'all', kind: 'all', limit: 50 }, expect.objectContaining({ signal: expect.any(AbortSignal) }));
  expect(result.current.documents).toHaveLength(1); expect(result.current.loading).toBe(false);
});
it('immediately hides a previous filter result and discards its late response', async () => {
  const old = deferred<DocumentInboxPage>(); api.getDocumentInboxPage.mockReturnValueOnce(old.promise);
  const { result, rerender } = renderHook(props => useDocumentInboxSearch(props), { initialProps: filters }); await tick();
  rerender({ ...filters, query: 'neu' }); expect(result.current.documents).toEqual([]); expect(result.current.loading).toBe(true);
  api.getDocumentInboxPage.mockResolvedValue(page(['new'])); await tick();
  await act(async () => old.resolve(page(['private-old']))); expect(result.current.documents.map(item => item.id)).toEqual(['new']);
  expect((api.getDocumentInboxPage.mock.calls[0][1]?.signal as AbortSignal).aborted).toBe(true);
});
it('appends explicit next pages, deduplicates IDs and guards double clicks', async () => {
  api.getDocumentInboxPage.mockResolvedValueOnce(page(['first'], 'cursor-1')); const more = deferred<DocumentInboxPage>(); api.getDocumentInboxPage.mockReturnValueOnce(more.promise);
  const { result } = renderHook(() => useDocumentInboxSearch(filters)); await tick();
  act(() => { void result.current.loadMore(); void result.current.loadMore(); }); expect(api.getDocumentInboxPage).toHaveBeenCalledTimes(2);
  expect(result.current.loadingMore).toBe(true); await act(async () => more.resolve(page(['first', 'second'])));
  expect(result.current.documents.map(item => item.id)).toEqual(['first', 'second']); expect(result.current.nextCursor).toBeNull();
});
it('retains loaded documents on next-page failure and only retries explicitly', async () => {
  api.getDocumentInboxPage.mockResolvedValueOnce(page(['first'], 'cursor-1')).mockRejectedValueOnce(new Error('offline'));
  const { result } = renderHook(() => useDocumentInboxSearch(filters)); await tick(); await act(async () => result.current.loadMore());
  expect(result.current.moreFailed).toBe(true); expect(result.current.documents.map(item => item.id)).toEqual(['first']); expect(result.current.nextCursor).toBe('cursor-1');
  await tick(); expect(api.getDocumentInboxPage).toHaveBeenCalledTimes(2);
  api.getDocumentInboxPage.mockResolvedValue(page(['second'])); await act(async () => result.current.loadMore()); expect(result.current.moreFailed).toBe(false); expect(result.current.documents).toHaveLength(2);
});
it('never appends a late page after filters change', async () => {
  api.getDocumentInboxPage.mockResolvedValueOnce(page(['first'], 'cursor-1')); const more = deferred<DocumentInboxPage>(); api.getDocumentInboxPage.mockReturnValueOnce(more.promise);
  const { result, rerender } = renderHook(props => useDocumentInboxSearch(props), { initialProps: filters }); await tick(); act(() => { void result.current.loadMore(); });
  rerender({ ...filters, kind: 'CAD_STEP' }); api.getDocumentInboxPage.mockResolvedValue(page(['cad'])); await tick(); await act(async () => more.resolve(page(['old-more'])));
  expect(result.current.documents.map(item => item.id)).toEqual(['cad']);
});
it('distinguishes an initial failure from a confirmed empty result and permits explicit refresh', async () => {
  api.getDocumentInboxPage.mockRejectedValueOnce(new Error('offline')); const { result } = renderHook(() => useDocumentInboxSearch(filters)); await tick(); expect(result.current.failed).toBe(true); expect(result.current.documents).toEqual([]);
  api.getDocumentInboxPage.mockResolvedValue(page([])); await act(async () => { expect(await result.current.reload()).toBe(true); }); expect(result.current.failed).toBe(false); expect(result.current.total).toBe(0);
});
it('fails the full initial read when original-email metadata is unavailable', async () => {
  api.getDocumentInboxEmails.mockRejectedValueOnce(new Error('offline')); const { result } = renderHook(() => useDocumentInboxSearch(filters)); await tick(); expect(result.current.failed).toBe(true); expect(result.current.documents).toEqual([]);
});
it('aborts both requests on account-workspace unmount and never reloads afterward', async () => {
  const old = deferred<DocumentInboxPage>(); api.getDocumentInboxPage.mockReturnValueOnce(old.promise); const { result, unmount } = renderHook(() => useDocumentInboxSearch(filters)); await tick();
  const reload = result.current.reload; unmount(); expect(api.getDocumentInboxPage.mock.calls[0][1]?.signal?.aborted).toBe(true); expect(api.getDocumentInboxEmails.mock.calls[0][0]?.signal?.aborted).toBe(true);
  await act(async () => old.resolve(page(['old']))); expect(await reload()).toBe(false); expect(api.getDocumentInboxPage).toHaveBeenCalledTimes(1);
});
it('rejects retained refresh/more callbacks after a filter change without cancelling the new search', async () => {
  api.getDocumentInboxPage.mockResolvedValueOnce(page(['old'], 'old-cursor'));
  const { result, rerender } = renderHook(props => useDocumentInboxSearch(props), { initialProps: filters }); await tick();
  const oldReload = result.current.reload; const oldMore = result.current.loadMore;
  rerender({ ...filters, query: 'neu' }); api.getDocumentInboxPage.mockResolvedValue(page(['new'])); await tick();
  await act(async () => { expect(await oldReload()).toBe(false); await oldMore(); });
  expect(api.getDocumentInboxPage).toHaveBeenCalledTimes(2); expect(result.current.documents.map(item => item.id)).toEqual(['new']); expect(result.current.loading).toBe(false);
});
