BEGIN;

ALTER TABLE "SupplierBankAllocationLine"
  ADD COLUMN "discountAmount" DECIMAL(18,2),
  ADD COLUMN "discountPercent" DECIMAL(4,2),
  ADD COLUMN "discountBase" DECIMAL(18,2),
  ADD COLUMN "discountDeadline" DATE,
  ADD CONSTRAINT "SupplierAllocationLine_discount_evidence" CHECK (
    num_nonnulls("discountAmount", "discountPercent", "discountBase", "discountDeadline") = 0
    OR (num_nonnulls("discountAmount", "discountPercent", "discountBase", "discountDeadline") = 4
      AND "discountAmount" > 0 AND "discountAmount" <> 'NaN'::numeric AND "discountPercent" > 0 AND "discountPercent" < 100
      AND "discountBase" > 0 AND "discountBase" <> 'NaN'::numeric AND "discountDeadline" BETWEEN DATE '1900-01-01' AND DATE '9999-12-31')
  );

CREATE OR REPLACE FUNCTION supplier_allocated_amount(org TEXT, invoice_id TEXT) RETURNS NUMERIC LANGUAGE sql STABLE AS $$
  SELECT COALESCE(SUM(l."amount" + COALESCE(l."discountAmount", 0)), 0) FROM "SupplierBankAllocationLine" l JOIN "SupplierBankAllocation" a
    ON a."organizationId" = l."organizationId" AND a."id" = l."allocationId"
    WHERE l."organizationId" = org AND l."supplierInvoiceId" = invoice_id AND a."reversedAt" IS NULL;
$$;

CREATE OR REPLACE FUNCTION guard_supplier_allocation_line() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  invoice "SupplierInvoice"%ROWTYPE;
  payable "SupplierInvoicePayableConfirmation"%ROWTYPE;
  bank_day DATE;
  assigned NUMERIC;
BEGIN
  SELECT * INTO invoice FROM "SupplierInvoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."supplierInvoiceId" FOR UPDATE;
  SELECT b."bookingDate" INTO bank_day FROM "SupplierBankAllocation" a JOIN "BankStatementEntry" b ON b."organizationId" = a."organizationId" AND b."id" = a."entryId"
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
  RETURN NEW;
END;
$$;

COMMIT;
