ALTER TYPE "InvoiceDispatchStatus" ADD VALUE 'UNCERTAIN';

ALTER TABLE "InvoiceDispatch" ADD COLUMN "releaseInvoiceId" TEXT;
ALTER TABLE "InvoiceDispatch" ADD CONSTRAINT "InvoiceDispatch_release_matches_invoice"
  CHECK ("releaseInvoiceId" IS NULL OR "releaseInvoiceId" = "invoiceId");
ALTER TABLE "InvoiceDispatch" ADD CONSTRAINT "InvoiceDispatch_release_fkey"
  FOREIGN KEY ("organizationId", "releaseInvoiceId") REFERENCES "InvoiceRelease"("organizationId", "invoiceId")
  ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX "InvoiceDispatch_organizationId_releaseInvoiceId_key"
  ON "InvoiceDispatch"("organizationId", "releaseInvoiceId");

CREATE FUNCTION invoice_released_dispatch_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
    IF EXISTS (SELECT 1 FROM "InvoiceRelease" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId")
      AND (NEW."releaseInvoiceId" IS DISTINCT FROM NEW."invoiceId" OR NEW."status"::text <> 'QUEUED' OR NEW."attempts" <> 0
        OR NEW."sentAt" IS NOT NULL OR NEW."snapshot"->>'schemaVersion' IS DISTINCT FROM '2') THEN
      RAISE EXCEPTION 'invoice_released_dispatch_required' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD."releaseInvoiceId" IS NOT NULL THEN
    IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'invoice_released_dispatch_immutable' USING ERRCODE = '23514'; END IF;
    IF OLD."status"::text IN ('SENT','UNCERTAIN') OR
      (to_jsonb(OLD) - ARRAY['status','attempts','nextAttemptAt','lastError','providerMessageId','sentAt','updatedAt']) IS DISTINCT FROM
      (to_jsonb(NEW) - ARRAY['status','attempts','nextAttemptAt','lastError','providerMessageId','sentAt','updatedAt']) THEN
      RAISE EXCEPTION 'invoice_released_dispatch_immutable' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_OP = 'UPDATE' AND NEW."releaseInvoiceId" IS NOT NULL THEN
    RAISE EXCEPTION 'invoice_released_dispatch_immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceDispatch_release_guard" BEFORE INSERT OR UPDATE OR DELETE ON "InvoiceDispatch"
  FOR EACH ROW EXECUTE FUNCTION invoice_released_dispatch_guard();

CREATE OR REPLACE FUNCTION invoice_release_status_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "InvoiceRelease" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."id") THEN
    IF TG_OP = 'UPDATE' AND
      ((to_jsonb(NEW) - 'status' - 'updatedAt') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updatedAt')
      OR (OLD."status"::text = 'RELEASED' AND
        (NEW."status"::text <> 'SENT' OR NOT EXISTS (
          SELECT 1 FROM "InvoiceDispatch" WHERE "organizationId" = NEW."organizationId" AND "releaseInvoiceId" = NEW."id"
            AND "status"::text = 'SENT' AND "sentAt" IS NOT NULL)))
      OR (OLD."status"::text IN ('SENT','OVERDUE','PAID') AND NEW."status"::text NOT IN ('SENT','OVERDUE','PAID'))) THEN
      RAISE EXCEPTION 'invoice_release_source_locked' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."status"::text = 'RELEASED' THEN
    RAISE EXCEPTION 'invoice_release_evidence_required' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION invoice_release_item_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE invoice_ids TEXT[];
BEGIN
  IF TG_OP = 'INSERT' THEN invoice_ids := ARRAY[NEW."invoiceId"];
  ELSIF TG_OP = 'DELETE' THEN invoice_ids := ARRAY[OLD."invoiceId"];
  ELSE invoice_ids := ARRAY[OLD."invoiceId", NEW."invoiceId"];
  END IF;
  PERFORM 1 FROM "Invoice" WHERE "id" = ANY(invoice_ids) ORDER BY "id" FOR UPDATE;
  IF EXISTS (SELECT 1 FROM "InvoiceRelease" WHERE "invoiceId" = ANY(invoice_ids)) THEN
    RAISE EXCEPTION 'invoice_release_source_locked' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE INDEX "InvoiceRelease_invoiceId_idx" ON "InvoiceRelease"("invoiceId");
