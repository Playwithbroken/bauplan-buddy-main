import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, realpath, readdir, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { Client } from 'pg';
import { confirmCompanyStorage, storageInstallation } from '../services/api-gateway/src/domain/companyStorage';

// No configured database, .env or external connection string is accepted.
async function main() {
  assert.equal(process.argv.length, 2, 'No database arguments accepted.');
  const root = resolve(__dirname, '..');
  const pgRoot = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'PostgreSQL');
  const versions = (await readdir(pgRoot)).filter(name => /^\d+$/.test(name)).sort((a, b) => Number(b) - Number(a));
  const version = versions.find(name => existsSync(join(pgRoot, name, 'bin', 'initdb.exe')));
  assert(version, 'Native PostgreSQL required for this isolated Windows check.');
  const bin = await realpath(join(pgRoot, version, 'bin'));
  const parent = await realpath(tmpdir());
  const temporary = await realpath(await mkdtemp(join(parent, 'bauplan-company-storage-')));
  const assertOwned = () => {
    assert.equal(dirname(temporary), parent);
    assert(basename(temporary).startsWith('bauplan-company-storage-'));
  };
  assertOwned();
  const data = join(temporary, 'data');
  const free = createServer();
  await new Promise<void>((done, fail) => { free.once('error', fail); free.listen(0, '127.0.0.1', done); });
  const port = (free.address() as { port: number }).port;
  await new Promise<void>((done, fail) => free.close(error => error ? fail(error) : done()));
  const run = (exe: string, args: string[], detachPipes = false) => {
    const result = spawnSync(join(bin, exe), args, { windowsHide: true, timeout: 30_000, encoding: 'utf8', stdio: detachPipes ? 'ignore' : ['ignore', 'pipe', 'pipe'] });
    if (result.error || result.status !== 0) throw new Error(`${exe} failed: ${result.error?.message ?? result.stderr ?? result.status}`);
  };
  const client = new Client({ host: '127.0.0.1', port, user: 'postgres', database: 'postgres', password: '', ssl: false, connectionTimeoutMillis: 5000 });
  let started = false, connected = false;
  try {
    run('initdb.exe', ['-D', data, '--username=postgres', '--encoding=UTF8', '--no-locale', '--auth-local=trust', '--auth-host=trust']);
    run('pg_ctl.exe', ['-D', data, '-l', join(temporary, 'postgres.log'), '-o', `-p ${port} -h 127.0.0.1`, '-w', 'start'], true);
    started = true;
    await client.connect(); connected = true;
    await client.query('CREATE TABLE "Organization" ("id" TEXT PRIMARY KEY, "name" TEXT NOT NULL)');
    await client.query(`INSERT INTO "Organization" VALUES ('firm-a','Synthetic A'),('firm-b','Synthetic B')`);
    await client.query(await readFile(join(root, 'prisma/migrations/20261127120000_company_storage_confirmation/migration.sql'), 'utf8'));
    assert((await client.query('SELECT "storageSelectionRequired" FROM "Organization"')).rows.every(row => row.storageSelectionRequired === false));
    assert.deepEqual((await client.query('SELECT "id", "name", "storageConfirmation" FROM "Organization" ORDER BY "id"')).rows, [
      { id: 'firm-a', name: 'Synthetic A', storageConfirmation: null }, { id: 'firm-b', name: 'Synthetic B', storageConfirmation: null },
    ]);
    const installation = storageInstallation({ DATA_STORAGE_INSTALLATION_ID: 'isolated-pilot', DATA_STORAGE_MODE: 'self-hosted', DATA_STORAGE_OPERATOR: 'Synthetic operator', DATA_STORAGE_REGION: 'Synthetic region', DATA_STORAGE_DOCUMENTS: 'Synthetic private files', DATA_STORAGE_AUTHENTICATION: 'Synthetic auth' })!;
    const confirmation = confirmCompanyStorage({ mode: installation.mode, installationId: installation.id, expectedInstallation: installation, confirmation: 'CONFIRM_COMPANY_STORAGE' }, installation, null, 'ADMIN');
    const json = JSON.stringify(confirmation);
    await client.query('UPDATE "Organization" SET "storageConfirmation"=$1::jsonb WHERE "id"=$2', [json, 'firm-a']);
    assert.deepEqual((await client.query('SELECT "storageConfirmation" FROM "Organization" WHERE "id"=$1', ['firm-a'])).rows[0].storageConfirmation, confirmation);
    assert.equal((await client.query('SELECT "storageConfirmation" FROM "Organization" WHERE "id"=$1', ['firm-b'])).rows[0].storageConfirmation, null);
    await client.query('UPDATE "Organization" SET "storageConfirmation"=$1::jsonb WHERE "id"=$2', [json, 'firm-a']);
    await assert.rejects(client.query('UPDATE "Organization" SET "storageConfirmation"=NULL WHERE "id"=$1', ['firm-a']), /company storage migration required/);
    await assert.rejects(client.query('UPDATE "Organization" SET "storageConfirmation"=$1::jsonb WHERE "id"=$2', [JSON.stringify({ ...confirmation, installation: { ...installation, region: 'Different region' } }), 'firm-a']), /company storage migration required/);
    await assert.rejects(client.query('UPDATE "Organization" SET "storageConfirmation"=$1::jsonb WHERE "id"=$2', ['{}', 'firm-b']), /Organization_storageConfirmation_object/);
    assert.deepEqual((await client.query('SELECT "storageConfirmation" FROM "Organization" WHERE "id"=$1', ['firm-a'])).rows[0].storageConfirmation, confirmation);
    console.log('[company-storage-db] PASS: additive migration, preserved companies, isolated binding, round trip, unchanged retry, blocked clear/change and malformed first binding.');
  } finally {
    if (connected) await client.end();
    if (started) run('pg_ctl.exe', ['-D', data, '-m', 'fast', '-w', 'stop'], true);
    assertOwned();
    await rm(temporary, { recursive: true, force: true });
    console.log('[company-storage-db] Temporary PostgreSQL stopped and owned directory removed.');
  }
}
main().catch(error => { console.error(error instanceof Error ? error.message : 'Storage check failed'); process.exitCode = 1; });
