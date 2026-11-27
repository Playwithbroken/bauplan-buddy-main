import { expect, test, type Page } from '@playwright/test';
import type { OrganizationProfile } from '../src/services/api/organizationProfile.api';
import type { CompanyDetailsUpdate } from '../src/domain/companyProfileDetails';

// Component/HTTP proof with the real profile client. Provider/JWT and the
// offline cache are separate acceptance boundaries.
test.use({ serviceWorkers: 'block' });
async function mountBranding(page: Page, mode: 'pending' | 'lostAck' | 'loadFailure' | 'readOnly' | 'detailsConflict' = 'pending') {
  const shell = await page.request.get('/'), html = (await shell.text()).replace(/<script type="module" src="\/src\/main\.tsx(?:\?[^"]*)?"><\/script>/u, '');
  expect(html).not.toContain('src="/src/main.tsx'); await page.route('**/__branding-probe', route => route.fulfill({ contentType: 'text/html', body: html })); await page.goto('/__branding-probe');
  const logo = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 420; canvas.height = 140; const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 420, 140); ctx.fillStyle = '#0F766E'; ctx.fillRect(16, 20, 10, 96); ctx.font = 'bold 28px sans-serif'; ctx.fillText('Werkstatt Nord', 42, 78); return canvas.toDataURL('image/png');
  });
  const makeProfile = (org: string): OrganizationProfile => ({ name: org === 'firm-a' ? 'Werkstatt Nord' : 'Firma B', legalName: org === 'firm-a' ? 'Werkstatt Nord-1234567890-ABCDEFGHIJKLMNOPQRSTUVWXYZ GmbH' : 'Andere Firma B GmbH', street: 'Montageweg 17 · Werkhalle Nord', postalCode: '34117', city: 'Kassel', countryCode: 'DE', logoUrl: org === 'firm-a' ? logo : '', primaryColor: org === 'firm-a' ? '#123456' : '#654321', secondaryColor: '#334155', accentColor: '#0EA5E9', defaultTaxRate: 19, defaultPaymentTermsDays: 14, defaultDocumentOrientation: 'portrait' });
  const state: Record<string, OrganizationProfile> = { 'firm-a': makeProfile('firm-a'), 'firm-b': makeProfile('firm-b') };
  const writes: Array<{ org: string; body: Partial<OrganizationProfile> }> = [], reads: string[] = [], unexpected: string[] = [], errors: string[] = [];
  const detailWrites: Array<{ org: string; body: CompanyDetailsUpdate }> = [];
  page.on('pageerror', error => errors.push(error.message)); let failLoad = mode === 'loadFailure'; let release!: () => void; const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(/^https?:\/\/[^/]+\/api(?:\/|$)/u, async route => {
    const request = route.request(), org = request.headers()['x-organization-id'], path = new URL(request.url()).pathname;
    if (path === '/api/invoices/issuer-profile/details' && request.method() === 'PATCH' && state[org]) {
      const body: CompanyDetailsUpdate = request.postDataJSON(); detailWrites.push({ org, body }); if (mode === 'pending') await gate;
      let conflict = false;
      for (const [key, value] of Object.entries(body.expectedValues)) {
        const stored = state[org][key as keyof OrganizationProfile] ?? null;
        if (key === 'logoUrl' && typeof value === 'string' && value.startsWith('sha256:')) { const { createHash } = await import('node:crypto'); if (typeof stored !== 'string' || 'sha256:' + createHash('sha256').update(stored).digest('hex') !== value) conflict = true; }
        else if (stored !== value) conflict = true;
      }
      if (mode === 'detailsConflict' || conflict) return route.fulfill({ status: 409, json: { error: 'company_profile_details_conflict' } });
      state[org] = { ...state[org], ...body.changes }; if (mode === 'lostAck') return route.abort('failed'); return route.fulfill({ json: { data: state[org] } });
    }
    if (path === '/api/invoices/issuer-profile' && state[org]) {
      if (request.method() === 'GET') { reads.push(org); if (failLoad) { failLoad = false; return route.fulfill({ status: 503, json: { error: 'synthetic unavailable' } }); } return route.fulfill({ json: { data: state[org] } }); }
      if (request.method() === 'PATCH') {
        const body: Partial<OrganizationProfile> = request.postDataJSON(); writes.push({ org, body }); if (mode === 'pending') await gate;
        state[org] = { ...state[org], ...body };
        if (mode === 'lostAck') return route.abort('failed');
        return route.fulfill({ json: { data: state[org] } });
      }
    }
    unexpected.push(`${request.method()} ${path}`); return route.abort();
  });
  const component = await page.request.get('/src/components/settings/TenantBrandingCard.tsx'), main = await page.request.get('/src/main.tsx');
  const reactUrl = (await component.text()).match(/from\s+["']([^"']*\/react\.js(?:\?[^"']*)?)["']/u)?.[1], rootUrl = (await main.text()).match(/from\s+["']([^"']*\/react-dom_client\.js(?:\?[^"']*)?)["']/u)?.[1];
  if (!reactUrl || !rootUrl) throw new Error('Branding probe React imports missing');
  await page.evaluate(async ({ reactUrl, rootUrl, readOnly }) => {
    await import('/src/index.css'); const react = await import(reactUrl), dom = await import(rootUrl), { createElement: h, useState, useEffect } = react.default ?? react, { createRoot } = dom.default ?? dom;
    const { default: Branding } = await import('/src/components/settings/TenantBrandingCard.tsx'), { default: AuthContext } = await import('/src/contexts/AuthContext.tsx'), { apiClient } = await import('/src/services/apiClient.ts');
    const { DialogManagerProvider } = await import('/src/contexts/DialogManagerContext.tsx');
    localStorage.clear(); localStorage.setItem('bauplan_primary_color', '#FAFAFA'); apiClient.setAccessToken('synthetic-token'); apiClient.setOrganizationId('firm-a');
    const host = document.createElement('main'); host.id = 'branding-probe'; host.style.maxWidth = '980px'; host.style.margin = '16px auto'; document.getElementById('root')!.style.display = 'none'; document.body.append(host);
    function Session() {
      const [org, setOrg] = useState('firm-a'); useEffect(() => { const change = () => { apiClient.setOrganizationId('firm-b'); setOrg('firm-b'); }; host.addEventListener('switch-company', change); return () => host.removeEventListener('switch-company', change); }, []);
      return h(AuthContext.Provider, { value: { user: { id: 'synthetic-user', organizationId: org, role: readOnly ? 'USER' : 'ADMIN', status: 'ACTIVE' }, isAuthenticated: true, isLoading: false } }, h(DialogManagerProvider, null, h(Branding, { billingProfile: { supplierName: 'Fremde Alt-Firma', supplierAddress: 'Fremde Alt-Adresse' }, printSettings: { logoDataUrl: 'data:image/png;base64,AAAA' } })));
    }
    createRoot(host).render(h(Session));
  }, { reactUrl, rootUrl, readOnly: mode === 'readOnly' });
  if (mode === 'loadFailure') await expect(page.getByRole('alert')).toBeFocused(); else await expect(page.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveValue('#123456');
  return { state, writes, reads, unexpected, errors, release, detailWrites };
}

for (const width of [900, 320]) test(`company branding confirms colors only and remains readable at ${width}px`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 900 }); const api = await mountBranding(page), color = page.getByRole('textbox', { name: 'Primärfarbe', exact: true });
  await expect(page.getByText('Fremde Alt-Firma', { exact: true })).toHaveCount(0); await expect(page.getByAltText('Vorschau des Firmenlogos', { exact: true })).toBeVisible();
  await color.fill('#FFFFFF'); expect(await page.getByText('Primäre Aktion', { exact: true }).evaluate(element => getComputedStyle(element).color)).toBe('rgb(15, 23, 42)');
  await color.fill('#ABCDEF'); await page.getByRole('button', { name: 'Firmenfarben speichern', exact: true }).click(); await expect.poll(() => api.writes.length).toBe(1);
  expect(api.writes[0]).toEqual({ org: 'firm-a', body: { primaryColor: '#ABCDEF', secondaryColor: '#334155', accentColor: '#0EA5E9' } });
  expect(await page.evaluate(() => localStorage.getItem('bauplan_primary_color'))).toBe('#FAFAFA'); await expect(color).toBeDisabled(); await expect(page.getByRole('button', { name: 'Gespeicherten Firmenauftritt neu laden', exact: true })).toBeDisabled();
  api.release(); await expect(page.getByRole('status')).toContainText('Firmenfarben zentral gespeichert');
  expect(await page.evaluate(() => localStorage.getItem('brandColor_primary'))).toBe('#ABCDEF');
  const contrast = await page.evaluate(async () => { const { getContrastRatio } = await import('/src/services/brandingService.ts'); return getContrastRatio(localStorage.getItem('bauplan_primary_color')!, '#FFFFFF'); }); expect(contrast).toBeGreaterThanOrEqual(4.5);
  expect(api.state['firm-a'].legalName).toContain('Werkstatt Nord'); expect(api.state['firm-a'].logoUrl).toContain('data:image/png'); expect(api.state['firm-b'].primaryColor).toBe('#654321'); expect(api.writes).toHaveLength(1);
  for (const name of ['Firmenfarben speichern', 'Gespeicherten Firmenauftritt neu laden']) expect(await page.getByRole('button', { name, exact: true }).evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true); await page.getByRole('button', { name: 'Firmenfarben speichern', exact: true }).scrollIntoViewIfNeeded();
  await info.attach(`company-branding-${width}`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' }); expect(api.unexpected).toEqual([]); expect(api.errors).toEqual([]);
});

test('company branding reconciles a lost acknowledgement without repeating the write', async ({ page }) => {
  const api = await mountBranding(page, 'lostAck'); await page.getByRole('textbox', { name: 'Primärfarbe', exact: true }).fill('#ABCDEF'); await page.getByRole('button', { name: 'Firmenfarben speichern', exact: true }).click();
  await expect(page.getByRole('alert')).toBeFocused(); await expect(page.getByRole('alert')).toContainText('nicht bestätigt'); await expect(page.getByRole('button', { name: 'Firmenfarben speichern', exact: true })).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem('bauplan_primary_color'))).toBe('#FAFAFA'); page.once('dialog', dialog => dialog.dismiss()); await page.getByRole('button', { name: 'Gespeicherten Firmenauftritt neu laden', exact: true }).click(); expect(api.reads).toHaveLength(1);
  page.once('dialog', dialog => dialog.accept()); await page.getByRole('button', { name: 'Gespeicherten Firmenauftritt neu laden', exact: true }).click(); await expect(page.getByRole('alert')).toHaveCount(0); await expect(page.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveValue('#ABCDEF');
  expect(await page.evaluate(() => localStorage.getItem('brandColor_primary'))).toBe('#ABCDEF'); expect(api.writes).toHaveLength(1); expect(api.errors).toEqual([]); expect(api.unexpected).toEqual([]);
});

test('company branding ignores an old company acknowledgement after switching accounts', async ({ page }) => {
  const api = await mountBranding(page); await page.getByRole('textbox', { name: 'Primärfarbe', exact: true }).fill('#ABCDEF'); await page.getByRole('button', { name: 'Firmenfarben speichern', exact: true }).click(); await expect.poll(() => api.writes.length).toBe(1);
  await page.locator('#branding-probe').evaluate(element => element.dispatchEvent(new Event('switch-company'))); await expect(page.getByText('Andere Firma B GmbH', { exact: true })).toBeVisible(); api.release(); await expect.poll(() => api.state['firm-a'].primaryColor).toBe('#ABCDEF');
  await expect(page.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveValue('#654321'); expect(await page.evaluate(() => localStorage.getItem('bauplan_primary_color'))).toBe('#FAFAFA'); await expect(page.getByRole('status')).toHaveCount(0); expect(api.errors).toEqual([]); expect(api.unexpected).toEqual([]);
});

test('company branding load failure shows no local replacement and supports explicit retry', async ({ page }) => {
  const api = await mountBranding(page, 'loadFailure'); await expect(page.getByText('Fremde Alt-Firma', { exact: true })).toHaveCount(0); await expect(page.getByRole('textbox')).toHaveCount(0); await page.getByRole('button', { name: 'Gespeicherten Firmenauftritt neu laden', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveValue('#123456'); expect(api.reads).toHaveLength(2); expect(api.writes).toHaveLength(0); expect(api.errors).toEqual([]); expect(api.unexpected).toEqual([]);
});

test('company branding team profile is read only', async ({ page }) => {
  const api = await mountBranding(page, 'readOnly'); await expect(page.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toBeDisabled(); await expect(page.getByRole('button', { name: 'Firmenfarben speichern', exact: true })).toHaveCount(0); await expect(page.getByRole('button', { name: 'Firmenprofil bearbeiten', exact: true })).toHaveCount(0); expect(api.writes).toHaveLength(0); expect(api.errors).toEqual([]); expect(api.unexpected).toEqual([]);
});

for (const width of [900, 320]) test(`company profile edits name address and a real logo at ${width}px`, async ({ page }, info) => {
  await page.setViewportSize({ width, height: 900 }); const api = await mountBranding(page), before = { ...api.state['firm-a'] }; await page.getByRole('button', { name: 'Firmenprofil bearbeiten', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Firmenprofil bearbeiten', exact: true }); await expect(dialog.getByLabel('Firmenname auf Belegen', { exact: true })).toHaveValue(before.legalName!);
  await dialog.getByLabel('Firmenname auf Belegen', { exact: true }).fill('Werkstatt Neu GmbH'); await dialog.getByLabel('Straße und Hausnummer', { exact: true }).fill('Neue Werkstraße 9');
  await dialog.locator('[data-dialog-body]').evaluate(element => { element.scrollTop = 0; }); await info.attach(`company-profile-${width}-top`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
  const data = await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = 300; canvas.height = 100; const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 300, 100); ctx.fillStyle = '#0F766E'; ctx.font = 'bold 30px sans-serif'; ctx.fillText('Neues Logo', 20, 60); return canvas.toDataURL('image/png'); });
  await dialog.getByLabel('Neues Firmenlogo auswählen', { exact: true }).setInputFiles({ name: 'Eigenes Logo.png', mimeType: 'image/png', buffer: Buffer.from(data.split(',')[1], 'base64') }); await expect(dialog.getByAltText('Vorschau des neuen Firmenlogos', { exact: true })).toHaveAttribute('src', data);
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true); await dialog.getByAltText('Vorschau des neuen Firmenlogos', { exact: true }).scrollIntoViewIfNeeded(); await info.attach(`company-profile-${width}-logo`, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
  await dialog.getByRole('button', { name: 'Firmenprofil zentral speichern', exact: true }).click(); await expect.poll(() => api.detailWrites.length).toBe(1); await expect(dialog.getByRole('button', { name: 'Abbrechen', exact: true })).toBeDisabled();
  const { createHash } = await import('node:crypto');
  expect(api.detailWrites[0]).toEqual({ org: 'firm-a', body: { changes: { legalName: 'Werkstatt Neu GmbH', street: 'Neue Werkstraße 9', logoUrl: data }, expectedValues: { legalName: before.legalName, street: before.street, logoUrl: 'sha256:' + createHash('sha256').update(before.logoUrl!).digest('hex') } } }); api.release();
  await expect(dialog).toHaveCount(0); await expect(page.getByText('Werkstatt Neu GmbH', { exact: true })).toBeVisible(); expect(api.state['firm-a'].primaryColor).toBe(before.primaryColor); expect(api.state['firm-b'].legalName).toBe('Andere Firma B GmbH'); expect(api.writes).toHaveLength(0); expect(api.errors).toEqual([]); expect(api.unexpected).toEqual([]);
});

test('company profile conflict keeps the draft and requires deliberate reload', async ({ page }) => {
  const api = await mountBranding(page, 'detailsConflict'); await page.getByRole('button', { name: 'Firmenprofil bearbeiten', exact: true }).click(); const dialog = page.getByRole('dialog', { name: 'Firmenprofil bearbeiten', exact: true });
  await dialog.getByLabel('Straße und Hausnummer', { exact: true }).fill('Mein Entwurf 9'); await dialog.getByRole('button', { name: 'Firmenprofil zentral speichern', exact: true }).click(); await expect(dialog.getByRole('alert')).toBeFocused(); await expect(dialog.getByRole('alert')).toContainText('inzwischen bearbeitet'); await expect(dialog.getByRole('button', { name: 'Firmenprofil zentral speichern', exact: true })).toBeDisabled();
  page.once('dialog', prompt => prompt.dismiss()); await dialog.getByRole('button', { name: 'Gespeichertes Firmenprofil neu laden', exact: true }).click(); await expect(dialog.getByLabel('Straße und Hausnummer', { exact: true })).toHaveValue('Mein Entwurf 9');
  page.once('dialog', prompt => prompt.accept()); await dialog.getByRole('button', { name: 'Gespeichertes Firmenprofil neu laden', exact: true }).click(); await expect(dialog.getByLabel('Straße und Hausnummer', { exact: true })).toHaveValue('Montageweg 17 · Werkhalle Nord'); expect(api.detailWrites).toHaveLength(1); expect(api.errors).toEqual([]); expect(api.unexpected).toEqual([]);
});

test('company profile reads a committed unknown result without repeating the patch', async ({ page }) => {
  const api = await mountBranding(page, 'lostAck'); await page.getByRole('button', { name: 'Firmenprofil bearbeiten', exact: true }).click(); const dialog = page.getByRole('dialog', { name: 'Firmenprofil bearbeiten', exact: true }); await dialog.getByLabel('Straße und Hausnummer', { exact: true }).fill('Gespeicherte Straße 9'); await dialog.getByRole('button', { name: 'Firmenprofil zentral speichern', exact: true }).click(); await expect(dialog.getByRole('alert')).toContainText('nicht bestätigt');
  page.once('dialog', prompt => prompt.accept()); await dialog.getByRole('button', { name: 'Gespeichertes Firmenprofil neu laden', exact: true }).click(); await expect(dialog.getByRole('alert')).toHaveCount(0); await expect(dialog.getByLabel('Straße und Hausnummer', { exact: true })).toHaveValue('Gespeicherte Straße 9'); await dialog.getByRole('button', { name: 'Abbrechen', exact: true }).click(); await expect(page.getByText(/Gespeicherte Straße 9/)).toBeVisible(); expect(api.detailWrites).toHaveLength(1); expect(api.errors).toEqual([]); expect(api.unexpected).toEqual([]);
});

test('company profile old acknowledgement cannot update another company', async ({ page }) => {
  const api = await mountBranding(page); await page.getByRole('button', { name: 'Firmenprofil bearbeiten', exact: true }).click(); const dialog = page.getByRole('dialog', { name: 'Firmenprofil bearbeiten', exact: true }); await dialog.getByLabel('Straße und Hausnummer', { exact: true }).fill('Alte Firmenantwort 9'); await dialog.getByRole('button', { name: 'Firmenprofil zentral speichern', exact: true }).click(); await expect.poll(() => api.detailWrites.length).toBe(1);
  await page.locator('#branding-probe').evaluate(element => element.dispatchEvent(new Event('switch-company'))); await expect(dialog).toHaveCount(0); await expect(page.getByText('Andere Firma B GmbH', { exact: true })).toBeVisible(); api.release(); await expect.poll(() => api.state['firm-a'].street).toBe('Alte Firmenantwort 9'); await expect(page.getByText(/Alte Firmenantwort 9/)).toHaveCount(0); expect(api.errors).toEqual([]); expect(api.unexpected).toEqual([]);
});
