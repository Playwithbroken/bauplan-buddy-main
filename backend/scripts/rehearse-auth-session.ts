// Opt-in real local authentication acceptance. Only the owned auth_gateway_test_*
// database and synthetic provider users may be touched. No response is fabricated.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createServer } from 'node:http';

/** Record only pre-login timings and URL paths, then preserve the original navigation outcome. */
export async function observeInitialNavigation(page: any, url: string, directory: string) {
  const started = performance.now(), pending = new Map<any, { path: string; started: number }>();
  const completed: Array<{ path: string; ms: number }> = [], failed: Array<{ path: string; error: string }> = [], runtimeErrors: string[] = [];
  let domMs: number | null = null, loadMs: number | null = null, failure: string | null = null;
  const request = (value: any) => pending.set(value, { path: new URL(value.url()).pathname, started: performance.now() });
  const finished = (value: any) => { const item = pending.get(value); if (item) completed.push({ path: item.path, ms: Math.round(performance.now() - item.started) }); pending.delete(value); };
  const rejected = (value: any) => { failed.push({ path: new URL(value.url()).pathname, error: String(value.failure()?.errorText ?? 'request failed').slice(0, 100) }); pending.delete(value); };
  const dom = () => { domMs = Math.round(performance.now() - started); }, load = () => { loadMs = Math.round(performance.now() - started); };
  const runtimeError = (error: Error) => { if (runtimeErrors.length < 20) runtimeErrors.push(error.message.split('\n')[0].replace(/eyJ[\w.-]+/g, '[token]').slice(0, 300)); };
  page.on('request', request); page.on('requestfinished', finished); page.on('requestfailed', rejected); page.on('domcontentloaded', dom); page.on('load', load); page.on('pageerror', runtimeError);
  try { await page.goto(url); }
  catch (error: any) { failure = String(error.message).split('\n')[0].replace(/eyJ[\w.-]+/g, '[token]').slice(0, 300); throw error; }
  finally {
    const elapsedMs = Math.round(performance.now() - started);
    const pendingAtEnd = [...pending.values()].map(value => ({ path: value.path, ms: Math.round(performance.now() - value.started) }));
    page.off('request', request); page.off('requestfinished', finished); page.off('requestfailed', rejected); page.off('domcontentloaded', dom); page.off('load', load); page.off('pageerror', runtimeError);
    let timer: ReturnType<typeof setTimeout> | undefined;
    let loginVisible: boolean | null = null;
    try { loginVisible = await Promise.race([page.getByLabel('E-Mail', { exact: true }).isVisible().catch(() => null), new Promise<null>(done => { timer = setTimeout(() => done(null), 2000); })]); }
    finally { if (timer !== undefined) clearTimeout(timer); }
    await mkdir(directory, { recursive: true });
    await writeFile(resolve(directory, 'initial-navigation.json'), JSON.stringify({ elapsedMs, domMs, loadMs, failure, loginVisible,
      pending: pendingAtEnd,
      slowest: completed.sort((a, b) => b.ms - a.ms).slice(0, 15), failed, runtimeErrors, requestCount: completed.length + failed.length + pending.size,
      bodiesOrCredentialsRecorded: false, deadlineChanged: false }, null, 2) + '\n');
  }
}

/** Owned loopback transport fault injection; successful auth responses always come from the real provider. */
export async function createAuthNetworkProbe(providerOrigin: string) {
  const provider = new URL(providerOrigin);
  assert.equal(provider.hostname, '127.0.0.1'); assert.equal(provider.port, '46321');
  type FaultMode = 'pass' | 'disconnect' | 'headers' | 'body';
  let mode: FaultMode = 'pass', refreshMode: FaultMode = 'pass';
  const held: Array<{ response: import('node:http').ServerResponse; body: Buffer; headers: Record<string, string>; kind: string; grant: string | null; status: number }> = [];
  let disconnected = 0, lateReleases = 0;
  const server = createServer(async (request, response) => {
    try {
      const target = new URL(request.url ?? '/', provider);
      if (target.origin !== provider.origin || !target.pathname.startsWith('/auth/v1/')) { response.writeHead(404).end(); return; }
      const grant = target.pathname === '/auth/v1/token' ? target.searchParams.get('grant_type') : null;
      const currentMode = grant === 'password' ? mode : grant === 'refresh_token' ? refreshMode : 'pass';
      if (currentMode === 'disconnect') { disconnected++; response.destroy(); return; }
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const headers = new Headers();
      for (const [name, value] of Object.entries(request.headers)) if (value && !['host', 'connection', 'content-length', 'transfer-encoding', 'accept-encoding'].includes(name)) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
      const upstream = await fetch(target, { method: request.method, headers, ...(!['GET', 'HEAD'].includes(request.method ?? 'GET') ? { body: Buffer.concat(chunks) } : {}), signal: AbortSignal.timeout(15000) });
      const body = Buffer.from(await upstream.arrayBuffer());
      const outgoing: Record<string, string> = {};
      upstream.headers.forEach((value, name) => { if (!['connection', 'content-length', 'content-encoding', 'transfer-encoding'].includes(name)) outgoing[name] = value; });
      outgoing['content-length'] = String(body.length);
      if (currentMode === 'pass' || !upstream.ok) { response.writeHead(upstream.status, outgoing); response.end(body); return; }
      if (currentMode === 'body') { response.writeHead(upstream.status, outgoing); response.flushHeaders(); response.write(body.subarray(0, Math.min(24, body.length))); }
      held.push({ response, body, headers: outgoing, kind: currentMode, grant, status: upstream.status });
    } catch { if (!response.headersSent) response.writeHead(502); response.end(); }
  });
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done));
  const address = server.address(); assert(address && typeof address !== 'string');
  return { server, origin: `http://127.0.0.1:${address.port}`, setMode: (next: typeof mode) => { mode = next; },
    setRefreshMode: (next: typeof mode) => { refreshMode = next; },
    heldRefreshSummary: () => held.filter(value => value.grant === 'refresh_token').map(value => ({ kind: value.kind, status: value.status })),
    heldCount: () => held.length, disconnectedCount: () => disconnected, heldSummary: () => held.map(value => ({ kind: value.kind, status: value.status })),
    release: () => { const values = held.splice(0); for (const value of values) { if (!value.response.destroyed && !value.response.writableEnded) { if (value.kind === 'headers') value.response.writeHead(value.status, value.headers); value.response.end(value.kind === 'body' ? value.body.subarray(Math.min(24, value.body.length)) : value.body); } lateReleases++; } },
    lateReleaseCount: () => lateReleases };
}

/** Let the actual SDK timer renew the owned live session; never invoke a renderer auth service directly. */
async function rehearseActiveProviderRefresh({ page, expect, company, directory }: any) {
  const cases: string[] = [];
  const reloadOverview = async () => {
    const matches = (value: any) => new URL(value.url()).pathname === '/api/procurement/overview';
    const request = page.waitForRequest(matches), response = page.waitForResponse(matches);
    await page.getByRole('button', { name: 'Serverbestand neu laden', exact: true }).click();
    const received = await response; assert.equal(received.status(), 200); await received.finished();
    const authorization = (await request).headers().authorization;
    assert(authorization?.startsWith('Bearer ')); return authorization.slice(7);
  };
  await page.clock.install();
  try {
    // SDK timers must be created after the browser clock is installed.
    await page.reload(); await company(page, 'a');
    const rotate = async (previous: string) => {
      // Issue at a later real second so the real provider's JWT must differ.
      const issued = JSON.parse(Buffer.from(previous.split('.')[1], 'base64url').toString()).iat;
      await expect.poll(() => Math.floor(Date.now() / 1000)).toBeGreaterThan(issued);
      assert(await page.evaluate(() => {
        const key = Object.keys(localStorage).find(value => value.startsWith('sb-') && value.endsWith('-auth-token'));
        if (!key) return false;
        const session = JSON.parse(localStorage.getItem(key) ?? 'null');
        if (!session?.access_token || !session?.refresh_token) return false;
        session.expires_at = Math.floor(Date.now() / 1000) - 120;
        localStorage.setItem(key, JSON.stringify(session)); return true;
      }));
      const renewed = page.waitForResponse((response: any) => new URL(response.url()).pathname.endsWith('/auth/v1/token') && new URL(response.url()).searchParams.get('grant_type') === 'refresh_token');
      await page.clock.fastForward(30000);
      const response = await renewed; assert.equal(response.status(), 200);
      const data = await response.json(); assert(data.access_token && data.refresh_token); assert.notEqual(data.access_token, previous);
      await expect.poll(() => page.evaluate((token: string) => {
        const key = Object.keys(localStorage).find(value => value.startsWith('sb-') && value.endsWith('-auth-token'));
        return Boolean(key && JSON.parse(localStorage.getItem(key) ?? 'null')?.access_token === token);
      }, data.access_token)).toBe(true);
      await page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
      return data.access_token as string;
    };
    const original = await reloadOverview(), first = await rotate(original);
    assert.equal(await reloadOverview(), first, 'Active gateway requests must use the renewed provider token');
    cases.push('timer-driven-real-provider-refresh-updates-active-gateway-credentials');
    await page.getByRole('button', { name: 'Zentrale Bestellung anlegen', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Zentrale Bestellung anlegen', exact: true });
    const note = dialog.getByLabel('Bestellnotiz', { exact: true });
    await note.fill('Ungespeicherte Notiz nach Sitzungserneuerung erhalten');
    const second = await rotate(first);
    await expect(dialog).toBeVisible(); await expect(note).toHaveValue('Ungespeicherte Notiz nach Sitzungserneuerung erhalten');
    await expect(note).toBeEnabled();
    await page.screenshot({ path: resolve(directory, 'active-refresh-draft.png') });
    await note.fill(''); await dialog.getByRole('button', { name: 'Schließen', exact: true }).last().click();
    await expect(dialog).toHaveCount(0);
    assert.equal(await reloadOverview(), second);
    cases.push('repeated-real-provider-refresh-retains-unsaved-order-dialog');
  } finally { await page.clock.resume(); }
  await page.reload(); await company(page, 'a');
  cases.push('actively-refreshed-session-reloads-only-own-company');
  await writeFile(resolve(directory, 'active-refresh-result.json'), JSON.stringify({ cases, realTimerDrivenRotations: 2, onlyStoredExpiryTimestampChanged: true, providerResponseBodiesRecorded: false, sdkCallsInjected: false, businessMutations: 0 }, null, 2) + '\n');
  return cases;
}

/** Expire only the timestamp in the owned profile, keeping real signed credentials unchanged. */
async function rehearseAuthRestore({ initialPage, expect, probe, bootstrapCount, restart, observe, loginForm, signedOut, login, company, logout, managerEmail, managerPassword, otherEmail, otherPassword, directory }: any) {
  let page = initialPage;
  const cases: string[] = [];
  const expire = async () => {
    const changed = await page.evaluate(() => {
      const key = Object.keys(localStorage).find(value => value.startsWith('sb-') && value.endsWith('-auth-token'));
      if (!key) return false;
      const session = JSON.parse(localStorage.getItem(key) ?? 'null');
      if (!session?.access_token || !session?.refresh_token) return false;
      session.expires_at = Math.floor(Date.now() / 1000) - 120;
      localStorage.setItem(key, JSON.stringify(session));
      return true;
    });
    assert(changed, 'Owned real session is available for expiry rehearsal');
  };
  const settle = async () => page.evaluate(() => new Promise<void>(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  try {
    for (const phase of ['headers', 'body']) {
      await expire();
      const count = bootstrapCount();
      page = await restart(observe, () => probe.setRefreshMode(phase)); observe(page.context());
      await expect.poll(() => probe.heldRefreshSummary()).toEqual([{ kind: phase, status: 200 }]);
      await signedOut(page);
      await expect(loginForm(page).getByRole('status')).toContainText('nicht rechtzeitig');
      await expect(page.getByLabel('E-Mail', { exact: true })).toBeEnabled();
      await expect(page.getByLabel('Passwort', { exact: true })).toBeEnabled();
      assert.equal(bootstrapCount(), count, 'Expired restore must not bootstrap a tenant');
      await page.screenshot({ path: resolve(directory, `restore-timeout-${phase}.png`) });
      probe.setRefreshMode('pass');
      if (phase === 'headers') {
        await page.getByLabel('E-Mail', { exact: true }).fill('draft@restore.example.test');
        cases.push('expired-session-check-releases-login-with-clear-notice');
        probe.release();
        await expect.poll(() => page.evaluate(() => {
          const key = Object.keys(localStorage).find(value => value.startsWith('sb-') && value.endsWith('-auth-token'));
          return Boolean(key && JSON.parse(localStorage.getItem(key) ?? 'null')?.expires_at > Date.now() / 1000);
        })).toBe(true);
        await settle(); await signedOut(page);
        await expect(page.getByLabel('E-Mail', { exact: true })).toHaveValue('draft@restore.example.test');
        assert.equal(bootstrapCount(), count, 'A late successful refresh cannot publish an expired initial restore');
        cases.push('late-real-refresh-keeps-login-draft-without-opening-old-company');
        await login(page, managerEmail, managerPassword); await company(page, 'a');
      } else {
        await login(page, otherEmail, otherPassword); await company(page, 'b');
        cases.push('explicit-other-company-login-completes-while-old-refresh-is-pending');
        const delivered = page.waitForEvent('requestfinished', { predicate: (request: any) => request.url().includes('/auth/v1/token?grant_type=refresh_token') });
        probe.release(); assert.equal((await (await delivered).response()).status(), 200);
        await settle();
        await page.reload(); await company(page, 'b');
        cases.push('late-old-company-refresh-cannot-replace-new-login-after-reload');
        await logout(page); await login(page, managerEmail, managerPassword); await company(page, 'a');
      }
    }
    await writeFile(resolve(directory, 'restore-result.json'), JSON.stringify({ cases, realSuccessfulRefreshRepliesHeld: true, responseStages: ['headers', 'body'], onlyStoredExpiryTimestampChanged: true, providerResponseBodiesRecorded: false, externalDeliveries: 0 }, null, 2) + '\n');
    return { page, cases };
  } catch (error) {
    await page.screenshot({ path: resolve(directory, 'failure-restore.png') }).catch(() => undefined);
    throw error;
  } finally { probe.setRefreshMode('pass'); probe.release(); }
}

async function rehearseAuthNetwork({ page, expect, rendererOrigin, managerEmail, managerPassword, otherEmail, otherPassword, probe, bootstrapCount, loginForm, company, logout, directory }: any) {
  const cases: string[] = [];
  const submit = async (email: string, password: string) => { await page.getByLabel('E-Mail', { exact: true }).fill(email); await page.getByLabel('Passwort', { exact: true }).fill(password); await page.getByRole('button', { name: 'Anmelden', exact: true }).click(); };
  const before = bootstrapCount();
  probe.setMode('disconnect');
  try {
    await submit(managerEmail, managerPassword);
    await expect(loginForm(page).getByRole('alert')).toContainText('nicht erreichbar');
    await expect(loginForm(page).getByRole('button', { name: 'Anmelden', exact: true })).toBeEnabled();
    await expect(page.getByLabel('E-Mail', { exact: true })).toHaveValue(managerEmail);
    assert(probe.disconnectedCount() > 0); assert.equal(bootstrapCount(), before);
    cases.push('disconnected-provider-shows-german-error-retains-input-and-allows-retry');
  } finally { probe.setMode('pass'); }
  await page.clock.install();
  try {
    for (const phase of ['headers', 'body']) {
      const count = bootstrapCount(); probe.setMode(phase);
      try {
        await submit(managerEmail, managerPassword);
        await expect.poll(() => probe.heldCount()).toBe(1);
        assert.deepEqual(probe.heldSummary(), [{ kind: phase, status: 200 }], 'Held response is a real successful provider login');
        await expect(loginForm(page).getByRole('button', { name: 'Anmeldung läuft...', exact: true })).toBeDisabled();
        await page.clock.fastForward(10000);
        await expect(loginForm(page).getByRole('alert')).toContainText('antwortet nicht');
        await expect(loginForm(page).getByRole('button', { name: 'Anmelden', exact: true })).toBeEnabled();
        assert.equal(bootstrapCount(), count, 'Timed-out provider reply must never bootstrap a tenant');
        await expect(page.getByText(/BE-company-[ab]/)).toHaveCount(0);
        await page.screenshot({ path: resolve(directory, `provider-timeout-${phase}.png`) });
        cases.push(`real-provider-${phase}-timeout-releases-ui-without-tenant-bootstrap`);
        probe.setMode('pass');
        await submit(otherEmail, otherPassword);
        await expect(page).toHaveURL(/#\/dashboard/); await company(page, 'b');
        probe.release();
        await page.reload(); await company(page, 'b');
        cases.push(`${phase}-timeout-retry-other-company-survives-late-response-and-reload`);
        await logout(page);
      } finally { probe.setMode('pass'); probe.release(); }
    }
  } finally { await page.clock.resume(); }
  await writeFile(resolve(directory, 'network-result.json'), JSON.stringify({ cases, realSuccessfulRepliesHeld: true, responseStages: ['headers', 'body'], providerResponseBodiesRecorded: false, lateReleaseAttempts: probe.lateReleaseCount(), externalDeliveries: 0 }, null, 2) + '\n');
  return cases;
}

/** Fresh unauthenticated web contexts, including Chromium against the packaged renderer. */
export async function rehearseWebStartup({ chromium, root, rendererOrigin, protectContext, expect, packaged, evidenceRoot, entryScanProbe }: any) {
  assert.equal(new URL(rendererOrigin).hostname, '127.0.0.1');
  const directory = resolve(root, evidenceRoot ?? 'tmp/web-startup-2026-11-01', packaged ? 'packaged-web' : 'dev-web');
  await mkdir(directory, { recursive: true });
  const response = await fetch(rendererOrigin); assert(response.ok);
  const html = await response.text();
  const entries = [...html.matchAll(/<script\b(?=[^>]*\btype="module")[^>]*\bsrc="([^"]+)"/gi)]
    .map(match => new URL(match[1], rendererOrigin).pathname)
    .filter(path => path === '/src/main.tsx' || /^\/assets\/index-[\w-]+\.js$/.test(path));
  assert.equal(entries.length, 1, 'Exactly one owned application entry, excluding Vite development client');
  const entryPath = entries[0];
  const browser = await chromium.launch();
  const checks: string[] = [], mutations: string[] = [], startupTimes: number[] = [];
  let phase = 'fresh-login', documentNavigations = 0;
  const sameDocumentNavigations: string[] = [];
  const login = (page: any) => page.getByLabel('E-Mail', { exact: true });
  const create = async () => {
    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 1000 } });
    await protectContext(context);
    context.on('request', (request: any) => { const url = new URL(request.url()); if (url.pathname.startsWith('/api/') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method())) mutations.push(request.method() + ' ' + url.pathname); });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    return { context, page, cdp };
  };
  try {
    // First browser has empty HTTP/storage state; dev mode additionally owns a fresh Vite cache.
    const normal = await create();
    try {
      const started = performance.now();
      await normal.page.goto(`${rendererOrigin}/#/login`, { timeout: 20000 });
      await expect(login(normal.page)).toBeVisible({ timeout: 15000 }); startupTimes.push(Math.round(performance.now() - started));
      if (entryScanProbe) {
        assert((await readFile(entryScanProbe.archivedFixture, 'utf8')).includes('bauplan-archived-entry-probe-not-a-real-package'), 'Archived test document is actually present during the scan');
        assert.deepEqual([...entryScanProbe.scannedHtml], [entryScanProbe.expectedEntry], 'Only the real application HTML is scanned');
        assert(!entryScanProbe.scannedHtml.has(entryScanProbe.archivedFixture));
        assert.deepEqual(entryScanProbe.errors, [], 'No archived-entry dependency error');
        checks.push('archived-html-with-invalid-dependency-cannot-contaminate-real-entry-scan');
      }
      await expect(normal.page.locator('#initial-fallback')).toHaveCount(0);
      await login(normal.page).fill('unsaved@startup-lab.test');
      await normal.page.clock.install(); await normal.page.clock.fastForward(60000);
      await normal.page.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'Synthetic post-mount startup check' })));
      await expect(login(normal.page)).toHaveValue('unsaved@startup-lab.test');
      await normal.page.screenshot({ path: resolve(directory, 'ready.png') });
      await writeFile(resolve(directory, 'ready.aria.txt'), await normal.page.locator('body').ariaSnapshot());
      checks.push('fresh-browser-reaches-login-within-original-deadlines', 'mounted-form-survives-late-startup-events-and-timers');
    } finally { await normal.context.close(); }

    phase = 'delayed-entry';
    const delayed = await create(); let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    try {
      await delayed.page.clock.install();
      await delayed.page.route((url: URL) => url.pathname === entryPath, async (route: any) => { await gate; await route.continue(); });
      await delayed.page.goto(`${rendererOrigin}/#/login`, { waitUntil: 'commit', timeout: 20000 });
      await expect(delayed.page.locator('#app-start-status')).toHaveText('App wird geladen...');
      // Commit can precede the inline guard; modules may still be held after parsing completes.
      await delayed.page.waitForFunction(() => document.readyState !== 'loading');
      await delayed.page.clock.fastForward(15000);
      await expect(delayed.page.getByRole('status')).toContainText('Der Start dauert länger');
      await expect(delayed.page.getByRole('button', { name: 'Erneut laden', exact: true })).toBeVisible();
      await delayed.page.screenshot({ path: resolve(directory, 'slow-start.png') });
      release(); await expect(login(delayed.page)).toBeVisible({ timeout: 15000 });
      await expect(delayed.page.locator('#initial-fallback')).toHaveCount(0);
      checks.push('delayed-module-offers-wait-or-retry-and-still-finishes-without-reload');
    } finally { release(); await delayed.context.close(); }

    phase = 'failed-entry';
    const broken = await create(); let block = true;
    try {
      await broken.page.clock.install();
      // Hash/history transitions also fire Playwright's framenavigated event; count actual document requests.
      broken.page.on('request', (request: any) => { if (request.isNavigationRequest() && request.resourceType() === 'document' && request.frame() === broken.page.mainFrame()) documentNavigations++; });
      await broken.cdp.send('Page.enable');
      broken.cdp.on('Page.navigatedWithinDocument', (event: any) => sameDocumentNavigations.push(event.navigationType));
      await broken.page.route((url: URL) => url.pathname === entryPath, (route: any) => block ? route.abort('failed') : route.continue());
      await broken.page.goto(`${rendererOrigin}/#/login`, { timeout: 20000 });
      await broken.page.evaluate(() => localStorage.setItem('web-startup-unsent-work', 'preserved'));
      await expect(broken.page.getByRole('alert')).toContainText('Die App konnte nicht geladen werden');
      await expect(broken.page.getByRole('button', { name: 'Erneut laden', exact: true })).toBeVisible();
      await expect(broken.page.locator('#app-start-spinner')).toBeHidden();
      for (const width of [1440, 390]) {
        await broken.page.setViewportSize({ width, height: 1000 });
        await expect.poll(async () => broken.page.locator('#initial-fallback-card').evaluate((node: HTMLElement) => { const rect = node.getBoundingClientRect(); return rect.left >= 0 && rect.right <= innerWidth && node.scrollWidth <= node.clientWidth; })).toBe(true);
        await broken.page.screenshot({ path: resolve(directory, `failed-${width}.png`) });
        await writeFile(resolve(directory, `failed-${width}.aria.txt`), await broken.page.locator('body').ariaSnapshot());
      }
      phase = 'failed-entry-no-reload';
      await broken.page.clock.fastForward(60000); assert.equal(documentNavigations, 1, 'No automatic reload loop');
      assert.equal(await broken.page.evaluate(() => localStorage.getItem('web-startup-unsent-work')), 'preserved');
      checks.push('failed-entry-shows-accessible-error-and-retry-at-desktop-and-phone-width', 'failed-entry-never-auto-reloads-or-clears-storage');
      block = false;
      phase = 'deliberate-retry';
      const loaded = broken.page.waitForEvent('load', { timeout: 20000 });
      await broken.page.getByRole('button', { name: 'Erneut laden', exact: true }).click(); await loaded;
      await expect(login(broken.page)).toBeVisible({ timeout: 15000 });
      await expect(broken.page).toHaveURL(`${rendererOrigin}/#/login`);
      assert.equal(documentNavigations, 2); assert.equal(await broken.page.evaluate(() => localStorage.getItem('web-startup-unsent-work')), 'preserved');
      checks.push('deliberate-retry-loads-the-real-login-and-retains-route-and-storage');
    } finally { await broken.context.close(); }
    phase = 'no-business-mutations'; assert.deepEqual(mutations, []);
    await writeFile(resolve(directory, 'result.json'), JSON.stringify({ mode: packaged ? 'packaged-renderer-in-chromium' : 'vite-dev-chromium', checks, startupTimes, entryPath, ...(entryScanProbe ? { entryScan: { scannedHtml: [...entryScanProbe.scannedHtml], archivedFixturePresentDuringScan: true, archivedFixtureScanned: entryScanProbe.scannedHtml.has(entryScanProbe.archivedFixture), errors: entryScanProbe.errors } } : {}), apiResponsesMocked: false, moduleDelayAndFailureInjected: true, businessMutations: mutations, documentNavigations, sameDocumentNavigations, automaticReloads: 0, existingStorageCleared: false }, null, 2) + '\n');
    console.log(`PASS: ${checks.length} fresh web-startup checks; real login, delayed/failed module, safe manual retry, preserved input/storage and no automatic reload.`);
  } catch (error: any) {
    await writeFile(resolve(directory, 'failure.json'), JSON.stringify({ phase, message: String(error.message).slice(0, 1200), documentNavigations, sameDocumentNavigations, checks, mutations }, null, 2) + '\n');
    throw error;
  } finally { await browser.close(); }
}

export async function rehearseAuthSession(options: any) {
  const { db, provider, users, base, root, rendererOrigin, expect, managerEmail,
    managerPassword, newPeer, restart, bootstrapCount, desktopMode } = options;
  let page = options.page;
  const [database] = await db.$queryRawUnsafe('SELECT current_database() AS name');
  assert.match(database.name, /^auth_gateway_test_[a-f0-9]{32}$/);
  const directory = resolve(root, options.evidenceRoot ?? 'tmp/auth-session-acceptance', desktopMode ? 'desktop' : 'browser');
  await mkdir(directory, { recursive: true });
  const before = JSON.stringify(await db.purchaseOrder.findMany({ orderBy: { id: 'asc' }, include: { lines: true } }));
  const email = `auth-session-${randomUUID()}@example.test`, password = `Test-${randomUUID()}!`;
  const created = await provider.auth.admin.createUser({ email, password, email_confirm: true,
    app_metadata: { organization_id: 'company-b', role: 'MANAGER' } });
  assert(!created.error && created.data.user, 'Owned second provider user creation');
  users.push(created.data.user.id);
  await db.user.create({ data: { email, supabaseId: created.data.user.id,
    organizationId: 'company-b', role: 'MANAGER', status: 'ACTIVE' } });
  const cases: string[] = [], mutations: string[] = [], failures: string[] = [];
  const contexts = new Set<any>();
  let stage = 'initial-company', activeToken = '', peer: any;
  const observe = (context: any) => {
    if (contexts.has(context)) return;
    contexts.add(context);
    context.on('request', (request: any) => {
      const url = new URL(request.url());
      if (!url.pathname.startsWith('/api/')) return;
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method()) && !url.pathname.startsWith('/api/auth/')) mutations.push(`${request.method()} ${url.pathname}`);
      const authorization = request.headers().authorization;
      if (url.pathname === '/api/procurement/overview' && authorization?.startsWith('Bearer ')) activeToken = authorization.slice(7);
    });
    const watch = (target: any) => { target.on('pageerror', () => failures.push('renderer-error')); target.on('crash', () => failures.push('renderer-crash')); };
    context.pages().forEach(watch); context.on('page', watch);
  };
  observe(page.context());
  const loginForm = (target: any) => target.locator('form').filter({ has: target.getByLabel('E-Mail', { exact: true }) });
  const signedOut = async (target: any) => {
    await expect(loginForm(target).getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible({ timeout: 30000 });
    await expect(target.getByText(/BE-company-[ab]/)).toHaveCount(0);
  };
  const login = async (target: any, address: string, secret: string) => {
    await signedOut(target);
    await target.getByLabel('E-Mail', { exact: true }).fill(address);
    await target.getByLabel('Passwort', { exact: true }).fill(secret);
    const bootstrapped = target.waitForResponse((response: any) => new URL(response.url()).pathname === '/api/auth/session', { timeout: 30000 });
    await target.getByRole('button', { name: 'Anmelden', exact: true }).click();
    assert.equal((await bootstrapped).status(), 200, 'Real provider session accepted by production gateway');
    await expect(target).toHaveURL(/#\/dashboard/, { timeout: 30000 });
  };
  const company = async (target: any, id: 'a' | 'b') => {
    await target.goto(`${rendererOrigin}/#/operations`);
    await expect(target.getByText('Zentraler, mandantengetrennter Einkaufsbestand.')).toBeVisible({ timeout: 30000 });
    await expect(target.getByRole('article', { name: `Bestellung BE-company-${id}`, exact: true })).toBeVisible();
    await expect(target.getByRole('article', { name: `Bestellung BE-company-${id === 'a' ? 'b' : 'a'}`, exact: true })).toHaveCount(0);
  };
  const logout = async (target: any) => {
    await target.locator('[data-sidebar="footer"]').getByRole('button', { name: /@example\.test/ }).click();
    await target.getByRole('menuitem', { name: /Abmelden|Logout/ }).click();
    await signedOut(target);
  };
  try {
    await company(page, 'a'); cases.push('real-provider-session-restores-company-a');
    stage = 'wrong-password'; await logout(page);
    await page.getByLabel('E-Mail', { exact: true }).fill(managerEmail);
    await page.getByLabel('Passwort', { exact: true }).fill('Deliberately-wrong-password-01!');
    await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    await expect(loginForm(page).getByRole('alert')).toBeVisible();
    await expect(loginForm(page).getByRole('alert')).not.toHaveText('');
    await signedOut(page); cases.push('rejected-real-credentials-remain-visible');
    if (options.networkProbe) {
      stage = 'provider-network-faults';
      cases.push(...await rehearseAuthNetwork({ page, expect, rendererOrigin, managerEmail, managerPassword, otherEmail: email, otherPassword: password, probe: options.networkProbe, bootstrapCount, loginForm, company, logout, directory }));
    }
    stage = 'company-b-login'; await login(page, email, password); await company(page, 'b');
    cases.push('explicit-company-switch-displays-only-company-b');
    await logout(page); await login(page, managerEmail, managerPassword); await company(page, 'a');
    stage = 'second-window'; peer = await newPeer(); observe(peer.context()); await company(peer, 'a');
    await logout(page); await signedOut(peer);
    cases.push('logout-clears-both-real-windows');
    stage = 'peer-company-switch'; await login(peer, email, password); await company(peer, 'b');
    const signedOutBootstraps = bootstrapCount();
    await page.reload(); await signedOut(page);
    assert.equal(bootstrapCount(), signedOutBootstraps, 'Signed-out original window must not bootstrap the peer account');
    cases.push('peer-login-cannot-reopen-original-window');
    await peer.close(); peer = undefined;
    await login(page, managerEmail, managerPassword); await company(page, 'a');
    assert(activeToken, 'Observed owned bearer token for real server-side verification');
    stage = 'disconnected-logout';
    let interrupted = 0;
    const interruptLogout = async (route: any) => {
      const url = new URL(route.request().url());
      assert.equal(url.hostname, '127.0.0.1'); assert(url.pathname.endsWith('/auth/v1/logout'));
      interrupted++; await route.abort('connectionrefused');
    };
    const context = page.context();
    await context.route('**/auth/v1/logout*', interruptLogout);
    try {
      await logout(page);
      await expect(loginForm(page).getByRole('status')).toContainText('nicht bestätigt', { timeout: 30000 });
      assert(interrupted > 0, 'Actually interrupted the local provider logout request');
    } finally { await context.unroute('**/auth/v1/logout*', interruptLogout); }
    const stillActive = await fetch(`${base}/api/auth/session`, { method: 'POST',
      headers: { authorization: `Bearer ${activeToken}` }, signal: AbortSignal.timeout(15000) });
    assert.equal(stillActive.status, 200, 'The interrupted logout leaves a real remotely accepted session');
    assert.equal((await stillActive.json() as any).data.organizationId, 'company-a');
    cases.push('interrupted-provider-logout-clears-local-access');
    stage = 'reload-after-interrupted-logout';
    const blockedBootstraps = bootstrapCount();
    await page.reload(); await signedOut(page);
    assert.equal(bootstrapCount(), blockedBootstraps, 'Reload must not bootstrap the still-valid provider session');
    await expect(loginForm(page).getByRole('status')).toContainText('abgemeldet');
    await page.screenshot({ path: resolve(directory, 'signed-out-after-reload.png') });
    cases.push('fresh-reload-blocks-still-valid-provider-session');
    stage = 'restart-after-interrupted-logout';
    page = await restart(observe); observe(page.context()); await signedOut(page);
    assert.equal(bootstrapCount(), blockedBootstraps, 'Fresh window/process must not bootstrap the still-valid provider session');
    cases.push(desktopMode ? 'native-process-restart-stays-signed-out' : 'fresh-page-stays-signed-out');
    stage = 'deliberate-login-after-restart';
    await login(page, managerEmail, managerPassword); await company(page, 'a');
    cases.push('deliberate-real-login-reopens-only-own-company');
    if (options.restoreProbe) {
      stage = 'initial-session-restore';
      const restored = await rehearseAuthRestore({ initialPage: page, expect, probe: options.restoreProbe, bootstrapCount, restart, observe, loginForm, signedOut, login, company, logout, managerEmail, managerPassword, otherEmail: email, otherPassword: password, directory });
      page = restored.page; cases.push(...restored.cases);
    }
    if (options.activeRefresh) {
      stage = 'active-provider-refresh';
      cases.push(...await rehearseActiveProviderRefresh({ page, expect, company, directory }));
    }
    assert.deepEqual(mutations, [], 'Authentication acceptance must not submit business mutations');
    assert.deepEqual(failures, [], 'No renderer error or crash in acceptance');
    assert.equal(JSON.stringify(await db.purchaseOrder.findMany({ orderBy: { id: 'asc' }, include: { lines: true } })), before);
    await writeFile(resolve(directory, 'result.json'), JSON.stringify({ mode: desktopMode ? 'packaged-electron' : 'chromium',
      provider: 'real-local-supabase', responsesMocked: false, transportFault: 'local-logout-connection-refused',
      cases, businessMutations: mutations.length, rendererFailures: failures.length, businessOrdersUnchanged: true }, null, 2) + '\n');
    console.log(`PASS: ${cases.length} real local authentication acceptance cases (${desktopMode ? 'packaged Electron' : 'Chromium'}); tenant data, two windows, interrupted logout, reload/restart and deliberate re-login; no business mutation.`);
    return page;
  } catch (error: any) {
    await writeFile(resolve(directory, `failure-${stage}.json`), JSON.stringify({ stage, completedCases: cases,
      message: String(error.message).replace(/eyJ[\w.-]+/g, '[token]').replace(/(?:Test-|auth-session-|gateway-)[a-f0-9-]+(?:!|@example\.test)?/g, '[synthetic credential]').slice(0, 500) }, null, 2) + '\n');
    await page.screenshot({ path: resolve(directory, `failure-${stage}.png`) }).catch(() => undefined);
    console.error(`Real local authentication acceptance failed at ${stage}; private credentials omitted.`);
    throw error;
  } finally { await peer?.close().catch(() => undefined); }
}
