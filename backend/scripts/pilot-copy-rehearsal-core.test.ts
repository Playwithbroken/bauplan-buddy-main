import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Client } from 'pg';
import {
  localPilotSource, copyName, requireOwnedCopy, verifyMigrationPrefix, fingerprintRows, legacySnapshot,
  readCopySnapshot, type CopySnapshot, type MigrationHistory,
} from './pilot-copy-rehearsal-core';

test('only the explicit local pilot source is accepted; credentials are not in errors', () => {
  for (const protocol of ['postgres', 'postgresql']) {
    assert.equal(localPilotSource(`${protocol}://user:secret@127.0.0.1:55432/bauplan?schema=public`).pathname, '/bauplan');
  }
  for (const value of [undefined, 'invalid', 'postgresql://user:secret@example.test:55432/bauplan',
    'postgresql://user:secret@localhost:46322/bauplan', 'postgresql://user:secret@localhost:55432/other',
    'mysql://user:secret@localhost:55432/bauplan', 'postgresql://user:secret@localhost:55432/bauplan?schema=other',
    'postgresql://user:secret@localhost:55432/bauplan?options=unsafe',
    'postgresql://user:secret@localhost:55432/bauplan?schema=public&schema=other',
    'postgresql://user:secret@localhost:55432/bauplan#extra', 'postgresql://localhost:55432/bauplan']) {
    assert.throws(() => localPilotSource(value), error => error instanceof Error && /^pilot_copy_source_/.test(error.message)
      && !error.message.includes('secret') && !error.message.includes('example.test'));
  }
});

test('copy operations require exact run ownership, including after a create failure', () => {
  const nonce = 'a'.repeat(32); const target = copyName('upgrade', nonce);
  requireOwnedCopy(target, nonce, new Set([target]));
  for (const name of ['bauplan', 'postgres', copyName('recovery', nonce), copyName('upgrade', 'b'.repeat(32)), `${target}_extra`]) {
    assert.throws(() => requireOwnedCopy(name, nonce, new Set([target, 'bauplan', 'postgres'])));
  }
  assert.throws(() => requireOwnedCopy(target, nonce, new Set()));
  assert.throws(() => copyName('upgrade', '../bauplan'));
});

const files = [{ name: '001_baseline', checksum: 'a'.repeat(64) }, { name: '002_next', checksum: 'b'.repeat(64) }];
const row = (index: number): MigrationHistory => ({ migration_name: files[index].name, checksum: files[index].checksum,
  finished_at: new Date('2026-10-04T10:00:00Z'), rolled_back_at: null });

test('only a complete checksum-matched exact migration prefix is accepted', () => {
  assert.equal(verifyMigrationPrefix([row(0)], files), 1);
  assert.equal(verifyMigrationPrefix([row(0), row(1)], files), 0);
  for (const history of [[], [row(1)], [row(0), row(0)], [row(0), row(1), row(1)],
    [{ ...row(0), checksum: 'changed' }], [{ ...row(0), finished_at: null }],
    [{ ...row(0), rolled_back_at: new Date() }], [{ ...row(0), migration_name: 'unknown' }]]) {
    assert.throws(() => verifyMigrationPrefix(history, files));
  }
});

test('fingerprints include exact bytes, row boundaries and empty tables; limits fail closed', () => {
  assert.deepEqual(fingerprintRows(['Prüfung', 'two']), fingerprintRows(['Prüfung', 'two']));
  assert.notEqual(fingerprintRows(['a', 'bc']).sha256, fingerprintRows(['ab', 'c']).sha256);
  assert.notEqual(fingerprintRows(['a']).sha256, fingerprintRows(['A']).sha256);
  assert.notEqual(fingerprintRows(['a', 'b']).sha256, fingerprintRows(['b', 'a']).sha256);
  assert.equal(fingerprintRows([]).rowCount, 0);
  assert.equal(fingerprintRows(['ä']).byteSize, 2);
  assert.throws(() => fingerprintRows(['ä'], 1), /size_exceeded/);
  for (const limit of [0, -1, NaN, 0.5, 33 * 1024 * 1024]) assert.throws(() => fingerprintRows([], limit), /budget_invalid/);
});

test('legacy comparison excludes only migration history and keeps empty business tables', () => {
  const empty = fingerprintRows([]);
  const snapshot = { columns: { Empty: [], _prisma_migrations: [] }, tables: { Empty: empty, _prisma_migrations: empty } };
  assert.deepEqual(legacySnapshot(snapshot), { columns: { Empty: [] }, tables: { Empty: empty } });
  assert.equal(Object.keys(snapshot.tables).length, 2);
});

const column = { name: 'id', type: 'text', nullable: 'NO', defaultValue: null, length: null, precision: null, scale: null };
function mockSnapshotClient(metadata: object[], batches: string[][] = [], readOnly = 'on') {
  const calls: string[] = []; let batch = 0;
  const client = { query: async (sql: string) => {
    calls.push(sql);
    if (sql === 'SHOW transaction_read_only') return { rows: [{ transaction_read_only: readOnly }] };
    if (sql.includes('FROM information_schema.columns')) return { rows: metadata };
    if (sql.startsWith('DECLARE ')) return { rows: [] };
    if (sql === 'FETCH FORWARD 200 FROM pilot_copy_rows') return { rows: (batches[batch++] ?? []).map(row => ({ row })) };
    if (sql === 'CLOSE pilot_copy_rows') return { rows: [] };
    throw new Error('Unexpected test query');
  } } as unknown as Client;
  return { client, calls };
}

test('snapshot refuses a write-capable transaction before reading any business table', async () => {
  const mock = mockSnapshotClient([], [], 'off');
  await assert.rejects(readCopySnapshot(mock.client));
  assert.deepEqual(mock.calls, ['SHOW transaction_read_only']);
});

test('missing or changed old columns are rejected even in an empty table', async () => {
  const baseline: CopySnapshot = { columns: { Empty: [column] }, tables: { Empty: fingerprintRows([]) } };
  for (const metadata of [[], [{ table: 'Empty', ...column, name: 'other' }], [{ table: 'Empty', ...column, type: 'int4' }]]) {
    const mock = mockSnapshotClient(metadata);
    await assert.rejects(readCopySnapshot(mock.client, baseline));
    assert(!mock.calls.some(sql => sql.startsWith('DECLARE ')));
  }
});

test('cursor batches fingerprint exact ordered rows and are closed without retaining row values', async () => {
  const rows = ['{"id":"Prüfung"}', '{"id":"two"}', '{"id":"three"}'];
  const mock = mockSnapshotClient([{ table: 'Fixture', ...column }], [rows.slice(0, 2), rows.slice(2), []]);
  const snapshot = await readCopySnapshot(mock.client);
  assert.deepEqual(snapshot.tables.Fixture, fingerprintRows(rows));
  assert.deepEqual(snapshot.columns.Fixture, [column]);
  assert.equal(mock.calls.filter(sql => sql === 'FETCH FORWARD 200 FROM pilot_copy_rows').length, 3);
  assert.equal(mock.calls.at(-1), 'CLOSE pilot_copy_rows');
  assert(!JSON.stringify(snapshot).includes('Prüfung'));
});
