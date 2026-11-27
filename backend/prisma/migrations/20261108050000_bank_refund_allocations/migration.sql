-- Collective refunds use ordinary immutable refund entries and matching events.
-- Deferred checks require the complete proof, including complete reversals.
BEGIN;
CREATE TABLE "BankRefundAllocation" (
  "id" TEXT PRIMARY KEY, "organizationId" TEXT NOT NULL, "entryId" TEXT NOT NULL,
  "kind" TEXT NOT NULL, "reversalOfId" TEXT UNIQUE,
  "sourceSha256" TEXT NOT NULL CHECK ("sourceSha256" ~ '^[a-f0-9]{64}$'),
  "reviewFingerprint" TEXT NOT NULL CHECK ("reviewFingerprint" ~ '^[a-f0-9]{64}$'),
  "reason" TEXT NOT NULL CHECK (length(btrim("reason")) BETWEEN 5 AND 1000),
  "idempotencyKey" TEXT NOT NULL CHECK ("idempotencyKey" ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'),
  "requestHash" TEXT NOT NULL CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  "recordedBy" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (("kind"='BOOK' AND "reversalOfId" IS NULL) OR ("kind"='REVERSAL' AND "reversalOfId" IS NOT NULL)),
  UNIQUE ("organizationId","id"), UNIQUE ("organizationId","entryId","id"), UNIQUE ("organizationId","idempotencyKey"),
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId","entryId") REFERENCES "BankStatementEntry"("organizationId","id") ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId","recordedBy") REFERENCES "User"("organizationId","id") ON DELETE RESTRICT,
  FOREIGN KEY ("organizationId","entryId","reversalOfId") REFERENCES "BankRefundAllocation"("organizationId","entryId","id") ON DELETE RESTRICT
);
CREATE INDEX "BankRefundAllocation_organizationId_entryId_createdAt_id_idx" ON "BankRefundAllocation"("organizationId","entryId","createdAt","id");
ALTER TABLE "InvoiceRefund" ADD COLUMN "allocationId" TEXT;
ALTER TABLE "BankRefundMatchEvent" ADD COLUMN "allocationId" TEXT;
ALTER TABLE "InvoiceRefund" ADD FOREIGN KEY ("organizationId","allocationId") REFERENCES "BankRefundAllocation"("organizationId","id") ON DELETE RESTRICT;
ALTER TABLE "BankRefundMatchEvent" ADD FOREIGN KEY ("organizationId","allocationId") REFERENCES "BankRefundAllocation"("organizationId","id") ON DELETE RESTRICT;
ALTER TABLE "InvoiceRefund" ADD CHECK ("allocationId" IS NULL OR "sourceBankEntryId" IS NULL);
CREATE UNIQUE INDEX "InvoiceRefund_allocationId_invoiceId_key" ON "InvoiceRefund"("allocationId","invoiceId");
CREATE UNIQUE INDEX "BankRefundMatchEvent_allocationId_invoiceId_key" ON "BankRefundMatchEvent"("allocationId","invoiceId");
CREATE TRIGGER "BankRefundAllocation_immutable" BEFORE UPDATE OR DELETE ON "BankRefundAllocation" FOR EACH ROW EXECUTE FUNCTION "bank_statement_immutable"();

-- Keep the existing exact single-match validation, adding a distinct group path.
ALTER FUNCTION "bank_refund_match_guard"() RENAME TO "bank_refund_single_match_guard";
DROP TRIGGER "BankRefundMatchEvent_insert_guard" ON "BankRefundMatchEvent";
CREATE FUNCTION "bank_refund_match_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE allocation "BankRefundAllocation"%ROWTYPE; refund "InvoiceRefund"%ROWTYPE; bank "BankStatementEntry"%ROWTYPE;
BEGIN
  PERFORM 1 FROM "Invoice" WHERE "organizationId"=NEW."organizationId" AND "id"=NEW."invoiceId" FOR UPDATE;
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId"=NEW."organizationId" AND "id"=NEW."entryId" FOR UPDATE;
  IF NEW."allocationId" IS NULL THEN
    IF EXISTS (SELECT 1 FROM "BankRefundAllocation" a WHERE a."organizationId"=NEW."organizationId" AND a."entryId"=NEW."entryId" AND a."kind"='BOOK' AND NOT EXISTS (SELECT 1 FROM "BankRefundAllocation" r WHERE r."reversalOfId"=a."id"))
      OR EXISTS (SELECT 1 FROM "InvoiceRefund" WHERE "id"=NEW."refundId" AND "allocationId" IS NOT NULL) THEN RAISE EXCEPTION 'bank_refund_allocation_occupied'; END IF;
    RETURN NEW;
  END IF;
  SELECT * INTO allocation FROM "BankRefundAllocation" WHERE "organizationId"=NEW."organizationId" AND "id"=NEW."allocationId" AND "entryId"=NEW."entryId";
  SELECT * INTO refund FROM "InvoiceRefund" WHERE "organizationId"=NEW."organizationId" AND "id"=NEW."refundId" AND "invoiceId"=NEW."invoiceId";
  IF allocation."id" IS NULL OR refund."id" IS NULL OR bank."currency"<>'EUR' OR bank."amount">=0 OR refund."kind"<>'REFUND' OR refund."method"<>'BANK_TRANSFER' OR refund."paymentDate"<>bank."bookingDate" OR refund."reference"<>NEW."paymentReference" OR allocation."recordedBy"<>NEW."recordedBy" OR allocation."requestHash"<>NEW."requestHash" OR allocation."reason"<>NEW."reason" THEN RAISE EXCEPTION 'bank_refund_allocation_event_invalid'; END IF;
  IF (allocation."kind"='BOOK' AND (NEW."kind"<>'LINK' OR refund."allocationId" IS DISTINCT FROM allocation."id" OR NEW."reversalOfId" IS NOT NULL))
    OR (allocation."kind"='REVERSAL' AND (NEW."kind"<>'UNLINK' OR NOT EXISTS (SELECT 1 FROM "BankRefundMatchEvent" e WHERE e."id"=NEW."reversalOfId" AND e."allocationId"=allocation."reversalOfId" AND e."refundId"=NEW."refundId" AND e."invoiceNumber"=NEW."invoiceNumber" AND e."customerName"=NEW."customerName" AND e."paymentReference"=NEW."paymentReference"))) THEN RAISE EXCEPTION 'bank_refund_allocation_event_invalid'; END IF;
  IF allocation."kind"='BOOK' AND (EXISTS (SELECT 1 FROM "InvoiceRefund" WHERE "reversalOfId"=refund."id") OR NOT EXISTS (SELECT 1 FROM "Invoice" i JOIN "BusinessPartner" c ON c."id"=i."customerId" AND c."organizationId"=i."organizationId" JOIN "Project" p ON p."id"=i."projectId" AND p."organizationId"=i."organizationId" WHERE i."id"=NEW."invoiceId" AND i."organizationId"=NEW."organizationId" AND i."status"='CANCELLED' AND i."currency"='EUR' AND i."number"=NEW."invoiceNumber" AND c."legalName"=NEW."customerName")) THEN RAISE EXCEPTION 'bank_refund_allocation_snapshot_invalid'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "BankRefundMatchEvent_allocation_guard" BEFORE INSERT ON "BankRefundMatchEvent" FOR EACH ROW EXECUTE FUNCTION "bank_refund_match_guard"();
CREATE TRIGGER "BankRefundMatchEvent_single_guard" BEFORE INSERT ON "BankRefundMatchEvent" FOR EACH ROW WHEN (NEW."allocationId" IS NULL) EXECUTE FUNCTION "bank_refund_single_match_guard"();

CREATE FUNCTION "bank_refund_allocation_final_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a "BankRefundAllocation"%ROWTYPE; bank "BankStatementEntry"%ROWTYPE; n INTEGER; total NUMERIC; customers INTEGER;
BEGIN
  IF TG_TABLE_NAME='BankRefundAllocation' THEN a:=NEW;
  ELSE SELECT * INTO a FROM "BankRefundAllocation" WHERE "id"=NEW."allocationId"; END IF;
  IF a."id" IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId"=a."organizationId" AND "id"=a."entryId" FOR UPDATE;
  IF (SELECT count(*) FROM "BankRefundAllocation" WHERE "organizationId"=a."organizationId" AND "entryId"=a."entryId")>100 OR (SELECT count(*) FROM "BankRefundAllocation" WHERE "organizationId"=a."organizationId" AND "entryId"=a."entryId" AND "kind"='BOOK')>50 THEN RAISE EXCEPTION 'bank_refund_allocation_limit'; END IF;
  IF bank."currency"<>'EUR' OR bank."amount">=0 OR NOT EXISTS (SELECT 1 FROM "BankStatementImport" s WHERE s."id"=bank."firstImportId" AND s."organizationId"=a."organizationId" AND s."sourceSha256"=a."sourceSha256") OR NOT EXISTS (SELECT 1 FROM "User" WHERE "id"=a."recordedBy" AND "organizationId"=a."organizationId" AND "status"='ACTIVE' AND "role" IN ('ADMIN','MANAGER')) THEN RAISE EXCEPTION 'bank_refund_allocation_source_invalid'; END IF;
  SELECT count(*),sum(p."amount"),count(DISTINCT i."customerId") INTO n,total,customers FROM "BankRefundMatchEvent" e JOIN "InvoiceRefund" p ON p."id"=e."refundId" JOIN "Invoice" i ON i."id"=e."invoiceId" WHERE e."allocationId"=a."id";
  IF n NOT BETWEEN 2 AND 20 OR total<>-bank."amount" OR customers<>1 OR n<>(SELECT count(DISTINCT "invoiceId") FROM "BankRefundMatchEvent" WHERE "allocationId"=a."id") THEN RAISE EXCEPTION 'bank_refund_allocation_incomplete'; END IF;
  IF a."kind"='BOOK' THEN
    IF n<>(SELECT count(*) FROM "InvoiceRefund" WHERE "allocationId"=a."id") OR EXISTS (SELECT 1 FROM "InvoiceRefund" p WHERE p."allocationId"=a."id" AND (p."kind"<>'REFUND' OR p."recordedBy"<>a."recordedBy" OR p."requestHash"<>a."requestHash" OR p."note" IS DISTINCT FROM a."reason")) THEN RAISE EXCEPTION 'bank_refund_allocation_proof_invalid'; END IF;
    IF EXISTS (SELECT 1 FROM "BankRefundAllocation" other WHERE other."organizationId"=a."organizationId" AND other."entryId"=a."entryId" AND other."id"<>a."id" AND other."kind"='BOOK' AND NOT EXISTS (SELECT 1 FROM "BankRefundAllocation" r WHERE r."reversalOfId"=other."id")) OR EXISTS (SELECT 1 FROM "BankRefundMatchEvent" e WHERE e."organizationId"=a."organizationId" AND e."entryId"=a."entryId" AND e."allocationId" IS NULL AND e."kind"='LINK' AND NOT EXISTS (SELECT 1 FROM "BankRefundMatchEvent" r WHERE r."reversalOfId"=e."id")) OR EXISTS (SELECT 1 FROM "InvoiceRefund" p WHERE p."organizationId"=a."organizationId" AND p."sourceBankEntryId"=a."entryId" AND NOT EXISTS (SELECT 1 FROM "InvoiceRefund" r WHERE r."reversalOfId"=p."id")) THEN RAISE EXCEPTION 'bank_refund_allocation_occupied'; END IF;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM "BankRefundAllocation" original WHERE original."id"=a."reversalOfId" AND original."kind"='BOOK' AND original."sourceSha256"=a."sourceSha256" AND original."reviewFingerprint"=a."reviewFingerprint") OR n<>(SELECT count(*) FROM "BankRefundMatchEvent" WHERE "allocationId"=a."reversalOfId") OR n<>(SELECT count(*) FROM "InvoiceRefund" WHERE "allocationId"=a."id") OR EXISTS (SELECT 1 FROM "BankRefundMatchEvent" e WHERE e."allocationId"=a."id" AND NOT EXISTS (SELECT 1 FROM "InvoiceRefund" r WHERE r."allocationId"=a."id" AND r."reversalOfId"=e."refundId" AND r."recordedBy"=a."recordedBy" AND r."requestHash"=a."requestHash" AND r."note"=a."reason")) THEN RAISE EXCEPTION 'bank_refund_allocation_reversal_incomplete'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER "BankRefundAllocation_final_guard" AFTER INSERT ON "BankRefundAllocation" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "bank_refund_allocation_final_guard"();
CREATE CONSTRAINT TRIGGER "BankRefundMatchEvent_allocation_final_guard" AFTER INSERT ON "BankRefundMatchEvent" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW."allocationId" IS NOT NULL) EXECUTE FUNCTION "bank_refund_allocation_final_guard"();
CREATE CONSTRAINT TRIGGER "InvoiceRefund_allocation_final_guard" AFTER INSERT ON "InvoiceRefund" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW."allocationId" IS NOT NULL) EXECUTE FUNCTION "bank_refund_allocation_final_guard"();

CREATE FUNCTION "invoice_refund_allocation_guard"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "Invoice" WHERE "organizationId"=NEW."organizationId" AND "id"=NEW."invoiceId" FOR UPDATE;
  IF NEW."kind"='REVERSAL' AND EXISTS (SELECT 1 FROM "InvoiceRefund" p WHERE p."id"=NEW."reversalOfId" AND p."allocationId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "BankRefundAllocation" a WHERE a."id"=NEW."allocationId" AND a."kind"='REVERSAL' AND a."reversalOfId"=p."allocationId")) THEN RAISE EXCEPTION 'invoice_refund_reverse_allocation_together'; END IF;
  IF NEW."kind"='REFUND' AND NEW."method"='BANK_TRANSFER' AND EXISTS (SELECT 1 FROM "InvoiceRefund" p WHERE p."organizationId"=NEW."organizationId" AND p."invoiceId"=NEW."invoiceId" AND p."kind"='REFUND' AND p."method"='BANK_TRANSFER' AND p."amount"=NEW."amount" AND p."paymentDate"=NEW."paymentDate" AND (NEW."allocationId" IS NOT NULL OR p."allocationId" IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM "InvoiceRefund" r WHERE r."reversalOfId"=p."id")) THEN RAISE EXCEPTION 'invoice_refund_bank_duplicate_review'; END IF;
  IF NEW."sourceBankEntryId" IS NOT NULL AND EXISTS (SELECT 1 FROM "BankRefundAllocation" a WHERE a."organizationId"=NEW."organizationId" AND a."entryId"=NEW."sourceBankEntryId" AND a."kind"='BOOK' AND NOT EXISTS (SELECT 1 FROM "BankRefundAllocation" r WHERE r."reversalOfId"=a."id")) THEN RAISE EXCEPTION 'bank_refund_allocation_occupied'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceRefund_allocation_guard" BEFORE INSERT ON "InvoiceRefund" FOR EACH ROW EXECUTE FUNCTION "invoice_refund_allocation_guard"();

CREATE OR REPLACE FUNCTION "bank_refund_single_match_guard"() RETURNS trigger AS $$
DECLARE bank "BankStatementEntry"%ROWTYPE; refund "InvoiceRefund"%ROWTYPE; original "BankRefundMatchEvent"%ROWTYPE; events INTEGER; links INTEGER;
BEGIN
  -- Same lock order in API, SQL and payment reversal: invoice first, bank entry second.
  PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."entryId" FOR UPDATE;
  IF NOT FOUND OR bank."currency" <> 'EUR' OR bank."amount" >= 0 THEN RAISE EXCEPTION 'bank_refund_match_entry_invalid'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE "id" = NEW."recordedBy" AND "organizationId" = NEW."organizationId" AND "status" = 'ACTIVE' AND "role" IN ('ADMIN', 'MANAGER')) THEN RAISE EXCEPTION 'bank_refund_match_actor_invalid'; END IF;
  SELECT * INTO refund FROM "InvoiceRefund" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId" AND "id" = NEW."refundId";
  IF NOT FOUND OR refund."kind" <> 'REFUND' OR refund."method" <> 'BANK_TRANSFER' OR refund."amount" <> -bank."amount" OR refund."paymentDate" <> bank."bookingDate" THEN RAISE EXCEPTION 'bank_refund_match_refund_invalid'; END IF;
  SELECT COUNT(*), COUNT(*) FILTER (WHERE "kind" = 'LINK') INTO events, links FROM "BankRefundMatchEvent" WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId" AND "allocationId" IS NULL;
  IF events >= 200 THEN RAISE EXCEPTION 'bank_refund_match_limit'; END IF;
  IF NEW."kind" = 'LINK' THEN
    IF links >= 100 THEN RAISE EXCEPTION 'bank_refund_match_link_limit'; END IF;
    IF EXISTS (SELECT 1 FROM "InvoiceRefund" WHERE "reversalOfId" = refund."id") THEN RAISE EXCEPTION 'bank_refund_match_refund_reversed'; END IF;
    IF EXISTS (SELECT 1 FROM "BankRefundMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."kind" = 'LINK' AND (e."entryId" = NEW."entryId" OR e."refundId" = NEW."refundId") AND NOT EXISTS (SELECT 1 FROM "BankRefundMatchEvent" r WHERE r."reversalOfId" = e."id")) THEN RAISE EXCEPTION 'bank_refund_match_already_linked'; END IF;
    IF NEW."paymentReference" <> refund."reference" OR NOT EXISTS (SELECT 1 FROM "Invoice" i JOIN "BusinessPartner" c ON c."id" = i."customerId" AND c."organizationId" = i."organizationId" JOIN "Project" p ON p."id" = i."projectId" AND p."organizationId" = i."organizationId" WHERE i."id" = NEW."invoiceId" AND i."organizationId" = NEW."organizationId" AND i."currency" = 'EUR' AND i."totalAmount" > 0 AND i."status" = 'CANCELLED' AND i."number" = NEW."invoiceNumber" AND c."legalName" = NEW."customerName") THEN RAISE EXCEPTION 'bank_refund_match_snapshot_invalid'; END IF;
  ELSE
    SELECT * INTO original FROM "BankRefundMatchEvent" WHERE "id" = NEW."reversalOfId" AND "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId" AND "invoiceId" = NEW."invoiceId" AND "refundId" = NEW."refundId" AND "kind" = 'LINK';
    IF NOT FOUND OR EXISTS (SELECT 1 FROM "BankRefundMatchEvent" WHERE "reversalOfId" = original."id") OR NEW."invoiceNumber" <> original."invoiceNumber" OR NEW."customerName" <> original."customerName" OR NEW."paymentReference" <> original."paymentReference" THEN RAISE EXCEPTION 'bank_refund_match_unlink_invalid'; END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

COMMIT;
