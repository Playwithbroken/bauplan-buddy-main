import { expect, test, type Page } from '@playwright/test';
import { createServer, type Server } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
let server: Server, origin: string;
const state = { failPrivate: false, writes: 0, reads: 0 };
const legacy = `self.addEventListener('install', e => e.waitUntil(self.skipWaiting())); self.addEventListener('activate', e => e.waitUntil(self.clients.claim())); self.addEventListener('fetch', e => { if(new URL(e.request.url).pathname.startsWith('/api/')) e.respondWith((async()=>{const cache=await caches.open('bauplan-buddy-data-v2');try{const response=await fetch(e.request);await cache.put(e.request,response.clone());return response;}catch(error){const cached=await cache.match(e.request);if(cached)return cached;throw error;}})()); });`;
test.beforeAll(async () => {
  const worker = readFileSync(resolve('public/sw.js'));
  server = createServer((request, response) => {
    const path = new URL(request.url!, 'http://127.0.0.1').pathname;
    if (path === '/sw.js' || path === '/legacy-sw.js') { response.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store', 'service-worker-allowed': '/' }); response.end(path === '/sw.js' ? worker : legacy); return; }
    if (path === '/api' || path.startsWith('/api/') || path.startsWith('/custom/')) {
      if (request.method !== 'GET') state.writes++; else state.reads++;
      if (state.failPrivate) { response.destroy(); return; }
      const org = String(request.headers['x-organization-id'] || (request.headers.cookie?.includes('firm-b') ? 'firm-b' : 'firm-a'));
      response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'public, max-age=3600' }); response.end(JSON.stringify({ organizationId: org, items: [org + '-only'] })); return;
    }
    if (path.endsWith('.css')) { response.writeHead(200, { 'content-type': 'text/css', 'cache-control': 'public, max-age=3600' }); response.end('body { color: rgb(1, 2, 3); }'); return; }
    response.writeHead(200, { 'content-type': path === '/manifest.json' ? 'application/json' : 'text/html', 'cache-control': 'public, max-age=60' });
    response.end(path === '/manifest.json' ? '{}' : '<!doctype html><meta charset="utf-8"><title>Synthetic worker lab</title><main>Public application shell</main>');
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done)); origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
test.afterAll(async () => { server.closeAllConnections(); await new Promise<void>(done => server.close(() => done())); });
test.beforeEach(async ({ page }) => { state.failPrivate = false; state.writes = 0; state.reads = 0; await page.goto(origin); });

async function install(page: Page, url = '/sw.js') {
  await page.evaluate(async path => {
    const registration = await navigator.serviceWorker.register(path, { scope: '/' });
    const worker = registration.installing || registration.waiting || registration.active;
    if (!worker) throw new Error('worker_missing');
    if (worker.state !== 'installed' && worker.state !== 'activated') await new Promise<void>(done => { const changed = () => { if (worker.state === 'installed' || worker.state === 'activated') { worker.removeEventListener('statechange', changed); done(); } }; worker.addEventListener('statechange', changed); changed(); });
    if (registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    if (worker.state !== 'activated') await new Promise<void>(done => { const changed = () => { if (worker.state === 'activated') { worker.removeEventListener('statechange', changed); done(); } }; worker.addEventListener('statechange', changed); changed(); });
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller || !navigator.serviceWorker.controller.scriptURL.endsWith(path)) await new Promise<void>(done => { const changed = () => { if (navigator.serviceWorker.controller?.scriptURL.endsWith(path)) { navigator.serviceWorker.removeEventListener('controllerchange', changed); done(); } }; navigator.serviceWorker.addEventListener('controllerchange', changed); changed(); });
  }, url);
}
const read = (page: Page, path: string, organizationId?: string) => page.evaluate(async ({ path, organizationId }) => {
  const response = await fetch(path, { headers: organizationId ? { 'x-organization-id': organizationId } : {} }); return response.json();
}, { path, organizationId });

test('upgrade removes the old cross-company API fallback and keeps other apps and backups', async ({ page }) => {
  await install(page, '/legacy-sw.js'); expect((await read(page, '/api/projects', 'firm-a')).organizationId).toBe('firm-a'); state.failPrivate = true;
  // Establish the regression using only a disposable synthetic legacy worker.
  expect((await read(page, '/api/projects', 'firm-b')).organizationId).toBe('firm-a'); state.failPrivate = false;
  await page.evaluate(async () => {
    for (const name of ['other-product-cache', 'bauplan-buddy-backup', 'bauplan-buddy-auth']) { const cache = await caches.open(name); await cache.put('/kept', new Response('synthetic retained value')); }
  });
  await install(page); expect((await read(page, '/api/projects', 'firm-b')).organizationId).toBe('firm-b');
  const names = await page.evaluate(() => caches.keys()); expect(names).not.toContain('bauplan-buddy-data-v2'); expect(names).not.toContain('bauplan-buddy-auth'); expect(names).toContain('other-product-cache'); expect(names).toContain('bauplan-buddy-backup');
  state.failPrivate = true; expect(await page.evaluate(async () => { try { await fetch('/api/projects', { headers: { 'x-organization-id': 'firm-b' } }); return 'unexpected cached success'; } catch { return 'network required'; } })).toBe('network required');
});

test('all API families require the network for header and cookie accounts', async ({ page, context }) => {
  await install(page); const paths = ['/api/projects', '/api/invoices', '/api/teams', '/api/documents', '/api/invoices/issuer-profile'];
  for (const path of paths) expect((await read(page, path, 'firm-a')).organizationId).toBe('firm-a');
  await context.addCookies([{ name: 'synthetic-company', value: 'firm-b', url: origin }]);
  for (const path of paths) expect((await read(page, path)).organizationId).toBe('firm-b');
  state.failPrivate = true;
  for (const path of paths) expect(await page.evaluate(async path => { try { await fetch(path); return true; } catch { return false; } }, path)).toBe(false);
  const entries = await page.evaluate(async () => { const urls: string[] = []; for (const name of await caches.keys()) { const cache = await caches.open(name); for (const request of await cache.keys()) urls.push(new URL(request.url).pathname); } return urls; }); expect(entries.some(path => path.startsWith('/api'))).toBe(false);
});

test('an authenticated custom API path is not cached', async ({ page }) => {
  await install(page); expect((await read(page, '/custom/projects', 'firm-a')).organizationId).toBe('firm-a'); state.failPrivate = true;
  expect(await page.evaluate(async () => { try { await fetch('/custom/projects', { headers: { Authorization: 'Bearer synthetic-token' } }); return true; } catch { return false; } })).toBe(false);
});

test('public program files and the application shell remain available offline', async ({ page, context }) => {
  await install(page); expect(await page.evaluate(() => fetch('/assets/app-ABC12345.css').then(response => response.text()))).toContain('rgb(1, 2, 3)');
  await context.setOffline(true); expect(await page.evaluate(() => fetch('/assets/app-ABC12345.css').then(response => response.text()))).toContain('rgb(1, 2, 3)');
  await page.goto(origin + '/projects'); await expect(page.getByText('Public application shell')).toBeVisible();
});

test('queued work stays in IndexedDB without replaying writes or reading cached credentials', async ({ page }) => {
  await install(page);
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((done, fail) => { const request = indexedDB.open('BauplanBuddyOffline', 1); request.onupgradeneeded = () => request.result.createObjectStore('actions', { keyPath: 'id' }); request.onsuccess = () => done(request.result); request.onerror = () => fail(request.error); });
    await new Promise<void>((done, fail) => { const tx = db.transaction('actions', 'readwrite'); tx.objectStore('actions').put({ id: 'unsent-a', status: 'pending', data: 'Synthetic firm A draft' }); tx.oncomplete = () => done(); tx.onerror = () => fail(tx.error); }); db.close();
    await new Promise<void>(done => { const listener = (event: MessageEvent) => { if (event.data?.type === 'OFFLINE_ACTIONS_REQUIRE_REVIEW') { navigator.serviceWorker.removeEventListener('message', listener); done(); } }; navigator.serviceWorker.addEventListener('message', listener); navigator.serviceWorker.controller!.postMessage({ type: 'FORCE_SYNC' }); });
  });
  expect(state.writes).toBe(0);
  expect(await page.evaluate(async () => { const db = await new Promise<IDBDatabase>(done => { const request = indexedDB.open('BauplanBuddyOffline', 1); request.onsuccess = () => done(request.result); }); const row = await new Promise<{ status: string }>(done => { const request = db.transaction('actions').objectStore('actions').get('unsent-a'); request.onsuccess = () => done(request.result); }); db.close(); return row.status; })).toBe('pending');
});

test('explicit cache cleanup never deletes another application cache', async ({ page }) => {
  await install(page); await page.evaluate(async () => { const foreign = await caches.open('other-product-cache'); await foreign.put('/api/projects', new Response('not ours')); const old = await caches.open('bauplan-buddy-data-v2'); await old.put('/api/projects', new Response('old a')); navigator.serviceWorker.controller!.postMessage({ type: 'CLEAR_CACHE' }); });
  await expect.poll(() => page.evaluate(() => caches.keys())).not.toContain('bauplan-buddy-data-v2'); expect(await page.evaluate(async () => (await (await caches.open('other-product-cache')).match('/api/projects'))?.text())).toBe('not ours');
});
