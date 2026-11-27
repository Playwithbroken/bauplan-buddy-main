// Explicit local-pilot source only. No app/service/worker is started on these copies.
import 'dotenv/config';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Client } from 'pg';
import { encryptBackupArchive, decryptBackupArchive } from './central-backup-envelope';
import {
  localPilotSource, copyName, requireOwnedCopy, verifyMigrationPrefix, readCopySnapshot, legacySnapshot,
  takeCopySnapshot, quoteIdentifier, MAX_COPY_BYTES, type MigrationFile, type MigrationHistory, type CopySnapshot,
} from './pilot-copy-rehearsal-core';

let stage = 'explicit-copy-mode';
async function main() {
  assert.deepEqual(process.argv.slice(2), ['--local-pilot-copy'], 'pilot_copy_mode_required');
  const sourceUrl = localPilotSource(process.env.DATABASE_URL);
  const sourceRole = decodeURIComponent(sourceUrl.username);
  assert(/^[A-Za-z_][A-Za-z0-9_]*$/.test(sourceRole), 'pilot_copy_source_role_invalid');
  const require = createRequire(resolve('package.json'));
  stage = 'verify-local-container';
  const container = execFileSync('docker', ['compose', 'ps', '-q', 'postgres'], { encoding: 'utf8', stdio: 'pipe', timeout: 10000 }).trim();
  assert(/^[a-f0-9]{12,64}$/.test(container), 'pilot_copy_container_invalid');
  const ports = JSON.parse(execFileSync('docker', ['inspect', '--format', '{{json .NetworkSettings.Ports}}', container],
    { encoding: 'utf8', stdio: 'pipe', timeout: 10000 }));
  assert(ports['5432/tcp']?.some((port: { HostPort: string }) => port.HostPort === '55432'), 'pilot_copy_container_port_invalid');
  const docker = (args: string[], input?: Buffer) => {
    try {
      return execFileSync('docker', ['exec', ...(input ? ['-i'] : []), container, ...args],
        { input, stdio: ['pipe', 'pipe', 'pipe'], timeout: 60000, maxBuffer: MAX_COPY_BYTES });
    } catch (error: unknown) {
      const stderr = typeof error === 'object' && error !== null && 'stderr' in error ? String(error.stderr) : '';
      const reason = ([
        [/read.only/i, 'read-only'], [/permission denied/i, 'permission'], [/does not exist/i, 'missing-object'],
        [/already exists/i, 'existing-object'], [/unsupported version/i, 'unsupported-version'],
        [/unexpected end/i, 'truncated-input'], [/could not read/i, 'read-failure'],
        [/connection.*failed/i, 'connection'], [/unrecognized configuration/i, 'configuration'],
        [/invalid byte/i, 'invalid-bytes'], [/input.*too short/i, 'short-input'],
      ] as const).find(([pattern]) => pattern.test(stderr))?.[1] ?? 'unclassified';
      // Bounded diagnostic category only, never raw SQL, rows or connection text.
      stage = `${stage}-process-${reason}`;
      throw error;
    }
  };
  const nonce = randomUUID().replaceAll('-', '');
  const names = [copyName('upgrade', nonce), copyName('recovery', nonce)];
  const created = new Set<string>(); const clients: Client[] = [];
  const source = new Client({ connectionString: sourceUrl.toString(), connectionTimeoutMillis: 10000,
    options: '-c default_transaction_read_only=on -c timezone=UTC -c statement_timeout=30000' });
  const adminUrl = new URL(sourceUrl); adminUrl.pathname = '/postgres';
  const admin = new Client({ connectionString: adminUrl.toString(), connectionTimeoutMillis: 10000 });
  let archive: Buffer | undefined; let restoredBytes: Buffer | undefined; let encrypted: Buffer | undefined;
  const key = randomBytes(32);
  let original: CopySnapshot | undefined;
  const readonlySnapshot = takeCopySnapshot;
  const history = async (client: Client) => (await client.query<MigrationHistory>(
    'SELECT migration_name,checksum,finished_at,rolled_back_at FROM public._prisma_migrations ORDER BY migration_name')).rows;
  try {
    stage = 'source-readonly-inventory';
    await source.connect();
    assert.equal((await source.query('SHOW default_transaction_read_only')).rows[0].default_transaction_read_only, 'on');
    assert.equal((await source.query('SELECT current_database() AS name')).rows[0].name, 'bauplan');
    await source.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const rls = (await source.query(`SELECT count(*)::int AS n FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relrowsecurity`)).rows[0].n;
    assert.equal(rls, 0, 'pilot_copy_rls_requires_separate_review');
    const size = (await source.query(`SELECT coalesce(sum(pg_total_relation_size(c.oid)),0)::text AS bytes
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r'`)).rows[0].bytes;
    assert(BigInt(size) <= BigInt(MAX_COPY_BYTES), 'pilot_copy_database_exceeds_lab_limit');
    const migrations: MigrationFile[] = [];
    for (const name of (await readdir('prisma/migrations')).filter(name => /^\d{14}_/.test(name)).sort()) {
      migrations.push({ name, checksum: createHash('sha256').update(await readFile(resolve('prisma/migrations', name, 'migration.sql'))).digest('hex') });
    }
    const pending = verifyMigrationPrefix(await history(source), migrations);
    original = await readCopySnapshot(source);
    const businessRows = Object.entries(original.tables).filter(([name]) => name !== '_prisma_migrations')
      .reduce((sum, [, table]) => sum + table.rowCount, 0);
    console.log(`Source inventory: ${Object.keys(original.tables).length} tables; ${businessRows} application rows; ${pending} pending migrations. Values and credentials suppressed.`);
    if (businessRows === 0) console.log('Scope warning: existing local pilot has no business records; this run is schema-only, not a real-company data acceptance.');

    stage = 'consistent-readonly-dump';
    const snapshotId = (await source.query('SELECT pg_export_snapshot() AS id')).rows[0].id;
    assert(/^[a-f0-9-]+$/i.test(snapshotId), 'pilot_copy_exported_snapshot_invalid');
    // pg_dump imports the same MVCC snapshot used for all source row fingerprints.
    archive = docker(['pg_dump', '-U', sourceRole, '-d', 'bauplan', '--format=custom', '--schema=public',
      '--no-owner', '--no-privileges', `--snapshot=${snapshotId}`]);
    assert(archive.length > 1000 && archive.length <= MAX_COPY_BYTES);
    const archiveHash = createHash('sha256').update(archive).digest('hex');
    encrypted = encryptBackupArchive(archive, key);
    restoredBytes = decryptBackupArchive(encrypted, key);
    assert.deepEqual(restoredBytes, archive);
    await source.query('ROLLBACK');

    stage = 'create-owned-copies';
    await admin.connect();
    const connectCopy = async (name: string) => {
      requireOwnedCopy(name, nonce, created);
      const url = new URL(sourceUrl); url.pathname = `/${name}`;
      const client = new Client({ connectionString: url.toString(), connectionTimeoutMillis: 10000,
        options: '-c timezone=UTC -c statement_timeout=30000' });
      await client.connect(); clients.push(client); return client;
    };
    const copies: Client[] = [];
    for (const name of names) {
      // CREATE must succeed before this exact target becomes eligible for restore/cleanup.
      await admin.query(`CREATE DATABASE ${quoteIdentifier(name)}`); created.add(name);
      const client = await connectCopy(name); copies.push(client);
      requireOwnedCopy(name, nonce, created);
      stage = 'verify-empty-owned-copy';
      assert.deepEqual((await readonlySnapshot(client)).tables, {}, 'pilot_copy_restore_target_not_empty');
      // Explicit --schema=public dumps include CREATE SCHEMA public. Only the
      // empty schema in this freshly created owned target may be removed; no CASCADE.
      requireOwnedCopy(name, nonce, created);
      stage = 'prepare-empty-owned-schema';
      await client.query('DROP SCHEMA public');
      stage = 'restore-owned-copy';
      docker(['pg_restore', '-U', sourceRole, '-d', name, '--exit-on-error', '--single-transaction', '--no-owner', '--no-privileges'], restoredBytes);
      const restored = await readonlySnapshot(client);
      stage = 'verify-restored-column-metadata';
      assert.deepEqual(restored.columns, original.columns, 'pilot_copy_restore_columns_differ');
      stage = 'verify-restored-row-fingerprints';
      assert.deepEqual(restored.tables, original.tables, 'pilot_copy_restore_rows_differ');
      stage = 'verify-restored-history';
      assert.equal(verifyMigrationPrefix(await history(client), migrations), pending);
    }

    const upgraded = copies[0];
    const deploy = () => {
      requireOwnedCopy(names[0], nonce, created);
      const target = new URL(sourceUrl); target.pathname = `/${names[0]}`;
      const env = { ...process.env, DATABASE_URL: target.toString(), DOTENV_CONFIG_PATH: resolve('local-auth', 'nonexistent-test-env'),
        MIGRATION_BASELINE_MODE: 'reconcile-existing', MIGRATION_BACKUP_CONFIRMED: 'verified',
        MIGRATION_RECONCILIATION_APPROVED: 'reviewed', MIGRATION_BACKUP_REFERENCE: `verified-memory-copy-${archiveHash}` };
      // These approvals apply only to this verified owned copy, never to the source.
      execFileSync(process.execPath, [require.resolve('tsx/cli'), 'scripts/migration-preflight.ts', 'deploy'], { env, stdio: 'pipe', timeout: 60000 });
      execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'],
        { env, stdio: 'pipe', timeout: 120000 });
    };
    stage = 'upgrade-copy-only'; deploy();
    assert.equal(verifyMigrationPrefix(await history(upgraded), migrations), 0);
    assert.deepEqual(await readonlySnapshot(upgraded, original), legacySnapshot(original), 'pilot_copy_upgrade_changed_legacy_data');
    const current = await readonlySnapshot(upgraded);
    stage = 'repeat-copy-upgrade'; deploy();
    assert.deepEqual(await readonlySnapshot(upgraded), current, 'pilot_copy_repeat_deploy_changed_data');
    stage = 'current-prisma-copy-read';
    const { PrismaClient } = require(resolve('libs/database/src/generated'));
    const upgradedUrl = new URL(sourceUrl); upgradedUrl.pathname = `/${names[0]}`;
    const db = new PrismaClient({ datasources: { db: { url: upgradedUrl.toString() } } });
    try {
      for (const [model, table] of [['organization', 'Organization'], ['project', 'Project'], ['invoice', 'Invoice'],
        ['companyAppointment', 'CompanyAppointment'], ['projectLaborEntry', 'ProjectLaborEntry']]) {
        assert.equal(await db[model].count(), current.tables[table].rowCount);
      }
    } finally { await db.$disconnect(); }

    stage = 'independent-recovery-and-source-unchanged';
    assert.deepEqual(await readonlySnapshot(copies[1]), original);
    // A new transaction detects concurrent source changes; it never rolls them back.
    assert.deepEqual(await readonlySnapshot(source), original, 'pilot_copy_source_changed_during_rehearsal');
    console.log(`PASS: consistent source snapshot restored independently twice; ${pending} migrations applied only to owned upgrade copy; all old columns/rows unchanged.`);
    console.log(`PASS: ${migrations.length} current migration checksums, ${Object.keys(current.tables).length} tables, current Prisma reads and unchanged repeat deploy verified.`);
    console.log('PASS: independent recovery copy and original local pilot remain at the original state. No service, auth-provider action, mail worker or external storage used.');
    console.log('Scope: ephemeral in-memory encrypted SQL archive and local same-container copies only; no retained company backup, production keys, provider/file recovery or Web/Windows acceptance.');
  } finally {
    archive?.fill(0); restoredBytes?.fill(0); encrypted?.fill(0); key.fill(0);
    await source.end().catch(() => undefined);
    await Promise.all(clients.map(client => client.end()));
    try {
      for (const name of created) {
        requireOwnedCopy(name, nonce, created);
        await admin.query(`DROP DATABASE ${quoteIdentifier(name)}`);
      }
      if (created.size > 0) assert.equal((await admin.query('SELECT datname FROM pg_database WHERE datname=ANY($1::text[])', [names])).rowCount, 0);
    } finally { await admin.end().catch(() => undefined); }
  }
  console.log('PASS: only the two copies created by this run were removed; source database not migrated or deleted.');
}
void main().catch((error: unknown) => {
  const candidate = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
  const code = /^[A-Z0-9]{5}$/.test(candidate) ? candidate : 'assertion-or-process';
  console.error(`Local pilot copy rehearsal failed at ${stage}; code=${code}; source/row/connection details suppressed.`);
  process.exitCode = 1;
});
