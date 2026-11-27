import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import process from 'node:process';
import { Client } from 'pg';
import { assertGoodsReceiptBatchUpgradeReady, GOODS_RECEIPT_BATCH_MIGRATION } from './goods-receipt-batch-preflight';
import {
  BASELINE_MIGRATION,
  missingObjects,
  parseBaselineObjects,
  readDatabaseSchema,
  readMigrationMode,
  readMigrationOperation,
  requireReconciliationApproval,
} from './migration-preflight-core';

interface MigrationRow {
  migration_name: string;
  finished_at: Date | null;
  rolled_back_at: Date | null;
}

interface DuplicateProjectPair {
  organizationId: string;
  quoteId: string;
  count: number;
  projectIds: string[];
}

function fail(message: string): never {
  throw new Error(`[migration-preflight] BLOCKED: ${message}`);
}

async function main(): Promise<void> {
  const operation = readMigrationOperation(process.argv[2]);
  const mode = readMigrationMode(process.env.MIGRATION_BASELINE_MODE);
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error(
      'DATABASE_URL is required for the production migration preflight.',
    );
  }
  if (operation === 'reconcile-baseline' && mode !== 'reconcile-existing') {
    throw new Error(
      'Baseline reconciliation is only allowed with MIGRATION_BASELINE_MODE=reconcile-existing.',
    );
  }

  const schema = readDatabaseSchema(databaseUrl);
  const baselinePath = resolve(
    process.cwd(),
    'prisma',
    'migrations',
    BASELINE_MIGRATION,
    'migration.sql',
  );
  const baseline = parseBaselineObjects(await readFile(baselinePath, 'utf8'));
  const client = new Client({ connectionString: databaseUrl });

  async function readMigration(
    migrationName: string,
    migrationTableExists: boolean,
  ): Promise<MigrationRow | null> {
    if (!migrationTableExists) {
      return null;
    }

    const result = await client.query<MigrationRow>(
      `SELECT "migration_name", "finished_at", "rolled_back_at"
       FROM "${schema}"."_prisma_migrations"
       WHERE "migration_name" = $1
       ORDER BY "started_at" DESC
       LIMIT 1`,
      [migrationName],
    );
    return result.rows[0] || null;
  }

  async function checkDuplicateProjects(): Promise<void> {
    const result = await client.query<DuplicateProjectPair>(
      `SELECT
         "organizationId",
         "quoteId",
         COUNT(*)::int AS "count",
         ARRAY_AGG("id" ORDER BY "createdAt", "id") AS "projectIds"
       FROM "${schema}"."Project"
       WHERE "quoteId" IS NOT NULL
       GROUP BY "organizationId", "quoteId"
       HAVING COUNT(*) > 1
       ORDER BY COUNT(*) DESC
       LIMIT 20`,
    );

    if (result.rows.length > 0) {
      const sample = result.rows
        .map(
          (row) =>
            `${row.organizationId}/${row.quoteId}: ${row.count} projects (${row.projectIds.join(', ')})`,
        )
        .join('\n');
      fail(
        `duplicate (organizationId, quoteId) project assignments must be resolved through a reviewed business decision:\n${sample}`,
      );
    }
  }

  try {
    await client.connect();

    const tablesResult = await client.query<{ table_name: string }>(
      `SELECT "table_name"
       FROM "information_schema"."tables"
       WHERE "table_schema" = $1
         AND "table_type" = 'BASE TABLE'`,
      [schema],
    );
    const tables = new Set(tablesResult.rows.map((row) => row.table_name));
    const migrationTableExists = tables.has('_prisma_migrations');
    const baselineMigration = await readMigration(
      BASELINE_MIGRATION,
      migrationTableExists,
    );
    const baselineApplied =
      baselineMigration?.finished_at != null &&
      baselineMigration.rolled_back_at == null;

    if (mode === 'fresh') {
      const applicationTables = [...tables].filter(
        (table) => table !== '_prisma_migrations',
      );
      if (applicationTables.length > 0 || baselineMigration) {
        fail(
          `fresh mode requires an empty schema. Schema "${schema}" already contains application tables or migration history.`,
        );
      }
      if (operation !== 'deploy') {
        fail('fresh mode only supports deployment, not reconciliation.');
      }

      console.log(
        `[migration-preflight] OK: schema "${schema}" is empty and ready for a fresh baseline deployment.`,
      );
      return;
    }

    requireReconciliationApproval(process.env);
    const enumResult = await client.query<{ typname: string }>(
      `SELECT "t"."typname"
       FROM "pg_catalog"."pg_type" AS "t"
       INNER JOIN "pg_catalog"."pg_namespace" AS "n"
         ON "n"."oid" = "t"."typnamespace"
       WHERE "n"."nspname" = $1
         AND "t"."typtype" = 'e'`,
      [schema],
    );
    const missingTables = missingObjects(baseline.tables, tables);
    const missingEnums = missingObjects(
      baseline.enums,
      enumResult.rows.map((row) => row.typname),
    );

    if (missingTables.length > 0 || missingEnums.length > 0) {
      fail(
        `the existing schema is not structurally complete enough to reconcile. Missing tables: ${missingTables.join(', ') || 'none'}. Missing enums: ${missingEnums.join(', ') || 'none'}.`,
      );
    }

    await checkDuplicateProjects();

    if (operation === 'reconcile-baseline') {
      if (baselineApplied) {
        fail(
          `${BASELINE_MIGRATION} is already recorded as applied. Do not reconcile it again; run the deploy command.`,
        );
      }
      if (baselineMigration) {
        fail(
          `${BASELINE_MIGRATION} already has an incomplete or rolled-back migration record. Resolve that state manually before reconciliation.`,
        );
      }

      console.log(
        '[migration-preflight] OK: required baseline objects, unique project assignments, and verified backup reference are confirmed.',
      );
      return;
    }

    if (!baselineApplied) {
      fail(
        `${BASELINE_MIGRATION} is not recorded as successfully applied. Run prisma:migrate:reconcile:baseline first.`,
      );
    }

    const batchMigration = await readMigration(GOODS_RECEIPT_BATCH_MIGRATION, migrationTableExists);
    if (batchMigration && (!batchMigration.finished_at || batchMigration.rolled_back_at)) {
      fail('goods receipt batch migration has an incomplete or rolled-back history entry; inspect it before deploying again.');
    }
    if (!batchMigration) await assertGoodsReceiptBatchUpgradeReady(client, schema);

    console.log(
      '[migration-preflight] OK: reconciled schema, verified backup reference, applied baseline, and unique project assignments confirmed.',
    );
  } finally {
    await client.end().catch(() => undefined);
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
