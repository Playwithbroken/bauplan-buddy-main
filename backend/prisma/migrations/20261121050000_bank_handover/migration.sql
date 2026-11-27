BEGIN;

CREATE TYPE "AccountingHandoverKind" AS ENUM ('INVOICES', 'BANK');
ALTER TABLE "InvoiceHandover" ADD COLUMN "kind" "AccountingHandoverKind" NOT NULL DEFAULT 'INVOICES';

ALTER TABLE "InvoiceHandover" DROP CONSTRAINT "InvoiceHandover_baseline_fkey";
ALTER TABLE "InvoiceHandover" DROP CONSTRAINT "InvoiceHandover_scope_id_key";
ALTER TABLE "InvoiceHandover" ADD CONSTRAINT "InvoiceHandover_scope_id_key" UNIQUE ("organizationId", "kind", "period", "id");
ALTER TABLE "InvoiceHandover" ADD CONSTRAINT "InvoiceHandover_baseline_fkey" FOREIGN KEY ("organizationId", "kind", "period", "previousId")
  REFERENCES "InvoiceHandover" ("organizationId", "kind", "period", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

DROP INDEX "InvoiceHandover_one_prepared";
DROP INDEX "InvoiceHandover_confirmed_revision";
DROP INDEX "InvoiceHandover_scope_status_revision_idx";
CREATE UNIQUE INDEX "InvoiceHandover_one_prepared" ON "InvoiceHandover" ("organizationId", "kind", "period") WHERE "status" = 'PREPARED';
CREATE UNIQUE INDEX "InvoiceHandover_confirmed_revision" ON "InvoiceHandover" ("organizationId", "kind", "period", "revision") WHERE "status" = 'CONFIRMED';
CREATE INDEX "InvoiceHandover_scope_status_revision_idx" ON "InvoiceHandover" ("organizationId", "kind", "period", "status", "revision");

COMMIT;
