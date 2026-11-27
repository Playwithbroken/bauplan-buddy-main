export const AUTH_SESSION_BOUNDARY_KEY = 'bauplan_auth_session_boundary_v1';
export const AUTH_TRANSPORT_TIMEOUT_MESSAGE = 'Der Anmeldedienst antwortet nicht. Bitte die Verbindung prüfen und erneut versuchen.';

/** Do not expose a partial/late auth response to the SDK, which persists successful sessions. */
export function createAuthDeadlineFetch(providerUrl: string, fetcher: typeof fetch = (input, options) => globalThis.fetch(input, options)): typeof fetch {
  const provider = new URL(providerUrl);
  const authPath = `${provider.pathname.replace(/\/+$/, '')}/auth/v1`;
  return async (input, options) => {
    const target = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, provider);
    if (target.origin !== provider.origin || target.pathname !== authPath && !target.pathname.startsWith(authPath + '/')) return fetcher(input, options);
    const parent = options && 'signal' in options ? options.signal : typeof input === 'object' && 'signal' in input ? input.signal : undefined;
    if (parent?.aborted) throw parent.reason ?? new DOMException('Abgebrochen', 'AbortError');
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancel: (() => void) | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => {
        cancel = () => { const reason = parent?.reason ?? new DOMException('Abgebrochen', 'AbortError'); reject(reason); controller.abort(reason); };
        parent?.addEventListener('abort', cancel, { once: true });
        timer = setTimeout(() => { reject(new Error(AUTH_TRANSPORT_TIMEOUT_MESSAGE)); controller.abort(); }, 10000);
      });
      return await Promise.race([
        (async () => {
          const response = await fetcher(input, { ...options, cache: 'no-store', signal: controller.signal });
          // A fully consumed clone leaves the original response/headers intact for the SDK.
          await response.clone().arrayBuffer();
          return response;
        })(),
        deadline,
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      if (cancel) parent?.removeEventListener('abort', cancel);
    }
  };
}
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export type AuthSessionBoundary = { revision: string; blocked: boolean; available: boolean };
let sequence = 0;
const record = (blocked: boolean) => JSON.stringify({ version: 1, blocked, revision: `${Date.now()}-${++sequence}-${Math.random().toString(36).slice(2)}` });
const getStores = (): [Store, Store] => [window.localStorage, window.sessionStorage];

/** No user IDs, account details, passwords or tokens are stored here. */
export function readAuthSessionBoundary(stores?: [Store, Store]): AuthSessionBoundary {
  try {
    const values = (stores ?? getStores()).map(store => store.getItem(AUTH_SESSION_BOUNDARY_KEY));
    const blocked = values.some(value => {
      if (value === null) return false;
      try { const parsed = JSON.parse(value); return parsed?.version !== 1 || typeof parsed.revision !== 'string' || !parsed.revision || typeof parsed.blocked !== 'boolean' || parsed.blocked; }
      catch { return true; }
    });
    return { revision: JSON.stringify(values), blocked, available: true };
  } catch { return { revision: 'storage-unavailable', blocked: true, available: false }; }
}

/** The tab copy also protects reloads if the shared store is full. */
export function blockAuthSession(stores?: [Store, Store]): boolean {
  let persisted = false;
  const value = record(true);
  for (let index = 0; index < 2; index++) {
    try { const store = stores?.[index] ?? (index === 0 ? window.localStorage : window.sessionStorage); store.setItem(AUTH_SESSION_BOUNDARY_KEY, value); persisted = true; }
    catch { /* Try the other store without deleting any drafts. */ }
  }
  return persisted;
}

export function isAuthSessionBoundaryCurrent(expected: AuthSessionBoundary, stores?: [Store, Store]): boolean {
  const current = readAuthSessionBoundary(stores);
  return current.available && expected.available && current.revision === expected.revision;
}

/** Only a verified, explicit login may release a logout barrier. */
export function acceptAuthSession(expected: AuthSessionBoundary, stores?: [Store, Store]): void {
  if (!isAuthSessionBoundaryCurrent(expected, stores)) throw new Error('Der Anmeldestatus wurde in einem anderen Fenster geändert. Bitte erneut anmelden.');
  try {
    const [shared, tab] = stores ?? getStores();
    // Keep an active revision as well, so logout/login cannot form an A-B-A race.
    shared.setItem(AUTH_SESSION_BOUNDARY_KEY, record(false));
    tab.removeItem(AUTH_SESSION_BOUNDARY_KEY);
  } catch {
    blockAuthSession(stores);
    throw new Error('Der Anmeldestatus konnte im Browser nicht sicher gespeichert werden. Bitte den Browserspeicher prüfen.');
  }
}
