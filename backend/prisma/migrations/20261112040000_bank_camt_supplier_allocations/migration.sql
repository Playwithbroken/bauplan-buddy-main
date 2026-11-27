BEGIN;

ALTER TABLE "BankCamtDetailLinkEvent" ADD CONSTRAINT "BankCamtDetailLinkEvent_allocation_scope_key" UNIQUE ("organizationId", "entryId", "id");
ALTER TABLE "SupplierBankAllocation" ADD COLUMN "camtDetailLinkId" TEXT, ADD COLUMN "camtReason" TEXT;
ALTER TABLE "SupplierBankAllocation" ADD CONSTRAINT "SupplierBankAllocation_camt_detail_fkey"
  FOREIGN KEY ("organizationId", "entryId", "camtDetailLinkId") REFERENCES "BankCamtDetailLinkEvent" ("organizationId", "entryId", "id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "SupplierBankAllocation" ADD CHECK (num_nonnulls("camtDetailLinkId", "camtReason") = 0 OR (
  num_nonnulls("camtDetailLinkId", "camtReason") = 2 AND char_length(btrim("camtReason")) BETWEEN 5 AND 500 AND "camtReason" !~ '[[:cntrl:]]'
));
CREATE INDEX "SupplierBankAllocation_organizationId_camtDetailLinkId_idx" ON "SupplierBankAllocation" ("organizationId", "camtDetailLinkId");
DROP INDEX "SupplierBankAllocation_active_entry";
CREATE UNIQUE INDEX "SupplierBankAllocation_active_entry" ON "SupplierBankAllocation" ("organizationId", "entryId")
  WHERE "reversedAt" IS NULL AND "camtDetailLinkId" IS NULL;
CREATE UNIQUE INDEX "SupplierBankAllocation_active_camt_detail" ON "SupplierBankAllocation" ("organizationId", "camtDetailLinkId")
  WHERE "reversedAt" IS NULL AND "camtDetailLinkId" IS NOT NULL;
DROP TRIGGER "BankCamtBatch_assignment_guard" ON "SupplierBankAllocation";

CREATE OR REPLACE FUNCTION guard_supplier_allocation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  bank "BankStatementEntry"%ROWTYPE;
  linked "BankCamtDetailLinkEvent"%ROWTYPE;
  bank_amount NUMERIC;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'supplier_bank_allocation_immutable' USING ERRCODE = '23514'; END IF;
  IF TG_OP = 'UPDATE' THEN
    IF OLD."reversedAt" IS NOT NULL OR NEW."reversedAt" IS NULL OR
      (to_jsonb(NEW) - ARRAY['reversedAt','reversedBy','reversalKey','reversalReason']) IS DISTINCT FROM
      (to_jsonb(OLD) - ARRAY['reversedAt','reversedBy','reversalKey','reversalReason']) OR
      NOT EXISTS (SELECT 1 FROM "User" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."reversedBy" AND "status" = 'ACTIVE' AND "role" = 'ADMIN') THEN
      RAISE EXCEPTION 'supplier_bank_allocation_immutable' USING ERRCODE = '23514';
    END IF;
    NEW."reversedAt" := GREATEST(clock_timestamp() AT TIME ZONE 'UTC', OLD."bookedAt");
    RETURN NEW;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtext(NEW."organizationId"), 731001);
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."entryId" FOR UPDATE;
  IF NEW."camtDetailLinkId" IS NULL THEN
    IF bank."camtBatch" IS NOT NULL THEN RAISE EXCEPTION 'bank_camt_batch_review_only' USING ERRCODE = '23514'; END IF;
    bank_amount := bank."amount";
  ELSE
    SELECT * INTO linked FROM "BankCamtDetailLinkEvent" WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId" AND "id" = NEW."camtDetailLinkId";
    IF linked."kind" IS DISTINCT FROM 'LINK' OR linked."supplierInvoiceId" IS NULL
      OR (bank."camtBatch" -> 'details' -> (linked."detailNumber" - 1) ->> 'amount') IS DISTINCT FROM (-NEW."amount")::text
      OR EXISTS (SELECT 1 FROM "BankCamtDetailLinkEvent" newer WHERE newer."organizationId" = linked."organizationId"
        AND newer."entryId" = linked."entryId" AND newer."detailNumber" = linked."detailNumber" AND newer."revision" > linked."revision") THEN
      RAISE EXCEPTION 'supplier_bank_camt_detail_invalid' USING ERRCODE = '23514';
    END IF;
    bank_amount := -NEW."amount";
  END IF;
  IF NEW."reversedAt" IS NOT NULL OR bank."currency" IS DISTINCT FROM 'EUR' OR bank_amount IS DISTINCT FROM -NEW."amount"
    OR NOT EXISTS (SELECT 1 FROM "BankStatementImport" WHERE "organizationId" = NEW."organizationId" AND "id" = bank."firstImportId" AND "sourceSha256" = NEW."sourceSha256")
    OR NOT EXISTS (SELECT 1 FROM "User" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."bookedBy" AND "status" = 'ACTIVE' AND "role" = 'ADMIN' AND "supabaseId" IS NOT NULL)
    OR NOT EXISTS (SELECT 1 FROM "ProcurementImportReceipt" WHERE "organizationId" = NEW."organizationId"
      AND "rolloutAuthorizedAt" IS NOT NULL AND "rolloutRevokedAt" IS NULL AND "writeAuthorizedAt" IS NOT NULL AND "writeRevokedAt" IS NULL) THEN
    RAISE EXCEPTION 'supplier_bank_allocation_evidence_invalid' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM "SupplierBankPayment" WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId" AND "reversedAt" IS NULL
      AND (NEW."camtDetailLinkId" IS NULL OR "camtDetailLinkId" IS NULL OR "camtDetailLinkId" = NEW."camtDetailLinkId"))
    OR EXISTS (SELECT 1 FROM "BankRefundMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."entryId" = NEW."entryId" AND e."kind" = 'LINK'
      AND NOT EXISTS (SELECT 1 FROM "BankRefundMatchEvent" r WHERE r."reversalOfId" = e."id"))
    OR EXISTS (SELECT 1 FROM "BankRefundAllocation" a WHERE a."organizationId" = NEW."organizationId" AND a."entryId" = NEW."entryId" AND a."kind" = 'BOOK'
      AND NOT EXISTS (SELECT 1 FROM "BankRefundAllocation" r WHERE r."reversalOfId" = a."id"))
    OR EXISTS (SELECT 1 FROM "InvoiceRefund" p WHERE p."organizationId" = NEW."organizationId" AND p."sourceBankEntryId" = NEW."entryId"
      AND NOT EXISTS (SELECT 1 FROM "InvoiceRefund" r WHERE r."reversalOfId" = p."id")) THEN
    RAISE EXCEPTION 'supplier_bank_payment_entry_occupied' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION guard_supplier_allocation_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  invoice "SupplierInvoice"%ROWTYPE;
  payable "SupplierInvoicePayableConfirmation"%ROWTYPE;
  bank_day DATE;
  assigned NUMERIC;
  camt_link TEXT;
  bank_entry_id TEXT;
BEGIN
  SELECT * INTO invoice FROM "SupplierInvoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."supplierInvoiceId" FOR UPDATE;
  SELECT b."bookingDate", a."camtDetailLinkId", a."entryId" INTO bank_day, camt_link, bank_entry_id FROM "SupplierBankAllocation" a JOIN "BankStatementEntry" b ON b."organizationId" = a."organizationId" AND b."id" = a."entryId"
    WHERE a."organizationId" = NEW."organizationId" AND a."id" = NEW."allocationId" AND a."reversedAt" IS NULL FOR UPDATE OF a;
  SELECT * INTO payable FROM "SupplierInvoicePayableConfirmation" WHERE "organizationId" = NEW."organizationId" AND "supplierInvoiceId" = NEW."supplierInvoiceId"
    ORDER BY "revision" DESC LIMIT 1;
  assigned := supplier_allocated_amount(NEW."organizationId", NEW."supplierInvoiceId");
  IF invoice."status" IS DISTINCT FROM 'APPROVED' OR invoice."paidAt" IS NOT NULL OR invoice."currency" IS DISTINCT FROM 'EUR'
    OR bank_day IS NULL OR bank_day < invoice."invoiceDate"::date OR bank_day > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Berlin')::date
    OR payable."revision" IS DISTINCT FROM NEW."payableRevision" OR NEW."amount" + assigned + COALESCE(NEW."discountAmount", 0) > payable."amount" THEN
    RAISE EXCEPTION 'supplier_bank_allocation_line_invalid' USING ERRCODE = '23514';
  END IF;
  IF NEW."discountAmount" IS NOT NULL AND (assigned <> 0 OR NEW."discountDeadline" < bank_day
    OR NEW."discountBase" > payable."amount" OR NEW."discountAmount" IS DISTINCT FROM ROUND(NEW."discountBase" * NEW."discountPercent" * 0.01, 2)
    OR NEW."amount" + NEW."discountAmount" IS DISTINCT FROM payable."amount") THEN
    RAISE EXCEPTION 'supplier_bank_discount_evidence_invalid' USING ERRCODE = '23514';
  END IF;
  IF camt_link IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "BankCamtDetailLinkEvent" e
    JOIN "BankStatementEntry" b ON b."organizationId" = e."organizationId" AND b."id" = e."entryId"
    JOIN "Supplier" s ON s."organizationId" = e."organizationId" AND s."id" = invoice."supplierId"
    JOIN "SupplierInvoiceOriginal" o ON o."organizationId" = e."organizationId" AND o."supplierInvoiceId" = e."supplierInvoiceId"
    WHERE e."organizationId" = NEW."organizationId" AND e."id" = camt_link AND e."entryId" = bank_entry_id AND e."supplierInvoiceId" = NEW."supplierInvoiceId"
      AND supplier_camt_recipient_matches(b."camtBatch" -> 'details' -> (e."detailNumber" - 1) ->> 'name', s."name")
      AND o."sha256" = payable."originalSha256" AND o."byteSize" = octet_length(o."content") AND o."sha256" = encode(sha256(o."content"), 'hex')
  ) THEN RAISE EXCEPTION 'supplier_bank_camt_detail_invalid' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION verify_supplier_allocation_total() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE allocation TEXT; expected NUMERIC; assigned NUMERIC; invoice_count INT; supplier_count INT; camt_link TEXT;
BEGIN
  IF TG_TABLE_NAME = 'SupplierBankAllocationLine' THEN allocation := NEW."allocationId"; ELSE allocation := NEW."id"; END IF;
  SELECT "amount", "camtDetailLinkId" INTO expected, camt_link FROM "SupplierBankAllocation" WHERE "organizationId" = NEW."organizationId" AND "id" = allocation;
  SELECT COUNT(*), SUM(l."amount"), COUNT(DISTINCT i."supplierId") INTO invoice_count, assigned, supplier_count
    FROM "SupplierBankAllocationLine" l JOIN "SupplierInvoice" i ON i."organizationId" = l."organizationId" AND i."id" = l."supplierInvoiceId"
    WHERE l."organizationId" = NEW."organizationId" AND l."allocationId" = allocation;
  IF invoice_count NOT BETWEEN 1 AND 20 OR assigned IS DISTINCT FROM expected OR supplier_count <> 1 OR (camt_link IS NOT NULL AND invoice_count <> 1) THEN
    RAISE EXCEPTION 'supplier_bank_allocation_total_invalid' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION guard_supplier_allocation_against_existing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF supplier_allocated_amount(NEW."organizationId", NEW."supplierInvoiceId") > 0 THEN RAISE EXCEPTION 'supplier_bank_allocation_exists' USING ERRCODE = '23514'; END IF;
  IF TG_TABLE_NAME = 'SupplierBankPayment' THEN
    IF EXISTS (SELECT 1 FROM "SupplierBankAllocation" WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId" AND "reversedAt" IS NULL
      AND (NEW."camtDetailLinkId" IS NULL OR "camtDetailLinkId" IS NULL OR "camtDetailLinkId" = NEW."camtDetailLinkId")) THEN
      RAISE EXCEPTION 'supplier_bank_payment_entry_occupied' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION guard_camt_supplier_payment_unlink() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- The existing revision trigger has already locked the bank entry.
  IF EXISTS (
    SELECT 1 FROM "SupplierBankPayment" p JOIN "BankCamtDetailLinkEvent" e ON e."organizationId" = p."organizationId" AND e."id" = p."camtDetailLinkId"
    WHERE e."organizationId" = NEW."organizationId" AND e."entryId" = NEW."entryId" AND e."detailNumber" = NEW."detailNumber" AND p."reversedAt" IS NULL
  ) OR EXISTS (
    SELECT 1 FROM "SupplierBankAllocation" a JOIN "BankCamtDetailLinkEvent" e ON e."organizationId" = a."organizationId" AND e."id" = a."camtDetailLinkId"
    WHERE e."organizationId" = NEW."organizationId" AND e."entryId" = NEW."entryId" AND e."detailNumber" = NEW."detailNumber" AND a."reversedAt" IS NULL
  ) THEN RAISE EXCEPTION 'bank_camt_supplier_payment_reverse_first' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;

COMMIT;
