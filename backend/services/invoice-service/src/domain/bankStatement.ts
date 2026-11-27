import { berlinToday } from './invoicePayments';
import { parseBankCsvDefinition, type BankCsvDefinition } from './bankCsvProfile';
import { BankStatementError, sha256 } from './bankStatementCommon';
export { BankStatementError, sha256 } from './bankStatementCommon';

export const bankSourceByteLimit = 256 * 1024;
export const bankRowLimit = 500;
export const bankEntryLimit = 5000;
export const bankImportLimit = 1000;
export function bankSourceFormat(fileName: string) {
  if (/\.csv$/i.test(fileName)) return 'CSV' as const;
  if (/\.(?:xml|camt|camt053)$/i.test(fileName)) return 'CAMT_053' as const;
  return null;
}
export function normalizeBankIban(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 64) return null;
  const value = input.replace(/\s/g, '').toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(value)) return null;
  let remainder = 0;
  for (const character of value.slice(4) + value.slice(0, 4)) {
    for (const digit of character >= 'A' ? String(character.charCodeAt(0) - 55) : character) remainder = (remainder * 10 + Number(digit)) % 97;
  }
  return remainder === 1 ? value : null; // Format/checksum only, not account ownership.
}
export const normalizeBankText = (value: string, max: number, multiline = false) => {
  const normalized = value.trim().replace(/\r\n?/g, '\n');
  if (normalized.length > max || (multiline ? /[\x00-\x09\x0b-\x1f\x7f]/ : /[\x00-\x1f\x7f]/).test(normalized)) return null;
  return normalized;
};
export function parseBankSourceInput(body: unknown, write = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BankStatementError('bank_input_invalid');
  const row = body as Record<string, unknown>;
  const allowed = ['accountIban', 'fileName', 'sourceCsv', 'sourceXml', 'profileId', 'expectedProfileSha256', ...(write ? ['confirmation', 'idempotencyKey', 'expectedSourceSha256'] : [])];
  const accountIban = normalizeBankIban(row.accountIban);
  const fileName = typeof row.fileName === 'string' ? normalizeBankText(row.fileName, 150) : null;
  const sourceFormat = fileName ? bankSourceFormat(fileName) : null;
  const sourceText = sourceFormat === 'CSV' && row.sourceXml === undefined ? row.sourceCsv : sourceFormat === 'CAMT_053' && row.sourceCsv === undefined ? row.sourceXml : null;
  if (Object.keys(row).some(key => !allowed.includes(key)) || !accountIban || !fileName || !sourceFormat || /[\\/]/.test(fileName)
    || typeof sourceText !== 'string' || !sourceText.length) throw new BankStatementError('bank_input_invalid');
  if (Buffer.byteLength(sourceText, 'utf8') > bankSourceByteLimit) throw new BankStatementError('bank_file_limit', 413);
  const sourceSha256 = sha256(sourceText);
  const hasProfile = row.profileId !== undefined || row.expectedProfileSha256 !== undefined;
  if (sourceFormat === 'CAMT_053' && hasProfile) throw new BankStatementError('bank_camt_profile_invalid');
  if (hasProfile && (typeof row.profileId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(row.profileId) || typeof row.expectedProfileSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(row.expectedProfileSha256))) throw new BankStatementError('bank_profile_invalid');
  const profileId = hasProfile ? row.profileId as string : null; const profileSha256 = hasProfile ? row.expectedProfileSha256 as string : null;
  if (write && (row.confirmation !== 'IMPORT_BANK_STATEMENT_FOR_REVIEW' || typeof row.idempotencyKey !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(row.idempotencyKey)
    || row.expectedSourceSha256 !== sourceSha256)) throw new BankStatementError('bank_confirmation_invalid');
  return { accountIban, fileName, sourceText, sourceFormat, sourceSha256, profileId, profileSha256,
    idempotencyKey: write ? row.idempotencyKey as string : '', requestHash: sha256(JSON.stringify({ accountIban, fileName, sourceSha256,
      ...(hasProfile ? { profileId, profileSha256 } : {}), ...(sourceFormat === 'CAMT_053' ? { sourceFormat } : {}) })) };
}

// Explicit contract: no missing-column guesses, silent skipped records or rounded money.
const columns: Record<string, string> = {
  'buchungs-id': 'bookingId', 'booking-id': 'bookingId', 'transaction-id': 'bookingId',
  datum: 'bookingDate', date: 'bookingDate', name: 'name', counterparty: 'name',
  verwendungszweck: 'purpose', purpose: 'purpose', betrag: 'amount', amount: 'amount',
  währung: 'currency', waehrung: 'currency', currency: 'currency',
};
function csvRecords(source: string, separator: string): string[][] {
  const records: string[][] = []; let row: string[] = []; let cell = ''; let state: 'plain' | 'quoted' | 'closed' = 'plain';
  const finishCell = () => { row.push(cell.trim()); cell = ''; state = 'plain'; };
  const finishRow = () => { finishCell(); if (row.length > 1 || row.some(Boolean)) records.push(row); row = []; if (records.length > bankRowLimit + 1) throw new BankStatementError('bank_row_limit', 413); };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (state === 'quoted') {
      if (c === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') state = 'closed';
      else cell += c;
    } else if (c === separator) finishCell();
    else if (c === '\r' || c === '\n') { if (c === '\r' && source[i + 1] === '\n') i++; finishRow(); }
    else if (c === '"' && state === 'plain' && !cell.trim()) { cell = ''; state = 'quoted'; }
    else if (c === '"' || (state === 'closed' && !/\s/.test(c))) throw new BankStatementError('bank_csv_invalid');
    else if (state !== 'closed') cell += c;
    if (cell.length > 2000 || row.length > 32) throw new BankStatementError('bank_csv_invalid');
  }
  if (state === 'quoted') throw new BankStatementError('bank_csv_invalid');
  if (cell || row.length || state === 'closed') finishRow();
  return records;
}
export type CamtBatch = {
  detailStatus: 'complete' | 'partial' | 'aggregate';
  transactionCount: number | null;
  details: { amount: string | null; name: string; purpose: string }[];
};
export type ParsedBankRow = { rowNumber: number; bookingId: string; bookingDate: string; name: string; purpose: string; amount: string; currency: 'EUR'; contentSha256: string; camtBatch?: CamtBatch };
function amount(value: string): string | null {
  // Decimal comma or decimal point; grouped German values require an explicit decimal comma.
  const compact = value.trim();
  if (!/^[+-]?(?:\d{1,16}(?:[.,]\d{1,2})?|\d{1,3}(?:\.\d{3})+[,]\d{1,2})$/.test(compact)) return null;
  const normalized = compact.includes(',') ? compact.replace(/\./g, '').replace(',', '.') : compact;
  const [whole, fraction = ''] = normalized.replace(/^[+-]/, '').split('.');
  if (whole.length > 16) return null;
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return cents === 0n ? null : `${compact.startsWith('-') ? '-' : ''}${BigInt(whole)}.${fraction.padEnd(2, '0')}`;
}
export function parseBankEntryFields(row: Record<string, string>, rowNumber: number, maxDate: string, camtBatch?: CamtBatch): ParsedBankRow {
  const fail = (code: string): never => { throw new BankStatementError(code, 400, rowNumber + 1); };
  if (!/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(row.bookingId)) return fail('bank_booking_id_invalid');
  let bookingDate = row.bookingDate;
  if (/^\d{2}\.\d{2}\.\d{4}$/.test(bookingDate)) bookingDate = bookingDate.slice(6) + '-' + bookingDate.slice(3, 5) + '-' + bookingDate.slice(0, 2);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bookingDate) || bookingDate < '1900-01-01' || bookingDate > maxDate || !Number.isFinite(Date.parse(bookingDate + 'T00:00:00Z'))
    || new Date(bookingDate + 'T00:00:00Z').toISOString().slice(0, 10) !== bookingDate) return fail('bank_date_invalid');
  const name = normalizeBankText(row.name, 200); const purpose = normalizeBankText(row.purpose, 1000, true); const parsedAmount = amount(row.amount);
  if (name === null || purpose === null || !parsedAmount) return fail('bank_row_invalid');
  if (row.currency !== 'EUR') return fail('bank_currency_unsupported');
  const values = { bookingId: row.bookingId, bookingDate, name, purpose, amount: parsedAmount, currency: 'EUR' as const, ...(camtBatch ? { camtBatch } : {}) };
  return { rowNumber, ...values, contentSha256: sha256(JSON.stringify(values)) };
}
export function parseBankStatementCsv(source: string, now = new Date(), profile?: BankCsvDefinition): ParsedBankRow[] {
  if (Buffer.byteLength(source, 'utf8') > bankSourceByteLimit) throw new BankStatementError('bank_file_limit', 413);
  const clean = source.replace(/^\uFEFF/, '');
  // The required header names contain no separator characters; refuse ambiguous detection.
  const header = clean.split(/\r?\n/, 1)[0];
  const definition = profile ? parseBankCsvDefinition(profile) : undefined;
  const separators = definition ? [definition.separator] : [';', ',', '\t'].filter(value => header.includes(value));
  if (separators.length !== 1) throw new BankStatementError('bank_header_invalid');
  const records = csvRecords(clean, separators[0]);
  const headers = records[0];
  const fields = headers?.map(value => definition ? Object.entries(definition.columns).find(([, name]) => name === value)?.[0] ?? null : columns[value.toLocaleLowerCase('de-DE')]);
  if (!headers || !fields || (definition
    ? headers.length !== 6 + definition.ignoredHeaders.length || new Set(headers).size !== headers.length || headers.some((name, i) => !fields[i] && !definition.ignoredHeaders.includes(name)) || new Set(fields.filter(Boolean)).size !== 6
    : fields.length !== 6 || fields.some(value => !value) || new Set(fields).size !== 6)) throw new BankStatementError('bank_header_invalid');
  if (records.length < 2) throw new BankStatementError('bank_rows_empty');
  const seen = new Set<string>();
  const maxDate = berlinToday(now);
  return records.slice(1).map((cells, index) => {
    const fail = (code: string): never => { throw new BankStatementError(code, 400, index + 2); };
    if (cells.length !== fields.length) return fail('bank_row_invalid');
    const row = Object.fromEntries(fields.flatMap((field, i) => field ? [[field, cells[i]]] : []));
    const parsed = parseBankEntryFields(row, index + 1, maxDate);
    if (seen.has(parsed.bookingId)) return fail('bank_booking_id_duplicate'); seen.add(parsed.bookingId);
    return parsed;
  });
}
