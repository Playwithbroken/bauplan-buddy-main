ALTER TABLE "InvoiceCancellationDraft" ADD COLUMN "settlementPolicy" TEXT NOT NULL DEFAULT 'ORIGINAL_OPEN_ITEM_V1'
  CHECK ("settlementPolicy" IN ('ORIGINAL_OPEN_ITEM_V1','CUSTOMER_BALANCE_V1'));
ALTER TABLE "InvoiceCancellationBooking" ADD COLUMN "refundDueAmount" DECIMAL(18,2) NOT NULL DEFAULT 0
  CHECK ("refundDueAmount" >= 0 AND "refundDueAmount" <= -"grossAmount");
CREATE INDEX "InvoiceCancellationBooking_customer_credit_idx" ON "InvoiceCancellationBooking"("organizationId")
  WHERE "refundDueAmount" > 0;

CREATE FUNCTION invoice_cancellation_received(org_id TEXT, invoice_id TEXT) RETURNS NUMERIC
LANGUAGE SQL STABLE AS $$
  SELECT COALESCE(SUM(CASE WHEN "kind" = 'RECEIPT' THEN "amount" ELSE -"amount" END),0)
  FROM "InvoicePayment" WHERE "organizationId"=org_id AND "invoiceId"=invoice_id;
$$;
CREATE FUNCTION invoice_cancellation_payments_valid(org_id TEXT, invoice_id TEXT) RETURNS BOOLEAN
LANGUAGE SQL STABLE AS $$
  SELECT (SELECT COUNT(*) FROM "InvoicePayment" WHERE "organizationId"=org_id AND "invoiceId"=invoice_id) <= 1000
    AND NOT EXISTS (
      SELECT 1 FROM "InvoicePayment" r WHERE r."organizationId"=org_id AND r."invoiceId"=invoice_id
        AND r."kind"='REVERSAL' AND NOT EXISTS (
          SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId"=org_id AND p."invoiceId"=invoice_id
            AND p."id"=r."reversalOfId" AND p."kind"='RECEIPT' AND p."amount"=r."amount"
            AND p."paymentDate"=r."paymentDate" AND p."method"=r."method" AND p."reference"=r."reference"
            AND LENGTH(TRIM(COALESCE(r."note",''))) >= 5
        )
    ) AND EXISTS (SELECT 1 FROM "Invoice" i WHERE i."organizationId"=org_id AND i."id"=invoice_id
      AND i."currency"='EUR' AND i."totalAmount">0
      AND invoice_cancellation_received(org_id,invoice_id) BETWEEN 0 AND i."totalAmount");
$$;


CREATE OR REPLACE FUNCTION invoice_cancellation_draft_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original_status TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'invoice_cancellation_draft_immutable' USING ERRCODE = '23514';
  END IF;
  SELECT "status"::text INTO original_status FROM "Invoice"
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF original_status IS NULL OR original_status NOT IN ('SENT','OVERDUE','PAID')
    OR (original_status = 'PAID' AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "organizationId"=NEW."organizationId" AND "invoiceId"=NEW."invoiceId"))
    OR (invoice_cancellation_received(NEW."organizationId",NEW."invoiceId") > 0 AND NEW."settlementPolicy" <> 'CUSTOMER_BALANCE_V1')
    OR NOT EXISTS (SELECT 1 FROM "InvoiceDispatch" WHERE "organizationId" = NEW."organizationId"
      AND "releaseInvoiceId" = NEW."invoiceId" AND "status" = 'SENT' AND "sentAt" IS NOT NULL)
    OR NOT invoice_cancellation_payments_valid(NEW."organizationId", NEW."invoiceId") THEN
    RAISE EXCEPTION 'invoice_cancellation_source_locked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION invoice_cancellation_approval_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original_status TEXT;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'invoice_cancellation_approval_immutable' USING ERRCODE = '23514';
  END IF;
  SELECT "status"::text INTO original_status FROM "Invoice"
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF original_status IS NULL OR original_status NOT IN ('SENT','OVERDUE','PAID')
    OR (original_status = 'PAID' AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "organizationId"=NEW."organizationId" AND "invoiceId"=NEW."invoiceId"))
    OR (invoice_cancellation_received(NEW."organizationId",NEW."invoiceId") > 0 AND NOT EXISTS (
      SELECT 1 FROM "InvoiceCancellationDraft" WHERE "organizationId"=NEW."organizationId" AND "invoiceId"=NEW."invoiceId" AND "id"=NEW."draftId" AND "settlementPolicy"='CUSTOMER_BALANCE_V1'))
    OR NOT invoice_cancellation_payments_valid(NEW."organizationId", NEW."invoiceId") THEN
    RAISE EXCEPTION 'invoice_cancellation_source_locked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION invoice_cancellation_booking_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original "Invoice"%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'invoice_cancellation_booking_immutable' USING ERRCODE = '23514'; END IF;
  SELECT * INTO original FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF NOT FOUND OR original."status" NOT IN ('SENT','OVERDUE','PAID') OR original."currency" <> 'EUR'
    OR original."subtotalAmount" <> -NEW."netAmount" OR original."taxAmount" <> -NEW."taxAmount" OR original."totalAmount" <> -NEW."grossAmount"
    OR NOT EXISTS (SELECT 1 FROM "InvoiceCancellationApproval" WHERE "organizationId" = NEW."organizationId"
      AND "invoiceId" = NEW."invoiceId" AND "approvedAt" <= NEW."bookedAt")
    OR NEW."refundDueAmount" <> invoice_cancellation_received(NEW."organizationId",NEW."invoiceId")
    OR (original."status" = 'PAID' AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "organizationId"=NEW."organizationId" AND "invoiceId"=NEW."invoiceId"))
    OR (NEW."refundDueAmount" > 0 AND NOT EXISTS (
      SELECT 1 FROM "InvoiceCancellationDraft" WHERE "organizationId"=NEW."organizationId" AND "invoiceId"=NEW."invoiceId" AND "settlementPolicy"='CUSTOMER_BALANCE_V1'))
    OR NOT invoice_cancellation_payments_valid(NEW."organizationId", NEW."invoiceId")
  THEN RAISE EXCEPTION 'invoice_cancellation_booking_blocked' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END $$;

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
  IF entry_count > 0 AND (NEW."totalAmount" <> OLD."totalAmount" OR NEW."currency" <> OLD."currency" OR NEW."organizationId" <> OLD."organizationId" OR NEW."id" <> OLD."id"
    OR NEW."status" NOT IN ('SENT', 'OVERDUE', 'PAID') OR (NEW."status" = 'PAID') <> (ROUND(NEW."totalAmount", 2) = received)) THEN
    RAISE EXCEPTION 'invoice_payment_header_locked';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION "invoice_payment_final_status_guard"() RETURNS trigger AS $$
DECLARE inv "Invoice"%ROWTYPE; received DECIMAL;
BEGIN
  SELECT * INTO inv FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId";
  SELECT COALESCE(SUM(CASE WHEN "kind" = 'RECEIPT' THEN "amount" ELSE -"amount" END), 0) INTO received
    FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId";
  IF inv."status" = 'CANCELLED' AND inv."currency" = 'EUR'
    AND EXISTS (SELECT 1 FROM "InvoiceCancellationBooking" WHERE "organizationId" = inv."organizationId" AND "invoiceId" = inv."id" AND "refundDueAmount" = invoice_cancellation_received(inv."organizationId",inv."id"))
    AND invoice_cancellation_payments_valid(inv."organizationId", inv."id") THEN
    RETURN NEW;
  END IF;
  IF inv."status" NOT IN ('SENT', 'OVERDUE', 'PAID') OR received < 0 OR received > ROUND(inv."totalAmount", 2)
    OR (inv."status" = 'PAID') <> (received = ROUND(inv."totalAmount", 2)) THEN
    RAISE EXCEPTION 'invoice_payment_final_status_inconsistent';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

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
        AND NOT (OLD."status"::text IN ('SENT','OVERDUE','PAID') AND NEW."status"::text = 'CANCELLED' AND EXISTS (
          SELECT 1 FROM "InvoiceCancellationBooking" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."id")))) THEN
      RAISE EXCEPTION 'invoice_release_source_locked' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."status"::text = 'RELEASED' THEN
    RAISE EXCEPTION 'invoice_release_evidence_required' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
