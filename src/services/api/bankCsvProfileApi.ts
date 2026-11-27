import { apiClient } from '@/services/apiClient';

export const bankProfileFields = ['bookingId', 'bookingDate', 'name', 'purpose', 'amount', 'currency'] as const;
export type BankProfileField = typeof bankProfileFields[number];
export interface BankCsvDefinition { schemaVersion: 1; separator: ';' | ',' | '\t'; columns: Record<BankProfileField, string>; ignoredHeaders: string[] }
export interface BankProfileSummary { id: string; name: string; sha256: string }
export interface BankCsvProfile extends BankProfileSummary { schemaVersion: 1; organizationId: string; definition: BankCsvDefinition; createdBy: string; createdAt: string }
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
// Intentionally reject control characters in user-supplied CSV header labels.
// eslint-disable-next-line no-control-regex
const label = (value: unknown, max: number): value is string => typeof value === 'string' && value.length > 0 && value.length <= max && value === value.trim() && !/[\x00-\x1f\x7f]/.test(value);
const invalid = (): never => { throw new Error('bank_profile_response_invalid'); };
export function validateBankDefinition(value: unknown): BankCsvDefinition {
  if (!record(value) || Object.keys(value).length !== 4 || value.schemaVersion !== 1 || ![';', ',', '\t'].includes(value.separator as string) || !record(value.columns) || Object.keys(value.columns).length !== 6
    || !bankProfileFields.every(field => label((value.columns as Record<string, unknown>)[field], 100)) || !Array.isArray(value.ignoredHeaders) || value.ignoredHeaders.length > 26 || !value.ignoredHeaders.every(name => label(name, 100))) return invalid();
  const columns = Object.fromEntries(bankProfileFields.map(field => [field, (value.columns as Record<string, string>)[field]])) as BankCsvDefinition['columns'];
  const headers = [...Object.values(columns), ...value.ignoredHeaders];
  if (new Set(headers).size !== headers.length) return invalid();
  return { schemaVersion: 1, separator: value.separator as BankCsvDefinition['separator'], columns, ignoredHeaders: [...value.ignoredHeaders].sort() };
}
export function isBankProfileSummary(value: unknown): value is BankProfileSummary {
  return record(value) && typeof value.id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value.id) && label(value.name, 80) && typeof value.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.sha256);
}
export function validateBankProfile(value: unknown, organizationId: string): BankCsvProfile {
  if (!record(value) || !isBankProfileSummary(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || !label(value.createdBy, 128) || typeof value.createdAt !== 'string' || !Number.isFinite(Date.parse(value.createdAt))) return invalid();
  validateBankDefinition(value.definition);
  return value as unknown as BankCsvProfile;
}
const prefix = '/invoices/bank-csv-profiles';
export async function listBankProfiles(organizationId: string): Promise<BankCsvProfile[]> {
  const response = await apiClient.get<{ data: unknown }>(prefix, { retries: 0 }); const data = response.data;
  if (!record(data) || data.schemaVersion !== 1 || data.organizationId !== organizationId || !Array.isArray(data.profiles) || data.profiles.length > 50) return invalid();
  const profiles = data.profiles.map(value => validateBankProfile(value, organizationId));
  if (new Set(profiles.map(row => row.id)).size !== profiles.length || new Set(profiles.map(row => row.sha256)).size !== profiles.length || new Set(profiles.map(row => row.name)).size !== profiles.length) return invalid();
  return profiles;
}
export async function createBankProfile(organizationId: string, name: string, definition: BankCsvDefinition, idempotencyKey: string) {
  const canonical = validateBankDefinition(definition);
  const response = await apiClient.post<{ data: unknown; replayed: unknown }>(prefix, { name, definition: canonical, idempotencyKey, confirmation: 'SAVE_BANK_CSV_PROFILE' }, { retries: 0 });
  const data = validateBankProfile(response.data, organizationId);
  if (data.name !== name || JSON.stringify(validateBankDefinition(data.definition)) !== JSON.stringify(canonical) || typeof response.replayed !== 'boolean') return invalid();
  return { data, replayed: response.replayed };
}
