import { realpath } from 'node:fs/promises';
import { inspectBackupDirectory, type BackupInventoryEntry } from './central-backup-inventory';
import { readEncryptedBackup, readManagedBackup } from './central-backup-store';
import { copyBackupKeyPolicy, type BackupKeyProvider, type BackupKeyPolicy } from './central-backup-managed-envelope';

export const MAX_BACKUP_VERIFICATION_FILES = 100;
type VerificationFailure = 'backup_authentication_failed' | 'backup_envelope_format_unsupported'
  | 'backup_envelope_size_invalid' | 'backup_file_invalid' | 'backup_file_changed' | 'backup_unreadable'
  | 'backup_managed_metadata_invalid' | 'backup_deployment_mismatch' | 'backup_key_not_allowed'
  | 'backup_key_unwrap_failed' | 'backup_key_provider_response_invalid';
type VerificationEntry = BackupInventoryEntry & (
  { verification: 'authenticated'; archiveByteSize: number }
  | { verification: 'rejected'; reason: VerificationFailure }
  | { verification: 'not-checked' }
);

function safeReason(error: unknown): VerificationFailure {
  if (error instanceof Error && [
    'backup_authentication_failed', 'backup_envelope_format_unsupported', 'backup_envelope_size_invalid',
    'backup_file_invalid', 'backup_file_changed',
    'backup_managed_metadata_invalid', 'backup_deployment_mismatch', 'backup_key_not_allowed',
    'backup_key_unwrap_failed', 'backup_key_provider_response_invalid',
  ].includes(error.message)) return error.message as VerificationFailure;
  // Do not leak paths, OS error text, keys or contents into the report.
  return 'backup_unreadable';
}

// Caller supplies a trusted directory and its independently obtained key. No
// environment loading, persisted key, SQL execution, repair, retention or deletion.
// Authentication of bytes is NOT proof of a valid PostgreSQL archive or restore.
export async function verifyBackupDirectory(directory: string, key: Buffer) {
  if (!Buffer.isBuffer(key) || key.length !== 32) throw new Error('backup_key_invalid');
  const verificationKey = Buffer.from(key);
  try {
    return await verifyCandidates(directory, (root, filename) => readEncryptedBackup(root, filename, verificationKey));
  } finally { verificationKey.fill(0); }
}

export async function verifyManagedBackupDirectory(directory: string, provider: BackupKeyProvider, policy: BackupKeyPolicy) {
  const trusted = copyBackupKeyPolicy(policy);
  return verifyCandidates(directory, (root, filename) => readManagedBackup(root, filename, provider, trusted));
}

async function verifyCandidates(directory: string, read: (root: string, filename: string) => Promise<Buffer>) {
  const root = await realpath(directory);
  const inventory = await inspectBackupDirectory(root);
  if (inventory.archiveCandidates > MAX_BACKUP_VERIFICATION_FILES) throw new Error('backup_verification_limit_exceeded');
  const entries: VerificationEntry[] = [];
  // Sequential bounded reads: no simultaneous 32-MiB archives in this layer.
  for (const entry of inventory.entries) {
    if (entry.kind !== 'archive-candidate') {
      entries.push({ ...entry, verification: 'not-checked' });
      continue;
    }
    let archive: Buffer | undefined;
    try {
      archive = await read(root, entry.filename);
      entries.push({ ...entry, verification: 'authenticated', archiveByteSize: archive.length });
    } catch (error) {
      entries.push({ ...entry, verification: 'rejected', reason: safeReason(error) });
    } finally {
      // Best effort for the returned buffer, not a complete runtime-memory wipe.
      archive?.fill(0);
    }
  }
  return {
    scope: 'envelope-authentication-only' as const,
    restoreVerified: false as const,
    archiveCandidates: inventory.archiveCandidates,
    authenticatedArchives: entries.filter(entry => entry.verification === 'authenticated').length,
    rejectedArchives: entries.filter(entry => entry.verification === 'rejected').length,
    attentionEntries: entries.filter(entry => entry.verification !== 'authenticated').length,
    entries,
  };
}
