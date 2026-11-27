import { expect, test, type Page } from '@playwright/test';

// Real AuthProvider, query hooks, API client, dialog and scoped form draft.
// HTTP fixtures are synthetic; provider/JWT and the worker are separate proofs.
type SessionOptions = { preserveStorage?: boolean; persistedUser?: 'a' | 'b'; failedLogout?: boolean; rejectCredentials?: boolean; realLogin?: boolean };
async function mount(page: Page, holdA = false, options: SessionOptions = {}) {
  const html = (await (await page.request.get('/')).text()).replace(/<script type="module" src="\/src\/main\.tsx(?:\?[^"]*)?"><\/script>/u, '');
  expect(html).not.toContain('src="/src/main.tsx');
  await page.route('**/__workspace-probe', route => route.fulfill({ contentType: 'text/html', body: html }));
  const errors: string[] = [], unexpected: string[] = [], reads: string[] = [], authReads: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  let release!: () => void; const gate = new Promise<void>(done => { release = done; });
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => {
    const request = route.request(), path = new URL(request.url()).pathname, org = request.headers()['x-organization-id'];
    const makeUser = (company: 'a' | 'b') => ({ id: `user-${company}`, organizationId: `firm-${company}`, email: `${company}@example.test`, role: 'ADMIN', status: 'ACTIVE', permissions: [] });
    if (path === '/api/auth/me') { authReads.push(path); return options.persistedUser ? route.fulfill({ json: makeUser(options.persistedUser) }) : route.fulfill({ status: 401, json: { error: 'synthetic signed out' } }); }
    if (path === '/api/auth/logout') return options.failedLogout ? route.fulfill({ status: 503, json: { error: 'synthetic logout unavailable' } }) : route.fulfill({ json: {} });
    if (path === '/api/auth/refresh') return route.fulfill({ json: { accessToken: 'synthetic-fresh-token' } });
    if (path === '/api/auth/login') {
      if (options.rejectCredentials) return route.fulfill({ status: 401, json: { error: { message: 'Zugangsdaten ungültig' } } });
      const company = request.postDataJSON().email.startsWith('b@') ? 'b' : 'a';
      return route.fulfill({ json: { user: makeUser(company), accessToken: `synthetic-token-${company}` } });
    }
    if (path === '/api/invoices/issuer-profile') return route.fulfill({ json: { data: { name: org, legalName: org, street: 'Testweg 1', postalCode: '34117', city: 'Kassel', countryCode: 'DE' } } });
    if (path === '/api/quotes') {
      reads.push(org); if (holdA && org === 'firm-a') await gate;
      return route.fulfill({ json: { data: [{ id: 'same-id', customerName: org === 'firm-a' ? 'Kunde nur von A' : 'Kunde nur von B' }] } });
    }
    unexpected.push(`${request.method()} ${path}`); return route.abort();
  });
  await page.goto('/__workspace-probe');
  const component = await page.request.get('/src/contexts/AccountWorkspace.tsx'), main = await page.request.get('/src/main.tsx'), login = await page.request.get('/src/pages/LoginPage.tsx');
  const reactUrl = (await component.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await main.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1], routerUrl = (await login.text()).match(/from\s+["']([^"']*\/react-router-dom\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl || !routerUrl) throw new Error('Workspace probe runtime imports missing');
  await page.evaluate(async ({ reactUrl, rootUrl, routerUrl, preserveStorage, realLogin }) => {
    await import('/src/index.css'); const react = await import(reactUrl), dom = await import(rootUrl), { createElement: h, useState, useLayoutEffect } = react.default ?? react, { createRoot } = dom.default ?? dom;
    const { AuthProvider, useAuth } = await import('/src/contexts/AuthContext.tsx'), { useQuotes } = await import('/src/hooks/api/useQuotes.ts');
    const { default: Login } = await import('/src/pages/LoginPage.tsx'), { MemoryRouter } = await import(routerUrl);
    const { useScopedFormDraft } = await import('/src/hooks/useScopedFormDraft.ts'), { Dialog, DialogContent, DialogTitle } = await import('/src/components/ui/dialog.tsx');
    const queryModule = await import('/src/contexts/AccountWorkspace.tsx'); // same loaded provider module
    if (!queryModule.AccountWorkspace) throw new Error('Workspace missing');
    const host = document.createElement('main'); host.id = 'workspace-probe'; document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    if (!preserveStorage) { localStorage.clear(); sessionStorage.clear(); }
    function Session() {
      const auth = useAuth(); const [note, setNote] = useState({ note: '' }), [open, setOpen] = useState(false);
      const draft = useScopedFormDraft('browser-workspace-proof', Boolean(auth.user), note, saved => { if (saved && typeof saved.note === 'string') { setNote(saved); return true; } return false; });
      useLayoutEffect(() => { host.dataset.user = auth.user?.id || ''; host.dataset.ready = String(!auth.isLoading); }, [auth.user?.id, auth.isLoading]);
      if (auth.isLoading) return h('p', null, 'Sitzung wird geprüft');
      if (!auth.user) return realLogin ? h(Login) : h('div', null, auth.sessionNotice && h('p', { role: 'status' }, auth.sessionNotice), auth.loginError && h('p', { role: 'alert' }, auth.loginError), ...['a', 'b'].map(company => h('button', { key: company, onClick: () => void auth.login(`${company}@example.test`, 'synthetic-password').catch(() => undefined) }, `Firma ${company.toUpperCase()} anmelden`)));
      return h('section', null, h('h1', null, auth.user.organizationId), h(Quotes),
        h('label', null, 'Eigene Notiz', h('input', { value: note.note, onChange: event => setNote({ note: event.target.value }) })),
        draft.available && h('button', { onClick: draft.restore }, 'Eigenen Entwurf laden'),
        h('button', { onClick: () => void auth.refreshToken() }, 'Sitzung erneuern'),
        h('button', { onClick: () => void auth.login('a@example.test', 'synthetic-password') }, 'Erneut anmelden'),
        h('button', { onClick: () => void auth.login('b@example.test', 'synthetic-password') }, 'Firma wechseln'),
        h('button', { onClick: () => setOpen(true) }, 'Details öffnen'),
        h('button', { onClick: () => void auth.logout() }, 'Abmelden'),
        h(Dialog, { open, onOpenChange: setOpen }, h(DialogContent, { 'aria-describedby': undefined }, h(DialogTitle, null, 'Internes Detail'), h('button', { onClick: () => void auth.logout() }, 'Im Detail abmelden'))));
    }
    function Quotes() { const query = useQuotes({ search: 'Gleiche Suche' }); return h('p', null, query.data?.map(item => item.customerName).join(', ') || 'Aktuelle Angebote werden geladen'); }
    createRoot(host).render(h(MemoryRouter, null, h(AuthProvider, null, h(Session))));
  }, { reactUrl, rootUrl, routerUrl, preserveStorage: options.preserveStorage, realLogin: options.realLogin });
  await expect(page.locator('#workspace-probe')).toHaveAttribute('data-ready', 'true');
  return { errors, unexpected, reads, release, authReads };
}

test('logout closes the old window and each firm keeps only its own recoverable draft', async ({ page }) => {
  const proof = await mount(page); await page.getByRole('button', { name: 'Firma A anmelden' }).click(); await expect(page.getByText('Kunde nur von A', { exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Eigene Notiz' }).fill('Nicht an B weitergeben'); await page.getByRole('button', { name: 'Details öffnen' }).click(); await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Im Detail abmelden' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); await page.getByRole('button', { name: 'Firma B anmelden' }).click();
  await expect(page.getByText('Kunde nur von B', { exact: true })).toBeVisible(); await expect(page.getByText('Kunde nur von A', { exact: true })).toHaveCount(0); await expect(page.getByRole('textbox', { name: 'Eigene Notiz' })).toHaveValue(''); await expect(page.getByRole('button', { name: 'Eigenen Entwurf laden' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Abmelden', exact: true }).click(); await page.getByRole('button', { name: 'Firma A anmelden' }).click(); await page.getByRole('button', { name: 'Eigenen Entwurf laden' }).click(); await expect(page.getByRole('textbox', { name: 'Eigene Notiz' })).toHaveValue('Nicht an B weitergeben');
  expect(proof.errors).toEqual([]); expect(proof.unexpected).toEqual([]);
});

test('token refresh keeps edits while a new same-account login resets the workspace', async ({ page }) => {
  const proof = await mount(page); await page.getByRole('button', { name: 'Firma A anmelden' }).click(); await expect(page.getByText('Kunde nur von A', { exact: true })).toBeVisible();
  await page.getByRole('textbox', { name: 'Eigene Notiz' }).fill('Meine laufende Bearbeitung');
  const refreshed = page.waitForResponse('**/api/auth/refresh'); await page.getByRole('button', { name: 'Sitzung erneuern' }).click(); await refreshed;
  await expect(page.getByRole('textbox', { name: 'Eigene Notiz' })).toHaveValue('Meine laufende Bearbeitung'); const reads = proof.reads.length;
  await page.getByRole('button', { name: 'Erneut anmelden' }).click(); await expect(page.getByRole('textbox', { name: 'Eigene Notiz' })).toHaveValue(''); await expect.poll(() => proof.reads.length).toBeGreaterThan(reads);
  await page.getByRole('button', { name: 'Eigenen Entwurf laden' }).click(); await expect(page.getByRole('textbox', { name: 'Eigene Notiz' })).toHaveValue('Meine laufende Bearbeitung'); expect(proof.errors).toEqual([]); expect(proof.unexpected).toEqual([]);
});

test('a delayed query for A cannot fill the same search after switching to B', async ({ page }) => {
  const proof = await mount(page, true); await page.getByRole('button', { name: 'Firma A anmelden' }).click(); await expect.poll(() => proof.reads.includes('firm-a')).toBe(true);
  await page.getByRole('button', { name: 'Firma wechseln' }).click(); await expect(page.getByText('Kunde nur von B', { exact: true })).toBeVisible();
  const oldResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/quotes' && response.request().headers()['x-organization-id'] === 'firm-a'); proof.release(); await (await oldResponse).finished();
  await expect(page.getByText('Kunde nur von A', { exact: true })).toHaveCount(0); await expect(page.getByText('Kunde nur von B', { exact: true })).toBeVisible(); expect(proof.errors).toEqual([]); expect(proof.unexpected).toEqual([]);
});

test('a failed server logout cannot restore its still-valid cookie after a fresh page load', async ({ page }) => {
  const proof = await mount(page, false, { persistedUser: 'a', failedLogout: true, realLogin: true }); await expect(page.getByText('Kunde nur von A', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Abmelden', exact: true }).click(); await expect(page.getByRole('status')).toContainText('nicht bestätigt');
  const reloaded = await mount(page, false, { persistedUser: 'a', preserveStorage: true, realLogin: true });
  await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeVisible(); await expect(page.getByLabel('E-Mail', { exact: true })).toHaveValue(''); await expect(page.getByRole('status')).toContainText('abgemeldet'); await expect(page.getByRole('alert')).toHaveCount(0); await expect(page.getByText('Kunde nur von A', { exact: true })).toHaveCount(0); expect(reloaded.authReads).toEqual([]);
  await page.getByLabel('E-Mail', { exact: true }).fill('b@example.test'); await page.getByLabel('Passwort', { exact: true }).fill('synthetic-password'); await page.getByRole('button', { name: 'Anmelden', exact: true }).click(); await expect(page.getByText('Kunde nur von B', { exact: true })).toBeVisible(); expect(proof.errors).toEqual([]); expect(reloaded.errors).toEqual([]); expect(reloaded.unexpected).toEqual([]);
});

test('logout reaches a second tab and a later login does not reopen the signed-out tab', async ({ page, context }) => {
  const first = await mount(page, false, { persistedUser: 'a', failedLogout: true }); await expect(page.getByText('Kunde nur von A', { exact: true })).toBeVisible();
  const second = await context.newPage(), peer = await mount(second, false, { persistedUser: 'a', preserveStorage: true }); await expect(second.getByText('Kunde nur von A', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Abmelden', exact: true }).click(); await expect(second.getByRole('status')).toContainText('anderen Fenster'); await expect(second.getByText('Kunde nur von A', { exact: true })).toHaveCount(0);
  await second.getByRole('button', { name: 'Firma B anmelden' }).click(); await expect(second.getByText('Kunde nur von B', { exact: true })).toBeVisible();
  const reloaded = await mount(page, false, { persistedUser: 'b', preserveStorage: true }); await expect(page.getByRole('button', { name: 'Firma A anmelden' })).toBeVisible(); expect(reloaded.authReads).toEqual([]);
  expect(first.errors).toEqual([]); expect(peer.errors).toEqual([]); expect(reloaded.errors).toEqual([]); await second.close();
});

test('the real login form keeps a rejected-credentials message and permits a deliberate retry', async ({ page }) => {
  const options = { realLogin: true, rejectCredentials: true }; const proof = await mount(page, false, options);
  for (const password of ['wrong-password', 'correct-password']) {
    await page.getByLabel('E-Mail', { exact: true }).fill('a@example.test'); await page.getByLabel('Passwort', { exact: true }).fill(password); await expect(page.getByRole('button', { name: 'Anmelden', exact: true })).toBeEnabled(); await page.getByRole('button', { name: 'Anmelden', exact: true }).click();
    if (options.rejectCredentials) { await expect(page.getByRole('alert')).toContainText('Zugangsdaten ungültig'); await expect(page.getByLabel('E-Mail', { exact: true })).toBeEnabled(); options.rejectCredentials = false; }
  }
  await expect(page.getByText('Kunde nur von A', { exact: true })).toBeVisible(); expect(proof.errors).toEqual([]); expect(proof.unexpected).toEqual([]);
});
