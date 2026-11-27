import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bankRowLimit, BankStatementError, normalizeBankIban, parseBankSourceInput, parseBankStatementCsv, sha256 } from '../src/domain/bankStatement';
const now = new Date('2026-10-03T12:00:00Z');
const header = 'Buchungs-ID;Datum;Name;Verwendungszweck;Betrag;Währung';
const csv = header + '\nTX-1;03.10.2026;Laborkunde;RE-TEST;0,10;EUR\nTX-2;2026-10-02;Lieferant;Material;-1.234,56;EUR';
const input = { accountIban: 'DE89 3704 0044 0532 0130 00', fileName: 'labor.csv', sourceCsv: csv };
const expectCode = (source: string, code: string) => assert.throws(() => parseBankStatementCsv(source, now), (error: unknown) => error instanceof BankStatementError && error.code === code);
test('bank source requires a stable checked account, bounded original CSV and explicit hash-bound confirmation', () => {
  const parsed = parseBankSourceInput(input); assert.equal(parsed.accountIban, 'DE89370400440532013000'); assert.equal(parsed.sourceSha256, sha256(csv));
  assert.equal(normalizeBankIban('DE89370400440532013001'), null); assert.equal(normalizeBankIban('xx'), null);
  const write = { ...input, idempotencyKey: 'bank-test-key', confirmation: 'IMPORT_BANK_STATEMENT_FOR_REVIEW', expectedSourceSha256: parsed.sourceSha256 };
  assert(parseBankSourceInput(write, true));
  for (const patch of [{ confirmation: null }, { expectedSourceSha256: 'a'.repeat(64) }, { organizationId: 'other' }, { importedBy: 'fake' }, { fileName: '../evil.csv' }, { sourceCsv: 'x'.repeat(262145) }]) assert.throws(() => parseBankSourceInput({ ...write, ...patch }, true));
});
test('bank CSV preserves stable booking IDs and exact signed decimal cents without locale guesses', () => {
  const rows = parseBankStatementCsv(csv, now); assert.equal(rows[0].amount, '0.10'); assert.equal(rows[1].amount, '-1234.56'); assert.equal(rows[0].bookingDate, '2026-10-03');
  const reordered = 'amount,currency,purpose,date,counterparty,transaction-id\n"+0.20",EUR,Reference,2026-10-03,Customer,TX3';
  assert.equal(parseBankStatementCsv(reordered, now)[0].amount, '0.20');
  assert.equal(parseBankStatementCsv(header + '\nTX;2026-10-03;;;9999999999999999.99;EUR', now)[0].amount, '9999999999999999.99');
  for (const value of ['0', '0,00', '-0.00', '1.234', '1,234', '1e2', 'NaN', '12,345.00', '10000000000000000.00', '2€']) expectCode(header + `\nTX;2026-10-03;Name;Ref;${value};EUR`, 'bank_row_invalid');
});
test('quoted multiline purpose, escaped quotes, separators, UTF-8 BOM and CRLF are lossless', () => {
  const source = '\uFEFF' + header + '\r\nTX;03.10.2026;"A; B";"RE-1\r\nText ""zwei""";0,30;EUR\r\n';
  const row = parseBankStatementCsv(source, now)[0]; assert.equal(row.name, 'A; B'); assert.equal(row.purpose, 'RE-1\nText "zwei"');
  assert.notEqual(sha256(source), sha256(source.replace(/^\uFEFF/, '')));
  const comparable = parseBankStatementCsv(header + '\nTX;2026-10-03;"A; B";"RE-1\nText ""zwei""";0.30;EUR', now)[0]; assert.equal(row.contentSha256, comparable.contentSha256);
});
test('invalid CSV never silently skips a bad record or guesses a missing column', () => {
  expectCode(header + '\n;;;;;', 'bank_booking_id_invalid');
  for (const suffix of ['\nTX;2026-10-03;Name;Ref;0,10', '\nTX;2026-10-03;Name;Ref;0,10;EUR;Extra', '\nTX;2026-10-03;Name;"Ref;0,10;EUR', '\nTX;2026-10-03;Name;"Ref"bad;0,10;EUR']) expectCode(header + suffix, suffix.includes('"') ? 'bank_csv_invalid' : 'bank_row_invalid');
  expectCode(header.replace('Buchungs-ID', 'Unbekannt') + '\nTX;2026-10-03;;;0,10;EUR', 'bank_header_invalid');
  expectCode(header.replace('Name', 'Datum') + '\nTX;2026-10-03;;;0,10;EUR', 'bank_header_invalid');
  expectCode(csv + '\nTX-1;2026-10-03;;;0,10;EUR', 'bank_booking_id_duplicate');
  expectCode(header + '\n;2026-10-03;;;0,10;EUR', 'bank_booking_id_invalid');
  expectCode(csv.replace('EUR', 'USD'), 'bank_currency_unsupported');
  expectCode(csv.replace('03.10.2026', '30.02.2026'), 'bank_date_invalid');
  expectCode(csv.replace('03.10.2026', '04.10.2026'), 'bank_date_invalid');
});
test('bank date uses Berlin today and row/file limits reject the entire source', () => {
  assert.equal(parseBankStatementCsv(csv, new Date('2026-10-02T22:01:00Z')).length, 2);
  assert.throws(() => parseBankStatementCsv(csv, new Date('2026-10-02T21:59:00Z')));
  const source = header + Array.from({ length: bankRowLimit + 1 }, (_, i) => `\nTX${i};2026-10-03;;;0,10;EUR`).join(''); expectCode(source, 'bank_row_limit');
  expectCode('x'.repeat(262145), 'bank_file_limit'); expectCode(header, 'bank_rows_empty');
});
