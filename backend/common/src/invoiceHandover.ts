export const HANDOVER_HISTORY_PAGE_SIZE = 20;

export const LEGACY_INVOICE_HANDOVER_COLUMNS = [
  'Änderung', 'Nachweis-ID', 'Belegart', 'Belegdatum neu', 'Belegnummer neu', 'Referenz neu', 'Geschäftspartner neu',
  'Bauvorhaben neu', 'Nettobetrag EUR neu', 'Status neu',
  'Belegdatum bisher', 'Belegnummer bisher', 'Referenz bisher', 'Geschäftspartner bisher', 'Bauvorhaben bisher',
  'Nettobetrag EUR bisher', 'Status bisher',
] as const;

export const INVOICE_HANDOVER_REVIEW_FIELDS = ['Belegdatum', 'Belegnummer', 'Referenz', 'Geschäftspartner', 'Bauvorhaben', 'Nettobetrag EUR', 'Status',
  'Fällig am', 'Bauvorhabennummern', 'Steuerbehandlung', 'Umsatzsteuer EUR', 'Bruttobetrag EUR', 'Belegnachweis', 'Belegdatei', 'Beleg SHA-256'] as const;
export const INVOICE_HANDOVER_COLUMNS = ['Änderung', 'Nachweis-ID', 'Belegart',
  ...INVOICE_HANDOVER_REVIEW_FIELDS.map(field => field + ' neu'), ...INVOICE_HANDOVER_REVIEW_FIELDS.map(field => field + ' bisher')];

export const INVOICE_HANDOVER_REVIEW_PAGE_SIZE = 20;
export const INVOICE_HANDOVER_REVIEW_FILTERS = ['Alle', 'Neu', 'Geändert', 'Entfallen'] as const;
export const INVOICE_HANDOVER_FILE_SIZE_LIMIT = 20 * 1024 * 1024;
export type InvoiceHandoverEvidenceSide = 'previous' | 'current';
export type InvoiceHandoverEvidence = { filename: string; sha256: string };
export type InvoiceHandoverReviewFilter = typeof INVOICE_HANDOVER_REVIEW_FILTERS[number];
export type InvoiceHandoverReviewEntry = {
  key: string;
  change: Exclude<InvoiceHandoverReviewFilter, 'Alle'>;
  kind: 'INCOMING' | 'OUTGOING';
  documentDate: string;
  number: string;
  partner: string;
  projects: string;
  netAmount: string;
  evidence?: Record<InvoiceHandoverEvidenceSide, InvoiceHandoverEvidence | null>;
  fields: Array<{ field: typeof INVOICE_HANDOVER_REVIEW_FIELDS[number]; previous: string; current: string }>;
};

export type InvoiceHandoverReviewQuery = { page: number; filter: InvoiceHandoverReviewFilter; search: string };
export type InvoiceHandoverReviewResult = { total: number; entries: InvoiceHandoverReviewEntry[] };

export function safeInvoiceHandoverFilename(filename: string) {
  const normal = filename.normalize('NFKC').replace(/[^a-zA-Z0-9._ -]+/g, '_').replace(/^[. ]+|[. ]+$/g, '');
  const extension = /\.[a-zA-Z0-9]{1,8}$/.exec(normal)?.[0] ?? '';
  const stem = normal.slice(0, normal.length - extension.length).slice(0, 80).trim();
  return (stem || 'Beleg') + extension;
}

export function invoiceHandoverEvidenceFilename(revision: number, side: InvoiceHandoverEvidenceSide, filename: string) {
  return `V${revision}-${side === 'previous' ? 'Bisher' : 'Neu'}-${safeInvoiceHandoverFilename(filename)}`;
}

export function releasedInvoiceFilename(number: string, format: 'pdf' | 'xml') {
  return `Rechnung-${number.replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 100)}.${format}`;
}

export function invoiceHandoverFilename(period: string, revision: number, id: string) {
  return `Rechnungsuebergabe-${period}-v${revision}-${id.slice(0, 13)}.csv`;
}

export function invoiceHandoverBundleFilename(period: string, revision: number, id: string) {
  return `Rechnungsuebergabe-${period}-v${revision}-${id.slice(0, 13)}.zip`;
}

const datevHandoverStem = (period: string, revision: number, id: string) =>
  `DATEV-Belege-${period}-v${revision}-${id.slice(0, 13)}`;

export function datevInvoiceHandoverFilename(period: string, revision: number, id: string, part = 1, total = 1) {
  const suffix = total > 1 ? `-Teil-${part}-von-${total}` : '';
  return datevHandoverStem(period, revision, id) + suffix + '.zip';
}

export function datevInvoiceHandoverManifestFilename(period: string, revision: number, id: string) {
  return datevHandoverStem(period, revision, id) + '-Belegliste.csv';
}

export const DATEV_HANDOVER_MANIFEST_COLUMNS = [
  'Änderung', 'Nachweis-ID', 'Belegnummer', 'DATEV-Status', 'Originaldatei', 'ZIP-Paket', 'Datei im ZIP', 'DATEV-Beleg-ID', 'SHA-256',
] as const;

export type DatevInvoiceHandoverPreview = {
  pdfCount: number;
  newWithoutPdfCount: number;
  oversizedPdfCount: number;
  parts: Array<{ pdfCount: number }>;
};

const bankFields = ['Bankdatum', 'Bankreferenz', 'CAMT-Einzelumsatz', 'Belegnummer', 'Lieferanten-Rechnungsnummer',
  'Geschäftspartner', 'Bankbetrag EUR', 'Skonto EUR', 'Bankbuchung-ID'] as const;
export const BANK_HANDOVER_COLUMNS = ['Änderung', 'Nachweis-ID', 'Zahlungsart',
  ...bankFields.map(field => field + ' neu'), ...bankFields.map(field => field + ' bisher')];

export function bankHandoverFilename(period: string, revision: number, id: string) {
  return `Banknachweis-Uebergabe-${period}-v${revision}-${id.slice(0, 13)}.csv`;
}
