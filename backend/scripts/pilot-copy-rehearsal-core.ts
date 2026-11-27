import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import type { Client } from 'pg';

export const MAX_COPY_BYTES = 32 * 1024 * 1024;
export const quoteIdentifier = (name: string) => `"${name.replaceAll('"', '""')}"`;

export function localPilotSource(value: string | undefined): URL {
  let url: URL;
  try { url = new URL(value ?? ''); } catch { throw new Error('pilot_copy_source_invalid'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol)
    || !['localhost', '127.0.0.1'].includes(url.hostname) || url.port !== '55432'
    || url.pathname !== '/bauplan' || url.hash || !url.username
    || [...url.searchParams.keys()].some(key => key !== 'schema')
    || url.searchParams.getAll('schema').length > 1
    || (url.searchParams.get('schema') ?? 'public') !== 'public') {
    throw new Error('pilot_copy_source_not_approved');
  }
  return url;
}

export function copyName(role: 'upgrade' | 'recovery', nonce: string): string {
  assert(/^[a-f0-9]{32}$/.test(nonce), 'pilot_copy_nonce_invalid');
  assert(role === 'upgrade' || role === 'recovery', 'pilot_copy_role_invalid');
  return `pilot_copy_${role}_${nonce}`;
}

export function requireOwnedCopy(name: string, nonce: string, created: ReadonlySet<string>): void {
  assert(name === copyName('upgrade', nonce) || name === copyName('recovery', nonce), 'pilot_copy_target_invalid');
  assert(created.has(name), 'pilot_copy_target_not_created');
}

export interface MigrationFile { name: string; checksum: string }
export interface MigrationHistory {
  migration_name: string; checksum: string; finished_at: Date | null; rolled_back_at: Date | null;
}
export function verifyMigrationPrefix(history: MigrationHistory[], files: MigrationFile[]): number {
  assert(history.length > 0 && history.length <= files.length, 'pilot_copy_history_length_invalid');
  for (let index = 0; index < history.length; index++) {
    const row = history[index];
    assert(row.finished_at && !row.rolled_back_at, 'pilot_copy_history_incomplete');
    assert.equal(row.migration_name, files[index].name, 'pilot_copy_history_not_exact_prefix');
    assert.equal(row.checksum, files[index].checksum, 'pilot_copy_history_checksum_changed');
  }
  return files.length - history.length;
}

export function fingerprintRows(rows: Iterable<string>, maxBytes = MAX_COPY_BYTES) {
  assert(Number.isSafeInteger(maxBytes) && maxBytes > 0 && maxBytes <= MAX_COPY_BYTES, 'pilot_copy_budget_invalid');
  const digest = createHash('sha256');
  let rowCount = 0; let byteSize = 0;
  for (const row of rows) {
    const length = Buffer.byteLength(row);
    byteSize += length;
    assert(byteSize <= maxBytes, 'pilot_copy_snapshot_size_exceeded');
    digest.update(`${length}:`); digest.update(row); rowCount++;
  }
  return { rowCount, byteSize, sha256: digest.digest('hex') };
}

interface Column {
  name: string; type: string; nullable: string; defaultValue: string | null;
  length: number | null; precision: number | null; scale: number | null;
}
export interface CopySnapshot {
  columns: Record<string, Column[]>;
  tables: Record<string, ReturnType<typeof fingerprintRows>>;
}

// Caller must hold a read-only transaction. Cursor batches bound client memory;
// JSON byte limits are explicit laboratory limits, not large-company support.
export async function readCopySnapshot(client: Client, legacy?: CopySnapshot): Promise<CopySnapshot> {
  assert.equal((await client.query('SHOW transaction_read_only')).rows[0].transaction_read_only, 'on');
  const metadata = (await client.query(`SELECT table_name AS "table",column_name AS name,udt_name AS type,
    is_nullable AS nullable,column_default AS "defaultValue",character_maximum_length AS length,
    numeric_precision AS precision,numeric_scale AS scale FROM information_schema.columns
    WHERE table_schema='public' ORDER BY table_name,ordinal_position`)).rows;
  const actual: Record<string, Column[]> = {};
  for (const { table, ...column } of metadata) (actual[table] ??= []).push(column as Column);
  const columns = legacy ? Object.fromEntries(Object.entries(legacy.columns).filter(([name]) => name !== '_prisma_migrations')) : actual;
  const tables: CopySnapshot['tables'] = {};
  let remaining = MAX_COPY_BYTES;
  for (const [table, expected] of Object.entries(columns)) {
    assert(actual[table], 'pilot_copy_legacy_table_missing');
    for (const column of expected) {
      assert.deepEqual(actual[table].find(entry => entry.name === column.name), column, 'pilot_copy_legacy_column_changed');
    }
    const expression = legacy
      ? '(SELECT jsonb_object_agg(entry.key,entry.value) FROM jsonb_each(to_jsonb(t)) entry WHERE entry.key=ANY($1::text[]))'
      : 'to_jsonb(t)';
    await client.query(`DECLARE pilot_copy_rows NO SCROLL CURSOR FOR SELECT (${expression})::text AS row
      FROM public.${quoteIdentifier(table)} t ORDER BY row`, legacy ? [expected.map(column => column.name)] : []);
    const digest = createHash('sha256'); let rowCount = 0; let byteSize = 0;
    try {
      while (true) {
        const batch = (await client.query('FETCH FORWARD 200 FROM pilot_copy_rows')).rows;
        if (batch.length === 0) break;
        for (const { row } of batch) {
          const length = Buffer.byteLength(row);
          byteSize += length; remaining -= length;
          assert(remaining >= 0, 'pilot_copy_snapshot_size_exceeded');
          digest.update(`${length}:`); digest.update(row); rowCount++;
        }
      }
    } finally { await client.query('CLOSE pilot_copy_rows'); }
    tables[table] = { rowCount, byteSize, sha256: digest.digest('hex') };
  }
  return { columns, tables };
}

export function legacySnapshot(snapshot: CopySnapshot): CopySnapshot {
  return {
    columns: Object.fromEntries(Object.entries(snapshot.columns).filter(([name]) => name !== '_prisma_migrations')),
    tables: Object.fromEntries(Object.entries(snapshot.tables).filter(([name]) => name !== '_prisma_migrations')),
  };
}

// For callers without an active transaction. Existing exported source snapshots
// use readCopySnapshot directly so pg_dump shares that same transaction.
export async function takeCopySnapshot(client: Client, legacy?: CopySnapshot): Promise<CopySnapshot> {
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  try {
    await client.query("SET LOCAL TIME ZONE 'UTC'");
    return await readCopySnapshot(client, legacy);
  } finally { await client.query('ROLLBACK'); }
}
