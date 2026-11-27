BEGIN;

CREATE TYPE "OrderBillingType" AS ENUM ('ADVANCE', 'FINAL');

CREATE TABLE "CustomerOrderBillingInvoice" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "orderConfirmationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "billingType" "OrderBillingType" NOT NULL,
  "sequenceNumber" INTEGER NOT NULL CHECK ("sequenceNumber" > 0),
  "percentage" NUMERIC CHECK ("percentage" IS NULL OR ("percentage" > 0 AND "percentage" <= 100)),
  "deductedAdvanceNet" NUMERIC NOT NULL DEFAULT 0 CHECK ("deductedAdvanceNet" >= 0),
  "deductedAdvanceTax" NUMERIC NOT NULL DEFAULT 0 CHECK ("deductedAdvanceTax" >= 0),
  "deductedAdvanceTotal" NUMERIC NOT NULL DEFAULT 0 CHECK ("deductedAdvanceTotal" >= 0),
  "idempotencyKey" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomerOrderBillingInvoice_deduction_check" CHECK (
    ("billingType" = 'ADVANCE' AND "deductedAdvanceNet" = 0 AND "deductedAdvanceTax" = 0 AND "deductedAdvanceTotal" = 0) OR
    ("billingType" = 'FINAL' AND "percentage" IS NULL AND "deductedAdvanceNet" + "deductedAdvanceTax" = "deductedAdvanceTotal")
  )
);

CREATE UNIQUE INDEX "CustomerOrderBillingInvoice_organizationId_invoiceId_key"
  ON "CustomerOrderBillingInvoice"("organizationId", "invoiceId");
CREATE UNIQUE INDEX "CustomerOrderBillingInvoice_org_orderConf_seq_key"
  ON "CustomerOrderBillingInvoice"("organizationId", "orderConfirmationId", "sequenceNumber");
CREATE UNIQUE INDEX "CustomerOrderBillingInvoice_organizationId_idempotencyKey_key"
  ON "CustomerOrderBillingInvoice"("organizationId", "idempotencyKey");
CREATE INDEX "CustomerOrderBillingInvoice_org_orderConf_createdAt_idx"
  ON "CustomerOrderBillingInvoice"("organizationId", "orderConfirmationId", "createdAt");

ALTER TABLE "CustomerOrderBillingInvoice"
  ADD CONSTRAINT "CustomerOrderBillingInvoice_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CustomerOrderBillingInvoice"
  ADD CONSTRAINT "CustomerOrderBillingInvoice_orderConfirmation_fkey"
  FOREIGN KEY ("organizationId", "orderConfirmationId") REFERENCES "CustomerOrderConfirmation"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE "CustomerOrderBillingInvoice"
  ADD CONSTRAINT "CustomerOrderBillingInvoice_invoice_fkey"
  FOREIGN KEY ("organizationId", "invoiceId", "customerId", "projectId") REFERENCES "Invoice"("organizationId", "id", "customerId", "projectId")
  ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE FUNCTION protect_customer_order_billing_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  order_row "CustomerOrderConfirmation"%ROWTYPE;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    RAISE EXCEPTION 'customer_order_billing_invoice_immutable' USING ERRCODE = '23514';
  END IF;

  SELECT * INTO order_row
  FROM "CustomerOrderConfirmation"
  WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."orderConfirmationId"
  FOR UPDATE;

  IF NOT FOUND OR order_row."status" <> 'CONFIRMED' OR order_row."customerId" IS DISTINCT FROM NEW."customerId" THEN
    RAISE EXCEPTION 'customer_order_billing_order_invalid' USING ERRCODE = '23514';
  END IF;

  IF EXISTS (
    SELECT 1 FROM "CustomerOrderBillingInvoice"
    WHERE "organizationId" = NEW."organizationId"
      AND "orderConfirmationId" = NEW."orderConfirmationId"
      AND "billingType" = 'FINAL'
  ) THEN
    RAISE EXCEPTION 'customer_order_billing_already_finalized' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "CustomerOrderBillingInvoice_protect"
  BEFORE INSERT OR UPDATE OR DELETE ON "CustomerOrderBillingInvoice"
  FOR EACH ROW EXECUTE FUNCTION protect_customer_order_billing_invoice();

COMMIT;
