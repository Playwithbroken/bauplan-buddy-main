import { Prisma } from '@bauplan/database';
import { parseReportYear, reportAmount } from './managementReport';
import { dueBucketFor, dueBucketKeys, dueDateFilter, type DueBucket } from './managementDue';

export type EvidenceKind = 'billed' | 'costs' | 'open' | 'supplier_open';
export const evidencePageSize = 50;
export const evidenceLimit = 50000;
export function parseEvidenceQuery(query: Record<string, unknown>, now: Date) {
  if (Object.keys(query).some(key => !['year', 'month', 'kind', 'page', 'dueBucket'].includes(key))) return null;
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const year = parseReportYear(query.year);
  if (year === null || year > Number(today.slice(0, 4))) return null;
  if (!['billed', 'costs', 'open', 'supplier_open'].includes(String(query.kind)) || typeof query.kind !== 'string') return null;
  const kind = query.kind as EvidenceKind;
  const open = kind === 'open' || kind === 'supplier_open';
  if (query.dueBucket !== undefined && (!open || typeof query.dueBucket !== 'string' || !dueBucketKeys.includes(query.dueBucket as DueBucket))) return null;
  const dueBucket = query.dueBucket === undefined ? null : query.dueBucket as DueBucket;
  if (query.month !== undefined && (typeof query.month !== 'string' || !/^(?:[1-9]|1[0-2])$/.test(query.month))) return null;
  const month = query.month === undefined ? null : Number(query.month);
  if (open && month !== null) return null; // Open items always describe today's whole portfolio.
  if (query.page !== undefined && (typeof query.page !== 'string' || !/^(?:0|[1-9]\d{0,2})$/.test(query.page))) return null;
  const page = query.page === undefined ? 0 : Number(query.page);
  const tomorrow = new Date(today + 'T00:00:00Z'); tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const end = new Date(Date.UTC(year, month ?? 12, 1));
  const dateFilter = open ? { lt: tomorrow } : {
    gte: new Date(Date.UTC(year, month === null ? 0 : month - 1, 1)),
    lt: end < tomorrow ? end : tomorrow,
  };
  return { year, month, kind, page, today, dateFilter, dueBucket, dueDateFilter: dueBucket ? dueDateFilter(dueBucket, today) : undefined };
}

export type EvidenceRecord = { id: string; number: string; reference: string | null; partnerName: string; date: Date; dueDate: Date; status: string; amount: { toString(): string } | string | number };
export function presentEvidence(records: EvidenceRecord[], query: NonNullable<ReturnType<typeof parseEvidenceQuery>>, organizationId: string, now: Date) {
  if (records.length > evidenceLimit) throw new Error('management_report_limit');
  let total = new Prisma.Decimal(0);
  // Round each document exactly as the overview does, then sum; never round only the grand total.
  const rows = records.filter(row => !query.dueBucket || dueBucketFor(row.dueDate, query.today) === query.dueBucket).map(row => {
    const amount = reportAmount(row.amount); total = total.plus(amount);
    return { ...row, date: row.date.toISOString().slice(0, 10), dueDate: row.dueDate.toISOString().slice(0, 10), amount: amount.toFixed(2) };
  });
  return { schemaVersion: 1, source: 'central_documents', organizationId, year: query.year, month: query.month,
    kind: query.kind, dueBucket: query.dueBucket, basis: query.kind === 'open' ? 'gross' : 'net', currency: 'EUR', asOfDate: query.today,
    generatedAt: now.toISOString(), page: query.page, pageSize: evidencePageSize, totalCount: rows.length,
    totalAmount: total.toFixed(2), rows: rows.slice(query.page * evidencePageSize, (query.page + 1) * evidencePageSize) };
}
