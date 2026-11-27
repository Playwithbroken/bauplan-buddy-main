BEGIN;

CREATE UNIQUE INDEX "InvoicePartialCancellationDraft_source_key"
  ON "InvoicePartialCancellationDraft" ("organizationId", "invoiceId", "id");

CREATE TABLE "InvoicePartialCancellationApproval" (
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "draftId" TEXT NOT NULL CHECK ("draftId" ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'),
  "number" TEXT NOT NULL CHECK ("number" = 'ST-TEIL-' || "draftId"),
  "fingerprint" TEXT NOT NULL CHECK ("fingerprint" ~ '^[a-f0-9]{64}$'),
  "document" BYTEA NOT NULL CHECK (octet_length("document") BETWEEN 1 AND 5242880),
  "reportXml" BYTEA NOT NULL CHECK (octet_length("reportXml") BETWEEN 1 AND 20971520),
  "reportHtml" BYTEA NOT NULL CHECK (octet_length("reportHtml") BETWEEN 1 AND 20971520),
  "validation" JSONB NOT NULL CHECK ((
    jsonb_typeof("validation") = 'object'
    AND "validation" @> '{"accepted":true,"errors":0}'
    AND "validation"->>'documentSha256' = encode(sha256("document"), 'hex')
    AND "validation"->>'reportXmlSha256' = encode(sha256("reportXml"), 'hex')
    AND "validation"->>'reportHtmlSha256' = encode(sha256("reportHtml"), 'hex')
  ) IS TRUE),
  "approvedBy" TEXT NOT NULL CHECK (length("approvedBy") BETWEEN 1 AND 128),
  "approvedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InvoicePartialCancellationApproval_pkey" PRIMARY KEY ("organizationId", "invoiceId"),
  CONSTRAINT "InvoicePartialCancellationApproval_draft_fkey" FOREIGN KEY ("organizationId", "invoiceId", "draftId")
    REFERENCES "InvoicePartialCancellationDraft" ("organizationId", "invoiceId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "InvoicePartialCancellationApproval_number_key" ON "InvoicePartialCancellationApproval" ("number");
CREATE UNIQUE INDEX "InvoicePartialCancellationApproval_source_key"
  ON "InvoicePartialCancellationApproval" ("organizationId", "invoiceId", "draftId");

CREATE FUNCTION invoice_partial_cancellation_approval_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original_status TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'invoice_partial_approval_immutable' USING ERRCODE = '23514';
  END IF;
  SELECT "status"::text INTO original_status FROM "Invoice"
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF original_status IS NULL OR original_status NOT IN ('SENT','OVERDUE')
    OR NOT invoice_cancellation_payments_valid(NEW."organizationId", NEW."invoiceId")
    OR invoice_cancellation_received(NEW."organizationId", NEW."invoiceId") <> 0
    OR NOT EXISTS (SELECT 1 FROM "InvoicePartialCancellationDraft"
      WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId"
        AND "id" = NEW."draftId" AND "createdAt" <= NEW."approvedAt") THEN
    RAISE EXCEPTION 'invoice_partial_approval_source_locked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoicePartialCancellationApproval_guard" BEFORE INSERT OR UPDATE OR DELETE ON "InvoicePartialCancellationApproval"
  FOR EACH ROW EXECUTE FUNCTION invoice_partial_cancellation_approval_guard();

COMMIT;
