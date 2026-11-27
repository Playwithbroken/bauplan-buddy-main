import { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import LoginPage from './LoginPage';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
let mockCentral = true;
const mockSubmit = jest.fn(), mockQuick = jest.fn();
let mockClientToken: string | null = null;
let mockClientFirm: string | null = null;
let mockClientEpoch = 0;
jest.mock('@/utils/env', () => ({ isProduction: () => false, getEnvVar: (key: string) => ({ VITE_USE_API: mockCentral ? 'true' : 'false', VITE_AUTH_MODE: 'supabase', VITE_API_URL: '/api' })[key] }));
jest.mock('@/lib/supabase', () => ({ isSupabaseConfigured: true }));
jest.mock('@/services/apiClient', () => ({ apiClient: {
  setAccessToken: (token: string | null) => { if (mockClientToken !== token) mockClientEpoch++; mockClientToken = token; },
  setOrganizationId: (firm: string | null) => { if (mockClientFirm !== firm) mockClientEpoch++; mockClientFirm = firm; },
  captureIdentity: () => { const epoch = mockClientEpoch; return () => epoch === mockClientEpoch; },
  clearSession: () => { mockClientEpoch++; mockClientToken = null; mockClientFirm = null; },
  setUnauthorizedHandler: jest.fn(),
} }));
jest.mock('@/services/api/organizationProfile.api', () => ({ organizationProfileApi: { synchronize: jest.fn().mockResolvedValue(undefined) }, clearOrganizationPresentation: jest.fn() }));
jest.mock('@/services/supabaseAuthService', () => ({ __esModule: true, default: { getInstance: () => ({
  onAuthStateChange: () => ({ data: { subscription: { unsubscribe: jest.fn() } } }),
  getCurrentUser: jest.fn().mockResolvedValue({ user: null }),
  signIn: jest.fn().mockResolvedValue({ user: { id: 'user-new', email: 'new@example.test', name: 'Neue Person', role: 'MANAGER', user_metadata: { organizationId: 'firm-new' } }, session: { access_token: 'token-new' } }),
}) } }));
jest.mock('@/components/auth/useLoginPageState', () => ({ useLoginPageState: () => ({ showPassword: false, setShowPassword: jest.fn(), isLoading: false, error: null, submitLogin: mockSubmit, quickLogin: mockQuick, demoCredentials: [{ email: 'admin@bauplan.de', password: 'admin123', role: 'Admin' }] }) }));
jest.mock('react-router-dom', () => ({ Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a> }));
beforeEach(() => { mockCentral = true; jest.clearAllMocks(); });
it('has neutral content and no account data, sample appointments or prefilled demo credentials before central login', async () => {
  await act(async () => { render(<LoginPage />); }); expect(screen.getByLabelText('E-Mail')).toHaveValue(''); expect(screen.getByLabelText('Passwort')).toHaveValue('');
  expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
  expect(screen.getByRole('main')).toHaveAttribute('tabindex', '-1');
  expect(screen.getByText('Ihr zentraler Firmenarbeitsplatz')).toBeInTheDocument();
  expect(screen.getByText(/Persönliche Termine und Firmendaten werden erst nach/)).toBeInTheDocument();
  expect(screen.queryByText('Heute auf Ihrer Agenda')).not.toBeInTheDocument(); expect(screen.queryByText(/Südtor|Lieferantenmeeting|Finance Q2/)).not.toBeInTheDocument();
  expect(screen.queryByText('admin@bauplan.de')).not.toBeInTheDocument(); expect(mockSubmit).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Passwort')).toHaveAttribute('autocomplete', 'current-password');
});
it('preserves the separately marked local beta login without fake agenda entries', async () => {
  mockCentral = false; await act(async () => { render(<LoginPage />); }); expect(screen.getByLabelText('E-Mail')).toHaveValue('admin@bauplan.de');
  expect(screen.getByText('Lokale Desktop-Version')).toBeInTheDocument(); expect(screen.queryByText('Heute auf Ihrer Agenda')).not.toBeInTheDocument();
  await act(async () => { fireEvent.change(screen.getByLabelText('E-Mail'), { target: { value: 'eigener@test.de' } }); }); expect(screen.getByLabelText('E-Mail')).toHaveValue('eigener@test.de');
});

it('publishes the new API token and firm before authenticated child effects run', async () => {
  const observed: Array<[string | null, string | null]> = [];
  function Workspace() { useEffect(() => { observed.push([mockClientToken, mockClientFirm]); }, []); return <p>Arbeitsbereich bereit</p>; }
  function LoginHarness() { const auth = useAuth(); return auth.isLoading ? <p>Lädt</p> : auth.isAuthenticated ? <Workspace /> : <button onClick={() => void auth.login('new@example.test', 'synthetic')}>Prüfanmeldung</button>; }
  const oldFetch = global.fetch;
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
  mockClientToken = 'token-old'; mockClientFirm = 'firm-old';
  try {
    render(<AuthProvider><LoginHarness /></AuthProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Prüfanmeldung' }));
    await waitFor(() => expect(screen.getByText('Arbeitsbereich bereit')).toBeInTheDocument());
    expect(observed).toEqual([['token-new', 'firm-new']]);
  } finally { global.fetch = oldFetch; }
});
