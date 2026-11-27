CREATE TABLE "InvoiceCancellationBooking" (
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "bookingDate" DATE NOT NULL,
  "bookedAt" TIMESTAMP(3) NOT NULL,
  "bookedBy" TEXT NOT NULL CHECK (length("bookedBy") BETWEEN 1 AND 128),
  "netAmount" DECIMAL(18,2) NOT NULL CHECK ("netAmount" <= 0),
  "taxAmount" DECIMAL(18,2) NOT NULL CHECK ("taxAmount" <= 0),
  "grossAmount" DECIMAL(18,2) NOT NULL CHECK ("grossAmount" < 0),
  CONSTRAINT "InvoiceCancellationBooking_amounts" CHECK ("netAmount" + "taxAmount" = "grossAmount"),
  CONSTRAINT "InvoiceCancellationBooking_date" CHECK ("bookingDate" = ("bookedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin')::date),
  CONSTRAINT "InvoiceCancellationBooking_pkey" PRIMARY KEY ("organizationId","invoiceId"),
  CONSTRAINT "InvoiceCancellationBooking_invoice_fkey" FOREIGN KEY ("organizationId","invoiceId")
    REFERENCES "Invoice"("organizationId","id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "InvoiceCancellationBooking_approval_fkey" FOREIGN KEY ("organizationId","invoiceId")
    REFERENCES "InvoiceCancellationApproval"("organizationId","invoiceId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "InvoiceCancellationBooking_organizationId_bookingDate_idx"
  ON "InvoiceCancellationBooking"("organizationId","bookingDate");

CREATE FUNCTION invoice_cancellation_booking_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original "Invoice"%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'invoice_cancellation_booking_immutable' USING ERRCODE = '23514'; END IF;
  SELECT * INTO original FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF NOT FOUND OR original."status" NOT IN ('SENT','OVERDUE') OR original."currency" <> 'EUR'
    OR original."subtotalAmount" <> -NEW."netAmount" OR original."taxAmount" <> -NEW."taxAmount" OR original."totalAmount" <> -NEW."grossAmount"
    OR NOT EXISTS (SELECT 1 FROM "InvoiceCancellationApproval" WHERE "organizationId" = NEW."organizationId"
      AND "invoiceId" = NEW."invoiceId" AND "approvedAt" <= NEW."bookedAt")
    OR EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId")
  THEN RAISE EXCEPTION 'invoice_cancellation_booking_blocked' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceCancellationBooking_guard" BEFORE INSERT OR UPDATE OR DELETE ON "InvoiceCancellationBooking"
  FOR EACH ROW EXECUTE FUNCTION invoice_cancellation_booking_guard();

CREATE OR REPLACE FUNCTION invoice_release_status_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "InvoiceRelease" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."id") THEN
    IF TG_OP = 'UPDATE' AND
      ((to_jsonb(NEW) - 'status' - 'updatedAt') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updatedAt')
      OR (OLD."status"::text = 'RELEASED' AND
        (NEW."status"::text <> 'SENT' OR NOT EXISTS (
          SELECT 1 FROM "InvoiceDispatch" WHERE "organizationId" = NEW."organizationId" AND "releaseInvoiceId" = NEW."id"
            AND "status"::text = 'SENT' AND "sentAt" IS NOT NULL)))
      OR (OLD."status"::text = 'CANCELLED' AND NEW."status"::text <> 'CANCELLED')
      OR (OLD."status"::text IN ('SENT','OVERDUE','PAID') AND NEW."status"::text NOT IN ('SENT','OVERDUE','PAID')
        AND NOT (OLD."status"::text IN ('SENT','OVERDUE') AND NEW."status"::text = 'CANCELLED' AND EXISTS (
          SELECT 1 FROM "InvoiceCancellationBooking" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."id")))) THEN
      RAISE EXCEPTION 'invoice_release_source_locked' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."status"::text = 'RELEASED' THEN
    RAISE EXCEPTION 'invoice_release_evidence_required' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION apply_invoice_cancellation_booking() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "Invoice" SET "status" = 'CANCELLED', "updatedAt" = NEW."bookedAt"
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId";
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceCancellationBooking_apply" AFTER INSERT ON "InvoiceCancellationBooking"
  FOR EACH ROW EXECUTE FUNCTION apply_invoice_cancellation_booking();
