-- Additive preparation facts only. No backfill, XML approval or financial edits.
CREATE TABLE "InvoiceEInvoiceDetails" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" BETWEEN 1 AND 1000000),
  "details" JSONB NOT NULL CHECK (jsonb_typeof("details") = 'object' AND octet_length("details"::text) <= 10000),
  "detailsHash" TEXT NOT NULL CHECK ("detailsHash" ~ '^[a-f0-9]{64}$'),
  "idempotencyKey" TEXT NOT NULL CHECK ("idempotencyKey" ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'),
  "requestHash" TEXT NOT NULL CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  "createdBy" TEXT NOT NULL CHECK (length("createdBy") BETWEEN 1 AND 128),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoiceEInvoiceDetails_organization_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "InvoiceEInvoiceDetails_invoice_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "Invoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "InvoiceEInvoiceDetails_organizationId_invoiceId_version_key" ON "InvoiceEInvoiceDetails"("organizationId", "invoiceId", "version");
CREATE UNIQUE INDEX "InvoiceEInvoiceDetails_organizationId_idempotencyKey_key" ON "InvoiceEInvoiceDetails"("organizationId", "idempotencyKey");
CREATE FUNCTION invoice_einvoice_details_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE current_status "InvoiceStatus"; previous_version INTEGER;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'invoice_einvoice_details_immutable' USING ERRCODE = '23514'; END IF;
  SELECT "status" INTO current_status FROM "Invoice" WHERE "id" = NEW."invoiceId" AND "organizationId" = NEW."organizationId" FOR UPDATE;
  IF current_status IS NULL THEN RAISE EXCEPTION 'invoice_einvoice_invoice_missing' USING ERRCODE = '23503'; END IF;
  IF current_status <> 'DRAFT' OR EXISTS (SELECT 1 FROM "InvoiceDispatch" WHERE "invoiceId" = NEW."invoiceId" AND "organizationId" = NEW."organizationId") THEN
    RAISE EXCEPTION 'invoice_einvoice_details_locked' USING ERRCODE = '23514';
  END IF;
  SELECT COALESCE(MAX("version"), 0) INTO previous_version FROM "InvoiceEInvoiceDetails" WHERE "invoiceId" = NEW."invoiceId" AND "organizationId" = NEW."organizationId";
  IF NEW."version" <> previous_version + 1 THEN RAISE EXCEPTION 'invoice_einvoice_version_conflict' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceEInvoiceDetails_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "InvoiceEInvoiceDetails" FOR EACH ROW EXECUTE FUNCTION invoice_einvoice_details_guard();
