export const BASELINE_MIGRATION = '20260724000000_baseline';

export type MigrationMode = 'fresh' | 'reconcile-existing';
export type MigrationOperation = 'deploy' | 'reconcile-baseline';

export interface BaselineObjects {
  tables: string[];
  enums: string[];
}

export function parseBaselineObjects(sql: string): BaselineObjects {
  const tables = Array.from(
    sql.matchAll(/^CREATE TABLE "([^"]+)"/gm),
    (match) => match[1],
  );
  const enums = Array.from(
    sql.matchAll(/^CREATE TYPE "([^"]+)" AS ENUM/gm),
    (match) => match[1],
  );

  if (tables.length !== 27) {
    throw new Error(
      `Expected 27 tables in ${BASELINE_MIGRATION}, found ${tables.length}.`,
    );
  }
  if (enums.length === 0) {
    throw new Error(`No enum types found in ${BASELINE_MIGRATION}.`);
  }

  return { tables, enums };
}

export function readMigrationMode(value: string | undefined): MigrationMode {
  if (value === 'fresh' || value === 'reconcile-existing') {
    return value;
  }

  throw new Error(
    'MIGRATION_BASELINE_MODE must be explicitly set to "fresh" or "reconcile-existing".',
  );
}

export function readMigrationOperation(
  value: string | undefined,
): MigrationOperation {
  if (value === 'deploy' || value === 'reconcile-baseline') {
    return value;
  }

  throw new Error(
    'Migration operation must be "deploy" or "reconcile-baseline".',
  );
}

export function readDatabaseSchema(databaseUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL is not a valid URL.');
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error('DATABASE_URL must use PostgreSQL.');
  }

  const schema = parsed.searchParams.get('schema') || 'public';
  if (!/^[A-Za-z_][A-Za-z0-9_$]*$/.test(schema)) {
    throw new Error('DATABASE_URL contains an invalid PostgreSQL schema name.');
  }

  return schema;
}

export function validateExternalTestDatabaseUrl(
  value: string,
  approved: boolean,
): string {
  if (!approved) {
    throw new Error(
      'QUOTE_DB_TEST_ALLOW_EXTERNAL=true is required for an external test database.',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('QUOTE_DB_TEST_DATABASE_URL is not a valid URL.');
  }
  const databaseName = parsed.pathname.replace(/^\/+/, '');
  if (
    parsed.protocol !== 'postgresql:' ||
    !['127.0.0.1', 'localhost', '::1'].includes(parsed.hostname) ||
    !/(^|[_-])(ci|test)([_-]|$)/i.test(databaseName)
  ) {
    throw new Error(
      'External quote DB tests require PostgreSQL on loopback and a database name containing ci or test.',
    );
  }
  return value;
}

export function requireReconciliationApproval(
  environment: NodeJS.ProcessEnv,
): string {
  if (environment.MIGRATION_BACKUP_CONFIRMED !== 'verified') {
    throw new Error(
      'Set MIGRATION_BACKUP_CONFIRMED=verified only after the backup was restored or otherwise verified.',
    );
  }
  if (environment.MIGRATION_RECONCILIATION_APPROVED !== 'reviewed') {
    throw new Error(
      'Set MIGRATION_RECONCILIATION_APPROVED=reviewed only after the schema reconciliation was reviewed.',
    );
  }

  const backupReference = environment.MIGRATION_BACKUP_REFERENCE?.trim();
  if (!backupReference || backupReference.length < 8) {
    throw new Error(
      'MIGRATION_BACKUP_REFERENCE must identify the verified backup (at least 8 characters).',
    );
  }

  return backupReference;
}

export function missingObjects(
  expected: string[],
  actual: Iterable<string>,
): string[] {
  const actualSet = new Set(actual);
  return expected.filter((name) => !actualSet.has(name));
}
