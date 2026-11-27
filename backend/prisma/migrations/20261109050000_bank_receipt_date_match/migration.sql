BEGIN;
ALTER TABLE "BankPaymentMatchEvent" ADD COLUMN "reviewedPaymentDate" DATE;

CREATE OR REPLACE FUNCTION "bank_payment_match_guard"() RETURNS trigger AS $$
DECLARE bank "BankStatementEntry"%ROWTYPE; receipt "InvoicePayment"%ROWTYPE; original "BankPaymentMatchEvent"%ROWTYPE; events INTEGER; links INTEGER;
BEGIN
  -- Same lock order in API, SQL and payment reversal: invoice first, bank entry second.
  PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."entryId" FOR UPDATE;
  IF NOT FOUND OR bank."currency" <> 'EUR' OR bank."amount" <= 0 THEN RAISE EXCEPTION 'bank_match_entry_invalid'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE "id" = NEW."recordedBy" AND "organizationId" = NEW."organizationId" AND "status" = 'ACTIVE' AND "role" IN ('ADMIN', 'MANAGER')) THEN RAISE EXCEPTION 'bank_match_actor_invalid'; END IF;
  SELECT * INTO receipt FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId" AND "id" = NEW."paymentId";
  IF NOT FOUND OR receipt."kind" <> 'RECEIPT' OR receipt."method" <> 'BANK_TRANSFER' OR receipt."amount" <> bank."amount" THEN RAISE EXCEPTION 'bank_match_receipt_invalid'; END IF;
  IF receipt."paymentDate" = bank."bookingDate" THEN
    IF NEW."reviewedPaymentDate" IS NOT NULL THEN RAISE EXCEPTION 'bank_match_date_review_invalid'; END IF;
  ELSIF NEW."reviewedPaymentDate" IS DISTINCT FROM receipt."paymentDate"
    OR abs(receipt."paymentDate" - bank."bookingDate") > 7 OR receipt."sourceBankEntryId" IS NOT NULL THEN
    RAISE EXCEPTION 'bank_match_date_review_invalid';
  END IF;
  SELECT COUNT(*), COUNT(*) FILTER (WHERE "kind" = 'LINK') INTO events, links FROM "BankPaymentMatchEvent" WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId";
  IF events >= 200 THEN RAISE EXCEPTION 'bank_match_limit'; END IF;
  IF NEW."kind" = 'LINK' THEN
    IF links >= 100 THEN RAISE EXCEPTION 'bank_match_link_limit'; END IF;
    IF EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "reversalOfId" = receipt."id") THEN RAISE EXCEPTION 'bank_match_receipt_reversed'; END IF;
    IF EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."kind" = 'LINK' AND (e."entryId" = NEW."entryId" OR e."paymentId" = NEW."paymentId") AND NOT EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" r WHERE r."reversalOfId" = e."id")) THEN RAISE EXCEPTION 'bank_match_already_linked'; END IF;
    IF NEW."paymentReference" <> receipt."reference" OR NOT EXISTS (SELECT 1 FROM "Invoice" i JOIN "BusinessPartner" c ON c."id" = i."customerId" AND c."organizationId" = i."organizationId" JOIN "Project" p ON p."id" = i."projectId" AND p."organizationId" = i."organizationId" WHERE i."id" = NEW."invoiceId" AND i."organizationId" = NEW."organizationId" AND i."currency" = 'EUR' AND i."totalAmount" > 0 AND i."status" IN ('SENT', 'OVERDUE', 'PAID') AND i."number" = NEW."invoiceNumber" AND c."legalName" = NEW."customerName") THEN RAISE EXCEPTION 'bank_match_snapshot_invalid'; END IF;
  ELSE
    SELECT * INTO original FROM "BankPaymentMatchEvent" WHERE "id" = NEW."reversalOfId" AND "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId" AND "invoiceId" = NEW."invoiceId" AND "paymentId" = NEW."paymentId" AND "kind" = 'LINK';
    IF NOT FOUND OR EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" WHERE "reversalOfId" = original."id") OR NEW."invoiceNumber" <> original."invoiceNumber" OR NEW."customerName" <> original."customerName" OR NEW."paymentReference" <> original."paymentReference" OR NEW."reviewedPaymentDate" IS DISTINCT FROM original."reviewedPaymentDate" THEN RAISE EXCEPTION 'bank_match_unlink_invalid'; END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
COMMIT;
