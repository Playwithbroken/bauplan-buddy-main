import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import {
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, join, resolve, sep } from 'node:path';
import process from 'node:process';
import { Client } from 'pg';
import { validateExternalTestDatabaseUrl } from './migration-preflight-core';
import {
  parseQuotePipelineRehearsalFixture,
  type QuotePipelineRehearsalFixture,
  type QuotePipelineRehearsalQuote,
} from './quote-pipeline-rehearsal-core';

const TEMP_PREFIX = 'bauplan-quote-db-test-';
const backendDirectory = resolve(process.cwd());
const workspaceDirectory = resolve(backendDirectory, '..');
const packageManagerEntry = process.env.npm_execpath;
const usesPnpm = packageManagerEntry
  ? basename(packageManagerEntry).toLowerCase().includes('pnpm')
  : true;

const isInsideWorkspace = (path: string) => {
  const normalizedWorkspace = workspaceDirectory.toLowerCase();
  const normalizedPath = path.toLowerCase();
  return (
    normalizedPath === normalizedWorkspace ||
    normalizedPath.startsWith(`${normalizedWorkspace}${sep}`)
  );
};

const readRehearsalFixture = async () => {
  const configured = process.env.QUOTE_DB_TEST_REHEARSAL_FIXTURE?.trim();
  if (!configured) return null;
  const fixturePath = await realpath(resolve(configured));
  if (isInsideWorkspace(fixturePath)) {
    throw new Error(
      'QUOTE_DB_TEST_REHEARSAL_FIXTURE must stay outside the workspace to prevent staging real data.',
    );
  }
  const fixtureStat = await stat(fixturePath);
  if (!fixtureStat.isFile() || fixtureStat.size > 5 * 1024 * 1024) {
    throw new Error('Rehearsal fixture must be a JSON file no larger than 5 MiB.');
  }
  let input: unknown;
  try {
    input = JSON.parse(await readFile(fixturePath, 'utf8'));
  } catch {
    throw new Error('Rehearsal fixture must contain valid JSON.');
  }
  const parsed = parseQuotePipelineRehearsalFixture(input);
  if (!parsed.ok) {
    throw new Error(
      `Rehearsal fixture is not safely anonymized:\n${parsed.errors.join('\n')}`,
    );
  }
  return parsed.value;
};

const rehearsalCandidate = (
  quote: QuotePipelineRehearsalQuote,
  index: number,
) => {
  const suffix = String(index + 1).padStart(4, '0');
  return {
    id: quote.confirmedMapping?.remoteQuoteId ?? `REMOTE-CANDIDATE-${suffix}`,
    number:
      quote.confirmedMapping?.remoteQuoteNumber ?? `ANG-CANDIDATE-${suffix}`,
  };
};

const readExternalTestDatabaseUrl = () => {
  const value = process.env.QUOTE_DB_TEST_DATABASE_URL?.trim();
  if (!value) return null;
  return validateExternalTestDatabaseUrl(
    value,
    process.env.QUOTE_DB_TEST_ALLOW_EXTERNAL === 'true',
  );
};

const findFreePort = () =>
  new Promise<number>((resolvePort, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      assert(address && typeof address === 'object');
      const port = address.port;
      server.close((error) => (error ? reject(error) : resolvePort(port)));
    });
  });

const findPostgresBin = async () => {
  const configured = process.env.POSTGRES_BIN?.trim();
  if (configured) return resolve(configured);

  if (process.platform === 'win32') {
    const root = join(
      process.env.ProgramFiles ?? 'C:\\Program Files',
      'PostgreSQL',
    );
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

const executable = (bin: string, name: string) =>
  bin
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
    stdio: captureOutput
      ? ['ignore', 'pipe', 'pipe']
      : ['ignore', 'ignore', 'ignore'],
  });
  if (result.status !== 0) {
    throw new Error(
      [
        `Command failed: ${command} ${args.join(' ')}`,
        result.error?.message,
        result.stdout,
        result.stderr,
      ]
        .filter(Boolean)
        .join('\n'),
    );
  }
  return result.stdout?.trim() ?? '';
};

const runPackageManager = (
  args: string[],
  environment: NodeJS.ProcessEnv,
) =>
  packageManagerEntry
    ? run(process.execPath, [packageManagerEntry, ...args], environment)
    : run('pnpm', args, environment);

const runRootScript = (
  script: string,
  environment: NodeJS.ProcessEnv,
) =>
  runPackageManager(usesPnpm ? [script] : ['run', script], environment);

const buildPackage = (
  filter: string,
  directory: string,
  environment: NodeJS.ProcessEnv,
) =>
  runPackageManager(
    usesPnpm
      ? ['--filter', filter, 'build']
      : ['--prefix', directory, 'run', 'build'],
    environment,
  );

const waitForHealth = async (port: number, child: ChildProcess) => {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Quote service exited with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/ready`);
      if (response.ok) return;
    } catch {
      // Service is still starting.
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 200));
  }
  throw new Error('Quote service did not become database-ready within 30 seconds');
};

const request = async (
  port: number,
  path: string,
  organizationId: string,
  method = 'GET',
  body?: unknown,
  role = 'MANAGER',
) => {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-tenant-id': organizationId,
      'x-role': role,
      'x-user-id': 'isolated-db-test',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = (await response.json()) as Record<string, any>;
  return { status: response.status, payload };
};

const expectDatabaseError = async (
  operation: Promise<unknown>,
  code: string,
  constraint: string,
) => {
  try {
    await operation;
    assert.fail(`Expected PostgreSQL error ${code} for ${constraint}`);
  } catch (error) {
    const databaseError = error as { code?: string; constraint?: string };
    assert.equal(databaseError.code, code);
    assert.equal(databaseError.constraint, constraint);
  }
};

const pipelineStatusMap: Record<string, string> = {
  'Kalkulation in Bearbeitung': 'CALCULATION_IN_PROGRESS',
  'Angebot abgegeben': 'OFFER_SUBMITTED',
  'Angebot wird geprüft': 'OFFER_UNDER_REVIEW',
  'Rückfrage vom Kunden': 'CUSTOMER_QUESTION',
  Nachverhandlung: 'NEGOTIATION',
  'Entscheidung offen': 'DECISION_PENDING',
  'Mündlich zugesagt': 'VERBALLY_ACCEPTED',
  'Auftrag erhalten': 'ORDER_RECEIVED',
  Zurückgestellt: 'POSTPONED',
  Abgesagt: 'CANCELLED',
  Verloren: 'LOST',
};
const competitionMap: Record<string, string> = {
  Unbekannt: 'UNKNOWN',
  Gering: 'LOW',
  Normal: 'NORMAL',
  Stark: 'HIGH',
};

const writeRehearsalReport = async (report: unknown) => {
  const configured = process.env.QUOTE_DB_TEST_REHEARSAL_REPORT?.trim();
  if (!configured) return;
  const reportPath = resolve(configured);
  if (!reportPath.toLowerCase().endsWith('.json')) {
    throw new Error('QUOTE_DB_TEST_REHEARSAL_REPORT must end with .json.');
  }
  const reportParent = await realpath(resolve(reportPath, '..'));
  if (isInsideWorkspace(reportParent)) {
    throw new Error(
      'QUOTE_DB_TEST_REHEARSAL_REPORT must stay outside the workspace.',
    );
  }
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, {
    encoding: 'utf8',
    flag: 'wx',
  });
  console.log(`[isolated-quote-db] Rehearsal report written: ${reportPath}`);
};

const runRehearsal = async (
  fixture: QuotePipelineRehearsalFixture,
  port: number,
  databaseUrl: string,
) => {
  console.log(
    `[isolated-quote-db] Rehearsing ${fixture.quotes.length} anonymized pipeline record(s)`,
  );
  const records = fixture.quotes.map((quote, index) => {
    const candidate = rehearsalCandidate(quote, index);
    return {
      localQuoteId: quote.localQuoteId,
      identifiers: quote.confirmedMapping
        ? [candidate.id, quote.localQuoteId]
        : [quote.localQuoteId],
      customerId: quote.customerId,
      totalAmount: quote.totalAmount,
      validUntil: quote.validUntil,
    };
  });
  const initialPreview = await request(
    port,
    '/quotes/pipeline/migration-preview',
    'organization-rehearsal',
    'POST',
    { schemaVersion: 1, records },
  );
  assert.equal(initialPreview.status, 200);
  const previewRows = initialPreview.payload.data.rows as Array<{
    localQuoteId: string;
    status: string;
    remoteQuoteId: string | null;
  }>;
  const reportRows: Array<{
    localQuoteId: string;
    initialStatus: string;
    result: string;
    httpStatus: number | null;
  }> = [];

  for (const [index, quote] of fixture.quotes.entries()) {
    const initialRow = previewRows.find(
      (row) => row.localQuoteId === quote.localQuoteId,
    );
    assert(initialRow, `Preview row missing for ${quote.localQuoteId}`);
    let readyRow = initialRow;
    if (initialRow.status === 'review_required' && initialRow.remoteQuoteId) {
      const confirmationPreview = await request(
        port,
        '/quotes/pipeline/migration-preview',
        'organization-rehearsal',
        'POST',
        {
          schemaVersion: 1,
          records: [
            {
              ...records[index],
              identifiers: [initialRow.remoteQuoteId, quote.localQuoteId],
            },
          ],
        },
      );
      assert.equal(confirmationPreview.status, 200);
      readyRow = confirmationPreview.payload.data.rows[0];
    }
    if (readyRow.status !== 'ready' || !readyRow.remoteQuoteId) {
      reportRows.push({
        localQuoteId: quote.localQuoteId,
        initialStatus: initialRow.status,
        result: `blocked_${readyRow.status}`,
        httpStatus: null,
      });
      continue;
    }

    const patch = await request(
      port,
      `/quotes/${readyRow.remoteQuoteId}/pipeline`,
      'organization-rehearsal',
      'PATCH',
      {
        expectedUpdatedAt: null,
        pipelineStatus: pipelineStatusMap[quote.pipelineStatus],
        winProbability: quote.winProbability,
        expectedDecisionDate: quote.expectedDecisionDate,
        lastCustomerContact: quote.lastCustomerContact,
        nextFollowUpDate: quote.nextFollowUpDate,
        executionStart: quote.executionStart,
        executionEnd: quote.executionEnd,
        responsibleEstimator: quote.responsibleEstimator,
        competitionSituation: competitionMap[quote.competitionSituation],
        rejectionReason: quote.rejectionReasonPresent
          ? 'SYNTHETIC-REASON'
          : null,
        notes: quote.notesPresent ? 'SYNTHETIC-NOTE' : null,
        capacity: quote.capacity,
      },
    );
    reportRows.push({
      localQuoteId: quote.localQuoteId,
      initialStatus: initialRow.status,
      result: patch.status === 200 ? 'migrated' : 'write_failed',
      httpStatus: patch.status,
    });
  }

  const migrated = reportRows.filter((row) => row.result === 'migrated').length;
  const settingsPatch = await request(
    port,
    '/quotes/pipeline/settings',
    'organization-rehearsal',
    'PATCH',
    {
      expectedUpdatedAt: null,
      ...fixture.settings,
    },
  );
  const settingsMigrated = settingsPatch.status === 200;
  const report = {
    schemaVersion: 1,
    kind: 'bauplan-quote-pipeline-rehearsal-report',
    sourceRecordCount: fixture.sourceRecordCount,
    migrated,
    blocked: reportRows.length - migrated,
    settings: {
      result: settingsMigrated ? 'migrated' : 'write_failed',
      httpStatus: settingsPatch.status,
    },
    rows: reportRows,
  };
  await writeRehearsalReport(report);

  const client = new Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const forecasts = await client.query<{ count: number }>(
      `SELECT COUNT(*)::int AS "count"
       FROM "QuotePipelineForecast"
       WHERE "organizationId" = 'organization-rehearsal'`,
    );
    assert.equal(forecasts.rows[0].count, migrated);
    const storedSettings = await client.query<{
      planningYear: number;
      targetUtilizationPercent: number;
      constructionWeeklyHours: number;
      workshopWeeklyHours: number;
      assemblyWeeklyHours: number;
    }>(
      `SELECT
         "planningYear",
         "targetUtilizationPercent"::float8 AS "targetUtilizationPercent",
         "constructionWeeklyHours"::float8 AS "constructionWeeklyHours",
         "workshopWeeklyHours"::float8 AS "workshopWeeklyHours",
         "assemblyWeeklyHours"::float8 AS "assemblyWeeklyHours"
       FROM "QuotePipelineSettings"
       WHERE "organizationId" = 'organization-rehearsal'`,
    );
    assert.deepEqual(storedSettings.rows, settingsMigrated ? [fixture.settings] : []);
  } finally {
    await client.end();
  }
  if (migrated !== fixture.sourceRecordCount || !settingsMigrated) {
    throw new Error(
      `Rehearsal incomplete: ${migrated} quote(s) migrated, ${fixture.sourceRecordCount - migrated} blocked or failed, settings ${settingsMigrated ? 'migrated' : 'failed'}. Review the anonymized report and confirm mappings in the app.`,
    );
  }
};

async function main() {
  const rehearsalFixture = await readRehearsalFixture();
  const externalDatabaseUrl = readExternalTestDatabaseUrl();
  const postgresBin = externalDatabaseUrl ? '' : await findPostgresBin();
  const temporaryDirectory = await mkdtemp(join(tmpdir(), TEMP_PREFIX));
  const dataDirectory = join(temporaryDirectory, 'data');
  const postgresLog = join(temporaryDirectory, 'postgres.log');
  const quoteLog = join(temporaryDirectory, 'quote-service.log');
  const postgresPort = await findFreePort();
  const quotePort = await findFreePort();
  const databaseUrl =
    externalDatabaseUrl ??
    `postgresql://postgres@127.0.0.1:${postgresPort}/postgres?schema=public`;
  let quoteService: ChildProcess | null = null;
  let quoteOutput = '';

  try {
    if (externalDatabaseUrl) {
      console.log('[isolated-quote-db] Using approved loopback CI database');
    } else {
      console.log('[isolated-quote-db] Initializing temporary PostgreSQL');
      run(executable(postgresBin, 'initdb'), [
        '-D',
        dataDirectory,
        '--username=postgres',
        '--encoding=UTF8',
        '--no-locale',
        '--auth-local=trust',
        '--auth-host=trust',
      ]);
      run(
        executable(postgresBin, 'pg_ctl'),
        [
          '-D',
          dataDirectory,
          '-l',
          postgresLog,
          '-o',
          `-p ${postgresPort} -h 127.0.0.1`,
          '-w',
          'start',
        ],
        process.env,
        false,
      );
    }

    const testEnvironment = {
      ...process.env,
      DATABASE_URL: databaseUrl,
      MIGRATION_BASELINE_MODE: 'fresh',
    };
    console.log('[isolated-quote-db] Applying fresh migrations');
    runRootScript('prisma:migrate:deploy', testEnvironment);
    console.log('[isolated-quote-db] Building runtime dependencies');
    buildPackage(
      '@bauplan/database',
      'libs/database',
      testEnvironment,
    );
    buildPackage(
      '@bauplan/messaging',
      'libs/messaging',
      testEnvironment,
    );
    buildPackage(
      'quote-service',
      'services/quote-service',
      testEnvironment,
    );

    const client = new Client({ connectionString: databaseUrl });
    await client.connect();
    try {
      const migrations = await client.query<{ migration_name: string }>(
        `SELECT "migration_name"
         FROM "_prisma_migrations"
         WHERE "finished_at" IS NOT NULL AND "rolled_back_at" IS NULL
         ORDER BY "migration_name"`,
      );
      assert.deepEqual(
        migrations.rows.map((row) => row.migration_name),
        [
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
        ],
      );

      const now = new Date();
      for (const [id, slug] of [
        ['organization-1', 'isolated-one'],
        ['organization-2', 'isolated-two'],
      ]) {
        await client.query(
          `INSERT INTO "Organization" ("id", "name", "slug", "updatedAt")
           VALUES ($1, $2, $3, $4)`,
          [id, id, slug, now],
        );
      }
      await client.query(
        `INSERT INTO "BusinessPartner" ("id", "organizationId", "number", "legalName", "roles", "status", "updatedAt") VALUES
          ('customer-1', 'organization-1', 'KND-1', 'Customer One', ARRAY['CUSTOMER']::"BusinessPartnerRole"[], 'ACTIVE', $1),
          ('customer-2', 'organization-2', 'KND-2', 'Customer Two', ARRAY['CUSTOMER']::"BusinessPartnerRole"[], 'ACTIVE', $1),
          ('customer-3', 'organization-1', 'KND-3', 'Customer Three', ARRAY['CUSTOMER']::"BusinessPartnerRole"[], 'ACTIVE', $1)`,
        [now],
      );
      for (const [id, organizationId, customerId] of [
        ['quote-1', 'organization-1', 'customer-1'],
        ['quote-2', 'organization-2', 'customer-2'],
      ]) {
        await client.query(
          `INSERT INTO "Quote"
             ("id", "number", "customerId", "totalAmount", "validUntil", "updatedAt", "organizationId")
           VALUES ($1, 'ANG-2026-0001', $2, 12500, '2026-08-31', $3, $4)`,
          [id, customerId, now, organizationId],
        );
      }
      if (rehearsalFixture) {
        await client.query(
          `INSERT INTO "Organization" ("id", "name", "slug", "updatedAt")
           VALUES ('organization-rehearsal', 'Pipeline Rehearsal', 'pipeline-rehearsal', $1)`,
          [now],
        );
        for (const [index, quote] of rehearsalFixture.quotes.entries()) {
          const candidate = rehearsalCandidate(quote, index);
          const customerId = quote.customerId ?? `CUSTOMER-UNASSIGNED-${index + 1}`;
          await client.query(
            `INSERT INTO "BusinessPartner" ("id", "organizationId", "number", "legalName", "roles", "status", "updatedAt")
             VALUES ($1, 'organization-rehearsal', $2, $3, ARRAY['CUSTOMER']::"BusinessPartnerRole"[], 'ACTIVE', $4)
             ON CONFLICT ("organizationId", "id") DO NOTHING`,
            [customerId, `REH-${String(index + 1).padStart(5, '0')}`, `Rehearsal Customer ${index + 1}`, now],
          );
          await client.query(
            `INSERT INTO "Quote"
               ("id", "number", "customerId", "totalAmount", "validUntil", "updatedAt", "organizationId")
             VALUES ($1, $2, $3, $4, $5, $6, 'organization-rehearsal')`,
            [
              candidate.id,
              candidate.number,
              customerId,
              quote.totalAmount,
              quote.validUntil,
              now,
            ],
          );
        }
      }

      await expectDatabaseError(
        client.query(
          `INSERT INTO "Quote"
             ("id", "number", "customerId", "updatedAt", "organizationId")
           VALUES ('quote-duplicate', 'ANG-2026-0001', 'customer-3', NOW(), 'organization-1')`,
        ),
        '23505',
        'Quote_organizationId_number_key',
      );
      await expectDatabaseError(
        client.query(
          `INSERT INTO "QuotePipelineForecast"
             ("id", "quoteId", "organizationId", "pipelineStatus", "winProbability", "updatedAt")
           VALUES ('cross-tenant', 'quote-1', 'organization-2', 'NEGOTIATION', 60, NOW())`,
        ),
        '23503',
        'QuotePipelineForecast_organizationId_quoteId_fkey',
      );
    } finally {
      await client.end();
    }

    console.log('[isolated-quote-db] Starting built quote service');
    const builtServer = join(
      backendDirectory,
      'services',
      'quote-service',
      'dist',
      'services',
      'quote-service',
      'src',
      'server.js',
    );
    quoteService = spawn(process.execPath, [builtServer], {
      cwd: backendDirectory,
      env: {
        ...process.env,
        DATABASE_URL: databaseUrl,
        PORT: String(quotePort),
        LOG_LEVEL: 'error',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    quoteService.stdout?.on('data', (value) => {
      quoteOutput += value.toString();
    });
    quoteService.stderr?.on('data', (value) => {
      quoteOutput += value.toString();
    });
    await waitForHealth(quotePort, quoteService);

    console.log('[isolated-quote-db] Testing concurrent revisions');
    const initialPatch = {
      expectedUpdatedAt: null,
      pipelineStatus: 'NEGOTIATION',
      winProbability: 60,
      capacity: { workshopHours: 180 },
    };
    const initialResults = await Promise.all([
      request(
        quotePort,
        '/quotes/quote-1/pipeline',
        'organization-1',
        'PATCH',
        initialPatch,
      ),
      request(
        quotePort,
        '/quotes/quote-1/pipeline',
        'organization-1',
        'PATCH',
        initialPatch,
      ),
    ]);
    assert.deepEqual(
      initialResults.map((result) => result.status).sort(),
      [200, 409],
    );

    const current = await request(
      quotePort,
      '/quotes/quote-1/pipeline',
      'organization-1',
    );
    assert.equal(current.status, 200);
    const revision = current.payload.data.updatedAt as string;
    assert.match(revision, /^\d{4}-\d{2}-\d{2}T/);
    const concurrentUpdates = await Promise.all([
      request(
        quotePort,
        '/quotes/quote-1/pipeline',
        'organization-1',
        'PATCH',
        { expectedUpdatedAt: revision, winProbability: 70 },
      ),
      request(
        quotePort,
        '/quotes/quote-1/pipeline',
        'organization-1',
        'PATCH',
        { expectedUpdatedAt: revision, winProbability: 75 },
      ),
    ]);
    assert.deepEqual(
      concurrentUpdates.map((result) => result.status).sort(),
      [200, 409],
    );

    console.log('[isolated-quote-db] Testing central pilot governance revisions');
    const pilotDate = (offsetDays: number) => {
      const date = new Date();
      date.setUTCDate(date.getUTCDate() + offsetDays);
      return date.toISOString().slice(0, 10);
    };
    const pilotStartDate = pilotDate(-1);
    const pilotEndDate = pilotDate(14);
    const alternatePilotEndDate = pilotDate(21);
    const emptyPilotProtocol = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol',
      'organization-1',
    );
    assert.equal(emptyPilotProtocol.status, 200);
    assert.equal(emptyPilotProtocol.payload.data.revision, 0);
    const concurrentPeriods = await Promise.all([
      request(
        quotePort,
        '/quotes/pipeline/pilot-protocol/period',
        'organization-1',
        'PATCH',
        {
          expectedRevision: 0,
          startDate: pilotStartDate,
          endDate: pilotEndDate,
        },
      ),
      request(
        quotePort,
        '/quotes/pipeline/pilot-protocol/period',
        'organization-1',
        'PATCH',
        {
          expectedRevision: 0,
          startDate: pilotStartDate,
          endDate: alternatePilotEndDate,
        },
      ),
    ]);
    assert.deepEqual(
      concurrentPeriods.map((result) => result.status).sort(),
      [200, 409],
    );
    const currentPilotProtocol = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol',
      'organization-1',
    );
    assert.equal(currentPilotProtocol.payload.data.revision, 1);
    const decisionBody = {
      expectedRevision: 1,
      decision: 'GO',
      decidedBy: 'Isolated Manager',
      assessment: {
        status: 'GO',
        reasons: [],
        loadAttempts: 5,
        writeAttempts: 10,
      },
    };
    const concurrentDecisions = await Promise.all([
      request(
        quotePort,
        '/quotes/pipeline/pilot-protocol/decisions',
        'organization-1',
        'POST',
        decisionBody,
      ),
      request(
        quotePort,
        '/quotes/pipeline/pilot-protocol/decisions',
        'organization-1',
        'POST',
        decisionBody,
      ),
    ]);
    assert.deepEqual(
      concurrentDecisions.map((result) => result.status).sort(),
      [201, 409],
    );
    const storedPilotProtocol = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol',
      'organization-1',
    );
    assert.equal(storedPilotProtocol.payload.data.revision, 2);
    assert.equal(storedPilotProtocol.payload.data.decisions.length, 1);
    const managerActivation = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol/rollout-authorization/activate',
      'organization-1',
      'POST',
      {
        expectedRevision: 2,
        confirmation: 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT',
      },
    );
    assert.equal(managerActivation.status, 403);
    const concurrentActivations = await Promise.all([
      request(
        quotePort,
        '/quotes/pipeline/pilot-protocol/rollout-authorization/activate',
        'organization-1',
        'POST',
        {
          expectedRevision: 2,
          confirmation: 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT',
        },
        'ADMIN',
      ),
      request(
        quotePort,
        '/quotes/pipeline/pilot-protocol/rollout-authorization/activate',
        'organization-1',
        'POST',
        {
          expectedRevision: 2,
          confirmation: 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT',
        },
        'ADMIN',
      ),
    ]);
    assert.deepEqual(
      concurrentActivations.map((result) => result.status).sort(),
      [201, 409],
    );
    const activeAuthorization = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol',
      'organization-1',
    );
    assert.equal(activeAuthorization.payload.data.revision, 3);
    assert.equal(activeAuthorization.payload.data.rolloutAuthorization.active, true);
    const noGoDecision = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol/decisions',
      'organization-1',
      'POST',
      {
        expectedRevision: 3,
        decision: 'NO_GO',
        decidedBy: 'Isolated Manager',
        assessment: {
          status: 'NO_GO',
          reasons: ['load_duration_critical'],
          loadAttempts: 6,
          writeAttempts: 10,
        },
      },
    );
    assert.equal(noGoDecision.status, 201);
    assert.equal(noGoDecision.payload.data.rolloutAuthorization, null);
    assert.equal(
      noGoDecision.payload.data.rolloutEvents.at(-1).reason,
      'decision_recorded',
    );
    const deniedReactivation = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol/rollout-authorization/activate',
      'organization-1',
      'POST',
      {
        expectedRevision: 4,
        confirmation: 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT',
      },
      'ADMIN',
    );
    assert.equal(deniedReactivation.status, 422);
    assert.equal(
      deniedReactivation.payload.code,
      'PILOT_ROLLOUT_CURRENT_GO_REQUIRED',
    );
    const otherTenantPilotProtocol = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol',
      'organization-2',
    );
    assert.equal(otherTenantPilotProtocol.payload.data.revision, 0);
    assert.deepEqual(otherTenantPilotProtocol.payload.data.decisions, []);

    console.log('[isolated-quote-db] Testing controlled local pilot import');
    const importBody = {
      expectedServerRevision: 0,
      source: {
        schemaVersion: 1,
        revision: 3,
        createdAt: '2026-08-01T08:00:00.000Z',
        updatedAt: '2026-08-03T08:00:00.000Z',
        period: {
          startDate: pilotStartDate,
          endDate: pilotEndDate,
          revision: 1,
        },
        decisions: [
          {
            version: 1,
            protocolRevision: 2,
            periodRevision: 1,
            decidedAt: '2026-08-02T08:00:00.000Z',
            decidedBy: 'Imported Manager',
            decision: 'OBSERVE',
            assessedStatus: 'INSUFFICIENT_DATA',
            reasons: ['minimum_write_sample_missing'],
            sample: { loadAttempts: 5, writeAttempts: 2 },
          },
          {
            version: 2,
            protocolRevision: 3,
            periodRevision: 1,
            decidedAt: '2026-08-03T08:00:00.000Z',
            decidedBy: 'Imported Manager',
            decision: 'GO',
            assessedStatus: 'GO',
            reasons: [],
            sample: { loadAttempts: 7, writeAttempts: 12 },
          },
        ],
      },
    };
    const importPreview = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol/import-preview',
      'organization-2',
      'POST',
      importBody,
    );
    assert.equal(importPreview.status, 200);
    assert.equal(importPreview.payload.data.decisionCount, 2);
    assert.match(importPreview.payload.data.sourceHash, /^[a-f0-9]{64}$/);
    assert.equal(importPreview.payload.data.hashAlgorithm, 'sha256');
    const unchangedBeforeConfirmation = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol',
      'organization-2',
    );
    assert.equal(unchangedBeforeConfirmation.payload.data.revision, 0);
    const unconfirmedImport = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol/import',
      'organization-2',
      'POST',
      importBody,
    );
    assert.equal(unconfirmedImport.status, 400);
    const confirmedImport = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol/import',
      'organization-2',
      'POST',
      {
        ...importBody,
        confirmation: 'IMPORT_LOCAL_PILOT_PROTOCOL',
      },
    );
    assert.equal(confirmedImport.status, 201);
    assert.equal(confirmedImport.payload.data.revision, 3);
    assert.equal(confirmedImport.payload.data.decisions.length, 2);
    assert.equal(
      confirmedImport.payload.data.importReceipt.sourceHash,
      importPreview.payload.data.sourceHash,
    );
    assert.equal(confirmedImport.payload.data.importReceipt.sourceRevision, 3);
    assert.equal(confirmedImport.payload.data.importReceipt.sourceDecisionCount, 2);
    assert.equal(confirmedImport.payload.data.importReceipt.actorRecorded, true);
    const repeatedImport = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol/import',
      'organization-2',
      'POST',
      {
        ...importBody,
        confirmation: 'IMPORT_LOCAL_PILOT_PROTOCOL',
      },
    );
    assert.equal(repeatedImport.status, 409);
    const importedActivation = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol/rollout-authorization/activate',
      'organization-2',
      'POST',
      {
        expectedRevision: 3,
        confirmation: 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT',
      },
      'ADMIN',
    );
    assert.equal(importedActivation.status, 201);
    assert.equal(importedActivation.payload.data.rolloutAuthorization.active, true);
    const explicitRevocation = await request(
      quotePort,
      '/quotes/pipeline/pilot-protocol/rollout-authorization/revoke',
      'organization-2',
      'POST',
      {
        expectedRevision: 4,
        confirmation: 'REVOKE_PIPELINE_SERVER_ROLLOUT',
      },
      'ADMIN',
    );
    assert.equal(explicitRevocation.status, 201);
    assert.equal(explicitRevocation.payload.data.revision, 5);
    assert.equal(explicitRevocation.payload.data.rolloutAuthorization, null);
    assert.equal(
      explicitRevocation.payload.data.rolloutEvents.at(-1).reason,
      'explicit_revocation',
    );

    const tenantDenied = await request(
      quotePort,
      '/quotes/quote-2/pipeline',
      'organization-1',
    );
    assert.equal(tenantDenied.status, 404);
    const previewBody = {
      schemaVersion: 1,
      records: [
        {
          localQuoteId: 'local-quote-2',
          identifiers: ['quote-2'],
          customerId: 'customer-2',
          totalAmount: 12_500,
          validUntil: '2026-08-31',
        },
      ],
    };
    const hiddenPreview = await request(
      quotePort,
      '/quotes/pipeline/migration-preview',
      'organization-1',
      'POST',
      previewBody,
    );
    assert.equal(hiddenPreview.status, 200);
    assert.equal(hiddenPreview.payload.data.rows[0].status, 'unmatched');
    const ownerPreview = await request(
      quotePort,
      '/quotes/pipeline/migration-preview',
      'organization-2',
      'POST',
      previewBody,
    );
    assert.equal(ownerPreview.status, 200);
    assert.equal(ownerPreview.payload.data.rows[0].status, 'ready');

    if (rehearsalFixture) {
      await runRehearsal(rehearsalFixture, quotePort, databaseUrl);
    }

    const verificationClient = new Client({ connectionString: databaseUrl });
    await verificationClient.connect();
    try {
      const forecast = await verificationClient.query<{
        organizationId: string;
        count: number;
      }>(
        `SELECT "organizationId", COUNT(*)::int AS "count"
         FROM "QuotePipelineForecast"
         WHERE "quoteId" = 'quote-1'
         GROUP BY "organizationId"`,
      );
      assert.deepEqual(forecast.rows, [
        { organizationId: 'organization-1', count: 1 },
      ]);
      const capacity = await verificationClient.query<{ count: number }>(
        `SELECT COUNT(*)::int AS "count"
         FROM "QuoteCapacityDemand"
         WHERE "organizationId" = 'organization-1'`,
      );
      assert.equal(capacity.rows[0].count, 1);
      const history = await verificationClient.query<{ count: number }>(
        `SELECT COUNT(*)::int AS "count"
         FROM "QuotePipelineHistory"
         WHERE "organizationId" = 'organization-1'`,
      );
      assert.equal(history.rows[0].count, 3);
      const pilotProtocol = await verificationClient.query<{
        id: string;
        revision: number;
      }>(
        `SELECT "id", "revision"
         FROM "QuotePipelinePilotProtocol"
         WHERE "organizationId" = 'organization-1'`,
      );
      assert.equal(pilotProtocol.rows[0].revision, 4);
      const pilotDecisions = await verificationClient.query<{ count: number }>(
        `SELECT COUNT(*)::int AS "count"
         FROM "QuotePipelinePilotDecisionRecord"
         WHERE "organizationId" = 'organization-1'`,
      );
      assert.equal(pilotDecisions.rows[0].count, 2);
      const importedProtocol = await verificationClient.query<{
        id: string;
        revision: number;
        importedAt: Date | null;
      }>(
        `SELECT "id", "revision", "importedAt"
         FROM "QuotePipelinePilotProtocol"
         WHERE "organizationId" = 'organization-2'`,
      );
      assert.equal(importedProtocol.rows[0].revision, 5);
      assert.notEqual(importedProtocol.rows[0].importedAt, null);
      const importedDecisions = await verificationClient.query<{ count: number }>(
        `SELECT COUNT(*)::int AS "count"
         FROM "QuotePipelinePilotDecisionRecord"
         WHERE "organizationId" = 'organization-2'`,
      );
      assert.equal(importedDecisions.rows[0].count, 2);
      const importReceipts = await verificationClient.query<{
        protocolId: string;
        sourceHash: string;
        importedByUserId: string | null;
        count: number;
      }>(
        `SELECT "protocolId", "sourceHash", "importedByUserId", COUNT(*)::int AS "count"
         FROM "QuotePipelinePilotImportReceipt"
         WHERE "organizationId" = 'organization-2'
         GROUP BY "protocolId", "sourceHash", "importedByUserId"`,
      );
      assert.equal(importReceipts.rows.length, 1);
      assert.equal(importReceipts.rows[0].count, 1);
      assert.match(importReceipts.rows[0].sourceHash, /^[a-f0-9]{64}$/);
      assert.notEqual(importReceipts.rows[0].importedByUserId, null);
      const rolloutEvents = await verificationClient.query<{
        organizationId: string;
        count: number;
      }>(
        `SELECT "organizationId", COUNT(*)::int AS "count"
         FROM "QuotePipelinePilotRolloutEvent"
         GROUP BY "organizationId"
         ORDER BY "organizationId"`,
      );
      assert.deepEqual(rolloutEvents.rows, [
        { organizationId: 'organization-1', count: 2 },
        { organizationId: 'organization-2', count: 2 },
      ]);
      await expectDatabaseError(
        verificationClient.query(
          `INSERT INTO "QuotePipelinePilotDecisionRecord"
             ("id", "protocolId", "organizationId", "version", "protocolRevision",
              "periodRevision", "decidedBy", "decision", "assessedStatus", "reasons",
              "loadAttempts", "writeAttempts")
           VALUES ('cross-tenant-pilot', $1, 'organization-2', 99, 99, 1,
             'Invalid', 'GO', 'GO', '[]'::jsonb, 5, 10)`,
          [pilotProtocol.rows[0].id],
        ),
        '23503',
        'QuotePipelinePilotDecisionRecord_organizationId_protocolId_fkey',
      );
      await expectDatabaseError(
        verificationClient.query(
          `INSERT INTO "QuotePipelinePilotImportReceipt"
             ("id", "protocolId", "organizationId", "sourceHash",
              "sourceSchemaVersion", "sourceRevision", "sourcePeriodRevision",
              "sourceDecisionCount")
           VALUES ('invalid-hash-receipt', $1, 'organization-1', 'invalid', 1, 2, 1, 1)`,
          [pilotProtocol.rows[0].id],
        ),
        '23514',
        'QuotePipelinePilotImportReceipt_sourceHash_check',
      );
      await expectDatabaseError(
        verificationClient.query(
          `INSERT INTO "QuotePipelinePilotRolloutEvent"
             ("id", "protocolId", "organizationId", "version",
              "protocolRevision", "action", "reason")
           VALUES ('cross-tenant-rollout', $1, 'organization-1', 99, 99,
             'REVOKED', 'EXPLICIT_REVOCATION')`,
          [importedProtocol.rows[0].id],
        ),
        '23503',
        'QuotePipelinePilotRolloutEvent_organizationId_protocolId_fkey',
      );
      await verificationClient.query('BEGIN');
      await verificationClient.query(
        `DELETE FROM "QuotePipelinePilotImportReceipt"
         WHERE "organizationId" = 'organization-2'`,
      );
      await expectDatabaseError(
        verificationClient.query(
          `INSERT INTO "QuotePipelinePilotImportReceipt"
             ("id", "protocolId", "organizationId", "sourceHash",
              "sourceSchemaVersion", "sourceRevision", "sourcePeriodRevision",
              "sourceDecisionCount")
           VALUES ('cross-tenant-receipt', $1, 'organization-1', $2, 1, 3, 1, 2)`,
          [importedProtocol.rows[0].id, '0'.repeat(64)],
        ),
        '23503',
        'QuotePipelinePilotImportReceipt_organizationId_protocolId_fkey',
      );
      await verificationClient.query('ROLLBACK');
      const outbox = await verificationClient.query<{ count: number }>(
        `SELECT COUNT(*)::int AS "count"
         FROM "event_outbox"`,
      );
      assert.equal(
        outbox.rows[0].count,
        9 +
          (rehearsalFixture
            ? rehearsalFixture.sourceRecordCount + 1
            : 0),
      );
    } finally {
      await verificationClient.end();
    }

    console.log(
      '[isolated-quote-db] OK: fresh migrations, built service startup, tenant constraints, previews and concurrent revisions verified.',
    );
  } catch (error) {
    if (quoteOutput) {
      await import('node:fs/promises').then(({ writeFile }) =>
        writeFile(quoteLog, quoteOutput, 'utf8'),
      );
    }
    const postgresOutput = existsSync(postgresLog)
      ? await readFile(postgresLog, 'utf8')
      : '';
    throw new Error(
      [
        error instanceof Error ? error.message : String(error),
        quoteOutput,
        postgresOutput,
      ]
        .filter(Boolean)
        .join('\n'),
    );
  } finally {
    if (quoteService && quoteService.exitCode === null) {
      quoteService.kill('SIGKILL');
      await new Promise<void>((resolveExit) => {
        const timeout = setTimeout(resolveExit, 5_000);
        quoteService!.once('exit', () => {
          clearTimeout(timeout);
          resolveExit();
        });
      });
    }
    if (!externalDatabaseUrl && existsSync(join(dataDirectory, 'postmaster.pid'))) {
      run(executable(postgresBin, 'pg_ctl'), [
        '-D',
        dataDirectory,
        '-m',
        'immediate',
        '-w',
        'stop',
      ], process.env, false);
    }
    const safeTemporaryRoot = `${resolve(tmpdir())}${sep}`;
    const resolvedTemporaryDirectory = resolve(temporaryDirectory);
    if (
      resolvedTemporaryDirectory.startsWith(safeTemporaryRoot) &&
      basename(resolvedTemporaryDirectory).startsWith(TEMP_PREFIX)
    ) {
      await rm(resolvedTemporaryDirectory, {
        recursive: true,
        force: true,
        maxRetries: 20,
        retryDelay: 250,
      });
      console.log('[isolated-quote-db] Temporary cluster removed');
    } else {
      throw new Error(
        `Refusing to remove unexpected temporary path: ${resolvedTemporaryDirectory}`,
      );
    }
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
