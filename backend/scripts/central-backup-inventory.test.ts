import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm, readdir, readFile, writeFile, mkdir, utimes, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { inspectBackupDirectory, MAX_BACKUP_INVENTORY_ENTRIES } from './central-backup-inventory';
import { saveEncryptedBackup } from './central-backup-store';

async function fixture(run: (directory: string) => Promise<void>) {
  const directory = await mkdtemp(resolve(tmpdir(), 'bauplan-backup-inventory-'));
  try { await run(directory); }
  finally {
    assert.equal(dirname(directory), resolve(tmpdir()));
    assert(basename(directory).startsWith('bauplan-backup-inventory-'));
    await rm(directory, { recursive: true });
  }
}
const pending = '.pending-12345678-1234-4123-8123-123456789012';

test('inventory labels archives only as unverified candidates and changes no bytes', () => fixture(async directory => {
  await saveEncryptedBackup(directory, 'valid.bpcb', Buffer.from('Synthetic original'), randomBytes(32));
  // Metadata cannot distinguish correctly-sized garbage from an authentic archive.
  await writeFile(resolve(directory, 'garbage.bpcb'), Buffer.alloc(34));
  const before = await readFile(resolve(directory, 'valid.bpcb'));
  const report = await inspectBackupDirectory(directory);
  assert.equal(report.scope, 'metadata-only');
  assert.equal(report.authenticationVerified, false);
  assert.equal(report.archiveCandidates, 2);
  assert.equal(report.attentionEntries, 0);
  assert.deepEqual(report.entries.map(entry => entry.filename), ['garbage.bpcb', 'valid.bpcb']);
  assert.deepEqual(await readFile(resolve(directory, 'valid.bpcb')), before);
  assert.deepEqual(await readFile(resolve(directory, 'garbage.bpcb')), Buffer.alloc(34));
}));

test('pending age is advisory; future timestamps and foreign files remain untouched', () => fixture(async directory => {
  const now = Date.now();
  const old = pending;
  const recent = '.pending-12345678-1234-4123-9123-123456789012';
  const future = '.pending-12345678-1234-4123-a123-123456789012';
  for (const name of [old, recent, future, '.pending-not-owned', 'foreign.txt', 'short.bpcb']) {
    await writeFile(resolve(directory, name), 'synthetic');
  }
  for (const [name, age] of [[old, 25 * 3600000], [recent, 3600000], [future, -3600000]] as const) {
    await utimes(resolve(directory, name), new Date(now - age), new Date(now - age));
  }
  const names = (await readdir(directory)).sort();
  const report = await inspectBackupDirectory(directory, now);
  const kinds = new Map(report.entries.map(entry => [entry.filename, entry.kind]));
  assert.equal(kinds.get(old), 'pending-old');
  assert.equal(kinds.get(recent), 'pending-recent');
  assert.equal(kinds.get(future), 'future-timestamp');
  assert.equal(kinds.get('.pending-not-owned'), 'unexpected');
  assert.equal(kinds.get('foreign.txt'), 'unexpected');
  assert.equal(kinds.get('short.bpcb'), 'invalid-archive-size');
  assert.equal(report.attentionEntries, 6);
  assert.deepEqual((await readdir(directory)).sort(), names);
  for (const name of names) assert.equal(await readFile(resolve(directory, name), 'utf8'), 'synthetic');
}));

test('does not recurse or follow a directory junction', () => fixture(async directory => {
  const outside = await mkdtemp(resolve(tmpdir(), 'bauplan-backup-inventory-'));
  try {
    await writeFile(resolve(outside, 'outside.bpcb'), Buffer.alloc(34));
    await mkdir(resolve(directory, 'subdirectory'));
    await writeFile(resolve(directory, 'subdirectory', 'nested.bpcb'), Buffer.alloc(34));
    await symlink(outside, resolve(directory, 'link.bpcb'), process.platform === 'win32' ? 'junction' : 'dir');
    const report = await inspectBackupDirectory(directory);
    assert.equal(report.entries.length, 2);
    assert(report.entries.every(entry => entry.kind === 'non-regular'));
    assert.equal((await readFile(resolve(outside, 'outside.bpcb'))).length, 34);
  } finally {
    assert.equal(dirname(outside), resolve(tmpdir()));
    assert(basename(outside).startsWith('bauplan-backup-inventory-'));
    await rm(outside, { recursive: true });
  }
}));

test('rejects invalid clock and oversized inventories instead of returning partial success', () => fixture(async directory => {
  await assert.rejects(inspectBackupDirectory(directory, NaN), /backup_inventory_clock_invalid/);
  await assert.rejects(inspectBackupDirectory(directory, 1e30), /backup_inventory_clock_invalid/);
  for (let i = 0; i <= MAX_BACKUP_INVENTORY_ENTRIES; i++) await writeFile(resolve(directory, `entry-${i}`), '');
  await assert.rejects(inspectBackupDirectory(directory), /backup_inventory_limit_exceeded/);
  assert.equal((await readdir(directory)).length, MAX_BACKUP_INVENTORY_ENTRIES + 1);
}));

test('CLI requires explicit directory and distinguishes attention from clean metadata', () => fixture(async directory => {
  const cli = resolve(__dirname, 'inspect-central-backup.ts');
  const run = (...args: string[]) => spawnSync(process.execPath, ['--import', 'tsx', cli, ...args], { encoding: 'utf8', timeout: 10000 });
  assert.equal(run().status, 1);
  const empty = run('--directory', directory);
  assert.equal(empty.status, 2);
  assert.equal(JSON.parse(empty.stdout).archiveCandidates, 0);
  await writeFile(resolve(directory, 'candidate.bpcb'), Buffer.alloc(34));
  const clean = run('--directory', directory);
  assert.equal(clean.status, 0);
  assert.equal(JSON.parse(clean.stdout).authenticationVerified, false);
  await writeFile(resolve(directory, pending), 'partial');
  assert.equal(run('--directory', directory).status, 2);
  const missing = run('--directory', resolve(directory, 'missing'));
  assert.equal(missing.status, 1);
  assert(!missing.stderr.includes(directory));
}));
