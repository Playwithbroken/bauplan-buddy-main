BEGIN;

CREATE TABLE "InvoicePartialCancellationBooking" (
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "bookingDate" DATE NOT NULL,
  "bookedAt" TIMESTAMP(3) NOT NULL,
  "bookedBy" TEXT NOT NULL CHECK (length("bookedBy") BETWEEN 1 AND 128),
  "netAmount" DECIMAL(18,2) NOT NULL CHECK ("netAmount" < 0),
  "taxAmount" DECIMAL(18,2) NOT NULL CHECK ("taxAmount" <= 0),
  "grossAmount" DECIMAL(18,2) NOT NULL CHECK ("grossAmount" < 0 AND "grossAmount" = "netAmount" + "taxAmount"),
  CONSTRAINT "InvoicePartialCancellationBooking_pkey" PRIMARY KEY ("organizationId","invoiceId"),
  CONSTRAINT "InvoicePartialCancellationBooking_invoice_fkey" FOREIGN KEY ("organizationId","invoiceId")
    REFERENCES "Invoice" ("organizationId","id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "InvoicePartialCancellationBooking_approval_fkey" FOREIGN KEY ("organizationId","invoiceId")
    REFERENCES "InvoicePartialCancellationApproval" ("organizationId","invoiceId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "InvoicePartialCancellationBooking_date_idx" ON "InvoicePartialCancellationBooking" ("organizationId","bookingDate");

CREATE FUNCTION invoice_partial_cancellation_booking_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original "Invoice"%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'invoice_partial_booking_immutable' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO original FROM "Invoice"
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF original."status" IS NULL OR original."status" NOT IN ('SENT','OVERDUE')
    OR NOT invoice_cancellation_payments_valid(NEW."organizationId",NEW."invoiceId")
    OR invoice_cancellation_received(NEW."organizationId",NEW."invoiceId") <> 0
    OR NEW."bookingDate" <> (NEW."bookedAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin')::date
    OR ROUND(original."totalAmount",2) + NEW."grossAmount" <= 0
    OR NOT EXISTS (
      SELECT 1 FROM "InvoicePartialCancellationApproval" a
      JOIN "InvoicePartialCancellationDraft" d ON (d."organizationId",d."invoiceId",d."id") = (a."organizationId",a."invoiceId",a."draftId")
      WHERE a."organizationId" = NEW."organizationId" AND a."invoiceId" = NEW."invoiceId"
        AND a."approvedAt" <= NEW."bookedAt"
        AND d."snapshot"->'preview'->>'net' = (-NEW."netAmount")::text
        AND d."snapshot"->'preview'->>'tax' = (-NEW."taxAmount")::text
        AND d."snapshot"->'preview'->>'gross' = (-NEW."grossAmount")::text
        AND d."snapshot"->'preview'->>'remainingGross' = (ROUND(original."totalAmount",2)+NEW."grossAmount")::text
    ) THEN
    RAISE EXCEPTION 'invoice_partial_booking_source_locked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoicePartialCancellationBooking_guard" BEFORE INSERT OR UPDATE OR DELETE ON "InvoicePartialCancellationBooking"
  FOR EACH ROW EXECUTE FUNCTION invoice_partial_cancellation_booking_guard();

CREATE FUNCTION invoice_collectible_gross(org_id TEXT, invoice_id TEXT, original NUMERIC) RETURNS NUMERIC
LANGUAGE SQL STABLE AS $$
  SELECT ROUND(original,2) + COALESCE((SELECT "grossAmount" FROM "InvoicePartialCancellationBooking"
    WHERE "organizationId"=org_id AND "invoiceId"=invoice_id),0);
$$;

-- The standard insert guard runs first and holds the invoice lock.
CREATE FUNCTION invoice_partial_payment_limit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."kind" = 'RECEIPT' AND EXISTS (
    SELECT 1 FROM "InvoicePartialCancellationBooking" b JOIN "Invoice" i
      ON (i."organizationId",i."id") = (b."organizationId",b."invoiceId")
    WHERE b."organizationId"=NEW."organizationId" AND b."invoiceId"=NEW."invoiceId"
      AND invoice_cancellation_received(NEW."organizationId",NEW."invoiceId") + NEW."amount"
        > ROUND(i."totalAmount",2) + b."grossAmount"
  ) THEN
    RAISE EXCEPTION 'invoice_partial_payment_exceeds_balance' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoicePayment_partial_guard" BEFORE INSERT ON "InvoicePayment"
  FOR EACH ROW EXECUTE FUNCTION invoice_partial_payment_limit();

CREATE OR REPLACE FUNCTION "invoice_payment_header_guard"() RETURNS trigger AS $$
DECLARE received DECIMAL; entry_count INTEGER;
BEGIN
  SELECT COUNT(*), COALESCE(SUM(CASE WHEN "kind" = 'RECEIPT' THEN "amount" ELSE -"amount" END), 0) INTO entry_count, received
    FROM "InvoicePayment" WHERE "organizationId" = OLD."organizationId" AND "invoiceId" = OLD."id";
  IF entry_count > 0 AND NEW."status" = 'CANCELLED'
    AND NEW."totalAmount" = OLD."totalAmount" AND NEW."currency" = OLD."currency"
    AND NEW."organizationId" = OLD."organizationId" AND NEW."id" = OLD."id"
    AND NEW."currency" = 'EUR'
    AND EXISTS (SELECT 1 FROM "InvoiceCancellationBooking" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."id" AND "refundDueAmount" = invoice_cancellation_received(NEW."organizationId",NEW."id"))
    AND invoice_cancellation_payments_valid(NEW."organizationId", NEW."id") THEN
    RETURN NEW;
  END IF;
  IF (entry_count > 0 OR EXISTS (SELECT 1 FROM "InvoicePartialCancellationBooking"
       WHERE "organizationId"=OLD."organizationId" AND "invoiceId"=OLD."id"))
    AND (NEW."totalAmount" <> OLD."totalAmount" OR NEW."currency" <> OLD."currency"
    OR NEW."organizationId" <> OLD."organizationId" OR NEW."id" <> OLD."id"
    OR NEW."status" NOT IN ('SENT', 'OVERDUE', 'PAID')
    OR (NEW."status" = 'PAID') <> (invoice_collectible_gross(OLD."organizationId",OLD."id",NEW."totalAmount") = received)) THEN
    RAISE EXCEPTION 'invoice_payment_header_locked';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION "invoice_payment_final_status_guard"() RETURNS trigger AS $$
DECLARE inv "Invoice"%ROWTYPE; received DECIMAL; collectible DECIMAL;
BEGIN
  SELECT * INTO inv FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId";
  SELECT COALESCE(SUM(CASE WHEN "kind" = 'RECEIPT' THEN "amount" ELSE -"amount" END), 0) INTO received
    FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId";
  IF inv."status" = 'CANCELLED' AND inv."currency" = 'EUR'
    AND EXISTS (SELECT 1 FROM "InvoiceCancellationBooking" WHERE "organizationId" = inv."organizationId" AND "invoiceId" = inv."id" AND "refundDueAmount" = invoice_cancellation_received(inv."organizationId",inv."id"))
    AND invoice_cancellation_payments_valid(inv."organizationId", inv."id") THEN
    RETURN NEW;
  END IF;
  collectible := invoice_collectible_gross(inv."organizationId",inv."id",inv."totalAmount");
  IF inv."status" NOT IN ('SENT', 'OVERDUE', 'PAID') OR received < 0 OR received > collectible
    OR (inv."status" = 'PAID') <> (received = collectible) THEN
    RAISE EXCEPTION 'invoice_payment_final_status_inconsistent';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMIT;
