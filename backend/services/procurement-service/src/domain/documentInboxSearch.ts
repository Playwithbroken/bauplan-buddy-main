import { createHash } from 'node:crypto';
import type { Prisma } from '@bauplan/database';

const statuses = ['RECEIVED', 'PROCESSING', 'REVIEW_REQUIRED', 'LINKED', 'REJECTED'] as const;
const kinds = ['SUPPLIER_INVOICE', 'PURCHASE_ORDER', 'SUPPLIER_ORDER_CONFIRMATION', 'DELIVERY_NOTE', 'CAD_STEP'] as const;
const typeLabels: Record<string, string> = { SUPPLIER_INVOICE: 'Eingangsrechnung', PURCHASE_ORDER: 'Bestellung', SUPPLIER_ORDER_CONFIRMATION: 'Lieferanten-AB', DELIVERY_NOTE: 'Lieferschein', SUPPLIER_DELIVERY_NOTE: 'Lieferschein', CAD_STEP: 'CAD / STEP', OTHER_BUSINESS_DOCUMENT: 'Dokumentart offen', EXTRACTION_FAILED: 'Nicht lesbar' };
const statusLabels = ['Eingegangen', 'Wird ausgelesen', 'Prüfung erforderlich', 'Übernommen / verknüpft', 'Abgelehnt'];
export class DocumentInboxSearchError extends Error {}
export type InboxSearch = { query: string; status: 'all' | typeof statuses[number]; kind: 'all' | 'other' | typeof kinds[number]; limit: number; after: { receivedAt: string; id: string } | null };
const invalid = (): never => { throw new DocumentInboxSearchError('document_inbox_search_invalid'); };
const scopeHash = (organizationId: string, value: Omit<InboxSearch, 'after'>) => createHash('sha256').update(JSON.stringify([organizationId, value.query, value.status, value.kind, value.limit])).digest('hex');

export function parseDocumentInboxSearch(raw: Record<string, unknown>, organizationId: string): InboxSearch {
  if (!organizationId || Object.keys(raw).some(key => !['query', 'status', 'kind', 'limit', 'cursor'].includes(key))) invalid();
  for (const value of Object.values(raw)) if (typeof value !== 'string') invalid();
  const query = String(raw.query ?? '').trim().toLocaleLowerCase('de-DE');
  const status = raw.status ?? 'all'; const kind = raw.kind ?? 'all'; const rawLimit = raw.limit ?? '50';
  if (query.length > 200 || /[\u0000-\u001f\u007f]/.test(query) || !['all', ...statuses].includes(String(status)) || !['all', 'other', ...kinds].includes(String(kind))
    || !/^(?:[1-9]\d?|100)$/.test(String(rawLimit))) invalid();
  const parsed: InboxSearch = { query, status: status as InboxSearch['status'], kind: kind as InboxSearch['kind'], limit: Number(rawLimit), after: null };
  if (raw.cursor !== undefined) {
    const cursor = String(raw.cursor);
    if (cursor.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(cursor)) invalid();
    try {
      const decoded = Buffer.from(cursor, 'base64url'); if (decoded.toString('base64url') !== cursor) invalid();
      const value = JSON.parse(decoded.toString('utf8'));
      if (!value || Object.keys(value).sort().join(',') !== 'id,receivedAt,scope,v' || value.v !== 1 || value.scope !== scopeHash(organizationId, parsed)
        || typeof value.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(value.id) || typeof value.receivedAt !== 'string'
        || new Date(value.receivedAt).toISOString() !== value.receivedAt) invalid();
      parsed.after = { receivedAt: value.receivedAt, id: value.id };
    } catch { invalid(); }
  }
  return parsed;
}

export function documentInboxCursor(organizationId: string, search: InboxSearch, last: { id: string; receivedAt: Date }): string {
  return Buffer.from(JSON.stringify({ v: 1, scope: scopeHash(organizationId, search), receivedAt: last.receivedAt.toISOString(), id: last.id })).toString('base64url');
}

export function documentInboxSearchWhere(organizationId: string, search: InboxSearch, after = true): Prisma.DocumentInboxItemWhereInput {
  if (!organizationId) invalid();
  const clauses: Prisma.DocumentInboxItemWhereInput[] = [];
  if (search.status !== 'all') clauses.push({ status: search.status });
  // Receipt booking retains a distinct stored type; it is still a delivery note to users.
  if (search.kind === 'other') clauses.push({ OR: [{ documentType: null }, { documentType: { notIn: [...kinds, 'SUPPLIER_DELIVERY_NOTE'] } }] });
  else if (search.kind === 'DELIVERY_NOTE') clauses.push({ documentType: { in: ['DELIVERY_NOTE', 'SUPPLIER_DELIVERY_NOTE'] } });
  else if (search.kind !== 'all') clauses.push({ documentType: search.kind });
  if (search.query) {
    const literal = search.query.replace(/[\\%_]/g, character => `\\${character}`);
    const matchingTypes = Object.entries(typeLabels).filter(([, label]) => label.toLocaleLowerCase('de-DE').includes(search.query)).map(([key]) => key);
    const matchingStatuses = statuses.filter((_, index) => statusLabels[index].toLocaleLowerCase('de-DE').includes(search.query));
    const matchingSources = (['UPLOAD', 'EMAIL', 'API'] as const).filter((_, index) => ['Upload', 'E-Mail', 'Schnittstelle'][index].toLocaleLowerCase('de-DE').includes(search.query));
    clauses.push({ OR: [{ fileName: { contains: literal, mode: 'insensitive' } }, { senderEmail: { contains: literal, mode: 'insensitive' } }, { emailSubject: { contains: literal, mode: 'insensitive' } },
      ...(matchingTypes.length ? [{ documentType: { in: matchingTypes } }] : []), ...(matchingStatuses.length ? [{ status: { in: matchingStatuses } }] : []), ...(matchingSources.length ? [{ source: { in: [...matchingSources] } }] : [])] });
  }
  if (after && search.after) clauses.push({ OR: [{ receivedAt: { lt: new Date(search.after.receivedAt) } }, { receivedAt: new Date(search.after.receivedAt), id: { lt: search.after.id } }] });
  return { organizationId, ...(clauses.length ? { AND: clauses } : {}) };
}
