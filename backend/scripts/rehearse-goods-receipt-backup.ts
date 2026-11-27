// No dotenv. Synthetic data only, in newly created databases of the local auth lab.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { readdir, readFile, mkdtemp, cp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, dirname, basename } from 'node:path';
import { createRequire } from 'node:module';
import { Client } from 'pg';
import { assertGoodsReceiptBatchUpgradeReady, GOODS_RECEIPT_BATCH_MIGRATION } from './goods-receipt-batch-preflight';
import { seedAgendaLabor, verifyAgendaLabor } from './central-backup-agenda-labor.fixture';

const container = 'supabase_db_bauplan-auth-test';
let stage = 'local-status';
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;
const docker = (args: string[], input?: Buffer) => execFileSync('docker', ['exec', ...(input ? ['-i'] : []), container, ...args], {
  input, stdio: ['pipe', 'pipe', 'pipe'], timeout: 60000, maxBuffer: 32 * 1024 * 1024,
});

type Columns = Record<string, string[]>;
async function columns(client: Client): Promise<Columns> {
  const rows = (await client.query(`SELECT table_name,array_agg(column_name::text ORDER BY ordinal_position) AS names
    FROM information_schema.columns WHERE table_schema='public' GROUP BY table_name ORDER BY table_name`)).rows;
  return Object.fromEntries(rows.map(row => [row.table_name, row.names]));
}

async function snapshot(client: Client, legacyColumns?: Columns) {
  const tables = (await client.query(`SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename`)).rows;
  const result: Record<string, string[]> = {};
  const actualColumns = legacyColumns ? await columns(client) : undefined;
  const names: string[] = legacyColumns ? Object.keys(legacyColumns).filter(name => name !== '_prisma_migrations')
    : tables.map(row => row.tablename);
  for (const tablename of names) {
    if (legacyColumns) {
      assert(actualColumns?.[tablename], `Legacy table missing: ${tablename}`);
      for (const name of legacyColumns[tablename]) {
        assert(actualColumns[tablename].includes(name), `Legacy column missing: ${tablename}.${name}`);
      }
    }
    // Compare every old field without treating newly added tables/columns as data loss.
    // Missing old columns are rejected even for empty tables.
    const expression = legacyColumns
      ? '(SELECT jsonb_object_agg(entry.key,entry.value) FROM jsonb_each(to_jsonb(t)) entry WHERE entry.key=ANY($1::text[]))'
      : 'to_jsonb(t)';
    result[tablename] = (await client.query(`SELECT (${expression})::text AS row FROM public.${quote(tablename)} t ORDER BY row`,
      legacyColumns ? [legacyColumns[tablename]] : [])).rows.map(r => r.row);
  }
  return result;
}

async function seed(client: Client) {
  for (const org of ['a', 'b']) {
    await client.query(`INSERT INTO "Organization" (id,name,slug,"updatedAt") VALUES ($1,$1,$1,now())`, [org]);
    await client.query(`INSERT INTO "CommercialPositionTemplate" (id,"organizationId",code,name,description,type,unit,"unitPrice","updatedAt")
      VALUES ($1,$2,'M1','Synthetic material','Existing long text\nUnchanged','MATERIAL','kg',0.5678,now())`, [`catalog-${org}`, org]);
    await client.query(`INSERT INTO "BusinessPartner" (id,"organizationId",number,"legalName",roles,"updatedAt")
      VALUES ($1,$2,$1,'Synthetic customer',ARRAY['CUSTOMER']::"BusinessPartnerRole"[],now())`, [`customer-${org}`, org]);
    await client.query(`INSERT INTO "Quote" (id,number,"organizationId","customerId",status,"totalAmount","updatedAt")
      VALUES ($1,$1,$2,$3,'APPROVED',1.14,now())`, [`quote-${org}`, org, `customer-${org}`]);
    await client.query(`INSERT INTO "QuoteItem" (id,"quoteId",position,description,quantity,unit,"unitPrice")
      VALUES ($1,$2,1,'Synthetic material',2,'kg',0.5678)`, [`quote-line-${org}`, `quote-${org}`]);
    await client.query(`INSERT INTO "Project" (id,number,"organizationId","customerId","quoteId",name,"updatedAt")
      VALUES ($1,$1,$2,$3,$4,'Synthetic project',now())`, [`project-${org}`, org, `customer-${org}`, `quote-${org}`]);
    await client.query(`INSERT INTO "Invoice" (id,number,"organizationId","customerId","projectId","issueDate","dueDate","subtotalAmount","taxAmount","totalAmount","updatedAt")
      VALUES ($1,$1,$2,$3,$4,now(),now(),1.14,0.22,1.36,now())`, [`outgoing-${org}`, org, `customer-${org}`, `project-${org}`]);
    await client.query(`INSERT INTO "InvoiceItem" (id,"invoiceId",description,quantity,unit,"unitPrice","taxRate")
      VALUES ($1,$2,'Synthetic material',2,'kg',0.5678,19)`, [`outgoing-line-${org}`, `outgoing-${org}`]);
    await client.query(`INSERT INTO "BusinessPartner" (id,"organizationId",number,"legalName",roles,"updatedAt") VALUES ($1,$2,$1,'Synthetic supplier',ARRAY['SUPPLIER']::"BusinessPartnerRole"[],now())`, [`partner-${org}`, org]);
    await client.query(`INSERT INTO "Supplier" (id,name,code,"organizationId","businessPartnerId","updatedAt") VALUES ($1,'Synthetic supplier',$1,$2,$3,now())`, [`supplier-${org}`, org, `partner-${org}`]);
    await client.query(`INSERT INTO "InventoryItem" (id,sku,name,category,unit,"organizationId","updatedAt") VALUES ($1,$1,'Profil','Test','C62',$2,now())`, [`item-${org}`, org]);
    await client.query(`INSERT INTO "PurchaseOrder" (id,number,"supplierId","organizationId",status,"totalAmount","updatedAt") VALUES ($1,$1,$2,$3,'PARTIALLY_RECEIVED',125,now())`, [`order-${org}`, `supplier-${org}`, org]);
    await client.query(`INSERT INTO "PurchaseOrderLine" (id,"purchaseOrderId","inventoryItemId",quantity,"receivedQuantity","unitPrice","totalPrice") VALUES ($1,$2,$3,5,2.5,25,125)`, [`line-${org}`, `order-${org}`, `item-${org}`]);
    await client.query(`INSERT INTO "GoodsReceipt" (id,number,"purchaseOrderId","organizationId","receivedBy",status,"supplierDeliveryNoteNumber","updatedAt") VALUES ($1,$1,$2,$3,'test','COMPLETED',$4,now())`, [`receipt-${org}`, `order-${org}`, org, org === 'a' ? 'LS-OLD' : null]);
    await client.query(`INSERT INTO "GoodsReceiptLine" (id,"goodsReceiptId","purchaseOrderLineId","inventoryItemId","receivedQuantity","qualityCheck") VALUES ($1,$2,$3,$4,2.5,'PASSED')`, [`received-${org}`, `receipt-${org}`, `line-${org}`, `item-${org}`]);
    const bytes = Buffer.from(`Synthetic original ${org}\n\u0000\u00e4`);
    await client.query(`INSERT INTO "DocumentInboxItem" (id,"organizationId","fileName","mimeType","byteSize",sha256,content,"createdBy","updatedAt") VALUES ($1,$2,'test.bin','application/octet-stream',$3,$4,$5,'test',now())`,
      [`doc-${org}`, org, bytes.length, createHash('sha256').update(bytes).digest('hex'), bytes]);
  }
}

async function main() {
  const prismaMode = process.argv.includes('--prisma');
  const require = createRequire(resolve('package.json'));
  let migrationWorkspace: string | undefined;
  const args = ['--yes', 'supabase@2.117.0', 'status', '--workdir', 'local-auth', '-o', 'json'];
  const output = process.platform === 'win32'
    ? execFileSync('cmd.exe', ['/d', '/s', '/c', `npx ${args.join(' ')}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    : execFileSync('npx', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const url = new URL(JSON.parse(output).DB_URL);
  assert.equal(url.hostname, '127.0.0.1'); assert.equal(url.port, '46322');
  const suffix = randomUUID().replaceAll('-', '');
  const names = ['source', 'upgrade', 'recovery'].map(role => `batch_backup_${role}_${suffix}`);
  const created: string[] = [];
  const clients: Client[] = [];
  const admin = new Client({ connectionString: url.toString(), connectionTimeoutMillis: 10000 });
  await admin.connect();
  function deploy(name: string, schemaPath: string, fresh = false) {
    assert(names.includes(name) && created.includes(name));
    const target = new URL(url); target.pathname = `/${name}`;
    const env = { ...process.env, DATABASE_URL: target.toString(),
      DOTENV_CONFIG_PATH: resolve('local-auth', 'nonexistent-test-env'),
      MIGRATION_BASELINE_MODE: fresh ? 'fresh' : 'reconcile-existing',
      MIGRATION_BACKUP_CONFIRMED: fresh ? '' : 'verified',
      MIGRATION_RECONCILIATION_APPROVED: fresh ? '' : 'reviewed',
      MIGRATION_BACKUP_REFERENCE: `synthetic-memory-restore-${suffix}` };
    execFileSync(process.execPath, [require.resolve('tsx/cli'), 'scripts/migration-preflight.ts', 'deploy'], { env, stdio: 'pipe', timeout: 60000 });
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy', '--schema', schemaPath], { env, stdio: 'pipe', timeout: 60000 });
  }
  async function create(name: string) {
    assert(/^batch_backup_(source|upgrade|recovery)_[a-f0-9]{32}$/.test(name));
    await admin.query(`CREATE DATABASE ${quote(name)}`); created.push(name);
  }
  async function connect(name: string) {
    const target = new URL(url); target.pathname = `/${name}`;
    const client = new Client({ connectionString: target.toString(), connectionTimeoutMillis: 10000 });
    await client.connect(); clients.push(client); return client;
  }
  try {
    stage = 'build-full-pre-batch-schema';
    await create(names[0]); const source = await connect(names[0]);
    const allMigrations = (await readdir('prisma/migrations')).filter(name => /^\d{14}_/.test(name)).sort();
    const migrations = allMigrations.filter(name => name < GOODS_RECEIPT_BATCH_MIGRATION);
    const pendingMigrations = allMigrations.filter(name => name >= GOODS_RECEIPT_BATCH_MIGRATION);
    assert(migrations.length > 30);
    assert(pendingMigrations.includes('20261004020000_project_labor_costs'));
    assert(pendingMigrations.includes('20261004030000_personal_company_agenda'));
    if (prismaMode) {
      // Runtime fixture copies only; never move or hide repository migrations.
      migrationWorkspace = await mkdtemp(resolve(tmpdir(), 'bauplan-prisma-rehearsal-'));
      await cp('prisma/schema.prisma', resolve(migrationWorkspace, 'schema.prisma'));
      for (const migration of [...migrations, 'migration_lock.toml']) {
        await cp(resolve('prisma/migrations', migration), resolve(migrationWorkspace, 'migrations', migration), { recursive: true });
      }
      deploy(names[0], resolve(migrationWorkspace, 'schema.prisma'), true);
      const history = (await source.query('SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name')).rows;
      assert.deepEqual(history.map(row => row.migration_name), migrations);
    } else {
      for (const migration of migrations) {
        stage = `schema-${migration}`;
        await source.query(await readFile(`prisma/migrations/${migration}/migration.sql`, 'utf8'));
      }
    }
    stage = 'seed-synthetic-data';
    await seed(source);
    const legacyColumns = await columns(source);
    const before = await snapshot(source);
    stage = 'dump-and-restore';
    const backup = docker(['pg_dump', '-U', 'postgres', '-d', names[0], '--format=custom', '--no-owner', '--no-privileges']);
    assert(backup.length > 1000);
    await create(names[1]);
    docker(['pg_restore', '-U', 'postgres', '-d', names[1], '--exit-on-error', '--single-transaction', '--no-owner', '--no-privileges'], backup);
    const upgraded = await connect(names[1]);
    assert.deepEqual(await snapshot(upgraded), before);
    stage = 'restored-original-protection';
    await assert.rejects(upgraded.query(`UPDATE "DocumentInboxItem" SET content=decode('00','hex') WHERE id='doc-a'`), (e: { code?: string }) => e.code === 'P0001');
    stage = prismaMode ? 'apply-all-pending-upgrades' : 'apply-batch-upgrade';
    await assertGoodsReceiptBatchUpgradeReady(upgraded, 'public');
    if (prismaMode) {
      deploy(names[1], resolve('prisma/schema.prisma'));
      const history = (await upgraded.query('SELECT migration_name, checksum, finished_at, rolled_back_at FROM _prisma_migrations ORDER BY migration_name')).rows;
      assert.deepEqual(history.map(row => row.migration_name), allMigrations);
      for (const row of history) {
        assert(row.finished_at && !row.rolled_back_at);
        assert.equal(row.checksum, createHash('sha256').update(await readFile(`prisma/migrations/${row.migration_name}/migration.sql`)).digest('hex'));
      }
      stage = 'repeat-prisma-deploy';
      const afterFirst = await snapshot(upgraded);
      deploy(names[1], resolve('prisma/schema.prisma'));
      assert.deepEqual(await snapshot(upgraded), afterFirst);
    } else {
      await upgraded.query(await readFile(`prisma/migrations/${GOODS_RECEIPT_BATCH_MIGRATION}/migration.sql`, 'utf8'));
    }
    const { _prisma_migrations: ignoredHistory, ...businessBefore } = before;
    assert.deepEqual(await snapshot(upgraded, legacyColumns), businessBefore);
    if (prismaMode) {
      stage = 'verify-new-fields-and-fixtures';
      const catalog = (await upgraded.query('SELECT "costPrice","costNote","positionTitle" FROM "CommercialPositionTemplate" ORDER BY id')).rows;
      assert.deepEqual(catalog, [{ costPrice: null, costNote: null, positionTitle: null }, { costPrice: null, costNote: null, positionTitle: null }]);
      for (const table of ['Quote', 'Invoice']) {
        assert.deepEqual((await upgraded.query(`SELECT "documentTemplate" FROM ${quote(table)} ORDER BY id`)).rows,
          [{ documentTemplate: null }, { documentTemplate: null }]);
      }
      for (const table of ['ProjectLaborEntry', 'CompanyAppointment', 'CompanyAppointmentAssignee', 'InvoicePayment', 'CustomerOrderConfirmation']) {
        assert.equal((await upgraded.query(`SELECT count(*)::int AS n FROM ${quote(table)}`)).rows[0].n, 0,
          `Upgrade must not invent business data in ${table}`);
      }
      await seedAgendaLabor(upgraded); await verifyAgendaLabor(upgraded);
    }
    assert.equal((await upgraded.query(`SELECT count(*)::int AS n FROM "GoodsReceipt" WHERE "batchId" IS NOT NULL`)).rows[0].n, 0);
    await upgraded.query(`INSERT INTO "GoodsReceiptBatch" (id,"organizationId","documentInboxItemId","extractionHash",assignments,"createdBy") VALUES ('batch','a','doc-a','synthetic','[]','test')`);
    await upgraded.query(`UPDATE "GoodsReceipt" SET "batchId"='batch' WHERE id='receipt-a'`);
    await assert.rejects(upgraded.query(`UPDATE "GoodsReceipt" SET "batchId"='batch' WHERE id='receipt-b'`), (e: { code?: string }) => e.code === '23503');
    if (prismaMode) {
      stage = 'current-prisma-client-read';
      const { PrismaClient } = require(resolve('libs/database/src/generated'));
      const target = new URL(url); target.pathname = `/${names[1]}`;
      const db = new PrismaClient({ datasources: { db: { url: target.toString() } } });
      try {
        const receipt = await db.goodsReceipt.findUniqueOrThrow({ where: { id: 'receipt-a' }, include: { batch: true, lines: true } });
        assert.equal(receipt.batch.id, 'batch');
        assert.equal(receipt.batch.documentInboxItemId, 'doc-a');
        assert.equal(receipt.lines[0].receivedQuantity.toString(), '2.5');
        const original = await db.documentInboxItem.findUniqueOrThrow({ where: { id: 'doc-a' } });
        assert.equal(createHash('sha256').update(original.content).digest('hex'), original.sha256);
        const agenda = await db.companyAppointment.findMany({ where: { organizationId: 'a' }, include: { assignees: true } });
        assert.equal(agenda.length, 4);
        assert.equal(agenda.reduce((count: number, entry: { assignees: unknown[] }) => count + entry.assignees.length, 0), 5);
        const labor = await db.projectLaborEntry.findMany({ where: { organizationId: 'a', status: 'APPROVED' } });
        assert.equal(labor.length, 1); assert.equal(labor[0].laborCost.toFixed(2), '286.96');
      } finally { await db.$disconnect(); }
    }
    stage = 'independent-pre-upgrade-recovery';
    await create(names[2]);
    docker(['pg_restore', '-U', 'postgres', '-d', names[2], '--exit-on-error', '--single-transaction', '--no-owner', '--no-privileges'], backup);
    const recovered = await connect(names[2]);
    assert.deepEqual(await snapshot(recovered), before);
    await assertGoodsReceiptBatchUpgradeReady(recovered, 'public');
    assert.deepEqual(await snapshot(source), before);
    console.log(`PASS: previous schema (${migrations.length} migrations) restored independently twice; every legacy table/column/row preserved through the upgrade; immutable originals and tenant constraint verified.`);
    console.log(prismaMode
      ? `PASS: all ${pendingMigrations.length} pending migrations deployed; ${allMigrations.length} real history entries/checksums verified; existing-schema preflight; repeated deploy leaves data/history unchanged.`
      : 'Scope: synthetic previous-schema state, direct SQL migration; no Prisma deployment-history, production backup or application rollback certification.');
    if (prismaMode) {
      console.log('PASS: additive catalog/template fields remain null; no invented appointments, labor, payments or confirmations. New agenda/labor fixtures and current Prisma reads work after upgrade.');
      console.log('Scope: synthetic SQL recovery and upgrade only; not existing-firm rollout, auth-provider recovery, full application rollback or production certification.');
    }
  } finally {
    await Promise.all(clients.map(client => client.end()));
    try {
      for (const name of created.reverse()) {
        assert(names.includes(name) && /^batch_backup_(source|upgrade|recovery)_[a-f0-9]{32}$/.test(name));
        await admin.query(`DROP DATABASE ${quote(name)}`);
      }
      const remaining = await admin.query('SELECT datname FROM pg_database WHERE datname = ANY($1::text[])', [names]);
      assert.equal(remaining.rowCount, 0);
    } finally {
      await admin.end();
      if (migrationWorkspace) {
        assert.equal(dirname(migrationWorkspace), resolve(tmpdir()));
        assert(basename(migrationWorkspace).startsWith('bauplan-prisma-rehearsal-'));
        await rm(migrationWorkspace, { recursive: true });
      }
    }
  }
  console.log('PASS: all three disposable databases removed; existing app database untouched.');
}
main().catch((error: { code?: string; table?: string; column?: string }) => {
  console.error(`Backup rehearsal failed at ${stage}; code=${error.code ?? 'assertion-or-process'}; table=${error.table ?? '-'}; column=${error.column ?? '-'}; connection details suppressed.`);
  process.exitCode = 1;
});
