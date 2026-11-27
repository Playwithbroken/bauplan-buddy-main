BEGIN;

CREATE TABLE "SupplierBankAllocation" (
  "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, "entryId" TEXT NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric),
  "sourceSha256" TEXT NOT NULL CHECK ("sourceSha256" ~ '^[a-f0-9]{64}$'),
  "fingerprint" TEXT NOT NULL CHECK ("fingerprint" ~ '^[a-f0-9]{64}$'),
  "bookedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "bookedBy" TEXT NOT NULL, "bookingKey" TEXT NOT NULL,
  "reversedAt" TIMESTAMP(3), "reversedBy" TEXT, "reversalReason" TEXT, "reversalKey" TEXT,
  CHECK (("reversedAt" IS NULL AND "reversedBy" IS NULL AND "reversalReason" IS NULL AND "reversalKey" IS NULL)
    OR ("reversedAt" >= "bookedAt" AND "reversedAt" IS NOT NULL AND "reversedBy" IS NOT NULL AND "reversalKey" IS NOT NULL
      AND "reversalReason" IS NOT NULL AND length(btrim("reversalReason")) BETWEEN 5 AND 500)),
  UNIQUE ("organizationId", "id"), UNIQUE ("organizationId", "bookingKey"), UNIQUE ("organizationId", "reversalKey"),
  CONSTRAINT "SupplierBankAllocation_entry_fkey" FOREIGN KEY ("organizationId", "entryId") REFERENCES "BankStatementEntry"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupplierBankAllocation_booker_fkey" FOREIGN KEY ("organizationId", "bookedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupplierBankAllocation_reverser_fkey" FOREIGN KEY ("organizationId", "reversedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "SupplierBankAllocation_active_entry" ON "SupplierBankAllocation"("organizationId", "entryId") WHERE "reversedAt" IS NULL;
CREATE INDEX "SupplierBankAllocation_entry_history_idx" ON "SupplierBankAllocation"("organizationId", "entryId", "bookedAt");

CREATE TABLE "SupplierBankAllocationLine" (
  "organizationId" TEXT NOT NULL, "allocationId" TEXT NOT NULL, "supplierInvoiceId" TEXT NOT NULL, "payableRevision" INTEGER NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL CHECK ("amount" > 0 AND "amount" <> 'NaN'::numeric),
  PRIMARY KEY ("organizationId", "allocationId", "supplierInvoiceId"),
  CONSTRAINT "SupplierAllocationLine_allocation_fkey" FOREIGN KEY ("organizationId", "allocationId") REFERENCES "SupplierBankAllocation"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupplierAllocationLine_invoice_fkey" FOREIGN KEY ("organizationId", "supplierInvoiceId") REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupplierAllocationLine_payable_fkey" FOREIGN KEY ("organizationId", "supplierInvoiceId", "payableRevision") REFERENCES "SupplierInvoicePayableConfirmation"("organizationId", "supplierInvoiceId", "revision") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "SupplierAllocationLine_invoice_idx" ON "SupplierBankAllocationLine"("organizationId", "supplierInvoiceId");

CREATE FUNCTION supplier_allocated_amount(org TEXT, invoice_id TEXT) RETURNS NUMERIC LANGUAGE sql STABLE AS $$
  SELECT COALESCE(SUM(l."amount"),0) FROM "SupplierBankAllocationLine" l JOIN "SupplierBankAllocation" a
    ON a."organizationId" = l."organizationId" AND a."id" = l."allocationId"
    WHERE l."organizationId" = org AND l."supplierInvoiceId" = invoice_id AND a."reversedAt" IS NULL;
$$;

CREATE FUNCTION guard_supplier_allocation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bank "BankStatementEntry"%ROWTYPE;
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
  IF NEW."reversedAt" IS NOT NULL OR bank."currency" IS DISTINCT FROM 'EUR' OR bank."amount" IS DISTINCT FROM -NEW."amount"
    OR NOT EXISTS (SELECT 1 FROM "BankStatementImport" WHERE "organizationId" = NEW."organizationId" AND "id" = bank."firstImportId" AND "sourceSha256" = NEW."sourceSha256")
    OR NOT EXISTS (SELECT 1 FROM "User" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."bookedBy" AND "status" = 'ACTIVE' AND "role" = 'ADMIN' AND "supabaseId" IS NOT NULL)
    OR NOT EXISTS (SELECT 1 FROM "ProcurementImportReceipt" WHERE "organizationId" = NEW."organizationId"
      AND "rolloutAuthorizedAt" IS NOT NULL AND "rolloutRevokedAt" IS NULL AND "writeAuthorizedAt" IS NOT NULL AND "writeRevokedAt" IS NULL) THEN
    RAISE EXCEPTION 'supplier_bank_allocation_evidence_invalid' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM "SupplierBankPayment" WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId" AND "reversedAt" IS NULL)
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
CREATE TRIGGER "SupplierBankAllocation_guard" BEFORE INSERT OR UPDATE OR DELETE ON "SupplierBankAllocation" FOR EACH ROW EXECUTE FUNCTION guard_supplier_allocation();

CREATE FUNCTION guard_supplier_allocation_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  invoice "SupplierInvoice"%ROWTYPE;
  payable "SupplierInvoicePayableConfirmation"%ROWTYPE;
  bank_day DATE;
BEGIN
  SELECT * INTO invoice FROM "SupplierInvoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."supplierInvoiceId" FOR UPDATE;
  SELECT b."bookingDate" INTO bank_day FROM "SupplierBankAllocation" a JOIN "BankStatementEntry" b ON b."organizationId" = a."organizationId" AND b."id" = a."entryId"
    WHERE a."organizationId" = NEW."organizationId" AND a."id" = NEW."allocationId" AND a."reversedAt" IS NULL FOR UPDATE OF a;
  SELECT * INTO payable FROM "SupplierInvoicePayableConfirmation" WHERE "organizationId" = NEW."organizationId" AND "supplierInvoiceId" = NEW."supplierInvoiceId"
    ORDER BY "revision" DESC LIMIT 1;
  IF invoice."status" IS DISTINCT FROM 'APPROVED' OR invoice."paidAt" IS NOT NULL OR invoice."currency" IS DISTINCT FROM 'EUR'
    OR bank_day IS NULL OR bank_day < invoice."invoiceDate"::date OR bank_day > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Berlin')::date
    OR payable."revision" IS DISTINCT FROM NEW."payableRevision" OR NEW."amount" + supplier_allocated_amount(NEW."organizationId", NEW."supplierInvoiceId") > payable."amount" THEN
    RAISE EXCEPTION 'supplier_bank_allocation_line_invalid' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "SupplierAllocationLine_insert" BEFORE INSERT ON "SupplierBankAllocationLine" FOR EACH ROW EXECUTE FUNCTION guard_supplier_allocation_line();
CREATE TRIGGER "SupplierAllocationLine_immutable" BEFORE UPDATE OR DELETE ON "SupplierBankAllocationLine" FOR EACH ROW EXECUTE FUNCTION bank_statement_immutable();

CREATE FUNCTION apply_supplier_allocation_status() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE paid_day DATE;
BEGIN
  IF TG_TABLE_NAME = 'SupplierBankAllocationLine' THEN
    SELECT MAX(b."bookingDate") INTO paid_day FROM "SupplierBankAllocationLine" l JOIN "SupplierBankAllocation" a ON a."organizationId" = l."organizationId" AND a."id" = l."allocationId"
      JOIN "BankStatementEntry" b ON b."organizationId" = a."organizationId" AND b."id" = a."entryId"
      WHERE l."organizationId" = NEW."organizationId" AND l."supplierInvoiceId" = NEW."supplierInvoiceId" AND a."reversedAt" IS NULL;
    IF supplier_allocated_amount(NEW."organizationId", NEW."supplierInvoiceId") = (SELECT "amount" FROM "SupplierInvoicePayableConfirmation"
      WHERE "organizationId" = NEW."organizationId" AND "supplierInvoiceId" = NEW."supplierInvoiceId" AND "revision" = NEW."payableRevision") THEN
      UPDATE "SupplierInvoice" i SET "status" = 'PAID', "paidAt" = paid_day::timestamp,
        "paidBy" = (SELECT u."supabaseId" FROM "SupplierBankAllocation" a JOIN "User" u ON u."organizationId" = a."organizationId" AND u."id" = a."bookedBy" WHERE a."id" = NEW."allocationId"),
        "version" = i."version" + 1, "updatedAt" = CURRENT_TIMESTAMP WHERE i."organizationId" = NEW."organizationId" AND i."id" = NEW."supplierInvoiceId";
    ELSE
      UPDATE "SupplierInvoice" SET "version" = "version" + 1, "updatedAt" = CURRENT_TIMESTAMP WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."supplierInvoiceId";
    END IF;
  ELSE
    UPDATE "SupplierInvoice" i SET "status" = 'APPROVED', "paidAt" = NULL, "paidBy" = NULL, "version" = i."version" + 1, "updatedAt" = CURRENT_TIMESTAMP
      FROM "SupplierBankAllocationLine" l WHERE l."organizationId" = NEW."organizationId" AND l."allocationId" = NEW."id"
      AND i."organizationId" = l."organizationId" AND i."id" = l."supplierInvoiceId";
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "SupplierAllocationLine_status" AFTER INSERT ON "SupplierBankAllocationLine" FOR EACH ROW EXECUTE FUNCTION apply_supplier_allocation_status();
CREATE TRIGGER "SupplierBankAllocation_reversal" AFTER UPDATE ON "SupplierBankAllocation" FOR EACH ROW EXECUTE FUNCTION apply_supplier_allocation_status();

CREATE FUNCTION verify_supplier_allocation_total() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE allocation TEXT; expected NUMERIC; assigned NUMERIC; invoice_count INT; supplier_count INT;
BEGIN
  IF TG_TABLE_NAME = 'SupplierBankAllocationLine' THEN allocation := NEW."allocationId"; ELSE allocation := NEW."id"; END IF;
  SELECT "amount" INTO expected FROM "SupplierBankAllocation" WHERE "organizationId" = NEW."organizationId" AND "id" = allocation;
  SELECT COUNT(*), SUM(l."amount"), COUNT(DISTINCT i."supplierId") INTO invoice_count, assigned, supplier_count
    FROM "SupplierBankAllocationLine" l JOIN "SupplierInvoice" i ON i."organizationId" = l."organizationId" AND i."id" = l."supplierInvoiceId"
    WHERE l."organizationId" = NEW."organizationId" AND l."allocationId" = allocation;
  IF invoice_count NOT BETWEEN 1 AND 20 OR assigned IS DISTINCT FROM expected OR supplier_count <> 1 THEN
    RAISE EXCEPTION 'supplier_bank_allocation_total_invalid' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE CONSTRAINT TRIGGER "SupplierBankAllocation_total" AFTER INSERT ON "SupplierBankAllocation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_supplier_allocation_total();
CREATE CONSTRAINT TRIGGER "SupplierAllocationLine_total" AFTER INSERT ON "SupplierBankAllocationLine" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION verify_supplier_allocation_total();

CREATE FUNCTION guard_supplier_allocation_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE assigned NUMERIC; payable NUMERIC;
BEGIN
  assigned := supplier_allocated_amount(NEW."organizationId", NEW."id");
  IF assigned = 0 THEN RETURN NEW; END IF;
  SELECT "amount" INTO payable FROM "SupplierInvoicePayableConfirmation" WHERE "organizationId" = NEW."organizationId" AND "supplierInvoiceId" = NEW."id" ORDER BY "revision" DESC LIMIT 1;
  IF (assigned < payable AND NEW."status" = 'APPROVED' AND NEW."paidAt" IS NULL)
    OR (assigned = payable AND NEW."status" = 'PAID' AND NEW."paidAt" IS NOT NULL) THEN RETURN NEW; END IF;
  RAISE EXCEPTION 'supplier_bank_allocation_balance_mismatch' USING ERRCODE = '23514';
END;
$$;
CREATE TRIGGER "SupplierInvoice_allocation_state" BEFORE UPDATE OF "status", "paidAt" ON "SupplierInvoice" FOR EACH ROW EXECUTE FUNCTION guard_supplier_allocation_invoice();

CREATE FUNCTION guard_supplier_allocation_against_existing() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF supplier_allocated_amount(NEW."organizationId", NEW."supplierInvoiceId") > 0 THEN RAISE EXCEPTION 'supplier_bank_allocation_exists' USING ERRCODE = '23514'; END IF;
  IF TG_TABLE_NAME = 'SupplierBankPayment' THEN
    IF EXISTS (SELECT 1 FROM "SupplierBankAllocation" WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId" AND "reversedAt" IS NULL) THEN
      RAISE EXCEPTION 'supplier_bank_payment_entry_occupied' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "zz_supplier_allocation_exclusive" BEFORE INSERT ON "SupplierBankPayment" FOR EACH ROW EXECUTE FUNCTION guard_supplier_allocation_against_existing();
CREATE TRIGGER "zz_supplier_allocation_exclusive" BEFORE INSERT ON "SupplierInvoicePayableConfirmation" FOR EACH ROW EXECUTE FUNCTION guard_supplier_allocation_against_existing();

CREATE OR REPLACE FUNCTION guard_supplier_payment_against_refund() RETURNS trigger LANGUAGE plpgsql AS $$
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
  IF EXISTS (SELECT 1 FROM "SupplierBankPayment" WHERE "organizationId" = NEW."organizationId" AND "entryId" = bank_entry_id AND "reversedAt" IS NULL)
    OR EXISTS (SELECT 1 FROM "SupplierBankAllocation" WHERE "organizationId" = NEW."organizationId" AND "entryId" = bank_entry_id AND "reversedAt" IS NULL) THEN
    RAISE EXCEPTION 'supplier_bank_payment_entry_occupied' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
