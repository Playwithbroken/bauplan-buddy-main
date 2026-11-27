-- Preserve the imported origin independently of later LINK/UNLINK corrections.
ALTER TABLE "InvoiceRefund" ADD COLUMN "sourceBankEntryId" TEXT;
ALTER TABLE "InvoiceRefund" ADD CONSTRAINT "InvoiceRefund_bank_source_fkey" FOREIGN KEY ("organizationId", "sourceBankEntryId") REFERENCES "BankStatementEntry"("organizationId", "id") ON DELETE RESTRICT;
ALTER TABLE "InvoiceRefund" ADD CONSTRAINT "InvoiceRefund_bank_source_kind_check" CHECK ("sourceBankEntryId" IS NULL OR ("kind" = 'REFUND' AND "method" = 'BANK_TRANSFER'));
CREATE INDEX "InvoiceRefund_organizationId_sourceBankEntryId_idx" ON "InvoiceRefund"("organizationId", "sourceBankEntryId");

CREATE FUNCTION "invoice_refund_bank_source_guard"() RETURNS trigger AS $$
DECLARE bank "BankStatementEntry"%ROWTYPE;
BEGIN
  IF NEW."kind" <> 'REFUND' OR NEW."method" <> 'BANK_TRANSFER' THEN RETURN NEW; END IF;
  PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  -- Conservative duplicate review also protects a concurrent manual entry.
  IF EXISTS (SELECT 1 FROM "InvoiceRefund" p WHERE p."organizationId" = NEW."organizationId" AND p."invoiceId" = NEW."invoiceId" AND p."kind" = 'REFUND' AND p."method" = 'BANK_TRANSFER' AND p."amount" = NEW."amount" AND p."paymentDate" = NEW."paymentDate" AND (NEW."sourceBankEntryId" IS NOT NULL OR p."sourceBankEntryId" IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM "InvoiceRefund" r WHERE r."reversalOfId" = p."id")) THEN RAISE EXCEPTION 'invoice_refund_bank_duplicate_review'; END IF;
  IF NEW."sourceBankEntryId" IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."sourceBankEntryId" FOR UPDATE;
  IF NOT FOUND OR bank."currency" <> 'EUR' OR bank."amount" >= 0 OR NEW."amount" <> -bank."amount" OR NEW."paymentDate" <> bank."bookingDate" OR NEW."reference" <> ('Bankimport ' || bank."bookingId") THEN RAISE EXCEPTION 'bank_refund_source_invalid'; END IF;
  IF EXISTS (SELECT 1 FROM "InvoiceRefund" p WHERE p."organizationId" = NEW."organizationId" AND p."sourceBankEntryId" = bank."id" AND NOT EXISTS (SELECT 1 FROM "InvoiceRefund" r WHERE r."reversalOfId" = p."id")) THEN RAISE EXCEPTION 'bank_refund_source_already_recorded'; END IF;
  IF EXISTS (SELECT 1 FROM "BankRefundMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."entryId" = bank."id" AND e."kind" = 'LINK' AND NOT EXISTS (SELECT 1 FROM "BankRefundMatchEvent" r WHERE r."reversalOfId" = e."id")) THEN RAISE EXCEPTION 'bank_refund_source_already_linked'; END IF;
  IF (SELECT COUNT(*) FROM "BankRefundMatchEvent" WHERE "organizationId" = NEW."organizationId" AND "entryId" = bank."id" AND "kind" = 'LINK') >= 100 THEN RAISE EXCEPTION 'bank_match_link_limit'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "InvoiceRefund_source_bank_guard" BEFORE INSERT ON "InvoiceRefund" FOR EACH ROW EXECUTE FUNCTION "invoice_refund_bank_source_guard"();

CREATE FUNCTION "bank_match_refund_origin_guard"() RETURNS trigger AS $$
DECLARE refund "InvoiceRefund"%ROWTYPE;
BEGIN
  IF NEW."kind" <> 'LINK' THEN RETURN NEW; END IF;
  PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  PERFORM 1 FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."entryId" FOR UPDATE;
  SELECT * INTO refund FROM "InvoiceRefund" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."refundId";
  IF refund."sourceBankEntryId" IS NOT NULL AND refund."sourceBankEntryId" <> NEW."entryId" THEN RAISE EXCEPTION 'bank_match_refund_origin_mismatch'; END IF;
  IF EXISTS (SELECT 1 FROM "InvoiceRefund" p WHERE p."organizationId" = NEW."organizationId" AND p."sourceBankEntryId" = NEW."entryId" AND p."id" <> NEW."refundId" AND NOT EXISTS (SELECT 1 FROM "InvoiceRefund" r WHERE r."reversalOfId" = p."id")) THEN RAISE EXCEPTION 'bank_refund_source_already_recorded'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "BankRefundMatchEvent_origin_guard" BEFORE INSERT ON "BankRefundMatchEvent" FOR EACH ROW EXECUTE FUNCTION "bank_match_refund_origin_guard"();

-- A sourced refund cannot commit without its matching proof in the SAME transaction.
CREATE FUNCTION "invoice_refund_bank_source_final_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."sourceBankEntryId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "BankRefundMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."entryId" = NEW."sourceBankEntryId" AND e."invoiceId" = NEW."invoiceId" AND e."refundId" = NEW."id" AND e."kind" = 'LINK' AND e."recordedBy" = NEW."recordedBy" AND e."idempotencyKey" = NEW."idempotencyKey" AND e."requestHash" = NEW."requestHash" AND NOT EXISTS (SELECT 1 FROM "BankRefundMatchEvent" r WHERE r."reversalOfId" = e."id")) THEN RAISE EXCEPTION 'bank_refund_matching_proof_required'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "InvoiceRefund_bank_source_final_guard" AFTER INSERT ON "InvoiceRefund" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "invoice_refund_bank_source_final_guard"();
