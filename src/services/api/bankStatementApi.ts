import { apiClient, type ApiRequestOptions } from '@/services/apiClient';
import { isBankProfileSummary, type BankProfileSummary } from './bankCsvProfileApi';

export const bankCsvByteLimit = 256 * 1024;
export type BankSource = { accountIban: string; fileName: string } & (
  { sourceCsv: string; sourceXml?: never; profileId?: string; expectedProfileSha256?: string }
  | { sourceXml: string; sourceCsv?: never; profileId?: never; expectedProfileSha256?: never }
);
export type BankSourceFormat = 'CSV' | 'CAMT_053';
export function bankFileFormat(fileName: string): BankSourceFormat | null {
  if (/\.csv$/i.test(fileName)) return 'CSV';
  if (/\.(?:xml|camt|camt053)$/i.test(fileName)) return 'CAMT_053';
  return null;
}
export interface BankCamtBatch {
  detailStatus: 'complete' | 'partial' | 'aggregate';
  transactionCount: number | null;
  details: { amount: string | null; name: string; purpose: string }[];
}
export interface BankPreviewEntry { rowNumber: number; bookingId: string; bookingDate: string; name: string; purpose: string; amount: string; currency: 'EUR'; contentSha256: string; duplicate: boolean; entryId?: string; camtBatch?: BankCamtBatch }
export interface BankPreview {
  schemaVersion: 1; organizationId: string; accountIban: string; fileName: string; sourceSha256: string; profile: BankProfileSummary | null; sourceFormat?: BankSourceFormat;
  rowCount: number; newCount: number; duplicateCount: number; creditsAmount: string; debitsAmount: string; entries: BankPreviewEntry[];
}
export interface BankImportMetadata { id: string; organizationId: string; accountIban: string; fileName: string; sourceSha256: string; profile: BankProfileSummary | null; sourceFormat?: BankSourceFormat; rowCount: number; newCount: number; duplicateCount: number; importedBy: string; createdAt: string }
export type BankImport = BankPreview & BankImportMetadata;
export interface BankImportList { schemaVersion: 1; organizationId: string; page: number; total: number; imports: BankImportMetadata[] }
export interface BankReconciliationRow { entryId: string; confirmedAmount: string; remainingAmount: string }
export interface BankEntrySourceKey { entryId: string; bookingId: string; bookingDate: string; detailNumber: number | null }
export interface BankEntrySource {
  schemaVersion: 1; organizationId: string; entryId: string; bookingId: string; bookingDate: string; currency: 'EUR';
  amount: string; name: string; purpose: string; batch: boolean;
  detail: { number: number; amount: string; name: string; purpose: string } | null;
  accountSuffix: string; sourceFormat: BankSourceFormat; fileName: string; sourceSha256: string; importedAt: string;
}
const prefix = '/invoices/bank-statement-imports';
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const invalid = (): never => { throw new Error('bank_response_invalid'); };
const hash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const money = (value: unknown): value is string => typeof value === 'string' && /^-?(?:0|[1-9]\d{0,18})\.\d{2}$/.test(value) && value !== '-0.00';
const cents = (value: string) => BigInt(value.replace('.', ''));
const date = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01' && Number.isFinite(Date.parse(value + 'T00:00:00Z')) && new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
const bankText = (value: Record<string, unknown>) => typeof value.name === 'string' && value.name.length <= 200
  && typeof value.purpose === 'string' && value.purpose.length <= 1000;
function validCamtBatch(value: unknown, total: bigint) {
  if (!record(value) || !Array.isArray(value.details) || value.details.length > 500) return false;
  const { detailStatus, transactionCount, details } = value;
  if (transactionCount !== null && (typeof transactionCount !== 'number' || !Number.isSafeInteger(transactionCount)
    || transactionCount < 1 || transactionCount < details.length)) return false;
  let known = 0n;
  let missingAmount = false;
  for (const detail of details) {
    if (!record(detail) || typeof detail.name !== 'string' || detail.name.length > 200
      || typeof detail.purpose !== 'string' || detail.purpose.length > 1000) return false;
    if (detail.amount === null) { missingAmount = true; continue; }
    if (!money(detail.amount)) return false;
    const amount = cents(detail.amount);
    if (amount === 0n || (amount > 0n) !== (total > 0n)) return false;
    known += amount;
  }
  if (total > 0n ? known > total : known < total) return false;
  const allListed = transactionCount === details.length && !missingAmount;
  if (detailStatus === 'complete') return allListed && known === total;
  if (detailStatus === 'partial') return details.length > 0 && !allListed;
  return detailStatus === 'aggregate' && details.length === 0;
}
function formatMatches(value: Record<string, unknown>) {
  const format = typeof value.fileName === 'string' ? bankFileFormat(value.fileName) : null;
  if (format === 'CSV') return value.sourceFormat === undefined || value.sourceFormat === 'CSV';
  return format === 'CAMT_053' && value.sourceFormat === 'CAMT_053' && value.profile === null;
}
function base(value: unknown, organizationId: string): value is Record<string, unknown> {
  return record(value) && value.organizationId === organizationId && typeof value.accountIban === 'string' && /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value.accountIban)
    && typeof value.fileName === 'string' && value.fileName.length > 0 && value.fileName.length <= 150 && hash(value.sourceSha256) && (value.profile === null || isBankProfileSummary(value.profile)) && formatMatches(value)
    && Number.isInteger(value.rowCount) && Number(value.rowCount) >= 1 && Number(value.rowCount) <= 500 && Number.isInteger(value.newCount) && Number(value.newCount) >= 0
    && Number.isInteger(value.duplicateCount) && Number(value.duplicateCount) >= 0 && Number(value.newCount) + Number(value.duplicateCount) === value.rowCount;
}
function metadata(value: unknown, organizationId: string): value is BankImportMetadata {
  return base(value, organizationId) && typeof value.id === 'string' && Boolean(value.id) && typeof value.importedBy === 'string' && Boolean(value.importedBy)
    && typeof value.createdAt === 'string' && Number.isFinite(Date.parse(value.createdAt));
}
export function validateBankPreview(value: unknown, organizationId: string): BankPreview {
  if (!base(value, organizationId) || value.schemaVersion !== 1 || !money(value.creditsAmount) || !money(value.debitsAmount) || !Array.isArray(value.entries) || value.entries.length !== value.rowCount) return invalid();
  let credits = 0n; let debits = 0n; let duplicate = 0; const seen = new Set<string>(); const ids = new Set<string>();
  for (const [index, row] of value.entries.entries()) {
    if (!record(row) || row.rowNumber !== index + 1 || typeof row.bookingId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(row.bookingId) || seen.has(row.bookingId)
      || !date(row.bookingDate) || typeof row.name !== 'string' || row.name.length > 200 || typeof row.purpose !== 'string' || row.purpose.length > 1000
      || !money(row.amount) || cents(row.amount) === 0n || row.currency !== 'EUR' || !hash(row.contentSha256) || typeof row.duplicate !== 'boolean'
      || (row.entryId !== undefined && (typeof row.entryId !== 'string' || !row.entryId || ids.has(row.entryId))) || (row.duplicate && !row.entryId)) return invalid();
    seen.add(row.bookingId); if (typeof row.entryId === 'string') ids.add(row.entryId);
    const amount = cents(row.amount);
    if (row.camtBatch !== undefined && (value.sourceFormat !== 'CAMT_053' || !validCamtBatch(row.camtBatch, amount))) return invalid();
    if (amount > 0n) credits += amount; else debits += amount; if (row.duplicate) duplicate++;
  }
  if (credits !== cents(value.creditsAmount) || debits !== cents(value.debitsAmount) || duplicate !== value.duplicateCount) return invalid();
  return value as unknown as BankPreview;
}
export function validateBankImport(value: unknown, organizationId: string, id?: string): BankImport {
  const preview = validateBankPreview(value, organizationId);
  if (!metadata(value, organizationId) || (id !== undefined && value.id !== id) || preview.entries.some(row => !row.entryId)) return invalid();
  return value as BankImport;
}
export async function previewBankStatement(organizationId: string, input: BankSource) {
  const response = await apiClient.post<{ data: unknown }>(prefix + '/preview', input, { retries: 0 });
  const data = validateBankPreview(response.data, organizationId);
  if (data.accountIban !== input.accountIban.replace(/\s/g, '').toUpperCase() || data.fileName !== input.fileName.trim() || !profileMatches(data, input)) return invalid();
  return data;
}
export async function importBankStatement(organizationId: string, input: BankSource, expectedSourceSha256: string, idempotencyKey: string) {
  const response = await apiClient.post<{ data: unknown; replayed: unknown }>(prefix, { ...input, expectedSourceSha256, idempotencyKey, confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW' }, { retries: 0 });
  const data = validateBankImport(response.data, organizationId);
  if (data.sourceSha256 !== expectedSourceSha256 || data.accountIban !== input.accountIban.replace(/\s/g, '').toUpperCase() || typeof response.replayed !== 'boolean'
    || (data.sourceFormat ?? 'CSV') !== bankFileFormat(input.fileName.trim()) || !profileMatches(data, input)) return invalid();
  return { data, replayed: response.replayed };
}
export async function getBankImport(organizationId: string, id: string) {
  const response = await apiClient.get<{ data: unknown }>(`${prefix}/${encodeURIComponent(id)}`, { retries: 0 });
  return validateBankImport(response.data, organizationId, id);
}
export async function getBankImportReconciliation(saved: BankImport, signal?: AbortSignal): Promise<BankReconciliationRow[]> {
  const { data } = await apiClient.get<{ data: unknown }>(`${prefix}/${encodeURIComponent(saved.id)}/reconciliation`, { signal, retries: 0 });
  if (!record(data) || data.schemaVersion !== 1 || data.organizationId !== saved.organizationId || data.importId !== saved.id
    || data.sourceSha256 !== saved.sourceSha256 || !Array.isArray(data.rows) || data.rows.length !== saved.entries.length) return invalid();
  return data.rows.map((row, index) => {
    const entry = saved.entries[index];
    if (!record(row) || typeof row.entryId !== 'string' || row.entryId !== entry.entryId
      || !money(row.confirmedAmount) || !money(row.remainingAmount)) return invalid();
    const confirmed = cents(row.confirmedAmount), remaining = cents(row.remainingAmount);
    if (confirmed < 0n || remaining < 0n || confirmed + remaining !== cents(entry.amount.replace(/^-/, ''))) return invalid();
    return { entryId: row.entryId, confirmedAmount: row.confirmedAmount, remainingAmount: row.remainingAmount };
  });
}
export async function getBankEntrySource(organizationId: string, selection: BankEntrySourceKey, options?: ApiRequestOptions): Promise<BankEntrySource> {
  const { entryId, bookingId, bookingDate, detailNumber } = selection;
  const { data } = await apiClient.get<{ data: unknown }>(`/invoices/bank-statement-entries/${encodeURIComponent(entryId)}/source`,
    { ...options, params: detailNumber === null ? undefined : { detailNumber }, retries: 0 });
  if (!record(data) || data.schemaVersion !== 1 || data.organizationId !== organizationId || data.entryId !== entryId
    || data.bookingId !== bookingId || data.bookingDate !== bookingDate || !date(data.bookingDate) || data.currency !== 'EUR'
    || !money(data.amount) || cents(data.amount) === 0n || !bankText(data)
    || typeof data.accountSuffix !== 'string' || !/^[A-Z0-9]{4}$/.test(data.accountSuffix)
    || typeof data.fileName !== 'string' || data.fileName.length > 150 || /[\\/]/.test(data.fileName)
    || !bankFileFormat(data.fileName) || bankFileFormat(data.fileName) !== data.sourceFormat
    || !hash(data.sourceSha256) || typeof data.importedAt !== 'string' || !Number.isFinite(Date.parse(data.importedAt))
    || typeof data.batch !== 'boolean' || (data.batch && data.sourceFormat !== 'CAMT_053')) return invalid();
  if (detailNumber === null) {
    if (data.detail !== null) return invalid();
  } else {
    const detail = data.detail;
    if (!data.batch || !record(detail) || detail.number !== detailNumber || !money(detail.amount) || !bankText(detail)) return invalid();
    const total = cents(data.amount);
    const amount = cents(detail.amount);
    if (amount === 0n || (total > 0n ? amount < 0n || amount > total : amount > 0n || amount < total)) return invalid();
  }
  return data as unknown as BankEntrySource;
}
const profileMatches = (data: BankPreview, input: BankSource) => input.profileId === undefined && input.expectedProfileSha256 === undefined ? data.profile === null : data.profile?.id === input.profileId && data.profile?.sha256 === input.expectedProfileSha256;
export async function listBankImports(organizationId: string, page = 0): Promise<BankImportList> {
  const response = await apiClient.get<{ data: unknown }>(prefix, { params: { page }, retries: 0 }); const data = response.data;
  if (!record(data) || data.schemaVersion !== 1 || data.organizationId !== organizationId || data.page !== page || !Number.isInteger(data.total) || Number(data.total) < 0 || Number(data.total) > 1000
    || !Array.isArray(data.imports) || data.imports.length !== Math.max(0, Math.min(20, Number(data.total) - page * 20)) || !data.imports.every(row => metadata(row, organizationId)) || new Set(data.imports.map(row => row.id)).size !== data.imports.length) return invalid();
  return data as unknown as BankImportList;
}
