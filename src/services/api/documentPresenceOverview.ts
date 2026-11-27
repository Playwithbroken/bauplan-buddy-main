import type { apiClient } from '@/services/apiClient';

export const DOCUMENT_PRESENCE_OVERVIEW_BATCH = 50;
type Editor = { userId: string; name: string; expiresAt: string };
export type DocumentPresenceOverviewData = {
  serverTime: string;
  documents: Array<{ id: string; editors: Editor[] }>;
};

const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));
const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && Boolean(value.trim()) && value.length <= max;
const time = (value: unknown): value is string =>
  typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;

export async function readDocumentPresenceOverview(
  client: Pick<typeof apiClient, 'captureIdentity' | 'post'>,
  scope: 'quote' | 'invoice' | { projectId: string }, ids: readonly string[], signal: AbortSignal | undefined, invalid: () => Error,
): Promise<DocumentPresenceOverviewData> {
  const project = typeof scope === 'object' ? scope : undefined;
  const remaining = new Set(ids);
  if (!ids.length || ids.length > DOCUMENT_PRESENCE_OVERVIEW_BATCH || remaining.size !== ids.length
    || !ids.every(id => text(id, project ? 128 : 120))) throw invalid();
  const collection = project ? 'tasks' : scope === 'quote' ? 'quotes' : 'invoices';
  const idKey = project ? 'taskId' : scope === 'quote' ? 'quoteId' : 'invoiceId';
  const path = project ? `/projects/${encodeURIComponent(project.projectId)}/tasks` : `/${collection}`;
  const current = client.captureIdentity();
  const response = await client.post(`${path}/presence-overview`, { [`${idKey}s`]: ids }, { signal, retries: 0, timeout: 8000 });
  if (!current() || !record(response) || !record(response.data)) throw invalid();
  if (project && response.data.projectId !== project.projectId) throw invalid();
  const { schemaVersion, serverTime, [collection]: rows } = response.data;
  if (schemaVersion !== 1 || !time(serverTime) || !Array.isArray(rows) || rows.length > remaining.size) throw invalid();
  const serverAt = Date.parse(serverTime);
  return {
    serverTime,
    documents: rows.map((row: unknown) => {
      if (!record(row)) throw invalid();
      const { [idKey]: id, editors } = row;
      if (typeof id !== 'string' || !remaining.delete(id) || !Array.isArray(editors) || !editors.length || editors.length > 3) throw invalid();
      const people = new Set<string>();
      return { id, editors: editors.map((editor: unknown) => {
        if (!record(editor) || !text(editor.userId, 128) || people.has(editor.userId)
          || !text(editor.name, 80) || !time(editor.expiresAt)) throw invalid();
        const ttl = Date.parse(editor.expiresAt) - serverAt;
        if (ttl <= 0 || ttl > 30000) throw invalid();
        people.add(editor.userId);
        return { userId: editor.userId, name: editor.name, expiresAt: editor.expiresAt };
      }) };
    }),
  };
}
