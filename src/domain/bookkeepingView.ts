export type BookkeepingTab = 'invoices' | 'worksheets' | 'confirmations' | 'catalog';
export type BookkeepingView = { tab: BookkeepingTab; density: 'comfortable' | 'compact'; showHelp: boolean };
const defaults: BookkeepingView = { tab: 'invoices', density: 'comfortable', showHelp: true };
const tabs = ['invoices', 'worksheets', 'confirmations', 'catalog'];

/** Personal display settings only; never stores document data or access rights. */
export const bookkeepingViewKey = (organizationId?: string, userId?: string) =>
  organizationId && userId ? `bauplan:bookkeeping-view:v1:${encodeURIComponent(organizationId)}:${encodeURIComponent(userId)}` : null;

export function readBookkeepingView(key: string | null): BookkeepingView {
  if (!key) return { ...defaults };
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) || 'null');
    if (!value || typeof value !== 'object') return { ...defaults };
    const candidate = value as Partial<BookkeepingView>;
    return {
      tab: tabs.includes(candidate.tab || '') ? candidate.tab! : defaults.tab,
      density: candidate.density === 'compact' ? 'compact' : 'comfortable',
      showHelp: typeof candidate.showHelp === 'boolean' ? candidate.showHelp : defaults.showHelp,
    };
  } catch { return { ...defaults }; }
}

export function saveBookkeepingView(key: string | null, view: BookkeepingView) {
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify({ tab: view.tab, density: view.density, showHelp: view.showHelp })); }
  catch { /* The current view remains usable when browser storage is unavailable. */ }
}
