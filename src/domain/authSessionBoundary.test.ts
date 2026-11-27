import { AUTH_SESSION_BOUNDARY_KEY as key, acceptAuthSession, blockAuthSession, isAuthSessionBoundaryCurrent, readAuthSessionBoundary } from './authSessionBoundary';
import { AUTH_TRANSPORT_TIMEOUT_MESSAGE, createAuthDeadlineFetch } from './authSessionBoundary';

describe('bounded provider auth transport', () => {
  const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };
  const response = (body = Promise.resolve(new ArrayBuffer(0))) => ({ status: 200, clone: jest.fn(() => ({ arrayBuffer: () => body })) }) as unknown as Response;
  const url = 'https://provider.example.test/local-auth/auth/v1/token?grant_type=password';
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  it.each(['headers', 'body'])('rejects a hanging %s stage and never publishes its late response', async stage => {
    const header = deferred<Response>(), body = deferred<ArrayBuffer>(), late = response(body.promise);
    const fetcher = jest.fn().mockReturnValue(stage === 'headers' ? header.promise : Promise.resolve(late));
    const request = createAuthDeadlineFetch('https://provider.example.test/local-auth', fetcher)(url);
    const rejected = expect(request).rejects.toThrow(AUTH_TRANSPORT_TIMEOUT_MESSAGE);
    await jest.advanceTimersByTimeAsync(10000); await rejected;
    expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true);
    header.resolve(late); body.resolve(new ArrayBuffer(0)); await Promise.resolve();
    await expect(request).rejects.toThrow(AUTH_TRANSPORT_TIMEOUT_MESSAGE);
    const fresh = response(); fetcher.mockResolvedValueOnce(fresh);
    await expect(createAuthDeadlineFetch('https://provider.example.test/local-auth', fetcher)(url)).resolves.toBe(fresh);
    expect(fetcher.mock.calls[1][1].signal.aborted).toBe(false); expect(jest.getTimerCount()).toBe(0);
  });
  it('waits for the complete body and preserves the original response and no-store request', async () => {
    const body = deferred<ArrayBuffer>(), original = response(body.promise), fetcher = jest.fn().mockResolvedValue(original), done = jest.fn();
    const pending = createAuthDeadlineFetch('https://provider.example.test/local-auth', fetcher)(url, { headers: { apikey: 'synthetic' }, cache: 'force-cache' }).then(done);
    await jest.advanceTimersByTimeAsync(9999); expect(done).not.toHaveBeenCalled();
    body.resolve(new ArrayBuffer(0)); await pending; expect(done).toHaveBeenCalledWith(original);
    expect(fetcher).toHaveBeenCalledWith(url, expect.objectContaining({ cache: 'no-store', headers: { apikey: 'synthetic' } }));
    expect(jest.getTimerCount()).toBe(0);
  });
  it.each(['https://other.example.test/local-auth/auth/v1/token', 'https://provider.example.test/local-auth/rest/v1/items', 'https://provider.example.test/local-auth/auth/v10/token'])('leaves unrelated requests untouched: %s', async target => {
    const original = response(), fetcher = jest.fn().mockResolvedValue(original), options = { cache: 'force-cache' as RequestCache };
    await expect(createAuthDeadlineFetch('https://provider.example.test/local-auth', fetcher)(target, options)).resolves.toBe(original);
    expect(fetcher).toHaveBeenCalledWith(target, options); expect(original.clone).not.toHaveBeenCalled(); expect(jest.getTimerCount()).toBe(0);
  });
  it('respects caller cancellation even when the transport does not settle', async () => {
    const controller = new AbortController(), fetcher = jest.fn(() => new Promise<Response>(() => {}));
    const pending = createAuthDeadlineFetch('https://provider.example.test/local-auth', fetcher)(url, { signal: controller.signal });
    const rejected = expect(pending).rejects.toThrow('caller-canceled'); controller.abort(new Error('caller-canceled')); await rejected;
    expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true); expect(jest.getTimerCount()).toBe(0);
  });
  it('does not start an already canceled request', async () => {
    const controller = new AbortController(); controller.abort(); const fetcher = jest.fn();
    await expect(createAuthDeadlineFetch('https://provider.example.test/local-auth', fetcher)(url, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetcher).not.toHaveBeenCalled(); expect(jest.getTimerCount()).toBe(0);
  });
});
function store() {
  const values = new Map<string, string>();
  return { getItem: jest.fn((name: string) => values.get(name) ?? null), setItem: jest.fn((name: string, value: string) => { values.set(name, value); }), removeItem: jest.fn((name: string) => { values.delete(name); }) };
}
const pair = () => [store(), store()] as [ReturnType<typeof store>, ReturnType<typeof store>];
it('allows an untouched store to restore a server session', () => { expect(readAuthSessionBoundary(pair())).toMatchObject({ available: true, blocked: false }); });
it('persists logout in both stores without touching a draft or credentials', () => {
  const stores = pair(); stores[0].setItem('own-draft', 'kept'); expect(blockAuthSession(stores)).toBe(true);
  expect(readAuthSessionBoundary(stores).blocked).toBe(true); expect(stores[0].getItem('own-draft')).toBe('kept');
  expect(JSON.parse(stores[0].getItem(key)!)).toEqual({ version: 1, blocked: true, revision: expect.any(String) }); expect(stores[1].getItem(key)).toBe(stores[0].getItem(key));
});
it('keeps the tab blocked across reload when the shared store is full', () => {
  const stores = pair(); stores[0].setItem.mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
  expect(blockAuthSession(stores)).toBe(true); expect(readAuthSessionBoundary(stores)).toMatchObject({ available: true, blocked: true });
});
it.each(['broken JSON', 'null', '{"version":2,"blocked":false}', '{"version":1,"blocked":false}'])('blocks corrupt persisted state: %s', raw => {
  const stores = pair(); stores[0].setItem(key, raw); expect(readAuthSessionBoundary(stores).blocked).toBe(true);
});
it('blocks restoration when the browser storage cannot be read', () => {
  const stores = pair(); stores[0].getItem.mockImplementation(() => { throw new Error('unavailable'); });
  expect(readAuthSessionBoundary(stores)).toMatchObject({ available: false, blocked: true });
});
it('only a verified explicit login clears the matching logout barrier', () => {
  const stores = pair(); blockAuthSession(stores); const before = readAuthSessionBoundary(stores); acceptAuthSession(before, stores);
  expect(readAuthSessionBoundary(stores).blocked).toBe(false); expect(stores[1].getItem(key)).toBeNull(); expect(isAuthSessionBoundaryCurrent(before, stores)).toBe(false);
});
it('rejects a stale login after logout and another login, even when both are active again', () => {
  const stores = pair(), before = readAuthSessionBoundary(stores); blockAuthSession(stores); acceptAuthSession(readAuthSessionBoundary(stores), stores);
  expect(readAuthSessionBoundary(stores).blocked).toBe(false); expect(() => acceptAuthSession(before, stores)).toThrow('anderen Fenster');
});
it('fails closed if the authenticated session cannot be persisted', () => {
  const stores = pair(); blockAuthSession(stores); const before = readAuthSessionBoundary(stores); stores[0].setItem.mockImplementation(() => { throw new Error('full'); });
  expect(() => acceptAuthSession(before, stores)).toThrow('Browserspeicher'); expect(readAuthSessionBoundary(stores).blocked).toBe(true);
});
it('reports when neither store can keep a logout barrier', () => {
  const stores = pair(); for (const target of stores) target.setItem.mockImplementation(() => { throw new Error('unavailable'); }); expect(blockAuthSession(stores)).toBe(false);
});
it('keeps the signed-out tab blocked when another tab explicitly signs in', () => {
  const shared = store(), tabA = store(), tabB = store(); blockAuthSession([shared, tabA]);
  acceptAuthSession(readAuthSessionBoundary([shared, tabB]), [shared, tabB]);
  expect(readAuthSessionBoundary([shared, tabB]).blocked).toBe(false); expect(readAuthSessionBoundary([shared, tabA]).blocked).toBe(true);
});
