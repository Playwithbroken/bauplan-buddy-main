BEGIN;

CREATE TABLE "SupplierBankPayment" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  "supplierInvoiceId" TEXT NOT NULL,
  "payableRevision" INTEGER NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "paymentDate" DATE NOT NULL,
  "sourceSha256" TEXT NOT NULL,
  "invoiceVersion" INTEGER NOT NULL,
  "bookedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "bookedBy" TEXT NOT NULL,
  "bookingKey" TEXT NOT NULL,
  "reversedAt" TIMESTAMP(3),
  "reversedBy" TEXT,
  "reversalKey" TEXT,
  "reversalReason" TEXT,
  CONSTRAINT "SupplierBankPayment_amount_check" CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric AND "sourceSha256" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "SupplierBankPayment_reversal_check" CHECK (
    ("reversedAt" IS NULL AND "reversedBy" IS NULL AND "reversalKey" IS NULL AND "reversalReason" IS NULL)
    OR ("reversedAt" IS NOT NULL AND "reversedAt" >= "bookedAt" AND "reversedBy" IS NOT NULL AND "reversalKey" IS NOT NULL
      AND "reversalReason" IS NOT NULL AND char_length(btrim("reversalReason")) BETWEEN 5 AND 500)
  ),
  CONSTRAINT "SupplierBankPayment_entry_fkey" FOREIGN KEY ("organizationId", "entryId") REFERENCES "BankStatementEntry"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupplierBankPayment_invoice_fkey" FOREIGN KEY ("organizationId", "supplierInvoiceId") REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupplierBankPayment_payable_fkey" FOREIGN KEY ("organizationId", "supplierInvoiceId", "payableRevision") REFERENCES "SupplierInvoicePayableConfirmation"("organizationId", "supplierInvoiceId", "revision") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupplierBankPayment_booker_fkey" FOREIGN KEY ("organizationId", "bookedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupplierBankPayment_reverser_fkey" FOREIGN KEY ("organizationId", "reversedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SupplierBankPayment_organizationId_bookingKey_key" ON "SupplierBankPayment"("organizationId", "bookingKey");
CREATE UNIQUE INDEX "SupplierBankPayment_organizationId_reversalKey_key" ON "SupplierBankPayment"("organizationId", "reversalKey");
CREATE INDEX "SupplierBankPayment_organizationId_entryId_bookedAt_idx" ON "SupplierBankPayment"("organizationId", "entryId", "bookedAt");
CREATE INDEX "SupplierBankPayment_invoice_history_idx" ON "SupplierBankPayment"("organizationId", "supplierInvoiceId", "bookedAt");
CREATE UNIQUE INDEX "SupplierBankPayment_active_entry" ON "SupplierBankPayment"("organizationId", "entryId") WHERE "reversedAt" IS NULL;
CREATE UNIQUE INDEX "SupplierBankPayment_active_invoice" ON "SupplierBankPayment"("organizationId", "supplierInvoiceId") WHERE "reversedAt" IS NULL;

CREATE FUNCTION guard_supplier_bank_payment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  invoice "SupplierInvoice"%ROWTYPE;
  bank "BankStatementEntry"%ROWTYPE;
  payable "SupplierInvoicePayableConfirmation"%ROWTYPE;
  actor_subject TEXT;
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

  SELECT * INTO payable FROM "SupplierInvoicePayableConfirmation" WHERE "organizationId" = NEW."organizationId" AND "supplierInvoiceId" = NEW."supplierInvoiceId"
    ORDER BY "revision" DESC LIMIT 1;
  IF NEW."reversedAt" IS NOT NULL OR invoice."status" IS DISTINCT FROM 'APPROVED' OR invoice."paidAt" IS NOT NULL OR invoice."currency" IS DISTINCT FROM 'EUR'
    OR invoice."version" IS DISTINCT FROM NEW."invoiceVersion" OR payable."revision" IS DISTINCT FROM NEW."payableRevision" OR payable."amount" IS DISTINCT FROM NEW."amount"
    OR bank."currency" IS DISTINCT FROM 'EUR' OR bank."amount" IS DISTINCT FROM -NEW."amount" OR bank."bookingDate" IS DISTINCT FROM NEW."paymentDate"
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

CREATE TRIGGER "SupplierBankPayment_guard" BEFORE INSERT OR UPDATE OR DELETE ON "SupplierBankPayment"
  FOR EACH ROW EXECUTE FUNCTION guard_supplier_bank_payment();

CREATE FUNCTION guard_supplier_payment_against_refund() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bank_entry_id TEXT;
BEGIN
  IF TG_TABLE_NAME = 'InvoiceRefund' THEN
    IF NEW."kind" <> 'REFUND' OR NEW."sourceBankEntryId" IS NULL THEN RETURN NEW; END IF;
    bank_entry_id := NEW."sourceBankEntryId";
  ELSE
    IF NEW."kind"::text NOT IN ('LINK', 'BOOK') THEN RETURN NEW; END IF;
    bank_entry_id := NEW."entryId";
  END IF;
  PERFORM 1 FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = bank_entry_id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM "SupplierBankPayment" WHERE "organizationId" = NEW."organizationId" AND "entryId" = bank_entry_id AND "reversedAt" IS NULL) THEN
    RAISE EXCEPTION 'supplier_bank_payment_entry_occupied' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "zz_supplier_payment_exclusive" BEFORE INSERT ON "BankRefundMatchEvent" FOR EACH ROW EXECUTE FUNCTION guard_supplier_payment_against_refund();
CREATE TRIGGER "zz_supplier_payment_exclusive" BEFORE INSERT ON "BankRefundAllocation" FOR EACH ROW EXECUTE FUNCTION guard_supplier_payment_against_refund();
CREATE TRIGGER "zz_supplier_payment_exclusive" BEFORE INSERT ON "InvoiceRefund" FOR EACH ROW EXECUTE FUNCTION guard_supplier_payment_against_refund();

COMMIT;
