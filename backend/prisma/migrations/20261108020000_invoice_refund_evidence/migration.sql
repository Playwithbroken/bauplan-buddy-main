CREATE TABLE "InvoiceRefund" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('REFUND','REVERSAL')),
  "amount" DECIMAL(18,2) NOT NULL CHECK ("amount" > 0),
  "paymentDate" DATE NOT NULL,
  "method" TEXT NOT NULL CHECK ("method" IN ('BANK_TRANSFER','CASH','CARD','OTHER')),
  "reference" TEXT NOT NULL CHECK (LENGTH(TRIM("reference")) BETWEEN 3 AND 200),
  "note" TEXT CHECK ("note" IS NULL OR LENGTH("note") <= 1000),
  "reversalOfId" TEXT UNIQUE,
  "idempotencyKey" TEXT NOT NULL CHECK ("idempotencyKey" ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$'),
  "requestHash" TEXT NOT NULL CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "InvoiceRefund_reversal_check" CHECK (("kind"='REFUND' AND "reversalOfId" IS NULL) OR ("kind"='REVERSAL' AND "reversalOfId" IS NOT NULL AND LENGTH(TRIM(COALESCE("note",''))) >= 5)),
  UNIQUE ("organizationId","invoiceId","id"),
  UNIQUE ("organizationId","idempotencyKey"),
  FOREIGN KEY ("organizationId","invoiceId") REFERENCES "InvoiceCancellationBooking"("organizationId","invoiceId") ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY ("organizationId","recordedBy") REFERENCES "User"("organizationId","id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY ("organizationId","invoiceId","reversalOfId") REFERENCES "InvoiceRefund"("organizationId","invoiceId","id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "InvoiceRefund_organizationId_invoiceId_createdAt_idx" ON "InvoiceRefund"("organizationId","invoiceId","createdAt");

CREATE FUNCTION invoice_refund_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE booking "InvoiceCancellationBooking"%ROWTYPE; original "InvoiceRefund"%ROWTYPE;
  refunded NUMERIC; entry_count INTEGER; refund_count INTEGER;
BEGIN
  IF TG_OP <> 'INSERT' THEN RAISE EXCEPTION 'invoice_refund_immutable' USING ERRCODE='23514'; END IF;
  PERFORM 1 FROM "Invoice" WHERE "organizationId"=NEW."organizationId" AND "id"=NEW."invoiceId" AND "status"='CANCELLED' AND "currency"='EUR' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'invoice_refund_source_invalid' USING ERRCODE='23514'; END IF;
  SELECT * INTO booking FROM "InvoiceCancellationBooking" WHERE "organizationId"=NEW."organizationId" AND "invoiceId"=NEW."invoiceId";
  IF NOT FOUND OR booking."refundDueAmount" <= 0 OR NEW."paymentDate" < booking."bookingDate"
    OR NEW."paymentDate" > (CURRENT_TIMESTAMP AT TIME ZONE 'Europe/Berlin')::date
    OR NOT EXISTS (SELECT 1 FROM "User" WHERE "organizationId"=NEW."organizationId" AND "id"=NEW."recordedBy" AND "status"='ACTIVE' AND "role" IN ('ADMIN','MANAGER')) THEN
    RAISE EXCEPTION 'invoice_refund_source_invalid' USING ERRCODE='23514';
  END IF;
  SELECT COUNT(*), COUNT(*) FILTER (WHERE "kind"='REFUND'), COALESCE(SUM(CASE WHEN "kind"='REFUND' THEN "amount" ELSE -"amount" END),0)
    INTO entry_count,refund_count,refunded FROM "InvoiceRefund" WHERE "organizationId"=NEW."organizationId" AND "invoiceId"=NEW."invoiceId";
  IF entry_count >= 1000 OR (NEW."kind"='REFUND' AND refund_count >= 500) THEN RAISE EXCEPTION 'invoice_refund_limit' USING ERRCODE='23514'; END IF;
  IF NEW."kind"='REVERSAL' THEN
    SELECT * INTO original FROM "InvoiceRefund" WHERE "organizationId"=NEW."organizationId" AND "invoiceId"=NEW."invoiceId" AND "id"=NEW."reversalOfId";
    IF NOT FOUND OR original."kind" <> 'REFUND' OR original."amount" <> NEW."amount" OR original."paymentDate" <> NEW."paymentDate" OR original."method" <> NEW."method" OR original."reference" <> NEW."reference" THEN
      RAISE EXCEPTION 'invoice_refund_reversal_invalid' USING ERRCODE='23514';
    END IF;
    refunded := refunded - NEW."amount";
  ELSE refunded := refunded + NEW."amount";
  END IF;
  IF refunded < 0 OR refunded > booking."refundDueAmount" THEN RAISE EXCEPTION 'invoice_refund_exceeds_credit' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoiceRefund_guard" BEFORE INSERT OR UPDATE OR DELETE ON "InvoiceRefund" FOR EACH ROW EXECUTE FUNCTION invoice_refund_guard();
