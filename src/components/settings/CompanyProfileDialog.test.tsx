import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CompanyProfileDialog from './CompanyProfileDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { apiClient, ApiError } from '@/services/apiClient';
import { organizationProfileApi, applyOrganizationProfile, type OrganizationProfile } from '@/services/api/organizationProfile.api';
let mockUser = { id: 'user-a', organizationId: 'firm-a', role: 'ADMIN', status: 'ACTIVE' };
jest.mock('@/utils/env', () => ({ getEnvVar: () => '/api' }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser, isAuthenticated: true }) }));
jest.mock('@/services/api/organizationProfile.api', () => ({ organizationProfileApi: { get: jest.fn(), updateDetails: jest.fn() }, applyOrganizationProfile: jest.fn() }));
const profile: OrganizationProfile = { name: 'Werkstatt', legalName: 'Werkstatt GmbH', street: 'Altstraße 1', postalCode: '12345', city: 'Berlin', countryCode: 'DE', email: 'info@example.test', primaryColor: '#123456', secondaryColor: '#334155', accentColor: '#0EA5E9', defaultTaxRate: 19, defaultPaymentTermsDays: 14, defaultDocumentOrientation: 'portrait', logoUrl: '' };
const closed = jest.fn(), saved = jest.fn(), reloaded = jest.fn();
const surface = (open = true) => <DialogManagerProvider><CompanyProfileDialog open={open} onOpenChange={closed} onSaved={saved} onReloaded={reloaded} /></DialogManagerProvider>;
const ready = () => screen.findByDisplayValue('Werkstatt GmbH');
const change = () => fireEvent.change(screen.getByRole('textbox', { name: 'Straße und Hausnummer', exact: true }), { target: { value: 'Neustraße 2' } });
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Firmenprofil zentral speichern', exact: true }));
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); closed.mockReset(); saved.mockReset(); reloaded.mockReset(); jest.mocked(applyOrganizationProfile).mockReset(); mockUser = { id: 'user-a', organizationId: 'firm-a', role: 'ADMIN', status: 'ACTIVE' };
  apiClient.setOrganizationId('firm-a'); apiClient.setAccessToken('token-a');
  jest.mocked(organizationProfileApi.get).mockReset().mockResolvedValue(profile);
  jest.mocked(organizationProfileApi.updateDetails).mockReset().mockImplementation(async input => ({ ...profile, ...input.changes }));
  jest.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => jest.restoreAllMocks());
it('loads fresh company data and sends only touched fields with their original values', async () => {
  render(surface()); await ready(); expect(screen.getByRole('button', { name: 'Firmenprofil zentral speichern' })).toBeDisabled(); change(); save();
  await waitFor(() => expect(saved).toHaveBeenCalledTimes(1));
  expect(organizationProfileApi.updateDetails).toHaveBeenCalledWith({ changes: { street: 'Neustraße 2' }, expectedValues: { street: 'Altstraße 1' } }, 'firm-a'); expect(applyOrganizationProfile).toHaveBeenCalledWith(expect.objectContaining({ street: 'Neustraße 2' }), 'org:firm-a'); expect(closed).toHaveBeenCalledWith(false);
});
it('blocks duplicate writes and closure while saving', async () => {
  let finish!: (profile: OrganizationProfile) => void; jest.mocked(organizationProfileApi.updateDetails).mockImplementation(() => new Promise(resolve => { finish = resolve; })); render(surface()); await ready(); change(); save();
  expect(screen.getByRole('textbox', { name: 'Straße und Hausnummer' })).toBeDisabled(); fireEvent.click(screen.getByRole('button', { name: 'Wird gespeichert…' })); fireEvent.click(screen.getByRole('button', { name: 'Abbrechen', exact: true })); expect(closed).not.toHaveBeenCalled(); expect(organizationProfileApi.updateDetails).toHaveBeenCalledTimes(1); expect(applyOrganizationProfile).not.toHaveBeenCalled();
  await act(async () => finish({ ...profile, street: 'Neustraße 2' })); expect(saved).toHaveBeenCalledTimes(1);
});
it.each([409, 500])('preserves input after an unconfirmed result %s until deliberate reload', async status => {
  jest.mocked(organizationProfileApi.updateDetails).mockRejectedValueOnce(new ApiError('private provider data', status, 'company_profile_details_conflict')); render(surface()); await ready(); change(); save();
  await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); expect(screen.getByRole('alert')).not.toHaveTextContent('private'); expect(screen.getByRole('textbox', { name: 'Straße und Hausnummer' })).toHaveValue('Neustraße 2'); expect(screen.getByRole('button', { name: 'Firmenprofil zentral speichern' })).toBeDisabled();
  jest.mocked(window.confirm).mockReturnValueOnce(false); fireEvent.click(screen.getByRole('button', { name: 'Gespeichertes Firmenprofil neu laden' })); expect(organizationProfileApi.get).toHaveBeenCalledTimes(1);
  jest.mocked(organizationProfileApi.get).mockResolvedValue({ ...profile, street: 'Gespeicherter Stand 3' }); fireEvent.click(screen.getByRole('button', { name: 'Gespeichertes Firmenprofil neu laden' })); await screen.findByDisplayValue('Gespeicherter Stand 3'); expect(organizationProfileApi.updateDetails).toHaveBeenCalledTimes(1); expect(reloaded).toHaveBeenCalledWith(expect.objectContaining({ street: 'Gespeicherter Stand 3' }));
});
it('asks before discarding edits through the shared dialog cancel action', async () => {
  render(surface()); await ready(); change(); jest.mocked(window.confirm).mockReturnValue(false); fireEvent.click(screen.getByRole('button', { name: 'Abbrechen', exact: true })); expect(window.confirm).toHaveBeenCalled(); expect(closed).not.toHaveBeenCalled(); expect(screen.getByRole('textbox', { name: 'Straße und Hausnummer' })).toHaveValue('Neustraße 2');
});
it('does not apply an acknowledgement that contains the wrong changed value', async () => {
  jest.mocked(organizationProfileApi.updateDetails).mockResolvedValue(profile); render(surface()); await ready(); change(); save(); await screen.findByRole('alert'); expect(saved).not.toHaveBeenCalled(); expect(applyOrganizationProfile).not.toHaveBeenCalled();
});
it('ignores a late save after an A B A account change', async () => {
  let finish!: (profile: OrganizationProfile) => void; jest.mocked(organizationProfileApi.updateDetails).mockImplementation(() => new Promise(resolve => { finish = resolve; })); const view = render(surface()); await ready(); change(); save();
  mockUser = { ...mockUser, organizationId: 'firm-b' }; apiClient.setOrganizationId('firm-b'); view.rerender(surface()); await ready(); mockUser = { ...mockUser, organizationId: 'firm-a' }; apiClient.setOrganizationId('firm-a'); view.rerender(surface()); await ready();
  await act(async () => finish({ ...profile, street: 'Neustraße 2' })); expect(saved).not.toHaveBeenCalled(); expect(applyOrganizationProfile).not.toHaveBeenCalled(); expect(screen.getByRole('textbox', { name: 'Straße und Hausnummer' })).toHaveValue('Altstraße 1');
});
it('retains a readable existing logo when a file is corrupt', async () => {
  jest.mocked(organizationProfileApi.get).mockResolvedValue({ ...profile, logoUrl: 'data:image/png;base64,AAAA' });
  jest.spyOn(globalThis, 'Image').mockImplementation(() => { const image = { onload: null as (() => void) | null, onerror: null as (() => void) | null }; Object.defineProperty(image, 'src', { set: () => { void Promise.resolve().then(() => image.onerror?.()); } }); return image as unknown as HTMLImageElement; });
  render(surface()); await ready(); fireEvent.change(screen.getByLabelText('Neues Firmenlogo auswählen'), { target: { files: [new File(['bad'], 'bad.png', { type: 'image/png' })] } });
  await screen.findByText('Das Logo enthält kein lesbares Bild.'); expect(screen.getByAltText('Vorschau des neuen Firmenlogos')).toHaveAttribute('src', 'data:image/png;base64,AAAA'); expect(organizationProfileApi.updateDetails).not.toHaveBeenCalled();
});
it('blocks replacement data on a load failure and allows retry', async () => {
  jest.mocked(organizationProfileApi.get).mockRejectedValueOnce(new Error('private')); render(surface()); await screen.findByRole('alert'); expect(screen.queryByRole('textbox')).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: 'Gespeichertes Firmenprofil neu laden' })); await ready();
});
it.each(['USER', 'GUEST'])('does not open for %s', role => { mockUser.role = role; render(surface()); expect(organizationProfileApi.get).not.toHaveBeenCalled(); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); });
