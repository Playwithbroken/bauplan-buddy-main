import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CompanyRegistrationPage from './CompanyRegistrationPage';
import PasswordRecoveryPage from './PasswordRecoveryPage';
import PasswordResetPage from './PasswordResetPage';

let mockCentral = false;
let mockConfigured = false;
const mockRegister = jest.fn();
const mockNavigate = jest.fn();
const mockResetEmail = jest.fn();
const mockGetSession = jest.fn();
const mockUpdateUser = jest.fn();
const mockSignOut = jest.fn();
const mockUnsubscribe = jest.fn();
const mockFetch = jest.fn();
jest.mock('@/utils/env', () => ({ getEnvVar: (key: string) => key === 'VITE_USE_API' ? String(mockCentral) : '/api' }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ register: mockRegister }) }));
jest.mock('react-router-dom', () => {
  // Router 7 uses the browser's TextEncoder, which this jsdom lacks.
  Object.assign(globalThis, { TextEncoder: jest.requireActual('node:util').TextEncoder });
  return { ...jest.requireActual('react-router-dom'), useNavigate: () => mockNavigate };
});
jest.mock('@/lib/supabase', () => ({
  get isSupabaseConfigured() { return mockConfigured; },
  supabase: { auth: {
    resetPasswordForEmail: (...args: unknown[]) => mockResetEmail(...args),
    getSession: () => mockGetSession(),
    updateUser: (...args: unknown[]) => mockUpdateUser(...args),
    signOut: () => mockSignOut(),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: mockUnsubscribe } } }),
  } },
}));

const view = (page: React.ReactNode) => render(<MemoryRouter>{page}</MemoryRouter>);
const originalFetch = globalThis.fetch;
const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
beforeEach(() => {
  jest.useRealTimers(); jest.clearAllMocks(); mockCentral = false; mockConfigured = false;
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
  } });
  sessionStorage.clear(); globalThis.fetch = mockFetch;
  mockRegister.mockResolvedValue({ requiresEmailConfirmation: false });
  mockResetEmail.mockResolvedValue({ error: null });
  mockGetSession.mockResolvedValue({ data: { session: { access_token: 'synthetic-session' } }, error: null });
  mockUpdateUser.mockResolvedValue({ error: null }); mockSignOut.mockResolvedValue({ error: null });
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
afterAll(() => {
  globalThis.fetch = originalFetch;
  if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
});

async function fillRegistration() {
  await act(async () => {
    for (const [label, value] of [['Firmenname', 'Testbetrieb'], ['Ihr vollständiger Name', 'Max Tester'], ['Geschäftliche E-Mail', 'synthetic@example.test'], ['Passwort', 'lange-test-passphrase'], ['Passwort bestätigen', 'lange-test-passphrase']]) {
      fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
    }
    const terms = screen.getByRole('checkbox');
    // Also exercises a synthetic DOM/Enter submission despite a disabled control.
    terms.removeAttribute('disabled'); fireEvent.click(terms);
  });
}
const registrationButton = () => screen.getByRole('button', { name: 'Firma und Administratorkonto anlegen' });
const submitRegistration = async () => { await act(async () => { fireEvent.submit(registrationButton().closest('form')!); }); };

it('preserves local registration without a central status request', async () => {
  view(<CompanyRegistrationPage />); await fillRegistration();
  await waitFor(() => expect(registrationButton()).toBeEnabled()); await submitRegistration();
  expect(mockFetch).not.toHaveBeenCalled();
  expect(mockRegister).toHaveBeenCalledWith('synthetic@example.test', 'lange-test-passphrase', 'Testbetrieb', 'Max', 'Tester');
  expect(mockNavigate).toHaveBeenCalledWith('/dashboard');
});

it('preserves the central registration and email-confirmation contract', async () => {
  mockCentral = true; mockRegister.mockResolvedValue({ requiresEmailConfirmation: true });
  mockFetch.mockResolvedValue({ ok: true, json: async () => ({ data: { available: true, termsUrl: 'https://example.test/terms', privacyUrl: 'https://example.test/privacy' } }) });
  view(<CompanyRegistrationPage />);
  await screen.findByRole('link', { name: 'AGB' }); await fillRegistration(); await submitRegistration();
  expect(mockFetch).toHaveBeenCalledWith('/api/auth/registration-status', expect.objectContaining({ cache: 'no-store' }));
  expect(await screen.findByText(/Bitte bestätigen Sie jetzt die E-Mail/)).toBeInTheDocument();
  expect(mockNavigate).not.toHaveBeenCalled();
});

it.each(['pending', 'closed'])('cannot bypass a %s server registration gate by submitting the form', async state => {
  mockCentral = true;
  mockFetch.mockImplementation(() => state === 'pending' ? new Promise(() => undefined) : Promise.resolve({ ok: true, json: async () => ({ data: { available: false } }) }));
  view(<CompanyRegistrationPage />);
  if (state === 'closed') await screen.findByText(/öffentliche Firmenregistrierung ist noch nicht freigeschaltet/);
  await fillRegistration(); await submitRegistration();
  expect(mockRegister).not.toHaveBeenCalled(); expect(mockNavigate).not.toHaveBeenCalled();
});

it('never reports a reset email as sent when the provider is unavailable', async () => {
  view(<PasswordRecoveryPage />);
  fireEvent.change(screen.getByLabelText('E-Mail-Adresse'), { target: { value: 'synthetic@example.test' } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Reset-Link senden' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Reset-Link senden' }));
  expect(await screen.findByText('Die zentrale Passwort-Wiederherstellung ist nicht konfiguriert.')).toBeInTheDocument();
  expect(screen.queryByText('E-Mail versendet!')).not.toBeInTheDocument(); expect(mockResetEmail).not.toHaveBeenCalled();
});

it('uses the configured provider for a reset email', async () => {
  mockConfigured = true; view(<PasswordRecoveryPage />);
  fireEvent.change(screen.getByLabelText('E-Mail-Adresse'), { target: { value: 'synthetic@example.test' } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Reset-Link senden' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Reset-Link senden' }));
  expect(await screen.findByText('E-Mail versendet!')).toBeInTheDocument();
  expect(mockResetEmail).toHaveBeenCalledWith('synthetic@example.test', expect.objectContaining({ redirectTo: expect.any(String) }));
});

it('does not accept an ordinary signed-in session as a recovery token', async () => {
  mockConfigured = true; view(<PasswordResetPage />);
  expect(await screen.findByText('Ungültiger Link')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Passwort speichern' })).not.toBeInTheDocument();
  expect(mockUpdateUser).not.toHaveBeenCalled();
});

it('preserves invitation password setup, clears flow flags and signs out after success', async () => {
  jest.useFakeTimers(); mockConfigured = true; sessionStorage.setItem('bauplan_team_invite_active', 'true');
  const result = view(<PasswordResetPage />);
  await screen.findByLabelText('Neues Passwort');
  fireEvent.change(screen.getByLabelText('Neues Passwort'), { target: { value: 'lange-test-passphrase' } });
  fireEvent.change(screen.getByLabelText('Passwort bestätigen'), { target: { value: 'lange-test-passphrase' } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Passwort speichern' })).toBeEnabled());
  fireEvent.click(screen.getByRole('button', { name: 'Passwort speichern' }));
  expect(await screen.findByText('Passwort erfolgreich geändert!')).toBeInTheDocument();
  expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'lange-test-passphrase' });
  expect(sessionStorage.getItem('bauplan_team_invite_active')).toBeNull(); expect(mockSignOut).toHaveBeenCalled();
  act(() => jest.advanceTimersByTime(3000)); expect(mockNavigate).toHaveBeenCalledWith('/login');
  result.unmount(); expect(mockUnsubscribe).toHaveBeenCalled();
});

it('opens clickable AGB and Datenschutzhinweise previews on onboarding when external URLs are not configured', async () => {
  view(<CompanyRegistrationPage />);
  fireEvent.click(screen.getByRole('button', { name: 'AGB' }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(screen.getByText('Allgemeine Geschäftsbedingungen (AGB)')).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: 'Schließen' })[0]);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Datenschutzhinweise' }));
  expect(screen.getByText('Datenschutzhinweise (DSGVO)')).toBeInTheDocument();
});

it('auto-hides revealed passwords after the 5 second timer', () => {
  jest.useFakeTimers();
  view(<CompanyRegistrationPage />);
  const passwordInput = screen.getByLabelText('Passwort', { exact: true });
  const toggleButtons = screen.getAllByRole('button', { name: 'Passwort anzeigen' });

  expect(passwordInput).toHaveAttribute('type', 'password');
  fireEvent.click(toggleButtons[0]);
  expect(passwordInput).toHaveAttribute('type', 'text');
  expect(screen.getByText('5s')).toBeInTheDocument();

  act(() => { jest.advanceTimersByTime(2000); });
  expect(screen.getByText('3s')).toBeInTheDocument();
  expect(passwordInput).toHaveAttribute('type', 'text');

  act(() => { jest.advanceTimersByTime(3000); });
  expect(passwordInput).toHaveAttribute('type', 'password');
  expect(screen.queryByText('1s')).not.toBeInTheDocument();
});
