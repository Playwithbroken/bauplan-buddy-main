BEGIN;
CREATE OR REPLACE FUNCTION bank_receipt_allocation_final_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a "BankReceiptAllocation"%ROWTYPE; bank "BankStatementEntry"%ROWTYPE; n INTEGER; total NUMERIC; customers INTEGER; active_total NUMERIC; active_customers INTEGER; active_rows INTEGER; active_invoices INTEGER;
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
  IF n NOT BETWEEN 1 AND 20 OR total <= 0 OR total > bank."amount" OR (n = 1 AND total = bank."amount") THEN RAISE EXCEPTION 'bank_receipt_allocation_incomplete'; END IF;
  IF a."kind" = 'BOOK' THEN
    IF customers <> 1 THEN RAISE EXCEPTION 'bank_receipt_allocation_customer_mismatch'; END IF;
    -- The bank-entry lock serializes this remaining-balance calculation against all writers.
    SELECT COALESCE(sum(p."amount"), 0), count(DISTINCT i."customerId"), count(*), count(DISTINCT p."invoiceId")
      INTO active_total, active_customers, active_rows, active_invoices
      FROM "BankReceiptAllocation" b
      JOIN "InvoicePayment" p ON p."organizationId" = b."organizationId" AND p."allocationId" = b."id"
      JOIN "Invoice" i ON i."organizationId" = p."organizationId" AND i."id" = p."invoiceId"
      WHERE b."organizationId" = a."organizationId" AND b."entryId" = a."entryId" AND b."kind" = 'BOOK'
        AND NOT EXISTS (SELECT 1 FROM "BankReceiptAllocation" r WHERE r."reversalOfId" = b."id");
    IF active_total > bank."amount" THEN RAISE EXCEPTION 'bank_receipt_allocation_exceeds_bank_remainder'; END IF;
    IF active_customers > 1 OR active_rows <> active_invoices THEN RAISE EXCEPTION 'bank_receipt_allocation_active_scope_invalid'; END IF;
    IF EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" e WHERE e."organizationId" = a."organizationId" AND e."entryId" = a."entryId" AND e."kind" = 'LINK'
      AND NOT EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" r WHERE r."reversalOfId" = e."id"))
      OR EXISTS (SELECT 1 FROM "InvoicePayment" p WHERE p."organizationId" = a."organizationId" AND p."sourceBankEntryId" = a."entryId"
      AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId" = p."id")) THEN RAISE EXCEPTION 'bank_receipt_allocation_occupied'; END IF;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM "BankReceiptAllocation" b WHERE b."id" = a."reversalOfId" AND b."kind" = 'BOOK' AND b."sourceSha256" = a."sourceSha256" AND b."reviewFingerprint" = a."reviewFingerprint")
      OR n <> (SELECT count(*) FROM "InvoicePayment" WHERE "allocationId" = a."reversalOfId") THEN RAISE EXCEPTION 'bank_receipt_allocation_reversal_incomplete'; END IF;
  END IF;
  RETURN NEW;
END $$;
COMMIT;
