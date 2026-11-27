import { apiClient } from '@/services/apiClient';

export type CompanyStorageMode = 'cloud' | 'self-hosted' | 'local';
export interface StorageInstallation {
  id: string; mode: Exclude<CompanyStorageMode, 'local'>;
  operator: string; region: string; documents: string; authentication: string;
}
export interface CompanyStorageStatus {
  configured: boolean;
  installation: StorageInstallation | null;
  confirmation: { version: 1; installation: StorageInstallation; confirmedAt: string } | null;
  migrationRequired: boolean;
}

const record = (raw: unknown): raw is Record<string, unknown> => Boolean(raw) && typeof raw === 'object' && !Array.isArray(raw);
// eslint-disable-next-line no-control-regex -- Public labels deliberately reject JSON control characters.
const text = (raw: unknown): raw is string => typeof raw === 'string' && raw.trim().length > 0 && raw.length <= 200 && !/[\u0000-\u001f\u007f]/u.test(raw);
function installation(raw: unknown): StorageInstallation | null {
  if (!record(raw) || typeof raw.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{2,99}$/.test(raw.id) ||
    !['cloud', 'self-hosted'].includes(String(raw.mode)) || !text(raw.operator) || !text(raw.region) || !text(raw.documents) || !text(raw.authentication)) return null;
  return { id: raw.id, mode: raw.mode as StorageInstallation['mode'], operator: raw.operator, region: raw.region, documents: raw.documents, authentication: raw.authentication };
}
function status(raw: unknown): CompanyStorageStatus {
  if (!record(raw) || typeof raw.configured !== 'boolean' || typeof raw.migrationRequired !== 'boolean') throw new Error('Die Speicherangaben sind unvollständig.');
  const current = installation(raw.installation);
  if (raw.configured !== Boolean(current)) throw new Error('Die Speicheranbindung konnte nicht bestätigt werden.');
  let confirmation: CompanyStorageStatus['confirmation'] = null;
  if (raw.confirmation !== null) {
    const saved = record(raw.confirmation) ? raw.confirmation : null;
    const selected = saved && installation(saved.installation);
    if (!saved || saved.version !== 1 || !selected || typeof saved.confirmedAt !== 'string' || !Number.isFinite(Date.parse(saved.confirmedAt)) ||
      !current || JSON.stringify(selected) !== JSON.stringify(current) || raw.migrationRequired) throw new Error('Der gespeicherte Speicherort passt nicht zur Installation.');
    confirmation = { version: 1, installation: selected, confirmedAt: saved.confirmedAt };
  }
  return { configured: raw.configured, installation: current, confirmation, migrationRequired: raw.migrationRequired };
}

export const companyStorageApi = {
  async get(): Promise<CompanyStorageStatus> {
    const current = apiClient.captureIdentity();
    const response = await apiClient.get<{ data: unknown }>('/auth/storage', { retries: 0, cache: 'no-store' });
    if (!current()) throw new Error('Die Firmensitzung hat gewechselt.');
    return status(response.data);
  },
  async confirm(expectedInstallation: StorageInstallation): Promise<CompanyStorageStatus> {
    const current = apiClient.captureIdentity();
    const response = await apiClient.post<{ data: unknown }>('/auth/storage/confirm', {
      mode: expectedInstallation.mode, installationId: expectedInstallation.id, expectedInstallation, confirmation: 'CONFIRM_COMPANY_STORAGE',
    }, { retries: 0 });
    if (!current()) throw new Error('Die Firmensitzung hat gewechselt.');
    const next = status(response.data);
    if (!next.confirmation || JSON.stringify(next.installation) !== JSON.stringify(expectedInstallation)) throw new Error('Der gewählte Speicherort wurde nicht bestätigt.');
    return next;
  },
};
