-- Preserve the imported origin independently of later LINK/UNLINK corrections.
ALTER TABLE "InvoicePayment" ADD COLUMN "sourceBankEntryId" TEXT;
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_bank_source_fkey" FOREIGN KEY ("organizationId", "sourceBankEntryId") REFERENCES "BankStatementEntry"("organizationId", "id") ON DELETE RESTRICT;
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_bank_source_kind_check" CHECK ("sourceBankEntryId" IS NULL OR ("kind" = 'RECEIPT' AND "method" = 'BANK_TRANSFER'));
CREATE INDEX "InvoicePayment_organizationId_sourceBankEntryId_idx" ON "InvoicePayment"("organizationId", "sourceBankEntryId");

CREATE FUNCTION "invoice_payment_bank_source_guard"() RETURNS trigger AS $$
DECLARE bank "BankStatementEntry"%ROWTYPE;
BEGIN
  IF NEW."kind" <> 'RECEIPT' OR NEW."method" <> 'BANK_TRANSFER' THEN RETURN NEW; END IF;
  PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  -- Conservative duplicate review also protects a concurrent manual entry.
  IF EXISTS (SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId" = NEW."organizationId" AND p."invoiceId" = NEW."invoiceId" AND p."kind" = 'RECEIPT' AND p."method" = 'BANK_TRANSFER' AND p."amount" = NEW."amount" AND p."paymentDate" = NEW."paymentDate" AND (NEW."sourceBankEntryId" IS NOT NULL OR p."sourceBankEntryId" IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")) THEN RAISE EXCEPTION 'invoice_payment_bank_duplicate_review'; END IF;
  IF NEW."sourceBankEntryId" IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."sourceBankEntryId" FOR UPDATE;
  IF NOT FOUND OR bank."currency" <> 'EUR' OR bank."amount" <= 0 OR NEW."amount" <> bank."amount" OR NEW."paymentDate" <> bank."bookingDate" OR NEW."reference" <> ('Bankimport ' || bank."bookingId") THEN RAISE EXCEPTION 'bank_receipt_source_invalid'; END IF;
  IF EXISTS (SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId" = NEW."organizationId" AND p."sourceBankEntryId" = bank."id" AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")) THEN RAISE EXCEPTION 'bank_receipt_source_already_recorded'; END IF;
  IF EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."entryId" = bank."id" AND e."kind" = 'LINK' AND NOT EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" r WHERE r."reversalOfId" = e."id")) THEN RAISE EXCEPTION 'bank_receipt_source_already_linked'; END IF;
  IF (SELECT COUNT(*) FROM "BankPaymentMatchEvent" WHERE "organizationId" = NEW."organizationId" AND "entryId" = bank."id" AND "kind" = 'LINK') >= 100 THEN RAISE EXCEPTION 'bank_match_link_limit'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "InvoicePayment_source_bank_guard" BEFORE INSERT ON "InvoicePayment" FOR EACH ROW EXECUTE FUNCTION "invoice_payment_bank_source_guard"();

CREATE FUNCTION "bank_match_receipt_origin_guard"() RETURNS trigger AS $$
DECLARE receipt "InvoicePayment"%ROWTYPE;
BEGIN
  IF NEW."kind" <> 'LINK' THEN RETURN NEW; END IF;
  PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  PERFORM 1 FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."entryId" FOR UPDATE;
  SELECT * INTO receipt FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."paymentId";
  IF receipt."sourceBankEntryId" IS NOT NULL AND receipt."sourceBankEntryId" <> NEW."entryId" THEN RAISE EXCEPTION 'bank_match_receipt_origin_mismatch'; END IF;
  IF EXISTS (SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId" = NEW."organizationId" AND p."sourceBankEntryId" = NEW."entryId" AND p."id" <> NEW."paymentId" AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")) THEN RAISE EXCEPTION 'bank_receipt_source_already_recorded'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "BankPaymentMatchEvent_origin_guard" BEFORE INSERT ON "BankPaymentMatchEvent" FOR EACH ROW EXECUTE FUNCTION "bank_match_receipt_origin_guard"();

-- A sourced receipt cannot commit without its matching proof in the SAME transaction.
CREATE FUNCTION "invoice_payment_bank_source_final_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."sourceBankEntryId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."entryId" = NEW."sourceBankEntryId" AND e."invoiceId" = NEW."invoiceId" AND e."paymentId" = NEW."id" AND e."kind" = 'LINK' AND e."recordedBy" = NEW."recordedBy" AND e."idempotencyKey" = NEW."idempotencyKey" AND e."requestHash" = NEW."requestHash" AND NOT EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" r WHERE r."reversalOfId" = e."id")) THEN RAISE EXCEPTION 'bank_receipt_matching_proof_required'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "InvoicePayment_bank_source_final_guard" AFTER INSERT ON "InvoicePayment" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoice_payment_bank_source_final_guard"();
