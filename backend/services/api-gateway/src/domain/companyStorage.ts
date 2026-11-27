export type CompanyStorageMode = 'cloud' | 'self-hosted';

export interface StorageInstallation {
  id: string;
  mode: CompanyStorageMode;
  operator: string;
  region: string;
  documents: string;
  authentication: string;
}

export interface StorageConfirmation {
  version: 1;
  installation: StorageInstallation;
  confirmedAt: string;
}

const label = (value: unknown) => typeof value === 'string' && value.trim().length > 0 &&
  value.trim().length <= 200 && !/[\u0000-\u001f\u007f]/u.test(value) ? value.trim() : null;

function parseInstallation(value: unknown): StorageInstallation | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const { id, mode } = raw;
  const operator = label(raw.operator), region = label(raw.region);
  const documents = label(raw.documents), authentication = label(raw.authentication);
  if (typeof id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{2,99}$/.test(id) ||
    (mode !== 'cloud' && mode !== 'self-hosted') || !operator || !region || !documents || !authentication) return null;
  return { id, mode, operator, region, documents, authentication };
}

// Deployment metadata comes from the operator, never from browser input or a
// customer-supplied database URL. It describes this installation only.
export function storageInstallation(environment: NodeJS.ProcessEnv): StorageInstallation | null {
  return parseInstallation({
    id: environment.DATA_STORAGE_INSTALLATION_ID,
    mode: environment.DATA_STORAGE_MODE,
    operator: environment.DATA_STORAGE_OPERATOR,
    region: environment.DATA_STORAGE_REGION,
    documents: environment.DATA_STORAGE_DOCUMENTS,
    authentication: environment.DATA_STORAGE_AUTHENTICATION,
  });
}

export function parseStorageConfirmation(value: unknown): StorageConfirmation | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const installation = parseInstallation(raw.installation);
  if (raw.version !== 1 || !installation || typeof raw.confirmedAt !== 'string' || !Number.isFinite(Date.parse(raw.confirmedAt))) return null;
  return { version: 1, installation, confirmedAt: new Date(raw.confirmedAt).toISOString() };
}

export function sameStorageInstallation(left: StorageInstallation, right: StorageInstallation): boolean {
  return (Object.keys(left) as Array<keyof StorageInstallation>).every(key => left[key] === right[key]);
}

export function storageBindingMatches(previous: unknown | null, installation: StorageInstallation | null): boolean {
  if (previous === null) return true; // Existing companies without a binding are not silently assigned one.
  const confirmed = parseStorageConfirmation(previous);
  return Boolean(confirmed && installation && sameStorageInstallation(confirmed.installation, installation));
}

export function storageSetupRequestAllowed(method: string, pathname: string): boolean {
  return new Set([
    'POST /api/auth/session', 'GET /api/auth/storage', 'POST /api/auth/storage/confirm',
    'GET /api/invoices/issuer-profile',
  ]).has(`${method} ${pathname}`);
}

export class StorageSelectionError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) { super(message); }
}

export function confirmCompanyStorage(input: unknown, installation: StorageInstallation | null,
  previous: unknown | null, role: string, now = new Date()): StorageConfirmation {
  if (role !== 'ADMIN') throw new StorageSelectionError(403, 'storage_admin_required', 'Nur die Firmenadministration darf den Speicherort bestätigen.');
  if (!installation) throw new StorageSelectionError(503, 'storage_not_configured', 'Die Speicheranbindung ist noch nicht vollständig eingerichtet.');
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new StorageSelectionError(400, 'storage_selection_invalid', 'Bitte den Speicherort erneut prüfen.');
  const body = input as Record<string, unknown>;
  const expected = parseInstallation(body.expectedInstallation);
  if (Object.keys(body).sort().join(',') !== 'confirmation,expectedInstallation,installationId,mode' ||
    body.confirmation !== 'CONFIRM_COMPANY_STORAGE' || body.mode !== installation.mode || body.installationId !== installation.id ||
    !expected || !sameStorageInstallation(expected, installation)) {
    throw new StorageSelectionError(409, 'storage_installation_mismatch', 'Die Auswahl passt nicht zur aktuellen Installation. Bitte den Speicherort neu laden.');
  }
  if (previous !== null) {
    const confirmed = parseStorageConfirmation(previous);
    if (!confirmed || !sameStorageInstallation(confirmed.installation, installation)) {
      throw new StorageSelectionError(409, 'storage_migration_required', 'Der bisherige Speicherort darf nur über eine geprüfte Datenübernahme geändert werden.');
    }
    return confirmed; // A retry preserves the original confirmation and audit entry.
  }
  return { version: 1, installation, confirmedAt: now.toISOString() };
}
