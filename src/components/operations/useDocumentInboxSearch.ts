import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { procurementApi, type DocumentInboxRecord, type DocumentInboxEmailRecord } from '@/services/api/procurement.api';
import type { DocumentInboxFilters } from './DocumentInboxPanel';

type State = { key: string; documents: DocumentInboxRecord[]; emails: DocumentInboxEmailRecord[]; total: number; nextCursor: string | null; loading: boolean; failed: boolean; loadingMore: boolean; moreFailed: boolean };
const initial = (key: string): State => ({ key, documents: [], emails: [], total: 0, nextCursor: null, loading: true, failed: false, loadingMore: false, moreFailed: false });

export function useDocumentInboxSearch(filters: DocumentInboxFilters) {
  const query = filters.query.trim().toLocaleLowerCase('de-DE');
  const status = filters.status; const kind = filters.kind;
  const input = useMemo(() => ({ query, status, kind, limit: 50 }), [query, status, kind]);
  const key = JSON.stringify(input);
  const activeKey = useRef(key);
  useLayoutEffect(() => { activeKey.current = key; }, [key]);
  const [state, setState] = useState<State>(() => initial(key));
  const alive = useRef(true);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const morePending = useRef(false);
  const cancel = useCallback(() => { generation.current++; controller.current?.abort(); if (timer.current) clearTimeout(timer.current); morePending.current = false; }, []);
  const reload = useCallback(async (): Promise<boolean> => {
    if (!alive.current || activeKey.current !== key) return false;
    cancel(); const request = generation.current; const abort = new AbortController(); controller.current = abort;
    setState(initial(key));
    try {
      const [page, emails] = await Promise.all([procurementApi.getDocumentInboxPage(input, { signal: abort.signal }), procurementApi.getDocumentInboxEmails({ signal: abort.signal })]);
      if (!alive.current || activeKey.current !== key || generation.current !== request) return false;
      setState({ key, documents: page.items, emails, total: page.page.total, nextCursor: page.page.nextCursor, loading: false, failed: false, loadingMore: false, moreFailed: false }); return true;
    } catch {
      if (alive.current && activeKey.current === key && generation.current === request) setState({ ...initial(key), loading: false, failed: true });
      return false;
    }
  }, [cancel, input, key]);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; cancel(); };
  }, [cancel]);
  useEffect(() => {
    timer.current = setTimeout(() => { void reload(); }, 250);
    return cancel;
  }, [reload, cancel]);
  const loadMore = useCallback(async () => {
    if (!alive.current || activeKey.current !== key || morePending.current || state.key !== key || state.loading || state.failed || !state.nextCursor) return;
    morePending.current = true; const request = generation.current; const cursor = state.nextCursor;
    const abort = new AbortController(); controller.current = abort;
    setState(current => ({ ...current, loadingMore: true, moreFailed: false }));
    try {
      const page = await procurementApi.getDocumentInboxPage({ ...input, cursor }, { signal: abort.signal });
      if (!alive.current || activeKey.current !== key || generation.current !== request) return;
      setState(current => {
        const ids = new Set(current.documents.map(item => item.id));
        return { ...current, documents: [...current.documents, ...page.items.filter(item => !ids.has(item.id))], total: page.page.total, nextCursor: page.page.nextCursor, loadingMore: false, moreFailed: false };
      });
    } catch {
      if (alive.current && activeKey.current === key && generation.current === request) setState(current => ({ ...current, loadingMore: false, moreFailed: true }));
    } finally { if (generation.current === request) morePending.current = false; }
  }, [input, key, state]);
  return { ...(state.key === key ? state : initial(key)), reload, loadMore };
}
