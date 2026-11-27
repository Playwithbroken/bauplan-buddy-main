ALTER TABLE "InvoiceDispatch" ADD COLUMN "cancellationInvoiceId" TEXT,
  ADD COLUMN "cancellationPdf" BYTEA;
ALTER TABLE "InvoiceDispatch" ADD CONSTRAINT "InvoiceDispatch_cancellation_matches_booking" CHECK (
  ("cancellationInvoiceId" IS NULL AND "cancellationPdf" IS NULL) OR
  ("cancellationInvoiceId" IS NOT NULL AND "cancellationInvoiceId" = "invoiceId" AND "releaseInvoiceId" IS NULL
    AND "cancellationPdf" IS NOT NULL AND octet_length("cancellationPdf") BETWEEN 5 AND 20971520)
);
ALTER TABLE "InvoiceDispatch" ADD CONSTRAINT "InvoiceDispatch_cancellation_fkey"
  FOREIGN KEY ("organizationId", "cancellationInvoiceId")
  REFERENCES "InvoiceCancellationBooking"("organizationId", "invoiceId")
  ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX "InvoiceDispatch_cancellation_key" ON "InvoiceDispatch"("organizationId", "cancellationInvoiceId");

CREATE OR REPLACE FUNCTION invoice_released_dispatch_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
    IF NEW."cancellationInvoiceId" IS NOT NULL THEN
      IF NEW."status"::text <> 'QUEUED' OR NEW."attempts" <> 0 OR NEW."sentAt" IS NOT NULL
        OR NEW."snapshot"->>'schemaVersion' IS DISTINCT FROM '3'
        OR NOT EXISTS (SELECT 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" AND "status"::text = 'CANCELLED') THEN
        RAISE EXCEPTION 'invoice_cancellation_dispatch_requires_booking' USING ERRCODE = '23514';
      END IF;
    ELSIF EXISTS (SELECT 1 FROM "InvoiceRelease" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId")
      AND (NEW."releaseInvoiceId" IS DISTINCT FROM NEW."invoiceId" OR NEW."status"::text <> 'QUEUED' OR NEW."attempts" <> 0
        OR NEW."sentAt" IS NOT NULL OR NEW."snapshot"->>'schemaVersion' IS DISTINCT FROM '2') THEN
      RAISE EXCEPTION 'invoice_released_dispatch_required' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD."releaseInvoiceId" IS NOT NULL OR OLD."cancellationInvoiceId" IS NOT NULL THEN
    IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'invoice_released_dispatch_immutable' USING ERRCODE = '23514'; END IF;
    IF OLD."status"::text IN ('SENT','UNCERTAIN') OR
      (to_jsonb(OLD) - ARRAY['status','attempts','nextAttemptAt','lastError','providerMessageId','sentAt','updatedAt']) IS DISTINCT FROM
      (to_jsonb(NEW) - ARRAY['status','attempts','nextAttemptAt','lastError','providerMessageId','sentAt','updatedAt']) THEN
      RAISE EXCEPTION 'invoice_released_dispatch_immutable' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_OP = 'UPDATE' AND (NEW."releaseInvoiceId" IS NOT NULL OR NEW."cancellationInvoiceId" IS NOT NULL) THEN
    RAISE EXCEPTION 'invoice_released_dispatch_immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
