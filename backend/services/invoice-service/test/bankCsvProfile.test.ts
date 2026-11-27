import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bankDefinitionHash, parseBankCsvDefinition, parseBankProfileInput, presentBankProfile } from '../src/domain/bankCsvProfile';
import { parseBankSourceInput, parseBankStatementCsv } from '../src/domain/bankStatement';
const now = new Date('2026-10-04T12:00:00Z');
const definition = parseBankCsvDefinition({ schemaVersion: 1, separator: ';', columns: { bookingId: 'Referenz', bookingDate: 'Tag', name: 'Partner', purpose: 'Text', amount: 'Umsatz', currency: 'Devise' }, ignoredHeaders: ['Valuta'] });
const csv = 'Devise;Referenz;Umsatz;Valuta;Text;Partner;Tag\nEUR;TX-1;-1.234,56;2026-10-04;Material;Labor;04.10.2026';
test('CSV profiles map six exact required headers and explicitly ignore only the declared bounded extras', () => {
  const row = parseBankStatementCsv(csv, now, definition)[0]; assert.equal(row.bookingId, 'TX-1'); assert.equal(row.amount, '-1234.56'); assert.equal(row.name, 'Labor');
  assert.throws(() => parseBankStatementCsv(csv, now));
  for (const bad of [csv.replace('Referenz', 'referenz'), csv.replace('Valuta;', ''), csv.replace('Tag\n', 'Tag;Neu\n').replace('04.10.2026', '04.10.2026;EXTRA'), csv.replace('Valuta', 'Partner'), csv.replace('EUR', 'USD'), csv.replace('TX-1', '')]) assert.throws(() => parseBankStatementCsv(bad, now, definition));
});
test('profile delimiter is explicit even when quoted header labels contain other delimiters', () => {
  const mapped = { ...definition, columns: { ...definition.columns, name: 'Partner, Name' } };
  assert.equal(parseBankStatementCsv(csv.replace('Partner', '"Partner, Name"'), now, mapped)[0].name, 'Labor');
  assert.throws(() => parseBankStatementCsv(csv.replaceAll(';', '\t'), now, definition));
});
test('mapping definitions reject ambiguity, controls, extra options, defaults and missing stable IDs', () => {
  for (const bad of [{ ...definition, defaultCurrency: 'EUR' }, { ...definition, ignoredHeaders: ['Devise'] }, { ...definition, ignoredHeaders: ['Valuta', 'Valuta'] }, { ...definition, separator: '|' }, { ...definition, columns: { ...definition.columns, bookingId: '' } }, { ...definition, columns: { ...definition.columns, name: 'Tag' } }, { ...definition, columns: { ...definition.columns, name: 'Text\nInjection' } }, { ...definition, ignoredHeaders: Array.from({ length: 27 }, (_, i) => 'Extra' + i) }]) assert.throws(() => parseBankCsvDefinition(bad));
  assert.equal(bankDefinitionHash(parseBankCsvDefinition({ ...definition, ignoredHeaders: ['Z', 'A'] })), bankDefinitionHash(parseBankCsvDefinition({ ...definition, ignoredHeaders: ['A', 'Z'] })));
});
test('profile creation binds the complete canonical definition and import requires a matched ID/hash pair', () => {
  const input = { name: 'Laborprofil', definition, confirmation: 'SAVE_BANK_CSV_PROFILE', idempotencyKey: 'profile-key-123' }; const parsed = parseBankProfileInput(input);
  for (const patch of [{ organizationId: 'other' }, { createdBy: 'forged' }, { confirmation: false }, { name: ' bad ' }]) assert.throws(() => parseBankProfileInput({ ...input, ...patch }));
  const source = { accountIban: 'DE89370400440532013000', fileName: 'bank.csv', sourceCsv: csv };
  const profiled = parseBankSourceInput({ ...source, profileId: 'profile-id', expectedProfileSha256: parsed.definitionSha256 }); assert.notEqual(profiled.requestHash, parseBankSourceInput(source).requestHash);
  for (const patch of [{ profileId: 'profile-id' }, { expectedProfileSha256: parsed.definitionSha256 }, { profileId: null, expectedProfileSha256: null }]) assert.throws(() => parseBankSourceInput({ ...source, ...patch }));
});
test('historic profiles fail closed when their mapping is corrupted rather than reinterpret saved money', () => {
  const saved = { id: 'profile-id', organizationId: 'org', name: 'Labor', definition, definitionSha256: bankDefinitionHash(definition), createdBy: 'actor', createdAt: now };
  assert.equal(presentBankProfile(saved).sha256, saved.definitionSha256);
  assert.throws(() => presentBankProfile({ ...saved, definition: { ...definition, columns: { ...definition.columns, amount: 'Total' } } }));
});
