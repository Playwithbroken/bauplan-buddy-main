// No dotenv: use only the dedicated local Supabase test database, never app credentials.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Client } from 'pg';
import { assertGoodsReceiptBatchUpgradeReady } from './goods-receipt-batch-preflight';

async function main() {
  const args = ['--yes', 'supabase@2.117.0', 'status', '--workdir', 'local-auth', '-o', 'json'];
  const output = process.platform === 'win32'
    ? execFileSync('cmd.exe', ['/d', '/s', '/c', `npx ${args.join(' ')}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    : execFileSync('npx', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const url = new URL(JSON.parse(output).DB_URL);
  assert.equal(url.hostname, '127.0.0.1'); assert.equal(url.port, '46322');
  const schema = `batch_upgrade_test_${randomUUID().replaceAll('-', '')}`;
  const client = new Client({ connectionString: url.toString(), connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query(`CREATE SCHEMA "${schema}"`);
    await client.query(`SET LOCAL search_path TO "${schema}"`);
    // Focused pre-upgrade table fixture with two existing tenant-scoped receipts.
    await client.query(`CREATE TABLE "DocumentInboxItem" (id TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, content BYTEA NOT NULL, UNIQUE ("organizationId", id))`);
    await client.query(`CREATE TABLE "GoodsReceipt" (id TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, number TEXT NOT NULL, "supplierDeliveryNoteNumber" TEXT, "receiptDate" TIMESTAMP NOT NULL, status TEXT NOT NULL)`);
    await client.query(`INSERT INTO "DocumentInboxItem" VALUES ('doc-a','a',decode('010203','hex')),('doc-b','b',decode('040506','hex'))`);
    await client.query(`INSERT INTO "GoodsReceipt" VALUES ('legacy-a','a','WE-1','LS-1','2026-09-01','COMPLETED'),('legacy-b','b','WE-2',NULL,'2026-09-02','COMPLETED')`);
    const receiptsBefore = (await client.query(`SELECT * FROM "GoodsReceipt" ORDER BY id`)).rows;
    const originalsBefore = (await client.query(`SELECT * FROM "DocumentInboxItem" ORDER BY id`)).rows;
    await assertGoodsReceiptBatchUpgradeReady(client, schema);
    await client.query('SAVEPOINT partial_schema');
    await client.query(`ALTER TABLE "GoodsReceipt" ADD COLUMN "batchId" TEXT`);
    await assert.rejects(assertGoodsReceiptBatchUpgradeReady(client, schema), /BLOCKED/);
    await client.query('ROLLBACK TO SAVEPOINT partial_schema');
    await client.query('SAVEPOINT conflicting_object');
    await client.query(`CREATE TABLE "GoodsReceiptBatch" (id TEXT)`);
    await assert.rejects(assertGoodsReceiptBatchUpgradeReady(client, schema), /BLOCKED/);
    await client.query('ROLLBACK TO SAVEPOINT conflicting_object');
    await client.query(await readFile('prisma/migrations/20260928010000_goods_receipt_batch/migration.sql', 'utf8'));
    const receiptsAfter = (await client.query(`SELECT * FROM "GoodsReceipt" ORDER BY id`)).rows;
    assert(receiptsAfter.every(row => row.batchId === null));
    assert.deepEqual(receiptsAfter.map(({ batchId: _, ...row }) => row), receiptsBefore);
    assert.deepEqual((await client.query(`SELECT * FROM "DocumentInboxItem" ORDER BY id`)).rows, originalsBefore);
    await client.query(`INSERT INTO "GoodsReceiptBatch" (id,"organizationId","documentInboxItemId","extractionHash",assignments,"createdBy") VALUES ('batch-a','a','doc-a','synthetic','[]','tester')`);
    await client.query(`UPDATE "GoodsReceipt" SET "batchId"='batch-a' WHERE id='legacy-a'`);
    const failures = [
      [`UPDATE "GoodsReceipt" SET "batchId"='batch-a' WHERE id='legacy-b'`, '23503'],
      [`UPDATE "GoodsReceipt" SET "batchId"='missing' WHERE id='legacy-a'`, '23503'],
      [`INSERT INTO "GoodsReceiptBatch" (id,"organizationId","documentInboxItemId","extractionHash",assignments,"createdBy") VALUES ('bad','a','doc-b','x','[]','tester')`, '23503'],
      [`INSERT INTO "GoodsReceiptBatch" (id,"organizationId","documentInboxItemId","extractionHash",assignments,"createdBy") VALUES ('duplicate','a','doc-a','x','[]','tester')`, '23505'],
      [`DELETE FROM "GoodsReceiptBatch" WHERE id='batch-a'`, '23503'],
      [`DELETE FROM "DocumentInboxItem" WHERE id='doc-a'`, '23503'],
    ];
    for (const [sql, code] of failures) {
      await client.query('SAVEPOINT invalid_link');
      await assert.rejects(client.query(sql), (error: { code?: string }) => error.code === code);
      await client.query('ROLLBACK TO SAVEPOINT invalid_link');
    }
    console.log('PASS: preflight rejects partial schema; additive batch migration preserves existing receipt fields and original bytes; six database constraints verified.');
  } finally {
    try {
      await client.query('ROLLBACK');
      const remaining = await client.query('SELECT 1 FROM pg_namespace WHERE nspname = $1', [schema]);
      assert.equal(remaining.rowCount, 0);
    } finally {
      await client.end();
    }
  }
  console.log('PASS: temporary test schema fully rolled back; app database untouched.');
}
main().catch(() => { console.error('Batch upgrade rehearsal failed; connection details suppressed.'); process.exitCode = 1; });
