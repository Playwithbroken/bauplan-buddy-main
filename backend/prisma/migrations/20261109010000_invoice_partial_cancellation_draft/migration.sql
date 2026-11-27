BEGIN;

CREATE TABLE "InvoicePartialCancellationDraft" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "sourceSha256" TEXT NOT NULL CHECK ("sourceSha256" ~ '^[a-f0-9]{64}$'),
  "reviewHash" TEXT NOT NULL CHECK ("reviewHash" ~ '^[a-f0-9]{64}$'),
  "snapshot" JSONB NOT NULL CHECK (
    CASE WHEN jsonb_typeof("snapshot"->'positions') = 'array'
      THEN jsonb_array_length("snapshot"->'positions') BETWEEN 1 AND 499
        AND ("snapshot"->'schemaVersion' = '1'::jsonb) IS TRUE
      ELSE false END
  ),
  "reason" TEXT NOT NULL CHECK (length(btrim("reason")) BETWEEN 8 AND 500),
  "createdBy" TEXT NOT NULL CHECK (length("createdBy") BETWEEN 1 AND 128),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoicePartialCancellationDraft_release_fkey" FOREIGN KEY ("organizationId", "invoiceId")
    REFERENCES "InvoiceRelease" ("organizationId", "invoiceId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "InvoicePartialCancellationDraft_invoice_key"
  ON "InvoicePartialCancellationDraft" ("organizationId", "invoiceId");

CREATE FUNCTION invoice_partial_cancellation_draft_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original_status TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'invoice_partial_draft_immutable' USING ERRCODE = '23514';
  END IF;
  SELECT "status"::text INTO original_status FROM "Invoice"
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF original_status IS NULL OR original_status NOT IN ('SENT','OVERDUE')
    OR NOT invoice_cancellation_payments_valid(NEW."organizationId", NEW."invoiceId")
    OR invoice_cancellation_received(NEW."organizationId", NEW."invoiceId") <> 0
    OR NOT EXISTS (SELECT 1 FROM "InvoiceRelease" WHERE "organizationId" = NEW."organizationId"
      AND "invoiceId" = NEW."invoiceId" AND "xmlSha256" = NEW."sourceSha256")
    OR NOT EXISTS (SELECT 1 FROM "InvoiceDispatch" WHERE "organizationId" = NEW."organizationId"
      AND "releaseInvoiceId" = NEW."invoiceId" AND "status" = 'SENT' AND "sentAt" IS NOT NULL)
    OR EXISTS (SELECT 1 FROM "InvoiceCancellationDraft" WHERE "organizationId" = NEW."organizationId"
      AND "invoiceId" = NEW."invoiceId") THEN
    RAISE EXCEPTION 'invoice_partial_draft_source_locked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoicePartialCancellationDraft_guard" BEFORE INSERT OR UPDATE OR DELETE ON "InvoicePartialCancellationDraft"
  FOR EACH ROW EXECUTE FUNCTION invoice_partial_cancellation_draft_guard();

-- The existing full-draft trigger runs first and holds the same invoice lock.
CREATE FUNCTION invoice_full_cancellation_excludes_partial_draft() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "InvoicePartialCancellationDraft" WHERE "organizationId" = NEW."organizationId"
    AND "invoiceId" = NEW."invoiceId") THEN
    RAISE EXCEPTION 'invoice_partial_draft_exists' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceCancellationDraft_partial_guard" BEFORE INSERT ON "InvoiceCancellationDraft"
  FOR EACH ROW EXECUTE FUNCTION invoice_full_cancellation_excludes_partial_draft();

COMMIT;
