ALTER TABLE "SupplierInvoice"
  ADD COLUMN "taxTreatment" "InvoiceTaxTreatment" NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN "taxNote" TEXT,
  ADD COLUMN "taxEvidence" TEXT,
  ADD COLUMN "taxConfirmedAt" TIMESTAMP(3),
  ADD COLUMN "taxConfirmedBy" TEXT;

ALTER TABLE "SupplierInvoice"
  ADD CONSTRAINT "SupplierInvoice_reverse_charge_evidence_check"
  CHECK (
    ("taxTreatment" = 'STANDARD' AND "taxConfirmedAt" IS NULL AND "taxConfirmedBy" IS NULL)
    OR
    ("taxTreatment" = 'REVERSE_CHARGE_13B'
      AND "taxRate" = 0
      AND length(trim(COALESCE("taxEvidence", ''))) >= 3
      AND "taxConfirmedAt" IS NOT NULL
      AND length(trim(COALESCE("taxConfirmedBy", ''))) > 0)
  );
