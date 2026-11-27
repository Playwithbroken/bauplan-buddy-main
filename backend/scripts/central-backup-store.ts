import { createHash, randomUUID } from 'node:crypto';
import { open, realpath, link, unlink, lstat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { encryptBackupArchive, decryptBackupArchive, MAX_BACKUP_ARCHIVE_BYTES } from './central-backup-envelope';
import {
  encryptManagedBackupArchive, decryptManagedBackupArchive, MAX_MANAGED_BACKUP_ENVELOPE_BYTES,
  type BackupKeyProvider, type BackupKeyPolicy,
} from './central-backup-managed-envelope';

// Caller owns and secures the existing directory. No retention/deletion of old backups.
async function target(directory: string, filename: string) {
  if (!/^[a-z0-9][a-z0-9_-]{0,95}\.bpcb$/.test(filename)) throw new Error('backup_filename_invalid');
  const root = await realpath(directory);
  const path = resolve(root, filename);
  if (dirname(path) !== root) throw new Error('backup_path_invalid');
  return { root, path };
}

export async function saveEncryptedBackup(directory: string, filename: string, archive: Buffer, key: Buffer) {
  const { root, path } = await target(directory, filename);
  const encrypted = encryptBackupArchive(archive, key);
  return publishEncryptedFile(root, path, filename, encrypted);
}

export async function saveManagedBackup(directory: string, filename: string, archive: Buffer, provider: BackupKeyProvider, activeKeyId: string, policy: BackupKeyPolicy) {
  const { root, path } = await target(directory, filename);
  const encrypted = await encryptManagedBackupArchive(archive, provider, activeKeyId, policy);
  return publishEncryptedFile(root, path, filename, encrypted);
}

async function publishEncryptedFile(root: string, path: string, filename: string, encrypted: Buffer) {
  const pending = resolve(root, `.pending-${randomUUID()}`);
  const handle = await open(pending, 'wx', 0o600);
  try {
    await handle.writeFile(encrypted);
    await handle.sync();
    await handle.close();
    // Same-volume hard link publishes the complete file atomically and fails if target exists.
    // Unlike rename(), it never replaces an existing backup. Unsupported FS fails closed.
    await link(pending, path);
    return { filename, byteSize: encrypted.length, sha256: createHash('sha256').update(encrypted).digest('hex') };
  } finally {
    await handle.close();
    await unlink(pending);
  }
}

export async function readEncryptedBackup(directory: string, filename: string, key: Buffer) {
  return decryptBackupArchive(await readEncryptedFile(directory, filename, MAX_BACKUP_ARCHIVE_BYTES + 33), key);
}

export async function readManagedBackup(directory: string, filename: string, provider: BackupKeyProvider, policy: BackupKeyPolicy) {
  return decryptManagedBackupArchive(await readEncryptedFile(directory, filename, MAX_MANAGED_BACKUP_ENVELOPE_BYTES), provider, policy);
}

async function readEncryptedFile(directory: string, filename: string, maxBytes: number) {
  const { path } = await target(directory, filename);
  const initial = await lstat(path, { bigint: true });
  if (!initial.isFile() || initial.isSymbolicLink()) throw new Error('backup_file_invalid');
  const handle = await open(path, 'r');
  try {
    const stat = await handle.stat({ bigint: true });
    // Windows lstat reports dev=0 while fstat reports the volume serial; compare
    // exact 64-bit file IDs there. On other systems compare device and inode.
    if (!stat.isFile() || stat.ino !== initial.ino || (process.platform !== 'win32' && stat.dev !== initial.dev)) throw new Error('backup_file_changed');
    if (stat.size < 34n || stat.size > BigInt(maxBytes)) throw new Error('backup_envelope_size_invalid');
    const encrypted = Buffer.alloc(Number(stat.size));
    let position = 0;
    while (position < encrypted.length) {
      const { bytesRead } = await handle.read(encrypted, position, encrypted.length - position, position);
      if (!bytesRead) throw new Error('backup_file_changed');
      position += bytesRead;
    }
    const final = await handle.stat({ bigint: true });
    if (final.size !== stat.size || final.mtimeNs !== stat.mtimeNs) throw new Error('backup_file_changed');
    return encrypted;
  } finally { await handle.close(); }
}
