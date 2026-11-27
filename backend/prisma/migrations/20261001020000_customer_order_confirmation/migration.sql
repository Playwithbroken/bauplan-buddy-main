CREATE TYPE "CustomerOrderConfirmationStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'INVOICED');
CREATE TABLE "CustomerOrderConfirmation" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "quoteId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "projectId" TEXT,
  "invoiceId" TEXT,
  "number" TEXT NOT NULL,
  "status" "CustomerOrderConfirmationStatus" NOT NULL DEFAULT 'DRAFT',
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "snapshot" JSONB NOT NULL CHECK (octet_length("snapshot"::text) <= 2000000),
  "snapshotHash" TEXT NOT NULL CHECK ("snapshotHash" ~ '^[a-f0-9]{64}$'),
  "sourceHash" TEXT NOT NULL CHECK ("sourceHash" ~ '^[a-f0-9]{64}$'),
  "idempotencyKey" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL CHECK ("requestHash" ~ '^[a-f0-9]{64}$'),
  "confirmedAt" TIMESTAMP(3),
  "confirmedBy" TEXT,
  "invoicedAt" TIMESTAMP(3),
  "invoiceRequestHash" TEXT CHECK ("invoiceRequestHash" IS NULL OR "invoiceRequestHash" ~ '^[a-f0-9]{64}$'),
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CustomerOrderConfirmation_state_check" CHECK (
    ("status" = 'DRAFT' AND "confirmedAt" IS NULL AND "confirmedBy" IS NULL AND "invoiceId" IS NULL AND "invoicedAt" IS NULL AND "invoiceRequestHash" IS NULL) OR
    ("status" = 'CONFIRMED' AND "confirmedAt" IS NOT NULL AND "confirmedBy" IS NOT NULL AND "invoiceId" IS NULL AND "invoicedAt" IS NULL AND "invoiceRequestHash" IS NULL) OR
    ("status" = 'INVOICED' AND "confirmedAt" IS NOT NULL AND "confirmedBy" IS NOT NULL AND "invoiceId" IS NOT NULL AND "invoicedAt" IS NOT NULL AND "invoiceRequestHash" IS NOT NULL AND "projectId" IS NOT NULL)
  )
);
CREATE UNIQUE INDEX "CustomerOrderConfirmation_quoteId_key" ON "CustomerOrderConfirmation"("quoteId");
CREATE UNIQUE INDEX "CustomerOrderConfirmation_organizationId_quoteId_key" ON "CustomerOrderConfirmation"("organizationId", "quoteId");
CREATE UNIQUE INDEX "CustomerOrderConfirmation_organizationId_id_key" ON "CustomerOrderConfirmation"("organizationId", "id");
CREATE UNIQUE INDEX "CustomerOrderConfirmation_organizationId_number_key" ON "CustomerOrderConfirmation"("organizationId", "number");
CREATE UNIQUE INDEX "CustomerOrderConfirmation_organizationId_idempotencyKey_key" ON "CustomerOrderConfirmation"("organizationId", "idempotencyKey");
CREATE UNIQUE INDEX "CustomerOrderConfirmation_organizationId_invoiceId_key" ON "CustomerOrderConfirmation"("organizationId", "invoiceId");
CREATE INDEX "CustomerOrderConfirmation_organizationId_createdAt_idx" ON "CustomerOrderConfirmation"("organizationId", "createdAt");
ALTER TABLE "CustomerOrderConfirmation" ADD CONSTRAINT "CustomerOrderConfirmation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerOrderConfirmation" ADD CONSTRAINT "CustomerOrderConfirmation_quote_fkey" FOREIGN KEY ("organizationId", "quoteId") REFERENCES "Quote"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerOrderConfirmation" ADD CONSTRAINT "CustomerOrderConfirmation_customer_fkey" FOREIGN KEY ("organizationId", "customerId") REFERENCES "BusinessPartner"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerOrderConfirmation" ADD CONSTRAINT "CustomerOrderConfirmation_project_fkey" FOREIGN KEY ("organizationId", "projectId") REFERENCES "Project"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CustomerOrderConfirmation" ADD CONSTRAINT "CustomerOrderConfirmation_invoice_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "Invoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Guard the links even if a parent is reassigned by another code path later.
CREATE UNIQUE INDEX "Quote_organizationId_id_customerId_key" ON "Quote"("organizationId", "id", "customerId");
CREATE UNIQUE INDEX "Project_organizationId_id_customerId_quoteId_key" ON "Project"("organizationId", "id", "customerId", "quoteId");
CREATE UNIQUE INDEX "Invoice_organizationId_id_customerId_projectId_key" ON "Invoice"("organizationId", "id", "customerId", "projectId");
ALTER TABLE "CustomerOrderConfirmation" ADD CONSTRAINT "CustomerOrderConfirmation_quote_customer_guard" FOREIGN KEY ("organizationId", "quoteId", "customerId") REFERENCES "Quote"("organizationId", "id", "customerId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "CustomerOrderConfirmation" ADD CONSTRAINT "CustomerOrderConfirmation_project_source_guard" FOREIGN KEY ("organizationId", "projectId", "customerId", "quoteId") REFERENCES "Project"("organizationId", "id", "customerId", "quoteId") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "CustomerOrderConfirmation" ADD CONSTRAINT "CustomerOrderConfirmation_invoice_source_guard" FOREIGN KEY ("organizationId", "invoiceId", "customerId", "projectId") REFERENCES "Invoice"("organizationId", "id", "customerId", "projectId") ON DELETE RESTRICT ON UPDATE RESTRICT;

CREATE FUNCTION protect_customer_order_confirmation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE linked_customer TEXT; linked_quote TEXT; linked_project TEXT;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'customer_order_confirmation_delete_forbidden'; END IF;
  SELECT "customerId" INTO linked_customer FROM "Quote" WHERE id = NEW."quoteId" AND "organizationId" = NEW."organizationId";
  IF linked_customer IS DISTINCT FROM NEW."customerId" THEN RAISE EXCEPTION 'customer_order_confirmation_customer_mismatch'; END IF;
  IF NEW."projectId" IS NOT NULL THEN
    SELECT "customerId", "quoteId" INTO linked_customer, linked_quote FROM "Project" WHERE id = NEW."projectId" AND "organizationId" = NEW."organizationId";
    IF linked_customer IS DISTINCT FROM NEW."customerId" OR linked_quote IS DISTINCT FROM NEW."quoteId" THEN RAISE EXCEPTION 'customer_order_confirmation_project_mismatch'; END IF;
  END IF;
  IF NEW."invoiceId" IS NOT NULL THEN
    SELECT "customerId", "projectId" INTO linked_customer, linked_project FROM "Invoice" WHERE id = NEW."invoiceId" AND "organizationId" = NEW."organizationId";
    IF linked_customer IS DISTINCT FROM NEW."customerId" OR linked_project IS DISTINCT FROM NEW."projectId" THEN RAISE EXCEPTION 'customer_order_confirmation_invoice_mismatch'; END IF;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF ROW(NEW.id, NEW."organizationId", NEW."quoteId", NEW."customerId", NEW.number, NEW.snapshot, NEW."snapshotHash", NEW."sourceHash", NEW."idempotencyKey", NEW."requestHash", NEW."createdBy", NEW."createdAt") IS DISTINCT FROM
       ROW(OLD.id, OLD."organizationId", OLD."quoteId", OLD."customerId", OLD.number, OLD.snapshot, OLD."snapshotHash", OLD."sourceHash", OLD."idempotencyKey", OLD."requestHash", OLD."createdBy", OLD."createdAt") THEN RAISE EXCEPTION 'customer_order_confirmation_snapshot_immutable'; END IF;
    IF NEW.version <> OLD.version + 1 OR NOT ((OLD.status = 'DRAFT' AND NEW.status = 'CONFIRMED') OR (OLD.status = 'CONFIRMED' AND NEW.status = 'INVOICED')) THEN RAISE EXCEPTION 'customer_order_confirmation_transition_invalid'; END IF;
    IF OLD."projectId" IS NOT NULL AND NEW."projectId" IS DISTINCT FROM OLD."projectId" THEN RAISE EXCEPTION 'customer_order_confirmation_project_immutable'; END IF;
    IF OLD."confirmedAt" IS NOT NULL AND ROW(NEW."confirmedAt", NEW."confirmedBy") IS DISTINCT FROM ROW(OLD."confirmedAt", OLD."confirmedBy") THEN RAISE EXCEPTION 'customer_order_confirmation_approval_immutable'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "CustomerOrderConfirmation_protect" BEFORE INSERT OR UPDATE OR DELETE ON "CustomerOrderConfirmation" FOR EACH ROW EXECUTE FUNCTION protect_customer_order_confirmation();
