import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  ReactNode,
} from "react";
import { getEnvVar, isProduction } from "@/utils/env";
import { apiClient } from "@/services/apiClient";
import SupabaseAuthService, {
  type SupabaseAuthUser,
} from "@/services/supabaseAuthService";
import { isSupabaseConfigured } from "@/lib/supabase";
import { isDesktopRuntime } from "@/utils/runtime";
import { canUseOfflineAuthentication, resolveTrustedApplicationRole, resolveTrustedOrganizationId } from "@/domain/authSecurity";
import { organizationProfileApi, clearOrganizationPresentation } from "@/services/api/organizationProfile.api";
import { AccountWorkspace } from './AccountWorkspace';
import { AUTH_SESSION_BOUNDARY_KEY, acceptAuthSession, blockAuthSession, isAuthSessionBoundaryCurrent, readAuthSessionBoundary } from '@/domain/authSessionBoundary';

async function requestAuth(url: string, options: RequestInit = {}, readJson = true) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      (async () => {
        const response = await fetch(url, { ...options, cache: 'no-store', signal: controller.signal });
        const data = readJson ? await response.json().catch(() => null) : null;
        return { ok: response.ok, status: response.status, contentType: response.headers?.get('content-type') ?? '', data };
      })(),
      new Promise<never>((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Error('Der Anmeldedienst antwortet nicht. Bitte die Verbindung prüfen und erneut versuchen.')); }, 10000); }),
    ]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}

export interface User {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: "ADMIN" | "MANAGER" | "USER" | "GUEST";
  permissions?: string[]; // e.g., ["project:create", "invoice:view"]
  name?: string;
  lastLogin?: Date;
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED" | "DELETED";
  organizationId?: string;
}

function isActiveFirmUser(value: unknown): value is User {
  if (!value || typeof value !== 'object') return false;
  const user = value as Partial<User>;
  return typeof user.id === 'string' && Boolean(user.id.trim()) &&
    typeof user.organizationId === 'string' && Boolean(user.organizationId.trim()) &&
    typeof user.email === 'string' && user.status === 'ACTIVE' &&
    typeof user.role === 'string' && ['ADMIN', 'MANAGER', 'USER', 'GUEST'].includes(user.role) &&
    (user.permissions === undefined || Array.isArray(user.permissions) && user.permissions.every(permission => typeof permission === 'string'));
}

export interface AuthContextType {
  user: User | null;
  accessToken: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  sessionNotice?: string | null;
  loginError?: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (
    email: string,
    password: string,
    companyName: string,
    firstName?: string,
    lastName?: string
  ) => Promise<{ requiresEmailConfirmation: boolean }>;
  logout: () => Promise<void>;
  refreshToken: () => Promise<boolean>;
  hasPermission: (permission: string) => boolean;
  hasRole: (role: string | string[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const defaultAuthContext: AuthContextType = {
  user: null,
  accessToken: null,
  isLoading: false,
  isAuthenticated: false,
  login: async () => undefined,
  register: async () => ({ requiresEmailConfirmation: false }),
  logout: async () => undefined,
  refreshToken: async () => false,
  hasPermission: () => false,
  hasRole: () => false,
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [workspaceSession, setWorkspaceSession] = useState(0);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [loginError, setLoginError] = useState<string | null>(null);
  const boundaryRevision = React.useRef<string | null>(null);
  const refreshIntervalRef = React.useRef<NodeJS.Timer | null>(null);
  const logoutPending = React.useRef(false);
  const loginPending = React.useRef(false);
  const configuredApiUrl = getEnvVar("VITE_API_URL")?.trim() || "";
  const isDesktopFileRuntime = isDesktopRuntime();
  const configuredAuthMode = getEnvVar("VITE_AUTH_MODE")?.trim().toLowerCase();
  const centralApiEnabled = getEnvVar("VITE_USE_API", "false") === "true";
  const isLocalDevHost =
    typeof window !== "undefined" &&
    ["localhost", "127.0.0.1", ""].includes(window.location.hostname);
  const preferOfflineAuth =
    configuredAuthMode === "offline" ||
    (!centralApiEnabled && (
      isDesktopFileRuntime ||
      (!configuredAuthMode && !isProduction() && isLocalDevHost)
    ));
  const apiUrl = configuredApiUrl;
  // Resolve before the first session check. Starting in "offline" briefly marked
  // central users unauthenticated and redirected deep links during page reloads.
  const authMode: "supabase" | "api" | "offline" = preferOfflineAuth ? "offline"
    : isSupabaseConfigured ? "supabase" : apiUrl ? "api" : "offline";
  const supabaseAuth = SupabaseAuthService.getInstance();

  useEffect(() => {
    if (authMode === 'offline') return;
    boundaryRevision.current = readAuthSessionBoundary().revision;
    const changed = () => {
      const boundary = readAuthSessionBoundary();
      if (boundaryRevision.current === boundary.revision) return;
      boundaryRevision.current = boundary.revision;
      apiClient.clearSession(); setUser(null); setAccessToken(null);
      setWorkspaceSession(session => session + 1);
      if (!logoutPending.current) setIsLoading(false);
      setSessionNotice('Der Anmeldestatus wurde in einem anderen Fenster geändert. Bitte hier erneut anmelden.');
      setLoginError(null);
    };
    const storage = (event: StorageEvent) => { if (event.key === AUTH_SESSION_BOUNDARY_KEY || event.key === null) changed(); };
    window.addEventListener('storage', storage); window.addEventListener('focus', changed);
    return () => { window.removeEventListener('storage', storage); window.removeEventListener('focus', changed); };
  }, [authMode]);

  const bootstrapCentralSession = useCallback(async (token: string) => {
    if (!centralApiEnabled) return;
    if (!apiUrl) throw new Error('Die zentrale Anmeldung ist nicht konfiguriert.');
    const response = await requestAuth(`${apiUrl}/auth/session`, {
      method: 'POST',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });
    const payload = response.data;
    if (!response.ok) throw new Error(payload?.error?.message || 'Das Firmenkonto konnte nicht abgeglichen werden.');
  }, [apiUrl, centralApiEnabled]);

  useEffect(() => {
    let active = true;
    const boundary = readAuthSessionBoundary();
    const { data } = supabaseAuth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        sessionStorage.setItem('bauplan_password_recovery_active', 'true');
        window.location.hash = '/reset-password';
      }
      if (event === 'SIGNED_IN' && sessionStorage.getItem('bauplan_team_invite_active') === 'true') {
        window.location.hash = '/accept-invite';
      }
      if (event === 'TOKEN_REFRESHED' && authMode === 'supabase' && user?.status === 'ACTIVE' &&
        !loginPending.current && !logoutPending.current && !boundary.blocked && isAuthSessionBoundaryCurrent(boundary) &&
        apiClient.getOrganizationId() === user.organizationId && typeof session?.access_token === 'string' && session.access_token.trim()) {
        const renewed = session.user;
        if (!renewed || renewed.id !== user.id || !user.organizationId ||
          resolveTrustedOrganizationId(renewed.app_metadata) !== user.organizationId ||
          resolveTrustedApplicationRole(renewed.app_metadata?.role) !== user.role) return;
        // Stay synchronous: SDK calls from this callback can block its refresh lifecycle.
        apiClient.setAccessToken(session.access_token);
        setAccessToken(session.access_token);
      }
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [authMode, supabaseAuth, user]);

  useEffect(() => {
    apiClient.setAccessToken(accessToken);
    apiClient.setOrganizationId(user?.organizationId ?? null);
    if (user?.organizationId && (authMode === 'api' || accessToken && accessToken !== 'offline-dev-token')) {
      if (localStorage.getItem('bauplan_organization_profile_owner') !== `org:${user.organizationId}`) {
        try { clearOrganizationPresentation(); } catch { console.warn('Die vorige Firmendarstellung konnte nicht vollständig bereinigt werden.'); }
      }
      void organizationProfileApi.synchronize().catch((error) => console.warn('Mandantenprofil konnte nicht synchronisiert werden:', error));
    }
  }, [accessToken, user?.organizationId, authMode]);

  // Check if user is authenticated on mount
  useEffect(() => {
    let active = true;
    let restoreExpired = false;
    const identityCurrent = apiClient.captureIdentity();
    const boundary = readAuthSessionBoundary();
    const current = () => !restoreExpired && identityCurrent() && (authMode === 'offline' || isAuthSessionBoundaryCurrent(boundary));
    const checkAuth = async () => {
      if (authMode !== 'offline' && boundary.blocked) {
        apiClient.clearSession(); setUser(null); setAccessToken(null); setIsLoading(false);
        setSessionNotice(boundary.available ? 'Sie sind abgemeldet. Bitte melden Sie sich erneut an.' : 'Der Browserspeicher ist nicht verfügbar. Eine automatische Anmeldung ist gesperrt.');
        return;
      }
      const timeoutId = window.setTimeout(() => {
        if (active && current() && !logoutPending.current && !loginPending.current) {
          restoreExpired = true;
          setIsLoading(false);
          setSessionNotice('Die gespeicherte Sitzung konnte nicht rechtzeitig bestätigt werden. Bitte melden Sie sich erneut an.');
        }
      }, 2500);

      try {
        // Try Supabase first
        if (authMode === "supabase") {
          try {
            const { user: supabaseUser } = await supabaseAuth.getCurrentUser();
            if (supabaseUser) {
              const { session } = await supabaseAuth.getSession();
              if (!session?.access_token) throw new Error('Supabase session token is missing');
              if (!active || !current()) return;
              await bootstrapCentralSession(session.access_token);
              if (!active || !current()) return;
              // Child workspaces run effects before this provider's effects.
              // Publish the new identity to the client before rendering them.
              apiClient.setAccessToken(session.access_token);
              apiClient.setOrganizationId(supabaseUser.user_metadata?.organizationId ?? null);
              setUser({
                id: supabaseUser.id,
                email: supabaseUser.email,
                firstName: supabaseUser.name.split(" ")[0],
                lastName: supabaseUser.name.split(" ")[1] || "",
                name: supabaseUser.name,
                role: supabaseUser.role,
                status: "ACTIVE",
                permissions: [],
                organizationId: supabaseUser.user_metadata?.organizationId,
              });
              setAccessToken(session.access_token);
              setIsLoading(false);
              return;
            }
          } catch (supabaseError) {
            console.warn(
              "Supabase auth check failed, checking offline mode:",
              supabaseError
            );
            // Continue to check offline mode
          }
        }

        // Fallback to API backend
        if (authMode === "api") {
          try {
            const response = await requestAuth(`${apiUrl}/auth/me`, {
              credentials: "include",
              cache: 'no-store',
            });

            if (response.ok) {
              const contentType = response.contentType;
              if (contentType && contentType.includes("application/json")) {
                const userData = response.data;
                if (!active || !current()) return;
                if (!isActiveFirmUser(userData)) throw new Error('Die gespeicherte Sitzung enthält kein aktives Firmenkonto.');
                apiClient.setOrganizationId(userData.organizationId ?? null);
                setUser(userData);
                setIsLoading(false);
                return;
              }
            }
          } catch (apiError) {
            console.warn(
              "API auth check failed, checking offline mode:",
              apiError
            );
            // Continue to check offline mode
          }
        }

        // Central mode must never silently reuse an offline identity.
        const storedUser = centralApiEnabled
          ? null
          : localStorage.getItem("bauplan_offline_user");
        if (storedUser) {
          const parsedUser = JSON.parse(storedUser);
          if (!active || !current()) return;
          setUser({
            ...parsedUser,
            permissions: parsedUser.permissions || [],
          });
        }
      } catch (error) {
        console.error("Auth check failed:", error);
      } finally {
        window.clearTimeout(timeoutId);
        if (active && current() && !logoutPending.current && !loginPending.current) setIsLoading(false);
      }
    };

    checkAuth();
    return () => { active = false; };
  }, [apiUrl, authMode, bootstrapCentralSession, centralApiEnabled, supabaseAuth]);

  const logout = useCallback(async () => {
    if (logoutPending.current) return;
    logoutPending.current = true;
    setWorkspaceSession(session => session + 1);
    let persisted = true;
    if (authMode !== 'offline') {
      persisted = blockAuthSession();
      boundaryRevision.current = readAuthSessionBoundary().revision;
    }
    apiClient.clearSession(); setUser(null); setAccessToken(null); setIsLoading(true);
    if (refreshIntervalRef.current) clearInterval(refreshIntervalRef.current as NodeJS.Timeout);
    try { localStorage.removeItem('bauplan_offline_user'); if (centralApiEnabled) clearOrganizationPresentation(); }
    catch { console.warn('Die lokale Firmendarstellung konnte nicht vollständig bereinigt werden.'); }
    try { navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_PRIVATE_CACHE' }); } catch { /* Cache cleanup cannot keep a session authenticated. */ }
    try {
      // Logout from Supabase
      if (authMode === "supabase") {
        const result = await supabaseAuth.signOut();
        if (result?.error) throw result.error;
      }

      // Logout from API
      if (authMode === "api") {
        const response = await requestAuth(`${apiUrl}/auth/logout`, { method: 'POST', credentials: 'include' }, false);
        if (!response.ok) throw new Error('logout_unconfirmed');
      }

      // Clear offline mode
      if (authMode === "offline") {
        localStorage.removeItem("bauplan_offline_user");
      }
      setSessionNotice(persisted ? 'Sie sind abgemeldet. Bitte melden Sie sich erneut an.' : 'Die Server-Abmeldung ist bestätigt. Der lokale Abmeldestatus konnte nicht gespeichert werden.');
    } catch (error) {
      console.error("Logout request failed:", error);
      setSessionNotice(persisted ? 'Sie sind in dieser App abgemeldet. Die Server-Abmeldung konnte nicht bestätigt werden. Bitte melden Sie sich bei Bedarf ausdrücklich erneut an.' : 'Die Server-Abmeldung und der gespeicherte Abmeldestatus konnten nicht bestätigt werden. Bitte dieses Fenster schließen und die Verbindung sowie den Browserspeicher prüfen.');
    } finally {
      logoutPending.current = false; setIsLoading(false);
    }
  }, [apiUrl, authMode, centralApiEnabled, supabaseAuth]);

  const refreshAccessToken = useCallback(async (): Promise<boolean> => {
    if (authMode !== "api") {
      return false;
    }

    const identityCurrent = apiClient.captureIdentity();
    const boundary = readAuthSessionBoundary();
    const current = () => identityCurrent() && !boundary.blocked && isAuthSessionBoundaryCurrent(boundary);
    if (!current()) return false;
    try {
      const response = await requestAuth(`${apiUrl}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        cache: 'no-store',
        headers: {
          "Content-Type": "application/json",
        },
      });

      if (!current()) return false;
      if (response.ok) {
        const { accessToken: newToken } = response.data ?? {};
        if (!current()) return false;
        if (typeof newToken !== 'string' || !newToken.trim()) throw new Error('Die Sitzung konnte nicht erneuert werden.');
        setAccessToken(newToken);
        apiClient.setAccessToken(newToken);
        return true;
      }

      if (response.status === 401) {
        await logout();
      } else {
        console.warn("Token refresh failed with status:", response.status);
      }
    } catch (error) {
      if (!current()) return false;
      console.error("Token refresh failed:", error);
      await logout();
    }

    return false;
  }, [apiUrl, authMode, logout]);

  // Setup token refresh interval
  useEffect(() => {
    const isAuthenticated = !!user && !!accessToken;
    if (isAuthenticated && accessToken) {
      // Refresh token every 14 minutes (1 minute before 15m expiry)
      refreshIntervalRef.current = setInterval(() => {
        void refreshAccessToken();
      }, 14 * 60 * 1000);

      return () => {
        if (refreshIntervalRef.current) {
          clearInterval(refreshIntervalRef.current as NodeJS.Timeout);
        }
      };
    }
  }, [user, accessToken, refreshAccessToken]);

  useEffect(() => {
    if (authMode === "api" && user?.id) {
      apiClient.setUnauthorizedHandler(async () => {
        const refreshed = await refreshAccessToken();
        return refreshed;
      });
    } else {
      apiClient.setUnauthorizedHandler(undefined);
    }

    return () => {
      apiClient.setUnauthorizedHandler(undefined);
    };
  }, [authMode, refreshAccessToken, user?.id, user?.organizationId]);

  const login = useCallback(
    async (email: string, password: string) => {
      if (logoutPending.current) throw new Error('Die Abmeldung läuft noch. Bitte kurz warten und erneut anmelden.');
      if (loginPending.current) throw new Error('Eine Anmeldung läuft bereits. Bitte kurz warten.');
      loginPending.current = true;
      setLoginError(null);
      // Keep an anonymous login form mounted while checking credentials.
      // Clearing a previously authenticated user still detaches its private workspace.
      apiClient.clearSession(); setUser(null); setAccessToken(null);
      const current = apiClient.captureIdentity();
      const boundary = readAuthSessionBoundary();
      setIsLoading(true);
      try {
        if (authMode !== 'offline' && !boundary.available) throw new Error('Der Browserspeicher ist nicht verfügbar. Bitte vor der Anmeldung prüfen.');
        // Try Supabase first
        if (authMode === "supabase") {
          try {
            const {
              user: supabaseUser,
              session,
              error,
            } = await supabaseAuth.signIn(email, password);

            if (error) {
              throw error;
            } else if (supabaseUser && session) {
              if (!current()) throw new Error('Die Firmensitzung hat gewechselt. Bitte erneut anmelden.');
              if (!isAuthSessionBoundaryCurrent(boundary)) throw new Error('Der Anmeldestatus hat sich geändert. Bitte erneut anmelden.');
              await bootstrapCentralSession(session.access_token);
              if (!current()) throw new Error('Die Firmensitzung hat gewechselt. Bitte erneut anmelden.');
              const userData: User = {
                id: supabaseUser.id,
                email: supabaseUser.email,
                firstName: supabaseUser.name.split(" ")[0],
                lastName: supabaseUser.name.split(" ")[1] || "",
                name: supabaseUser.name,
                role: supabaseUser.role,
                status: "ACTIVE",
                permissions: [],
                organizationId: supabaseUser.user_metadata?.organizationId,
              };

              acceptAuthSession(boundary); boundaryRevision.current = readAuthSessionBoundary().revision; setSessionNotice(null);
              apiClient.setAccessToken(session.access_token);
              apiClient.setOrganizationId(userData.organizationId ?? null);
              setWorkspaceSession(session => session + 1);
              setUser(userData);
              setAccessToken(session.access_token);

              return;
            }
          } catch (supabaseError) {
            console.warn(
              "Supabase login failed:",
              supabaseError
            );
            throw supabaseError;
          }
        }

        // Fallback to API backend
        if (authMode === "api") {
          try {
            const response = await requestAuth(`${apiUrl}/auth/login`, {
              method: "POST",
              credentials: "include",
              cache: 'no-store',
              headers: {
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ email, password }),
            });

            if (!response.ok) {
              const error = response.data;
              throw new Error(error?.error?.message || error?.message || 'Die Anmeldung wurde nicht bestätigt. Bitte E-Mail, Passwort und Verbindung prüfen.');
            } else {
              const { user: userData, accessToken: token } =
                response.data ?? {};
              if (!current()) throw new Error('Die Firmensitzung hat gewechselt. Bitte erneut anmelden.');
              if (!isActiveFirmUser(userData) || token != null && (typeof token !== 'string' || !token.trim())) throw new Error('Die Anmeldung hat keine gültige Firmensitzung zurückgegeben.');
              acceptAuthSession(boundary); boundaryRevision.current = readAuthSessionBoundary().revision; setSessionNotice(null);
              setWorkspaceSession(session => session + 1);
              setUser(userData);
              setAccessToken(token ?? null);

              // Update apiClient with new token
              apiClient.setAccessToken(token ?? null);
              apiClient.setOrganizationId(userData.organizationId ?? null);

              return;
            }
          } catch (apiError) {
            console.warn(
              "API login failed:",
              apiError
            );
            throw apiError;
          }
        }

        // ⚠️ OFFLINE MODE — Development Only
        // In production, Supabase or API must be configured. If neither is, we block login.
        if (authMode !== 'offline' || !canUseOfflineAuthentication(centralApiEnabled, isProduction())) {
          throw new Error(
            'Die zentrale Anmeldung ist nicht verfügbar. Aus Sicherheitsgründen ist keine lokale Ersatzanmeldung erlaubt.'
          );
        }

        // Dev-only allowlist — only these credentials work in offline mode
        const DEV_USERS: Array<{ email: string; password: string; role: User['role'] }> = [
          { email: 'admin@bauplan.de', password: 'admin123', role: 'ADMIN' },
          { email: 'admin@test.com', password: 'admin123', role: 'ADMIN' },
          { email: 'manager@bauplan.de', password: 'manager123', role: 'MANAGER' },
          { email: 'test@test.com', password: 'test123', role: 'USER' },
          { email: 'user@bauplan.de', password: 'user123', role: 'USER' },
          { email: 'client@bauplan.de', password: 'client123', role: 'GUEST' },
        ];
        const devUser = DEV_USERS.find(
          (u) => u.email === email && u.password === password
        );
        if (!devUser) {
          throw new Error('Ungültige Anmeldedaten. (Offline-Modus: nur Test-Accounts erlaubt)');
        }

        console.warn('🔓 DEV-ONLY offline authentication — do not use in production');
        const offlineUser: User = {
          id: `offline-${devUser.email}`,
          email: devUser.email,
          firstName: devUser.email.split('@')[0],
          lastName: '',
          name: devUser.email.split('@')[0],
          role: devUser.role,
          status: 'ACTIVE',
          permissions: [],
        };

        setWorkspaceSession(session => session + 1);
        setUser(offlineUser);
        setAccessToken('offline-dev-token');
        localStorage.setItem(
          'bauplan_offline_user',
          JSON.stringify(offlineUser)
        );
      } catch (error) {
        console.error("Login error:", error);
        setLoginError(error instanceof Error ? error.message : 'Die Anmeldung konnte nicht bestätigt werden.');
        throw error;
      } finally {
        loginPending.current = false;
        if (!logoutPending.current) setIsLoading(false);
      }
    },
    [apiUrl, authMode, bootstrapCentralSession, centralApiEnabled, supabaseAuth]
  );

  const register = useCallback(
    async (
      email: string,
      password: string,
      companyName: string,
      firstName?: string,
      lastName?: string
    ) => {
      if (logoutPending.current) throw new Error('Die Abmeldung läuft noch. Bitte kurz warten und erneut anmelden.');
      setIsLoading(true);
      try {
        // Productive registration always runs through the gateway. Only that
        // trusted server may create a tenant and assign the first ADMIN role.
        if (centralApiEnabled || authMode !== "offline") {
          if (!apiUrl) throw new Error('Die zentrale Registrierung ist nicht konfiguriert.');
          const response = await requestAuth(`${apiUrl}/auth/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              companyName,
              email,
              password,
              firstName,
              lastName,
              acceptTerms: true,
              confirmation: 'CREATE_ORGANIZATION_AND_ADMIN',
            }),
          });
          const payload = response.data;
          if (!response.ok) {
            throw new Error(payload?.error?.message || 'Die Firma konnte nicht angelegt werden.');
          }
          return {
            requiresEmailConfirmation: payload?.data?.requiresEmailConfirmation !== false,
          };
        }

        // Offline mode
        if (authMode === "offline") {
          const offlineUser: User = {
            id: `offline-${Date.now()}`,
            email,
            firstName: firstName || email.split("@")[0],
            lastName: lastName || "",
            name:
              `${firstName || ""} ${lastName || ""}`.trim() ||
              email.split("@")[0],
            role: "ADMIN",
            status: "ACTIVE",
            permissions: [],
            organizationId: `offline-org-${crypto.randomUUID()}`,
          };

          setUser(offlineUser);
          setAccessToken('offline-dev-token');
          localStorage.setItem(
            "bauplan_offline_user",
            JSON.stringify(offlineUser)
          );
          return { requiresEmailConfirmation: false };
        }
        throw new Error('Die Registrierung ist nicht verfügbar.');
      } finally {
        setIsLoading(false);
      }
    },
    [apiUrl, authMode, centralApiEnabled]
  );

  // Permission checker
  const hasPermission = useCallback(
    (permission: string): boolean => {
      if (!user) return false;

      // Admin role has all permissions
      if (user.role === "ADMIN") return true;

      // Check if user has the specific permission
      if (user.permissions && user.permissions.includes(permission)) {
        return true;
      }

      // Check for wildcard permissions (e.g., "project:*" grants all project permissions)
      if (user.permissions) {
        const [resource, action] = permission.split(":");
        const wildcardPermission = `${resource}:*`;
        if (user.permissions.includes(wildcardPermission)) {
          return true;
        }
      }

      return false;
    },
    [user]
  );

  const hasRole = useCallback(
    (role: string | string[]): boolean => {
      if (!user) return false;
      const userRole = user.role.toLowerCase();
      if (Array.isArray(role)) {
        return role.some((r) => r.toLowerCase() === userRole);
      }
      return role.toLowerCase() === userRole;
    },
    [user]
  );

  const value: AuthContextType = {
    user,
    accessToken,
    isLoading,
    isAuthenticated: !!user, // In offline mode, only check if user exists
    sessionNotice,
    loginError,
    login,
    register,
    logout,
    refreshToken: refreshAccessToken,
    hasPermission,
    hasRole,
  };

  return <AuthContext.Provider value={value}><AccountWorkspace account={user} session={workspaceSession} mode={authMode}>{children}</AccountWorkspace></AuthContext.Provider>;
};

export const useAuth = (): AuthContextType =>
  useContext(AuthContext) ?? defaultAuthContext;

export default AuthContext;
