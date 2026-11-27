BEGIN;
ALTER TABLE "InvoiceDispatch" ADD COLUMN "partialCancellationInvoiceId" TEXT;
ALTER TABLE "InvoiceDispatch" DROP CONSTRAINT "InvoiceDispatch_cancellation_matches_booking";
ALTER TABLE "InvoiceDispatch" ADD CONSTRAINT "InvoiceDispatch_cancellation_matches_booking" CHECK ((
  ("cancellationInvoiceId" IS NULL AND "partialCancellationInvoiceId" IS NULL AND "cancellationPdf" IS NULL) OR
  (num_nonnulls("cancellationInvoiceId","partialCancellationInvoiceId") = 1
    AND COALESCE("cancellationInvoiceId","partialCancellationInvoiceId") = "invoiceId"
    AND "releaseInvoiceId" IS NULL
    AND "cancellationPdf" IS NOT NULL AND octet_length("cancellationPdf") BETWEEN 5 AND 20971520)
) IS TRUE);
ALTER TABLE "InvoiceDispatch" ADD CONSTRAINT "InvoiceDispatch_partial_cancellation_fkey"
  FOREIGN KEY ("organizationId","partialCancellationInvoiceId")
  REFERENCES "InvoicePartialCancellationBooking" ("organizationId","invoiceId") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE UNIQUE INDEX "InvoiceDispatch_partial_cancellation_key"
  ON "InvoiceDispatch" ("organizationId","partialCancellationInvoiceId");

CREATE OR REPLACE FUNCTION invoice_released_dispatch_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
    IF NEW."partialCancellationInvoiceId" IS NOT NULL THEN
      IF NEW."status"::text <> 'QUEUED' OR NEW."attempts" <> 0 OR NEW."sentAt" IS NOT NULL
        OR NEW."snapshot"->>'schemaVersion' IS DISTINCT FROM '4'
        OR NEW."snapshot"->>'pdfSha256' IS DISTINCT FROM encode(sha256(NEW."cancellationPdf"),'hex')
        OR substring(NEW."cancellationPdf" FROM 1 FOR 5) IS DISTINCT FROM convert_to('%PDF-','UTF8')
        OR NOT EXISTS (
          SELECT 1 FROM "InvoicePartialCancellationBooking" b
          JOIN "InvoicePartialCancellationApproval" a USING ("organizationId","invoiceId")
          JOIN "Invoice" i ON (i."organizationId",i."id") = (b."organizationId",b."invoiceId")
          WHERE b."organizationId" = NEW."organizationId" AND b."invoiceId" = NEW."invoiceId"
            AND i."status" IN ('SENT','OVERDUE','PAID')
            AND NEW."snapshot"->>'cancellationNumber' = a."number"
            AND NEW."snapshot"->>'xmlSha256' = a."validation"->>'documentSha256'
        ) THEN
        RAISE EXCEPTION 'invoice_partial_dispatch_requires_booking' USING ERRCODE = '23514';
      END IF;
    ELSIF NEW."cancellationInvoiceId" IS NOT NULL THEN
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
  IF num_nonnulls(OLD."releaseInvoiceId",OLD."cancellationInvoiceId",OLD."partialCancellationInvoiceId") > 0 THEN
    IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'invoice_released_dispatch_immutable' USING ERRCODE = '23514'; END IF;
    IF OLD."status"::text IN ('SENT','UNCERTAIN') OR
      (to_jsonb(OLD) - ARRAY['status','attempts','nextAttemptAt','lastError','providerMessageId','sentAt','updatedAt']) IS DISTINCT FROM
      (to_jsonb(NEW) - ARRAY['status','attempts','nextAttemptAt','lastError','providerMessageId','sentAt','updatedAt']) THEN
      RAISE EXCEPTION 'invoice_released_dispatch_immutable' USING ERRCODE = '23514';
    END IF;
  ELSIF TG_OP = 'UPDATE' AND num_nonnulls(NEW."releaseInvoiceId",NEW."cancellationInvoiceId",NEW."partialCancellationInvoiceId") > 0 THEN
    RAISE EXCEPTION 'invoice_released_dispatch_immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
COMMIT;
