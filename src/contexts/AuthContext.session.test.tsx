import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import { useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/services/apiClient';
import { clearOrganizationPresentation } from '@/services/api/organizationProfile.api';
import { AUTH_SESSION_BOUNDARY_KEY, acceptAuthSession, blockAuthSession, readAuthSessionBoundary } from '@/domain/authSessionBoundary';
jest.mock('@/utils/env', () => ({ getEnvVar: (key: string, fallback?: string) => ({ VITE_USE_API: 'true', VITE_AUTH_MODE: 'api', VITE_API_URL: '/api' })[key] ?? fallback, isProduction: () => false }));
let mockSupabase = false;
type ProviderUpdate = { access_token?: string; user?: { id: string; app_metadata?: Record<string, unknown> } } | null;
const mockAuthListeners = new Set<(event: string, session: ProviderUpdate) => void>();
const mockProvider = { onAuthStateChange: (callback: (event: string, session: ProviderUpdate) => void) => { mockAuthListeners.add(callback); return { data: { subscription: { unsubscribe: () => mockAuthListeners.delete(callback) } } }; }, signOut: jest.fn(), getCurrentUser: jest.fn(), getSession: jest.fn() };
jest.mock('@/services/supabaseAuthService', () => ({ __esModule: true, default: { getInstance: () => mockProvider } }));
jest.mock('@/lib/supabase', () => ({ get isSupabaseConfigured() { return mockSupabase; } }));
jest.mock('@/services/api/organizationProfile.api', () => ({ organizationProfileApi: { synchronize: jest.fn().mockResolvedValue(undefined) }, clearOrganizationPresentation: jest.fn() }));
const user = { id: 'user-a', organizationId: 'firm-a', email: 'a@example.test', role: 'ADMIN', status: 'ACTIVE', permissions: [] };
const json = (data: unknown) => ({ ok: true, headers: { get: () => 'application/json' }, json: async () => data }) as unknown as Response;
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };
const original = globalThis.fetch; let mockFetch: jest.Mock;
beforeEach(() => { mockSupabase = false; mockProvider.signOut.mockReset().mockResolvedValue({ error: null }); mockProvider.getCurrentUser.mockReset().mockResolvedValue({ user: { ...user, name: 'Person A', user_metadata: { organizationId: 'firm-a' } } }); mockProvider.getSession.mockReset().mockResolvedValue({ session: { access_token: 'provider-token-a' } }); localStorage.clear(); sessionStorage.clear(); localStorage.setItem('bauplan_organization_profile_owner', 'org:firm-a'); apiClient.clearSession(); jest.mocked(clearOrganizationPresentation).mockClear(); mockFetch = jest.fn(async (url: string) => json(url.endsWith('/auth/me') ? user : {})); globalThis.fetch = mockFetch; jest.spyOn(console, 'warn').mockImplementation(() => {}); jest.spyOn(console, 'error').mockImplementation(() => {}); });
afterEach(() => { globalThis.fetch = original; jest.restoreAllMocks(); });
const mount = () => renderHook(() => useAuth(), { wrapper: AuthProvider });
const providerUpdate = (overrides: Partial<NonNullable<ProviderUpdate>> = {}): ProviderUpdate => ({ access_token: 'refreshed-provider-token-a', user: { id: user.id, app_metadata: { organization_id: user.organizationId, role: user.role } }, ...overrides });
const notifyProvider = (session: ProviderUpdate) => mockAuthListeners.forEach(listener => listener('TOKEN_REFRESHED', session));
it('uses refreshed provider credentials without remounting an unsaved form or query workspace', async () => {
  mockSupabase = true;
  let auth!: ReturnType<typeof useAuth>, workspace!: ReturnType<typeof useQueryClient>;
  function Editing() { auth = useAuth(); workspace = useQueryClient(); return <input aria-label="Angebotstext" defaultValue="" />; }
  render(<AuthProvider><Editing /></AuthProvider>);
  await waitFor(() => expect(auth.user?.id).toBe(user.id));
  const input = screen.getByLabelText('Angebotstext'), previous = workspace;
  fireEvent.change(input, { target: { value: 'Ungespeicherte Leistungsbeschreibung' } });
  previous.setQueryData(['own-quote'], 'Eigener Stand'); const calls = mockProvider.getSession.mock.calls.length;
  act(() => notifyProvider(providerUpdate()));
  expect(auth.accessToken).toBe('refreshed-provider-token-a');
  expect(screen.getByLabelText('Angebotstext')).toBe(input); expect(input).toHaveValue('Ungespeicherte Leistungsbeschreibung');
  expect(workspace).toBe(previous); expect(workspace.getQueryData(['own-quote'])).toBe('Eigener Stand');
  expect(mockProvider.getSession).toHaveBeenCalledTimes(calls);
  await apiClient.get('/own-data', { retries: 0 });
  expect(mockFetch).toHaveBeenLastCalledWith('/api/own-data', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer refreshed-provider-token-a' }) }));
  act(() => notifyProvider(providerUpdate({ access_token: 'second-refreshed-provider-token-a' })));
  expect(auth.accessToken).toBe('second-refreshed-provider-token-a');
});
it.each([
  { user: { id: 'user-b', app_metadata: { organization_id: 'firm-a', role: 'ADMIN' } } },
  { user: { id: 'user-a', app_metadata: { organization_id: 'firm-b', role: 'ADMIN' } } },
  { user: { id: 'user-a', app_metadata: { organization_id: 'firm-a', role: 'USER' } } },
  { access_token: ' ' }, { user: undefined },
])('does not adopt a provider renewal with changed or missing account data: %j', async update => {
  mockSupabase = true; const { result } = mount(); await waitFor(() => expect(result.current.user?.id).toBe(user.id));
  const requests = mockFetch.mock.calls.length;
  act(() => notifyProvider(providerUpdate(update)));
  expect(result.current.accessToken).toBe('provider-token-a'); expect(result.current.user?.organizationId).toBe('firm-a');
  expect(mockFetch).toHaveBeenCalledTimes(requests);
});
it('does not reopen a signed-out account from a late provider renewal', async () => {
  mockSupabase = true; const { result } = mount(); await waitFor(() => expect(result.current.user?.id).toBe(user.id));
  const oldListeners = [...mockAuthListeners];
  await act(async () => result.current.logout());
  act(() => { oldListeners.forEach(listener => listener('TOKEN_REFRESHED', providerUpdate())); notifyProvider(providerUpdate()); });
  expect(result.current.user).toBeNull(); expect(result.current.accessToken).toBeNull(); expect(apiClient.getOrganizationId()).toBeNull();
});
it('rejects a provider renewal after a peer revision changes before its event arrives', async () => {
  mockSupabase = true; const { result } = mount(); await waitFor(() => expect(result.current.user?.id).toBe(user.id));
  blockAuthSession(); acceptAuthSession(readAuthSessionBoundary());
  act(() => notifyProvider(providerUpdate()));
  expect(result.current.accessToken).toBe('provider-token-a');
});
it.each(['user', 'session'])('retires an initial provider %s check after the visible restore budget', async stage => {
  mockSupabase = true; const pending = deferred<unknown>();
  if (stage === 'user') mockProvider.getCurrentUser.mockReturnValue(pending.promise);
  else mockProvider.getSession.mockReturnValue(pending.promise);
  jest.useFakeTimers();
  try {
    const { result } = mount();
    await act(async () => { await jest.advanceTimersByTimeAsync(2500); });
    expect(result.current.isLoading).toBe(false); expect(result.current.user).toBeNull();
    await act(async () => { pending.resolve(stage === 'user' ? { user: { ...user, name: 'Person A', user_metadata: { organizationId: 'firm-a' } } } : { session: { access_token: 'late-provider-token-a' } }); });
    expect(result.current.user).toBeNull(); expect(apiClient.getOrganizationId()).toBeNull();
    expect(mockFetch.mock.calls.some(([url]) => url.endsWith('/auth/session'))).toBe(false);
    expect(result.current.sessionNotice).toContain('nicht rechtzeitig');
  } finally { jest.useRealTimers(); }
});
it('retires an initial API check without deleting an unsent draft', async () => {
  const pending = deferred<Response>(); mockFetch.mockReturnValue(pending.promise); localStorage.setItem('own-draft', 'preserved');
  jest.useFakeTimers();
  try {
    const { result } = mount();
    await act(async () => { await jest.advanceTimersByTimeAsync(2500); });
    expect(result.current.isLoading).toBe(false);
    await act(async () => pending.resolve(json(user)));
    expect(result.current.user).toBeNull(); expect(apiClient.getOrganizationId()).toBeNull();
    expect(localStorage.getItem('own-draft')).toBe('preserved');
  } finally { jest.useRealTimers(); }
});
it('keeps explicit login busy when an older initial check finishes', async () => {
  const me = deferred<Response>(), login = deferred<Response>();
  mockFetch.mockImplementation((url: string) => url.endsWith('/auth/me') ? me.promise : login.promise);
  const { result } = mount(); let signingIn!: Promise<void>;
  act(() => { signingIn = result.current.login('b@example.test', 'synthetic'); });
  await act(async () => me.resolve(json(user)));
  expect(result.current.isLoading).toBe(true); expect(result.current.user).toBeNull();
  await act(async () => { login.resolve(json({ user: { ...user, id: 'user-b', organizationId: 'firm-b' }, accessToken: 'token-b' })); await signingIn; });
  expect(result.current.isLoading).toBe(false); expect(result.current.user?.organizationId).toBe('firm-b');
});
it('retains the signed-out login form during a failed attempt without retaining an authenticated workspace', async () => {
  blockAuthSession(); const request = deferred<Response>(); mockFetch.mockReturnValue(request.promise);
  function LoginForm() {
    const auth = useAuth();
    return <><label>E-Mail pruefen<input defaultValue="" /></label><button disabled={auth.isLoading} onClick={() => void auth.login('retry@example.test', 'synthetic').catch(() => undefined)}>Anmeldung pruefen</button><p role="alert">{auth.loginError}</p></>;
  }
  render(<AuthProvider><LoginForm /></AuthProvider>);
  const button = screen.getByRole('button', { name: 'Anmeldung pruefen' }); await waitFor(() => expect(button).toBeEnabled());
  const input = screen.getByLabelText('E-Mail pruefen'); fireEvent.change(input, { target: { value: 'retry@example.test' } });
  fireEvent.click(button); expect(screen.getByLabelText('E-Mail pruefen')).toBe(input); expect(input).toHaveValue('retry@example.test');
  await act(async () => request.resolve({ ...json({ error: { message: 'Verbindung unterbrochen' } }), ok: false, status: 503 } as Response));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Verbindung unterbrochen'));
  expect(screen.getByLabelText('E-Mail pruefen')).toBe(input); expect(input).toHaveValue('retry@example.test'); expect(button).toBeEnabled();
});
it('clears identity immediately and keeps login blocked while remote logout is pending', async () => {
  const remote = deferred<Response>(); mockFetch.mockImplementation(async url => url.endsWith('/auth/logout') ? remote.promise : json(user));
  const { result } = mount(); await waitFor(() => expect(result.current.user?.id).toBe('user-a')); let pending!: Promise<void>;
  act(() => { pending = result.current.logout(); }); expect(apiClient.getOrganizationId()).toBeNull(); await waitFor(() => expect(result.current.user).toBeNull()); expect(result.current.isLoading).toBe(true); expect(clearOrganizationPresentation).toHaveBeenCalledTimes(1);
  await expect(result.current.login('b@example.test', 'password')).rejects.toThrow('Abmeldung'); expect(mockFetch.mock.calls.some(([url]) => url.endsWith('/auth/login'))).toBe(false);
  await act(async () => { remote.resolve(json({})); await pending; }); expect(result.current.isLoading).toBe(false); expect(result.current.user).toBeNull();
});
it('does not let an old initial session check restore a logged-out user', async () => {
  const me = deferred<Response>(); mockFetch.mockImplementation(async url => url.endsWith('/auth/me') ? me.promise : json({})); const { result } = mount();
  await act(async () => result.current.logout()); await act(async () => { me.resolve(json(user)); }); expect(result.current.user).toBeNull(); expect(apiClient.getOrganizationId()).toBeNull();
});
it('does not accept a refresh response after logout', async () => {
  const refresh = deferred<Response>(); mockFetch.mockImplementation(async url => url.endsWith('/auth/refresh') ? refresh.promise : json(url.endsWith('/auth/me') ? user : {})); const { result } = mount(); await waitFor(() => expect(result.current.user?.id).toBe('user-a'));
  let pending!: Promise<boolean>; act(() => { pending = result.current.refreshToken(); }); await act(async () => result.current.logout()); await act(async () => { refresh.resolve(json({ accessToken: 'old-a-token' })); expect(await pending).toBe(false); }); expect(result.current.accessToken).toBeNull(); expect(result.current.user).toBeNull();
});
it('keeps the new account when an old refresh finishes later', async () => {
  const refresh = deferred<Response>(); const other = { ...user, id: 'user-b', organizationId: 'firm-b' };
  mockFetch.mockImplementation(async url => url.endsWith('/auth/refresh') ? refresh.promise : json(url.endsWith('/auth/login') ? { user: other, accessToken: 'token-b' } : user)); const { result } = mount(); await waitFor(() => expect(result.current.user?.id).toBe('user-a'));
  let pending!: Promise<boolean>; act(() => { pending = result.current.refreshToken(); }); await act(async () => result.current.login('b@example.test', 'password'));
  await act(async () => { refresh.resolve(json({ accessToken: 'old-a-token' })); expect(await pending).toBe(false); }); expect(result.current.user?.id).toBe('user-b'); expect(result.current.accessToken).toBe('token-b'); expect(apiClient.getOrganizationId()).toBe('firm-b');
});
it('accepts a valid refresh for the unchanged account', async () => {
  mockFetch.mockImplementation(async url => json(url.endsWith('/auth/refresh') ? { accessToken: 'fresh-a' } : user)); const { result } = mount(); await waitFor(() => expect(result.current.user?.id).toBe('user-a')); await act(async () => { expect(await result.current.refreshToken()).toBe(true); }); expect(result.current.accessToken).toBe('fresh-a'); expect(apiClient.getOrganizationId()).toBe('firm-a');
});
it('does not let a late login publish a user after logout', async () => {
  const login = deferred<Response>(); mockFetch.mockImplementation(async url => url.endsWith('/auth/login') ? login.promise : json(url.endsWith('/auth/me') ? user : {})); const { result } = mount(); await waitFor(() => expect(result.current.user?.id).toBe('user-a'));
  let pending!: Promise<void>; act(() => { pending = result.current.login('a@example.test', 'password'); }); const rejected = expect(pending).rejects.toThrow(); await act(async () => result.current.logout()); await act(async () => { login.resolve(json({ user, accessToken: 'late-token' })); await rejected; }); expect(result.current.user).toBeNull(); expect(apiClient.getOrganizationId()).toBeNull();
});

it('retains the current query workspace during a valid token refresh', async () => {
  mockFetch.mockImplementation(async url => json(url.endsWith('/auth/refresh') ? { accessToken: 'fresh-a' } : user));
  const { result } = renderHook(() => ({ auth: useAuth(), client: useQueryClient() }), { wrapper: AuthProvider });
  await waitFor(() => expect(result.current.auth.user?.id).toBe('user-a'));
  const previous = result.current.client; previous.setQueryData(['own-quote'], 'Eigener Stand');
  await act(async () => { expect(await result.current.auth.refreshToken()).toBe(true); });
  expect(result.current.client).toBe(previous); expect(result.current.client.getQueryData(['own-quote'])).toBe('Eigener Stand');
});

it('starts a new query workspace even when login returns the same employee and company', async () => {
  mockFetch.mockImplementation(async url => json(url.endsWith('/auth/login') ? { user, accessToken: 'new-login-token' } : user));
  const { result } = renderHook(() => ({ auth: useAuth(), client: useQueryClient() }), { wrapper: AuthProvider });
  await waitFor(() => expect(result.current.auth.user?.id).toBe('user-a'));
  const previous = result.current.client; previous.setQueryData(['old-quote'], 'Voriger Stand');
  await act(async () => result.current.auth.login('a@example.test', 'password'));
  expect(result.current.auth.user?.id).toBe('user-a'); expect(result.current.client).not.toBe(previous); expect(result.current.client.getQueryData(['old-quote'])).toBeUndefined();
  await waitFor(() => expect(previous.getQueryCache().getAll()).toHaveLength(0));
});

it.each(['http', 'network'])('stays logged out after remount when the server logout fails with %s', async failure => {
  mockFetch.mockImplementation(async url => {
    if (url.endsWith('/auth/logout')) { if (failure === 'network') throw new Error('offline'); return { ...json({}), ok: false, status: 503 }; }
    return json(user);
  });
  const first = mount(); await waitFor(() => expect(first.result.current.user?.id).toBe('user-a'));
  await act(async () => first.result.current.logout()); expect(first.result.current.sessionNotice).toContain('nicht bestätigt'); expect(first.result.current.isLoading).toBe(false);
  expect(readAuthSessionBoundary().blocked).toBe(true); first.unmount(); mockFetch.mockClear(); const reloaded = mount();
  await waitFor(() => expect(reloaded.result.current.isLoading).toBe(false)); expect(reloaded.result.current.user).toBeNull(); expect(mockFetch).not.toHaveBeenCalled();
});

it('allows only a successful explicit login to reopen a logged-out session', async () => {
  blockAuthSession(); const other = { ...user, id: 'user-b', organizationId: 'firm-b' };
  mockFetch.mockImplementation(async url => json(url.endsWith('/auth/login') ? { user: other, accessToken: 'new-token-b' } : user));
  const { result } = mount(); await waitFor(() => expect(result.current.isLoading).toBe(false)); expect(result.current.user).toBeNull();
  await act(async () => result.current.login('b@example.test', 'password')); expect(result.current.user?.id).toBe('user-b'); expect(readAuthSessionBoundary().blocked).toBe(false); expect(result.current.sessionNotice).toBeNull();
});

it('preserves logout and a visible error after rejected credentials', async () => {
  blockAuthSession(); mockFetch.mockResolvedValue({ ...json({ error: { message: 'Zugangsdaten ungültig' } }), ok: false, status: 401 });
  const { result } = mount(); await waitFor(() => expect(result.current.isLoading).toBe(false));
  await act(async () => { await expect(result.current.login('a@example.test', 'wrong')).rejects.toThrow('Zugangsdaten'); });
  expect(result.current.user).toBeNull(); expect(result.current.loginError).toBe('Zugangsdaten ungültig'); expect(result.current.isLoading).toBe(false); expect(readAuthSessionBoundary().blocked).toBe(true);
});

it('does not restore an old session after a logout/login revision changed without a delivered event', async () => {
  const pending = deferred<Response>(); mockFetch.mockReturnValue(pending.promise); const { result } = mount();
  blockAuthSession(); acceptAuthSession(readAuthSessionBoundary());
  await act(async () => { pending.resolve(json(user)); }); expect(result.current.user).toBeNull(); expect(apiClient.getOrganizationId()).toBeNull();
});

it('clears an active workspace when another window changes the auth boundary', async () => {
  const { result } = mount(); await waitFor(() => expect(result.current.user?.id).toBe('user-a'));
  act(() => { blockAuthSession(); window.dispatchEvent(new StorageEvent('storage', { key: AUTH_SESSION_BOUNDARY_KEY })); });
  expect(result.current.user).toBeNull(); expect(apiClient.getOrganizationId()).toBeNull(); expect(result.current.sessionNotice).toContain('anderen Fenster');
});

it.each(['logout', 'login', 'body'])('releases the UI when an API %s request never finishes', async operation => {
  const { result } = mount(); await waitFor(() => expect(result.current.user?.id).toBe('user-a')); jest.useFakeTimers();
  try {
    const pending = deferred<Response>();
    mockFetch.mockImplementation(async url => url.endsWith(`/auth/${operation === 'logout' ? 'logout' : 'login'}`) ? operation === 'body' ? { ...json({}), json: () => new Promise(() => {}) } : pending.promise : json(user));
    let request!: Promise<unknown>;
    act(() => { request = operation === 'logout' ? result.current.logout() : result.current.login('a@example.test', 'password'); });
    const done = operation === 'logout' ? request : expect(request).rejects.toThrow('Anmeldedienst');
    await act(async () => { await jest.advanceTimersByTimeAsync(10000); await done; });
    expect(result.current.isLoading).toBe(false); expect(result.current.user).toBeNull();
    const options = mockFetch.mock.calls.find(([url]) => url.endsWith(`/auth/${operation === 'logout' ? 'logout' : 'login'}`))?.[1]; expect(options.signal.aborted).toBe(true); expect(options.cache).toBe('no-store');
    await act(async () => { pending.resolve(json({ user, accessToken: 'too-late' })); }); expect(result.current.user).toBeNull();
  } finally { jest.useRealTimers(); }
});

it('checks a provider logout error and prevents its stored session from returning', async () => {
  mockSupabase = true; mockProvider.signOut.mockResolvedValue({ error: new Error('provider offline') }); const first = mount(); await waitFor(() => expect(first.result.current.user?.id).toBe('user-a'));
  await act(async () => first.result.current.logout()); expect(first.result.current.sessionNotice).toContain('nicht bestätigt'); first.unmount(); mockProvider.getCurrentUser.mockClear();
  const next = mount(); await waitFor(() => expect(next.result.current.isLoading).toBe(false)); expect(next.result.current.user).toBeNull(); expect(mockProvider.getCurrentUser).not.toHaveBeenCalled();
});
it.each([
  { ...user, status: 'SUSPENDED' },
  { ...user, organizationId: '' },
  { ...user, role: 'UNKNOWN' },
])('does not restore an inactive or malformed API account: %j', async invalid => {
  mockFetch.mockResolvedValue(json(invalid)); const { result } = mount(); await waitFor(() => expect(result.current.isLoading).toBe(false)); expect(result.current.user).toBeNull(); expect(apiClient.getOrganizationId()).toBeNull();
});
