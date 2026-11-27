-- Additive, immutable validated draft copies. Does not finalize invoices.
CREATE TABLE "InvoiceXmlArtifact" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" BETWEEN 1 AND 1000000),
  "sourceFingerprint" TEXT NOT NULL CHECK ("sourceFingerprint" ~ '^[a-f0-9]{64}$'),
  "idempotencyKey" TEXT NOT NULL CHECK ("idempotencyKey" ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'),
  "requestHash" TEXT NOT NULL CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  "manifest" JSONB NOT NULL CHECK (jsonb_typeof("manifest") = 'object' AND octet_length("manifest"::text) <= 100000),
  "manifestHash" TEXT NOT NULL CHECK ("manifestHash" ~ '^[a-f0-9]{64}$'),
  "document" BYTEA NOT NULL CHECK (octet_length("document") BETWEEN 1 AND 5242880),
  "reportXml" BYTEA NOT NULL CHECK (octet_length("reportXml") BETWEEN 1 AND 20971520),
  "reportHtml" BYTEA NOT NULL CHECK (octet_length("reportHtml") BETWEEN 1 AND 20971520),
  "createdBy" TEXT NOT NULL CHECK (length("createdBy") BETWEEN 1 AND 128),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoiceXmlArtifact_invoice_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "Invoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "InvoiceXmlArtifact_organizationId_invoiceId_version_key" ON "InvoiceXmlArtifact"("organizationId", "invoiceId", "version");
CREATE UNIQUE INDEX "InvoiceXmlArtifact_organizationId_idempotencyKey_key" ON "InvoiceXmlArtifact"("organizationId", "idempotencyKey");
CREATE FUNCTION invoice_xml_artifact_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE current_status "InvoiceStatus"; previous_version INTEGER;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'invoice_xml_artifact_immutable' USING ERRCODE = '23514'; END IF;
  SELECT "status" INTO current_status FROM "Invoice" WHERE "id" = NEW."invoiceId" AND "organizationId" = NEW."organizationId" FOR UPDATE;
  IF current_status IS NULL THEN RAISE EXCEPTION 'invoice_xml_invoice_missing' USING ERRCODE = '23503'; END IF;
  IF current_status <> 'DRAFT'
    OR EXISTS (SELECT 1 FROM "InvoiceDispatch" WHERE "invoiceId" = NEW."invoiceId" AND "organizationId" = NEW."organizationId")
    OR EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "invoiceId" = NEW."invoiceId" AND "organizationId" = NEW."organizationId") THEN
    RAISE EXCEPTION 'invoice_xml_artifact_locked' USING ERRCODE = '23514';
  END IF;
  SELECT COALESCE(MAX("version"), 0) INTO previous_version FROM "InvoiceXmlArtifact" WHERE "invoiceId" = NEW."invoiceId" AND "organizationId" = NEW."organizationId";
  IF NEW."version" <> previous_version + 1 THEN RAISE EXCEPTION 'invoice_xml_artifact_version_conflict' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceXmlArtifact_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "InvoiceXmlArtifact" FOR EACH ROW EXECUTE FUNCTION invoice_xml_artifact_guard();
