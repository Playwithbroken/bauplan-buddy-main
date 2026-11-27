import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import type { CompanyStationeryUpdate, DocumentKind, DocumentTemplate } from '../backend/common/src/documentTemplates';
const { defaultDocumentTemplate, documentKinds } = createRequire(import.meta.url)('../backend/common/dist/documentTemplates.js') as typeof import('../backend/common/src/documentTemplates');
// HTTP fixtures must not be replaced by the app's offline service worker.
test.use({ serviceWorkers: 'block' });

// Real settings + API client over intercepted HTTP. This is deliberately not
// provider/JWT acceptance; PostgreSQL atomicity has its own isolated rehearsal.
async function mountSettings(page: Page, mode: 'success' | 'conflict' | 'lostAck' | 'pending' | 'badOptions' = 'success') {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.stack || error.message));
  const paper = { name: 'Eigenes Firmenbriefpapier.png', dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/tkAAAAASUVORK5CYII=', widthMm: 210, heightMm: 297 };
  const state = Object.fromEntries(['firm-a', 'firm-b'].map(org => [org, Object.fromEntries(documentKinds.map(kind => [kind, { template: { ...defaultDocumentTemplate(kind), beforeText: `${org}/${kind}/Einleitung`, afterText: `${org}/${kind}/Abschluss`, letterhead: paper }, version: 7, inherited: false, source: 'company' }]))])) as Record<string, Record<DocumentKind, { template: DocumentTemplate; version: number; inherited: boolean; source: string }>>;
  const writes: Array<{ org: string; body: CompanyStationeryUpdate }> = [], unexpected: string[] = [];
  let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  let badOptions = mode === 'badOptions';
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => {
    const request = route.request(), path = new URL(request.url()).pathname, org = request.headers()['x-organization-id'] || 'firm-a';
    if (request.method() === 'GET' && path.endsWith('/procurement/business-partners/options')) {
      if (badOptions) { badOptions = false; return route.fulfill({ json: { data: { invalid: true } } }); }
      return route.fulfill({ json: { data: [] } });
    }
    const kind = path.split('/').at(-1) as DocumentKind;
    if (request.method() === 'GET' && path.includes('/invoices/document-templates/') && documentKinds.includes(kind)) return route.fulfill({ json: { data: state[org][kind] } });
    if (request.method() === 'PUT' && path.endsWith('/invoices/document-templates/company-stationery')) {
      const body: CompanyStationeryUpdate = request.postDataJSON(); writes.push({ org, body });
      if (mode === 'pending') await gate;
      if (mode === 'conflict') return route.fulfill({ status: 409, json: { error: 'document_template_version_conflict' } });
      for (const entry of documentKinds) state[org][entry] = { ...state[org][entry], version: state[org][entry].version + 1, template: { ...state[org][entry].template, letterhead: body.letterhead, layout: body.layout } };
      if (mode === 'lostAck') return route.abort('failed');
      return route.fulfill({ json: { data: { versions: Object.fromEntries(documentKinds.map(entry => [entry, state[org][entry].version])) } } });
    }
    unexpected.push(`${request.method()} ${path}`); return route.abort();
  });
  // Retain Vite's React preamble/CSP, but mount only this editor. A hidden
  // second App/AuthProvider would otherwise race this synthetic identity.
  const shell = await page.request.get('/');
  const html = (await shell.text()).replace(/<script type="module" src="\/src\/main\.tsx(?:\?[^"]*)?"><\/script>/u, '');
  expect(html).not.toContain('src="/src/main.tsx');
  await page.route('**/__stationery-probe', route => route.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('/__stationery-probe'); await page.evaluate(async () => { await import('/src/index.css'); });
  const component = await page.request.get('/src/components/settings/DocumentTemplateSettings.tsx'), main = await page.request.get('/src/main.tsx');
  const reactUrl = (await component.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await main.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('Settings probe React imports missing');
  await page.evaluate(async ({ reactUrl, rootUrl }) => {
    const react = await import(reactUrl), dom = await import(rootUrl), { createElement: h, useState, useEffect } = react.default ?? react, { createRoot } = dom.default ?? dom;
    const { default: Settings } = await import('/src/components/settings/DocumentTemplateSettings.tsx');
    const { default: AuthContext } = await import('/src/contexts/AuthContext.tsx');
    const { DialogAccountProvider } = await import('/src/contexts/DialogAccountContext.tsx');
    const { apiClient } = await import('/src/services/apiClient.ts');
    const host = document.createElement('main'); host.id = 'stationery-settings-probe'; host.style.maxWidth = '1000px'; host.style.margin = '16px auto';
    document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    apiClient.setAccessToken('synthetic-probe-token'); apiClient.setOrganizationId('firm-a');
    function Session() {
      const [org, setOrg] = useState('firm-a');
      useEffect(() => { const change = () => { apiClient.setOrganizationId('firm-b'); setOrg('firm-b'); }; host.addEventListener('switch-company', change); return () => host.removeEventListener('switch-company', change); }, []);
      const user = { id: 'synthetic-user', organizationId: org, email: 'probe@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] };
      return h(AuthContext.Provider, { value: { user, hasRole: () => true, isLoading: false, isAuthenticated: true } }, h(DialogAccountProvider, { organizationId: org, userId: user.id }, h(Settings)));
    }
    createRoot(host).render(h(Session));
  }, { reactUrl, rootUrl });
  await expect(page.getByRole('textbox', { name: 'Text vor den Positionen', exact: true })).toHaveValue('firm-a/quote/Einleitung').catch(cause => { throw new Error(`${cause}\nRuntime: ${errors.join('; ')}\nUnexpected: ${unexpected.join('; ')}`); });
  return { state, writes, unexpected, release };
}

for (const width of [900, 320]) test(`atomic stationery saves once and retains texts at ${width}px`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 900 }); const api = await mountSettings(page);
  await page.getByRole('textbox', { name: 'Text vor den Positionen', exact: true }).fill('Mein ungespeicherter Text');
  await page.getByText('Abstände und eigenes Briefpapier (Millimeter)', { exact: true }).click(); await page.getByLabel('Rand links (mm)', { exact: true }).fill('22');
  await page.getByRole('button', { name: 'Briefpapier für alle Belegarten speichern', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('alle vier Belegarten gemeinsam gespeichert');
  expect(api.writes).toHaveLength(1); expect(api.writes[0].org).toBe('firm-a'); expect(Object.keys(api.writes[0].body).sort()).toEqual(['expectedVersions', 'layout', 'letterhead']);
  for (const kind of documentKinds) { expect(api.state['firm-a'][kind].template.beforeText).toBe(`firm-a/${kind}/Einleitung`); expect(api.state['firm-a'][kind].template.layout.leftMm).toBe(22); expect(api.state['firm-a'][kind].version).toBe(8); expect(api.state['firm-b'][kind].version).toBe(7); }
  await expect(page.getByRole('textbox', { name: 'Text vor den Positionen', exact: true })).toHaveValue('Mein ungespeicherter Text');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const actions = ['Vorlage zentral speichern', 'Briefpapier für alle Belegarten speichern', 'Gespeicherte Vorlage neu laden'];
  let previous: { x: number; y: number; width: number; height: number } | null = null;
  for (const name of actions) {
    const button = page.getByRole('button', { name, exact: true }), box = (await button.boundingBox())!;
    expect(await button.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    if (previous) expect(box.y >= previous.y + previous.height + 11 || box.x >= previous.x + previous.width + 11).toBe(true);
    previous = box;
  }
  await page.getByRole('button', { name: 'Briefpapier für alle Belegarten speichern', exact: true }).scrollIntoViewIfNeeded();
  await info.attach(`atomic-stationery-${width}`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]);
});

test('atomic stationery conflict blocks a blind retry and preserves the draft until deliberate reload', async ({ page }) => {
  const api = await mountSettings(page, 'conflict'), action = page.getByRole('button', { name: 'Briefpapier für alle Belegarten speichern', exact: true });
  await page.getByRole('textbox', { name: 'Text vor den Positionen', exact: true }).fill('Entwurf behalten'); await action.click();
  await expect(page.getByRole('alert')).toBeFocused(); await expect(page.getByRole('alert')).toContainText('Keine Vorlage übernommen'); await expect(action).toBeDisabled();
  await expect(page.getByRole('button', { name: 'Vorlage zentral speichern', exact: true })).toBeDisabled(); expect(api.writes).toHaveLength(1); expect(api.state['firm-a'].invoice.version).toBe(7);
  page.once('dialog', dialog => dialog.dismiss()); await page.getByRole('button', { name: 'Gespeicherte Vorlage neu laden', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Text vor den Positionen', exact: true })).toHaveValue('Entwurf behalten'); await expect(action).toBeDisabled();
  page.once('dialog', dialog => dialog.accept()); await page.getByRole('button', { name: 'Gespeicherte Vorlage neu laden', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Text vor den Positionen', exact: true })).toHaveValue('firm-a/quote/Einleitung'); await expect(action).toBeEnabled(); expect(api.writes).toHaveLength(1); expect(api.unexpected).toEqual([]);
});

test('atomic stationery lost acknowledgement is resolved by reading the committed version without retry', async ({ page }) => {
  const api = await mountSettings(page, 'lostAck'), action = page.getByRole('button', { name: 'Briefpapier für alle Belegarten speichern', exact: true });
  await action.click(); await expect(page.getByRole('alert')).toContainText('nicht bestätigt'); await expect(page.getByRole('alert')).not.toContainText('Keine Vorlage übernommen'); await expect(action).toBeDisabled(); expect(api.writes).toHaveLength(1);
  await page.getByRole('button', { name: 'Gespeicherte Vorlage neu laden', exact: true }).click();
  await expect(page.getByText('Gespeicherte Vorlage, Version 8.', { exact: true })).toBeVisible(); await expect(action).toBeEnabled(); expect(api.writes).toHaveLength(1); expect(api.unexpected).toEqual([]);
});

test('atomic stationery pending request locks controls and ignores acknowledgement after company switch', async ({ page }) => {
  const api = await mountSettings(page, 'pending'), action = page.getByRole('button', { name: 'Briefpapier für alle Belegarten speichern', exact: true });
  await action.click(); await expect.poll(() => api.writes.length).toBe(1); await expect(action).toBeDisabled(); await expect(page.getByLabel('Belegart der Vorlage', { exact: true })).toBeDisabled(); await expect(page.getByRole('button', { name: 'Gespeicherte Vorlage neu laden', exact: true })).toBeDisabled();
  await page.locator('#stationery-settings-probe').evaluate(element => element.dispatchEvent(new Event('switch-company')));
  await expect(page.getByRole('textbox', { name: 'Text vor den Positionen', exact: true })).toHaveValue('firm-b/quote/Einleitung');
  api.release(); await expect.poll(() => api.state['firm-a'].invoice.version).toBe(8);
  await expect(page.getByRole('textbox', { name: 'Text vor den Positionen', exact: true })).toHaveValue('firm-b/quote/Einleitung'); await expect(page.getByRole('status')).toHaveCount(0); await expect(page.getByRole('alert')).toHaveCount(0); expect(api.state['firm-b'].invoice.version).toBe(7); expect(api.writes).toHaveLength(1); expect(api.unexpected).toEqual([]);
});

test('atomic stationery customer options failure keeps the editor readable and recovers on reload', async ({ page }) => {
  const api = await mountSettings(page, 'badOptions');
  await expect(page.getByRole('status')).toContainText('Die Kundenauswahl konnte nicht geladen werden');
  await expect(page.getByRole('button', { name: 'Vorlage zentral speichern', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Gespeicherte Vorlage neu laden', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Text vor den Positionen', exact: true })).toHaveValue('firm-a/quote/Einleitung'); await expect(page.getByRole('status')).toHaveCount(0); expect(api.writes).toHaveLength(0); expect(api.unexpected).toEqual([]);
});
