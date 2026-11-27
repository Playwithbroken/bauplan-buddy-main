import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FirstLoginSetup } from './FirstLoginSetup';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';

let mockCentral = false;
let mockUser: { id: string; organizationId?: string; role: string } | null = { id: 'user-a', organizationId: 'firm-a', role: 'ADMIN' };
const mockGet = jest.fn(); const mockUpdate = jest.fn(); const mockApply = jest.fn();
const mockStorageGet = jest.fn(); const mockStorageConfirm = jest.fn();
const storageInstallation = { id: 'test-cloud-installation', mode: 'cloud', operator: 'Testbetreiber', region: 'Testregion Deutschland', documents: 'Private Testablage', authentication: 'Test-Anmeldedienst' };
const storageStatus = { configured: true, installation: storageInstallation, confirmation: null, migrationRequired: false };
jest.mock('@/utils/env', () => ({ getEnvVar: () => String(mockCentral) }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser, isAuthenticated: Boolean(mockUser) }) }));
jest.mock('@/services/api/organizationProfile.api', () => ({ organizationProfileApi: { get: (...args: unknown[]) => mockGet(...args), update: (...args: unknown[]) => mockUpdate(...args) }, applyOrganizationProfile: (...args: unknown[]) => mockApply(...args) }));
jest.mock('@/services/api/companyStorage.api', () => ({ companyStorageApi: { get: (...args: unknown[]) => mockStorageGet(...args), confirm: (...args: unknown[]) => mockStorageConfirm(...args) } }));
const profile = { name: 'Firma A GmbH', legalName: 'Firma A GmbH', street: 'Werkstraße 1', postalCode: '12345', city: 'Berlin', countryCode: 'DE', email: 'a@example.test', primaryColor: '#0F766E', secondaryColor: '#334155', accentColor: '#0EA5E9', defaultTaxRate: 19, defaultPaymentTermsDays: 14, defaultDocumentOrientation: 'portrait', logoUrl: '', documentFooter: '', onboardingCompletedAt: null };
const pixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6iQAAAAASUVORK5CYII=';
const surface = () => <DialogManagerProvider><FirstLoginSetup /></DialogManagerProvider>;
const ready = () => screen.findByLabelText('Firmenname einschließlich Rechtsform *');
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Weiter', exact: true }));
const fillCompany = (name = 'Neue Firma GmbH') => { for (const [label, value] of [['Firmenname einschließlich Rechtsform *', name], ['Geschäftliche E-Mail *', 'firma@example.test'], ['Straße und Hausnummer *', 'Neue Straße 8'], ['Postleitzahl *', '54321'], ['Ort *', 'Kassel']]) fireEvent.change(screen.getByLabelText(label), { target: { value } }); const available = screen.getAllByRole('radio').filter(input => !(input as HTMLInputElement).disabled); if (available.length === 1) fireEvent.click(available[0]); };
const review = async () => { await ready(); fillCompany(); next(); next(); next(); await screen.findByRole('region', { name: 'Firmenangaben vor dem Abschluss' }); };
const approve = () => fireEvent.click(screen.getByLabelText('Firmenangaben und Logo bestätigen'));
const finish = () => fireEvent.click(screen.getByRole('button', { name: 'Einrichtung abschließen' }));
const readableImage = () => jest.spyOn(globalThis, 'Image').mockImplementation(() => {
  const image = { onload: null as (() => void) | null, onerror: null as (() => void) | null, naturalWidth: 1, naturalHeight: 1 };
  Object.defineProperty(image, 'src', { set: () => { void Promise.resolve().then(() => image.onload?.()); } });
  return image as unknown as HTMLImageElement;
});
beforeEach(() => {
  localStorage.clear(); window.location.hash = '/operations'; mockCentral = false; mockUser = { id: 'user-a', organizationId: 'firm-a', role: 'ADMIN' };
  mockGet.mockReset().mockResolvedValue(profile); mockUpdate.mockReset().mockImplementation(async patch => ({ ...profile, ...patch })); mockApply.mockReset();
  mockStorageGet.mockReset().mockResolvedValue(storageStatus);
  mockStorageConfirm.mockReset().mockResolvedValue({ ...storageStatus, confirmation: { version: 1, installation: storageInstallation, confirmedAt: '2026-11-27T10:00:00.000Z' } });
});
afterEach(() => jest.restoreAllMocks());

it('requires a deliberate local choice and never offers an unconnected central destination', async () => {
  render(surface()); await ready();
  expect(screen.getByRole('radio', { name: /^Nur auf diesem Gerät/ })).toBeEnabled();
  expect(screen.getByRole('radio', { name: /^Nur auf diesem Gerät/ })).not.toBeChecked();
  expect(screen.getByRole('radio', { name: /^Bauplan-Buddy-Cloud/ })).toBeDisabled();
  expect(screen.getByRole('radio', { name: /^Eigener Firmenserver/ })).toBeDisabled();
  await review(); approve(); finish();
  await waitFor(() => expect(localStorage.getItem('bauplan_first_setup:firm-a')).toBe('complete'));
  expect(JSON.parse(localStorage.getItem('bauplan_first_setup:firm-a:storage')!)).toMatchObject({ version: 1, mode: 'local' });
  expect(localStorage.getItem('bauplan_first_setup:firm-b:storage')).toBeNull();
  expect(mockStorageGet).not.toHaveBeenCalled(); expect(mockStorageConfirm).not.toHaveBeenCalled();
});

it('offers the connected self-hosted installation and discloses the separate login service', async () => {
  mockCentral = true;
  mockStorageGet.mockResolvedValue({ ...storageStatus, installation: { ...storageInstallation, mode: 'self-hosted' } });
  render(surface()); await ready();
  expect(screen.getByRole('radio', { name: /^Eigener Firmenserver/ })).toBeEnabled();
  expect(screen.getByRole('radio', { name: /^Bauplan-Buddy-Cloud/ })).toBeDisabled();
  expect(screen.getByRole('region', { name: 'Speicherort für Ihre Firma' })).toHaveTextContent('Test-Anmeldedienst');
});

it.each([
  { configured: false, installation: null, confirmation: null, migrationRequired: false },
  { ...storageStatus, migrationRequired: true },
])('blocks completion when storage is unavailable or requires a migration', async unavailable => {
  mockCentral = true; mockStorageGet.mockResolvedValue(unavailable);
  render(surface()); await ready(); fillCompany();
  for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Weiter', exact: true })).toBeDisabled();
  expect(screen.getByRole('alert')).toBeInTheDocument();
  expect(mockStorageConfirm).not.toHaveBeenCalled(); expect(mockUpdate).not.toHaveBeenCalled();
});

it('waits for storage acknowledgement and keeps company data unsaved after an uncertain confirmation', async () => {
  mockCentral = true; let reject!: (reason: Error) => void;
  mockStorageConfirm.mockImplementation(() => new Promise((_done, fail) => { reject = fail; }));
  render(surface()); await review(); approve(); finish();
  expect(mockStorageConfirm).toHaveBeenCalledWith(storageInstallation);
  expect(mockUpdate).not.toHaveBeenCalled();
  await act(async () => reject(new Error('connection lost')));
  expect(await screen.findByRole('alert')).toBeInTheDocument();
  expect(mockUpdate).not.toHaveBeenCalled(); expect(localStorage.getItem('bauplan_first_setup:firm-a')).toBeNull();
});

it('ignores storage confirmation returned after switching to a different company', async () => {
  mockCentral = true; let resolve!: (value: unknown) => void;
  mockStorageConfirm.mockImplementation(() => new Promise(done => { resolve = done; }));
  const view = render(surface()); await review(); approve(); finish();
  mockUser = { id: 'user-b', organizationId: 'firm-b', role: 'ADMIN' }; view.rerender(surface()); await ready();
  await act(async () => resolve({ ...storageStatus, confirmation: { version: 1, installation: storageInstallation, confirmedAt: '2026-11-27T10:00:00Z' } }));
  expect(mockUpdate).not.toHaveBeenCalled(); expect(mockApply).not.toHaveBeenCalled();
});

it.each([false, true])('shows the actual storage scope before company input and again at final review (central=%s)', async central => {
  mockCentral = central;
  render(surface());
  await ready();
  const storage = screen.getByRole('region', { name: 'Speicherort für Ihre Firma' });
  expect(storage).toHaveTextContent(central ? 'Testbetreiber' : 'Nur auf diesem Gerät');
  expect(storage).toHaveTextContent(central ? 'Testregion Deutschland' : 'Speicher dieses Browserprofils');
  expect(storage).toHaveTextContent(central ? 'Speicherort der zentralen Datenbank nicht' : 'kein unabhängig gesichertes Dateiarchiv');
  expect(mockUpdate).not.toHaveBeenCalled();
  await review();
  expect(screen.getByRole('region', { name: 'Speicherort für Ihre Firma' })).toHaveTextContent(central ? 'Testbetreiber' : 'Nur auf diesem Gerät');
  expect(screen.getByRole('button', { name: 'Einrichtung abschließen' })).toBeDisabled();
  approve(); finish();
  await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1));
  expect(mockUpdate).toHaveBeenCalledTimes(central ? 1 : 0);
  if (central) expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty('storageMode');
});

it.each([['customers', '/customers'], ['suppliers', '/operations'], ['catalog', '/invoices?tab=catalog']])('opens the chosen %s starter only after the central company save is acknowledged', async (choice, route) => {
  mockCentral = true; let resolve!: (value: unknown) => void;
  mockUpdate.mockImplementation(() => new Promise(done => { resolve = done; }));
  render(surface()); await review();
  fireEvent.change(screen.getByLabelText('Nach der Firmeneinrichtung starten mit'), { target: { value: choice } });
  expect(screen.getByRole('region', { name: 'Freiwillige Starthilfe' })).toBeInTheDocument();
  approve(); finish(); await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1)); expect(window.location.hash).toBe('#/operations');
  expect(screen.getByLabelText('Nach der Firmeneinrichtung starten mit')).toBeDisabled();
  expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty('startWith');
  await act(async () => resolve({ ...profile, ...mockUpdate.mock.calls[0][0] }));
  expect(window.location.hash).toBe('#' + route); expect(mockUpdate).toHaveBeenCalledTimes(1);
});

it('keeps the optional starter selected after failed saving without navigating or completing the company', async () => {
  mockCentral = true; mockUpdate.mockRejectedValue(new Error('offline'));
  render(surface()); await review();
  expect(screen.getByLabelText('Nach der Firmeneinrichtung starten mit')).toHaveValue('later');
  fireEvent.change(screen.getByLabelText('Nach der Firmeneinrichtung starten mit'), { target: { value: 'catalog' } });
  approve(); finish(); await screen.findByRole('alert');
  expect(window.location.hash).toBe('#/operations');
  expect(screen.getByLabelText('Nach der Firmeneinrichtung starten mit')).toHaveValue('catalog');
  expect(localStorage.getItem('bauplan_first_setup:firm-a')).toBeNull();
});

it('keeps manual entry available and links to the real register portal without automatic requests', async () => {
  localStorage.setItem('bauplan_onboarding_completed', 'true'); render(surface()); await ready();
  expect(screen.getByLabelText('Firmenname einschließlich Rechtsform *')).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Weiter', exact: true })).toBeDisabled();
  const link = screen.getByRole('link', { name: 'Offizielles Registerportal öffnen' });
  expect(link).toHaveAttribute('href', 'https://www.handelsregister.de/rp_web/welcome.xhtml'); expect(link).toHaveAttribute('target', '_blank'); expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(screen.getByRole('region', { name: 'Handelsregister oder eigene Angaben' })).toHaveTextContent('keine Daten automatisch');
  expect(mockGet).not.toHaveBeenCalled(); expect(mockUpdate).not.toHaveBeenCalled();
});

it('uses the central company status instead of global or local completion flags', async () => {
  mockCentral = true; localStorage.setItem('bauplan_onboarding_completed', 'true'); localStorage.setItem('bauplan_first_setup:firm-a', 'complete'); render(surface());
  expect(await ready()).toHaveValue('Firma A GmbH'); expect(mockGet).toHaveBeenCalledTimes(1);
});

it('hides setup after a confirmed central completion', async () => {
  mockCentral = true; mockGet.mockResolvedValue({ ...profile, onboardingCompletedAt: '2026-10-27T12:00:00Z' }); render(surface());
  await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1)); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it.each(['MANAGER', 'USER', 'GUEST'])('does not offer administrative setup to %s', role => {
  mockCentral = true; mockUser = { id: 'user-a', organizationId: 'firm-a', role }; render(surface()); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(mockGet).not.toHaveBeenCalled();
});

it('does not load a central profile without an authenticated company identity', () => {
  mockCentral = true; mockUser = { id: 'user-a', role: 'ADMIN' }; const view = render(surface()); expect(mockGet).not.toHaveBeenCalled(); mockUser = null; view.rerender(surface()); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('blocks blank replacement data after loading fails and supports deliberate retry', async () => {
  mockCentral = true; mockGet.mockRejectedValueOnce(new Error('private_provider_data')); render(surface());
  expect(await screen.findByRole('alert')).not.toHaveTextContent('private_provider_data'); expect(screen.queryByLabelText('Firmenname einschließlich Rechtsform *')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Firmendaten erneut laden' })); expect(await ready()).toHaveValue('Firma A GmbH'); expect(mockGet).toHaveBeenCalledTimes(2);
});

it('can dismiss and reopen a load failure without falsely completing setup', async () => {
  mockCentral = true; mockGet.mockRejectedValue(new Error('offline')); render(surface()); await screen.findByRole('alert'); fireEvent.click(screen.getByRole('button', { name: 'Später versuchen' })); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: 'Firmeneinrichtung anzeigen' })); expect(screen.getByRole('dialog')).toBeInTheDocument(); expect(localStorage.getItem('bauplan_first_setup:firm-a')).toBeNull();
});

it('remounts cleanly for another company and ignores the previous company completion', async () => {
  const view = render(surface()); await ready(); fillCompany('Firma A privat'); localStorage.setItem('bauplan_first_setup:firm-a', 'complete');
  mockUser = { id: 'user-b', organizationId: 'firm-b', role: 'ADMIN' }; view.rerender(surface()); expect(await ready()).toHaveValue(''); expect(screen.getByLabelText('Geschäftliche E-Mail *')).toHaveValue(''); expect(screen.queryByText('Firma A privat')).not.toBeInTheDocument();
});

it('ignores a previous company load that resolves after switching companies', async () => {
  mockCentral = true; let resolve!: (value: unknown) => void; mockGet.mockImplementationOnce(() => new Promise(done => { resolve = done; })).mockResolvedValue({ ...profile, name: 'Firma B', legalName: 'Firma B' });
  const view = render(surface()); mockUser = { id: 'user-b', organizationId: 'firm-b', role: 'ADMIN' }; view.rerender(surface()); expect(await ready()).toHaveValue('Firma B'); await act(async () => resolve(profile)); expect(screen.getByLabelText('Firmenname einschließlich Rechtsform *')).toHaveValue('Firma B');
});

it('shows the actual company address before explicit completion and stores only its own local profile', async () => {
  render(surface()); await review(); const summary = screen.getByRole('region', { name: 'Firmenangaben vor dem Abschluss' }); expect(summary).toHaveTextContent('Neue Firma GmbH'); expect(summary).toHaveTextContent('Neue Straße 8'); expect(summary).toHaveTextContent('54321 Kassel'); expect(summary).toHaveTextContent('Kein Logo hinterlegt'); expect(screen.getByRole('button', { name: 'Einrichtung abschließen' })).toBeDisabled();
  approve(); finish(); await waitFor(() => expect(mockApply).toHaveBeenCalledTimes(1)); expect(mockApply).toHaveBeenCalledWith(expect.objectContaining({ name: 'Neue Firma GmbH', legalName: 'Neue Firma GmbH', street: 'Neue Straße 8' }), 'org:firm-a'); expect(localStorage.getItem('bauplan_first_setup:firm-a')).toBe('complete'); expect(localStorage.getItem('bauplan_first_setup:firm-b')).toBeNull(); expect(localStorage.getItem('bauplan_onboarding_completed')).toBeNull(); expect(JSON.parse(localStorage.getItem('bauplan_first_setup:firm-a:profile')!).name).toBe('Neue Firma GmbH'); expect(mockUpdate).not.toHaveBeenCalled();
});

it('keeps central completion pending until the profile update is acknowledged and blocks duplicate saves and closes', async () => {
  mockCentral = true; let resolve!: (value: unknown) => void; mockUpdate.mockImplementation(() => new Promise(done => { resolve = done; })); render(surface()); await review(); approve(); finish(); await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1)); fireEvent.click(screen.getByRole('button', { name: 'Wird gespeichert…' })); expect(mockUpdate).toHaveBeenCalledTimes(1); expect(mockApply).not.toHaveBeenCalled(); expect(localStorage.getItem('bauplan_first_setup:firm-a')).toBeNull(); expect(screen.getByRole('button', { name: 'Später' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Dialog schließen' })).toBeDisabled(); fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(screen.getByRole('dialog')).toBeInTheDocument();
  const patch = mockUpdate.mock.calls[0][0]; expect(patch).toMatchObject({ name: 'Neue Firma GmbH', legalName: 'Neue Firma GmbH', defaultPaymentTermsDays: 14, defaultTaxRate: 19, defaultDocumentOrientation: 'portrait' }); expect(patch).not.toHaveProperty('organizationId'); expect(patch).not.toHaveProperty('reviewed');
  await act(async () => resolve({ ...profile, ...patch })); expect(mockApply).toHaveBeenCalledTimes(1); expect(localStorage.getItem('bauplan_first_setup:firm-a')).toBe('complete'); expect(localStorage.getItem('bauplan_first_setup:firm-a:profile')).toBeNull(); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('retains reviewed company data after an unconfirmed update and never marks it complete locally', async () => {
  mockCentral = true; mockUpdate.mockRejectedValue(new Error('private_database_details')); render(surface()); await review(); approve(); finish(); expect(await screen.findByRole('alert')).toHaveFocus(); expect(screen.getByRole('alert')).not.toHaveTextContent('private_database_details'); expect(screen.getByRole('region', { name: 'Firmenangaben vor dem Abschluss' })).toHaveTextContent('Neue Firma GmbH'); expect(mockApply).not.toHaveBeenCalled(); expect(localStorage.getItem('bauplan_first_setup:firm-a')).toBeNull();
});

it('ignores an acknowledged save after the account was replaced', async () => {
  mockCentral = true; let resolve!: (value: unknown) => void; mockUpdate.mockImplementation(() => new Promise(done => { resolve = done; })); const view = render(surface()); await review(); approve(); finish(); await waitFor(() => expect(mockUpdate).toHaveBeenCalledTimes(1)); mockUser = { id: 'user-b', organizationId: 'firm-b', role: 'ADMIN' }; mockGet.mockResolvedValue({ ...profile, name: 'Firma B', legalName: 'Firma B' }); view.rerender(surface()); expect(await ready()).toHaveValue('Firma B'); await act(async () => resolve(profile)); expect(mockApply).not.toHaveBeenCalled(); expect(localStorage.getItem('bauplan_first_setup:firm-a')).toBeNull(); expect(localStorage.getItem('bauplan_first_setup:firm-b')).toBeNull();
});

it('requires review again after returning to change company details', async () => {
  render(surface()); await review(); approve(); fireEvent.click(screen.getByRole('button', { name: 'Zurück', exact: true })); fireEvent.click(screen.getByRole('button', { name: 'Zurück', exact: true })); fireEvent.click(screen.getByRole('button', { name: 'Zurück', exact: true })); fireEvent.change(screen.getByLabelText('Firmenname einschließlich Rechtsform *'), { target: { value: 'Geprüfte Firma B GmbH' } }); next(); next(); next(); expect(screen.getByLabelText('Firmenangaben und Logo bestätigen')).not.toBeChecked(); expect(screen.getByRole('button', { name: 'Einrichtung abschließen' })).toBeDisabled();
});

it('validates payment days and CI fields before allowing the next step', async () => {
  render(surface()); await ready(); fillCompany(); next(); fireEvent.change(screen.getByLabelText('Standard-Zahlungsziel in Tagen'), { target: { value: '366' } }); expect(screen.getByRole('button', { name: 'Weiter', exact: true })).toBeDisabled(); fireEvent.change(screen.getByLabelText('Standard-Zahlungsziel in Tagen'), { target: { value: '14' } }); next(); fireEvent.change(screen.getByLabelText('Primärfarbe Farbwert'), { target: { value: '#XYZXYZ' } }); expect(screen.getByRole('button', { name: 'Weiter', exact: true })).toBeDisabled(); expect(mockUpdate).not.toHaveBeenCalled();
});

it('decodes a chosen logo and includes it in the actual final review and payload', async () => {
  readableImage(); render(surface()); await ready(); fillCompany(); next(); next(); const file = new File([Uint8Array.from(atob(pixel), value => value.charCodeAt(0))], 'firmenlogo.png', { type: 'image/png' }); fireEvent.change(screen.getByLabelText('Firmenlogo (optional, PNG/JPG bis 1 MB)'), { target: { files: [file] } }); await screen.findByAltText('Vorschau Ihres Firmenlogos'); next(); expect(screen.getByAltText('Firmenlogo vor dem Abschluss')).toHaveAttribute('src', 'data:image/png;base64,' + pixel); approve(); finish(); await waitFor(() => expect(mockApply).toHaveBeenCalledWith(expect.objectContaining({ logoUrl: 'data:image/png;base64,' + pixel }), 'org:firm-a'));
});

it('rejects oversized or unsupported logo files without importing them', async () => {
  render(surface()); await ready(); fillCompany(); next(); next(); const file = new File(['<svg/>'], 'logo.svg', { type: 'image/svg+xml' }); fireEvent.change(screen.getByLabelText('Firmenlogo (optional, PNG/JPG bis 1 MB)'), { target: { files: [file] } }); expect(await screen.findByRole('alert')).toHaveTextContent('PNG/JPG bis 1 MB'); expect(screen.queryByAltText('Vorschau Ihres Firmenlogos')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Firmenlogo (optional, PNG/JPG bis 1 MB)'), { target: { files: [new File([new Uint8Array(1_000_001)], 'large.png', { type: 'image/png' })] } }); expect(screen.getByRole('alert')).toHaveFocus(); expect(mockApply).not.toHaveBeenCalled();
});

it('preserves edits through rejected closure and offers a resume action after deliberate dismissal', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); render(surface()); await ready(); fillCompany(); fireEvent.click(screen.getByRole('button', { name: 'Später' })); expect(confirm).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Firmenname einschließlich Rechtsform *')).toHaveValue('Neue Firma GmbH'); confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Später' })); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: 'Firmeneinrichtung fortsetzen' })); expect(screen.getByLabelText('Firmenname einschließlich Rechtsform *')).toHaveValue('Neue Firma GmbH'); expect(mockUpdate).not.toHaveBeenCalled();
});

it('ignores malformed optional local profile cache instead of importing another company', async () => {
  localStorage.setItem('bauplan_first_setup:firm-a:profile', '{broken'); localStorage.setItem('bauplan_first_setup:firm-b', 'complete'); render(surface()); expect(await ready()).toHaveValue('');
});
