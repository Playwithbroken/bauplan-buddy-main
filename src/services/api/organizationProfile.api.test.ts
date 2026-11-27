import { apiClient } from '@/services/apiClient';
import { applyOrganizationProfile, clearOrganizationPresentation, organizationProfileApi, type OrganizationProfile } from './organizationProfile.api';
import brandingService from '@/services/brandingService';
import { createHash, webcrypto } from 'node:crypto';
import { TextEncoder } from 'node:util';

jest.mock('@/utils/env', () => ({ getEnvVar: () => '/api' }));
const profile: OrganizationProfile = { name: 'Firma A GmbH', street: 'Werkstraße 1', postalCode: '12345', city: 'Berlin', countryCode: 'DE', email: 'a@example.test', primaryColor: '#123456', secondaryColor: '#334155', accentColor: '#0EA5E9', defaultTaxRate: 19, defaultPaymentTermsDays: 14, defaultDocumentOrientation: 'portrait', documentFooter: '', logoUrl: '' };
beforeEach(() => { localStorage.clear(); apiClient.setAccessToken('token-a'); apiClient.setOrganizationId('firm-a'); });
afterEach(() => jest.restoreAllMocks());

it('clears the active presentation without deleting scoped settings or drafts', () => {
  applyOrganizationProfile(profile, 'org:firm-a');
  const print = JSON.parse(localStorage.getItem('bauplan_beta_print_settings')!); print.letterhead = 'Eigener Briefkopf A'; localStorage.setItem('bauplan_beta_print_settings', JSON.stringify(print));
  const billing = JSON.parse(localStorage.getItem('bauplan_beta_billing_profile')!); billing.paymentNote = 'Nur Firma A'; localStorage.setItem('bauplan_beta_billing_profile', JSON.stringify(billing)); sessionStorage.setItem('kept-draft', 'draft');
  clearOrganizationPresentation(); expect(localStorage.getItem('bauplan_company_name')).toBeNull(); expect(localStorage.getItem('bauplan_beta_billing_profile')).toBeNull(); expect(localStorage.getItem('bauplan_beta_print_settings')).toBeNull(); expect(sessionStorage.getItem('kept-draft')).toBe('draft');
  applyOrganizationProfile(profile, 'org:firm-a'); expect(JSON.parse(localStorage.getItem('bauplan_beta_billing_profile')!).paymentNote).toBe('Nur Firma A'); expect(JSON.parse(localStorage.getItem('bauplan_beta_print_settings')!).letterhead).toBe('Eigener Briefkopf A');
});
it('does not restore a previous company presentation for another account', () => {
  applyOrganizationProfile(profile, 'org:firm-a'); clearOrganizationPresentation(); apiClient.setOrganizationId('firm-b'); applyOrganizationProfile({ ...profile, legalName: 'Firma B GmbH', logoUrl: '' }, 'org:firm-b'); expect(localStorage.getItem('bauplan_company_name')).toBe('Firma B GmbH'); expect(JSON.parse(localStorage.getItem('bauplan_beta_print_settings')!).letterhead).not.toContain('Firma A');
});

it('sends changed company details with original values and no automatic retries', async () => {
  const patch = jest.spyOn(apiClient, 'patch').mockResolvedValue({ data: { ...profile, street: 'New 2' } });
  const input = { changes: { street: 'New 2' }, expectedValues: { street: profile.street! } };
  await organizationProfileApi.updateDetails(input, 'firm-a');
  expect(patch).toHaveBeenCalledWith('/invoices/issuer-profile/details', input, { retries: 0 });
});
it('rejects another source company or invalid detail fields before a write', async () => {
  const patch = jest.spyOn(apiClient, 'patch');
  await expect(organizationProfileApi.updateDetails({ changes: { street: 'New' }, expectedValues: { street: profile.street! } }, 'firm-b')).rejects.toThrow('Firmensitzung');
  await expect(organizationProfileApi.updateDetails({ changes: { street: 'New' }, expectedValues: {} }, 'firm-a')).rejects.toThrow('ungültig'); expect(patch).not.toHaveBeenCalled();
});
it('rejects a late details acknowledgement through an A B A identity change', async () => {
  let finish!: (value: unknown) => void; jest.spyOn(apiClient, 'patch').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = organizationProfileApi.updateDetails({ changes: { street: 'New' }, expectedValues: { street: profile.street! } }, 'firm-a');
  const rejected = expect(pending).rejects.toThrow('Firmensitzung'); apiClient.setOrganizationId('firm-b'); apiClient.setOrganizationId('firm-a'); finish({ data: profile }); await rejected;
});

it('compares a large old logo by hash and sends only one complete image', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(crypto, 'subtle'), encoder = globalThis.TextEncoder;
  Object.defineProperty(crypto, 'subtle', { configurable: true, value: webcrypto.subtle }); globalThis.TextEncoder = TextEncoder;
  try {
    const previous = 'data:image/png;base64,' + 'A'.repeat(1_300_000), next = 'data:image/png;base64,' + 'B'.repeat(1_300_000);
    const patch = jest.spyOn(apiClient, 'patch').mockResolvedValue({ data: { ...profile, logoUrl: next } });
    const input = { changes: { logoUrl: next }, expectedValues: { logoUrl: previous } };
    await organizationProfileApi.updateDetails(input, 'firm-a');
    expect(patch).toHaveBeenCalledWith('/invoices/issuer-profile/details', { changes: { logoUrl: next }, expectedValues: { logoUrl: 'sha256:' + createHash('sha256').update(previous).digest('hex') } }, { retries: 0 });
    expect(JSON.stringify(patch.mock.calls[0][1]).length).toBeLessThan(1_400_000); expect(input.expectedValues.logoUrl).toBe(previous);
  } finally { if (descriptor) Object.defineProperty(crypto, 'subtle', descriptor); else Reflect.deleteProperty(crypto, 'subtle'); globalThis.TextEncoder = encoder; }
});

it('does not write after the account changes while hashing an old logo', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(crypto, 'subtle'), encoder = globalThis.TextEncoder; let finish!: (value: ArrayBuffer) => void;
  Object.defineProperty(crypto, 'subtle', { configurable: true, value: { digest: () => new Promise(resolve => { finish = resolve; }) } }); globalThis.TextEncoder = TextEncoder;
  try {
    const patch = jest.spyOn(apiClient, 'patch');
    const pending = organizationProfileApi.updateDetails({ changes: { logoUrl: '' }, expectedValues: { logoUrl: 'data:image/png;base64,AAAA' } }, 'firm-a');
    const rejected = expect(pending).rejects.toThrow('Firmensitzung'); apiClient.setOrganizationId('firm-b'); finish(new ArrayBuffer(32)); await rejected; expect(patch).not.toHaveBeenCalled();
  } finally { if (descriptor) Object.defineProperty(crypto, 'subtle', descriptor); else Reflect.deleteProperty(crypto, 'subtle'); globalThis.TextEncoder = encoder; }
});

it('loads and updates only the controlled issuer profile endpoint without automatic retries', async () => {
  const get = jest.spyOn(apiClient, 'get').mockResolvedValue({ data: profile });
  const patch = jest.spyOn(apiClient, 'patch').mockResolvedValue({ data: profile });
  expect(await organizationProfileApi.get()).toEqual(profile);
  expect(await organizationProfileApi.update({ name: profile.name })).toEqual(profile);
  expect(get).toHaveBeenCalledWith('/invoices/issuer-profile', { retries: 0, cache: 'no-store' });
  expect(patch).toHaveBeenCalledWith('/invoices/issuer-profile', { name: profile.name }, { retries: 0 });
});

it('rejects a stale read even when the company switches away and back', async () => {
  let finish!: (value: unknown) => void;
  jest.spyOn(apiClient, 'get').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = organizationProfileApi.get();
  const rejected = expect(pending).rejects.toThrow('Firmensitzung hat gewechselt');
  apiClient.setOrganizationId('firm-b'); apiClient.setOrganizationId('firm-a');
  finish({ data: profile }); await rejected;
  expect(localStorage.getItem('bauplan_company_name')).toBeNull();
});

it('prevents a late update from applying after logout', async () => {
  let finish!: (value: unknown) => void;
  jest.spyOn(apiClient, 'patch').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const applied = jest.fn(); const pending = organizationProfileApi.update({ name: 'A' }).then(applied);
  const rejected = expect(pending).rejects.toThrow('Firmensitzung hat gewechselt');
  apiClient.setAccessToken(null); finish({ data: profile }); await rejected;
  expect(applied).not.toHaveBeenCalled();
});

it('keeps unchanged identity setters valid for an in-flight profile read', async () => {
  let finish!: (value: unknown) => void;
  jest.spyOn(apiClient, 'get').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pending = organizationProfileApi.get(); apiClient.setAccessToken('token-a'); apiClient.setOrganizationId('firm-a'); finish(profile);
  expect(await pending).toEqual(profile);
});

it('does not let a late initial synchronization overwrite a newer confirmed company profile', async () => {
  let finish!: (value: unknown) => void;
  jest.spyOn(apiClient, 'get').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  jest.spyOn(apiClient, 'patch').mockResolvedValue({ data: { ...profile, name: 'Neu bestätigt GmbH' } });
  const pending = organizationProfileApi.synchronize();
  const rejected = expect(pending).rejects.toThrow('zwischenzeitlich bearbeitet');
  applyOrganizationProfile(await organizationProfileApi.update({ name: 'Neu bestätigt GmbH' }));
  finish({ data: profile }); await rejected;
  expect(localStorage.getItem('bauplan_company_name')).toBe('Neu bestätigt GmbH');
});

it('separates company letterheads and payment notes and restores the correct company presentation', () => {
  applyOrganizationProfile({ ...profile, street: '', postalCode: '', city: '', email: '' });
  expect(JSON.parse(localStorage.getItem('bauplan_beta_print_settings')!).letterhead).toBe('Firma A GmbH');
  applyOrganizationProfile({ ...profile, website: 'www.firma-a.example.test' });
  expect(JSON.parse(localStorage.getItem('bauplan_beta_print_settings')!).letterhead).toBe('Firma A GmbH\nWerkstraße 1\n12345 Berlin\na@example.test\nwww.firma-a.example.test');
  localStorage.setItem('bauplan_beta_print_settings', JSON.stringify({ letterhead: 'A Firmenbriefkopf', footer: 'A alt', letterheadBackground: { name: 'A Briefpapier' }, orientation: 'landscape' }));
  localStorage.setItem('bauplan_beta_billing_profile', JSON.stringify({ paymentNote: 'A Zahlungsangabe', iban: 'A BANK' }));
  apiClient.setOrganizationId('firm-b');
  applyOrganizationProfile({ ...profile, name: 'Firma B', street: 'B Straße 2', iban: '', bankName: '', logoUrl: '', documentFooter: '' });
  let print = JSON.parse(localStorage.getItem('bauplan_beta_print_settings')!);
  let billing = JSON.parse(localStorage.getItem('bauplan_beta_billing_profile')!);
  expect(print.letterheadBackground).toBeUndefined(); expect(print.letterhead).toBe('Firma B\nB Straße 2\n12345 Berlin\na@example.test'); expect(print.footer).toBe(''); expect(billing.paymentNote).toBeUndefined(); expect(billing.iban).toBe(''); expect(billing.supplierName).toBe('Firma B');
  expect(localStorage.getItem('bauplan_company_name')).toBe('Firma B'); expect(localStorage.getItem('bauplan_company_logo')).toBeNull();
  apiClient.setOrganizationId('firm-a'); applyOrganizationProfile(profile);
  print = JSON.parse(localStorage.getItem('bauplan_beta_print_settings')!); billing = JSON.parse(localStorage.getItem('bauplan_beta_billing_profile')!);
  expect(print.letterhead).toBe('A Firmenbriefkopf'); expect(print.letterheadBackground.name).toBe('A Briefpapier'); expect(print.footer).toBe(''); expect(billing.paymentNote).toBe('A Zahlungsangabe'); expect(billing.iban).toBe('');
});

it('preserves an unassigned legacy presentation without automatically assigning it to a new company', () => {
  localStorage.setItem('bauplan_beta_print_settings', JSON.stringify({ letterhead: 'Alte Firma', letterheadBackground: { name: 'Alt' } }));
  applyOrganizationProfile(profile);
  expect(JSON.parse(localStorage.getItem('bauplan_beta_print_settings')!).letterhead).toBe('Firma A GmbH\nWerkstraße 1\n12345 Berlin\na@example.test');
  expect(JSON.parse(localStorage.getItem('bauplan_organization_presentation:unassigned-legacy')!).print).toContain('Alte Firma');
});

it('applies a controlled local company scope and tolerates malformed optional print cache', () => {
  localStorage.setItem('bauplan_beta_print_settings', '{broken');
  applyOrganizationProfile({ ...profile, name: 'Lokale Firma', logoUrl: 'data:image/png;base64,AAAA' }, 'user:local-a');
  expect(localStorage.getItem('bauplan_organization_profile_owner')).toBe('user:local-a');
  expect(JSON.parse(localStorage.getItem('bauplan_beta_billing_profile')!).supplierPostalAddress).toEqual({ street: 'Werkstraße 1', postalCode: '12345', city: 'Berlin', countryCode: 'DE' });
  expect(localStorage.getItem('bauplan_company_logo')).toBe('data:image/png;base64,AAAA');
});

it('preserves the existing contrast-safe branding policy when a profile is applied', () => {
  applyOrganizationProfile(profile);
  const applied = brandingService.loadBranding();
  expect(applied).toMatchObject({ companyName: 'Firma A GmbH', primaryColor: '#123456', secondaryColor: '#334155' });
  expect(applied.accentColor).toBe(document.documentElement.style.getPropertyValue('--color-accent'));
  expect(brandingService.checkContrast(applied.accentColor, '#ffffff').passes).toBe(true);
});
