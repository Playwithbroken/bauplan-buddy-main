# Backend Database Guide

## Prisma Setup

This is an operational reference, not a live connection or release report.
Commands in this guide run from `backend/`; environment assignment examples
inside Bash blocks use Bash syntax. Use the actual
[backend command definitions](../backend/package.json) and
[documentation index](README.md) to select the intended workflow.

- Schema location: [backend/prisma/schema.prisma](../backend/prisma/schema.prisma)
- Current migrations: [backend/prisma/migrations](../backend/prisma/migrations)
- Generated client: `backend/libs/database/src/generated`
- Wrapper: `@bauplan/database` exports `getPrismaClient()` and generated types

## Commands

```bash
# Generate Prisma client
pnpm prisma:generate

# Create / apply migrations (development)
pnpm prisma:migrate

# Apply locked migrations to a confirmed empty database (CI/release)
MIGRATION_BASELINE_MODE=fresh pnpm prisma:migrate:deploy

# Run a disposable local cluster acceptance test (requires initdb/pg_ctl)
pnpm test:quote-db:isolated

# Run the synthetic procurement import acceptance in another disposable cluster
pnpm test:procurement-db:isolated

# Inspect migration status
pnpm prisma:migrate:status

# Seed sample data
pnpm prisma:seed
```

The commands use the `DATABASE_URL` from `.env`. Ensure Postgres is running (`docker compose up -d`).

## Production Migration Runbook

`prisma:migrate:deploy` is fail-closed. It requires one explicit mode:

- `fresh`: accepts only an empty application schema.
- `reconcile-existing`: accepts only a reviewed database that predates the
  Prisma migration history.

Never use `fresh` for an existing database. Never run `prisma migrate deploy`
directly to bypass the preflight.

### Fresh Database

```bash
MIGRATION_BASELINE_MODE=fresh pnpm prisma:migrate:deploy
pnpm prisma:migrate:status
```

The preflight aborts if the target schema already contains application tables
or baseline migration history.

### Existing Database Reconciliation

This path is a one-time production operation. It does not create the 27
baseline tables. It confirms that they already exist and records the baseline
as applied.

1. Put application writes into maintenance mode.
2. Create a timestamped PostgreSQL custom-format backup.
3. Verify the backup by restoring it into an isolated database and running
   basic row-count and application smoke checks.
4. Record the immutable backup location or backup-system ID.
5. Generate and review a Prisma schema diff. The only expected pending change
   before deployment is the reviewed unique project/quote constraint.
6. Run the duplicate report below.
7. Run the tenant-integrity reports below.
8. Resolve every mismatch through an approved business-data decision.
9. Run the one-time reconciliation command.
10. Run the normal deploy command in `reconcile-existing` mode.
11. Confirm migration status and application health before ending maintenance.

Backup example:

```bash
pg_dump "$DATABASE_URL" --format=custom --file=bauplan-before-baseline.dump
pg_restore --list bauplan-before-baseline.dump
```

Schema-diff example:

```bash
pnpm exec prisma migrate diff \
  --from-url "$DATABASE_URL" \
  --to-schema-datamodel prisma/schema.prisma \
  --script
```

Duplicate report:

```sql
SELECT
  "organizationId",
  "quoteId",
  COUNT(*) AS "projectCount",
  ARRAY_AGG("id" ORDER BY "createdAt", "id") AS "projectIds"
FROM "Project"
WHERE "quoteId" IS NOT NULL
GROUP BY "organizationId", "quoteId"
HAVING COUNT(*) > 1
ORDER BY COUNT(*) DESC;
```

Do not automatically delete a duplicate. Decide which project is canonical,
move or reconcile dependent business records, and only then clear or correct
the duplicate quote assignment.

Tenant-integrity reports:

```sql
SELECT "organizationId", "number", COUNT(*)
FROM "Quote"
GROUP BY "organizationId", "number"
HAVING COUNT(*) > 1;

SELECT forecast."id", forecast."organizationId", quote."organizationId"
FROM "QuotePipelineForecast" AS forecast
JOIN "Quote" AS quote ON quote."id" = forecast."quoteId"
WHERE forecast."organizationId" <> quote."organizationId";

SELECT demand."id", demand."organizationId", forecast."organizationId"
FROM "QuoteCapacityDemand" AS demand
JOIN "QuotePipelineForecast" AS forecast ON forecast."id" = demand."forecastId"
WHERE demand."organizationId" <> forecast."organizationId";

SELECT history."id", history."organizationId", forecast."organizationId"
FROM "QuotePipelineHistory" AS history
JOIN "QuotePipelineForecast" AS forecast ON forecast."id" = history."forecastId"
WHERE history."organizationId" <> forecast."organizationId";

SELECT decision."id", decision."organizationId", protocol."organizationId"
FROM "QuotePipelinePilotDecisionRecord" AS decision
JOIN "QuotePipelinePilotProtocol" AS protocol
  ON protocol."id" = decision."protocolId"
WHERE decision."organizationId" <> protocol."organizationId";
```

After backup verification, schema review and duplicate cleanup:

```bash
export MIGRATION_BASELINE_MODE=reconcile-existing
export MIGRATION_BACKUP_CONFIRMED=verified
export MIGRATION_BACKUP_REFERENCE=backup-system-id-or-path
export MIGRATION_RECONCILIATION_APPROVED=reviewed

pnpm prisma:migrate:reconcile:baseline
pnpm prisma:migrate:deploy
pnpm prisma:migrate:status
```

The reconciliation preflight verifies all 27 baseline tables, all baseline
enum types, the backup approvals and duplicate project assignments. It then
marks only `20260724000000_baseline` as applied. The following migration also
contains a database-level duplicate guard before creating
`Project_organizationId_quoteId_key`.

### Abort Criteria

Abort without changing migration state if any of these conditions applies:

- the backup has not been restore-tested;
- the target database or schema is ambiguous;
- a baseline table or enum is absent;
- the schema diff contains an unexplained destructive or structural change;
- duplicate `(organizationId, quoteId)` project assignments remain;
- quote-number duplicates or tenant-mismatched pipeline relationships remain;
- the baseline has an incomplete or rolled-back migration record.

Restore is an operational decision made from the verified backup. The scripts
never merge, delete or rewrite business records automatically.

## Current Models & Usage

- `Quote`, `QuoteItem` – used by quote-service for conversions
- `Project` – used by project-service for project creation
- `DeliveryNote`, `DeliveryNoteItem` – delivery-service persists notes, allows revisioned corrections only while they are drafts, locks their contents after release, records accepted and disputed quantities per line, and tracks documented resolution of open reservations
- `Invoice`, `InvoiceItem` – invoice-service creates invoices and lists per project
- `EventOutbox` – feeds messaging outbox worker (see [messaging guide](backend-messaging.md))
- `QuotePipelinePilotProtocol`, `QuotePipelinePilotDecisionRecord` – tenant-scoped pilot period and append-only governance decisions with atomic integer revisions; controlled legacy imports additionally record import time and authenticated actor
- `QuotePipelinePilotImportReceipt` – one tenant-scoped receipt per controlled pilot import, retaining canonical source SHA-256, source revisions and counters, import time and authenticated actor
- `QuotePipelinePilotRolloutEvent` – append-only tenant-scoped activation and revocation history bound to protocol, decision and period revisions

Delivery and invoice services were migrated from in-memory stores to Prisma repositories; all core workflow entities now persist to Postgres. The seed script creates an approved quote, linked project, delivery note, and draft invoice to explore the workflow quickly.
