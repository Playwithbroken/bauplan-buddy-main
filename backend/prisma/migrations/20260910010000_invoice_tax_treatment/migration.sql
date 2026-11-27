CREATE TYPE "InvoiceTaxTreatment" AS ENUM ('STANDARD', 'REVERSE_CHARGE_13B');

ALTER TABLE "Invoice"
  ADD COLUMN "taxTreatment" "InvoiceTaxTreatment" NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN "taxNote" TEXT,
  ADD COLUMN "taxEvidence" TEXT,
  ADD COLUMN "taxConfirmedAt" TIMESTAMP(3),
  ADD COLUMN "taxConfirmedBy" TEXT;
