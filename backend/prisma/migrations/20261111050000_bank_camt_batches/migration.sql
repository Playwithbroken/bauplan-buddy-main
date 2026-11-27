BEGIN;

ALTER TABLE "BankStatementEntry" ADD COLUMN "camtBatch" JSONB;
ALTER TABLE "BankStatementEntry" ADD CONSTRAINT "BankStatementEntry_camt_batch_shape" CHECK (
  "camtBatch" IS NULL OR jsonb_typeof("camtBatch") = 'object'
);

CREATE FUNCTION guard_bank_camt_batch_source() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "BankStatementImport" WHERE "organizationId" = NEW."organizationId"
    AND "id" = NEW."firstImportId" AND "sourceFormat" = 'CAMT_053') THEN
    RAISE EXCEPTION 'bank_camt_batch_source_invalid' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "BankStatementEntry_camt_batch_source" BEFORE INSERT ON "BankStatementEntry"
  FOR EACH ROW WHEN (NEW."camtBatch" IS NOT NULL) EXECUTE FUNCTION guard_bank_camt_batch_source();

CREATE FUNCTION guard_bank_camt_batch_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bank_entry_id TEXT := to_jsonb(NEW) ->> TG_ARGV[0];
BEGIN
  IF bank_entry_id IS NOT NULL AND EXISTS (SELECT 1 FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId"
    AND "id" = bank_entry_id AND "camtBatch" IS NOT NULL) THEN
    RAISE EXCEPTION 'bank_camt_batch_review_only' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

DO $$
DECLARE table_name TEXT;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['BankPaymentMatchEvent', 'BankRefundMatchEvent', 'BankReceiptAllocationDraft', 'BankReceiptAllocation',
    'BankRefundAllocation', 'SupplierBankPayment', 'SupplierBankAllocation'] LOOP
    EXECUTE format('CREATE TRIGGER "BankCamtBatch_assignment_guard" BEFORE INSERT OR UPDATE OF "entryId" ON %I
      FOR EACH ROW EXECUTE FUNCTION guard_bank_camt_batch_assignment(''entryId'')', table_name);
  END LOOP;
  FOREACH table_name IN ARRAY ARRAY['InvoicePayment', 'InvoiceRefund'] LOOP
    EXECUTE format('CREATE TRIGGER "BankCamtBatch_assignment_guard" BEFORE INSERT OR UPDATE OF "sourceBankEntryId" ON %I
      FOR EACH ROW EXECUTE FUNCTION guard_bank_camt_batch_assignment(''sourceBankEntryId'')', table_name);
  END LOOP;
END;
$$;

COMMIT;
