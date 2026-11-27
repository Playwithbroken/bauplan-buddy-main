CREATE TYPE "InvoicePaymentKind" AS ENUM ('RECEIPT', 'REVERSAL');
CREATE UNIQUE INDEX "User_organizationId_id_key" ON "User"("organizationId", "id");
CREATE TABLE "InvoicePayment" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "kind" "InvoicePaymentKind" NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "paymentDate" DATE NOT NULL,
  "method" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "note" TEXT,
  "reversalOfId" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoicePayment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InvoicePayment_amount_check" CHECK ("amount" > 0),
  CONSTRAINT "InvoicePayment_kind_check" CHECK (("kind" = 'RECEIPT' AND "reversalOfId" IS NULL) OR ("kind" = 'REVERSAL' AND "reversalOfId" IS NOT NULL)),
  CONSTRAINT "InvoicePayment_method_check" CHECK ("method" IN ('BANK_TRANSFER', 'CASH', 'CARD', 'OTHER')),
  CONSTRAINT "InvoicePayment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "InvoicePayment_invoice_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "Invoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "InvoicePayment_actor_fkey" FOREIGN KEY ("organizationId", "recordedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "InvoicePayment_organizationId_invoiceId_id_key" ON "InvoicePayment"("organizationId", "invoiceId", "id");
CREATE UNIQUE INDEX "InvoicePayment_organizationId_idempotencyKey_key" ON "InvoicePayment"("organizationId", "idempotencyKey");
CREATE UNIQUE INDEX "InvoicePayment_reversalOfId_key" ON "InvoicePayment"("reversalOfId");
CREATE INDEX "InvoicePayment_organizationId_invoiceId_createdAt_idx" ON "InvoicePayment"("organizationId", "invoiceId", "createdAt");
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_reversal_fkey" FOREIGN KEY ("organizationId", "invoiceId", "reversalOfId") REFERENCES "InvoicePayment"("organizationId", "invoiceId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE FUNCTION "invoice_payment_immutable"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'invoice_payment_is_immutable_use_reversal';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "InvoicePayment_immutable_update" BEFORE UPDATE ON "InvoicePayment" FOR EACH ROW EXECUTE FUNCTION "invoice_payment_immutable"();
CREATE TRIGGER "InvoicePayment_immutable_delete" BEFORE DELETE ON "InvoicePayment" FOR EACH ROW EXECUTE FUNCTION "invoice_payment_immutable"();
-- Enforce the same balance and provenance even when a writer bypasses the HTTP route.
CREATE FUNCTION "invoice_payment_insert_guard"() RETURNS trigger AS $$
DECLARE
  inv "Invoice"%ROWTYPE;
  original "InvoicePayment"%ROWTYPE;
  received DECIMAL;
  entry_count INTEGER;
  receipt_count INTEGER;
BEGIN
  SELECT * INTO inv FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE "id" = NEW."recordedBy" AND "organizationId" = NEW."organizationId" AND "status" = 'ACTIVE' AND "role" IN ('ADMIN', 'MANAGER')) THEN
    RAISE EXCEPTION 'invoice_payment_actor_invalid';
  END IF;
  IF NOT FOUND OR inv."currency" <> 'EUR' OR ROUND(inv."totalAmount", 2) <= 0 OR inv."status" NOT IN ('SENT', 'OVERDUE', 'PAID') THEN
    RAISE EXCEPTION 'invoice_payment_invoice_not_recordable';
  END IF;
  SELECT COUNT(*), COUNT(*) FILTER (WHERE "kind" = 'RECEIPT'), COALESCE(SUM(CASE WHEN "kind" = 'RECEIPT' THEN "amount" ELSE -"amount" END), 0) INTO entry_count, receipt_count, received
    FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId";
  IF entry_count >= 1000 THEN RAISE EXCEPTION 'invoice_payment_limit'; END IF;
  IF NEW."kind" = 'RECEIPT' THEN
    IF receipt_count >= 500 THEN RAISE EXCEPTION 'invoice_payment_receipt_limit'; END IF;
    IF inv."status" = 'PAID' OR NEW."amount" > ROUND(inv."totalAmount", 2) - received
      OR NEW."paymentDate" < inv."issueDate"::date OR NEW."paymentDate" > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Berlin')::date THEN
      RAISE EXCEPTION 'invoice_payment_balance_or_date_invalid';
    END IF;
    IF EXISTS (SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId" = NEW."organizationId" AND p."invoiceId" = NEW."invoiceId"
      AND p."kind" = 'RECEIPT' AND p."amount" = NEW."amount" AND p."paymentDate" = NEW."paymentDate" AND p."method" = NEW."method"
      AND LOWER(p."reference") = LOWER(NEW."reference") AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")) THEN
      RAISE EXCEPTION 'invoice_payment_duplicate';
    END IF;
  ELSE
    SELECT * INTO original FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId" AND "id" = NEW."reversalOfId";
    IF NOT FOUND OR original."kind" <> 'RECEIPT' OR original."amount" <> NEW."amount" OR original."paymentDate" <> NEW."paymentDate"
      OR original."method" <> NEW."method" OR original."reference" <> NEW."reference" OR LENGTH(TRIM(COALESCE(NEW."note", ''))) < 5 THEN
      RAISE EXCEPTION 'invoice_payment_reversal_invalid';
    END IF;
  END IF;
  IF LENGTH(TRIM(NEW."reference")) < 3 OR LENGTH(NEW."reference") > 200 OR LENGTH(COALESCE(NEW."note", '')) > 1000 THEN RAISE EXCEPTION 'invoice_payment_reference_invalid'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "InvoicePayment_insert_guard" BEFORE INSERT ON "InvoicePayment" FOR EACH ROW EXECUTE FUNCTION "invoice_payment_insert_guard"();
CREATE FUNCTION "invoice_payment_header_guard"() RETURNS trigger AS $$
DECLARE received DECIMAL; entry_count INTEGER;
BEGIN
  SELECT COUNT(*), COALESCE(SUM(CASE WHEN "kind" = 'RECEIPT' THEN "amount" ELSE -"amount" END), 0) INTO entry_count, received
    FROM "InvoicePayment" WHERE "organizationId" = OLD."organizationId" AND "invoiceId" = OLD."id";
  IF entry_count > 0 AND (NEW."totalAmount" <> OLD."totalAmount" OR NEW."currency" <> OLD."currency" OR NEW."organizationId" <> OLD."organizationId" OR NEW."id" <> OLD."id"
    OR NEW."status" NOT IN ('SENT', 'OVERDUE', 'PAID') OR (NEW."status" = 'PAID') <> (ROUND(NEW."totalAmount", 2) = received)) THEN
    RAISE EXCEPTION 'invoice_payment_header_locked';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "Invoice_payment_header_guard" BEFORE UPDATE ON "Invoice" FOR EACH ROW EXECUTE FUNCTION "invoice_payment_header_guard"();
-- A full receipt and its PAID transition must commit together. Intermediate
-- states inside the transaction are allowed, an inconsistent final state is not.
CREATE FUNCTION "invoice_payment_final_status_guard"() RETURNS trigger AS $$
DECLARE inv "Invoice"%ROWTYPE; received DECIMAL;
BEGIN
  SELECT * INTO inv FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId";
  SELECT COALESCE(SUM(CASE WHEN "kind" = 'RECEIPT' THEN "amount" ELSE -"amount" END), 0) INTO received
    FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId";
  IF inv."status" NOT IN ('SENT', 'OVERDUE', 'PAID') OR received < 0 OR received > ROUND(inv."totalAmount", 2)
    OR (inv."status" = 'PAID') <> (received = ROUND(inv."totalAmount", 2)) THEN
    RAISE EXCEPTION 'invoice_payment_final_status_inconsistent';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "InvoicePayment_final_status_guard" AFTER INSERT ON "InvoicePayment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoice_payment_final_status_guard"();
