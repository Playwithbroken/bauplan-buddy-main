-- Explicit, reversible authorization for switching clients to server-backed procurement.
-- Revocation never deletes imported business records; the local workspace remains available.
ALTER TABLE "ProcurementImportReceipt"
  ADD COLUMN "rolloutRevision" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "rolloutAuthorizedAt" TIMESTAMP(3),
  ADD COLUMN "rolloutAuthorizedBy" TEXT,
  ADD COLUMN "rolloutRevokedAt" TIMESTAMP(3),
  ADD COLUMN "rolloutRevokedBy" TEXT;

ALTER TABLE "ProcurementImportReceipt"
  ADD CONSTRAINT "ProcurementImportReceipt_rolloutRevision_check"
  CHECK ("rolloutRevision" >= 0);

ALTER TABLE "ProcurementImportReceipt"
  ADD CONSTRAINT "ProcurementImportReceipt_rolloutAuthorization_pair_check"
  CHECK (
    ("rolloutAuthorizedAt" IS NULL AND "rolloutAuthorizedBy" IS NULL)
    OR ("rolloutAuthorizedAt" IS NOT NULL AND "rolloutAuthorizedBy" IS NOT NULL)
  );

ALTER TABLE "ProcurementImportReceipt"
  ADD CONSTRAINT "ProcurementImportReceipt_rolloutRevocation_pair_check"
  CHECK (
    ("rolloutRevokedAt" IS NULL AND "rolloutRevokedBy" IS NULL)
    OR ("rolloutRevokedAt" IS NOT NULL AND "rolloutRevokedBy" IS NOT NULL)
  );

ALTER TABLE "ProcurementImportReceipt"
  ADD CONSTRAINT "ProcurementImportReceipt_rolloutRevocation_requires_authorization_check"
  CHECK ("rolloutRevokedAt" IS NULL OR "rolloutAuthorizedAt" IS NOT NULL);
