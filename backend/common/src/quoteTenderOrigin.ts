import { POSITION_TITLE_MAX } from './positionText';

export type TenderPdfPages = { start: number; end: number };

export interface QuoteTenderOrigin {
  schemaVersion: 1;
  sourceLabel: string;
  format: 'text' | 'gaeb' | 'pdf' | 'tabular';
  method: 'selection' | 'dictation';
  ordinal: string;
  title: string;
  description: string;
  quantity: number | null;
  unit: string | null;
  type: 'normal' | 'optional';
  pdfPages?: TenderPdfPages;
  pdfOcr?: true;
}

export function tenderPositionQuoteTitle(item: Pick<QuoteTenderOrigin, 'ordinal' | 'title'> & { type: 'normal' | 'optional' | 'note' }) {
  const prefix = item.ordinal ? `${item.ordinal} · ` : '';
  const tag = item.type === 'optional' ? ' [Bedarfsposition]' : '';
  return `${prefix}${item.title}`.slice(0, POSITION_TITLE_MAX - tag.length).trimEnd() + tag;
}

export function tenderComparisonTitle(origin: QuoteTenderOrigin | null | undefined, title: string, description: string) {
  if (origin?.type !== 'normal' || title !== `${origin.ordinal} · ${origin.title}` || description.trim() !== origin.description.trim()) return undefined;
  return origin.title;
}

export function sanitizeTenderOriginText(value: string) {
  // eslint-disable-next-line no-control-regex -- Preserve line breaks while stripping other control and bidi formatting characters.
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '');
}
const boundedText = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.length <= limit && sanitizeTenderOriginText(value) === value;
const label = (value: unknown, limit: number): value is string =>
  boundedText(value, limit) && value.trim().length > 0 && !/[\r\n\t\u0085\u2028\u2029]/.test(value);

export const QUOTE_TENDER_ORIGINAL_BYTES = 10 * 1024 * 1024;
export const QUOTE_TENDER_CONTENT_TYPE = 'application/vnd.bauplan.quote-with-tender+json';

export interface QuoteTenderFile {
  fileName: string;
  sha256: string;
  byteSize: number;
}

export type QuoteTenderUpload = QuoteTenderFile & { contentBase64: string };
export type QuoteTenderOriginal = QuoteTenderFile & { id: string };

export function tenderFileName(name: string) {
  const cleaned = sanitizeTenderOriginText(name.split(/[/\\]/).at(-1) ?? '').replace(/[<>:"|?*\r\n\t\u0085\u2028\u2029]/g, '_').trim();
  const extension = cleaned.match(/\.[a-z0-9]{1,6}$/i)?.[0] ?? '';
  return cleaned.length <= 180 ? cleaned : cleaned.slice(0, 180 - extension.length) + extension;
}

export function readQuoteTenderFile(value: unknown): QuoteTenderFile | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { fileName, byteSize, sha256 } = value as Record<string, unknown>;
  if (!label(fileName, 180) || tenderFileName(fileName) !== fileName ||
    !/\.(?:pdf|[xdp]8\d|xml|xlsx?|csv|txt)$/i.test(fileName) || typeof byteSize !== 'number' ||
    !Number.isSafeInteger(byteSize) || byteSize < 1 || byteSize > QUOTE_TENDER_ORIGINAL_BYTES ||
    typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) return null;
  return { fileName, byteSize, sha256 };
}

export const quoteTenderFileKey = (file: QuoteTenderFile) => `${file.sha256}:${file.fileName}`;

export const isTenderOriginalId = (id: unknown): id is string => typeof id === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);

export function readQuoteTenderOriginal(input: unknown): QuoteTenderOriginal | null {
  const file = readQuoteTenderFile(input);
  const id = file ? (input as Record<string, unknown>).id : null;
  return file && isTenderOriginalId(id) ? { ...file, id } : null;
}

function readTenderPdfPages(input: unknown): TenderPdfPages | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { start, end } = input as Record<string, unknown>;
  return typeof start === 'number' && typeof end === 'number' && Number.isSafeInteger(start) && Number.isSafeInteger(end) &&
    start > 0 && end >= start ? { start, end } : null;
}

export const tenderPdfPageLabel = ({ start, end }: TenderPdfPages) => start === end ? `PDF-Seite ${start}` : `PDF-Seiten ${start}–${end}`;

/** A bounded snapshot of the imported position, as read by the client. */
export function readQuoteTenderOrigin(input: unknown): QuoteTenderOrigin | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const { schemaVersion, sourceLabel, format, method, ordinal, title, description, quantity, unit, type, pdfPages, pdfOcr } = input as Record<string, unknown>;
  if (schemaVersion !== 1 || !label(sourceLabel, 180) || /[/\\]/.test(sourceLabel) ||
    (format !== 'text' && format !== 'gaeb' && format !== 'pdf' && format !== 'tabular') ||
    (method !== 'selection' && method !== 'dictation') ||
    !label(ordinal, 64) || !/^\d+(?:\.\d+)*$/.test(ordinal) ||
    !label(title, 200) || !boundedText(description, 4000) ||
    (quantity !== null && (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity < 0 || quantity > 1000000)) ||
    (unit !== null && !label(unit, 24)) || (type !== 'normal' && type !== 'optional')) return null;
  const pages = readTenderPdfPages(pdfPages);
  if (pdfPages !== undefined && (format !== 'pdf' || !pages)) return null;
  if (pdfOcr !== undefined && (pdfOcr !== true || !pages)) return null;
  return { schemaVersion, sourceLabel, format, method, ordinal, title, description,
    quantity: typeof quantity === 'number' ? quantity : null, unit: typeof unit === 'string' ? unit : null, type,
    ...(pages ? { pdfPages: pages } : {}), ...(pdfOcr === true ? { pdfOcr } : {}) };
}
