BEGIN;

ALTER TABLE "BankCamtDetailLinkEvent" ADD CONSTRAINT "BankCamtDetailLinkEvent_supplier_scope_key"
  UNIQUE ("organizationId", "entryId", "supplierInvoiceId", "id");
ALTER TABLE "SupplierBankPayment" ADD COLUMN "camtDetailLinkId" TEXT, ADD COLUMN "camtRequestHash" TEXT, ADD COLUMN "camtReason" TEXT;
ALTER TABLE "SupplierBankPayment" ADD CONSTRAINT "SupplierBankPayment_camt_detail_fkey"
  FOREIGN KEY ("organizationId", "entryId", "supplierInvoiceId", "camtDetailLinkId")
  REFERENCES "BankCamtDetailLinkEvent" ("organizationId", "entryId", "supplierInvoiceId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "SupplierBankPayment" ADD CHECK (
  num_nonnulls("camtDetailLinkId", "camtRequestHash", "camtReason") = 0 OR (
    num_nonnulls("camtDetailLinkId", "camtRequestHash", "camtReason") = 3 AND "camtRequestHash" ~ '^[a-f0-9]{64}$'
      AND char_length(btrim("camtReason")) BETWEEN 5 AND 500 AND "camtReason" !~ '[[:cntrl:]]'
  )
);
CREATE INDEX "SupplierBankPayment_organizationId_camtDetailLinkId_idx" ON "SupplierBankPayment" ("organizationId", "camtDetailLinkId");

DROP INDEX "SupplierBankPayment_active_entry";
CREATE UNIQUE INDEX "SupplierBankPayment_active_entry" ON "SupplierBankPayment" ("organizationId", "entryId")
  WHERE "reversedAt" IS NULL AND "camtDetailLinkId" IS NULL;
CREATE UNIQUE INDEX "SupplierBankPayment_active_camt_detail" ON "SupplierBankPayment" ("organizationId", "camtDetailLinkId")
  WHERE "reversedAt" IS NULL AND "camtDetailLinkId" IS NOT NULL;

DROP TRIGGER "BankCamtBatch_assignment_guard" ON "SupplierBankPayment";

CREATE FUNCTION supplier_camt_recipient_matches(bank_name TEXT, supplier_name TEXT) RETURNS BOOLEAN LANGUAGE sql IMMUTABLE STRICT AS $$
  SELECT btrim(regexp_replace(normalize(bank_name, NFKC), '[[:space:]]+', ' ', 'g')) <> ''
    AND lower(btrim(regexp_replace(normalize(bank_name, NFKC), '[[:space:]]+', ' ', 'g')))
      = lower(btrim(regexp_replace(normalize(supplier_name, NFKC), '[[:space:]]+', ' ', 'g')));
$$;

CREATE OR REPLACE FUNCTION guard_supplier_bank_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  invoice "SupplierInvoice"%ROWTYPE;
  bank "BankStatementEntry"%ROWTYPE;
  payable "SupplierInvoicePayableConfirmation"%ROWTYPE;
  actor_subject TEXT;
  linked "BankCamtDetailLinkEvent"%ROWTYPE;
  detail JSONB;
  bank_amount NUMERIC;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'supplier_bank_payment_immutable' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM pg_advisory_xact_lock(hashtext(NEW."organizationId"), 731001);
    IF NOT EXISTS (SELECT 1 FROM "ProcurementImportReceipt" WHERE "organizationId" = NEW."organizationId"
      AND "rolloutAuthorizedAt" IS NOT NULL AND "rolloutRevokedAt" IS NULL AND "writeAuthorizedAt" IS NOT NULL AND "writeRevokedAt" IS NULL) THEN
      RAISE EXCEPTION 'procurement_write_rollout_not_active' USING ERRCODE = '23514';
    END IF;
  END IF;
  SELECT * INTO invoice FROM "SupplierInvoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."supplierInvoiceId" FOR UPDATE;
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."entryId" FOR UPDATE;
  SELECT "supabaseId" INTO actor_subject FROM "User" WHERE "organizationId" = NEW."organizationId" AND "role" = 'ADMIN' AND "status" = 'ACTIVE'
    AND "id" = CASE WHEN TG_OP = 'INSERT' THEN NEW."bookedBy" ELSE NEW."reversedBy" END;
  IF actor_subject IS NULL THEN RAISE EXCEPTION 'supplier_bank_payment_actor_invalid' USING ERRCODE = '23514'; END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD."reversedAt" IS NOT NULL OR NEW."reversedAt" IS NULL OR
      (to_jsonb(NEW) - ARRAY['reversedAt','reversedBy','reversalKey','reversalReason']) IS DISTINCT FROM
      (to_jsonb(OLD) - ARRAY['reversedAt','reversedBy','reversalKey','reversalReason']) OR
      invoice."status" IS DISTINCT FROM 'PAID' OR invoice."paidAt" IS DISTINCT FROM OLD."paymentDate"::timestamp OR invoice."version" IS DISTINCT FROM OLD."invoiceVersion" + 1 THEN
      RAISE EXCEPTION 'supplier_bank_payment_immutable' USING ERRCODE = '23514';
    END IF;
    UPDATE "SupplierInvoice" SET "status" = 'APPROVED', "paidAt" = NULL, "paidBy" = NULL, "version" = "version" + 1, "updatedAt" = CURRENT_TIMESTAMP
      WHERE "organizationId" = OLD."organizationId" AND "id" = OLD."supplierInvoiceId";
    NEW."reversedAt" := GREATEST(clock_timestamp() AT TIME ZONE 'UTC', OLD."bookedAt");
    RETURN NEW;
  END IF;

  IF NEW."camtDetailLinkId" IS NULL THEN
    IF bank."camtBatch" IS NOT NULL THEN RAISE EXCEPTION 'bank_camt_batch_review_only' USING ERRCODE = '23514'; END IF;
    bank_amount := bank."amount";
  ELSE
    SELECT * INTO linked FROM "BankCamtDetailLinkEvent" WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId"
      AND "supplierInvoiceId" = NEW."supplierInvoiceId" AND "id" = NEW."camtDetailLinkId";
    detail := bank."camtBatch" -> 'details' -> (linked."detailNumber" - 1);
    IF linked."kind" IS DISTINCT FROM 'LINK'
      OR (detail ->> 'amount') IS DISTINCT FROM (-NEW."amount")::text
      OR NOT EXISTS (SELECT 1 FROM "Supplier" s WHERE s."organizationId" = invoice."organizationId" AND s."id" = invoice."supplierId"
        AND supplier_camt_recipient_matches(detail ->> 'name', s."name"))
      OR EXISTS (SELECT 1 FROM "BankCamtDetailLinkEvent" newer WHERE newer."organizationId" = linked."organizationId"
        AND newer."entryId" = linked."entryId" AND newer."detailNumber" = linked."detailNumber" AND newer."revision" > linked."revision") THEN
      RAISE EXCEPTION 'supplier_bank_camt_detail_invalid' USING ERRCODE = '23514';
    END IF;
    bank_amount := (detail ->> 'amount')::numeric;
  END IF;

  SELECT * INTO payable FROM "SupplierInvoicePayableConfirmation" WHERE "organizationId" = NEW."organizationId" AND "supplierInvoiceId" = NEW."supplierInvoiceId"
    ORDER BY "revision" DESC LIMIT 1;
  IF NEW."reversedAt" IS NOT NULL OR invoice."status" IS DISTINCT FROM 'APPROVED' OR invoice."paidAt" IS NOT NULL OR invoice."currency" IS DISTINCT FROM 'EUR'
    OR invoice."version" IS DISTINCT FROM NEW."invoiceVersion" OR payable."revision" IS DISTINCT FROM NEW."payableRevision" OR payable."amount" IS DISTINCT FROM NEW."amount"
    OR bank."currency" IS DISTINCT FROM 'EUR' OR bank_amount IS DISTINCT FROM -NEW."amount"
    OR (NEW."camtDetailLinkId" IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM "SupplierInvoiceOriginal" o WHERE o."organizationId" = NEW."organizationId" AND o."supplierInvoiceId" = NEW."supplierInvoiceId"
        AND o."sha256" = payable."originalSha256" AND o."byteSize" = octet_length(o."content") AND o."sha256" = encode(sha256(o."content"), 'hex')
    )) OR bank."bookingDate" IS DISTINCT FROM NEW."paymentDate"
    OR NEW."paymentDate" < invoice."invoiceDate"::date OR NEW."paymentDate" > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Berlin')::date
    OR NOT EXISTS (SELECT 1 FROM "BankStatementImport" WHERE "organizationId" = NEW."organizationId" AND "id" = bank."firstImportId" AND "sourceSha256" = NEW."sourceSha256") THEN
    RAISE EXCEPTION 'supplier_bank_payment_evidence_invalid' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM "BankRefundMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."entryId" = NEW."entryId" AND e."kind" = 'LINK'
      AND NOT EXISTS (SELECT 1 FROM "BankRefundMatchEvent" r WHERE r."reversalOfId" = e."id"))
    OR EXISTS (SELECT 1 FROM "BankRefundAllocation" a WHERE a."organizationId" = NEW."organizationId" AND a."entryId" = NEW."entryId" AND a."kind" = 'BOOK'
      AND NOT EXISTS (SELECT 1 FROM "BankRefundAllocation" r WHERE r."reversalOfId" = a."id"))
    OR EXISTS (SELECT 1 FROM "InvoiceRefund" p WHERE p."organizationId" = NEW."organizationId" AND p."sourceBankEntryId" = NEW."entryId"
      AND NOT EXISTS (SELECT 1 FROM "InvoiceRefund" r WHERE r."reversalOfId" = p."id")) THEN
    RAISE EXCEPTION 'supplier_bank_payment_entry_occupied' USING ERRCODE = '23514';
  END IF;
  UPDATE "SupplierInvoice" SET "status" = 'PAID', "paidAt" = NEW."paymentDate"::timestamp, "paidBy" = actor_subject, "version" = "version" + 1, "updatedAt" = CURRENT_TIMESTAMP
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."supplierInvoiceId";
  RETURN NEW;
END;
$$;

CREATE FUNCTION guard_camt_supplier_payment_unlink() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- The existing revision trigger has already locked the bank entry.
  IF EXISTS (
    SELECT 1 FROM "SupplierBankPayment" p JOIN "BankCamtDetailLinkEvent" e ON e."organizationId" = p."organizationId" AND e."id" = p."camtDetailLinkId"
    WHERE e."organizationId" = NEW."organizationId" AND e."entryId" = NEW."entryId" AND e."detailNumber" = NEW."detailNumber" AND p."reversedAt" IS NULL
  ) THEN RAISE EXCEPTION 'bank_camt_supplier_payment_reverse_first' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "BankCamtDetailLinkEvent_supplier_payment_guard" BEFORE INSERT ON "BankCamtDetailLinkEvent"
  FOR EACH ROW WHEN (NEW."kind" = 'UNLINK') EXECUTE FUNCTION guard_camt_supplier_payment_unlink();

COMMIT;
