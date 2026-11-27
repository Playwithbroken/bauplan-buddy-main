-- Separate authorization for server-side procurement mutations.
-- Read rollout can be piloted without enabling writes.
ALTER TABLE "ProcurementImportReceipt"
  ADD COLUMN "writeRevision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "writeAuthorizedAt" TIMESTAMP(3),
  ADD COLUMN "writeAuthorizedBy" TEXT,
  ADD COLUMN "writeRevokedAt" TIMESTAMP(3),
  ADD COLUMN "writeRevokedBy" TEXT;

ALTER TABLE "ProcurementImportReceipt"
  ADD CONSTRAINT "ProcurementImportReceipt_writeRevision_check"
  CHECK ("writeRevision" >= 0);

ALTER TABLE "ProcurementImportReceipt"
  ADD CONSTRAINT "ProcurementImportReceipt_writeAuthorization_pair_check"
  CHECK (
    ("writeAuthorizedAt" IS NULL AND "writeAuthorizedBy" IS NULL)
    OR ("writeAuthorizedAt" IS NOT NULL AND "writeAuthorizedBy" IS NOT NULL)
  );

ALTER TABLE "ProcurementImportReceipt"
  ADD CONSTRAINT "ProcurementImportReceipt_writeRevocation_pair_check"
  CHECK (
    ("writeRevokedAt" IS NULL AND "writeRevokedBy" IS NULL)
    OR ("writeRevokedAt" IS NOT NULL AND "writeRevokedBy" IS NOT NULL)
  );
