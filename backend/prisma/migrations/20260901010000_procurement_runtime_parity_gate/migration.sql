-- Preserve the exact source timestamp used by the canonical import hash.
-- It allows clients to reconstruct and re-verify the local source after restart.
ALTER TABLE "ProcurementImportReceipt"
  ADD COLUMN "sourceExportedAt" TIMESTAMP(3);
