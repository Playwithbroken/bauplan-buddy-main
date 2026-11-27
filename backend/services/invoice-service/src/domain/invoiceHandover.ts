import { INVOICE_HANDOVER_COLUMNS, INVOICE_HANDOVER_REVIEW_FIELDS, INVOICE_HANDOVER_REVIEW_PAGE_SIZE, LEGACY_INVOICE_HANDOVER_COLUMNS,
  type InvoiceHandoverEvidence, type InvoiceHandoverReviewQuery, type InvoiceHandoverReviewResult } from '@bauplan/common';
import { csvText } from './managementCsv';
import { collectHandoverChanges, HandoverError, handoverRowLimit, readSnapshot, renderHandover, type HandoverLayout } from './accountingHandover';

export const documentExportLimit = handoverRowLimit;
export type InvoiceAccountingDetail = {
  dueDate: string;
  projectNumbers: string;
  taxTreatment: '' | 'STANDARD' | 'REVERSE_CHARGE_13B';
  taxAmount: string;
  grossAmount: string;
  evidence: 'Lieferantenoriginal' | 'Freigegebenes PDF' | 'Storno-XML' | 'Teilstorno-XML' | 'Interne Anzahlungsverrechnung' | 'Dateinachweis fehlt';
  filename: string;
  sha256: string;
};
export type InvoiceExportRow = {
  key: string;
  kind: 'OUTGOING' | 'INCOMING';
  documentDate: string;
  number: string;
  reference: string;
  partner: string;
  projects: string;
  netAmount: string;
  status: string;
  accounting?: InvoiceAccountingDetail;
};

const baseFields = (row: InvoiceExportRow) => [row.documentDate, row.number, row.reference, row.partner, row.projects, row.netAmount, row.status];
const detailKeys = ['dueDate', 'projectNumbers', 'taxTreatment', 'taxAmount', 'grossAmount', 'evidence', 'filename', 'sha256'] as const;
const detailFields = (detail?: InvoiceAccountingDetail) => detailKeys.map(key => detail?.[key] ?? '');
const rowFields = (row: InvoiceExportRow) => [...baseFields(row), ...detailFields(row.accounting)];
export const invoiceExportLabel = (kind: InvoiceExportRow['kind']) => kind === 'OUTGOING' ? 'Ausgangsrechnung' : 'Eingangsrechnung';
export const exportMoney = (amount: string) => amount.replace('.', ',');
export function invoiceExportCells(row: InvoiceExportRow) {
  return [
    csvText(row.documentDate), csvText(row.number), csvText(row.reference), csvText(row.partner), csvText(row.projects),
    exportMoney(row.netAmount), csvText(row.status),
  ];
}
const date = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
  && new Date(value).toISOString().slice(0, 10) === value;
const money = (value: string) => /^-?(?:0|[1-9]\d{0,29})\.\d{2}$/.test(value);
const cents = (value: string) => BigInt(value.replace('.', ''));
export const invoiceEvidenceHash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const fileEvidence = ['Lieferantenoriginal', 'Freigegebenes PDF', 'Storno-XML', 'Teilstorno-XML'] as const;
function validAccounting(row: InvoiceExportRow) {
  const detail = row.accounting;
  if (detail === undefined) return true;
  if (!detail || typeof detail !== 'object' || Object.keys(detail).length !== detailKeys.length || !detailKeys.every(key => typeof detail[key] === 'string')
    || (detail.dueDate !== '' && !date(detail.dueDate)) || !['', 'STANDARD', 'REVERSE_CHARGE_13B'].includes(detail.taxTreatment)) return false;
  const numbers = (detail.taxAmount === '' && detail.grossAmount === '') || (money(detail.taxAmount) && money(detail.grossAmount)
    && cents(row.netAmount) + cents(detail.taxAmount) === cents(detail.grossAmount));
  if (!numbers) return false;
  if (fileEvidence.some(kind => kind === detail.evidence)) return !!detail.filename.trim() && invoiceEvidenceHash(detail.sha256);
  return ['Interne Anzahlungsverrechnung', 'Dateinachweis fehlt'].includes(detail.evidence) && !detail.filename && !detail.sha256;
}

function isInvoiceExportRow(input: unknown): input is InvoiceExportRow {
  const row = input as InvoiceExportRow;
  return !!row && (row.kind === 'OUTGOING' || row.kind === 'INCOMING')
    && typeof row.key === 'string' && row.key.startsWith(row.kind + ':') && baseFields(row).every(field => typeof field === 'string')
    && money(row.netAmount) && date(row.documentDate) && validAccounting(row);
}
export function readInvoiceSnapshot(value: unknown) {
  return readSnapshot(value, isInvoiceExportRow);
}

const invoiceLayout: HandoverLayout<InvoiceExportRow> = {
  columns: INVOICE_HANDOVER_COLUMNS, label: row => invoiceExportLabel(row.kind), fields: rowFields,
  cells: row => [...invoiceExportCells(row), ...detailFields(row.accounting).map((field, index) =>
    field === '' ? '' : index === 3 || index === 4 ? exportMoney(field) : csvText(field))],
};
export function renderInvoiceHandover(before: InvoiceExportRow[], current: InvoiceExportRow[]) {
  if (!current.every(isInvoiceExportRow)) throw new HandoverError('invoice_handover_source_invalid', 503);
  return renderHandover(before, current, invoiceLayout);
}

const legacyLayout: HandoverLayout<InvoiceExportRow> = {
  columns: LEGACY_INVOICE_HANDOVER_COLUMNS, label: row => invoiceExportLabel(row.kind), fields: baseFields, cells: invoiceExportCells,
};

/** Rebuild the change list from the immutable snapshots and match it to the archived CSV. */
export function invoiceHandoverFileChanges(before: InvoiceExportRow[], current: InvoiceExportRow[], csv: string) {
  const legacy = csv.startsWith('\uFEFF' + LEGACY_INVOICE_HANDOVER_COLUMNS.join(';') + '\r\n');
  const layout = legacy ? legacyLayout : invoiceLayout;
  if (renderHandover(before, current, layout).csv !== csv) throw new HandoverError('invoice_bundle_snapshot_mismatch', 503);
  const withoutAccounting = (rows: InvoiceExportRow[]): InvoiceExportRow[] =>
    rows.map(({ accounting: _accounting, ...row }) => row);
  return collectHandoverChanges(legacy ? withoutAccounting(before) : before, legacy ? withoutAccounting(current) : current, layout.fields);
}

const normalizeSearch = (value: string) => value.normalize('NFKC').toLocaleLowerCase('de-DE');
function matchesSearch(row: InvoiceExportRow | null, term: string) {
  return row && [row.number, row.reference, row.partner, row.projects, row.accounting?.projectNumbers]
    .some(field => field && normalizeSearch(field).includes(term));
}

function archivedEvidence(row: InvoiceExportRow | null): InvoiceHandoverEvidence | null {
  const detail = row?.accounting;
  return detail?.sha256 ? { filename: detail.filename, sha256: detail.sha256 } : null;
}

export function reviewInvoiceHandover(before: InvoiceExportRow[], current: InvoiceExportRow[], csv: string,
  { page, filter, search }: InvoiceHandoverReviewQuery): InvoiceHandoverReviewResult {
  const term = normalizeSearch(search);
  const changes = invoiceHandoverFileChanges(before, current, csv)
    .filter(change => (filter === 'Alle' || change.kind === filter)
      && (!term || matchesSearch(change.current, term) || matchesSearch(change.previous, term)));
  const offset = (page - 1) * INVOICE_HANDOVER_REVIEW_PAGE_SIZE;
  return {
    total: changes.length,
    entries: changes.slice(offset, offset + INVOICE_HANDOVER_REVIEW_PAGE_SIZE).map(change => {
      const { key, kind, documentDate, number, partner, projects, netAmount } = change.current ?? change.previous;
      const previous = change.previous ? rowFields(change.previous) : [];
      const current = change.current ? rowFields(change.current) : [];
      const fields = INVOICE_HANDOVER_REVIEW_FIELDS.flatMap((field, index) => {
        const oldValue = previous[index] ?? '';
        const newValue = current[index] ?? '';
        return oldValue === newValue ? [] : [{ field, previous: oldValue, current: newValue }];
      });
      return { key, change: change.kind, kind, documentDate, number, partner, projects, netAmount,
        evidence: { previous: archivedEvidence(change.previous), current: archivedEvidence(change.current) }, fields };
    }),
  };
}
