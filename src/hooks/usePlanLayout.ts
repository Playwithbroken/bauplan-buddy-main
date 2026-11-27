import { useEffect, useState } from 'react';

export const planWidths = { compact: 'Kompakt', standard: 'Standard', wide: 'Breit' } as const;
export type PlanWidth = keyof typeof planWidths;

export const planLayoutDetails = {
  week: { team: 'Teamname', project: 'Projekt und Bauabschnitt' },
  project: { assignee: 'Zuständigkeit', status: 'Status', hours: 'Planstunden' },
} as const;
type PlanView = keyof typeof planLayoutDetails;
type PlanDetail<V extends PlanView> = keyof (typeof planLayoutDetails)[V] & string;
type PlanLayout<V extends PlanView> = { width: PlanWidth; visible: PlanDetail<V>[] };
const localChange = 'bauplan:plan-layout';

function detailKeys<V extends PlanView>(view: V) {
  return Object.keys(planLayoutDetails[view]) as PlanDetail<V>[];
}

function standard<V extends PlanView>(view: V): PlanLayout<V> {
  return { width: 'standard', visible: view === 'week' ? detailKeys(view) : [] };
}

function read<V extends PlanView>(view: V, storageKey: string | null): PlanLayout<V> {
  if (storageKey) {
    try {
      const data: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null');
      if (data && typeof data === 'object' && 'width' in data && 'visible' in data
        && typeof data.width === 'string' && Object.prototype.hasOwnProperty.call(planWidths, data.width) && Array.isArray(data.visible)) {
        const visible: unknown[] = data.visible;
        return { width: data.width as PlanWidth, visible: detailKeys(view).filter(id => visible.includes(id)) };
      }
    } catch { /* An unreadable preference falls back to the standard view. */ }
  }
  return standard(view);
}

export function usePlanLayout<V extends PlanView>(view: V, organizationId?: string, userId?: string) {
  const details = planLayoutDetails[view] as Record<PlanDetail<V>, string>;
  const keys = detailKeys(view);
  const key = organizationId && userId ? `bauplan-plan-layout-v1:${JSON.stringify([view, organizationId, userId])}` : null;
  const [stored, setStored] = useState(() => ({ key, layout: read(view, key) }));
  const [unavailableFor, setUnavailableFor] = useState<string | null>(null);
  const layout = stored.key === key ? stored.layout : read(view, key);
  useEffect(() => {
    if (!key) return;
    function refreshStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) refreshLocal();
    }
    function refreshLocal(event?: Event) {
      if (!event || (event as CustomEvent<string>).detail === key) {
        setStored({ key, layout: read(view, key) });
        setUnavailableFor(null);
      }
    }
    window.addEventListener('storage', refreshStorage);
    window.addEventListener(localChange, refreshLocal);
    return () => {
      window.removeEventListener('storage', refreshStorage);
      window.removeEventListener(localChange, refreshLocal);
    };
  }, [key, view]);
  function change(next: PlanLayout<V>) {
    setStored({ key, layout: next });
    if (!key) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(localChange, { detail: key }));
    } catch {
      setUnavailableFor(key);
    }
  }
  return {
    layout, details, keys, unavailable: key !== null && unavailableFor === key,
    setWidth: (width: PlanWidth) => change({ ...layout, width }),
    setDetail: (id: PlanDetail<V>, visible: boolean) => change({ ...layout,
      visible: keys.filter(detail => detail === id ? visible : layout.visible.includes(detail)) }),
    reset: () => change(standard(view)),
  };
}

export type PlanLayoutControl<V extends PlanView> = ReturnType<typeof usePlanLayout<V>>;
