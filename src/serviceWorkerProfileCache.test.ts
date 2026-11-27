import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
type CacheRequest = { url: string; method: string; mode?: string; cache?: string; headers?: { get: (name: string) => string | null } };
type WorkerEvent = { request?: CacheRequest; respondWith?: jest.Mock; waitUntil?: jest.Mock; source?: { url: string }; data?: { type: string }; tag?: string };
const request = (path: string): CacheRequest => ({ url: 'https://example.test' + path, method: 'GET', headers: { get: () => null } });
function worker() {
  const callbacks = new Map<string, (event: WorkerEvent) => void>(), network = jest.fn().mockResolvedValue({ ok: false });
  const stores = new Map<string, Map<CacheRequest, { status: number; headers: { get: (key: string) => string | null } }>>();
  const deleted: string[] = [], messages = jest.fn(), indexed = jest.fn();
  const caches = { keys: async () => [...stores.keys()], delete: async (name: string) => { deleted.push(name); return stores.delete(name); }, open: jest.fn(async (name: string) => ({ keys: async () => [...(stores.get(name)?.keys() || [])], match: async (key: CacheRequest) => stores.get(name)?.get(key), delete: async (key: CacheRequest) => stores.get(name)?.delete(key) })) };
  runInNewContext(readFileSync(resolve(process.cwd(), 'public/sw.js'), 'utf8'), { self: { location: { origin: 'https://example.test' }, addEventListener: (name: string, callback: (event: WorkerEvent) => void) => callbacks.set(name, callback), clients: { claim: jest.fn(), matchAll: async () => [{ postMessage: messages }] }, skipWaiting: jest.fn() }, URL, console: { log: () => {}, error: () => {} }, fetch: network, caches, indexedDB: { open: indexed } });
  return { run: (name: string, event: WorkerEvent) => callbacks.get(name)!(event), network, stores, deleted, caches, messages, indexed };
}
it.each(['/api', '/api/projects', '/api/invoices/issuer-profile?refresh=1', '/api/teams', '/api/documents', '/auth/session'])('never caches private server path %s', async path => {
  const w = worker(), req = request(path), respondWith = jest.fn(); w.run('fetch', { request: req, respondWith }); await respondWith.mock.calls[0][0]; expect(w.network).toHaveBeenCalledWith(req, { cache: 'no-store' }); expect(w.caches.open).not.toHaveBeenCalled();
});
it.each(['authorization', 'x-organization-id', 'x-tenant-id'])('recognizes a private custom endpoint through %s', async header => {
  const w = worker(), req = { ...request('/custom/data'), headers: { get: (name: string) => name === header ? 'private-value' : null } }, respondWith = jest.fn(); w.run('fetch', { request: req, respondWith }); await respondWith.mock.calls[0][0]; expect(w.network).toHaveBeenCalledWith(req, { cache: 'no-store' }); expect(w.caches.open).not.toHaveBeenCalled();
});
it('fails a private offline request without trying a cached account', async () => {
  const w = worker(), respondWith = jest.fn(); w.network.mockRejectedValueOnce(new Error('offline')); w.run('fetch', { request: request('/api/projects'), respondWith }); await expect(respondWith.mock.calls[0][0]).rejects.toThrow('offline'); expect(w.caches.open).not.toHaveBeenCalled();
});
it('purges only owned server caches and preserves public files, backups, drafts and other apps', async () => {
  const w = worker(), privateKey = request('/api/invoices'), publicKey = request('/assets/app-ABC12345.css'), response = { status: 200, headers: { get: () => null } };
  for (const name of ['bauplan-buddy-data-v2', 'bauplan-buddy-auth', 'bauplan-buddy-backup', 'other-product-cache']) w.stores.set(name, new Map([[privateKey, response]]));
  w.stores.set('bauplan-buddy-static-v3', new Map([[privateKey, response], [publicKey, response]])); const waitUntil = jest.fn(); w.run('activate', { waitUntil }); await waitUntil.mock.calls[0][0];
  expect(w.deleted).toEqual(['bauplan-buddy-data-v2', 'bauplan-buddy-auth']); expect(w.stores.has('other-product-cache')).toBe(true); expect(w.stores.has('bauplan-buddy-backup')).toBe(true); expect(w.stores.get('bauplan-buddy-static-v3')?.has(publicKey)).toBe(true); expect(w.stores.get('bauplan-buddy-static-v3')?.has(privateKey)).toBe(false); expect(w.indexed).not.toHaveBeenCalled();
});
it.each(['FORCE_SYNC', 'CLEAR_PRIVATE_CACHE'])('accepts only same-origin client messages: %s', type => {
  const w = worker(), waitUntil = jest.fn(); w.run('message', { source: { url: 'https://other.test/' }, data: { type }, waitUntil }); expect(waitUntil).not.toHaveBeenCalled(); expect(w.network).not.toHaveBeenCalled();
});
it('keeps queued offline work for review and sends no automatic write', async () => {
  const w = worker(), waitUntil = jest.fn(); w.run('message', { source: { url: 'https://example.test/' }, data: { type: 'FORCE_SYNC' }, waitUntil }); await waitUntil.mock.calls[0][0]; expect(w.messages).toHaveBeenCalledWith({ type: 'OFFLINE_ACTIONS_REQUIRE_REVIEW' }); expect(w.indexed).not.toHaveBeenCalled(); expect(w.network).not.toHaveBeenCalled();
});
