BEGIN;

CREATE TYPE "InvoiceHandoverStatus" AS ENUM ('PREPARED', 'CONFIRMED', 'DISCARDED');
CREATE TABLE "InvoiceHandover" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "period" TEXT NOT NULL CHECK ("period" ~ '^[2-9][0-9]{3}(-(0[1-9]|1[0-2]))?$'),
  "revision" INTEGER NOT NULL CHECK ("revision" > 0),
  "previousId" TEXT,
  "status" "InvoiceHandoverStatus" NOT NULL DEFAULT 'PREPARED',
  "preparedBy" TEXT NOT NULL,
  "preparedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finishedBy" TEXT,
  "finishedAt" TIMESTAMP(3),
  "addedCount" INTEGER NOT NULL CHECK ("addedCount" BETWEEN 0 AND 5000),
  "changedCount" INTEGER NOT NULL CHECK ("changedCount" BETWEEN 0 AND 5000),
  "removedCount" INTEGER NOT NULL CHECK ("removedCount" BETWEEN 0 AND 5000),
  "snapshot" JSONB,
  "exportText" TEXT,
  "exportSha256" TEXT,
  CONSTRAINT "InvoiceHandover_scope_id_key" UNIQUE ("organizationId", "period", "id"),
  CONSTRAINT "InvoiceHandover_baseline_fkey" FOREIGN KEY ("organizationId", "period", "previousId")
    REFERENCES "InvoiceHandover" ("organizationId", "period", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK (("revision" = 1) = ("previousId" IS NULL)),
  CHECK (("status" = 'PREPARED' AND "finishedBy" IS NULL AND "finishedAt" IS NULL)
    OR ("status" <> 'PREPARED' AND "finishedBy" IS NOT NULL AND "finishedAt" IS NOT NULL)),
  CHECK (("status" = 'DISCARDED' AND "snapshot" IS NULL AND "exportText" IS NULL AND "exportSha256" IS NULL)
    OR ("status" <> 'DISCARDED' AND "snapshot" IS NOT NULL AND "exportText" IS NOT NULL
      AND "exportSha256" IS NOT NULL AND "exportSha256" ~ '^[0-9a-f]{64}$'))
);

CREATE UNIQUE INDEX "InvoiceHandover_one_prepared" ON "InvoiceHandover" ("organizationId", "period") WHERE "status" = 'PREPARED';
CREATE UNIQUE INDEX "InvoiceHandover_confirmed_revision" ON "InvoiceHandover" ("organizationId", "period", "revision") WHERE "status" = 'CONFIRMED';
CREATE INDEX "InvoiceHandover_scope_status_revision_idx" ON "InvoiceHandover" ("organizationId", "period", "status", "revision");

COMMIT;
