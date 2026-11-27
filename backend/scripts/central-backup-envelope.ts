import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

// Versioned binary envelope: authenticated header, nonce, tag, ciphertext.
const HEADER = Buffer.from([0x42, 0x50, 0x43, 0x42, 1]);
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const PREFIX_BYTES = HEADER.length + NONCE_BYTES + TAG_BYTES;
export const MAX_BACKUP_ARCHIVE_BYTES = 32 * 1024 * 1024;
const checkKey = (key: Buffer) => {
  if (!Buffer.isBuffer(key) || key.length !== 32) throw new Error('backup_key_invalid');
};

export function encryptBackupArchive(archive: Buffer, key: Buffer): Buffer {
  checkKey(key);
  if (!Buffer.isBuffer(archive) || !archive.length || archive.length > MAX_BACKUP_ARCHIVE_BYTES) throw new Error('backup_archive_size_invalid');
  const nonce = randomBytes(NONCE_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG_BYTES });
  cipher.setAAD(HEADER);
  const ciphertext = Buffer.concat([cipher.update(archive), cipher.final()]);
  return Buffer.concat([HEADER, nonce, cipher.getAuthTag(), ciphertext]);
}

export function decryptBackupArchive(envelope: Buffer, key: Buffer): Buffer {
  checkKey(key);
  if (!Buffer.isBuffer(envelope) || envelope.length <= PREFIX_BYTES || envelope.length > MAX_BACKUP_ARCHIVE_BYTES + PREFIX_BYTES) throw new Error('backup_envelope_size_invalid');
  if (!envelope.subarray(0, HEADER.length).equals(HEADER)) throw new Error('backup_envelope_format_unsupported');
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, envelope.subarray(HEADER.length, HEADER.length + NONCE_BYTES), { authTagLength: TAG_BYTES });
    decipher.setAAD(HEADER);
    decipher.setAuthTag(envelope.subarray(HEADER.length + NONCE_BYTES, PREFIX_BYTES));
    // No partial plaintext is returned before authentication succeeds.
    return Buffer.concat([decipher.update(envelope.subarray(PREFIX_BYTES)), decipher.final()]);
  } catch { throw new Error('backup_authentication_failed'); }
}
