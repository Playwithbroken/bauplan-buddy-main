-- A corrected receipt remains in the ledger with its exact reversing entry.
-- Every entry is checked; a net zero aggregate alone is insufficient.
CREATE FUNCTION invoice_cancellation_payments_clear(org_id TEXT, invoice_id TEXT) RETURNS BOOLEAN
LANGUAGE SQL STABLE AS $$
  SELECT (SELECT COUNT(*) FROM "InvoicePayment" WHERE "organizationId" = org_id AND "invoiceId" = invoice_id) <= 1000
    AND NOT EXISTS (
      SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId" = org_id AND p."invoiceId" = invoice_id AND (
        (p."kind" = 'RECEIPT' AND (p."reversalOfId" IS NOT NULL OR NOT EXISTS (
          SELECT 1 FROM "InvoicePayment" r WHERE r."organizationId" = org_id AND r."invoiceId" = invoice_id
            AND r."kind" = 'REVERSAL' AND r."reversalOfId" = p."id" AND r."amount" = p."amount"
            AND r."paymentDate" = p."paymentDate" AND r."method" = p."method" AND r."reference" = p."reference"
            AND LENGTH(TRIM(COALESCE(r."note", ''))) >= 5
        ))) OR
        (p."kind" = 'REVERSAL' AND NOT EXISTS (
          SELECT 1 FROM "InvoicePayment" o WHERE o."organizationId" = org_id AND o."invoiceId" = invoice_id
            AND o."kind" = 'RECEIPT' AND o."id" = p."reversalOfId" AND o."reversalOfId" IS NULL
            AND o."amount" = p."amount" AND o."paymentDate" = p."paymentDate"
            AND o."method" = p."method" AND o."reference" = p."reference"
        ))
      )
    );
$$;


CREATE OR REPLACE FUNCTION invoice_cancellation_draft_guard() RETURNS trigger LANGUAGE plpgsql AS $$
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
    OR NOT invoice_cancellation_payments_clear(NEW."organizationId", NEW."invoiceId") THEN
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
  IF original_status IS NULL OR original_status NOT IN ('SENT','OVERDUE')
    OR NOT invoice_cancellation_payments_clear(NEW."organizationId", NEW."invoiceId") THEN
    RAISE EXCEPTION 'invoice_cancellation_source_locked' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION invoice_cancellation_booking_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE original "Invoice"%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'invoice_cancellation_booking_immutable' USING ERRCODE = '23514'; END IF;
  SELECT * INTO original FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF NOT FOUND OR original."status" NOT IN ('SENT','OVERDUE') OR original."currency" <> 'EUR'
    OR original."subtotalAmount" <> -NEW."netAmount" OR original."taxAmount" <> -NEW."taxAmount" OR original."totalAmount" <> -NEW."grossAmount"
    OR NOT EXISTS (SELECT 1 FROM "InvoiceCancellationApproval" WHERE "organizationId" = NEW."organizationId"
      AND "invoiceId" = NEW."invoiceId" AND "approvedAt" <= NEW."bookedAt")
    OR NOT invoice_cancellation_payments_clear(NEW."organizationId", NEW."invoiceId")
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
    AND EXISTS (SELECT 1 FROM "InvoiceCancellationBooking" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."id")
    AND invoice_cancellation_payments_clear(NEW."organizationId", NEW."id") THEN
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
    AND EXISTS (SELECT 1 FROM "InvoiceCancellationBooking" WHERE "organizationId" = inv."organizationId" AND "invoiceId" = inv."id")
    AND invoice_cancellation_payments_clear(inv."organizationId", inv."id") THEN
    RETURN NEW;
  END IF;
  IF inv."status" NOT IN ('SENT', 'OVERDUE', 'PAID') OR received < 0 OR received > ROUND(inv."totalAmount", 2)
    OR (inv."status" = 'PAID') <> (received = ROUND(inv."totalAmount", 2)) THEN
    RAISE EXCEPTION 'invoice_payment_final_status_inconsistent';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
