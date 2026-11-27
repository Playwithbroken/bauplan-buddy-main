ALTER TYPE "InvoiceStatus" ADD VALUE 'RELEASED';

CREATE TABLE "InvoiceRelease" (
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "artifactVersion" INTEGER NOT NULL,
  "approvalHash" TEXT NOT NULL CHECK ("approvalHash" ~ '^[a-f0-9]{64}$'),
  "idempotencyKey" TEXT NOT NULL CHECK ("idempotencyKey" ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'),
  "requestHash" TEXT NOT NULL CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  "xmlSha256" TEXT NOT NULL CHECK ("xmlSha256" ~ '^[a-f0-9]{64}$'),
  "pdfSha256" TEXT NOT NULL CHECK ("pdfSha256" ~ '^[a-f0-9]{64}$'),
  "pdf" BYTEA NOT NULL CHECK (octet_length("pdf") BETWEEN 5 AND 20971520),
  "releasedBy" TEXT NOT NULL CHECK (length("releasedBy") BETWEEN 1 AND 128),
  "releasedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoiceRelease_pkey" PRIMARY KEY ("organizationId", "invoiceId"),
  CONSTRAINT "InvoiceRelease_invoice_fkey" FOREIGN KEY ("organizationId", "invoiceId")
    REFERENCES "Invoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "InvoiceRelease_artifact_fkey" FOREIGN KEY ("organizationId", "invoiceId", "artifactVersion")
    REFERENCES "InvoiceXmlArtifact"("organizationId", "invoiceId", "version") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "InvoiceRelease_artifact_key" ON "InvoiceRelease"("organizationId", "invoiceId", "artifactVersion");
CREATE UNIQUE INDEX "InvoiceRelease_organizationId_idempotencyKey_key" ON "InvoiceRelease"("organizationId", "idempotencyKey");

CREATE FUNCTION invoice_release_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE current_status TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'invoice_release_immutable' USING ERRCODE = '23514';
  END IF;
  SELECT "status"::text INTO current_status FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF current_status IS DISTINCT FROM 'DRAFT'
    OR EXISTS (SELECT 1 FROM "InvoiceDispatch" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId")
    OR EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId") THEN
    RAISE EXCEPTION 'invoice_release_source_locked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceRelease_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "InvoiceRelease" FOR EACH ROW EXECUTE FUNCTION invoice_release_guard();

CREATE FUNCTION invoice_release_status_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND OLD."status"::text = 'RELEASED' THEN
    RAISE EXCEPTION 'invoice_release_source_locked' USING ERRCODE = '23514';
  END IF;
  IF NEW."status"::text = 'RELEASED' AND NOT EXISTS (
    SELECT 1 FROM "InvoiceRelease" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."id"
  ) THEN
    RAISE EXCEPTION 'invoice_release_evidence_required' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Invoice_release_status_guard" BEFORE INSERT OR UPDATE ON "Invoice" FOR EACH ROW EXECUTE FUNCTION invoice_release_status_guard();

CREATE FUNCTION invoice_release_status_required() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" AND "status"::text = 'RELEASED'
  ) THEN
    RAISE EXCEPTION 'invoice_release_status_required' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER "InvoiceRelease_requires_released_status" AFTER INSERT ON "InvoiceRelease"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION invoice_release_status_required();

CREATE FUNCTION invoice_release_item_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE invoice_ids TEXT[];
BEGIN
  IF TG_OP = 'INSERT' THEN invoice_ids := ARRAY[NEW."invoiceId"];
  ELSIF TG_OP = 'DELETE' THEN invoice_ids := ARRAY[OLD."invoiceId"];
  ELSE invoice_ids := ARRAY[OLD."invoiceId", NEW."invoiceId"];
  END IF;
  PERFORM 1 FROM "Invoice" WHERE "id" = ANY(invoice_ids) ORDER BY "id" FOR UPDATE;
  IF EXISTS (SELECT 1 FROM "Invoice" WHERE "id" = ANY(invoice_ids) AND "status"::text = 'RELEASED') THEN
    RAISE EXCEPTION 'invoice_release_source_locked' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceItem_release_guard" BEFORE INSERT OR UPDATE OR DELETE ON "InvoiceItem" FOR EACH ROW EXECUTE FUNCTION invoice_release_item_guard();
