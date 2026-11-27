import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { encryptBackupArchive, decryptBackupArchive, MAX_BACKUP_ARCHIVE_BYTES } from './central-backup-envelope';

test('binary roundtrip with fresh randomized envelopes', () => {
  const archive = Buffer.concat([Buffer.from('Synthetic archive'), Buffer.from([0, 255, 128, 10])]);
  const key = randomBytes(32);
  const first = encryptBackupArchive(archive, key);
  const second = encryptBackupArchive(archive, key);
  assert(!first.equals(second));
  assert(!first.includes(Buffer.from('Synthetic archive')));
  assert.deepEqual(decryptBackupArchive(first, key), archive);
  assert.deepEqual(decryptBackupArchive(second, key), archive);
});
test('wrong key and modified nonce/tag/ciphertext fail', () => {
  const key = randomBytes(32);
  const encrypted = encryptBackupArchive(Buffer.from('Synthetic protected original'), key);
  assert.throws(() => decryptBackupArchive(encrypted, randomBytes(32)), /backup_authentication_failed/);
  for (const index of [5, 17, encrypted.length - 1]) {
    const changed = Buffer.from(encrypted); changed[index] ^= 1;
    assert.throws(() => decryptBackupArchive(changed, key), /backup_authentication_failed/);
  }
});
test('unknown format/version and truncation fail', () => {
  const key = randomBytes(32);
  const encrypted = encryptBackupArchive(Buffer.from('Synthetic archive'), key);
  for (const index of [0, 4]) {
    const changed = Buffer.from(encrypted); changed[index] ^= 1;
    assert.throws(() => decryptBackupArchive(changed, key), /backup_envelope_format_unsupported/);
  }
  for (const length of [0, 5, 32, 33]) assert.throws(() => decryptBackupArchive(encrypted.subarray(0, length), key), /backup_envelope_size_invalid/);
  assert.throws(() => decryptBackupArchive(encrypted.subarray(0, encrypted.length - 1), key), /backup_authentication_failed/);
});
test('invalid keys and archive size bounds fail before crypto', () => {
  for (const length of [0, 16, 31, 33]) {
    assert.throws(() => encryptBackupArchive(Buffer.from('test'), Buffer.alloc(length)), /backup_key_invalid/);
    assert.throws(() => decryptBackupArchive(Buffer.alloc(34), Buffer.alloc(length)), /backup_key_invalid/);
  }
  const key = randomBytes(32);
  assert.throws(() => encryptBackupArchive(Buffer.alloc(0), key), /backup_archive_size_invalid/);
  assert.throws(() => encryptBackupArchive(Buffer.alloc(MAX_BACKUP_ARCHIVE_BYTES + 1), key), /backup_archive_size_invalid/);
  assert.throws(() => decryptBackupArchive(Buffer.alloc(MAX_BACKUP_ARCHIVE_BYTES + 34), key), /backup_envelope_size_invalid/);
});
