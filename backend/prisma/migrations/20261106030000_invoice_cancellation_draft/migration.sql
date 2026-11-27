CREATE TABLE "InvoiceCancellationDraft" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "reason" TEXT NOT NULL CHECK (length(btrim("reason")) BETWEEN 8 AND 500),
  "createdBy" TEXT NOT NULL CHECK (length("createdBy") BETWEEN 1 AND 128),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoiceCancellationDraft_release_fkey" FOREIGN KEY ("organizationId", "invoiceId")
    REFERENCES "InvoiceRelease"("organizationId", "invoiceId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "InvoiceCancellationDraft_organizationId_invoiceId_key"
  ON "InvoiceCancellationDraft"("organizationId", "invoiceId");

CREATE FUNCTION invoice_cancellation_draft_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original_status TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'invoice_cancellation_draft_immutable' USING ERRCODE = '23514';
  END IF;
  SELECT "status"::text INTO original_status FROM "Invoice"
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF original_status IS NULL OR original_status NOT IN ('SENT','OVERDUE')
    OR NOT EXISTS (SELECT 1 FROM "InvoiceDispatch" WHERE "organizationId" = NEW."organizationId"
      AND "releaseInvoiceId" = NEW."invoiceId" AND "status" = 'SENT' AND "sentAt" IS NOT NULL)
    OR EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId") THEN
    RAISE EXCEPTION 'invoice_cancellation_source_locked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceCancellationDraft_guard" BEFORE INSERT OR UPDATE OR DELETE ON "InvoiceCancellationDraft"
  FOR EACH ROW EXECUTE FUNCTION invoice_cancellation_draft_guard();
