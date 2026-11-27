import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import TenantBrandingCard from './TenantBrandingCard';
import type { BillingProfile, PrintSettings } from './printSettingsTypes';
import { apiClient } from '@/services/apiClient';
import brandingService from '@/services/brandingService';
import { organizationProfileApi, applyOrganizationProfile, type OrganizationProfile } from '@/services/api/organizationProfile.api';

let mockCentral = true;
let mockUser: { id: string; organizationId?: string; role: string; status: string } | null;
jest.mock('@/utils/env', () => ({ getEnvVar: (key: string, fallback?: string) => key === 'VITE_USE_API' ? String(mockCentral) : key === 'VITE_API_URL' ? '/api' : fallback }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser, isAuthenticated: Boolean(mockUser), isLoading: false }) }));
jest.mock('@/services/api/organizationProfile.api', () => ({ organizationProfileApi: { get: jest.fn(), update: jest.fn() }, applyOrganizationProfile: jest.fn() }));
const profile: OrganizationProfile = { name: 'Firma A', legalName: 'Zentrale Firma A GmbH', street: 'Werkstraße 1', postalCode: '12345', city: 'Berlin', countryCode: 'DE', logoUrl: '', primaryColor: '#123456', secondaryColor: '#334155', accentColor: '#0EA5E9', defaultTaxRate: 19, defaultPaymentTermsDays: 14, defaultDocumentOrientation: 'portrait' };
const billing = { supplierName: 'Alter fremder Formularname', supplierAddress: 'Alte Adresse' } as BillingProfile;
const print = { logoDataUrl: 'data:image/png;base64,AAAA' } as PrintSettings;
const editor = () => <TenantBrandingCard billingProfile={billing} printSettings={print} />;
const choose = () => fireEvent.change(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true }), { target: { value: '#ABCDEF' } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Firmenfarben speichern', exact: true }));
const reload = () => fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Firmenauftritt neu laden', exact: true }));
beforeEach(() => {
  localStorage.clear(); mockCentral = true; mockUser = { id: 'user-a', organizationId: 'firm-a', role: 'ADMIN', status: 'ACTIVE' };
  apiClient.setAccessToken('token-a'); apiClient.setOrganizationId('firm-a');
  jest.mocked(organizationProfileApi.get).mockReset().mockResolvedValue(profile);
  jest.mocked(organizationProfileApi.update).mockReset().mockImplementation(async patch => ({ ...profile, ...patch }));
  jest.mocked(applyOrganizationProfile).mockReset(); jest.spyOn(brandingService, 'saveBranding').mockImplementation(() => {}); jest.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());

it('loads the authenticated profile and never displays another form company or cached colors', async () => {
  localStorage.setItem('bauplan_primary_color', '#FFFFFF'); render(editor());
  expect(screen.queryByText('Alter fremder Formularname')).not.toBeInTheDocument();
  await screen.findByText('Zentrale Firma A GmbH'); expect(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveValue('#123456');
  expect(screen.getByText(/Werkstraße 1/)).toHaveTextContent('12345 Berlin'); expect(screen.queryByAltText('Vorschau des Firmenlogos')).not.toBeInTheDocument();
  expect(brandingService.saveBranding).not.toHaveBeenCalled(); expect(applyOrganizationProfile).not.toHaveBeenCalled();
});

it('sends only three colors and applies the server profile only after acknowledgement', async () => {
  let finish!: (value: OrganizationProfile) => void;
  jest.mocked(organizationProfileApi.update).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  render(editor()); await screen.findByText('Zentrale Firma A GmbH'); choose(); save();
  expect(organizationProfileApi.update).toHaveBeenCalledWith({ primaryColor: '#ABCDEF', secondaryColor: '#334155', accentColor: '#0EA5E9' });
  expect(brandingService.saveBranding).not.toHaveBeenCalled(); expect(applyOrganizationProfile).not.toHaveBeenCalled();
  expect(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Wird gespeichert…' })); expect(organizationProfileApi.update).toHaveBeenCalledTimes(1);
  await act(async () => finish({ ...profile, primaryColor: '#ABCDEF', legalName: 'Servername nach anderer Bearbeitung' }));
  expect(applyOrganizationProfile).toHaveBeenCalledWith(expect.objectContaining({ legalName: 'Servername nach anderer Bearbeitung', primaryColor: '#ABCDEF' }), 'org:firm-a');
  expect(screen.getByRole('status')).toHaveTextContent('Firmenfarben zentral gespeichert.');
});

it('keeps an unknown write result unchanged until deliberate reconciliation without retry', async () => {
  jest.mocked(organizationProfileApi.update).mockRejectedValueOnce(new Error('private transport failure'));
  render(editor()); await screen.findByText('Zentrale Firma A GmbH'); choose(); save();
  await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); expect(screen.getByRole('alert')).toHaveTextContent('nicht bestätigt');
  expect(screen.getByRole('alert')).not.toHaveTextContent('private'); expect(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveValue('#ABCDEF');
  expect(screen.getByRole('button', { name: 'Firmenfarben speichern', exact: true })).toBeDisabled(); expect(applyOrganizationProfile).not.toHaveBeenCalled(); expect(brandingService.saveBranding).not.toHaveBeenCalled();
  jest.mocked(window.confirm).mockReturnValueOnce(false); reload(); expect(organizationProfileApi.get).toHaveBeenCalledTimes(1);
  jest.mocked(organizationProfileApi.get).mockResolvedValue({ ...profile, primaryColor: '#ABCDEF' }); reload();
  await waitFor(() => expect(applyOrganizationProfile).toHaveBeenCalledWith(expect.objectContaining({ primaryColor: '#ABCDEF' }), 'org:firm-a'));
  expect(organizationProfileApi.update).toHaveBeenCalledTimes(1); expect(screen.getByRole('button', { name: 'Firmenfarben speichern', exact: true })).toBeEnabled();
});

it('rejects an acknowledgement that does not contain the selected colors', async () => {
  jest.mocked(organizationProfileApi.update).mockResolvedValue(profile); render(editor()); await screen.findByText('Zentrale Firma A GmbH'); choose(); save();
  await screen.findByRole('alert'); expect(applyOrganizationProfile).not.toHaveBeenCalled(); expect(screen.queryByText('Firmenfarben zentral gespeichert.')).not.toBeInTheDocument();
});

it('accepts equivalent hex colors regardless of the stored letter case', async () => {
  const lower = { ...profile, secondaryColor: '#abcdef' };
  jest.mocked(organizationProfileApi.get).mockResolvedValue(lower);
  jest.mocked(organizationProfileApi.update).mockImplementation(async patch => ({ ...lower, ...patch, secondaryColor: '#ABCDEF' }));
  render(editor()); await screen.findByText('Zentrale Firma A GmbH'); choose(); save();
  await screen.findByText('Firmenfarben zentral gespeichert.'); expect(applyOrganizationProfile).toHaveBeenCalledTimes(1);
});

it('does not apply a late save to a different company or a remounted A B A editor', async () => {
  let finish!: (value: OrganizationProfile) => void; jest.mocked(organizationProfileApi.update).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = render(editor()); await screen.findByText('Zentrale Firma A GmbH'); choose(); save();
  mockUser = { ...mockUser!, organizationId: 'firm-b' }; apiClient.setOrganizationId('firm-b'); jest.mocked(organizationProfileApi.get).mockResolvedValue({ ...profile, legalName: 'Firma B GmbH' }); view.rerender(editor());
  await screen.findByText('Firma B GmbH'); expect(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveValue('#123456');
  mockUser = { ...mockUser!, organizationId: 'firm-a' }; apiClient.setOrganizationId('firm-a'); jest.mocked(organizationProfileApi.get).mockResolvedValue(profile); view.rerender(editor()); await screen.findByText('Zentrale Firma A GmbH');
  await act(async () => finish({ ...profile, primaryColor: '#ABCDEF' })); expect(applyOrganizationProfile).not.toHaveBeenCalled(); expect(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveValue('#123456'); expect(screen.queryByText('Firmenfarben zentral gespeichert.')).not.toBeInTheDocument();
});

it('ignores a late read after leaving the editor', async () => {
  let finish!: (value: OrganizationProfile) => void; jest.mocked(organizationProfileApi.get).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const view = render(editor()); view.unmount(); await act(async () => finish(profile)); expect(applyOrganizationProfile).not.toHaveBeenCalled();
});

it('checks the current API identity before writing and after a token change', async () => {
  render(editor()); await screen.findByText('Zentrale Firma A GmbH'); choose(); apiClient.setOrganizationId('firm-b'); save();
  await screen.findByRole('alert'); expect(organizationProfileApi.update).not.toHaveBeenCalled();
});

it('rejects a token change after a write even when the mocked transport returns success', async () => {
  let finish!: (value: OrganizationProfile) => void; jest.mocked(organizationProfileApi.update).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  render(editor()); await screen.findByText('Zentrale Firma A GmbH'); choose(); save(); apiClient.setAccessToken('new-session');
  await act(async () => finish({ ...profile, primaryColor: '#ABCDEF' })); expect(applyOrganizationProfile).not.toHaveBeenCalled(); expect(screen.getByRole('alert')).toHaveTextContent('nicht bestätigt');
});

it.each(['failed', 'malformed'])('keeps replacement local data hidden after a %s profile load and permits retry', async mode => {
  if (mode === 'failed') jest.mocked(organizationProfileApi.get).mockRejectedValueOnce(new Error('private provider message'));
  else jest.mocked(organizationProfileApi.get).mockResolvedValueOnce({ name: 'Broken' } as OrganizationProfile);
  render(editor()); await screen.findByRole('alert'); expect(screen.queryByText('Alter fremder Formularname')).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Firmenfarben speichern', exact: true })).not.toBeInTheDocument();
  reload(); await screen.findByText('Zentrale Firma A GmbH'); expect(screen.getByRole('button', { name: 'Firmenfarben speichern', exact: true })).toBeEnabled();
});

it('shows a read-only company profile for team members without write controls', async () => {
  mockUser!.role = 'USER'; render(editor()); await screen.findByText('Zentrale Firma A GmbH'); expect(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toBeDisabled(); expect(screen.queryByRole('button', { name: 'Firmenfarben speichern', exact: true })).not.toBeInTheDocument(); expect(organizationProfileApi.update).not.toHaveBeenCalled();
});

it.each(['GUEST', 'INACTIVE', 'no-company', 'no-user'])('does not read or display company data for %s', mode => {
  if (mode === 'GUEST') mockUser!.role = 'GUEST'; if (mode === 'INACTIVE') mockUser!.status = 'INACTIVE'; if (mode === 'no-company') mockUser!.organizationId = undefined; if (mode === 'no-user') mockUser = null;
  render(editor()); expect(organizationProfileApi.get).not.toHaveBeenCalled(); expect(screen.queryByText('Alter fremder Formularname')).not.toBeInTheDocument(); expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
});

it('keeps local branding explicit and makes no central request', () => {
  mockCentral = false; localStorage.setItem('bauplan_primary_color', '#654321'); render(editor()); expect(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveValue('#654321'); choose(); save();
  expect(brandingService.saveBranding).toHaveBeenCalledWith(expect.objectContaining({ companyName: billing.supplierName, companyLogo: print.logoDataUrl, primaryColor: '#ABCDEF' })); expect(organizationProfileApi.get).not.toHaveBeenCalled(); expect(organizationProfileApi.update).not.toHaveBeenCalled(); expect(screen.getByRole('status')).toHaveTextContent('auf diesem Gerät');
});

it('blocks incomplete colors and keeps bright color samples readable', async () => {
  render(editor()); await screen.findByText('Zentrale Firma A GmbH'); fireEvent.change(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true }), { target: { value: '#12' } });
  expect(screen.getByRole('button', { name: 'Firmenfarben speichern', exact: true })).toBeDisabled(); expect(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveAttribute('aria-invalid', 'true');
  fireEvent.change(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true }), { target: { value: '#FFFFFF' } }); expect(screen.getByText('Primäre Aktion')).toHaveStyle({ backgroundColor: '#FFFFFF', color: '#0F172A' });
});

it('asks before replacing unsaved colors when opening company details', async () => {
  render(editor()); await screen.findByText('Zentrale Firma A GmbH'); choose(); jest.mocked(window.confirm).mockReturnValue(false);
  fireEvent.click(screen.getByRole('button', { name: 'Firmenprofil bearbeiten', exact: true }));
  expect(window.confirm).toHaveBeenCalled(); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(screen.getByRole('textbox', { name: 'Primärfarbe', exact: true })).toHaveValue('#ABCDEF'); expect(organizationProfileApi.get).toHaveBeenCalledTimes(1);
});
