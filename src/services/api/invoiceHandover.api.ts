import { BANK_HANDOVER_COLUMNS, DATEV_HANDOVER_MANIFEST_COLUMNS, HANDOVER_HISTORY_PAGE_SIZE, INVOICE_HANDOVER_COLUMNS,
  INVOICE_HANDOVER_FILE_SIZE_LIMIT, INVOICE_HANDOVER_REVIEW_FIELDS, INVOICE_HANDOVER_REVIEW_FILTERS, INVOICE_HANDOVER_REVIEW_PAGE_SIZE,
  LEGACY_INVOICE_HANDOVER_COLUMNS, type DatevInvoiceHandoverPreview, type InvoiceHandoverReviewEntry,
  type InvoiceHandoverEvidenceSide, type InvoiceHandoverReviewQuery, type InvoiceHandoverReviewResult } from '../../../backend/common/src/invoiceHandover';
import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

export type HandoverPeriod = { year: number; month?: number };
export type InvoiceHandover = {
  id: string; revision: number; previousId: string | null; preparedAt: string; finishedAt: string | null;
  addedCount: number; changedCount: number; removedCount: number;
};
export type InvoiceHandoverState = {
  schemaVersion: 1; organizationId: string; kind?: HandoverKind; period: string; confirmed: InvoiceHandover | null; pending: InvoiceHandover | null;
};
export type HandoverKind = 'INVOICES' | 'BANK';
type ConfirmedHandover = InvoiceHandover & { finishedAt: string; confirmedBy: string | null };
export type HandoverHistoryPage = { entries: ConfirmedHandover[]; nextBeforeRevision: number | null };
export const handoverPeriodKey = ({ year, month }: HandoverPeriod) => year + (month === undefined ? '' : '-' + String(month).padStart(2, '0'));
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const uuid = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
const count = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 5000;
const date = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
function validVersion(value: unknown, confirmed: boolean): value is InvoiceHandover {
  return record(value) && uuid(value.id) && typeof value.revision === 'number' && Number.isSafeInteger(value.revision) && value.revision > 0
    && (value.revision === 1 ? value.previousId === null : uuid(value.previousId) && value.previousId !== value.id)
    && date(value.preparedAt) && (confirmed ? date(value.finishedAt) : value.finishedAt === null)
    && count(value.addedCount) && count(value.changedCount) && count(value.removedCount)
    && (value.addedCount + value.changedCount + value.removedCount) > 0
    && (value.revision > 1 || (!value.changedCount && !value.removedCount));
}
function readState(value: unknown, organizationId: string, period: HandoverPeriod, kind: HandoverKind): InvoiceHandoverState {
  if (!record(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || value.period !== handoverPeriodKey(period)
    || (value.kind !== kind && !(kind === 'INVOICES' && value.kind === undefined))) {
    throw new Error('invoice_handover_invalid');
  }
  const { confirmed, pending } = value;
  if (confirmed !== null && !validVersion(confirmed, true)) throw new Error('invoice_handover_invalid');
  if (pending !== null && (!validVersion(pending, false) || pending.previousId !== ((confirmed as InvoiceHandover | null)?.id ?? null)
    || pending.revision !== ((confirmed as InvoiceHandover | null)?.revision ?? 0) + 1)) throw new Error('invoice_handover_invalid');
  return value as unknown as InvoiceHandoverState;
}

function validHistoryEntry(value: unknown): value is ConfirmedHandover {
  return record(value) && (value.confirmedBy === null || (typeof value.confirmedBy === 'string' && value.confirmedBy.trim().length > 0))
    && validVersion(value, true);
}

function readHistory(value: unknown, organizationId: string, period: HandoverPeriod, kind: HandoverKind, beforeRevision: number | null): HandoverHistoryPage {
  const invalid = new Error('invoice_handover_history_invalid');
  if (!record(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || value.period !== handoverPeriodKey(period)
    || value.kind !== kind || value.beforeRevision !== beforeRevision || !Array.isArray(value.entries)
    || value.entries.length > HANDOVER_HISTORY_PAGE_SIZE || !value.entries.every(validHistoryEntry)) throw invalid;
  const entries = value.entries as ConfirmedHandover[];
  const first = entries[0], last = entries[entries.length - 1];
  if ((beforeRevision !== null && (first?.revision ?? 0) !== beforeRevision - 1)
    || new Set(entries.map(row => row.id)).size !== entries.length
    || entries.some((row, index) => {
      const previous = entries[index + 1];
      return previous && (row.revision !== previous.revision + 1 || row.previousId !== previous.id);
    })) throw invalid;
  const expectedNext = last && last.revision > 1 ? last.revision : null;
  if (value.nextBeforeRevision !== expectedNext || (expectedNext !== null && entries.length !== HANDOVER_HISTORY_PAGE_SIZE)) throw invalid;
  return { entries, nextBeforeRevision: expectedNext };
}

function createHandoverApi(kind: HandoverKind) {
  const bank = kind === 'BANK';
  const path = `/invoices/management-report/${bank ? 'bank' : 'invoice'}-handovers`;
  const headers = (bank ? [BANK_HANDOVER_COLUMNS] : [INVOICE_HANDOVER_COLUMNS, LEGACY_INVOICE_HANDOVER_COLUMNS])
    .map(columns => columns.join(';') + '\r\n');
  const confirmationKind = bank ? 'BANK_HANDOVER' : 'INVOICE_HANDOVER';
  return {
    async list(organizationId: string, period: HandoverPeriod, options?: ApiRequestOptions) {
      const response = await apiClient.get<{ data: unknown }>(path, { ...options, params: period, retries: 0 });
      return readState(response.data, organizationId, period, kind);
    },
    async history(organizationId: string, period: HandoverPeriod, beforeRevision: number | null, options?: ApiRequestOptions) {
      const response = await apiClient.get<{ data: unknown }>(path + '/history',
        { ...options, params: { ...period, beforeRevision: beforeRevision ?? undefined }, retries: 0 });
      return readHistory(response.data, organizationId, period, kind, beforeRevision);
    },
    async prepare(organizationId: string, period: HandoverPeriod, expectedConfirmedId: string | null, options?: ApiRequestOptions) {
      const response = await apiClient.post<{ data: unknown; unchanged: unknown }>(path, { expectedConfirmedId }, { ...options, params: period, retries: 0, timeout: 35000 });
      const state = readState(response.data, organizationId, period, kind);
      if (typeof response.unchanged !== 'boolean' || response.unchanged === Boolean(state.pending)) throw new Error('invoice_handover_invalid');
      return { state, unchanged: response.unchanged };
    },
    async finish(organizationId: string, period: HandoverPeriod, id: string, action: 'confirm' | 'discard', options?: ApiRequestOptions) {
      const confirmation = action === 'confirm' ? `CONFIRM_${confirmationKind}_SENT` : `DISCARD_${confirmationKind}`;
      const response = await apiClient.post<{ data: unknown }>(`${path}/${encodeURIComponent(id)}/${action}`, { confirmation },
        { ...options, params: period, retries: 0, timeout: 35000 });
      return readState(response.data, organizationId, period, kind);
    },
    async download(period: HandoverPeriod, entry: InvoiceHandover, options?: ApiRequestOptions) {
      const csv = await apiClient.get<unknown>(`${path}/${encodeURIComponent(entry.id)}/csv`, { ...options, params: period, retries: 0, timeout: 35000 });
      if (typeof csv !== 'string') throw new Error('invoice_handover_csv_invalid');
      const body = csv.replace(/^\uFEFF/, '');
      const expectedLines = entry.addedCount + entry.changedCount + entry.removedCount + 2;
      if (!headers.some(header => body.startsWith(header)) || !body.endsWith('\r\n') || body.split('\r\n').length !== expectedLines) {
        throw new Error('invoice_handover_csv_invalid');
      }
      return new Blob(['\uFEFF', body], { type: 'text/csv;charset=utf-8' });
    },
  };
}

export const { list: listInvoiceHandover, history: listInvoiceHandoverHistory, prepare: prepareInvoiceHandover,
  finish: finishInvoiceHandover, download: downloadInvoiceHandover } = createHandoverApi('INVOICES');
export const bankHandoverApi = createHandoverApi('BANK');

const invoiceVersionPath = (entry: InvoiceHandover) =>
  `/invoices/management-report/invoice-handovers/${encodeURIComponent(entry.id)}`;

function validReviewEvidence(value: unknown) {
  return value === null || (record(value) && typeof value.filename === 'string' && value.filename.trim().length > 0 &&
    typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.sha256));
}

function validReviewEntry(value: unknown): value is InvoiceHandoverReviewEntry {
  if (!record(value) || !INVOICE_HANDOVER_REVIEW_FILTERS.slice(1).some(change => change === value.change) ||
      (value.kind !== 'INCOMING' && value.kind !== 'OUTGOING') || typeof value.key !== 'string' || !value.key.startsWith(value.kind + ':') ||
      typeof value.documentDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.documentDate) ||
      typeof value.netAmount !== 'string' || !/^-?\d{1,30}\.\d{2}$/.test(value.netAmount) ||
      typeof value.number !== 'string' || typeof value.partner !== 'string' || typeof value.projects !== 'string' ||
      !Array.isArray(value.fields) || value.fields.length < 1 || value.fields.length > INVOICE_HANDOVER_REVIEW_FIELDS.length) return false;
  const { evidence } = value;
  if (evidence !== undefined && (!record(evidence) || !validReviewEvidence(evidence.current) || !validReviewEvidence(evidence.previous) ||
      (value.change === 'Neu' && evidence.previous !== null) || (value.change === 'Entfallen' && evidence.current !== null))) return false;
  return value.fields.every(field => record(field) && INVOICE_HANDOVER_REVIEW_FIELDS.some(label => label === field.field) &&
    typeof field.previous === 'string' && typeof field.current === 'string' && field.previous !== field.current) &&
    new Set(value.fields.map(field => field.field)).size === value.fields.length;
}

export async function readInvoiceHandoverReview(organizationId: string, period: HandoverPeriod, entry: InvoiceHandover,
  query: InvoiceHandoverReviewQuery, options?: ApiRequestOptions): Promise<InvoiceHandoverReviewResult> {
  const { data } = await apiClient.get<{ data: unknown }>(`${invoiceVersionPath(entry)}/review`,
    { ...options, params: { ...period, ...query }, retries: 0, timeout: 65000 });
  const available = { Alle: entry.addedCount + entry.changedCount + entry.removedCount,
    Neu: entry.addedCount, Geändert: entry.changedCount, Entfallen: entry.removedCount }[query.filter];
  if (!record(data) || data.schemaVersion !== 1 || data.organizationId !== organizationId || data.period !== handoverPeriodKey(period) ||
      data.id !== entry.id || data.revision !== entry.revision || data.page !== query.page || data.filter !== query.filter || data.search !== query.search ||
      typeof data.total !== 'number' || !Number.isSafeInteger(data.total) || data.total < 0 || data.total > available ||
      (!query.search && data.total !== available) || !Array.isArray(data.entries) ||
      data.entries.length !== Math.max(0, Math.min(INVOICE_HANDOVER_REVIEW_PAGE_SIZE, data.total - (query.page - 1) * INVOICE_HANDOVER_REVIEW_PAGE_SIZE)) ||
      !data.entries.every(row => validReviewEntry(row) && (query.filter === 'Alle' || row.change === query.filter)) ||
      new Set(data.entries.map(row => row.key)).size !== data.entries.length) {
    throw new Error('invoice_handover_review_invalid');
  }
  return { entries: data.entries, total: data.total };
}

export async function downloadInvoiceHandoverEvidence(period: HandoverPeriod, entry: InvoiceHandover,
  key: string, side: InvoiceHandoverEvidenceSide, options?: ApiRequestOptions) {
  const blob = await apiClient.get<unknown>(`${invoiceVersionPath(entry)}/review/${encodeURIComponent(key)}/file/${side}`,
    { ...options, params: period, retries: 0, timeout: 65000 });
  if (!(blob instanceof Blob) || blob.type !== 'application/octet-stream' || blob.size < 1 || blob.size > INVOICE_HANDOVER_FILE_SIZE_LIMIT) {
    throw new Error('invoice_handover_evidence_invalid');
  }
  return blob;
}

export async function readDatevInvoiceHandover(period: HandoverPeriod, entry: InvoiceHandover, options?: ApiRequestOptions) {
  const { data } = await apiClient.get<{ data?: DatevInvoiceHandoverPreview }>(
    `${invoiceVersionPath(entry)}/datev`, { ...options, params: period, retries: 0 });
  const isCount = (value: number) => Number.isSafeInteger(value) && value >= 0;
  if (!data || !isCount(data.pdfCount) || !isCount(data.newWithoutPdfCount) || !isCount(data.oversizedPdfCount) ||
      data.pdfCount + data.newWithoutPdfCount + data.oversizedPdfCount !== entry.addedCount ||
      !Array.isArray(data.parts) || data.parts.length > data.pdfCount ||
      !data.parts.every(part => part && isCount(part.pdfCount) && part.pdfCount > 0) ||
      data.parts.reduce((sum, part) => sum + part.pdfCount, 0) !== data.pdfCount) {
    throw new Error('invoice_datev_preview_invalid');
  }
  return data;
}

async function downloadInvoiceHandoverZip(period: HandoverPeriod, entry: InvoiceHandover, format: string, options?: ApiRequestOptions) {
  const zip = await apiClient.get<unknown>(`${invoiceVersionPath(entry)}/${format}`,
    { ...options, params: period, retries: 0, timeout: 65000 });
  if (!(zip instanceof ArrayBuffer) || zip.byteLength < 22 || new DataView(zip).getUint32(0, true) !== 0x04034b50) {
    throw new Error('invoice_handover_zip_invalid');
  }
  return new Blob([zip], { type: 'application/zip' });
}

export function downloadInvoiceHandoverBundle(period: HandoverPeriod, entry: InvoiceHandover, options?: ApiRequestOptions) {
  return downloadInvoiceHandoverZip(period, entry, 'zip', options);
}

export function downloadDatevInvoiceHandover(period: HandoverPeriod, entry: InvoiceHandover, part: number, options?: ApiRequestOptions) {
  return downloadInvoiceHandoverZip(period, entry, `datev-zip/${part}`, options);
}

export async function downloadDatevInvoiceHandoverManifest(period: HandoverPeriod, entry: InvoiceHandover, options?: ApiRequestOptions) {
  const csv = await apiClient.get<unknown>(`${invoiceVersionPath(entry)}/datev-manifest`,
    { ...options, params: period, retries: 0, timeout: 65000 });
  if (typeof csv !== 'string') throw new Error('invoice_datev_manifest_invalid');
  const body = csv.replace(/^\uFEFF/, '');
  const lines = body.split('\r\n');
  if (lines[0] !== DATEV_HANDOVER_MANIFEST_COLUMNS.join(';') || lines.at(-1) !== '' ||
      lines.length !== entry.addedCount + entry.changedCount + entry.removedCount + 2) {
    throw new Error('invoice_datev_manifest_invalid');
  }
  return new Blob(['\uFEFF', body], { type: 'text/csv;charset=utf-8' });
}
