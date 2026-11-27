import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { infrastructureDirectory } from './staging.mjs';

// Own a disposable runtime and random loopback port; never reuse the user's server.
process.env.WRANGLER_SEND_METRICS = 'false';
const { createTestHarness } = await import('wrangler');
const server = createTestHarness({
  root: infrastructureDirectory,
  workers: [{ configPath: './wrangler.lab.jsonc', secrets: {} }],
});
try {
const { url } = await server.listen();
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(url.hostname), 'test must be loopback-only');
const origin = url.origin;
const response = await fetch(origin);
assert.equal(response.status, 200);
assert.ok(response.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));
assert.equal(response.headers.get('x-frame-options'), 'DENY');
assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
assert.ok(response.headers.get('x-robots-tag')?.includes('noindex'));
assert.ok(response.headers.get('cache-control')?.includes('no-store'));
const html = await response.text();
assert.ok(html.includes('Lokales Hosting-Labor'));
const javascript = html.match(/<script[^>]*src="([^"]+)"/)[1];
const javascriptResponse = await fetch(new URL(javascript, origin));
assert.equal(javascriptResponse.status, 200);
assert.ok(/javascript/.test(javascriptResponse.headers.get('content-type')));
for (const destination of ['/api/projects', '/api/updates/check.json', '/does-not-exist', '/missing.js', '/_headers', '/.env', '/staging.public.local.json']) {
  const missing = await fetch(`${origin}${destination}`, { headers: { 'Sec-Fetch-Mode': 'navigate' } });
  assert.equal(missing.status, 404, `${destination} must not serve the SPA or private files`);
}
const robots = await fetch(`${origin}/robots.txt`);
assert.equal(await robots.text(), 'User-agent: *\nDisallow: /\n');
const serviceWorker = await fetch(`${origin}/sw.js`);
assert.equal(serviceWorker.status, 200);
assert.ok((await serviceWorker.text()).includes('no fetch or background-sync'));
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  // No sign-in or provider/network calls. Login-page rendering uses no business data.
  const blocked = [];
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin !== origin) {
      blocked.push(route.request().url()); return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  const runtimeErrors = [];
  const cspErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  page.on('console', message => { if (/Content Security Policy|violates.*directive/i.test(message.text())) cspErrors.push(message.text()); });
  for (const size of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    await page.goto(`${origin}/#/login`);
    await page.getByRole('button', { name: /Anmelden|Einloggen/i }).first().waitFor({ state: 'visible' });
    assert.ok(await page.locator('#root').textContent());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, 'login overflows viewport');
  }
  assert.deepEqual(runtimeErrors, [], 'browser runtime errors');
  assert.deepEqual(cspErrors, [], 'CSP blocks app initialization');
  assert.deepEqual(blocked, [], 'login rendering tried to contact a non-local service');
  const cacheNames = await page.evaluate(async () => await caches.keys());
  assert.deepEqual(cacheNames, [], 'staging has unexpected offline caches');
  await context.close();
  console.log(JSON.stringify({ assetRouting: true, securityHeaders: true, desktopLoginPageRendered: true, mobileLoginPageRendered: true,
    businessDataCached: false, backendLoginTested: false, deployed: false }));
} finally { await browser.close(); }
} finally { await server.close(); }
