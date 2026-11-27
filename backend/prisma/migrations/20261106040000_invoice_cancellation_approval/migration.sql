CREATE UNIQUE INDEX "InvoiceCancellationDraft_organizationId_invoiceId_id_key"
  ON "InvoiceCancellationDraft"("organizationId", "invoiceId", "id");

CREATE TABLE "InvoiceCancellationApproval" (
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "draftId" TEXT NOT NULL,
  "number" TEXT NOT NULL CHECK ("number" ~ '^ST-[0-9a-f-]{36}$'),
  "fingerprint" TEXT NOT NULL CHECK ("fingerprint" ~ '^[0-9a-f]{64}$'),
  "document" BYTEA NOT NULL CHECK (octet_length("document") BETWEEN 1 AND 5242880),
  "reportXml" BYTEA NOT NULL CHECK (octet_length("reportXml") BETWEEN 1 AND 20971520),
  "reportHtml" BYTEA NOT NULL CHECK (octet_length("reportHtml") BETWEEN 1 AND 20971520),
  "validation" JSONB NOT NULL CHECK (jsonb_typeof("validation") = 'object' AND "validation" @> '{"accepted":true,"errors":0}'),
  "approvedBy" TEXT NOT NULL CHECK (length("approvedBy") BETWEEN 1 AND 128),
  "approvedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InvoiceCancellationApproval_pkey" PRIMARY KEY ("organizationId", "invoiceId"),
  CONSTRAINT "InvoiceCancellationApproval_draft_fkey" FOREIGN KEY ("organizationId", "invoiceId", "draftId")
    REFERENCES "InvoiceCancellationDraft"("organizationId", "invoiceId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "InvoiceCancellationApproval_number_key" ON "InvoiceCancellationApproval"("number");
CREATE UNIQUE INDEX "InvoiceCancellationApproval_source_key"
  ON "InvoiceCancellationApproval"("organizationId", "invoiceId", "draftId");

CREATE FUNCTION invoice_cancellation_approval_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original_status TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'invoice_cancellation_approval_immutable' USING ERRCODE = '23514';
  END IF;
  SELECT "status"::text INTO original_status FROM "Invoice"
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF original_status IS NULL OR original_status NOT IN ('SENT','OVERDUE')
    OR EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId") THEN
    RAISE EXCEPTION 'invoice_cancellation_source_locked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceCancellationApproval_guard" BEFORE INSERT OR UPDATE OR DELETE ON "InvoiceCancellationApproval"
  FOR EACH ROW EXECUTE FUNCTION invoice_cancellation_approval_guard();
