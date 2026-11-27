BEGIN;

CREATE TABLE "BankReceiptAllocation" (
  "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, "entryId" TEXT NOT NULL,
  "kind" TEXT NOT NULL, "reversalOfId" TEXT UNIQUE,
  "sourceSha256" TEXT NOT NULL CHECK ("sourceSha256" ~ '^[a-f0-9]{64}$'),
  "reviewFingerprint" TEXT NOT NULL CHECK ("reviewFingerprint" ~ '^[a-f0-9]{64}$'),
  "reason" TEXT NOT NULL CHECK (length(btrim("reason")) BETWEEN 5 AND 1000),
  "idempotencyKey" TEXT NOT NULL CHECK ("idempotencyKey" ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'),
  "requestHash" TEXT NOT NULL CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  "recordedBy" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (("kind" = 'BOOK' AND "reversalOfId" IS NULL) OR ("kind" = 'REVERSAL' AND "reversalOfId" IS NOT NULL)),
  UNIQUE ("organizationId", "id"), UNIQUE ("organizationId", "entryId", "id"), UNIQUE ("organizationId", "idempotencyKey"),
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId", "entryId") REFERENCES "BankStatementEntry"("organizationId", "id") ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId", "recordedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId", "entryId", "reversalOfId") REFERENCES "BankReceiptAllocation"("organizationId", "entryId", "id") ON DELETE RESTRICT
);
CREATE INDEX "BankReceiptAllocation_scope_idx" ON "BankReceiptAllocation"("organizationId", "entryId", "createdAt", "id");
CREATE TRIGGER "BankReceiptAllocation_immutable" BEFORE UPDATE OR DELETE ON "BankReceiptAllocation"
FOR EACH ROW EXECUTE FUNCTION "bank_statement_immutable"();

ALTER TABLE "InvoicePayment" ADD COLUMN "allocationId" TEXT;
ALTER TABLE "InvoicePayment" ADD FOREIGN KEY ("organizationId", "allocationId") REFERENCES "BankReceiptAllocation"("organizationId", "id") ON DELETE RESTRICT;
ALTER TABLE "InvoicePayment" ADD CHECK ("allocationId" IS NULL OR "sourceBankEntryId" IS NULL);
CREATE UNIQUE INDEX "InvoicePayment_allocationId_invoiceId_key" ON "InvoicePayment"("allocationId", "invoiceId");

CREATE FUNCTION bank_receipt_allocation_active(org TEXT, entry TEXT) RETURNS BOOLEAN LANGUAGE sql AS $$
  SELECT EXISTS (SELECT 1 FROM "BankReceiptAllocation" a WHERE a."organizationId" = org AND a."entryId" = entry AND a."kind" = 'BOOK'
    AND NOT EXISTS (SELECT 1 FROM "BankReceiptAllocation" r WHERE r."reversalOfId" = a."id"));
$$;

CREATE FUNCTION bank_receipt_allocation_payment_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a "BankReceiptAllocation"%ROWTYPE; bank "BankStatementEntry"%ROWTYPE; original_allocation TEXT;
BEGIN
  PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF NEW."sourceBankEntryId" IS NOT NULL THEN
    PERFORM 1 FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."sourceBankEntryId" FOR UPDATE;
    IF bank_receipt_allocation_active(NEW."organizationId", NEW."sourceBankEntryId") THEN RAISE EXCEPTION 'bank_receipt_allocation_occupied'; END IF;
  END IF;
  IF NEW."kind" = 'REVERSAL' THEN
    SELECT "allocationId" INTO original_allocation FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId" AND "id" = NEW."reversalOfId";
    IF original_allocation IS NOT NULL AND NEW."allocationId" IS NULL THEN RAISE EXCEPTION 'invoice_payment_reverse_allocation_together'; END IF;
  END IF;
  IF NEW."allocationId" IS NOT NULL THEN
    SELECT * INTO a FROM "BankReceiptAllocation" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."allocationId";
    SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId" = a."organizationId" AND "id" = a."entryId" FOR UPDATE;
    IF a."id" IS NULL OR bank."id" IS NULL OR NEW."method" <> 'BANK_TRANSFER' OR NEW."paymentDate" <> bank."bookingDate"
      OR NEW."reference" <> 'Bankimport ' || bank."bookingId" OR NEW."recordedBy" <> a."recordedBy" OR NEW."requestHash" <> a."requestHash" OR NEW."note" IS DISTINCT FROM a."reason"
      OR (NEW."kind" = 'RECEIPT' AND a."kind" <> 'BOOK')
      OR (NEW."kind" = 'REVERSAL' AND (a."kind" <> 'REVERSAL' OR original_allocation IS DISTINCT FROM a."reversalOfId")) THEN
      RAISE EXCEPTION 'bank_receipt_allocation_payment_invalid';
    END IF;
  END IF;
  IF NEW."kind" = 'RECEIPT' AND NEW."method" = 'BANK_TRANSFER' AND EXISTS (
    SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId" = NEW."organizationId" AND p."invoiceId" = NEW."invoiceId"
      AND p."kind" = 'RECEIPT' AND p."method" = 'BANK_TRANSFER' AND p."amount" = NEW."amount"
      AND ((NEW."allocationId" IS NOT NULL AND abs(p."paymentDate" - NEW."paymentDate") <= 7) OR (p."allocationId" IS NOT NULL AND p."paymentDate" = NEW."paymentDate"))
      AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")
  ) THEN RAISE EXCEPTION 'invoice_payment_bank_duplicate_review'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoicePayment_allocation_guard" BEFORE INSERT ON "InvoicePayment" FOR EACH ROW EXECUTE FUNCTION bank_receipt_allocation_payment_guard();

CREATE FUNCTION bank_receipt_allocation_match_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."kind" = 'LINK' THEN
    PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
    PERFORM 1 FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."entryId" FOR UPDATE;
    IF bank_receipt_allocation_active(NEW."organizationId", NEW."entryId") OR EXISTS (
      SELECT 1 FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."paymentId" AND "allocationId" IS NOT NULL
    ) THEN RAISE EXCEPTION 'bank_receipt_allocation_occupied'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "BankPaymentMatchEvent_allocation_guard" BEFORE INSERT ON "BankPaymentMatchEvent" FOR EACH ROW EXECUTE FUNCTION bank_receipt_allocation_match_guard();

CREATE FUNCTION bank_receipt_allocation_final_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a "BankReceiptAllocation"%ROWTYPE; bank "BankStatementEntry"%ROWTYPE; n INTEGER; total NUMERIC; customers INTEGER;
BEGIN
  IF TG_TABLE_NAME = 'BankReceiptAllocation' THEN a := NEW;
  ELSE SELECT * INTO a FROM "BankReceiptAllocation" WHERE "id" = NEW."allocationId"; END IF;
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId" = a."organizationId" AND "id" = a."entryId" FOR UPDATE;
  IF bank."currency" <> 'EUR' OR bank."amount" <= 0 OR NOT EXISTS (
    SELECT 1 FROM "BankStatementImport" s WHERE s."id" = bank."firstImportId" AND s."organizationId" = a."organizationId" AND s."sourceSha256" = a."sourceSha256"
  ) OR NOT EXISTS (
    SELECT 1 FROM "User" WHERE "id" = a."recordedBy" AND "organizationId" = a."organizationId" AND "status" = 'ACTIVE' AND "role" IN ('ADMIN', 'MANAGER')
  ) THEN RAISE EXCEPTION 'bank_receipt_allocation_source_invalid'; END IF;
  IF (SELECT count(*) FROM "BankReceiptAllocation" WHERE "organizationId" = a."organizationId" AND "entryId" = a."entryId" AND "kind" = 'BOOK') > 50 THEN
    RAISE EXCEPTION 'bank_receipt_allocation_limit';
  END IF;
  SELECT count(*), sum(p."amount"), count(DISTINCT i."customerId") INTO n, total, customers
    FROM "InvoicePayment" p JOIN "Invoice" i ON i."organizationId" = p."organizationId" AND i."id" = p."invoiceId" WHERE p."allocationId" = a."id";
  IF n NOT BETWEEN 2 AND 20 OR total <> bank."amount" THEN RAISE EXCEPTION 'bank_receipt_allocation_incomplete'; END IF;
  IF a."kind" = 'BOOK' THEN
    IF customers <> 1 THEN RAISE EXCEPTION 'bank_receipt_allocation_customer_mismatch'; END IF;
    IF EXISTS (SELECT 1 FROM "BankReceiptAllocation" b WHERE b."organizationId" = a."organizationId" AND b."entryId" = a."entryId" AND b."id" <> a."id" AND b."kind" = 'BOOK'
      AND NOT EXISTS (SELECT 1 FROM "BankReceiptAllocation" r WHERE r."reversalOfId" = b."id"))
      OR EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" e WHERE e."organizationId" = a."organizationId" AND e."entryId" = a."entryId" AND e."kind" = 'LINK'
      AND NOT EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" r WHERE r."reversalOfId" = e."id"))
      OR EXISTS (SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId" = a."organizationId" AND p."sourceBankEntryId" = a."entryId"
      AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")) THEN RAISE EXCEPTION 'bank_receipt_allocation_occupied'; END IF;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM "BankReceiptAllocation" b WHERE b."id" = a."reversalOfId" AND b."kind" = 'BOOK' AND b."sourceSha256" = a."sourceSha256" AND b."reviewFingerprint" = a."reviewFingerprint")
      OR n <> (SELECT count(*) FROM "InvoicePayment" WHERE "allocationId" = a."reversalOfId") THEN RAISE EXCEPTION 'bank_receipt_allocation_reversal_incomplete'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER "BankReceiptAllocation_final_guard" AFTER INSERT ON "BankReceiptAllocation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION bank_receipt_allocation_final_guard();
CREATE CONSTRAINT TRIGGER "InvoicePayment_allocation_final_guard" AFTER INSERT ON "InvoicePayment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
WHEN (NEW."allocationId" IS NOT NULL) EXECUTE FUNCTION bank_receipt_allocation_final_guard();

-- Keep collective reversals possible even when the separate full cancellation pilot is active.
CREATE FUNCTION bank_receipt_allocation_cancellation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."status" <> NEW."status" AND NEW."status" = 'CANCELLED' AND EXISTS (
    SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId" = OLD."organizationId" AND p."invoiceId" = OLD."id" AND p."kind" = 'RECEIPT' AND p."allocationId" IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")
  ) THEN RAISE EXCEPTION 'invoice_payment_reverse_allocation_together'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Invoice_allocation_cancellation_guard" BEFORE UPDATE OF "status" ON "Invoice" FOR EACH ROW EXECUTE FUNCTION bank_receipt_allocation_cancellation_guard();

COMMIT;
