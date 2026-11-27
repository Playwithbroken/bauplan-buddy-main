BEGIN;

ALTER TABLE "BankStatementImport" ADD COLUMN "sourceFormat" TEXT NOT NULL DEFAULT 'CSV';
ALTER TABLE "BankStatementImport" ADD CONSTRAINT "BankStatementImport_format_check" CHECK (
  "sourceFormat" = 'CSV' OR ("sourceFormat" = 'CAMT_053' AND "fileName" ~* '\.(xml|camt|camt053)$' AND "profileId" IS NULL AND "profileSha256" IS NULL)
);

COMMIT;
