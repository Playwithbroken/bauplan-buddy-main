BEGIN;

ALTER TABLE "BankCamtDetailLinkEvent" ADD CONSTRAINT "BankCamtDetailLinkEvent_receipt_scope_key" UNIQUE ("organizationId", "invoiceId", "id");
ALTER TABLE "InvoicePayment" ADD COLUMN "camtDetailLinkId" TEXT;
ALTER TABLE "InvoicePayment" ADD CONSTRAINT "InvoicePayment_camt_detail_link_fkey"
  FOREIGN KEY ("organizationId", "invoiceId", "camtDetailLinkId") REFERENCES "BankCamtDetailLinkEvent" ("organizationId", "invoiceId", "id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "InvoicePayment" ADD CHECK ("camtDetailLinkId" IS NULL OR
  ("kind" = 'RECEIPT' AND "method" = 'BANK_TRANSFER' AND "sourceBankEntryId" IS NULL AND "allocationId" IS NULL));
CREATE INDEX "InvoicePayment_organizationId_camtDetailLinkId_idx" ON "InvoicePayment" ("organizationId", "camtDetailLinkId");

CREATE FUNCTION guard_camt_detail_receipt() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  linked "BankCamtDetailLinkEvent"%ROWTYPE;
  bank "BankStatementEntry"%ROWTYPE;
  detail_amount TEXT;
BEGIN
  IF NEW."kind" <> 'RECEIPT' OR NEW."method" <> 'BANK_TRANSFER' THEN RETURN NEW; END IF;
  PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  IF EXISTS (
    SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId" = NEW."organizationId" AND p."invoiceId" = NEW."invoiceId"
      AND p."kind" = 'RECEIPT' AND p."method" = 'BANK_TRANSFER' AND p."amount" = NEW."amount"
      AND (NEW."camtDetailLinkId" IS NOT NULL AND abs(p."paymentDate" - NEW."paymentDate") <= 7
        OR p."camtDetailLinkId" IS NOT NULL AND p."paymentDate" = NEW."paymentDate")
      AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")
  ) THEN RAISE EXCEPTION 'invoice_payment_bank_duplicate_review'; END IF;
  IF NEW."camtDetailLinkId" IS NULL THEN RETURN NEW; END IF;

  SELECT * INTO linked FROM "BankCamtDetailLinkEvent"
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."camtDetailLinkId" AND "invoiceId" = NEW."invoiceId";
  SELECT * INTO bank FROM "BankStatementEntry"
    WHERE "organizationId" = NEW."organizationId" AND "id" = linked."entryId" FOR UPDATE;
  detail_amount := bank."camtBatch" -> 'details' -> (linked."detailNumber" - 1) ->> 'amount';
  IF linked."kind" IS DISTINCT FROM 'LINK' OR bank."currency" IS DISTINCT FROM 'EUR' OR bank."amount" <= 0
    OR detail_amount IS DISTINCT FROM NEW."amount"::text OR bank."bookingDate" IS DISTINCT FROM NEW."paymentDate"
    OR NEW."reference" IS DISTINCT FROM ('CAMT ' || bank."bookingId" || ' / ' || linked."detailNumber")
    OR char_length(btrim(COALESCE(NEW."note", ''))) < 5
    OR EXISTS (SELECT 1 FROM "BankCamtDetailLinkEvent" next
      WHERE next."organizationId" = linked."organizationId" AND next."entryId" = linked."entryId"
        AND next."detailNumber" = linked."detailNumber" AND next."revision" > linked."revision") THEN
    RAISE EXCEPTION 'bank_camt_receipt_source_invalid';
  END IF;
  IF EXISTS (
    SELECT 1 FROM "InvoicePayment" p JOIN "BankCamtDetailLinkEvent" e ON e."organizationId" = p."organizationId" AND e."id" = p."camtDetailLinkId"
    WHERE e."organizationId" = linked."organizationId" AND e."entryId" = linked."entryId" AND e."detailNumber" = linked."detailNumber"
      AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")
  ) THEN RAISE EXCEPTION 'bank_camt_receipt_already_recorded'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "InvoicePayment_camt_detail_guard" BEFORE INSERT ON "InvoicePayment"
  FOR EACH ROW EXECUTE FUNCTION guard_camt_detail_receipt();

CREATE FUNCTION guard_camt_receipt_unlink() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- The existing revision trigger has already locked the bank entry.
  IF EXISTS (
    SELECT 1 FROM "InvoicePayment" p JOIN "BankCamtDetailLinkEvent" e ON e."organizationId" = p."organizationId" AND e."id" = p."camtDetailLinkId"
    WHERE e."organizationId" = NEW."organizationId" AND e."entryId" = NEW."entryId" AND e."detailNumber" = NEW."detailNumber"
      AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")
  ) THEN RAISE EXCEPTION 'bank_camt_receipt_reverse_first'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "BankCamtDetailLinkEvent_receipt_guard" BEFORE INSERT ON "BankCamtDetailLinkEvent"
  FOR EACH ROW WHEN (NEW."kind" = 'UNLINK') EXECUTE FUNCTION guard_camt_receipt_unlink();

CREATE FUNCTION guard_camt_receipt_other_bank_match() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."paymentId" AND "camtDetailLinkId" IS NOT NULL)
    THEN RAISE EXCEPTION 'bank_camt_receipt_already_recorded'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "BankPaymentMatchEvent_camt_detail_guard" BEFORE INSERT ON "BankPaymentMatchEvent"
  FOR EACH ROW WHEN (NEW."kind" = 'LINK') EXECUTE FUNCTION guard_camt_receipt_other_bank_match();

COMMIT;
