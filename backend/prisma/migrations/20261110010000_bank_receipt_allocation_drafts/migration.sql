BEGIN;
CREATE TABLE "BankReceiptAllocationDraft" (
  "organizationId" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL CHECK ("revision" >= 1),
  "sourceSha256" TEXT NOT NULL CHECK ("sourceSha256" ~ '^[a-f0-9]{64}$'),
  "reviewFingerprint" TEXT NOT NULL CHECK ("reviewFingerprint" ~ '^[a-f0-9]{64}$'),
  "allocations" JSONB NOT NULL CHECK (CASE WHEN jsonb_typeof("allocations") = 'array' THEN jsonb_array_length("allocations") BETWEEN 1 AND 20 ELSE FALSE END),
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  PRIMARY KEY ("organizationId", "entryId"),
  FOREIGN KEY ("organizationId", "entryId") REFERENCES "BankStatementEntry"("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY ("organizationId", "updatedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
COMMIT;
