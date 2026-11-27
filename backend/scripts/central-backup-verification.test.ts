import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, readFile, writeFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname, basename } from 'node:path';
import { verifyBackupDirectory, MAX_BACKUP_VERIFICATION_FILES } from './central-backup-verification';
import { saveEncryptedBackup } from './central-backup-store';

async function fixture(run: (directory: string) => Promise<void>) {
  const directory = await mkdtemp(resolve(tmpdir(), 'bauplan-backup-verification-'));
  try { await run(directory); }
  finally {
    assert.equal(dirname(directory), resolve(tmpdir()));
    assert(basename(directory).startsWith('bauplan-backup-verification-'));
    await rm(directory, { recursive: true });
  }
}

test('authenticates stored envelopes without claiming PostgreSQL restore or exposing key/content', () => fixture(async directory => {
  const key = randomBytes(32); const keyBefore = Buffer.from(key);
  const archive = Buffer.from('Sensitive synthetic original, deliberately not a PostgreSQL dump');
  await saveEncryptedBackup(directory, 'valid.bpcb', archive, key);
  const before = await readFile(resolve(directory, 'valid.bpcb'));
  const report = await verifyBackupDirectory(directory, key);
  assert.equal(report.scope, 'envelope-authentication-only');
  assert.equal(report.restoreVerified, false);
  assert.equal(report.authenticatedArchives, 1);
  assert.equal(report.rejectedArchives, 0);
  assert.equal(report.attentionEntries, 0);
  assert.equal(report.entries[0].verification, 'authenticated');
  if (report.entries[0].verification === 'authenticated') assert.equal(report.entries[0].archiveByteSize, archive.length);
  const json = JSON.stringify(report);
  assert(!json.includes(archive.toString()));
  assert(!json.includes(key.toString('hex')));
  assert(!json.includes(key.toString('base64')));
  assert.deepEqual(key, keyBefore);
  assert.deepEqual(await readFile(resolve(directory, 'valid.bpcb')), before);
}));

test('wrong key is rejected and does not modify caller key or stored file', () => fixture(async directory => {
  await saveEncryptedBackup(directory, 'one.bpcb', Buffer.from('Synthetic original'), randomBytes(32));
  const before = await readFile(resolve(directory, 'one.bpcb'));
  const wrongKey = randomBytes(32); const keyBefore = Buffer.from(wrongKey);
  const report = await verifyBackupDirectory(directory, wrongKey);
  assert.equal(report.authenticatedArchives, 0);
  assert.equal(report.rejectedArchives, 1);
  assert.equal(report.attentionEntries, 1);
  assert.equal(report.entries[0].verification, 'rejected');
  if (report.entries[0].verification === 'rejected') assert.equal(report.entries[0].reason, 'backup_authentication_failed');
  assert.deepEqual(wrongKey, keyBefore);
  assert.deepEqual(await readFile(resolve(directory, 'one.bpcb')), before);
}));

test('mixed inventory distinguishes corruption, unknown format, valid archive and skipped entries', () => fixture(async directory => {
  const key = randomBytes(32);
  for (const filename of ['valid.bpcb', 'tampered.bpcb']) await saveEncryptedBackup(directory, filename, Buffer.from('Synthetic archive'), key);
  const tampered = await readFile(resolve(directory, 'tampered.bpcb'));
  tampered[tampered.length - 1] ^= 1;
  await writeFile(resolve(directory, 'tampered.bpcb'), tampered);
  await writeFile(resolve(directory, 'unknown.bpcb'), Buffer.alloc(34));
  await writeFile(resolve(directory, 'short.bpcb'), 'short');
  const pending = '.pending-12345678-1234-4123-8123-123456789012';
  await writeFile(resolve(directory, pending), 'partial');
  await writeFile(resolve(directory, 'foreign.txt'), 'outside backup format');
  const names = (await readdir(directory)).sort();
  const before = await Promise.all(names.map(name => readFile(resolve(directory, name))));
  const report = await verifyBackupDirectory(directory, key);
  assert.equal(report.archiveCandidates, 3);
  assert.equal(report.authenticatedArchives, 1);
  assert.equal(report.rejectedArchives, 2);
  assert.equal(report.attentionEntries, 5);
  const entries = new Map(report.entries.map(entry => [entry.filename, entry]));
  assert.equal(entries.get('valid.bpcb')?.verification, 'authenticated');
  const damaged = entries.get('tampered.bpcb'); const unknown = entries.get('unknown.bpcb');
  assert.equal(damaged?.verification, 'rejected');
  if (damaged?.verification === 'rejected') assert.equal(damaged.reason, 'backup_authentication_failed');
  if (unknown?.verification === 'rejected') assert.equal(unknown.reason, 'backup_envelope_format_unsupported');
  for (const filename of ['short.bpcb', pending, 'foreign.txt']) assert.equal(entries.get(filename)?.verification, 'not-checked');
  assert.deepEqual((await readdir(directory)).sort(), names);
  for (let i = 0; i < names.length; i++) assert.deepEqual(await readFile(resolve(directory, names[i])), before[i]);
}));

test('empty inventory is not a successful backup and invalid key is rejected before IO', () => fixture(async directory => {
  const report = await verifyBackupDirectory(directory, randomBytes(32));
  assert.equal(report.authenticatedArchives, 0);
  assert.equal(report.restoreVerified, false);
  assert.deepEqual(report.entries, []);
  await assert.rejects(verifyBackupDirectory(resolve(directory, 'does-not-exist'), Buffer.alloc(31)), /backup_key_invalid/);
  await assert.rejects(verifyBackupDirectory(directory, 'not-a-buffer' as any), /backup_key_invalid/);
}));

test('verification refuses more than 100 candidates before returning a partial success report', () => fixture(async directory => {
  for (let i = 0; i <= MAX_BACKUP_VERIFICATION_FILES; i++) await writeFile(resolve(directory, `archive-${i}.bpcb`), Buffer.alloc(34));
  await assert.rejects(verifyBackupDirectory(directory, randomBytes(32)), /backup_verification_limit_exceeded/);
  assert.equal((await readdir(directory)).length, MAX_BACKUP_VERIFICATION_FILES + 1);
}));
