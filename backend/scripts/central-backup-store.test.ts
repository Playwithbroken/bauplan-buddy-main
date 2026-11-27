import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, readdir, readFile, open, mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { resolve, dirname, basename } from 'node:path';
import { saveEncryptedBackup, readEncryptedBackup, saveManagedBackup, readManagedBackup } from './central-backup-store';
import { MAX_BACKUP_ARCHIVE_BYTES } from './central-backup-envelope';
import { laboratoryKeyProvider } from './central-backup-key-provider.fixture';
import { inspectBackupDirectory } from './central-backup-inventory';
import { verifyManagedBackupDirectory, verifyBackupDirectory } from './central-backup-verification';

async function fixture(run: (directory: string) => Promise<void>) {
  const directory = await mkdtemp(resolve(tmpdir(), 'bauplan-backup-store-'));
  try { await run(directory); }
  finally {
    assert.equal(dirname(directory), resolve(tmpdir()));
    assert(basename(directory).startsWith('bauplan-backup-store-'));
    await rm(directory, { recursive: true });
  }
}
test('file roundtrip stores encrypted bytes, not key or plaintext, and removes pending file', () => fixture(async directory => {
  const key = randomBytes(32); const archive = Buffer.from('Synthetic durable archive with originals');
  const result = await saveEncryptedBackup(directory, 'backup-one.bpcb', archive, key);
  const stored = await readFile(resolve(directory, result.filename));
  assert.equal(stored.length, result.byteSize);
  assert(!stored.includes(archive)); assert(!stored.includes(key));
  assert.deepEqual(await readEncryptedBackup(directory, result.filename, key), archive);
  assert.deepEqual(await readdir(directory), ['backup-one.bpcb']);
}));
test('existing backups are never overwritten and competing writers publish only one file', () => fixture(async directory => {
  const key = randomBytes(32);
  const first = Buffer.from('Synthetic first'); const second = Buffer.from('Synthetic second');
  const results = await Promise.allSettled([
    saveEncryptedBackup(directory, 'same.bpcb', first, key),
    saveEncryptedBackup(directory, 'same.bpcb', second, key),
  ]);
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1);
  const before = await readFile(resolve(directory, 'same.bpcb'));
  await assert.rejects(saveEncryptedBackup(directory, 'same.bpcb', Buffer.from('replacement'), key), (error: any) => error.code === 'EEXIST');
  assert.deepEqual(await readFile(resolve(directory, 'same.bpcb')), before);
  const recovered = await readEncryptedBackup(directory, 'same.bpcb', key);
  assert(recovered.equals(first) || recovered.equals(second));
  assert.deepEqual(await readdir(directory), ['same.bpcb']);
}));
test('path escapes and invalid input create no files', () => fixture(async directory => {
  const key = randomBytes(32);
  for (const filename of ['../escape.bpcb', 'sub/file.bpcb', 'C:\\escape.bpcb', 'bad.json']) {
    await assert.rejects(saveEncryptedBackup(directory, filename, Buffer.from('test'), key), /backup_filename_invalid/);
    await assert.rejects(readEncryptedBackup(directory, filename, key), /backup_filename_invalid/);
  }
  await assert.rejects(saveEncryptedBackup(directory, 'bad.bpcb', Buffer.alloc(0), key), /backup_archive_size_invalid/);
  assert.deepEqual(await readdir(directory), []);
}));
test('wrong key and modified stored content fail authentication', () => fixture(async directory => {
  const key = randomBytes(32);
  await saveEncryptedBackup(directory, 'test.bpcb', Buffer.from('Synthetic archive'), key);
  await assert.rejects(readEncryptedBackup(directory, 'test.bpcb', randomBytes(32)), /backup_authentication_failed/);
  const handle = await open(resolve(directory, 'test.bpcb'), 'r+');
  try {
    const size = (await handle.stat()).size; const byte = Buffer.alloc(1);
    await handle.read(byte, 0, 1, size - 1); byte[0] ^= 1;
    await handle.write(byte, 0, 1, size - 1);
  }
  finally { await handle.close(); }
  await assert.rejects(readEncryptedBackup(directory, 'test.bpcb', key), /backup_authentication_failed/);
}));

test('incomplete, oversized and directory targets cannot be restored', () => fixture(async directory => {
  const key = randomBytes(32);
  await mkdir(resolve(directory, 'directory.bpcb'));
  await assert.rejects(readEncryptedBackup(directory, 'directory.bpcb', key), /backup_file_invalid/);
  await writeFile(resolve(directory, 'short.bpcb'), Buffer.alloc(33));
  await assert.rejects(readEncryptedBackup(directory, 'short.bpcb', key), /backup_envelope_size_invalid/);
  const handle = await open(resolve(directory, 'large.bpcb'), 'wx');
  try { await handle.truncate(MAX_BACKUP_ARCHIVE_BYTES + 34); }
  finally { await handle.close(); }
  await assert.rejects(readEncryptedBackup(directory, 'large.bpcb', key), /backup_envelope_size_invalid/);
}));

test('terminated writer before publication leaves no final backup and does not affect existing backups', { timeout: 20000 }, () => fixture(async directory => {
  const key = randomBytes(32);
  await saveEncryptedBackup(directory, 'existing.bpcb', Buffer.from('Existing synthetic backup'), key);
  const before = await readFile(resolve(directory, 'existing.bpcb'));
  // Block only the publication syscall in a separate process, after real write/fsync.
  // No fault-injection hook or key transport is added to the production module.
  const moduleUrl = pathToFileURL(resolve(__dirname, 'central-backup-store.ts')).href;
  const code = `
    import fs from 'node:fs/promises';
    import { syncBuiltinESMExports } from 'node:module';
    import { randomBytes } from 'node:crypto';
    fs.link = async () => { process.send('ready'); await new Promise(() => {}); };
    syncBuiltinESMExports();
    const loaded = await import(${JSON.stringify(moduleUrl)});
    const saveEncryptedBackup = loaded.saveEncryptedBackup ?? loaded.default?.saveEncryptedBackup;
    const keepAlive = setInterval(() => {}, 1000);
    await saveEncryptedBackup(process.argv[1], 'interrupted.bpcb', Buffer.from('Interrupted synthetic archive'), randomBytes(32));
    clearInterval(keepAlive);
  `;
  const child = spawn(process.execPath, ['--import', 'tsx', '--input-type=module', '-e', code, directory], {
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  });
  const exited = once(child, 'exit');
  let deadline: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      once(child, 'message').then(([message]) => assert.equal(message, 'ready')),
      exited.then(() => { throw new Error('writer_exited_before_publication_checkpoint'); }),
      new Promise((_, reject) => { deadline = setTimeout(() => reject(new Error('writer_checkpoint_timeout')), 10000); }),
    ]);
    child.kill('SIGKILL');
    await exited;
    const files = await readdir(directory);
    assert(!files.includes('interrupted.bpcb'));
    assert.equal(files.filter(name => name.startsWith('.pending-')).length, 1);
    await assert.rejects(readEncryptedBackup(directory, 'interrupted.bpcb', key), (error: any) => error.code === 'ENOENT');
    await assert.rejects(readEncryptedBackup(directory, files.find(name => name.startsWith('.pending-'))!, key), /backup_filename_invalid/);
    assert.deepEqual(await readFile(resolve(directory, 'existing.bpcb')), before);
    assert.deepEqual(await readEncryptedBackup(directory, 'existing.bpcb', key), Buffer.from('Existing synthetic backup'));
  } finally {
    if (deadline) clearTimeout(deadline);
    if (child.exitCode === null && child.signalCode === null) { child.kill('SIGKILL'); await exited; }
  }
}));

test('managed file can be recovered by fresh provider; both formats remain explicit and never overwrite', () => fixture(async directory => {
  const root = randomBytes(32); const legacyKey = randomBytes(32);
  const keyId = 'lab-key'; const policy = { deploymentId: '11111111-1111-4111-8111-111111111111', allowedKeyIds: new Set([keyId]) };
  const writer = laboratoryKeyProvider(new Map([[keyId, root]]));
  const original = Buffer.from('Synthetic disk archive with originals');
  try { await saveManagedBackup(directory, 'managed.bpcb', original, writer.provider, keyId, policy); }
  finally { writer.dispose(); }
  const reader = laboratoryKeyProvider(new Map([[keyId, root]]));
  try {
    const stored = await readFile(resolve(directory, 'managed.bpcb'));
    assert(!stored.includes(original)); assert(!stored.includes(root));
    assert.deepEqual(await readManagedBackup(directory, 'managed.bpcb', reader.provider, policy), original);
    await assert.rejects(saveManagedBackup(directory, 'managed.bpcb', Buffer.from('replacement'), reader.provider, keyId, policy), (error: any) => error.code === 'EEXIST');
    assert.deepEqual(await readFile(resolve(directory, 'managed.bpcb')), stored);
    await saveEncryptedBackup(directory, 'legacy.bpcb', original, legacyKey);
    await assert.rejects(readManagedBackup(directory, 'legacy.bpcb', reader.provider, policy), /backup_envelope_format_unsupported/);
    await assert.rejects(readEncryptedBackup(directory, 'managed.bpcb', legacyKey), /backup_envelope_format_unsupported/);
    const inventory = await inspectBackupDirectory(directory);
    assert.equal(inventory.archiveCandidates, 2);
    for (const report of [await verifyBackupDirectory(directory, legacyKey), await verifyManagedBackupDirectory(directory, reader.provider, policy)]) {
      assert.equal(report.authenticatedArchives, 1); assert.equal(report.rejectedArchives, 1);
      assert.equal(report.restoreVerified, false);
    }
    assert.deepEqual((await readdir(directory)).sort(), ['legacy.bpcb', 'managed.bpcb']);
  } finally { reader.dispose(); root.fill(0); legacyKey.fill(0); }
}));

test('managed save rejects path escapes before contacting provider', () => fixture(async directory => {
  let calls = 0;
  const provider = { async generateDataKey(): Promise<any> { calls++; throw new Error('unexpected'); }, async unwrapDataKey(): Promise<any> { calls++; throw new Error('unexpected'); } };
  await assert.rejects(saveManagedBackup(directory, '../escape.bpcb', Buffer.from('test'), provider, 'lab-key', { deploymentId: '11111111-1111-4111-8111-111111111111', allowedKeyIds: new Set(['lab-key']) }), /backup_filename_invalid/);
  assert.equal(calls, 0); assert.deepEqual(await readdir(directory), []);
}));

test('managed file at 32-MiB archive limit is accepted with its larger v2 header', () => fixture(async directory => {
  const root = randomBytes(32); const keyId = 'lab-key';
  const policy = { deploymentId: '11111111-1111-4111-8111-111111111111', allowedKeyIds: new Set([keyId]) };
  const lab = laboratoryKeyProvider(new Map([[keyId, root]]));
  const original = Buffer.alloc(MAX_BACKUP_ARCHIVE_BYTES, 0x7a);
  let recovered: Buffer | undefined;
  try {
    const saved = await saveManagedBackup(directory, 'maximum.bpcb', original, lab.provider, keyId, policy);
    assert(saved.byteSize > MAX_BACKUP_ARCHIVE_BYTES + 33, 'v2 must not be limited by v1 overhead');
    assert.equal((await inspectBackupDirectory(directory)).archiveCandidates, 1);
    recovered = await readManagedBackup(directory, 'maximum.bpcb', lab.provider, policy);
    assert.deepEqual(recovered, original);
  } finally { recovered?.fill(0); original.fill(0); lab.dispose(); root.fill(0); }
}));
