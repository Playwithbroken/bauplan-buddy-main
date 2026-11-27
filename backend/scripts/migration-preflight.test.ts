import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  missingObjects,
  parseBaselineObjects,
  readDatabaseSchema,
  readMigrationMode,
  requireReconciliationApproval,
  validateExternalTestDatabaseUrl,
} from './migration-preflight-core';

test('requires an explicit migration mode', () => {
  assert.throws(() => readMigrationMode(undefined), /must be explicitly set/);
  assert.equal(readMigrationMode('fresh'), 'fresh');
  assert.equal(readMigrationMode('reconcile-existing'), 'reconcile-existing');
});

test('parses and validates the baseline object count', () => {
  const tables = Array.from(
    { length: 27 },
    (_, index) => `CREATE TABLE "Table${index}" (\n);`,
  ).join('\n');
  const result = parseBaselineObjects(
    `CREATE TYPE "Status" AS ENUM ('ACTIVE');\n${tables}`,
  );

  assert.equal(result.tables.length, 27);
  assert.deepEqual(result.enums, ['Status']);
  assert.throws(
    () => parseBaselineObjects('CREATE TABLE "OnlyOne" (\n);'),
    /Expected 27 tables/,
  );
});

test('accepts only a safe PostgreSQL schema name', () => {
  assert.equal(
    readDatabaseSchema('postgresql://user:pass@localhost/db?schema=tenant_1'),
    'tenant_1',
  );
  assert.equal(
    readDatabaseSchema('postgres://user:pass@localhost/db'),
    'public',
  );
  assert.throws(
    () =>
      readDatabaseSchema(
        'postgresql://user:pass@localhost/db?schema=public%22%3BDELETE',
      ),
    /invalid PostgreSQL schema/,
  );
  assert.throws(
    () => readDatabaseSchema('mysql://user:pass@localhost/db'),
    /must use PostgreSQL/,
  );
});

test('external integration tests accept only approved loopback CI databases', () => {
  const safe =
    'postgresql://postgres:postgres@127.0.0.1:5432/bauplan_ci?schema=public';
  assert.equal(validateExternalTestDatabaseUrl(safe, true), safe);
  assert.throws(
    () => validateExternalTestDatabaseUrl(safe, false),
    /ALLOW_EXTERNAL/,
  );
  assert.throws(
    () =>
      validateExternalTestDatabaseUrl(
        'postgresql://postgres@db.internal:5432/bauplan_ci',
        true,
      ),
    /loopback/,
  );
  assert.throws(
    () =>
      validateExternalTestDatabaseUrl(
        'postgresql://postgres@127.0.0.1:5432/bauplan',
        true,
      ),
    /database name/,
  );
});

test('requires verified backup and reviewed reconciliation', () => {
  assert.throws(() => requireReconciliationApproval({}), /BACKUP_CONFIRMED/);
  assert.throws(
    () =>
      requireReconciliationApproval({
        MIGRATION_BACKUP_CONFIRMED: 'verified',
      }),
    /RECONCILIATION_APPROVED/,
  );
  assert.equal(
    requireReconciliationApproval({
      MIGRATION_BACKUP_CONFIRMED: 'verified',
      MIGRATION_RECONCILIATION_APPROVED: 'reviewed',
      MIGRATION_BACKUP_REFERENCE: 'backup-2026-07-30',
    }),
    'backup-2026-07-30',
  );
});

test('reports expected objects that are absent', () => {
  assert.deepEqual(
    missingObjects(['Quote', 'Project', 'Invoice'], ['Quote', 'Invoice']),
    ['Project'],
  );
});
