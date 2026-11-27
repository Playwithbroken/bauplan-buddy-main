-- Immutable mapping evidence; existing sources remain the strict six-column format.
CREATE FUNCTION "bank_csv_definition_valid"(definition JSONB) RETURNS BOOLEAN AS $$
DECLARE field TEXT; header TEXT; extra JSONB; headers TEXT[] := ARRAY[]::TEXT[];
BEGIN
  IF jsonb_typeof(definition) IS DISTINCT FROM 'object' OR (SELECT COUNT(*) FROM jsonb_object_keys(definition)) <> 4
    OR NOT definition ?& ARRAY['schemaVersion', 'separator', 'columns', 'ignoredHeaders']
    OR definition->>'schemaVersion' IS DISTINCT FROM '1' OR jsonb_typeof(definition->'schemaVersion') IS DISTINCT FROM 'number'
    OR definition->>'separator' NOT IN (';', ',', E'\t') OR jsonb_typeof(definition->'separator') IS DISTINCT FROM 'string'
    OR jsonb_typeof(definition->'columns') IS DISTINCT FROM 'object' OR jsonb_typeof(definition->'ignoredHeaders') IS DISTINCT FROM 'array' THEN RETURN FALSE; END IF;
  IF (SELECT COUNT(*) FROM jsonb_object_keys(definition->'columns')) <> 6 OR jsonb_array_length(definition->'ignoredHeaders') > 26 THEN RETURN FALSE; END IF;
  FOREACH field IN ARRAY ARRAY['bookingId', 'bookingDate', 'name', 'purpose', 'amount', 'currency'] LOOP
    IF jsonb_typeof(definition->'columns'->field) IS DISTINCT FROM 'string' THEN RETURN FALSE; END IF;
    header := definition->'columns'->>field;
    IF length(header) NOT BETWEEN 1 AND 100 OR header <> btrim(header) OR header ~ '[[:cntrl:]]' THEN RETURN FALSE; END IF;
    headers := array_append(headers, header);
  END LOOP;
  FOR extra IN SELECT value FROM jsonb_array_elements(definition->'ignoredHeaders') LOOP
    IF jsonb_typeof(extra) IS DISTINCT FROM 'string' THEN RETURN FALSE; END IF;
    header := extra #>> '{}';
    IF length(header) NOT BETWEEN 1 AND 100 OR header <> btrim(header) OR header ~ '[[:cntrl:]]' THEN RETURN FALSE; END IF;
    headers := array_append(headers, header);
  END LOOP;
  RETURN cardinality(headers) = (SELECT COUNT(DISTINCT item) FROM unnest(headers) item);
EXCEPTION WHEN OTHERS THEN RETURN FALSE;
END;
$$ LANGUAGE plpgsql IMMUTABLE;
CREATE TABLE "BankCsvProfile" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT,
  "name" TEXT NOT NULL CHECK (length("name") BETWEEN 1 AND 80 AND "name" = btrim("name")),
  "definition" JSONB NOT NULL CHECK ("bank_csv_definition_valid"("definition")),
  "definitionSha256" TEXT NOT NULL CHECK ("definitionSha256" ~ '^[a-f0-9]{64}$'),
  "idempotencyKey" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BankCsvProfile_actor_fkey" FOREIGN KEY ("organizationId", "createdBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "BankCsvProfile_organizationId_id_key" ON "BankCsvProfile"("organizationId", "id");
CREATE UNIQUE INDEX "BankCsvProfile_organizationId_name_key" ON "BankCsvProfile"("organizationId", "name");
CREATE UNIQUE INDEX "BankCsvProfile_organizationId_definitionSha256_key" ON "BankCsvProfile"("organizationId", "definitionSha256");
CREATE UNIQUE INDEX "BankCsvProfile_organizationId_idempotencyKey_key" ON "BankCsvProfile"("organizationId", "idempotencyKey");
CREATE TRIGGER "BankCsvProfile_immutable" BEFORE UPDATE OR DELETE ON "BankCsvProfile" FOR EACH ROW EXECUTE FUNCTION "bank_statement_immutable"();
CREATE FUNCTION "bank_csv_profile_insert_guard"() RETURNS trigger AS $$
BEGIN
  PERFORM 1 FROM "Organization" WHERE "id" = NEW."organizationId" FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."createdBy" AND "status" = 'ACTIVE' AND "role" IN ('ADMIN', 'MANAGER')) THEN RAISE EXCEPTION 'bank_csv_profile_actor_invalid'; END IF;
  IF (SELECT COUNT(*) FROM "BankCsvProfile" WHERE "organizationId" = NEW."organizationId") >= 50 THEN RAISE EXCEPTION 'bank_csv_profile_limit'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "BankCsvProfile_insert_guard" BEFORE INSERT ON "BankCsvProfile" FOR EACH ROW EXECUTE FUNCTION "bank_csv_profile_insert_guard"();
ALTER TABLE "BankStatementImport" ADD COLUMN "profileId" TEXT, ADD COLUMN "profileSha256" TEXT;
ALTER TABLE "BankStatementImport" ADD CONSTRAINT "BankStatementImport_profile_fkey" FOREIGN KEY ("organizationId", "profileId") REFERENCES "BankCsvProfile"("organizationId", "id") ON DELETE RESTRICT;
ALTER TABLE "BankStatementImport" ADD CONSTRAINT "BankStatementImport_profile_check" CHECK (("profileId" IS NULL AND "profileSha256" IS NULL) OR ("profileId" IS NOT NULL AND "profileSha256" IS NOT NULL AND "profileSha256" ~ '^[a-f0-9]{64}$'));
CREATE FUNCTION "bank_import_profile_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."profileId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "BankCsvProfile" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."profileId" AND "definitionSha256" = NEW."profileSha256") THEN RAISE EXCEPTION 'bank_import_profile_invalid'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "BankStatementImport_profile_guard" BEFORE INSERT ON "BankStatementImport" FOR EACH ROW EXECUTE FUNCTION "bank_import_profile_guard"();
