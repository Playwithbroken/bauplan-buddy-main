import { BankStatementError, sha256 } from './bankStatementCommon';

export const bankProfileLimit = 50;
export const bankProfileFields = ['bookingId', 'bookingDate', 'name', 'purpose', 'amount', 'currency'] as const;
export type BankProfileField = typeof bankProfileFields[number];
export type BankCsvDefinition = { schemaVersion: 1; separator: ';' | ',' | '\t'; columns: Record<BankProfileField, string>; ignoredHeaders: string[] };
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const label = (value: unknown, max: number): value is string => typeof value === 'string' && value === value.trim() && value.length > 0 && value.length <= max && !/[\x00-\x1f\x7f]/.test(value);
export function parseBankCsvDefinition(value: unknown): BankCsvDefinition {
  if (!record(value) || Object.keys(value).length !== 4 || value.schemaVersion !== 1 || ![';', ',', '\t'].includes(value.separator as string)
    || !record(value.columns) || Object.keys(value.columns).length !== 6 || !bankProfileFields.every(field => label((value.columns as Record<string, unknown>)[field], 100))
    || !Array.isArray(value.ignoredHeaders) || value.ignoredHeaders.length > 26 || !value.ignoredHeaders.every(header => label(header, 100))) throw new BankStatementError('bank_profile_invalid');
  const columns = Object.fromEntries(bankProfileFields.map(field => [field, (value.columns as Record<string, string>)[field]])) as Record<BankProfileField, string>;
  const headers = [...Object.values(columns), ...value.ignoredHeaders];
  // Exact, case-sensitive headers. No fallback currency, derived ID or inferred sign.
  if (new Set(headers).size !== headers.length) throw new BankStatementError('bank_profile_invalid');
  return { schemaVersion: 1, separator: value.separator as BankCsvDefinition['separator'], columns, ignoredHeaders: [...value.ignoredHeaders].sort() };
}
export const bankDefinitionHash = (definition: BankCsvDefinition) => sha256(JSON.stringify(definition));
export function parseBankProfileInput(body: unknown) {
  if (!record(body) || Object.keys(body).some(key => !['name', 'definition', 'confirmation', 'idempotencyKey'].includes(key)) || !label(body.name, 80)
    || body.confirmation !== 'SAVE_BANK_CSV_PROFILE' || typeof body.idempotencyKey !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(body.idempotencyKey)) throw new BankStatementError('bank_profile_invalid');
  const definition = parseBankCsvDefinition(body.definition); const definitionSha256 = bankDefinitionHash(definition);
  return { name: body.name, definition, definitionSha256, idempotencyKey: body.idempotencyKey, requestHash: sha256(JSON.stringify({ name: body.name, definitionSha256 })) };
}
export function presentBankProfile(saved: { id: string; organizationId: string; name: string; definition: unknown; definitionSha256: string; createdBy: string; createdAt: Date }) {
  try {
    const definition = parseBankCsvDefinition(saved.definition);
    if (!label(saved.name, 80) || bankDefinitionHash(definition) !== saved.definitionSha256) throw new Error('invalid');
    return { schemaVersion: 1 as const, id: saved.id, organizationId: saved.organizationId, name: saved.name, definition, sha256: saved.definitionSha256, createdBy: saved.createdBy, createdAt: saved.createdAt.toISOString() };
  } catch { throw new BankStatementError('bank_profile_integrity_invalid', 503); }
}
