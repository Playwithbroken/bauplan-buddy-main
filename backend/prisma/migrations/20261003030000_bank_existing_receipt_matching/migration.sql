-- Links imported evidence to EXISTING receipts only; invoice balances are unchanged.
CREATE TABLE "BankPaymentMatchEvent" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "paymentId" TEXT NOT NULL,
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
  CONSTRAINT "BankPaymentMatchEvent_kind_check" CHECK (("kind" = 'LINK' AND "reversalOfId" IS NULL) OR ("kind" = 'UNLINK' AND "reversalOfId" IS NOT NULL)),
  CONSTRAINT "BankPaymentMatchEvent_reason_check" CHECK (length(btrim("reason")) BETWEEN 5 AND 1000),
  CONSTRAINT "BankPaymentMatchEvent_hash_check" CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  CONSTRAINT "BankPaymentMatchEvent_org_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT,
  CONSTRAINT "BankPaymentMatchEvent_entry_fkey" FOREIGN KEY ("organizationId", "entryId") REFERENCES "BankStatementEntry"("organizationId", "id") ON DELETE RESTRICT,
  CONSTRAINT "BankPaymentMatchEvent_payment_fkey" FOREIGN KEY ("organizationId", "invoiceId", "paymentId") REFERENCES "InvoicePayment"("organizationId", "invoiceId", "id") ON DELETE RESTRICT,
  CONSTRAINT "BankPaymentMatchEvent_actor_fkey" FOREIGN KEY ("organizationId", "recordedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT
);
CREATE UNIQUE INDEX "BankPaymentMatchEvent_scope_key" ON "BankPaymentMatchEvent"("organizationId", "entryId", "invoiceId", "paymentId", "id");
CREATE UNIQUE INDEX "BankPaymentMatchEvent_organizationId_idempotencyKey_key" ON "BankPaymentMatchEvent"("organizationId", "idempotencyKey");
CREATE UNIQUE INDEX "BankPaymentMatchEvent_reversalOfId_key" ON "BankPaymentMatchEvent"("reversalOfId");
CREATE INDEX "BankPaymentMatchEvent_organizationId_entryId_createdAt_id_idx" ON "BankPaymentMatchEvent"("organizationId", "entryId", "createdAt", "id");
CREATE INDEX "BankPaymentMatchEvent_organizationId_paymentId_idx" ON "BankPaymentMatchEvent"("organizationId", "paymentId");
ALTER TABLE "BankPaymentMatchEvent" ADD CONSTRAINT "BankPaymentMatchEvent_reversal_fkey" FOREIGN KEY ("organizationId", "entryId", "invoiceId", "paymentId", "reversalOfId") REFERENCES "BankPaymentMatchEvent"("organizationId", "entryId", "invoiceId", "paymentId", "id") ON DELETE RESTRICT;
CREATE TRIGGER "BankPaymentMatchEvent_immutable" BEFORE UPDATE OR DELETE ON "BankPaymentMatchEvent" FOR EACH ROW EXECUTE FUNCTION "bank_statement_immutable"();
CREATE FUNCTION "bank_payment_match_guard"() RETURNS trigger AS $$
DECLARE bank "BankStatementEntry"%ROWTYPE; receipt "InvoicePayment"%ROWTYPE; original "BankPaymentMatchEvent"%ROWTYPE; events INTEGER; links INTEGER;
BEGIN
  -- Same lock order in API, SQL and payment reversal: invoice first, bank entry second.
  PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
  SELECT * INTO bank FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."entryId" FOR UPDATE;
  IF NOT FOUND OR bank."currency" <> 'EUR' OR bank."amount" <= 0 THEN RAISE EXCEPTION 'bank_match_entry_invalid'; END IF;
  IF NOT EXISTS (SELECT 1 FROM "User" WHERE "id" = NEW."recordedBy" AND "organizationId" = NEW."organizationId" AND "status" = 'ACTIVE' AND "role" IN ('ADMIN', 'MANAGER')) THEN RAISE EXCEPTION 'bank_match_actor_invalid'; END IF;
  SELECT * INTO receipt FROM "InvoicePayment" WHERE "organizationId" = NEW."organizationId" AND "invoiceId" = NEW."invoiceId" AND "id" = NEW."paymentId";
  IF NOT FOUND OR receipt."kind" <> 'RECEIPT' OR receipt."method" <> 'BANK_TRANSFER' OR receipt."amount" <> bank."amount" OR receipt."paymentDate" <> bank."bookingDate" THEN RAISE EXCEPTION 'bank_match_receipt_invalid'; END IF;
  SELECT COUNT(*), COUNT(*) FILTER (WHERE "kind" = 'LINK') INTO events, links FROM "BankPaymentMatchEvent" WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId";
  IF events >= 200 THEN RAISE EXCEPTION 'bank_match_limit'; END IF;
  IF NEW."kind" = 'LINK' THEN
    IF links >= 100 THEN RAISE EXCEPTION 'bank_match_link_limit'; END IF;
    IF EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "reversalOfId" = receipt."id") THEN RAISE EXCEPTION 'bank_match_receipt_reversed'; END IF;
    IF EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."kind" = 'LINK' AND (e."entryId" = NEW."entryId" OR e."paymentId" = NEW."paymentId") AND NOT EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" r WHERE r."reversalOfId" = e."id")) THEN RAISE EXCEPTION 'bank_match_already_linked'; END IF;
    IF NEW."paymentReference" <> receipt."reference" OR NOT EXISTS (SELECT 1 FROM "Invoice" i JOIN "BusinessPartner" c ON c."id" = i."customerId" AND c."organizationId" = i."organizationId" JOIN "Project" p ON p."id" = i."projectId" AND p."organizationId" = i."organizationId" WHERE i."id" = NEW."invoiceId" AND i."organizationId" = NEW."organizationId" AND i."currency" = 'EUR' AND i."totalAmount" > 0 AND i."status" IN ('SENT', 'OVERDUE', 'PAID') AND i."number" = NEW."invoiceNumber" AND c."legalName" = NEW."customerName") THEN RAISE EXCEPTION 'bank_match_snapshot_invalid'; END IF;
  ELSE
    SELECT * INTO original FROM "BankPaymentMatchEvent" WHERE "id" = NEW."reversalOfId" AND "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId" AND "invoiceId" = NEW."invoiceId" AND "paymentId" = NEW."paymentId" AND "kind" = 'LINK';
    IF NOT FOUND OR EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" WHERE "reversalOfId" = original."id") OR NEW."invoiceNumber" <> original."invoiceNumber" OR NEW."customerName" <> original."customerName" OR NEW."paymentReference" <> original."paymentReference" THEN RAISE EXCEPTION 'bank_match_unlink_invalid'; END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "BankPaymentMatchEvent_insert_guard" BEFORE INSERT ON "BankPaymentMatchEvent" FOR EACH ROW EXECUTE FUNCTION "bank_payment_match_guard"();
CREATE FUNCTION "invoice_payment_bank_match_reversal_guard"() RETURNS trigger AS $$
BEGIN
  IF NEW."kind" = 'REVERSAL' THEN
    PERFORM 1 FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."invoiceId" FOR UPDATE;
    IF EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" e WHERE e."organizationId" = NEW."organizationId" AND e."paymentId" = NEW."reversalOfId" AND e."kind" = 'LINK' AND NOT EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" r WHERE r."reversalOfId" = e."id")) THEN RAISE EXCEPTION 'invoice_payment_unlink_bank_match_first'; END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "InvoicePayment_bank_match_reversal_guard" BEFORE INSERT ON "InvoicePayment" FOR EACH ROW EXECUTE FUNCTION "invoice_payment_bank_match_reversal_guard"();
