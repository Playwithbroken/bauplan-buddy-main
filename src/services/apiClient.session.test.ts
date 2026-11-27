import ApiClient, { ApiError, ApiSessionChangedError } from './apiClient';
jest.mock('@/utils/env', () => ({ getEnvVar: () => '/api' }));
const response = (data: unknown, status = 200, type = 'application/json') => ({ ok: status >= 200 && status < 300, status, headers: { get: () => type }, json: async () => data, text: async () => JSON.stringify(data) }) as unknown as Response;
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };
let fetchMock: jest.Mock; const original = globalThis.fetch;
beforeEach(() => { fetchMock = jest.fn(); globalThis.fetch = fetchMock; });
afterEach(() => { globalThis.fetch = original; jest.restoreAllMocks(); jest.useRealTimers(); });
const client = () => { const api = new ApiClient('/api'); api.setOrganizationId('firm-a'); api.setAccessToken('token-a'); return api; };

it('forces authenticated API data to bypass the HTTP cache even when a caller asks for caching', async () => {
  const api = client(); fetchMock.mockResolvedValue(response({ firm: 'a' })); await api.get('/projects', { cache: 'force-cache', retries: 0 });
  expect(fetchMock).toHaveBeenCalledWith('/api/projects', expect.objectContaining({ cache: 'no-store', headers: expect.objectContaining({ Authorization: 'Bearer token-a', 'x-organization-id': 'firm-a' }) }));
});
it('keeps the original bytes of an XML document when requested as a blob', async () => {
  const document = new Blob([Uint8Array.of(0xef, 0xbb, 0xbf, 0x3c, 0x3e)], { type: 'text/xml' });
  const text = jest.fn();
  fetchMock.mockResolvedValue({ ...response(null, 200, 'text/xml; charset=UTF-8'), blob: async () => document, text });
  await expect(client().get<Blob>('/original', { responseType: 'blob', retries: 0 })).resolves.toBe(document);
  expect(text).not.toHaveBeenCalled();
});
it.each(['company', 'A-B-A', 'token', 'logout'])('rejects an in-flight response after %s changes', async change => {
  const api = client(), pendingResponse = deferred<Response>(); fetchMock.mockReturnValue(pendingResponse.promise); const pending = api.get('/projects', { retries: 0 }); const rejected = expect(pending).rejects.toBeInstanceOf(ApiSessionChangedError);
  if (change === 'company' || change === 'A-B-A') api.setOrganizationId('firm-b'); if (change === 'A-B-A') api.setOrganizationId('firm-a'); if (change === 'token') api.setAccessToken('new-token'); if (change === 'logout') api.clearSession();
  pendingResponse.resolve(response({ privateOldData: true })); await rejected; expect(fetchMock).toHaveBeenCalledTimes(1);
});
it.each(['json', 'blob', 'text', 'arrayBuffer'])('also checks identity after asynchronous %s body decoding', async method => {
  const api = client(), body = deferred<unknown>(), entered = deferred<void>();
  const data = { ok: true, status: 200, headers: { get: () => ({ json: 'application/json', blob: 'application/pdf', text: 'text/plain', arrayBuffer: 'binary/unknown' })[method] }, [method]: () => { entered.resolve(); return body.promise; } };
  fetchMock.mockResolvedValue(data); const pending = api.get('/document', { retries: 0 }); const rejected = expect(pending).rejects.toBeInstanceOf(ApiSessionChangedError); await entered.promise; api.setOrganizationId('firm-b'); body.resolve('old private body'); await rejected;
});
it('does not describe an unconfirmed committed write as an HTTP version conflict', async () => {
  const api = client(), pendingResponse = deferred<Response>(); fetchMock.mockReturnValue(pendingResponse.promise); const pending = api.post('/invoices', { value: 1 }, { retries: 0 });
  api.clearSession(); pendingResponse.resolve(response({ id: 'already-committed' })); await expect(pending).rejects.toMatchObject({ code: 'API_SESSION_CHANGED' }); await expect(pending).rejects.not.toBeInstanceOf(ApiError);
});
it('refreshes once with new credentials even when transport retries are disabled', async () => {
  const api = client(); fetchMock.mockResolvedValueOnce(response({ error: 'expired' }, 401)).mockResolvedValueOnce(response({ firm: 'a' })); const refresh = jest.fn(async () => { api.setAccessToken('fresh-token'); return true; }); api.setUnauthorizedHandler(refresh);
  await expect(api.get('/projects', { retries: 0 })).resolves.toEqual({ firm: 'a' }); expect(refresh).toHaveBeenCalledTimes(1); expect(fetchMock).toHaveBeenCalledTimes(2); expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe('Bearer fresh-token');
});
it('never binds a retry to an account changed by a refresh callback', async () => {
  const api = client(); fetchMock.mockResolvedValue(response({}, 401)); api.setUnauthorizedHandler(async () => { api.setOrganizationId('firm-b'); api.setOrganizationId('firm-a'); return true; });
  await expect(api.get('/projects', { retries: 0 })).rejects.toBeInstanceOf(ApiSessionChangedError); expect(fetchMock).toHaveBeenCalledTimes(1);
});
it('stops a planned transport retry after logout', async () => {
  jest.useFakeTimers(); const api = client(); fetchMock.mockResolvedValue(response({}, 503)); const pending = api.get('/projects', { retries: 1 }); const rejected = expect(pending).rejects.toBeInstanceOf(ApiSessionChangedError);
  await jest.advanceTimersByTimeAsync(0); api.clearSession(); await jest.advanceTimersByTimeAsync(1000); await rejected; expect(fetchMock).toHaveBeenCalledTimes(1);
});
it('invalidates even an already empty session and removes stale headers from the next request', async () => {
  const api = new ApiClient('/api'), current = api.captureIdentity(); api.clearSession(); expect(current()).toBe(false); api.setOrganizationId('firm-b'); fetchMock.mockResolvedValue(response({})); await api.get('/status', { retries: 0 }); expect(fetchMock.mock.calls[0][1].headers).toEqual({ 'Content-Type': 'application/json', 'x-organization-id': 'firm-b' });
});
it('blocks newly started requests after logout until a new identity is published', async () => {
  const api = client(); api.clearSession(); await expect(api.post('/invoices', { value: 1 }, { retries: 0 })).rejects.toBeInstanceOf(ApiSessionChangedError); expect(fetchMock).not.toHaveBeenCalled();
});
