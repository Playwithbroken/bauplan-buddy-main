import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, readdir, realpath, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import process from 'node:process';
import { Client } from 'pg';
import {
  parseProcurementRehearsalFixture,
  type ProcurementRehearsalFixture,
} from './procurement-rehearsal-core';

const TEMP_PREFIX = 'bauplan-procurement-db-test-';
const backendDirectory = resolve(process.cwd());
const workspaceDirectory = resolve(backendDirectory, '..');
const packageManagerEntry = process.env.npm_execpath;
const usesPnpm = packageManagerEntry
  ? basename(packageManagerEntry).toLowerCase().includes('pnpm')
  : true;

const isInsideWorkspace = (path: string) => {
  const workspace = workspaceDirectory.toLowerCase();
  const candidate = path.toLowerCase();
  return candidate === workspace || candidate.startsWith(`${workspace}${sep}`);
};

const readRehearsalFixture = async (): Promise<ProcurementRehearsalFixture | null> => {
  const configured = process.env.PROCUREMENT_DB_TEST_REHEARSAL_FIXTURE?.trim();
  if (!configured) return null;
  const fixturePath = await realpath(resolve(configured));
  if (isInsideWorkspace(fixturePath)) {
    throw new Error(
      'PROCUREMENT_DB_TEST_REHEARSAL_FIXTURE must stay outside the workspace to prevent staging pilot data.',
    );
  }
  const fixtureStat = await stat(fixturePath);
  if (!fixtureStat.isFile() || fixtureStat.size > 10 * 1024 * 1024) {
    throw new Error('Procurement rehearsal fixture must be a JSON file no larger than 10 MiB.');
  }
  let input: unknown;
  try {
    input = JSON.parse(await readFile(fixturePath, 'utf8'));
  } catch {
    throw new Error('Procurement rehearsal fixture must contain valid JSON.');
  }
  const parsed = parseProcurementRehearsalFixture(input);
  if (parsed.ok === false) {
    throw new Error(`Procurement rehearsal fixture is not safely anonymized:\n${parsed.errors.join('\n')}`);
  }
  return parsed.value;
};

const validateExternalDatabaseUrl = (value: string) => {
  if (process.env.PROCUREMENT_DB_TEST_ALLOW_EXTERNAL !== 'true') {
    throw new Error(
      'PROCUREMENT_DB_TEST_ALLOW_EXTERNAL=true is required for an external test database.',
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('PROCUREMENT_DB_TEST_DATABASE_URL is not a valid URL.');
  }
  const databaseName = parsed.pathname.replace(/^\/+/, '');
  if (
    parsed.protocol !== 'postgresql:'
    || !['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname)
    || !/(^|[_-])(ci|test)([_-]|$)/i.test(databaseName)
  ) {
    throw new Error(
      'External procurement DB tests require PostgreSQL on loopback and a database name containing ci or test.',
    );
  }
  return value;
};

const findFreePort = () => new Promise<number>((resolvePort, reject) => {
  const server = createServer();
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    assert(address && typeof address === 'object');
    server.close((error) => error ? reject(error) : resolvePort(address.port));
  });
});

const findPostgresBin = async () => {
  const configured = process.env.POSTGRES_BIN?.trim();
  if (configured) return resolve(configured);
  if (process.platform === 'win32') {
    const root = join(process.env.ProgramFiles ?? 'C:\\Program Files', 'PostgreSQL');
    if (existsSync(root)) {
      const versions = (await readdir(root, { withFileTypes: true }))
        .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
        .sort((left, right) => Number(right.name) - Number(left.name));
      for (const version of versions) {
        const bin = join(root, version.name, 'bin');
        if (existsSync(join(bin, 'initdb.exe'))) return bin;
      }
    }
  }
  const probe = spawnSync('initdb', ['--version'], { encoding: 'utf8' });
  if (probe.status === 0) return '';
  throw new Error(
    'PostgreSQL initdb was not found. Set POSTGRES_BIN to the PostgreSQL bin directory.',
  );
};

const executable = (bin: string, name: string) => bin
  ? join(bin, process.platform === 'win32' ? `${name}.exe` : name)
  : name;

const run = (
  command: string,
  args: string[],
  environment: NodeJS.ProcessEnv = process.env,
  captureOutput = true,
) => {
  const result = spawnSync(command, args, {
    cwd: backendDirectory,
    env: environment,
    encoding: 'utf8',
    stdio: captureOutput ? ['ignore', 'pipe', 'pipe'] : ['ignore', 'ignore', 'ignore'],
  });
  if (result.status !== 0) {
    throw new Error([
      `Command failed: ${command} ${args.join(' ')}`,
      result.error?.message,
      result.stdout,
      result.stderr,
    ].filter(Boolean).join('\n'));
  }
  return result.stdout?.trim() ?? '';
};

const runPackageManager = (args: string[], environment: NodeJS.ProcessEnv) =>
  packageManagerEntry
    ? run(process.execPath, [packageManagerEntry, ...args], environment)
    : run('pnpm', args, environment);

const runRootScript = (script: string, environment: NodeJS.ProcessEnv) =>
  runPackageManager(usesPnpm ? [script] : ['run', script], environment);

const buildPackage = (filter: string, directory: string, environment: NodeJS.ProcessEnv) =>
  runPackageManager(
    usesPnpm ? ['--filter', filter, 'build'] : ['--prefix', directory, 'run', 'build'],
    environment,
  );

const waitForHealth = async (port: number, child: ChildProcess) => {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Procurement service exited with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/ready`);
      if (response.ok) return;
    } catch {
      // Service is still starting.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 200));
  }
  throw new Error('Procurement service did not become database-ready within 30 seconds');
};

const request = async (
  port: number,
  path: string,
  organizationId: string,
  method = 'POST',
  body?: unknown,
  role = 'ADMIN',
) => {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-tenant-id': organizationId,
      'x-role': role,
      'x-user-id': 'isolated-procurement-test',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return {
    status: response.status,
    payload: await response.json() as Record<string, any>,
  };
};

const syntheticSource = {
  schemaVersion: 1,
  exportedAt: '2026-08-31T12:00:00.000Z',
  purchaseOrders: [{
    id: 'local-order-1',
    number: 'BE-2026-0001',
    scope: 'company',
    projectId: null,
    costCenterId: 'KST-ALLG',
    supplierName: 'Synthetischer Lieferant',
    status: 'partially_received',
    priority: 'high',
    orderDate: '2026-08-20',
    requiredDate: '2026-09-01',
    confirmedDeliveryDate: null,
    deliveryAddress: 'Synthetisches Lager',
    requestedBy: 'SYNTHETIC-REQUESTER',
    approvedBy: 'SYNTHETIC-APPROVER',
    notes: 'SYNTHETIC-ORDER',
    createdAt: '2026-08-20T08:00:00.000Z',
    updatedAt: '2026-08-21T08:00:00.000Z',
    lines: [{
      id: 'local-order-line-1',
      description: 'Synthetisches Material',
      quantity: 10,
      unit: 'Stk',
      unitPrice: 100,
      projectPhaseId: null,
    }],
  }],
  goodsReceipts: [{
    id: 'local-receipt-1',
    number: 'WE-2026-0001',
    purchaseOrderId: 'local-order-1',
    supplierDeliveryNoteNumber: 'SYNTHETIC-LS-1',
    receivedAt: '2026-08-22T08:00:00.000Z',
    receivedBy: 'SYNTHETIC-RECEIVER',
    notes: 'SYNTHETIC-RECEIPT',
    lines: [{ purchaseOrderLineId: 'local-order-line-1', quantity: 4 }],
  }],
  supplierInvoices: [{
    id: 'local-invoice-1',
    number: 'ER-2026-0001',
    supplierName: 'Synthetischer Lieferant',
    purchaseOrderId: 'local-order-1',
    invoiceDate: '2026-08-23',
    dueDate: '2026-09-22',
    taxRate: 19,
    status: 'approved',
    createdBy: 'SYNTHETIC-ACCOUNTING',
    approvedBy: 'SYNTHETIC-APPROVER',
    paidAt: null,
    createdAt: '2026-08-23T08:00:00.000Z',
    updatedAt: '2026-08-23T09:00:00.000Z',
    lines: [{
      id: 'local-invoice-line-1',
      purchaseOrderLineId: 'local-order-line-1',
      description: 'Synthetisches Material',
      quantity: 4,
      unit: 'Stk',
      unitPrice: 100,
    }],
  }],
};

const verifyLegacyBusinessPartnerBackfill = async (databaseUrl: string) => {
  const admin = new Client({ connectionString: databaseUrl });
  await admin.connect();
  try { await admin.query('CREATE DATABASE partner_backfill_test'); } finally { await admin.end(); }
  const legacyUrl = new URL(databaseUrl); legacyUrl.pathname = '/partner_backfill_test';
  const legacy = new Client({ connectionString: legacyUrl.toString() });
  await legacy.connect();
  try {
    await legacy.query(`
      CREATE TABLE "Organization" ("id" TEXT PRIMARY KEY);
      CREATE TABLE "Supplier" (
        "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, "code" TEXT NOT NULL, "name" TEXT NOT NULL,
        "status" TEXT NOT NULL, "email" TEXT, "phone" TEXT, "paymentTerms" TEXT, "address" TEXT,
        "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE TABLE "Quote" ("organizationId" TEXT NOT NULL, "customerId" TEXT NOT NULL);
      CREATE TABLE "Project" ("organizationId" TEXT NOT NULL, "customerId" TEXT NOT NULL);
      CREATE TABLE "Invoice" ("organizationId" TEXT NOT NULL, "customerId" TEXT NOT NULL);
      CREATE TABLE "DeliveryNote" ("organizationId" TEXT NOT NULL, "customerId" TEXT NOT NULL);
      INSERT INTO "Organization" ("id") VALUES ('legacy-org');
      INSERT INTO "Quote" VALUES ('legacy-org', 'legacy-customer'), ('legacy-org', 'shared-partner');
      INSERT INTO "Project" VALUES ('legacy-org', 'legacy-customer');
      INSERT INTO "Invoice" VALUES ('legacy-org', 'legacy-customer');
      INSERT INTO "DeliveryNote" VALUES ('legacy-org', 'legacy-customer');
      INSERT INTO "Supplier" ("id", "organizationId", "code", "name", "status", "email") VALUES
        ('legacy-supplier', 'legacy-org', 'L-100', 'Legacy Supplier GmbH', 'ACTIVE', 'supplier@example.test'),
        ('shared-partner', 'legacy-org', 'L-200', 'Shared Partner GmbH', 'BLOCKED', 'shared@example.test');
    `);
    const migrationSql = await readFile(resolve(backendDirectory, 'prisma/migrations/20260909020000_business_partner_master_data/migration.sql'), 'utf8');
    await legacy.query(migrationSql);
    const partners = await legacy.query<{ id: string; roles: string[]; status: string }>(
      `SELECT "id", "roles"::text[], "status"::text FROM "BusinessPartner" ORDER BY "id"`,
    );
    assert.deepEqual(partners.rows, [
      { id: 'legacy-customer', roles: ['CUSTOMER'], status: 'NEEDS_REVIEW' },
      { id: 'legacy-supplier', roles: ['SUPPLIER'], status: 'ACTIVE' },
      { id: 'shared-partner', roles: ['CUSTOMER', 'SUPPLIER'], status: 'NEEDS_REVIEW' },
    ]);
    const suppliers = await legacy.query<{ id: string; businessPartnerId: string }>(
      `SELECT "id", "businessPartnerId" FROM "Supplier" ORDER BY "id"`,
    );
    assert.deepEqual(suppliers.rows, [
      { id: 'legacy-supplier', businessPartnerId: 'legacy-supplier' },
      { id: 'shared-partner', businessPartnerId: 'shared-partner' },
    ]);
    await assert.rejects(
      legacy.query(`INSERT INTO "Quote" VALUES ('legacy-org', 'missing-customer')`),
      (error: unknown) => typeof error === 'object' && error !== null && 'code' in error && error.code === '23503',
    );
    console.log('[isolated-procurement-db] Legacy customer/supplier backfill verified');
  } finally { await legacy.end(); }
};

async function main() {
  const rehearsalFixture = await readRehearsalFixture();
  const source = rehearsalFixture?.source ?? syntheticSource;
  const configuredDatabaseUrl = process.env.PROCUREMENT_DB_TEST_DATABASE_URL?.trim();
  const externalDatabaseUrl = configuredDatabaseUrl
    ? validateExternalDatabaseUrl(configuredDatabaseUrl)
    : null;
  const postgresBin = externalDatabaseUrl ? '' : await findPostgresBin();
  const temporaryDirectory = await mkdtemp(join(tmpdir(), TEMP_PREFIX));
  const dataDirectory = join(temporaryDirectory, 'data');
  const postgresLog = join(temporaryDirectory, 'postgres.log');
  const serviceLog = join(temporaryDirectory, 'procurement-service.log');
  const postgresPort = await findFreePort();
  const servicePort = await findFreePort();
  const databaseUrl = externalDatabaseUrl
    ?? `postgresql://postgres@127.0.0.1:${postgresPort}/postgres?schema=public`;
  let service: ChildProcess | null = null;
  let serviceOutput = '';

  try {
    if (externalDatabaseUrl) {
      console.log('[isolated-procurement-db] Using approved loopback test database');
    } else {
      console.log('[isolated-procurement-db] Initializing temporary PostgreSQL');
      run(executable(postgresBin, 'initdb'), [
        '-D', dataDirectory,
        '--username=postgres',
        '--encoding=UTF8',
        '--no-locale',
        '--auth-local=trust',
        '--auth-host=trust',
      ]);
      run(executable(postgresBin, 'pg_ctl'), [
        '-D', dataDirectory,
        '-l', postgresLog,
        '-o', `-p ${postgresPort} -h 127.0.0.1`,
        '-w', 'start',
      ], process.env, false);
      await verifyLegacyBusinessPartnerBackfill(databaseUrl);
    }

    const testEnvironment = {
      ...process.env,
      DATABASE_URL: databaseUrl,
      MIGRATION_BASELINE_MODE: 'fresh',
    };
    console.log('[isolated-procurement-db] Applying locked migrations');
    runRootScript('prisma:migrate:deploy', testEnvironment);
    buildPackage('@bauplan/database', 'libs/database', testEnvironment);
    buildPackage('procurement-service', 'services/procurement-service', testEnvironment);
    buildPackage('delivery-service', 'services/delivery-service', testEnvironment);
    buildPackage('invoice-service', 'services/invoice-service', testEnvironment);

    const database = new Client({ connectionString: databaseUrl });
    await database.connect();
    try {
      const migrations = await database.query<{ migration_name: string }>(
        `SELECT "migration_name" FROM "_prisma_migrations"
         WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL
         ORDER BY "migration_name"`,
      );
      assert.deepEqual(migrations.rows.map((row) => row.migration_name), [
        '20260724000000_baseline',
        '20260724010000_unique_project_per_tenant_quote',
        '20260730010000_quote_pipeline_capacity',
        '20260731010000_quote_tenant_integrity',
        '20260803010000_quote_pipeline_pilot_protocol',
        '20260830010000_procurement_three_way_match',
        '20260830020000_procurement_local_import',
        '20260831010000_procurement_rollout_governance',
        '20260901010000_procurement_runtime_parity_gate',
        '20260901020000_procurement_write_rollout',
        '20260905010000_procurement_follow_up_orders',
        '20260907010000_purchase_order_dispatch_confirmation',
        '20260907020000_purchase_order_email_queue',
        '20260907030000_delivery_note_governance',
        '20260908010000_delivery_acceptance_outcome',
        '20260908020000_delivery_reservation_resolution',
        '20260908030000_delivery_item_acceptance',
        '20260909010000_supplier_invoice_original',
        '20260909020000_business_partner_master_data',
        '20260910010000_invoice_tax_treatment',
      ]);
      const now = new Date();
      await database.query(
        `INSERT INTO "Organization" ("id", "name", "slug", "updatedAt")
         VALUES ('procurement-tenant-1', 'Synthetic Tenant 1', 'procurement-test-1', $1),
                ('procurement-tenant-2', 'Synthetic Tenant 2', 'procurement-test-2', $1)`,
        [now],
      );
      for (const [index, projectId] of (rehearsalFixture?.syntheticProjectIds ?? []).entries()) {
        const customerId = `SYN-CUSTOMER-${String(index + 1).padStart(4, '0')}`;
        await database.query(
          `INSERT INTO "BusinessPartner"
             ("id", "organizationId", "number", "legalName", "roles", "status", "updatedAt")
           VALUES ($1, 'procurement-tenant-1', $2, $3, ARRAY['CUSTOMER']::"BusinessPartnerRole"[], 'ACTIVE', $4)`,
          [customerId, `KND-TEST-${String(index + 1).padStart(4, '0')}`, `SYN-CUSTOMER-NAME-${String(index + 1).padStart(4, '0')}`, now],
        );
        await database.query(
          `INSERT INTO "Project"
             ("id", "number", "customerId", "name", "status", "updatedAt", "organizationId")
           VALUES ($1, $2, $3, $4, 'PLANNING', $5, 'procurement-tenant-1')`,
          [
            projectId,
            `PROJ-TEST-${String(index + 1).padStart(4, '0')}`,
            customerId,
            `SYN-PROJECT-NAME-${String(index + 1).padStart(4, '0')}`,
            now,
          ],
        );
      }
    } finally {
      await database.end();
    }

    const builtServer = join(
      backendDirectory,
      'services',
      'procurement-service',
      'dist',
      'services',
      'procurement-service',
      'src',
      'server.js',
    );
    service = spawn(process.execPath, [builtServer], {
      cwd: backendDirectory,
      env: { ...process.env, DATABASE_URL: databaseUrl, PORT: String(servicePort), LOG_LEVEL: 'error' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    service.stdout?.on('data', (value) => { serviceOutput += value.toString(); });
    service.stderr?.on('data', (value) => { serviceOutput += value.toString(); });
    await waitForHealth(servicePort, service);

    const forbidden = await request(
      servicePort,
      '/procurement/migration-preview',
      'procurement-tenant-1',
      'POST',
      { source },
      'MANAGER',
    );
    assert.equal(forbidden.status, 403);

    const preview = await request(
      servicePort,
      '/procurement/migration-preview',
      'procurement-tenant-1',
      'POST',
      { source },
    );
    assert.equal(preview.status, 200);
    assert.equal(preview.payload.data.importable, true);
    assert.match(preview.payload.data.sourceHash, /^[a-f0-9]{64}$/);

    const mismatchedHash = await request(
      servicePort,
      '/procurement/migration-import',
      'procurement-tenant-1',
      'POST',
      {
        source: { ...source, exportedAt: '2026-08-31T12:01:00.000Z' },
        sourceHash: preview.payload.data.sourceHash,
        confirmation: 'IMPORT_LOCAL_PROCUREMENT',
      },
    );
    assert.equal(mismatchedHash.status, 409);

    const importBody = {
      source,
      sourceHash: preview.payload.data.sourceHash,
      confirmation: 'IMPORT_LOCAL_PROCUREMENT',
    };
    const concurrentImports = await Promise.all([
      request(servicePort, '/procurement/migration-import', 'procurement-tenant-1', 'POST', importBody),
      request(servicePort, '/procurement/migration-import', 'procurement-tenant-1', 'POST', importBody),
    ]);
    assert.deepEqual(concurrentImports.map((result) => result.status).sort(), [201, 409]);

    const verification = await request(
      servicePort,
      '/procurement/migration-verification',
      'procurement-tenant-1',
      'POST',
      { source },
    );
    assert.equal(verification.status, 200);
    assert.equal(verification.payload.data.verified, true);
    assert.equal(verification.payload.data.checks.purchaseOrders.found, 1);
    assert.equal(verification.payload.data.checks.goodsReceipts.found, 1);
    assert.equal(verification.payload.data.checks.supplierInvoices.found, 1);

    const managerAuthorization = await request(
      servicePort,
      '/procurement/migration-rollout/authorize',
      'procurement-tenant-1',
      'POST',
      {
        source,
        expectedRevision: 0,
        confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT',
      },
      'MANAGER',
    );
    assert.equal(managerAuthorization.status, 403);
    const concurrentAuthorizations = await Promise.all([
      request(servicePort, '/procurement/migration-rollout/authorize', 'procurement-tenant-1', 'POST', {
        source,
        expectedRevision: 0,
        confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT',
      }),
      request(servicePort, '/procurement/migration-rollout/authorize', 'procurement-tenant-1', 'POST', {
        source,
        expectedRevision: 0,
        confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT',
      }),
    ]);
    assert.deepEqual(concurrentAuthorizations.map((result) => result.status).sort(), [201, 409]);
    const activeVerification = await request(
      servicePort,
      '/procurement/migration-verification',
      'procurement-tenant-1',
      'POST',
      { source },
    );
    assert.equal(activeVerification.payload.data.rollout.active, true);
    assert.equal(activeVerification.payload.data.rollout.revision, 1);
    const activeRolloutStatus = await request(
      servicePort,
      '/procurement/migration-rollout/status',
      'procurement-tenant-1',
      'GET',
    );
    assert.equal(activeRolloutStatus.status, 200);
    assert.equal(activeRolloutStatus.payload.data.active, true);
    assert.equal(activeRolloutStatus.payload.data.counts.purchaseOrders, 1);
    assert.equal(activeRolloutStatus.payload.data.counts.goodsReceipts, 1);
    assert.equal(activeRolloutStatus.payload.data.counts.supplierInvoices, 1);
    assert.equal(activeRolloutStatus.payload.data.sourceExportedAt, source.exportedAt);
    const guestRolloutStatus = await request(
      servicePort,
      '/procurement/migration-rollout/status',
      'procurement-tenant-1',
      'GET',
      undefined,
      'GUEST',
    );
    assert.equal(guestRolloutStatus.status, 403);

    const writeBeforeAuthorization = await request(
      servicePort,
      '/procurement/orders/not-present/approve',
      'procurement-tenant-1',
      'POST',
      { expectedVersion: 1 },
    );
    assert.equal(writeBeforeAuthorization.status, 409);
    assert.equal(writeBeforeAuthorization.payload.error, 'procurement_write_rollout_not_active');
    const managerWriteAuthorization = await request(
      servicePort,
      '/procurement/migration-rollout/write-access/authorize',
      'procurement-tenant-1',
      'POST',
      {
        source,
        expectedRevision: 0,
        confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_WRITES',
      },
      'MANAGER',
    );
    assert.equal(managerWriteAuthorization.status, 403);
    const concurrentWriteAuthorizations = await Promise.all([
      request(servicePort, '/procurement/migration-rollout/write-access/authorize', 'procurement-tenant-1', 'POST', {
        source,
        expectedRevision: 0,
        confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_WRITES',
      }),
      request(servicePort, '/procurement/migration-rollout/write-access/authorize', 'procurement-tenant-1', 'POST', {
        source,
        expectedRevision: 0,
        confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_WRITES',
      }),
    ]);
    assert.deepEqual(concurrentWriteAuthorizations.map((result) => result.status).sort(), [201, 409]);
    const writeEnabledStatus = await request(
      servicePort,
      '/procurement/migration-rollout/status',
      'procurement-tenant-1',
      'GET',
    );
    assert.equal(writeEnabledStatus.payload.data.writeAccess.active, true);
    assert.equal(writeEnabledStatus.payload.data.writeAccess.revision, 1);
    const writePassedGate = await request(
      servicePort,
      '/procurement/orders/not-present/approve',
      'procurement-tenant-1',
      'POST',
      { expectedVersion: 1 },
    );
    assert.equal(writePassedGate.status, 404);

    const createdCustomer = await request(
      servicePort,
      '/procurement/business-partners',
      'procurement-tenant-1',
      'POST',
      {
        number: 'KND-9001', legalName: 'Synthetischer Kunde GmbH', roles: ['CUSTOMER'],
        vatId: 'DE123456789', email: 'rechnung@example.test', paymentTermsDays: 30,
        address: { street: 'Testweg 1', postalCode: '12345', city: 'Teststadt', countryCode: 'DE' },
        contact: { firstName: 'Erika', lastName: 'Test', role: 'Buchhaltung', email: 'erika@example.test' },
      },
    );
    assert.equal(createdCustomer.status, 201);
    assert.equal(createdCustomer.payload.data.number, 'KND-9001');
    assert.deepEqual(createdCustomer.payload.data.roles, ['CUSTOMER']);
    assert.equal(createdCustomer.payload.data.addresses[0].city, 'Teststadt');
    const customerId = createdCustomer.payload.data.id as string;

    const duplicateCustomer = await request(
      servicePort,
      '/procurement/business-partners',
      'procurement-tenant-1',
      'POST',
      { number: 'knd-9001', legalName: 'Doppelter Kunde', roles: ['CUSTOMER'] },
    );
    assert.equal(duplicateCustomer.status, 409);
    assert.equal(duplicateCustomer.payload.error, 'business_partner_number_exists');

    const updatedCustomer = await request(
      servicePort,
      `/procurement/business-partners/${customerId}`,
      'procurement-tenant-1',
      'PUT',
      {
        number: 'KND-9001', legalName: 'Synthetischer Kunde und Lieferant GmbH', roles: ['CUSTOMER', 'SUPPLIER'],
        paymentTermsDays: 14, expectedVersion: 1, confirmation: 'UPDATE_BUSINESS_PARTNER',
      },
    );
    assert.equal(updatedCustomer.status, 200);
    assert.equal(updatedCustomer.payload.data.version, 2);
    assert.deepEqual(updatedCustomer.payload.data.roles, ['CUSTOMER', 'SUPPLIER']);

    const staleCustomerUpdate = await request(
      servicePort,
      `/procurement/business-partners/${customerId}`,
      'procurement-tenant-1',
      'PUT',
      {
        number: 'KND-9001', legalName: 'Veralteter Stand', roles: ['CUSTOMER', 'SUPPLIER'],
        expectedVersion: 1, confirmation: 'UPDATE_BUSINESS_PARTNER',
      },
    );
    assert.equal(staleCustomerUpdate.status, 409);
    assert.equal(staleCustomerUpdate.payload.error, 'business_partner_revision_conflict');

    const masterData = await request(servicePort, '/procurement/master-data', 'procurement-tenant-1', 'GET');
    assert.equal(masterData.status, 200);
    assert.equal(masterData.payload.data.businessPartners.some((partner: { id: string }) => partner.id === customerId), true);
    assert.equal(masterData.payload.data.suppliers.some((supplier: { code: string }) => supplier.code === 'KND-9001'), true);

    for (const role of ['ADMIN', 'MANAGER', 'USER']) {
      const customerOptions = await request(servicePort, '/procurement/business-partners/options?role=CUSTOMER', 'procurement-tenant-1', 'GET', undefined, role);
      assert.equal(customerOptions.status, 200);
      const option = customerOptions.payload.data.find((partner: { id: string }) => partner.id === customerId);
      assert.equal(option.legalName, 'Synthetischer Kunde und Lieferant GmbH');
      assert.equal(option.addresses[0].city, 'Teststadt');
    }
    assert.equal((await request(servicePort, '/procurement/business-partners/options?role=CUSTOMER', 'procurement-tenant-1', 'GET', undefined, 'GUEST')).status, 403);
    assert.equal((await request(servicePort, '/procurement/business-partners/options?role=INVALID', 'procurement-tenant-1', 'GET', undefined, 'USER')).status, 400);
    const foreignCustomerOptions = await request(servicePort, '/procurement/business-partners/options?role=CUSTOMER', 'procurement-tenant-2', 'GET', undefined, 'USER');
    assert.equal(foreignCustomerOptions.status, 200);
    assert.equal(foreignCustomerOptions.payload.data.some((partner: { id: string }) => partner.id === customerId), false);

    const concurrentWriteRevocations = await Promise.all([
      request(servicePort, '/procurement/migration-rollout/write-access/revoke', 'procurement-tenant-1', 'POST', {
        expectedRevision: 1,
        confirmation: 'REVOKE_PROCUREMENT_SERVER_WRITES',
      }),
      request(servicePort, '/procurement/migration-rollout/write-access/revoke', 'procurement-tenant-1', 'POST', {
        expectedRevision: 1,
        confirmation: 'REVOKE_PROCUREMENT_SERVER_WRITES',
      }),
    ]);
    assert.deepEqual(concurrentWriteRevocations.map((result) => result.status).sort(), [201, 409]);
    const writeAfterRevocation = await request(
      servicePort,
      '/procurement/orders/not-present/approve',
      'procurement-tenant-1',
      'POST',
      { expectedVersion: 1 },
    );
    assert.equal(writeAfterRevocation.status, 409);

    const concurrentRevocations = await Promise.all([
      request(servicePort, '/procurement/migration-rollout/revoke', 'procurement-tenant-1', 'POST', {
        expectedRevision: 1,
        confirmation: 'REVOKE_PROCUREMENT_SERVER_ROLLOUT',
      }),
      request(servicePort, '/procurement/migration-rollout/revoke', 'procurement-tenant-1', 'POST', {
        expectedRevision: 1,
        confirmation: 'REVOKE_PROCUREMENT_SERVER_ROLLOUT',
      }),
    ]);
    assert.deepEqual(concurrentRevocations.map((result) => result.status).sort(), [201, 409]);
    const revokedVerification = await request(
      servicePort,
      '/procurement/migration-verification',
      'procurement-tenant-1',
      'POST',
      { source },
    );
    assert.equal(revokedVerification.payload.data.rollout.active, false);
    assert.equal(revokedVerification.payload.data.rollout.revision, 2);
    const revokedRolloutStatus = await request(
      servicePort,
      '/procurement/migration-rollout/status',
      'procurement-tenant-1',
      'GET',
    );
    assert.equal(revokedRolloutStatus.payload.data.active, false);
    assert.equal(revokedRolloutStatus.payload.data.revision, 2);

    const wrongSourceVerification = await request(
      servicePort,
      '/procurement/migration-verification',
      'procurement-tenant-1',
      'POST',
      { source: { ...source, exportedAt: '2026-08-31T12:02:00.000Z' } },
    );
    assert.equal(wrongSourceVerification.status, 200);
    assert.equal(wrongSourceVerification.payload.data.status, 'source_hash_mismatch');

    const ownerOverview = await request(
      servicePort,
      '/procurement/overview',
      'procurement-tenant-1',
      'GET',
    );
    const otherOverview = await request(
      servicePort,
      '/procurement/overview',
      'procurement-tenant-2',
      'GET',
    );
    assert.equal(ownerOverview.status, 200);
    assert.deepEqual([
      ownerOverview.payload.data.purchaseOrders.length,
      ownerOverview.payload.data.goodsReceipts.length,
      ownerOverview.payload.data.supplierInvoices.length,
    ], [1, 1, 1]);
    assert.deepEqual([
      otherOverview.payload.data.purchaseOrders.length,
      otherOverview.payload.data.goodsReceipts.length,
      otherOverview.payload.data.supplierInvoices.length,
    ], [0, 0, 0]);

    const verificationDatabase = new Client({ connectionString: databaseUrl });
    await verificationDatabase.connect();
    try {
      const receipt = await verificationDatabase.query<{ count: number }>(
        `SELECT COUNT(*)::int AS "count" FROM "ProcurementImportReceipt"
         WHERE "organizationId" = 'procurement-tenant-1'`,
      );
      const audit = await verificationDatabase.query<{ count: number }>(
        `SELECT COUNT(*)::int AS "count" FROM "ProcurementAuditEvent"
         WHERE "organizationId" = 'procurement-tenant-1'
           AND "action" = 'LOCAL_PROCUREMENT_IMPORTED'`,
      );
      assert.equal(receipt.rows[0].count, 1);
      assert.equal(audit.rows[0].count, 1);
      const rolloutAudit = await verificationDatabase.query<{ action: string; count: number }>(
        `SELECT "action", COUNT(*)::int AS "count" FROM "ProcurementAuditEvent"
         WHERE "organizationId" = 'procurement-tenant-1'
           AND "action" IN ('PROCUREMENT_SERVER_ROLLOUT_AUTHORIZED', 'PROCUREMENT_SERVER_ROLLOUT_REVOKED')
         GROUP BY "action" ORDER BY "action"`,
      );
      assert.deepEqual(rolloutAudit.rows, [
        { action: 'PROCUREMENT_SERVER_ROLLOUT_AUTHORIZED', count: 1 },
        { action: 'PROCUREMENT_SERVER_ROLLOUT_REVOKED', count: 1 },
      ]);
      const writeAudit = await verificationDatabase.query<{ action: string; count: number }>(
        `SELECT "action", COUNT(*)::int AS "count" FROM "ProcurementAuditEvent"
         WHERE "organizationId" = 'procurement-tenant-1'
           AND "action" IN ('PROCUREMENT_SERVER_WRITES_AUTHORIZED', 'PROCUREMENT_SERVER_WRITES_REVOKED')
         GROUP BY "action" ORDER BY "action"`,
      );
      assert.deepEqual(writeAudit.rows, [
        { action: 'PROCUREMENT_SERVER_WRITES_AUTHORIZED', count: 1 },
        { action: 'PROCUREMENT_SERVER_WRITES_REVOKED', count: 1 },
      ]);
    } finally {
      await verificationDatabase.end();
    }

    // Exercise new central orders only after all import/parity assertions above.
    const orderFixtures = new Client({ connectionString: databaseUrl });
    await orderFixtures.connect();
    try {
      await orderFixtures.query(`INSERT INTO "BusinessPartner" ("id", "organizationId", "number", "legalName", "roles", "status", "updatedAt") VALUES
        ('synthetic-customer', 'procurement-tenant-1', 'ORDER-CUSTOMER-OWN', 'Synthetic customer own', ARRAY['CUSTOMER']::"BusinessPartnerRole"[], 'ACTIVE', NOW()),
        ('synthetic-customer', 'procurement-tenant-2', 'ORDER-CUSTOMER-OTHER', 'Synthetic customer other', ARRAY['CUSTOMER']::"BusinessPartnerRole"[], 'ACTIVE', NOW()),
        ('order-supplier-other-partner', 'procurement-tenant-2', 'ORDER-OTHER', 'Other supplier', ARRAY['SUPPLIER']::"BusinessPartnerRole"[], 'ACTIVE', NOW()),
        ('order-supplier-blocked-partner', 'procurement-tenant-1', 'ORDER-BLOCKED', 'Blocked supplier', ARRAY['SUPPLIER']::"BusinessPartnerRole"[], 'BLOCKED', NOW())`);
      await orderFixtures.query(`INSERT INTO "Project" ("id", "number", "customerId", "name", "status", "updatedAt", "organizationId") VALUES
        ('order-project-own', 'ORDER-OWN', 'synthetic-customer', 'Own project', 'ACTIVE', NOW(), 'procurement-tenant-1'),
        ('order-project-other', 'ORDER-OTHER', 'synthetic-customer', 'Other project', 'ACTIVE', NOW(), 'procurement-tenant-2'),
        ('order-project-closed', 'ORDER-CLOSED', 'synthetic-customer', 'Closed project', 'COMPLETED', NOW(), 'procurement-tenant-1')`);
      await orderFixtures.query(`INSERT INTO "Supplier" ("id", "name", "code", "status", "updatedAt", "organizationId", "businessPartnerId") VALUES
        ('order-supplier-other', 'Other supplier', 'ORDER-OTHER', 'ACTIVE', NOW(), 'procurement-tenant-2', 'order-supplier-other-partner'),
        ('order-supplier-blocked', 'Blocked supplier', 'ORDER-BLOCKED', 'BLOCKED', NOW(), 'procurement-tenant-1', 'order-supplier-blocked-partner')`);
      await orderFixtures.query(`INSERT INTO "InventoryItem" ("id", "sku", "name", "category", "unit", "updatedAt", "organizationId") VALUES
        ('order-item-other', 'ORDER-OTHER', 'Other material', 'test', 'St', NOW(), 'procurement-tenant-2')`);
    } finally {
      await orderFixtures.end();
    }
    const choices = await request(servicePort, '/procurement/order-options', 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
    assert.equal(choices.status, 200);
    assert(choices.payload.data.suppliers.length > 0);
    assert(choices.payload.data.inventoryItems.length > 0);
    assert(choices.payload.data.projects.some((project: { id: string }) => project.id === 'order-project-own'));
    assert(!choices.payload.data.projects.some((project: { id: string }) => ['order-project-other', 'order-project-closed'].includes(project.id)));
    assert(!choices.payload.data.suppliers.some((supplier: { id: string }) => ['order-supplier-other', 'order-supplier-blocked'].includes(supplier.id)));
    assert(!choices.payload.data.inventoryItems.some((item: { id: string }) => item.id === 'order-item-other'));
    for (const role of ['USER', 'GUEST']) {
      assert.equal((await request(servicePort, '/procurement/order-options', 'procurement-tenant-1', 'GET', undefined, role)).status, 403);
    }
    const orderInput = {
      supplierId: choices.payload.data.suppliers[0].id,
      lines: [{ inventoryItemId: choices.payload.data.inventoryItems[0].id, quantity: 0.1, unitPrice: 0.2 }],
      expectedDate: '2026-09-20', costCenter: 'SYNTHETIC-COST-CENTER', currency: 'EUR',
    };
    assert.equal((await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', orderInput)).status, 409);
    assert.equal((await request(servicePort, '/procurement/migration-rollout/authorize', 'procurement-tenant-1', 'POST', {
      source, expectedRevision: 2, confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_ROLLOUT',
    })).status, 201);
    assert.equal((await request(servicePort, '/procurement/migration-rollout/write-access/authorize', 'procurement-tenant-1', 'POST', {
      source, expectedRevision: 2, confirmation: 'AUTHORIZE_PROCUREMENT_SERVER_WRITES',
    })).status, 201);
    assert.equal((await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', orderInput, 'USER')).status, 403);
    for (const projectId of ['order-project-other', 'order-project-closed', 'missing-project']) {
      const invalidProject = await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', { ...orderInput, projectId });
      assert.equal(invalidProject.status, 404);
      assert.equal(invalidProject.payload.error, 'project_not_found');
    }
    for (const supplierId of ['order-supplier-other', 'order-supplier-blocked']) {
      assert.equal((await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', { ...orderInput, supplierId })).status, 404);
    }
    assert.equal((await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', {
      ...orderInput, lines: [{ ...orderInput.lines[0], inventoryItemId: 'order-item-other' }],
    })).status, 404);
    for (const patch of [
      { lines: [] }, { lines: [null] }, { lines: [...orderInput.lines, ...orderInput.lines] },
      { lines: [{ ...orderInput.lines[0], quantity: -1 }] },
      { lines: [{ ...orderInput.lines[0], quantity: 0.0001 }] },
      { lines: [{ ...orderInput.lines[0], unitPrice: 0.00001 }] },
      { lines: [{ ...orderInput.lines[0], unitPrice: 'Infinity' }] },
      { expectedDate: '2026-02-30' },
    ]) {
      assert.equal((await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', { ...orderInput, ...patch })).status, 400);
    }
    const companyOrder = await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', orderInput, 'MANAGER');
    assert.equal(companyOrder.status, 201);
    assert.equal(companyOrder.payload.data.projectId, null);
    assert.equal(companyOrder.payload.data.status, 'PENDING_APPROVAL');
    assert.equal(companyOrder.payload.data.approvedAt, null);
    assert.equal(companyOrder.payload.data.totalAmount, '0.02');
    const projectOrder = await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', { ...orderInput, projectId: 'order-project-own' });
    assert.equal(projectOrder.status, 201);
    assert.equal(projectOrder.payload.data.projectId, 'order-project-own');
    assert.notEqual(projectOrder.payload.data.number, companyOrder.payload.data.number);
    const ordersAfterCreation = await request(servicePort, '/procurement/overview', 'procurement-tenant-1', 'GET');
    assert.equal(ordersAfterCreation.payload.data.purchaseOrders.length, 3);
    const otherOrdersAfterCreation = await request(servicePort, '/procurement/overview', 'procurement-tenant-2', 'GET');
    assert.equal(otherOrdersAfterCreation.payload.data.purchaseOrders.length, 0);
    const orderAuditDatabase = new Client({ connectionString: databaseUrl });
    await orderAuditDatabase.connect();
    try {
      const orderAudit = await orderAuditDatabase.query(`SELECT "entityId" FROM "ProcurementAuditEvent"
        WHERE "organizationId" = 'procurement-tenant-1' AND "action" = 'ORDER_CREATED'`);
      assert.deepEqual(orderAudit.rows.map((row) => row.entityId).sort(), [companyOrder.payload.data.id, projectOrder.payload.data.id].sort());
    } finally {
      await orderAuditDatabase.end();
    }

    const supplierInput = { code: ' SYN-NEW-SUPPLIER ', name: 'Synthetic new supplier', email: 'office@example.test', organizationId: 'procurement-tenant-2', status: 'BLOCKED' };
    const itemInput = { sku: 'SYN-NEW-ITEM', name: 'Synthetic new item', category: 'Test', unit: 'm', unitPrice: 5.1234, onHand: 100, organizationId: 'procurement-tenant-2' };
    for (const role of ['MANAGER', 'USER', 'GUEST']) {
      assert.equal((await request(servicePort, '/procurement/master-data', 'procurement-tenant-1', 'GET', undefined, role)).status, 403);
      assert.equal((await request(servicePort, '/procurement/suppliers', 'procurement-tenant-1', 'POST', supplierInput, role)).status, 403);
      assert.equal((await request(servicePort, '/procurement/inventory-items', 'procurement-tenant-1', 'POST', itemInput, role)).status, 403);
    }
    const suppliersCreated = await Promise.all([
      request(servicePort, '/procurement/suppliers', 'procurement-tenant-1', 'POST', supplierInput),
      request(servicePort, '/procurement/suppliers', 'procurement-tenant-1', 'POST', { ...supplierInput, code: 'syn-new-supplier' }),
    ]);
    assert.deepEqual(suppliersCreated.map((result) => result.status).sort(), [201, 409]);
    const newSupplier = suppliersCreated.find((result) => result.status === 201)!.payload.data;
    assert.equal(newSupplier.status, 'ACTIVE');
    const itemsCreated = await Promise.all([
      request(servicePort, '/procurement/inventory-items', 'procurement-tenant-1', 'POST', { ...itemInput, supplierId: newSupplier.id }),
      request(servicePort, '/procurement/inventory-items', 'procurement-tenant-1', 'POST', { ...itemInput, sku: 'syn-new-item', supplierId: newSupplier.id }),
    ]);
    assert.deepEqual(itemsCreated.map((result) => result.status).sort(), [201, 409]);
    const newItem = itemsCreated.find((result) => result.status === 201)!.payload.data;
    assert.equal(newItem.unitPrice, '5.1234');
    for (const supplierId of ['order-supplier-other', 'order-supplier-blocked', 'missing-supplier']) {
      assert.equal((await request(servicePort, '/procurement/inventory-items', 'procurement-tenant-1', 'POST', { ...itemInput, sku: 'SYN-INVALID', supplierId })).status, 404);
    }
    assert.equal((await request(servicePort, '/procurement/suppliers', 'procurement-tenant-1', 'POST', { ...supplierInput, code: 'INVALID', email: 'broken' })).status, 400);
    assert.equal((await request(servicePort, '/procurement/inventory-items', 'procurement-tenant-1', 'POST', { ...itemInput, sku: 'INVALID', unitPrice: -1 })).status, 400);
    const ownerMasterData = await request(servicePort, '/procurement/master-data', 'procurement-tenant-1', 'GET');
    const otherMasterData = await request(servicePort, '/procurement/master-data', 'procurement-tenant-2', 'GET');
    assert.equal(ownerMasterData.status, 200);
    assert(ownerMasterData.payload.data.suppliers.some((supplier: { id: string }) => supplier.id === newSupplier.id));
    assert(ownerMasterData.payload.data.inventoryItems.some((item: { id: string }) => item.id === newItem.id));
    assert(!ownerMasterData.payload.data.suppliers.some((supplier: { id: string }) => supplier.id === 'order-supplier-other'));
    assert(!otherMasterData.payload.data.suppliers.some((supplier: { id: string }) => supplier.id === newSupplier.id));
    assert(!otherMasterData.payload.data.inventoryItems.some((item: { id: string }) => item.id === newItem.id));
    const newOptions = await request(servicePort, '/procurement/order-options', 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
    assert(newOptions.payload.data.suppliers.some((supplier: { id: string }) => supplier.id === newSupplier.id));
    assert(newOptions.payload.data.inventoryItems.some((item: { id: string }) => item.id === newItem.id));
    // Creating master data must neither rewrite old documents nor book stock.
    const afterMasterData = await request(servicePort, '/procurement/overview', 'procurement-tenant-1', 'GET');
    assert.deepEqual(afterMasterData.payload.data, ordersAfterCreation.payload.data);
    const masterAuditDatabase = new Client({ connectionString: databaseUrl });
    await masterAuditDatabase.connect();
    try {
      const auditRows = await masterAuditDatabase.query(`SELECT "entityId" FROM "ProcurementAuditEvent"
        WHERE "organizationId" = 'procurement-tenant-1' AND "action" IN ('SUPPLIER_CREATED', 'INVENTORY_ITEM_CREATED')`);
      assert.deepEqual(auditRows.rows.map((row) => row.entityId).sort(), [newSupplier.id, newItem.id].sort());
      const stock = await masterAuditDatabase.query(`SELECT "onHand", "organizationId" FROM "InventoryItem" WHERE "id" = $1`, [newItem.id]);
      assert.equal(stock.rows[0].onHand, 0);
      assert.equal(stock.rows[0].organizationId, 'procurement-tenant-1');
    } finally { await masterAuditDatabase.end(); }
    const orderWithNewMasterData = await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', {
      supplierId: newSupplier.id, lines: [{ inventoryItemId: newItem.id, quantity: 2, unitPrice: 5.1234 }],
    }, 'MANAGER');
    assert.equal(orderWithNewMasterData.status, 201);
    assert.equal(orderWithNewMasterData.payload.data.status, 'PENDING_APPROVAL');
    const rejectionOrder = await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', {
      supplierId: newSupplier.id, lines: [{ inventoryItemId: newItem.id, quantity: 3, unitPrice: 5.1234 }],
    }, 'MANAGER');
    assert.equal(rejectionOrder.status, 201);
    const orderRejectionPath = `/procurement/orders/${rejectionOrder.payload.data.id}/reject`;
    const orderRejectionInput = { expectedVersion: rejectionOrder.payload.data.version, reason: 'Synthetic demand withdrawn', confirmation: 'REJECT_PURCHASE_ORDER' };
    for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, orderRejectionPath, 'procurement-tenant-1', 'POST', orderRejectionInput, role)).status, 403);
    assert.equal((await request(servicePort, orderRejectionPath, 'procurement-tenant-2', 'POST', orderRejectionInput)).status, 409);
    assert.equal((await request(servicePort, orderRejectionPath, 'procurement-tenant-1', 'POST', { ...orderRejectionInput, reason: '' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, orderRejectionPath, 'procurement-tenant-1', 'POST', { ...orderRejectionInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, orderRejectionPath, 'procurement-tenant-1', 'POST', { ...orderRejectionInput, expectedVersion: orderRejectionInput.expectedVersion + 1 }, 'MANAGER')).status, 409);
    const rejectedOrder = await request(servicePort, orderRejectionPath, 'procurement-tenant-1', 'POST', orderRejectionInput, 'MANAGER');
    assert.equal(rejectedOrder.status, 200);
    assert.equal(rejectedOrder.payload.data.status, 'REJECTED');
    assert.equal(rejectedOrder.payload.data.version, orderRejectionInput.expectedVersion + 1);
    assert.equal((await request(servicePort, orderRejectionPath, 'procurement-tenant-1', 'POST', { ...orderRejectionInput, expectedVersion: rejectedOrder.payload.data.version }, 'MANAGER')).payload.error, 'order_not_rejectable');
    assert.equal((await request(servicePort, `/procurement/orders/${rejectedOrder.payload.data.id}/approve`, 'procurement-tenant-1', 'POST', { expectedVersion: rejectedOrder.payload.data.version }, 'MANAGER')).payload.error, 'order_not_approvable');
    const invoiceOnRejectedOrder = await request(servicePort, '/procurement/supplier-invoices', 'procurement-tenant-1', 'POST', {
      purchaseOrderId: rejectedOrder.payload.data.id, expectedOrderVersion: rejectedOrder.payload.data.version,
      invoiceNumber: 'MUST-NOT-CREATE', invoiceDate: '2026-09-04', dueDate: '2026-10-04',
      lines: [{ purchaseOrderLineId: rejectedOrder.payload.data.lines[0].id, quantity: 1, unitPrice: 5.1234 }],
    }, 'USER');
    assert.equal(invoiceOnRejectedOrder.status, 409);
    assert.equal(invoiceOnRejectedOrder.payload.error, 'order_not_invoiceable');
    const orderRejectionDatabase = new Client({ connectionString: databaseUrl });
    await orderRejectionDatabase.connect();
    try {
      const rejectedRows = await orderRejectionDatabase.query(`SELECT "status", "version", "approvedBy", "approvedAt" FROM "PurchaseOrder" WHERE "id" = $1`, [rejectedOrder.payload.data.id]);
      assert.deepEqual(rejectedRows.rows[0], { status: 'REJECTED', version: orderRejectionInput.expectedVersion + 1, approvedBy: null, approvedAt: null });
      const auditRows = await orderRejectionDatabase.query(`SELECT "actorRole", "payload" FROM "ProcurementAuditEvent" WHERE "entityId" = $1 AND "action" = 'ORDER_REJECTED'`, [rejectedOrder.payload.data.id]);
      assert.equal(auditRows.rowCount, 1);
      assert.equal(auditRows.rows[0].actorRole, 'MANAGER');
      assert.equal(auditRows.rows[0].payload.reason, orderRejectionInput.reason);
      assert.equal(auditRows.rows[0].payload.previousStatus, 'PENDING_APPROVAL');
      assert.equal(auditRows.rows[0].payload.status, 'REJECTED');
      assert.equal((await orderRejectionDatabase.query(`SELECT COUNT(*)::int AS count FROM "SupplierInvoice" WHERE "purchaseOrderId" = $1`, [rejectedOrder.payload.data.id])).rows[0].count, 0);
    } finally { await orderRejectionDatabase.end(); }
    const rescheduleOrder = await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', {
      supplierId: newSupplier.id, expectedDate: '2026-09-20', lines: [{ inventoryItemId: newItem.id, quantity: 2, unitPrice: 5.1234 }],
    }, 'MANAGER');
    const rescheduleApproved = await request(servicePort, `/procurement/orders/${rescheduleOrder.payload.data.id}/approve`, 'procurement-tenant-1', 'POST', { expectedVersion: rescheduleOrder.payload.data.version }, 'MANAGER');
    assert.equal(rescheduleApproved.status, 200);
    const reschedulePath = `/procurement/orders/${rescheduleOrder.payload.data.id}/expected-date`;
    const rescheduleInput = { expectedVersion: rescheduleApproved.payload.data.version, expectedDate: '2026-09-27', reason: 'Synthetic supplier delay', confirmation: 'CHANGE_ORDER_EXPECTED_DATE' };
    for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, reschedulePath, 'procurement-tenant-1', 'POST', rescheduleInput, role)).status, 403);
    assert.equal((await request(servicePort, reschedulePath, 'procurement-tenant-2', 'POST', rescheduleInput)).status, 409);
    assert.equal((await request(servicePort, reschedulePath, 'procurement-tenant-1', 'POST', { ...rescheduleInput, expectedDate: '2026-02-30' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, reschedulePath, 'procurement-tenant-1', 'POST', { ...rescheduleInput, reason: '' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, reschedulePath, 'procurement-tenant-1', 'POST', { ...rescheduleInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, reschedulePath, 'procurement-tenant-1', 'POST', { ...rescheduleInput, expectedVersion: rescheduleInput.expectedVersion + 1 }, 'MANAGER')).status, 409);
    const rescheduled = await request(servicePort, reschedulePath, 'procurement-tenant-1', 'POST', rescheduleInput, 'MANAGER');
    assert.equal(rescheduled.status, 200); assert.equal(rescheduled.payload.data.expectedDate.slice(0, 10), '2026-09-27'); assert.equal(rescheduled.payload.data.version, rescheduleInput.expectedVersion + 1);
    const unchangedReschedule = await request(servicePort, reschedulePath, 'procurement-tenant-1', 'POST', { ...rescheduleInput, expectedVersion: rescheduled.payload.data.version }, 'MANAGER');
    assert.equal(unchangedReschedule.status, 409); assert.equal(unchangedReschedule.payload.error, 'order_expected_date_unchanged');
    const clearedReschedule = await request(servicePort, reschedulePath, 'procurement-tenant-1', 'POST', { ...rescheduleInput, expectedVersion: rescheduled.payload.data.version, expectedDate: null, reason: 'Synthetic date pending' }, 'MANAGER');
    assert.equal(clearedReschedule.status, 200); assert.equal(clearedReschedule.payload.data.expectedDate, null);
    const rescheduleDatabase = new Client({ connectionString: databaseUrl });
    await rescheduleDatabase.connect();
    try {
      const auditRows = await rescheduleDatabase.query(`SELECT "payload" FROM "ProcurementAuditEvent" WHERE "entityId" = $1 AND "action" = 'ORDER_EXPECTED_DATE_CHANGED' ORDER BY "occurredAt"`, [rescheduleOrder.payload.data.id]);
      assert.equal(auditRows.rowCount, 2);
      assert.deepEqual(auditRows.rows[0].payload, { previousVersion: rescheduleInput.expectedVersion, version: rescheduleInput.expectedVersion + 1, previousExpectedDate: '2026-09-20', expectedDate: '2026-09-27', reason: rescheduleInput.reason });
      assert.equal(auditRows.rows[1].payload.previousExpectedDate, '2026-09-27'); assert.equal(auditRows.rows[1].payload.expectedDate, null);
    } finally { await rescheduleDatabase.end(); }
    const rescheduleHistory = await request(servicePort, `/procurement/orders/${rescheduleOrder.payload.data.id}/history`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
    assert.equal(rescheduleHistory.status, 200);
    const rescheduleEvents = rescheduleHistory.payload.data.entries.filter((entry: { action: string }) => entry.action === 'ORDER_EXPECTED_DATE_CHANGED');
    assert.equal(rescheduleEvents.length, 2); assert(rescheduleEvents.some((entry: { previousExpectedDate: string | null; expectedDate: string | null; reason: string }) => entry.previousExpectedDate === '2026-09-20' && entry.expectedDate === '2026-09-27' && entry.reason === rescheduleInput.reason));
    const amendmentOrder = await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', {
      supplierId: newSupplier.id, lines: [{ inventoryItemId: newItem.id, quantity: 2, unitPrice: 5.1234 }, { inventoryItemId: choices.payload.data.inventoryItems[0].id, quantity: 1, unitPrice: 5.1234 }],
    }, 'MANAGER');
    assert.equal(amendmentOrder.status, 201);
    const amendmentApproved = await request(servicePort, `/procurement/orders/${amendmentOrder.payload.data.id}/approve`, 'procurement-tenant-1', 'POST', { expectedVersion: amendmentOrder.payload.data.version }, 'MANAGER');
    assert.equal(amendmentApproved.status, 200);
    const amendmentPath = `/procurement/orders/${amendmentOrder.payload.data.id}/commercial-amendment`;
    const amendmentInput = { expectedVersion: amendmentApproved.payload.data.version, reason: 'Synthetic measured quantity correction', confirmation: 'AMEND_PURCHASE_ORDER', lines: amendmentOrder.payload.data.lines.map((line: { id: string; inventoryItemId: string; quantity: string; unitPrice: string }) => ({ purchaseOrderLineId: line.id, quantity: line.inventoryItemId === newItem.id ? 3 : Number(line.quantity), unitPrice: line.inventoryItemId === newItem.id ? 6.25 : Number(line.unitPrice) })) };
    for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, amendmentPath, 'procurement-tenant-1', 'POST', amendmentInput, role)).status, 403);
    assert.equal((await request(servicePort, amendmentPath, 'procurement-tenant-2', 'POST', amendmentInput)).status, 409);
    assert.equal((await request(servicePort, amendmentPath, 'procurement-tenant-1', 'POST', { ...amendmentInput, lines: amendmentInput.lines.slice(0, 1) }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, amendmentPath, 'procurement-tenant-1', 'POST', { ...amendmentInput, lines: [amendmentInput.lines[0], amendmentInput.lines[0]] }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, amendmentPath, 'procurement-tenant-1', 'POST', { ...amendmentInput, lines: amendmentInput.lines.map((line: { purchaseOrderLineId: string; quantity: number; unitPrice: number }, index: number) => index ? line : { ...line, quantity: 0 }) }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, amendmentPath, 'procurement-tenant-1', 'POST', { ...amendmentInput, reason: '' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, amendmentPath, 'procurement-tenant-1', 'POST', { ...amendmentInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, amendmentPath, 'procurement-tenant-1', 'POST', { ...amendmentInput, expectedVersion: amendmentInput.expectedVersion + 1 }, 'MANAGER')).status, 409);
    const amended = await request(servicePort, amendmentPath, 'procurement-tenant-1', 'POST', amendmentInput, 'MANAGER');
    assert.equal(amended.status, 200); assert.equal(amended.payload.data.version, amendmentInput.expectedVersion + 1); assert.equal(amended.payload.data.totalAmount, '23.8734');
    const amendedLine = amended.payload.data.lines.find((line: { inventoryItemId: string }) => line.inventoryItemId === newItem.id);
    assert.equal(amendedLine.quantity, '3'); assert.equal(amendedLine.unitPrice, '6.25'); assert.equal(amendedLine.totalPrice, '18.75');
    const unchangedAmendment = await request(servicePort, amendmentPath, 'procurement-tenant-1', 'POST', { expectedVersion: amended.payload.data.version, reason: 'No change', confirmation: 'AMEND_PURCHASE_ORDER', lines: amended.payload.data.lines.map((line: { id: string; quantity: string; unitPrice: string }) => ({ purchaseOrderLineId: line.id, quantity: Number(line.quantity), unitPrice: Number(line.unitPrice) })) }, 'MANAGER');
    assert.equal(unchangedAmendment.status, 409); assert.equal(unchangedAmendment.payload.error, 'order_amendment_unchanged');
    const amendmentHistory = await request(servicePort, `/procurement/orders/${amendmentOrder.payload.data.id}/history`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
    const amendmentEvent = amendmentHistory.payload.data.entries.find((entry: { action: string }) => entry.action === 'ORDER_COMMERCIAL_AMENDED');
    assert.equal(amendmentEvent.reason, amendmentInput.reason); assert.equal(amendmentEvent.previousTotalAmount, '15.3702'); assert.equal(amendmentEvent.totalAmount, '23.8734'); assert.equal(amendmentEvent.lineChanges.length, 1); assert.equal(amendmentEvent.lineChanges[0].quantity, '3');
    assert(!JSON.stringify(amendmentEvent).includes('payload'));
    const dispatchPath = `/procurement/orders/${amended.payload.data.id}/dispatches`;
    const dispatchInput = { expectedOrderVersion: amended.payload.data.version, channel: 'EMAIL', recipient: 'synthetic-orders@example.test', note: 'Synthetic verified send', confirmation: 'RECORD_ORDER_DISPATCH' };
    for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, dispatchPath, 'procurement-tenant-1', 'POST', dispatchInput, role)).status, 403);
    assert.equal((await request(servicePort, dispatchPath, 'procurement-tenant-2', 'POST', dispatchInput, 'MANAGER')).status, 409);
    assert.equal((await request(servicePort, dispatchPath, 'procurement-tenant-1', 'POST', { ...dispatchInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, dispatchPath, 'procurement-tenant-1', 'POST', { ...dispatchInput, expectedOrderVersion: dispatchInput.expectedOrderVersion + 1 }, 'MANAGER')).status, 409);
    const dispatch = await request(servicePort, dispatchPath, 'procurement-tenant-1', 'POST', dispatchInput, 'MANAGER');
    assert.equal(dispatch.status, 201); assert.equal(dispatch.payload.data.orderVersion, amended.payload.data.version); assert.equal(dispatch.payload.data.snapshotHash.length, 64);
    const emailDispatchPath = `/procurement/orders/${amended.payload.data.id}/email-dispatches`;
    const emailDispatchInput = { expectedOrderVersion: amended.payload.data.version, idempotencyKey: 'synthetic-email-request-0001', recipient: 'supplier@example.test', subject: 'Synthetic purchase order', note: 'Synthetic queue check', confirmation: 'QUEUE_ORDER_EMAIL' };
    for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, emailDispatchPath, 'procurement-tenant-1', 'POST', emailDispatchInput, role)).status, 403);
    assert.equal((await request(servicePort, emailDispatchPath, 'procurement-tenant-2', 'POST', emailDispatchInput, 'MANAGER')).status, 409);
    assert.equal((await request(servicePort, emailDispatchPath, 'procurement-tenant-1', 'POST', { ...emailDispatchInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, emailDispatchPath, 'procurement-tenant-1', 'POST', { ...emailDispatchInput, expectedOrderVersion: emailDispatchInput.expectedOrderVersion + 1 }, 'MANAGER')).status, 409);
    const emailDispatch = await request(servicePort, emailDispatchPath, 'procurement-tenant-1', 'POST', emailDispatchInput, 'MANAGER');
    assert.equal(emailDispatch.status, 201); assert.equal(emailDispatch.payload.data.status, 'QUEUED'); assert.equal(emailDispatch.payload.data.sentAt, null);
    const replayedEmailDispatch = await request(servicePort, emailDispatchPath, 'procurement-tenant-1', 'POST', emailDispatchInput, 'MANAGER');
    assert.equal(replayedEmailDispatch.status, 200); assert.equal(replayedEmailDispatch.payload.data.id, emailDispatch.payload.data.id); assert.equal(replayedEmailDispatch.payload.replayed, true);
    const conflictingEmailDispatch = await request(servicePort, emailDispatchPath, 'procurement-tenant-1', 'POST', { ...emailDispatchInput, recipient: 'other@example.test' }, 'MANAGER');
    assert.equal(conflictingEmailDispatch.status, 409); assert.equal(conflictingEmailDispatch.payload.error, 'idempotency_key_conflict');
    const confirmationPath = `${dispatchPath}/${dispatch.payload.data.id}/confirmations`;
    const confirmationInput = { expectedOrderVersion: amended.payload.data.version, confirmationNumber: 'SYN-AB-1', accepted: true, confirmedExpectedDate: null, confirmedTotalAmount: 24, confirmedCurrency: 'EUR', notes: 'Synthetic price deviation', confirmation: 'RECORD_SUPPLIER_CONFIRMATION' };
    const queuedConfirmation = await request(servicePort, `${dispatchPath}/${emailDispatch.payload.data.id}/confirmations`, 'procurement-tenant-1', 'POST', { ...confirmationInput, confirmationNumber: 'MUST-NOT-RECORD' }, 'MANAGER');
    assert.equal(queuedConfirmation.status, 409); assert.equal(queuedConfirmation.payload.error, 'purchase_order_dispatch_not_sent');
    for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, confirmationPath, 'procurement-tenant-1', 'POST', confirmationInput, role)).status, 403);
    assert.equal((await request(servicePort, confirmationPath, 'procurement-tenant-2', 'POST', confirmationInput, 'MANAGER')).status, 409);
    assert.equal((await request(servicePort, confirmationPath, 'procurement-tenant-1', 'POST', { ...confirmationInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
    const supplierConfirmation = await request(servicePort, confirmationPath, 'procurement-tenant-1', 'POST', confirmationInput, 'MANAGER');
    assert.equal(supplierConfirmation.status, 201); assert.equal(supplierConfirmation.payload.data.status, 'DEVIATION'); assert.equal(supplierConfirmation.payload.data.isCurrentRevision, true);
    const duplicateConfirmation = await request(servicePort, confirmationPath, 'procurement-tenant-1', 'POST', confirmationInput, 'MANAGER');
    assert.equal(duplicateConfirmation.status, 409); assert.equal(duplicateConfirmation.payload.error, 'supplier_confirmation_number_exists');
    const dispatchOverview = await request(servicePort, '/procurement/overview', 'procurement-tenant-1', 'GET');
    const dispatchedOrder = dispatchOverview.payload.data.purchaseOrders.find((order: { id: string }) => order.id === amended.payload.data.id);
    assert.equal(dispatchedOrder.dispatches.length, 2); assert.equal(dispatchedOrder.dispatches.find((item: { id: string }) => item.id === dispatch.payload.data.id).confirmations[0].status, 'DEVIATION'); assert(!('snapshot' in dispatchedOrder.dispatches[0]));
    const queuedOverviewDispatch = dispatchedOrder.dispatches.find((item: { id: string }) => item.id === emailDispatch.payload.data.id);
    assert.equal(queuedOverviewDispatch.status, 'QUEUED'); assert.equal(queuedOverviewDispatch.sentAt, null); assert.equal(queuedOverviewDispatch.attempts, 0);
    const dispatchDatabase = new Client({ connectionString: databaseUrl });
    await dispatchDatabase.connect();
    try {
      const snapshot = await dispatchDatabase.query(`SELECT "snapshot", "snapshotHash" FROM "PurchaseOrderDispatch" WHERE "id" = $1`, [dispatch.payload.data.id]);
      assert.equal(snapshot.rows[0].snapshot.order.version, amended.payload.data.version); assert.equal(snapshot.rows[0].snapshot.order.totalAmount, amended.payload.data.totalAmount); assert.equal(snapshot.rows[0].snapshotHash, dispatch.payload.data.snapshotHash);
      const queued = await dispatchDatabase.query(`SELECT "status", "sentAt", "idempotencyKey", "snapshot" FROM "PurchaseOrderDispatch" WHERE "id" = $1`, [emailDispatch.payload.data.id]);
      assert.equal(queued.rows[0].status, 'QUEUED'); assert.equal(queued.rows[0].sentAt, null); assert.equal(queued.rows[0].idempotencyKey, emailDispatchInput.idempotencyKey); assert.equal(queued.rows[0].snapshot.issuer.name, 'Synthetic Tenant 1');
      const audits = await dispatchDatabase.query(`SELECT "action" FROM "ProcurementAuditEvent" WHERE "entityId" = $1 AND "action" IN ('ORDER_DISPATCHED', 'ORDER_EMAIL_QUEUED', 'SUPPLIER_ORDER_CONFIRMATION_RECORDED') ORDER BY "occurredAt"`, [amended.payload.data.id]);
      assert.deepEqual(audits.rows.map((row) => row.action), ['ORDER_DISPATCHED', 'ORDER_EMAIL_QUEUED', 'SUPPLIER_ORDER_CONFIRMATION_RECORDED']);
    } finally { await dispatchDatabase.end(); }
    const followUpSource = await request(servicePort, `/procurement/orders/${projectOrder.payload.data.id}/approve`, 'procurement-tenant-1', 'POST', { expectedVersion: projectOrder.payload.data.version }, 'MANAGER');
    assert.equal(followUpSource.status, 200);
    const followUpPath = `/procurement/orders/${projectOrder.payload.data.id}/follow-ups`;
    const followUpInput = { expectedVersion: followUpSource.payload.data.version, reason: 'Synthetic additional project demand', confirmation: 'CREATE_FOLLOW_UP_ORDER', expectedDate: '2026-10-02', priority: 'HIGH', notes: 'Synthetic linked document', lines: [{ inventoryItemId: newItem.id, quantity: 1.25, unitPrice: 6.25 }] };
    for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, followUpPath, 'procurement-tenant-1', 'POST', followUpInput, role)).status, 403);
    assert.equal((await request(servicePort, followUpPath, 'procurement-tenant-2', 'POST', followUpInput)).status, 409);
    assert.equal((await request(servicePort, followUpPath, 'procurement-tenant-1', 'POST', { ...followUpInput, reason: '' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, followUpPath, 'procurement-tenant-1', 'POST', { ...followUpInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, followUpPath, 'procurement-tenant-1', 'POST', { ...followUpInput, expectedDate: '2026-02-30' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, followUpPath, 'procurement-tenant-1', 'POST', { ...followUpInput, lines: [...followUpInput.lines, ...followUpInput.lines] }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, followUpPath, 'procurement-tenant-1', 'POST', { ...followUpInput, lines: [{ ...followUpInput.lines[0], inventoryItemId: 'order-item-other' }] }, 'MANAGER')).status, 404);
    assert.equal((await request(servicePort, followUpPath, 'procurement-tenant-1', 'POST', { ...followUpInput, expectedVersion: followUpInput.expectedVersion + 1 }, 'MANAGER')).status, 409);
    const concurrentFollowUps = await Promise.all([
      request(servicePort, followUpPath, 'procurement-tenant-1', 'POST', followUpInput, 'MANAGER'),
      request(servicePort, followUpPath, 'procurement-tenant-1', 'POST', followUpInput, 'MANAGER'),
    ]);
    assert.deepEqual(concurrentFollowUps.map((result) => result.status).sort(), [201, 409]);
    const followUp = concurrentFollowUps.find((result) => result.status === 201)!.payload.data;
    assert.equal(followUp.status, 'PENDING_APPROVAL'); assert.equal(followUp.parentOrderId, projectOrder.payload.data.id); assert.equal(followUp.projectId, 'order-project-own'); assert.equal(followUp.supplierId, projectOrder.payload.data.supplierId); assert.equal(followUp.costCenter, 'SYNTHETIC-COST-CENTER'); assert.equal(followUp.currency, 'EUR'); assert.equal(followUp.totalAmount, '7.8125'); assert.notEqual(followUp.number, projectOrder.payload.data.number);
    const followUpOverview = await request(servicePort, '/procurement/overview', 'procurement-tenant-1', 'GET');
    const refreshedFollowUpSource = followUpOverview.payload.data.purchaseOrders.find((order: { id: string }) => order.id === projectOrder.payload.data.id);
    assert.equal(refreshedFollowUpSource.version, followUpInput.expectedVersion + 1);
    assert.equal(followUpOverview.payload.data.purchaseOrders.find((order: { id: string }) => order.id === followUp.id).parentOrderId, projectOrder.payload.data.id);
    const sourceFollowUpHistory = await request(servicePort, `/procurement/orders/${projectOrder.payload.data.id}/history`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
    const sourceFollowUpEvent = sourceFollowUpHistory.payload.data.entries.find((entry: { action: string }) => entry.action === 'ORDER_FOLLOW_UP_CREATED');
    assert.equal(sourceFollowUpEvent.followUpOrderId, followUp.id); assert.equal(sourceFollowUpEvent.followUpOrderNumber, followUp.number); assert.equal(sourceFollowUpEvent.reason, followUpInput.reason);
    const childFollowUpHistory = await request(servicePort, `/procurement/orders/${followUp.id}/history`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
    const childCreatedEvent = childFollowUpHistory.payload.data.entries.find((entry: { action: string }) => entry.action === 'ORDER_CREATED');
    assert.equal(childCreatedEvent.parentOrderId, projectOrder.payload.data.id); assert.equal(childCreatedEvent.parentOrderNumber, projectOrder.payload.data.number);
    const cancellationOrder = await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', {
      supplierId: newSupplier.id, lines: [{ inventoryItemId: newItem.id, quantity: 4, unitPrice: 5.1234 }],
    }, 'MANAGER');
    const cancellationApproved = await request(servicePort, `/procurement/orders/${cancellationOrder.payload.data.id}/approve`, 'procurement-tenant-1', 'POST', { expectedVersion: cancellationOrder.payload.data.version }, 'MANAGER');
    assert.equal(cancellationApproved.status, 200);
    const cancellationPath = `/procurement/orders/${cancellationOrder.payload.data.id}/cancel`;
    const cancellationInput = { expectedVersion: cancellationApproved.payload.data.version, reason: 'Synthetic project cancellation', confirmation: 'CANCEL_PURCHASE_ORDER' };
    for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, cancellationPath, 'procurement-tenant-1', 'POST', cancellationInput, role)).status, 403);
    assert.equal((await request(servicePort, cancellationPath, 'procurement-tenant-2', 'POST', cancellationInput)).status, 409);
    assert.equal((await request(servicePort, cancellationPath, 'procurement-tenant-1', 'POST', { ...cancellationInput, reason: '' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, cancellationPath, 'procurement-tenant-1', 'POST', { ...cancellationInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, cancellationPath, 'procurement-tenant-1', 'POST', { ...cancellationInput, expectedVersion: cancellationInput.expectedVersion + 1 }, 'MANAGER')).status, 409);
    const cancelledOrder = await request(servicePort, cancellationPath, 'procurement-tenant-1', 'POST', cancellationInput, 'MANAGER');
    assert.equal(cancelledOrder.status, 200); assert.equal(cancelledOrder.payload.data.status, 'CANCELLED'); assert.equal(cancelledOrder.payload.data.version, cancellationInput.expectedVersion + 1);
    assert.equal((await request(servicePort, cancellationPath, 'procurement-tenant-1', 'POST', { ...cancellationInput, expectedVersion: cancelledOrder.payload.data.version }, 'MANAGER')).payload.error, 'order_not_cancellable');
    const closedReschedule = await request(servicePort, `/procurement/orders/${cancelledOrder.payload.data.id}/expected-date`, 'procurement-tenant-1', 'POST', { expectedVersion: cancelledOrder.payload.data.version, expectedDate: '2026-10-01', reason: 'Must remain closed', confirmation: 'CHANGE_ORDER_EXPECTED_DATE' }, 'MANAGER');
    assert.equal(closedReschedule.status, 409); assert.equal(closedReschedule.payload.error, 'order_not_reschedulable');
    const closedAmendment = await request(servicePort, `/procurement/orders/${cancelledOrder.payload.data.id}/commercial-amendment`, 'procurement-tenant-1', 'POST', { expectedVersion: cancelledOrder.payload.data.version, reason: 'Must remain closed', confirmation: 'AMEND_PURCHASE_ORDER', lines: cancelledOrder.payload.data.lines.map((line: { id: string; quantity: string; unitPrice: string }) => ({ purchaseOrderLineId: line.id, quantity: Number(line.quantity) + 1, unitPrice: Number(line.unitPrice) })) }, 'MANAGER');
    assert.equal(closedAmendment.status, 409); assert.equal(closedAmendment.payload.error, 'order_not_amendable');
    const closedFollowUp = await request(servicePort, `/procurement/orders/${cancelledOrder.payload.data.id}/follow-ups`, 'procurement-tenant-1', 'POST', { expectedVersion: cancelledOrder.payload.data.version, reason: 'Must remain closed', confirmation: 'CREATE_FOLLOW_UP_ORDER', lines: [{ inventoryItemId: newItem.id, quantity: 1, unitPrice: 5.1234 }] }, 'MANAGER');
    assert.equal(closedFollowUp.status, 409); assert.equal(closedFollowUp.payload.error, 'order_not_follow_up_source');
    const protectedOrder = await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', {
      supplierId: newSupplier.id, lines: [{ inventoryItemId: newItem.id, quantity: 1, unitPrice: 5.1234 }],
    }, 'MANAGER');
    const protectedApproved = await request(servicePort, `/procurement/orders/${protectedOrder.payload.data.id}/approve`, 'procurement-tenant-1', 'POST', { expectedVersion: protectedOrder.payload.data.version }, 'MANAGER');
    const protectedInvoice = await request(servicePort, '/procurement/supplier-invoices', 'procurement-tenant-1', 'POST', {
      purchaseOrderId: protectedOrder.payload.data.id, expectedOrderVersion: protectedApproved.payload.data.version,
      invoiceNumber: 'SYNTHETIC-CANCEL-GUARD', invoiceDate: '2026-09-04', dueDate: '2026-10-04',
      lines: [{ purchaseOrderLineId: protectedOrder.payload.data.lines[0].id, quantity: 1, unitPrice: 5.1234 }],
    }, 'USER');
    assert.equal(protectedInvoice.status, 201);
    const protectedOverview = await request(servicePort, '/procurement/overview', 'procurement-tenant-1', 'GET');
    const protectedCurrent = protectedOverview.payload.data.purchaseOrders.find((order: { id: string }) => order.id === protectedOrder.payload.data.id);
    const downstreamCancellation = await request(servicePort, `/procurement/orders/${protectedOrder.payload.data.id}/cancel`, 'procurement-tenant-1', 'POST', {
      expectedVersion: protectedCurrent.version, reason: 'Must remain traceable', confirmation: 'CANCEL_PURCHASE_ORDER',
    }, 'MANAGER');
    assert.equal(downstreamCancellation.status, 409); assert.equal(downstreamCancellation.payload.error, 'order_has_downstream_documents');
    const downstreamAmendment = await request(servicePort, `/procurement/orders/${protectedOrder.payload.data.id}/commercial-amendment`, 'procurement-tenant-1', 'POST', { expectedVersion: protectedCurrent.version, reason: 'Must remain traceable', confirmation: 'AMEND_PURCHASE_ORDER', lines: protectedCurrent.lines.map((line: { id: string; quantity: string; unitPrice: string }) => ({ purchaseOrderLineId: line.id, quantity: Number(line.quantity) + 1, unitPrice: Number(line.unitPrice) })) }, 'MANAGER');
    assert.equal(downstreamAmendment.status, 409); assert.equal(downstreamAmendment.payload.error, 'order_has_downstream_documents');
    const orderHistoryDatabase = new Client({ connectionString: databaseUrl });
    await orderHistoryDatabase.connect();
    try {
      const cancelAudit = await orderHistoryDatabase.query(`SELECT "actorRole", "payload" FROM "ProcurementAuditEvent" WHERE "entityId" = $1 AND "action" = 'ORDER_CANCELLED'`, [cancellationOrder.payload.data.id]);
      assert.equal(cancelAudit.rowCount, 1); assert.equal(cancelAudit.rows[0].actorRole, 'MANAGER'); assert.equal(cancelAudit.rows[0].payload.reason, cancellationInput.reason);
      for (let index = 0; index < 22; index += 1) {
        await orderHistoryDatabase.query(`INSERT INTO "ProcurementAuditEvent" ("id", "organizationId", "actorId", "actorRole", "action", "entityType", "entityId", "payload", "occurredAt") VALUES ($1, 'procurement-tenant-1', 'synthetic-order-manager', 'MANAGER', 'ORDER_CANCELLED', 'PurchaseOrder', $2, $3::jsonb, '2037-01-01T00:00:00Z')`,
        [`order-history-${String(index).padStart(2, '0')}`, cancellationOrder.payload.data.id, JSON.stringify({ previousStatus: 'ORDERED', status: 'CANCELLED', previousVersion: index, version: index + 1, reason: `Synthetic ${index}`, privateField: 'MUST_NOT_LEAK' })]);
      }
      await orderHistoryDatabase.query(`INSERT INTO "ProcurementAuditEvent" ("id", "organizationId", "actorId", "actorRole", "action", "entityType", "entityId", "payload") VALUES ('order-history-other-action', 'procurement-tenant-1', 'admin', 'ADMIN', 'SUPPLIER_STATUS_CHANGED', 'PurchaseOrder', $1, '{}'), ('order-history-foreign', 'procurement-tenant-2', 'admin', 'ADMIN', 'ORDER_CANCELLED', 'PurchaseOrder', $1, '{}')`, [cancellationOrder.payload.data.id]);
      const historyPath = `/procurement/orders/${cancellationOrder.payload.data.id}/history`;
      for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, historyPath, 'procurement-tenant-1', 'GET', undefined, role)).status, 403);
      assert.equal((await request(servicePort, historyPath, 'procurement-tenant-2', 'GET')).status, 404);
      assert.equal((await request(servicePort, `${historyPath}?cursor=order-history-other-action`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER')).status, 400);
      assert.equal((await request(servicePort, `${historyPath}?cursor=order-history-foreign`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER')).status, 400);
      const auditCountBeforeHistory = await orderHistoryDatabase.query('SELECT COUNT(*)::int AS count FROM "ProcurementAuditEvent"');
      const firstHistoryPage = await request(servicePort, historyPath, 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
      assert.equal(firstHistoryPage.status, 200); assert.equal(firstHistoryPage.payload.data.entries.length, 20); assert(firstHistoryPage.payload.data.nextCursor);
      const secondHistoryPage = await request(servicePort, `${historyPath}?cursor=${encodeURIComponent(firstHistoryPage.payload.data.nextCursor)}`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
      assert.equal(secondHistoryPage.status, 200); assert.equal(secondHistoryPage.payload.data.entries.length, 5); assert.equal(secondHistoryPage.payload.data.nextCursor, null);
      const historyEntries = [...firstHistoryPage.payload.data.entries, ...secondHistoryPage.payload.data.entries];
      assert.equal(new Set(historyEntries.map((entry) => entry.id)).size, 25); assert(!JSON.stringify(historyEntries).includes('MUST_NOT_LEAK')); assert(!historyEntries.some((entry) => 'payload' in entry || 'organizationId' in entry));
      const expectedHistory = await orderHistoryDatabase.query(`SELECT "id" FROM "ProcurementAuditEvent" WHERE "organizationId" = 'procurement-tenant-1' AND "entityType" = 'PurchaseOrder' AND "entityId" = $1 AND "action" IN ('ORDER_CREATED', 'ORDER_APPROVED', 'ORDER_REJECTED', 'ORDER_CANCELLED', 'ORDER_EXPECTED_DATE_CHANGED', 'ORDER_COMMERCIAL_AMENDED', 'ORDER_FOLLOW_UP_CREATED') ORDER BY "occurredAt" DESC, "id" DESC`, [cancellationOrder.payload.data.id]);
      assert.deepEqual(historyEntries.map((entry) => entry.id), expectedHistory.rows.map((row) => row.id));
      assert(historyEntries.some((entry) => entry.reason === cancellationInput.reason && entry.fromStatus === 'ORDERED' && entry.toStatus === 'CANCELLED'));
      assert.deepEqual((await orderHistoryDatabase.query('SELECT COUNT(*)::int AS count FROM "ProcurementAuditEvent"')).rows, auditCountBeforeHistory.rows);
    } finally { await orderHistoryDatabase.end(); }
    const supplierStatusPath = `/procurement/suppliers/${newSupplier.id}/status`;
    const statusInput = { expectedUpdatedAt: newSupplier.updatedAt, status: 'BLOCKED', reason: 'Synthetic quality review', confirmation: 'CHANGE_SUPPLIER_STATUS' };
    for (const role of ['MANAGER', 'USER', 'GUEST']) assert.equal((await request(servicePort, supplierStatusPath, 'procurement-tenant-1', 'POST', statusInput, role)).status, 403);
    assert.equal((await request(servicePort, '/procurement/suppliers/order-supplier-other/status', 'procurement-tenant-1', 'POST', statusInput)).status, 404);
    assert.equal((await request(servicePort, supplierStatusPath, 'procurement-tenant-1', 'POST', { ...statusInput, reason: '' })).status, 400);
    const concurrentStatusChanges = await Promise.all([
      request(servicePort, supplierStatusPath, 'procurement-tenant-1', 'POST', statusInput),
      request(servicePort, supplierStatusPath, 'procurement-tenant-1', 'POST', statusInput),
    ]);
    assert.deepEqual(concurrentStatusChanges.map((result) => result.status).sort(), [200, 409]);
    const blockedSupplier = concurrentStatusChanges.find((result) => result.status === 200)!.payload.data;
    assert.equal(blockedSupplier.status, 'BLOCKED');
    assert(new Date(blockedSupplier.updatedAt).getTime() > new Date(newSupplier.updatedAt).getTime());
    assert.equal((await request(servicePort, supplierStatusPath, 'procurement-tenant-1', 'POST', { ...statusInput, status: 'ACTIVE' })).status, 409);
    const blockedOptions = await request(servicePort, '/procurement/order-options', 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
    assert(!blockedOptions.payload.data.suppliers.some((supplier: { id: string }) => supplier.id === newSupplier.id));
    assert.equal((await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', { ...orderInput, supplierId: newSupplier.id })).status, 404);
    const newOrderId = orderWithNewMasterData.payload.data.id;
    const approvalInput = { expectedVersion: orderWithNewMasterData.payload.data.version };
    const blockedApproval = await request(servicePort, `/procurement/orders/${newOrderId}/approve`, 'procurement-tenant-1', 'POST', approvalInput, 'MANAGER');
    assert.equal(blockedApproval.status, 409);
    assert.equal(blockedApproval.payload.error, 'supplier_not_active');
    const blockedOverview = await request(servicePort, '/procurement/overview', 'procurement-tenant-1', 'GET');
    const stillPendingOrder = blockedOverview.payload.data.purchaseOrders.find((order: { id: string }) => order.id === newOrderId);
    assert.equal(stillPendingOrder.status, 'PENDING_APPROVAL');
    assert.equal(stillPendingOrder.version, approvalInput.expectedVersion);
    assert.deepEqual(stillPendingOrder.lines.map((line: { id: string; quantity: string; unitPrice: string }) => [line.id, line.quantity, line.unitPrice]),
      orderWithNewMasterData.payload.data.lines.map((line: { id: string; quantity: string; unitPrice: string }) => [line.id, line.quantity, line.unitPrice]));
    const inactiveSupplier = await request(servicePort, supplierStatusPath, 'procurement-tenant-1', 'POST', { ...statusInput, expectedUpdatedAt: blockedSupplier.updatedAt, status: 'INACTIVE' });
    assert.equal(inactiveSupplier.status, 200);
    assert.equal((await request(servicePort, `/procurement/orders/${newOrderId}/approve`, 'procurement-tenant-1', 'POST', approvalInput)).status, 409);
    const restoredSupplier = await request(servicePort, supplierStatusPath, 'procurement-tenant-1', 'POST', { ...statusInput, expectedUpdatedAt: inactiveSupplier.payload.data.updatedAt, status: 'ACTIVE' });
    assert.equal(restoredSupplier.status, 200);
    const approvedAfterRestore = await request(servicePort, `/procurement/orders/${newOrderId}/approve`, 'procurement-tenant-1', 'POST', approvalInput, 'MANAGER');
    assert.equal(approvedAfterRestore.status, 200);
    const blockAfterApproval = await request(servicePort, supplierStatusPath, 'procurement-tenant-1', 'POST', { ...statusInput, expectedUpdatedAt: restoredSupplier.payload.data.updatedAt });
    assert.equal(blockAfterApproval.status, 200);
    const receiptAfterBlock = await request(servicePort, `/procurement/orders/${newOrderId}/goods-receipts`, 'procurement-tenant-1', 'POST', {
      expectedVersion: approvedAfterRestore.payload.data.version, receiptDate: '2026-09-03',
      lines: [{ purchaseOrderLineId: orderWithNewMasterData.payload.data.lines[0].id, quantity: 1 }],
    }, 'USER');
    assert.equal(receiptAfterBlock.status, 201);
    const invoiceOrderOverview = await request(servicePort, '/procurement/overview', 'procurement-tenant-1', 'GET');
    const invoiceOrder = invoiceOrderOverview.payload.data.purchaseOrders.find((order: { id: string }) => order.id === newOrderId);
    const approvalRecheckInvoice = await request(servicePort, '/procurement/supplier-invoices', 'procurement-tenant-1', 'POST', {
      purchaseOrderId: newOrderId,
      expectedOrderVersion: invoiceOrder.version,
      invoiceNumber: 'SYNTHETIC-RECHECK-1',
      invoiceDate: '2026-09-03',
      dueDate: '2026-10-03',
      lines: [{ purchaseOrderLineId: orderWithNewMasterData.payload.data.lines[0].id, quantity: 1, unitPrice: 5.1234 }],
    }, 'USER');
    assert.equal(approvalRecheckInvoice.status, 201);
    assert.equal(approvalRecheckInvoice.payload.data.matchStatus, 'MATCHED');
    const invoiceApprovalDatabase = new Client({ connectionString: databaseUrl });
    await invoiceApprovalDatabase.connect();
    try {
      await invoiceApprovalDatabase.query(`INSERT INTO "SupplierInvoice" ("id", "number", "invoiceNumber", "invoiceDate", "dueDate", "status", "matchStatus", "netAmount", "currency", "organizationId", "supplierId", "purchaseOrderId", "updatedAt")
        SELECT 'approval-competing-invoice', 'APPROVAL-COMPETING', 'APPROVAL-COMPETING', "invoiceDate", "dueDate", 'PENDING_REVIEW', 'MATCHED', "netAmount", "currency", "organizationId", "supplierId", "purchaseOrderId", NOW() FROM "SupplierInvoice" WHERE "id" = $1`, [approvalRecheckInvoice.payload.data.id]);
      await invoiceApprovalDatabase.query(`INSERT INTO "SupplierInvoiceLine" ("id", "supplierInvoiceId", "purchaseOrderLineId", "description", "unit", "quantity", "unitPrice", "netAmount", "priceDeviationPercent")
        SELECT 'approval-competing-line', 'approval-competing-invoice', "purchaseOrderLineId", "description", "unit", "quantity", "unitPrice", "netAmount", "priceDeviationPercent" FROM "SupplierInvoiceLine" WHERE "supplierInvoiceId" = $1`, [approvalRecheckInvoice.payload.data.id]);
      await invoiceApprovalDatabase.query(`INSERT INTO "SupplierInvoiceOriginal" ("id", "supplierInvoiceId", "organizationId", "fileName", "mimeType", "byteSize", "sha256", "content", "createdBy")
        VALUES ('approval-original', $1, 'procurement-tenant-1', 'synthetic-invoice.pdf', 'application/pdf', 4, $2, decode('25504446', 'hex'), 'isolated-procurement-test')`, [approvalRecheckInvoice.payload.data.id, 'a'.repeat(64)]);
      const approvalAuditBefore = await invoiceApprovalDatabase.query(`SELECT COUNT(*)::int AS count FROM "ProcurementAuditEvent" WHERE "entityId" = $1 AND "action" = 'SUPPLIER_INVOICE_APPROVED'`, [approvalRecheckInvoice.payload.data.id]);
      await invoiceApprovalDatabase.query(`UPDATE "SupplierInvoice" SET "currency" = 'USD' WHERE "id" = $1`, [approvalRecheckInvoice.payload.data.id]);
      const unreliableApproval = await request(servicePort, `/procurement/supplier-invoices/${approvalRecheckInvoice.payload.data.id}/approve`, 'procurement-tenant-1', 'POST', {
        expectedVersion: approvalRecheckInvoice.payload.data.version,
      }, 'ADMIN');
      assert.equal(unreliableApproval.status, 409);
      assert.equal(unreliableApproval.payload.error, 'invoice_match_unreliable');
      await invoiceApprovalDatabase.query(`UPDATE "SupplierInvoice" SET "currency" = $2 WHERE "id" = $1`, [approvalRecheckInvoice.payload.data.id, approvalRecheckInvoice.payload.data.currency]);
      const blockedCurrentApproval = await request(servicePort, `/procurement/supplier-invoices/${approvalRecheckInvoice.payload.data.id}/approve`, 'procurement-tenant-1', 'POST', {
        expectedVersion: approvalRecheckInvoice.payload.data.version,
      }, 'MANAGER');
      assert.equal(blockedCurrentApproval.status, 409);
      assert.equal(blockedCurrentApproval.payload.error, 'invoice_blocked');
      const unchangedAfterBlock = await invoiceApprovalDatabase.query(`SELECT "status", "matchStatus", "version", "approvedBy", "approvedAt" FROM "SupplierInvoice" WHERE "id" = $1`, [approvalRecheckInvoice.payload.data.id]);
      assert.deepEqual(unchangedAfterBlock.rows[0], { status: 'PENDING_REVIEW', matchStatus: 'MATCHED', version: 1, approvedBy: null, approvedAt: null });
      await invoiceApprovalDatabase.query(`UPDATE "SupplierInvoice" SET "status" = 'REJECTED' WHERE "id" = 'approval-competing-invoice'`);
      const approvedAfterCurrentRecheck = await request(servicePort, `/procurement/supplier-invoices/${approvalRecheckInvoice.payload.data.id}/approve`, 'procurement-tenant-1', 'POST', {
        expectedVersion: approvalRecheckInvoice.payload.data.version,
      }, 'MANAGER');
      assert.equal(approvedAfterCurrentRecheck.status, 200);
      assert.equal(approvedAfterCurrentRecheck.payload.data.status, 'APPROVED');
      assert.equal(approvedAfterCurrentRecheck.payload.data.matchStatus, 'MATCHED');
      const approvalAuditAfter = await invoiceApprovalDatabase.query(`SELECT "payload" FROM "ProcurementAuditEvent" WHERE "entityId" = $1 AND "action" = 'SUPPLIER_INVOICE_APPROVED'`, [approvalRecheckInvoice.payload.data.id]);
      assert.equal(approvalAuditAfter.rowCount, approvalAuditBefore.rows[0].count + 1);
      assert.equal(approvalAuditAfter.rows[0].payload.previousMatchStatus, 'MATCHED');
      assert.equal(approvalAuditAfter.rows[0].payload.currentMatchStatus, 'MATCHED');
      assert.equal(approvalAuditAfter.rows[0].payload.priceDeviationOverride, false);
      assert.equal(typeof approvalAuditAfter.rows[0].payload.orderVersion, 'number');
      const rejectionOrderOverview = await request(servicePort, '/procurement/overview', 'procurement-tenant-1', 'GET');
      const rejectionOrder = rejectionOrderOverview.payload.data.purchaseOrders.find((order: { id: string }) => order.id === newOrderId);
      const rejectionCandidate = await request(servicePort, '/procurement/supplier-invoices', 'procurement-tenant-1', 'POST', {
        purchaseOrderId: newOrderId,
        expectedOrderVersion: rejectionOrder.version,
        invoiceNumber: 'SYNTHETIC-REJECT-1',
        invoiceDate: '2026-09-04',
        dueDate: '2026-10-04',
        lines: [{ purchaseOrderLineId: orderWithNewMasterData.payload.data.lines[0].id, quantity: 1, unitPrice: 5.1234 }],
      }, 'USER');
      assert.equal(rejectionCandidate.status, 201);
      assert.equal(rejectionCandidate.payload.data.matchStatus, 'BLOCKED');
      const occupiedBeforeRejection = await request(servicePort, `/procurement/supplier-invoices/${approvalRecheckInvoice.payload.data.id}/review`, 'procurement-tenant-1', 'GET');
      assert.equal(occupiedBeforeRejection.payload.data.currentMatchStatus, 'BLOCKED');
      const rejectionPath = `/procurement/supplier-invoices/${rejectionCandidate.payload.data.id}/reject`;
      const rejectionInput = { expectedVersion: rejectionCandidate.payload.data.version, reason: 'Synthetic duplicate invoice', confirmation: 'REJECT_SUPPLIER_INVOICE' };
      for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, rejectionPath, 'procurement-tenant-1', 'POST', rejectionInput, role)).status, 403);
      assert.equal((await request(servicePort, rejectionPath, 'procurement-tenant-2', 'POST', rejectionInput)).status, 409);
      assert.equal((await request(servicePort, rejectionPath, 'procurement-tenant-1', 'POST', { ...rejectionInput, reason: '' }, 'MANAGER')).status, 400);
      assert.equal((await request(servicePort, rejectionPath, 'procurement-tenant-1', 'POST', { ...rejectionInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
      assert.equal((await request(servicePort, rejectionPath, 'procurement-tenant-1', 'POST', { ...rejectionInput, expectedVersion: rejectionInput.expectedVersion + 1 }, 'MANAGER')).status, 409);
      const rejectedInvoice = await request(servicePort, rejectionPath, 'procurement-tenant-1', 'POST', rejectionInput, 'MANAGER');
      assert.equal(rejectedInvoice.status, 200);
      assert.equal(rejectedInvoice.payload.data.status, 'REJECTED');
      assert.equal(rejectedInvoice.payload.data.version, rejectionInput.expectedVersion + 1);
      assert.equal((await request(servicePort, rejectionPath, 'procurement-tenant-1', 'POST', rejectionInput, 'MANAGER')).status, 409);
      const rejectionAudit = await invoiceApprovalDatabase.query(`SELECT "actorRole", "payload" FROM "ProcurementAuditEvent" WHERE "entityId" = $1 AND "action" = 'SUPPLIER_INVOICE_REJECTED'`, [rejectionCandidate.payload.data.id]);
      assert.equal(rejectionAudit.rowCount, 1);
      assert.equal(rejectionAudit.rows[0].actorRole, 'MANAGER');
      assert.equal(rejectionAudit.rows[0].payload.reason, rejectionInput.reason);
      assert.equal(rejectionAudit.rows[0].payload.previousStatus, 'PENDING_REVIEW');
      assert.equal(rejectionAudit.rows[0].payload.status, 'REJECTED');
      const availableAfterRejection = await request(servicePort, `/procurement/supplier-invoices/${approvalRecheckInvoice.payload.data.id}/review`, 'procurement-tenant-1', 'GET');
      assert.equal(availableAfterRejection.payload.data.currentMatchStatus, 'MATCHED');
      for (let index = 0; index < 22; index += 1) {
        await invoiceApprovalDatabase.query(`INSERT INTO "ProcurementAuditEvent" ("id", "organizationId", "actorId", "actorRole", "action", "entityType", "entityId", "payload", "occurredAt")
          VALUES ($1, 'procurement-tenant-1', 'synthetic-history-manager', 'MANAGER', 'SUPPLIER_INVOICE_REJECTED', 'SupplierInvoice', $2, $3::jsonb, '2036-01-01T00:00:00Z')`,
        [`invoice-history-${String(index).padStart(2, '0')}`, rejectionCandidate.payload.data.id, JSON.stringify({ previousStatus: 'PENDING_REVIEW', status: 'REJECTED', previousVersion: index, version: index + 1, reason: `Synthetic ${index}`, privateField: 'MUST_NOT_LEAK' })]);
      }
      await invoiceApprovalDatabase.query(`INSERT INTO "ProcurementAuditEvent" ("id", "organizationId", "actorId", "actorRole", "action", "entityType", "entityId", "payload") VALUES
        ('invoice-history-other-action', 'procurement-tenant-1', 'admin', 'ADMIN', 'SUPPLIER_STATUS_CHANGED', 'SupplierInvoice', $1, '{}'),
        ('invoice-history-foreign', 'procurement-tenant-2', 'admin', 'ADMIN', 'SUPPLIER_INVOICE_REJECTED', 'SupplierInvoice', $1, '{}')`, [rejectionCandidate.payload.data.id]);
      const invoiceHistoryPath = `/procurement/supplier-invoices/${rejectionCandidate.payload.data.id}/history`;
      for (const role of ['USER', 'GUEST']) assert.equal((await request(servicePort, invoiceHistoryPath, 'procurement-tenant-1', 'GET', undefined, role)).status, 403);
      assert.equal((await request(servicePort, invoiceHistoryPath, 'procurement-tenant-2', 'GET')).status, 404);
      assert.equal((await request(servicePort, `${invoiceHistoryPath}?cursor=invoice-history-other-action`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER')).status, 400);
      assert.equal((await request(servicePort, `${invoiceHistoryPath}?cursor=invoice-history-foreign`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER')).status, 400);
      assert.equal((await request(servicePort, `${invoiceHistoryPath}?cursor=a&cursor=b`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER')).status, 400);
      const historyAuditCountBefore = await invoiceApprovalDatabase.query('SELECT COUNT(*)::int AS count FROM "ProcurementAuditEvent"');
      const invoiceHistoryFirst = await request(servicePort, invoiceHistoryPath, 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
      assert.equal(invoiceHistoryFirst.status, 200); assert.equal(invoiceHistoryFirst.payload.data.entries.length, 20); assert(invoiceHistoryFirst.payload.data.nextCursor);
      const invoiceHistorySecond = await request(servicePort, `${invoiceHistoryPath}?cursor=${encodeURIComponent(invoiceHistoryFirst.payload.data.nextCursor)}`, 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
      assert.equal(invoiceHistorySecond.status, 200); assert.equal(invoiceHistorySecond.payload.data.entries.length, 4); assert.equal(invoiceHistorySecond.payload.data.nextCursor, null);
      const invoiceHistoryEntries = [...invoiceHistoryFirst.payload.data.entries, ...invoiceHistorySecond.payload.data.entries];
      const expectedInvoiceHistory = await invoiceApprovalDatabase.query(`SELECT "id" FROM "ProcurementAuditEvent" WHERE "organizationId" = 'procurement-tenant-1' AND "entityType" = 'SupplierInvoice' AND "entityId" = $1 AND "action" IN ('SUPPLIER_INVOICE_CREATED', 'SUPPLIER_INVOICE_APPROVED', 'SUPPLIER_INVOICE_REJECTED', 'SUPPLIER_INVOICE_PAID') ORDER BY "occurredAt" DESC, "id" DESC`, [rejectionCandidate.payload.data.id]);
      assert.deepEqual(invoiceHistoryEntries.map((entry) => entry.id), expectedInvoiceHistory.rows.map((row) => row.id));
      assert.equal(new Set(invoiceHistoryEntries.map((entry) => entry.id)).size, 24);
      assert(!JSON.stringify(invoiceHistoryEntries).includes('MUST_NOT_LEAK'));
      assert(!invoiceHistoryEntries.some((entry) => 'payload' in entry || 'organizationId' in entry));
      assert(invoiceHistoryEntries.some((entry) => entry.reason === rejectionInput.reason && entry.fromStatus === 'PENDING_REVIEW' && entry.toStatus === 'REJECTED'));
      const historyAuditCountAfter = await invoiceApprovalDatabase.query('SELECT COUNT(*)::int AS count FROM "ProcurementAuditEvent"');
      assert.deepEqual(historyAuditCountAfter.rows, historyAuditCountBefore.rows);
    } finally { await invoiceApprovalDatabase.end(); }
    const supplierStatusAuditDatabase = new Client({ connectionString: databaseUrl });
    await supplierStatusAuditDatabase.connect();
    try {
      const changes = await supplierStatusAuditDatabase.query(`SELECT "payload" FROM "ProcurementAuditEvent" WHERE "entityId" = $1 AND "action" = 'SUPPLIER_STATUS_CHANGED'`, [newSupplier.id]);
      assert.equal(changes.rowCount, 4);
      assert(changes.rows.every((row) => row.payload.reason === statusInput.reason && row.payload.previousStatus !== row.payload.status));
    } finally { await supplierStatusAuditDatabase.end(); }
    const priceMasterData = await request(servicePort, '/procurement/master-data', 'procurement-tenant-1', 'GET');
    const priceItem = priceMasterData.payload.data.inventoryItems.find((item: { id: string }) => item.id === newItem.id);
    const pricePath = `/procurement/inventory-items/${newItem.id}/price`;
    const priceInput = { expectedUpdatedAt: priceItem.updatedAt, unitPrice: 6.1234, reason: 'Synthetic price list', confirmation: 'CHANGE_INVENTORY_PRICE', name: 'Do not replace name', onHand: 999 };
    const priceDatabase = new Client({ connectionString: databaseUrl });
    await priceDatabase.connect();
    let latestPriceRevision: string;
    try {
      const documentTables = ['PurchaseOrder', 'PurchaseOrderLine', 'SupplierInvoice', 'SupplierInvoiceLine', 'GoodsReceipt', 'GoodsReceiptLine'];
      const readDocuments = async () => {
        const rows: Record<string, unknown[]> = {};
        for (const table of documentTables) rows[table] = (await priceDatabase.query(`SELECT * FROM "${table}" ORDER BY "id"`)).rows;
        return rows;
      };
      const documentsBefore = await readDocuments();
      const stockBefore = await priceDatabase.query(`SELECT "onHand", "reserved", "incoming", "sku", "name", "unit", "category", "supplierId" FROM "InventoryItem" WHERE "id" = $1`, [newItem.id]);
      for (const role of ['MANAGER', 'USER', 'GUEST']) assert.equal((await request(servicePort, pricePath, 'procurement-tenant-1', 'POST', priceInput, role)).status, 403);
      assert.equal((await request(servicePort, '/procurement/inventory-items/order-item-other/price', 'procurement-tenant-1', 'POST', priceInput)).status, 404);
      for (const patch of [{ unitPrice: -1 }, { unitPrice: 1.00001 }, { confirmation: 'yes' }, { reason: '' }]) assert.equal((await request(servicePort, pricePath, 'procurement-tenant-1', 'POST', { ...priceInput, ...patch })).status, 400);
      const concurrentPrices = await Promise.all([
        request(servicePort, pricePath, 'procurement-tenant-1', 'POST', priceInput),
        request(servicePort, pricePath, 'procurement-tenant-1', 'POST', priceInput),
      ]);
      assert.deepEqual(concurrentPrices.map((result) => result.status).sort(), [200, 409]);
      const changedPrice = concurrentPrices.find((result) => result.status === 200)!.payload.data;
      assert.equal(changedPrice.unitPrice, '6.1234');
      assert(new Date(changedPrice.updatedAt).getTime() > new Date(priceItem.updatedAt).getTime());
      assert.equal((await request(servicePort, pricePath, 'procurement-tenant-1', 'POST', { ...priceInput, unitPrice: 7 })).status, 409);
      assert.equal((await request(servicePort, pricePath, 'procurement-tenant-1', 'POST', { ...priceInput, expectedUpdatedAt: changedPrice.updatedAt })).status, 409);
      const documentsAfter = await readDocuments();
      assert.deepEqual(documentsAfter, documentsBefore);
      const stockAfter = await priceDatabase.query(`SELECT "onHand", "reserved", "incoming", "sku", "name", "unit", "category", "supplierId" FROM "InventoryItem" WHERE "id" = $1`, [newItem.id]);
      assert.deepEqual(stockAfter.rows, stockBefore.rows);
      const priceOptions = await request(servicePort, '/procurement/order-options', 'procurement-tenant-1', 'GET', undefined, 'MANAGER');
      const suggestedItem = priceOptions.payload.data.inventoryItems.find((item: { id: string }) => item.id === newItem.id);
      assert.equal(suggestedItem.unitPrice, '6.1234');
      const newPricedOrder = await request(servicePort, '/procurement/orders', 'procurement-tenant-1', 'POST', {
        supplierId: orderInput.supplierId, lines: [{ inventoryItemId: newItem.id, quantity: 2, unitPrice: Number(suggestedItem.unitPrice) }],
      }, 'MANAGER');
      assert.equal(newPricedOrder.status, 201);
      assert.equal(newPricedOrder.payload.data.totalAmount, '12.2468');
      const zeroPrice = await request(servicePort, pricePath, 'procurement-tenant-1', 'POST', { ...priceInput, expectedUpdatedAt: changedPrice.updatedAt, unitPrice: 0 });
      assert.equal(zeroPrice.status, 200);
      assert.equal(zeroPrice.payload.data.unitPrice, '0');
      latestPriceRevision = zeroPrice.payload.data.updatedAt;
      const newOrderLines = await priceDatabase.query(`SELECT "unitPrice"::text FROM "PurchaseOrderLine" WHERE "purchaseOrderId" = $1`, [newPricedOrder.payload.data.id]);
      assert.equal(Number(newOrderLines.rows[0].unitPrice), 6.1234);
      const priceAudit = await priceDatabase.query(`SELECT "payload" FROM "ProcurementAuditEvent" WHERE "entityId" = $1 AND "action" = 'INVENTORY_PRICE_CHANGED' ORDER BY "payload"->>'updatedAt'`, [newItem.id]);
      assert.equal(priceAudit.rowCount, 2);
      assert.equal(priceAudit.rows[0].payload.previousUnitPrice, '5.1234');
      assert.equal(priceAudit.rows[0].payload.unitPrice, '6.1234');
      assert.equal(priceAudit.rows[1].payload.unitPrice, '0');
      assert(priceAudit.rows.every((row) => row.payload.reason === priceInput.reason));
    } finally { await priceDatabase.end(); }
    assert.equal((await request(servicePort, '/procurement/migration-rollout/write-access/revoke', 'procurement-tenant-1', 'POST', {
      expectedRevision: 3, confirmation: 'REVOKE_PROCUREMENT_SERVER_WRITES',
    })).status, 201);
    assert.equal((await request(servicePort, '/procurement/suppliers', 'procurement-tenant-1', 'POST', { ...supplierInput, code: 'AFTER-REVOKE' })).status, 409);
    assert.equal((await request(servicePort, '/procurement/inventory-items', 'procurement-tenant-1', 'POST', { ...itemInput, sku: 'AFTER-REVOKE' })).status, 409);
    assert.equal((await request(servicePort, supplierStatusPath, 'procurement-tenant-1', 'POST', { ...statusInput, expectedUpdatedAt: blockAfterApproval.payload.data.updatedAt, status: 'ACTIVE' })).status, 409);
    assert.equal((await request(servicePort, pricePath, 'procurement-tenant-1', 'POST', { ...priceInput, expectedUpdatedAt: latestPriceRevision })).status, 409);

    // History reads remain available after write revocation, without exposing other tenants/actions.
    const historyPath = `/procurement/master-data/item/${newItem.id}/history`;
    const historyDatabase = new Client({ connectionString: databaseUrl });
    await historyDatabase.connect();
    try {
      for (let index = 0; index < 22; index += 1) {
        await historyDatabase.query(`INSERT INTO "ProcurementAuditEvent" ("id", "organizationId", "actorId", "actorRole", "action", "entityType", "entityId", "payload", "occurredAt")
          VALUES ($1, 'procurement-tenant-1', 'synthetic-history-admin', 'ADMIN', 'INVENTORY_PRICE_CHANGED', 'InventoryItem', $2, $3::jsonb, '2035-01-01T00:00:00Z')`,
        [`history-page-${String(index).padStart(2, '0')}`, newItem.id, JSON.stringify({ previousUnitPrice: '1', unitPrice: '2', reason: 'Synthetic pagination', privateField: 'MUST_NOT_LEAK' })]);
      }
      await historyDatabase.query(`INSERT INTO "ProcurementAuditEvent" ("id", "organizationId", "actorId", "actorRole", "action", "entityType", "entityId", "payload") VALUES
        ('history-foreign', 'procurement-tenant-2', 'foreign-admin', 'ADMIN', 'INVENTORY_PRICE_CHANGED', 'InventoryItem', $1, '{}'),
        ('history-other-action', 'procurement-tenant-1', 'admin', 'ADMIN', 'INVOICE_PAID', 'InventoryItem', $1, '{}')`, [newItem.id]);
      const countBefore = await historyDatabase.query('SELECT COUNT(*)::int AS count FROM "ProcurementAuditEvent"');
      for (const role of ['MANAGER', 'USER', 'GUEST']) assert.equal((await request(servicePort, historyPath, 'procurement-tenant-1', 'GET', undefined, role)).status, 403);
      assert.equal((await request(servicePort, historyPath, 'procurement-tenant-2', 'GET')).status, 404);
      assert.equal((await request(servicePort, `${historyPath}?cursor=history-foreign`, 'procurement-tenant-1', 'GET')).status, 400);
      assert.equal((await request(servicePort, `${historyPath}?cursor=history-other-action`, 'procurement-tenant-1', 'GET')).status, 400);
      assert.equal((await request(servicePort, `${historyPath}?cursor=a&cursor=b`, 'procurement-tenant-1', 'GET')).status, 400);
      const firstPage = await request(servicePort, historyPath, 'procurement-tenant-1', 'GET');
      assert.equal(firstPage.status, 200); assert.equal(firstPage.payload.data.entries.length, 20); assert(firstPage.payload.data.nextCursor);
      const secondPage = await request(servicePort, `${historyPath}?cursor=${encodeURIComponent(firstPage.payload.data.nextCursor)}`, 'procurement-tenant-1', 'GET');
      assert.equal(secondPage.status, 200); assert.equal(secondPage.payload.data.entries.length, 5); assert.equal(secondPage.payload.data.nextCursor, null);
      const allEntries = [...firstPage.payload.data.entries, ...secondPage.payload.data.entries];
      const expectedHistory = await historyDatabase.query(`SELECT "id" FROM "ProcurementAuditEvent" WHERE "organizationId" = 'procurement-tenant-1' AND "entityType" = 'InventoryItem' AND "entityId" = $1 AND "action" IN ('INVENTORY_ITEM_CREATED', 'INVENTORY_PRICE_CHANGED') ORDER BY "occurredAt" DESC, "id" DESC`, [newItem.id]);
      assert.deepEqual(allEntries.map((entry) => entry.id), expectedHistory.rows.map((row) => row.id));
      assert.equal(new Set(allEntries.map((entry) => entry.id)).size, 25);
      assert(!JSON.stringify(allEntries).includes('MUST_NOT_LEAK'));
      assert(!allEntries.some((entry) => 'payload' in entry || 'organizationId' in entry));
      assert.equal(firstPage.payload.data.entries[0].fromValue, '1');
      assert.equal(firstPage.payload.data.entries[0].toValue, '2');
      const supplierHistory = await request(servicePort, `/procurement/master-data/supplier/${newSupplier.id}/history`, 'procurement-tenant-1', 'GET');
      assert.equal(supplierHistory.payload.data.entries.length, 5);
      assert(supplierHistory.payload.data.entries.some((entry: { reason: string }) => entry.reason === statusInput.reason));
      assert.equal((await request(servicePort, `${historyPath}?cursor=${encodeURIComponent(supplierHistory.payload.data.entries[0].id)}`, 'procurement-tenant-1', 'GET')).status, 400);
      const importedHistory = await request(servicePort, `/procurement/master-data/supplier/${orderInput.supplierId}/history`, 'procurement-tenant-1', 'GET');
      assert.deepEqual(importedHistory.payload.data, { entries: [], nextCursor: null });
      const countAfter = await historyDatabase.query('SELECT COUNT(*)::int AS count FROM "ProcurementAuditEvent"');
      assert.deepEqual(countAfter.rows, countBefore.rows);
    } finally { await historyDatabase.end(); }

    const inspectedInvoice = ownerOverview.payload.data.supplierInvoices[0];
    const invoiceReviewPath = `/procurement/supplier-invoices/${inspectedInvoice.id}/review`;
    const reviewDatabase = new Client({ connectionString: databaseUrl });
    await reviewDatabase.connect();
    try {
      const originalInvoice = await reviewDatabase.query('SELECT * FROM "SupplierInvoice" WHERE "id" = $1', [inspectedInvoice.id]);
      const auditBefore = await reviewDatabase.query('SELECT COUNT(*)::int AS count FROM "ProcurementAuditEvent"');
      for (const role of ['ADMIN', 'MANAGER', 'USER']) {
        const initialReview = await request(servicePort, invoiceReviewPath, 'procurement-tenant-1', 'GET', undefined, role);
        assert.equal(initialReview.status, 200);
        assert.equal(initialReview.payload.data.invoiceVersion, inspectedInvoice.version);
        assert.equal(initialReview.payload.data.savedMatchStatus, inspectedInvoice.matchStatus);
        assert(initialReview.payload.data.lines.every((line: { otherInvoicedQuantity: number }) => line.otherInvoicedQuantity === 0));
        assert(!('supplierInvoices' in initialReview.payload.data));
      }
      assert.equal((await request(servicePort, invoiceReviewPath, 'procurement-tenant-1', 'GET', undefined, 'GUEST')).status, 403);
      assert.equal((await request(servicePort, invoiceReviewPath, 'procurement-tenant-2', 'GET')).status, 404);
      await reviewDatabase.query(`INSERT INTO "SupplierInvoice" ("id", "number", "invoiceNumber", "invoiceDate", "dueDate", "status", "matchStatus", "netAmount", "currency", "organizationId", "supplierId", "purchaseOrderId", "updatedAt")
        SELECT 'review-other-invoice', 'REVIEW-OTHER', 'REVIEW-OTHER', "invoiceDate", "dueDate", 'PENDING_REVIEW', 'MATCHED', "netAmount", "currency", "organizationId", "supplierId", "purchaseOrderId", NOW() FROM "SupplierInvoice" WHERE "id" = $1`, [inspectedInvoice.id]);
      await reviewDatabase.query(`INSERT INTO "SupplierInvoiceLine" ("id", "supplierInvoiceId", "purchaseOrderLineId", "description", "unit", "quantity", "unitPrice", "netAmount", "priceDeviationPercent")
        SELECT 'review-copy-' || "id", 'review-other-invoice', "purchaseOrderLineId", "description", "unit", "quantity", "unitPrice", "netAmount", "priceDeviationPercent" FROM "SupplierInvoiceLine" WHERE "supplierInvoiceId" = $1`, [inspectedInvoice.id]);
      const laterInvoiceReview = await request(servicePort, invoiceReviewPath, 'procurement-tenant-1', 'GET');
      assert.equal(laterInvoiceReview.status, 200);
      assert(laterInvoiceReview.payload.data.lines.every((line: { otherInvoicedQuantity: number; invoiceQuantity: number }) => line.otherInvoicedQuantity === line.invoiceQuantity));
      if (!rehearsalFixture) assert.equal(laterInvoiceReview.payload.data.currentMatchStatus, 'BLOCKED');
      assert.equal(laterInvoiceReview.payload.data.savedMatchStatus, inspectedInvoice.matchStatus);
      await reviewDatabase.query(`UPDATE "SupplierInvoice" SET "status" = 'REJECTED' WHERE "id" = 'review-other-invoice'`);
      const rejectedReview = await request(servicePort, invoiceReviewPath, 'procurement-tenant-1', 'GET');
      assert(rejectedReview.payload.data.lines.every((line: { otherInvoicedQuantity: number }) => line.otherInvoicedQuantity === 0));
      await reviewDatabase.query(`UPDATE "SupplierInvoice" SET "currency" = 'USD' WHERE "id" = 'review-other-invoice'`);
      const currencyReview = await request(servicePort, '/procurement/supplier-invoices/review-other-invoice/review', 'procurement-tenant-1', 'GET');
      assert.equal(currencyReview.status, 200); assert.equal(currencyReview.payload.data.currentMatchStatus, null);
      assert(currencyReview.payload.data.warnings.includes('CURRENCY_MISMATCH'));
      await reviewDatabase.query(`INSERT INTO "SupplierInvoiceLine" ("id", "supplierInvoiceId", "purchaseOrderLineId", "description", "unit", "quantity", "unitPrice", "netAmount", "priceDeviationPercent")
        SELECT 'review-duplicate-' || "id", 'review-other-invoice', "purchaseOrderLineId", "description", "unit", "quantity", "unitPrice", "netAmount", "priceDeviationPercent" FROM "SupplierInvoiceLine" WHERE "supplierInvoiceId" = $1`, [inspectedInvoice.id]);
      const duplicateReview = await request(servicePort, '/procurement/supplier-invoices/review-other-invoice/review', 'procurement-tenant-1', 'GET');
      assert.equal(duplicateReview.status, 200); assert(duplicateReview.payload.data.warnings.includes('DUPLICATE_INVOICE_POSITION'));
      const invoiceAfter = await reviewDatabase.query('SELECT * FROM "SupplierInvoice" WHERE "id" = $1', [inspectedInvoice.id]);
      assert.deepEqual(invoiceAfter.rows, originalInvoice.rows);
      const auditAfter = await reviewDatabase.query('SELECT COUNT(*)::int AS count FROM "ProcurementAuditEvent"');
      assert.deepEqual(auditAfter.rows, auditBefore.rows);
    } finally { await reviewDatabase.end(); }

    if (service && service.exitCode === null) {
      service.kill('SIGKILL');
      await new Promise<void>((resolveExit) => service!.once('exit', () => resolveExit()));
    }
    const deliveryServer = join(backendDirectory, 'services', 'delivery-service', 'dist', 'services', 'delivery-service', 'src', 'server.js');
    serviceOutput = '';
    service = spawn(process.execPath, [deliveryServer], { cwd: backendDirectory, env: { ...process.env, DATABASE_URL: databaseUrl, PORT: String(servicePort), LOG_LEVEL: 'error' }, stdio: ['ignore', 'pipe', 'pipe'] });
    service.stdout?.on('data', (value) => { serviceOutput += value.toString(); }); service.stderr?.on('data', (value) => { serviceOutput += value.toString(); });
    await waitForHealth(servicePort, service);
    const deliveryFixtures = new Client({ connectionString: databaseUrl }); await deliveryFixtures.connect();
    try {
      await deliveryFixtures.query(`INSERT INTO "Quote" ("id", "number", "customerId", "status", "totalAmount", "currency", "updatedAt", "organizationId") VALUES ('delivery-quote', 'DELIVERY-Q-1', 'synthetic-customer', 'CONVERTED', 300, 'EUR', NOW(), 'procurement-tenant-1')`);
      await deliveryFixtures.query(`INSERT INTO "QuoteItem" ("id", "quoteId", "position", "description", "quantity", "unit", "unitPrice") VALUES ('delivery-quote-item', 'delivery-quote', 1, 'Synthetic partial material', 3, 'St', 100)`);
      await deliveryFixtures.query(`UPDATE "Project" SET "quoteId" = 'delivery-quote' WHERE "id" = 'order-project-own'`);
    } finally { await deliveryFixtures.end(); }
    const deliveryPath = '/delivery/projects/order-project-own';
    const deliveryOptions = await request(servicePort, `${deliveryPath}/options`, 'procurement-tenant-1', 'GET', undefined, 'USER');
    assert.equal(deliveryOptions.status, 200); assert.equal(deliveryOptions.payload.data.items[0].remainingQuantity, '3');
    const deliveryInput = { customerId: 'synthetic-customer', deliveryDate: '2026-09-08', recipientName: 'Synthetic site manager', deliveryAddress: 'Synthetic site 1', orderReference: 'ORDER-7', notes: 'Synthetic delivery', confirmation: 'CREATE_DELIVERY_NOTE', items: [{ description: 'Synthetic delivered work', quantity: 2.5, unit: 'm²' }, { quoteItemId: 'delivery-quote-item', description: 'Synthetic partial material', quantity: 3, deliveredQuantity: 1.5, unit: 'St' }] };
    assert.equal((await request(servicePort, deliveryPath, 'procurement-tenant-1', 'POST', deliveryInput, 'USER')).status, 403);
    const crossTenantDelivery = await request(servicePort, deliveryPath, 'procurement-tenant-2', 'POST', deliveryInput, 'MANAGER');
    assert.equal(crossTenantDelivery.status, 404, JSON.stringify(crossTenantDelivery.payload));
    assert.equal((await request(servicePort, deliveryPath, 'procurement-tenant-1', 'POST', { ...deliveryInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, deliveryPath, 'procurement-tenant-1', 'POST', { ...deliveryInput, items: [{ description: 'Invalid excess', quantity: 2, deliveredQuantity: 2.5, unit: 'St' }] }, 'MANAGER')).status, 400);
    const incompleteDelivery = await request(servicePort, deliveryPath, 'procurement-tenant-1', 'POST', { ...deliveryInput, recipientName: '', deliveryAddress: '', items: [{ description: 'Draft without recipient', quantity: 1, deliveredQuantity: 1, unit: 'St' }] }, 'MANAGER');
    assert.equal(incompleteDelivery.status, 201);
    assert.equal((await request(servicePort, `/delivery/${incompleteDelivery.payload.data.id}/status`, 'procurement-tenant-1', 'PATCH', { status: 'sent', expectedVersion: 1, confirmation: 'SET_DELIVERY_NOTE_SENT' }, 'MANAGER')).status, 409);
    const concurrentDeliveries = await Promise.all([request(servicePort, deliveryPath, 'procurement-tenant-1', 'POST', deliveryInput, 'MANAGER'), request(servicePort, deliveryPath, 'procurement-tenant-1', 'POST', deliveryInput, 'MANAGER')]);
    assert.deepEqual(concurrentDeliveries.map((entry) => entry.status), [201, 201]);
    assert.equal(new Set(concurrentDeliveries.map((entry) => entry.payload.data.number)).size, 2);
    assert.equal((await request(servicePort, deliveryPath, 'procurement-tenant-1', 'POST', { ...deliveryInput, items: [{ ...deliveryInput.items[1], deliveredQuantity: 0.1 }] }, 'MANAGER')).status, 409);
    const cancelledDelivery = concurrentDeliveries[1].payload.data;
    assert.equal((await request(servicePort, `/delivery/${cancelledDelivery.id}/status`, 'procurement-tenant-1', 'PATCH', { status: 'cancelled', expectedVersion: 1, confirmation: 'SET_DELIVERY_NOTE_CANCELLED' }, 'MANAGER')).status, 400);
    const cancelled = await request(servicePort, `/delivery/${cancelledDelivery.id}/status`, 'procurement-tenant-1', 'PATCH', { status: 'cancelled', expectedVersion: 1, reason: 'Synthetic customer cancellation', confirmation: 'SET_DELIVERY_NOTE_CANCELLED' }, 'MANAGER');
    assert.equal(cancelled.status, 200); assert.equal(cancelled.payload.data.status, 'cancelled'); assert.equal(cancelled.payload.data.cancellationReason, 'Synthetic customer cancellation');
    let delivery = concurrentDeliveries[0].payload.data;
    assert.equal(delivery.status, 'draft'); assert.equal(delivery.version, 1); assert.equal(delivery.issuedBy, 'isolated-procurement-test');
    assert.equal(delivery.items.length, 2); assert.equal(String(delivery.items[1].deliveredQuantity), '1.5');
    const draftUpdateInput = { expectedVersion: 1, deliveryDate: '2026-09-09', recipientName: 'Corrected site manager', deliveryAddress: 'Synthetic site 2', orderReference: 'ORDER-7A', notes: 'Corrected before release', confirmation: 'UPDATE_DELIVERY_NOTE_DRAFT', items: [{ description: 'Synthetic delivered work corrected', quantity: 2.5, deliveredQuantity: 2, unit: 'm²' }, { ...deliveryInput.items[1], deliveredQuantity: 2 }] };
    assert.equal((await request(servicePort, `/delivery/${delivery.id}`, 'procurement-tenant-1', 'PATCH', { ...draftUpdateInput, confirmation: 'yes' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, `/delivery/${delivery.id}`, 'procurement-tenant-1', 'PATCH', draftUpdateInput, 'USER')).status, 403);
    const edited = await request(servicePort, `/delivery/${delivery.id}`, 'procurement-tenant-1', 'PATCH', draftUpdateInput, 'MANAGER');
    assert.equal(edited.status, 200); delivery = edited.payload.data; assert.equal(delivery.version, 2); assert.equal(delivery.recipientName, 'Corrected site manager'); assert.equal(String(delivery.items[1].deliveredQuantity), '2');
    assert.equal((await request(servicePort, `/delivery/${delivery.id}/status`, 'procurement-tenant-1', 'PATCH', { status: 'sent', expectedVersion: 2, confirmation: 'SET_DELIVERY_NOTE_SENT' }, 'USER')).status, 403);
    const sent = await request(servicePort, `/delivery/${delivery.id}/status`, 'procurement-tenant-1', 'PATCH', { status: 'sent', expectedVersion: 2, confirmation: 'SET_DELIVERY_NOTE_SENT' }, 'MANAGER');
    assert.equal(sent.status, 200); delivery = sent.payload.data; assert.equal(delivery.status, 'sent'); assert.equal(delivery.version, 3);
    assert.equal((await request(servicePort, `/delivery/${delivery.id}`, 'procurement-tenant-1', 'PATCH', { ...draftUpdateInput, expectedVersion: 3 }, 'MANAGER')).status, 409);
    assert.equal((await request(servicePort, `/delivery/${delivery.id}/status`, 'procurement-tenant-1', 'PATCH', { status: 'accepted', expectedVersion: 3, acceptanceRecipient: 'Synthetic recipient', acceptanceOutcome: 'accepted_without_reservation', confirmation: 'SET_DELIVERY_NOTE_ACCEPTED' }, 'USER')).status, 409);
    const delivered = await request(servicePort, `/delivery/${delivery.id}/status`, 'procurement-tenant-1', 'PATCH', { status: 'delivered', expectedVersion: 3, confirmation: 'SET_DELIVERY_NOTE_DELIVERED' }, 'USER');
    assert.equal(delivered.status, 200); assert.equal(delivered.payload.data.status, 'delivered'); assert.equal(delivered.payload.data.deliveredBy, 'isolated-procurement-test');
    assert.equal((await request(servicePort, `/delivery/${delivery.id}/status`, 'procurement-tenant-1', 'PATCH', { status: 'accepted', expectedVersion: 4, confirmation: 'SET_DELIVERY_NOTE_ACCEPTED' }, 'USER')).status, 400);
    assert.equal((await request(servicePort, `/delivery/${delivery.id}/status`, 'procurement-tenant-1', 'PATCH', { status: 'accepted', expectedVersion: 4, acceptanceRecipient: 'Synthetic recipient', acceptanceOutcome: 'accepted_with_reservation', confirmation: 'SET_DELIVERY_NOTE_ACCEPTED' }, 'USER')).status, 400);
    const acceptanceItems = delivered.payload.data.items.map((item: { id: string; deliveredQuantity: string }, index: number) => ({ id: item.id, acceptedQuantity: index === 1 ? 1 : Number(item.deliveredQuantity), acceptanceNote: index === 1 ? 'One unit damaged' : undefined }));
    const accepted = await request(servicePort, `/delivery/${delivery.id}/status`, 'procurement-tenant-1', 'PATCH', { status: 'accepted', expectedVersion: 4, acceptanceRecipient: 'Synthetic recipient', acceptanceOutcome: 'accepted_with_reservation', acceptanceNote: 'One synthetic item damaged', acceptanceItems, confirmation: 'SET_DELIVERY_NOTE_ACCEPTED' }, 'USER');
    assert.equal(accepted.status, 200); assert.equal(accepted.payload.data.status, 'accepted'); assert.equal(accepted.payload.data.version, 5); assert.equal(accepted.payload.data.acceptedBy, 'isolated-procurement-test'); assert.equal(accepted.payload.data.acceptanceRecipient, 'Synthetic recipient'); assert.equal(accepted.payload.data.acceptanceOutcome, 'accepted_with_reservation'); assert.equal(String(accepted.payload.data.items[1].acceptedQuantity), '1'); assert.equal(accepted.payload.data.items[1].acceptanceNote, 'One unit damaged');
    assert.equal(accepted.payload.data.recipientName, draftUpdateInput.recipientName); assert.equal(accepted.payload.data.deliveryAddress, draftUpdateInput.deliveryAddress);
    const resolutionInput = { expectedVersion: 5, resolutionNote: 'Synthetic replacement delivered and verified', confirmation: 'RESOLVE_DELIVERY_NOTE_RESERVATION' };
    assert.equal((await request(servicePort, `/delivery/${delivery.id}/reservation`, 'procurement-tenant-1', 'PATCH', resolutionInput, 'USER')).status, 403);
    assert.equal((await request(servicePort, `/delivery/${delivery.id}/reservation`, 'procurement-tenant-1', 'PATCH', { ...resolutionInput, resolutionNote: '' }, 'MANAGER')).status, 400);
    const resolved = await request(servicePort, `/delivery/${delivery.id}/reservation`, 'procurement-tenant-1', 'PATCH', resolutionInput, 'MANAGER');
    assert.equal(resolved.status, 200); assert.equal(resolved.payload.data.version, 6); assert.equal(resolved.payload.data.reservationResolvedBy, 'isolated-procurement-test'); assert.equal(resolved.payload.data.reservationResolutionNote, resolutionInput.resolutionNote);
    assert.equal((await request(servicePort, `/delivery/${delivery.id}/reservation`, 'procurement-tenant-1', 'PATCH', { ...resolutionInput, expectedVersion: 6 }, 'MANAGER')).status, 409);
    const deliveryPdf = await fetch(`http://127.0.0.1:${servicePort}/delivery/${delivery.id}/pdf`, { headers: { 'x-tenant-id': 'procurement-tenant-1', 'x-role': 'USER', 'x-user-id': 'isolated-procurement-test' } });
    assert.equal(deliveryPdf.status, 200); assert.match(deliveryPdf.headers.get('content-type') ?? '', /^application\/pdf/); assert.equal(Buffer.from(await deliveryPdf.arrayBuffer()).subarray(0, 4).toString(), '%PDF');
    assert.equal((await request(servicePort, `/delivery/${delivery.id}/history`, 'procurement-tenant-2', 'GET', undefined, 'USER')).status, 404);
    const deliveryHistory = await request(servicePort, `/delivery/${delivery.id}/history`, 'procurement-tenant-1', 'GET', undefined, 'USER');
    assert.equal(deliveryHistory.status, 200); assert.equal(deliveryHistory.payload.data.entries.length, 6); assert.equal(deliveryHistory.payload.data.entries[0].action, 'DELIVERY_NOTE_RESERVATION_RESOLVED'); assert.equal(deliveryHistory.payload.data.entries[0].resolutionNote, resolutionInput.resolutionNote); assert.equal(deliveryHistory.payload.data.entries[0].version, 6); assert.equal(deliveryHistory.payload.data.entries[1].acceptanceOutcome, 'accepted_with_reservation'); assert.equal(deliveryHistory.payload.data.entries[1].disputedItemCount, 1); assert.equal(deliveryHistory.payload.data.nextCursor, null);
    const tenantDeliveryList = await request(servicePort, deliveryPath, 'procurement-tenant-1', 'GET', undefined, 'USER');
    assert.equal(tenantDeliveryList.status, 200); assert.equal(tenantDeliveryList.payload.data.length, 3);
    const deliveryDatabase = new Client({ connectionString: databaseUrl }); await deliveryDatabase.connect();
    try { const events = await deliveryDatabase.query(`SELECT "action" FROM "ProcurementAuditEvent" WHERE "entityType" = 'DeliveryNote' AND "entityId" = $1 ORDER BY "occurredAt"`, [delivery.id]); assert.deepEqual(events.rows.map((row) => row.action), ['DELIVERY_NOTE_CREATED', 'DELIVERY_NOTE_DRAFT_UPDATED', 'DELIVERY_NOTE_STATUS_CHANGED', 'DELIVERY_NOTE_STATUS_CHANGED', 'DELIVERY_NOTE_STATUS_CHANGED', 'DELIVERY_NOTE_RESERVATION_RESOLVED']); }
    finally { await deliveryDatabase.end(); }

    if (service && service.exitCode === null) {
      service.kill('SIGKILL');
      await new Promise<void>((resolveExit) => service!.once('exit', () => resolveExit()));
    }
    const invoiceServer = join(backendDirectory, 'services', 'invoice-service', 'dist', 'services', 'invoice-service', 'src', 'server.js');
    serviceOutput = '';
    service = spawn(process.execPath, [invoiceServer], { cwd: backendDirectory, env: { ...process.env, DATABASE_URL: databaseUrl, PORT: String(servicePort), LOG_LEVEL: 'error' }, stdio: ['ignore', 'pipe', 'pipe'] });
    service.stdout?.on('data', (value) => { serviceOutput += value.toString(); }); service.stderr?.on('data', (value) => { serviceOutput += value.toString(); });
    await waitForHealth(servicePort, service);
    const invoiceInput = {
      idempotencyKey: 'procurement-invoice-standard',
      projectId: 'order-project-own', customerId: 'synthetic-customer', issueDate: '2026-09-10', dueDate: '2026-10-10', currency: 'EUR',
      items: [{ description: 'Synthetic construction work', quantity: 2.5, unit: 'Std', unitPrice: 100, taxRate: 19 }],
    };
    assert.equal((await request(servicePort, '/invoices', 'procurement-tenant-1', 'POST', invoiceInput, 'USER')).status, 403);
    assert.equal((await request(servicePort, '/invoices', 'procurement-tenant-2', 'POST', invoiceInput, 'MANAGER')).status, 404);
    assert.equal((await request(servicePort, '/invoices', 'procurement-tenant-1', 'POST', { ...invoiceInput, issueDate: '2026-02-30' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, '/invoices', 'procurement-tenant-1', 'POST', { ...invoiceInput, currency: 'EURO' }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, '/invoices', 'procurement-tenant-1', 'POST', { ...invoiceInput, items: [{ ...invoiceInput.items[0], quantity: -1 }] }, 'MANAGER')).status, 400);
    const reverseChargeInput = {
      ...invoiceInput,
      idempotencyKey: 'procurement-invoice-reverse',
      taxTreatment: 'REVERSE_CHARGE_13B',
      taxEvidence: 'Synthetic valid USt 1 TG reviewed on 2026-09-10',
      reverseChargeConfirmation: 'CONFIRM_REVERSE_CHARGE_13B',
      items: invoiceInput.items.map((item) => ({ ...item, taxRate: 0 })),
    };
    assert.equal((await request(servicePort, '/invoices', 'procurement-tenant-1', 'POST', { ...reverseChargeInput, reverseChargeConfirmation: undefined }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, '/invoices', 'procurement-tenant-1', 'POST', { ...reverseChargeInput, items: invoiceInput.items }, 'MANAGER')).status, 400);
    assert.equal((await request(servicePort, '/invoices', 'procurement-tenant-1', 'POST', { ...invoiceInput, items: reverseChargeInput.items }, 'MANAGER')).status, 400);
    const reverseChargeInvoice = await request(servicePort, '/invoices', 'procurement-tenant-1', 'POST', reverseChargeInput, 'MANAGER');
    assert.equal(reverseChargeInvoice.status, 201);
    assert.equal(reverseChargeInvoice.payload.data.taxTreatment, 'reverse_charge_13b');
    assert.equal(reverseChargeInvoice.payload.data.taxNote, 'Steuerschuldnerschaft des Leistungsempfängers (§ 13b UStG)');
    assert.equal(reverseChargeInvoice.payload.data.taxAmount, 0);
    assert.equal(reverseChargeInvoice.payload.data.totalAmount, reverseChargeInvoice.payload.data.subtotalAmount);
    assert.equal(reverseChargeInvoice.payload.data.taxConfirmedBy, 'isolated-procurement-test');
    const concurrentInvoices = await Promise.all([
      request(servicePort, '/invoices', 'procurement-tenant-1', 'POST', invoiceInput, 'MANAGER'),
      request(servicePort, '/invoices', 'procurement-tenant-1', 'POST', { ...invoiceInput, idempotencyKey: 'procurement-invoice-second' }, 'ADMIN'),
    ]);
    assert.deepEqual(concurrentInvoices.map((entry) => entry.status), [201, 201]);
    assert.equal(new Set(concurrentInvoices.map((entry) => entry.payload.data.number)).size, 2);
    const createdInvoice = concurrentInvoices[0].payload.data;
    assert.equal(createdInvoice.customerName, 'Synthetic customer own');
    assert.equal(createdInvoice.projectName, 'Own project');
    assert.equal(createdInvoice.subtotalAmount, 250);
    assert.equal(createdInvoice.taxAmount, 47.5);
    assert.equal(createdInvoice.totalAmount, 297.5);
    assert.equal(createdInvoice.status, 'draft');
    const invoiceList = await request(servicePort, '/invoices', 'procurement-tenant-1', 'GET', undefined, 'USER');
    assert.equal(invoiceList.status, 200); assert.equal(invoiceList.payload.data.length, 3);
    assert.equal((await request(servicePort, '/invoices', 'procurement-tenant-2', 'GET', undefined, 'USER')).payload.data.length, 0);
    assert.equal((await request(servicePort, `/invoices/${createdInvoice.id}`, 'procurement-tenant-2', 'GET', undefined, 'USER')).status, 404);

    console.log(
      '[isolated-procurement-db] OK: procurement, delivery notes and tenant-safe invoice creation with concurrent numbering verified.',
    );
  } catch (error) {
    const postgresOutput = existsSync(postgresLog) ? await readFile(postgresLog, 'utf8') : '';
    if (serviceOutput) {
      await import('node:fs/promises').then(({ writeFile }) => writeFile(serviceLog, serviceOutput, 'utf8'));
    }
    throw new Error([
      error instanceof Error ? error.message : String(error),
      serviceOutput,
      postgresOutput,
    ].filter(Boolean).join('\n'));
  } finally {
    if (service && service.exitCode === null) {
      service.kill('SIGKILL');
      await new Promise<void>((resolveExit) => {
        const timeout = setTimeout(resolveExit, 5_000);
        service!.once('exit', () => { clearTimeout(timeout); resolveExit(); });
      });
    }
    if (!externalDatabaseUrl && existsSync(join(dataDirectory, 'postmaster.pid'))) {
      run(executable(postgresBin, 'pg_ctl'), [
        '-D', dataDirectory, '-m', 'immediate', '-w', 'stop',
      ], process.env, false);
    }
    const safeTemporaryRoot = `${resolve(tmpdir())}${sep}`;
    const resolvedTemporaryDirectory = resolve(temporaryDirectory);
    if (
      resolvedTemporaryDirectory.startsWith(safeTemporaryRoot)
      && basename(resolvedTemporaryDirectory).startsWith(TEMP_PREFIX)
    ) {
      await rm(resolvedTemporaryDirectory, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
      console.log('[isolated-procurement-db] Temporary cluster removed');
    } else {
      throw new Error(`Refusing to remove unexpected temporary path: ${resolvedTemporaryDirectory}`);
    }
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
