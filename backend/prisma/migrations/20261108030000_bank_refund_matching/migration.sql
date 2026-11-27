-- Links imported outgoing evidence to EXISTING refunds only; no money or credit is changed.
CREATE TABLE "BankRefundMatchEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "refundId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "invoiceNumber" TEXT NOT NULL,
  "customerName" TEXT NOT NULL,
  "paymentReference" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "reversalOfId" TEXT,
  "idempotencyKey" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BankRefundMatchEvent_kind_check" CHECK (("kind" = 'LINK' AND "reversalOfId" IS NULL) OR ("kind" = 'UNLINK' AND "reversalOfId" IS NOT NULL)),
  CONSTRAINT "BankRefundMatchEvent_reason_check" CHECK (length(btrim("reason")) BETWEEN 5 AND 1000),
  CONSTRAINT "BankRefundMatchEvent_hash_check" CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "BankRefundMatchEvent_org_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT,
  CONSTRAINT "BankRefundMatchEvent_entry_fkey" FOREIGN KEY ("organizationId", "entryId") REFERENCES "BankStatementEntry"("organizationId", "id") ON DELETE RESTRICT,
  CONSTRAINT "BankRefundMatchEvent_payment_fkey" FOREIGN KEY ("organizationId", "invoiceId", "refundId") REFERENCES "InvoiceRefund"("organizationId", "invoiceId", "id") ON DELETE RESTRICT,
  CONSTRAINT "BankRefundMatchEvent_actor_fkey" FOREIGN KEY ("organizationId", "recordedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "BankRefundMatchEvent_scope_key" ON "BankRefundMatchEvent"("organizationId", "entryId", "invoiceId", "refundId", "id");
CREATE UNIQUE INDEX "BankRefundMatchEvent_organizationId_idempotencyKey_key" ON "BankRefundMatchEvent"("organizationId", "idempotencyKey");
CREATE UNIQUE INDEX "BankRefundMatchEvent_reversalOfId_key" ON "BankRefundMatchEvent"("reversalOfId");
CREATE INDEX "BankRefundMatchEvent_organizationId_entryId_createdAt_id_idx" ON "BankRefundMatchEvent"("organizationId", "entryId", "createdAt", "id");
CREATE INDEX "BankRefundMatchEvent_organizationId_refundId_idx" ON "BankRefundMatchEvent"("organizationId", "refundId");
ALTER TABLE "BankRefundMatchEvent" ADD CONSTRAINT "BankRefundMatchEvent_reversal_fkey" FOREIGN KEY ("organizationId", "entryId", "invoiceId", "refundId", "reversalOfId") REFERENCES "BankRefundMatchEvent"("organizationId", "entryId", "invoiceId", "refundId", "id") ON DELETE RESTRICT;
CREATE TRIGGER "BankRefundMatchEvent_immutable" BEFORE UPDATE OR DELETE ON "BankRefundMatchEvent" FOR EACH ROW EXECUTE FUNCTION "bank_statement_immutable"();
CREATE FUNCTION "bank_refund_match_guard"() RETURNS trigger AS $$
DECLARE bank "BankStatementEntry"%ROWTYPE; refund "InvoiceRefund"%ROWTYPE; original "BankRefundMatchEvent"%ROWTYPE; events INTEGER; links INTEGER;
BEGIN
  -- Same lock order in API, SQL and payment reversal: invoice first, bank entry second.
  PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."entryId" FOR UPDATE;
  IF NOT FOUND OR bank."currency" <> 'EUR' OR bank."amount" >= 0 THEN RAISE EXCEPTION 'bank_refund_match_entry_invalid'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE "id" = NEW."recordedBy" AND "organizationId" = NEW."organizationId" AND "status" = 'ACTIVE' AND "role" IN ('ADMIN', 'MANAGER')) THEN RAISE EXCEPTION 'bank_refund_match_actor_invalid'; END IF;
  SELECT * INTO refund FROM "InvoiceRefund" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId" AND "id" = NEW."refundId";
  IF NOT FOUND OR refund."kind" <> 'REFUND' OR refund."method" <> 'BANK_TRANSFER' OR refund."amount" <> -bank."amount" OR refund."paymentDate" <> bank."bookingDate" THEN RAISE EXCEPTION 'bank_refund_match_refund_invalid'; END IF;
  SELECT COUNT(*), COUNT(*) FILTER (WHERE "kind" = 'LINK') INTO events, links FROM "BankRefundMatchEvent" WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId";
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
CREATE TRIGGER "BankRefundMatchEvent_insert_guard" BEFORE INSERT ON "BankRefundMatchEvent" FOR EACH ROW EXECUTE FUNCTION "bank_refund_match_guard"();
CREATE FUNCTION "invoice_refund_bank_match_reversal_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."kind" = 'REVERSAL' THEN
    PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
    IF EXISTS (SELECT 1 FROM "BankRefundMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."refundId" = NEW."reversalOfId" AND e."kind" = 'LINK' AND NOT EXISTS (SELECT 1 FROM "BankRefundMatchEvent" r WHERE r."reversalOfId" = e."id")) THEN RAISE EXCEPTION 'invoice_refund_unlink_bank_match_first'; END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "InvoiceRefund_bank_match_reversal_guard" BEFORE INSERT ON "InvoiceRefund" FOR EACH ROW EXECUTE FUNCTION "invoice_refund_bank_match_reversal_guard"();
