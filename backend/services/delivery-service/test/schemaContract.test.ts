import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const schema = readFileSync(resolve(__dirname, '../../../prisma/schema.prisma'), 'utf8');
const migration = readFileSync(resolve(__dirname, '../../../prisma/migrations/20260907030000_delivery_note_governance/migration.sql'), 'utf8');
const acceptanceMigration = readFileSync(resolve(__dirname, '../../../prisma/migrations/20260908010000_delivery_acceptance_outcome/migration.sql'), 'utf8');
const reservationMigration = readFileSync(resolve(__dirname, '../../../prisma/migrations/20260908020000_delivery_reservation_resolution/migration.sql'), 'utf8');
const itemAcceptanceMigration = readFileSync(resolve(__dirname, '../../../prisma/migrations/20260908030000_delivery_item_acceptance/migration.sql'), 'utf8');
test('delivery notes are tenant-scoped, revisioned and auditable', () => {
  assert.match(schema, /project\s+Project\s+@relation\(fields: \[organizationId, projectId\]/);
  assert.match(schema, /version\s+Int\s+@default\(1\)/);
  assert.match(schema, /ACCEPTED/);
  assert.match(schema, /acceptanceOutcome\s+DeliveryAcceptanceOutcome\?/);
  assert.match(migration, /DeliveryNote_organizationId_projectId_fkey/);
  assert.match(migration, /DeliveryNote_organizationId_number_key/);
  assert.match(acceptanceMigration, /ACCEPTED_WITH_RESERVATION/);
  assert.match(acceptanceMigration, /ADD COLUMN "acceptanceOutcome"/);
  assert.match(reservationMigration, /ADD COLUMN "reservationResolvedAt"/);
  assert.match(reservationMigration, /ADD COLUMN "reservationResolutionNote"/);
  assert.match(itemAcceptanceMigration, /ADD COLUMN "acceptedQuantity"/);
  assert.match(itemAcceptanceMigration, /ADD COLUMN "acceptanceNote"/);
  assert.doesNotMatch(migration, /DELETE FROM/);
});
