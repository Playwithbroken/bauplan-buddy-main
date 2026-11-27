-- Evidence inbox only: no invoice or payment mutation is performed by this migration.
CREATE TABLE "BankStatementImport" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "accountIban" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "sourceCsv" TEXT NOT NULL,
  "sourceSha256" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "rowCount" INTEGER NOT NULL,
  "newCount" INTEGER NOT NULL,
  "duplicateCount" INTEGER NOT NULL,
  "importedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BankStatementImport_counts_check" CHECK ("rowCount" BETWEEN 1 AND 500 AND "newCount" >= 0 AND "duplicateCount" >= 0 AND "newCount" + "duplicateCount" = "rowCount"),
  CONSTRAINT "BankStatementImport_source_check" CHECK (octet_length("sourceCsv") BETWEEN 1 AND 262144 AND "sourceSha256" ~ '^[a-f0-9]{64}$' AND "requestHash" ~ '^[a-f0-9]{64}$' AND "accountIban" ~ '^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$'),
  CONSTRAINT "BankStatementImport_org_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT,
  CONSTRAINT "BankStatementImport_actor_fkey" FOREIGN KEY ("organizationId", "importedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "BankStatementImport_organizationId_id_key" ON "BankStatementImport"("organizationId", "id");
CREATE UNIQUE INDEX "BankStatementImport_organizationId_accountIban_sourceSha256_key" ON "BankStatementImport"("organizationId", "accountIban", "sourceSha256");
CREATE UNIQUE INDEX "BankStatementImport_organizationId_idempotencyKey_key" ON "BankStatementImport"("organizationId", "idempotencyKey");
CREATE INDEX "BankStatementImport_organizationId_createdAt_id_idx" ON "BankStatementImport"("organizationId", "createdAt", "id");
CREATE TABLE "BankStatementEntry" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "accountIban" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "bookingDate" DATE NOT NULL,
  "name" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "currency" TEXT NOT NULL,
  "contentSha256" TEXT NOT NULL,
  "firstImportId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BankStatementEntry_amount_check" CHECK ("amount" <> 0 AND "currency" = 'EUR'),
  CONSTRAINT "BankStatementEntry_hash_check" CHECK ("contentSha256" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "BankStatementEntry_org_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT,
  CONSTRAINT "BankStatementEntry_import_fkey" FOREIGN KEY ("organizationId", "firstImportId") REFERENCES "BankStatementImport"("organizationId", "id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "BankStatementEntry_organizationId_id_key" ON "BankStatementEntry"("organizationId", "id");
CREATE UNIQUE INDEX "BankStatementEntry_organizationId_accountIban_bookingId_key" ON "BankStatementEntry"("organizationId", "accountIban", "bookingId");
CREATE TABLE "BankStatementImportRow" (
  "organizationId" TEXT NOT NULL,
  "importId" TEXT NOT NULL,
  "rowNumber" INTEGER NOT NULL CHECK ("rowNumber" BETWEEN 1 AND 500),
  "entryId" TEXT NOT NULL,
  "duplicate" BOOLEAN NOT NULL,
  PRIMARY KEY ("importId", "rowNumber"),
  CONSTRAINT "BankStatementImportRow_import_fkey" FOREIGN KEY ("organizationId", "importId") REFERENCES "BankStatementImport"("organizationId", "id") ON DELETE RESTRICT,
  CONSTRAINT "BankStatementImportRow_entry_fkey" FOREIGN KEY ("organizationId", "entryId") REFERENCES "BankStatementEntry"("organizationId", "id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "BankStatementImportRow_importId_entryId_key" ON "BankStatementImportRow"("importId", "entryId");
CREATE FUNCTION "bank_statement_immutable"() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'bank_statement_import_is_immutable'; END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "BankStatementImport_immutable" BEFORE UPDATE OR DELETE ON "BankStatementImport" FOR EACH ROW EXECUTE FUNCTION "bank_statement_immutable"();
CREATE TRIGGER "BankStatementEntry_immutable" BEFORE UPDATE OR DELETE ON "BankStatementEntry" FOR EACH ROW EXECUTE FUNCTION "bank_statement_immutable"();
CREATE TRIGGER "BankStatementImportRow_immutable" BEFORE UPDATE OR DELETE ON "BankStatementImportRow" FOR EACH ROW EXECUTE FUNCTION "bank_statement_immutable"();
CREATE FUNCTION "bank_statement_import_guard"() RETURNS trigger AS $$
BEGIN
  PERFORM 1 FROM "Organization" WHERE "id" = NEW."organizationId" FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE "id" = NEW."importedBy" AND "organizationId" = NEW."organizationId" AND "status" = 'ACTIVE' AND "role" IN ('ADMIN', 'MANAGER')) THEN
    RAISE EXCEPTION 'bank_statement_actor_invalid';
  END IF;
  IF (SELECT COUNT(*) FROM "BankStatementImport" WHERE "organizationId" = NEW."organizationId") >= 1000 THEN RAISE EXCEPTION 'bank_statement_import_limit'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "BankStatementImport_insert_guard" BEFORE INSERT ON "BankStatementImport" FOR EACH ROW EXECUTE FUNCTION "bank_statement_import_guard"();
CREATE FUNCTION "bank_statement_entry_guard"() RETURNS trigger AS $$
BEGIN
  PERFORM 1 FROM "Organization" WHERE "id" = NEW."organizationId" FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM "BankStatementImport" WHERE "id" = NEW."firstImportId" AND "organizationId" = NEW."organizationId" AND "accountIban" = NEW."accountIban")
    OR NEW."bookingDate" < DATE '1900-01-01' OR NEW."bookingDate" > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Berlin')::date THEN RAISE EXCEPTION 'bank_statement_entry_invalid'; END IF;
  IF (SELECT COUNT(*) FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId") >= 5000 THEN RAISE EXCEPTION 'bank_statement_entry_limit'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "BankStatementEntry_insert_guard" BEFORE INSERT ON "BankStatementEntry" FOR EACH ROW EXECUTE FUNCTION "bank_statement_entry_guard"();
CREATE FUNCTION "bank_statement_row_guard"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "BankStatementImport" i JOIN "BankStatementEntry" e ON e."id" = NEW."entryId" AND e."organizationId" = i."organizationId" AND e."accountIban" = i."accountIban"
    WHERE i."id" = NEW."importId" AND i."organizationId" = NEW."organizationId" AND NEW."rowNumber" <= i."rowCount" AND NEW."duplicate" = (e."firstImportId" <> i."id")) THEN RAISE EXCEPTION 'bank_statement_row_invalid'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "BankStatementImportRow_insert_guard" BEFORE INSERT ON "BankStatementImportRow" FOR EACH ROW EXECUTE FUNCTION "bank_statement_row_guard"();
CREATE FUNCTION "bank_statement_complete_guard"() RETURNS trigger AS $$
DECLARE entries INTEGER; duplicates INTEGER;
BEGIN
  SELECT COUNT(*), COUNT(*) FILTER (WHERE "duplicate") INTO entries, duplicates FROM "BankStatementImportRow" WHERE "importId" = NEW."id" AND "organizationId" = NEW."organizationId";
  IF entries <> NEW."rowCount" OR duplicates <> NEW."duplicateCount" THEN RAISE EXCEPTION 'bank_statement_import_incomplete'; END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "BankStatementImport_complete" AFTER INSERT ON "BankStatementImport" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "bank_statement_complete_guard"();
CREATE FUNCTION "bank_statement_entry_complete_guard"() RETURNS trigger AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "BankStatementImportRow" WHERE "organizationId" = NEW."organizationId" AND "importId" = NEW."firstImportId" AND "entryId" = NEW."id" AND NOT "duplicate") THEN RAISE EXCEPTION 'bank_statement_entry_without_source_row'; END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "BankStatementEntry_complete" AFTER INSERT ON "BankStatementEntry" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "bank_statement_entry_complete_guard"();
