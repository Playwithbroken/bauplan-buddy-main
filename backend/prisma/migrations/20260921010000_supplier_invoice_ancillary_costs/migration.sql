CREATE TYPE "SupplierInvoiceAncillaryCostType" AS ENUM ('FREIGHT', 'SETUP', 'COATING', 'MATERIAL_SURCHARGE');
CREATE TYPE "SupplierInvoiceAncillaryAllocationMethod" AS ENUM ('DIRECT', 'EQUAL_ORDERS', 'PROPORTIONAL_NET');

CREATE TABLE "SupplierInvoiceAncillaryCost" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "supplierInvoiceId" TEXT NOT NULL,
  "invoiceLineNumber" INTEGER NOT NULL,
  "description" TEXT NOT NULL,
  "costType" "SupplierInvoiceAncillaryCostType" NOT NULL,
  "netAmount" DECIMAL(18,2) NOT NULL,
  "allocationMethod" "SupplierInvoiceAncillaryAllocationMethod" NOT NULL,
  "confirmedBy" TEXT NOT NULL,
  "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierInvoiceAncillaryCost_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierInvoiceAncillaryCost_values_check" CHECK (
    "invoiceLineNumber" > 0 AND "netAmount" > 0 AND length(btrim("description")) > 0 AND length(btrim("confirmedBy")) > 0
  )
);

CREATE TABLE "SupplierInvoiceAncillaryCostAllocation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "ancillaryCostId" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "projectId" TEXT,
  "allocatedNetAmount" DECIMAL(18,2) NOT NULL,
  "sharePercent" DECIMAL(9,4) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierInvoiceAncillaryCostAllocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierInvoiceAncillaryCostAllocation_values_check" CHECK (
    "allocatedNetAmount" > 0 AND "sharePercent" > 0 AND "sharePercent" <= 100
  )
);

CREATE UNIQUE INDEX "SupplierInvoiceAncillaryCost_org_id_key" ON "SupplierInvoiceAncillaryCost"("organizationId", "id");
CREATE UNIQUE INDEX "SupplierInvoiceAncillaryCost_org_invoice_line_key" ON "SupplierInvoiceAncillaryCost"("organizationId", "supplierInvoiceId", "invoiceLineNumber");
CREATE INDEX "SupplierInvoiceAncillaryCost_org_invoice_idx" ON "SupplierInvoiceAncillaryCost"("organizationId", "supplierInvoiceId");
CREATE UNIQUE INDEX "SupplierInvoiceAncillaryCostAllocation_org_cost_order_key" ON "SupplierInvoiceAncillaryCostAllocation"("organizationId", "ancillaryCostId", "purchaseOrderId");
CREATE INDEX "SupplierInvoiceAncillaryCostAllocation_org_order_idx" ON "SupplierInvoiceAncillaryCostAllocation"("organizationId", "purchaseOrderId");
CREATE INDEX "SupplierInvoiceAncillaryCostAllocation_org_project_idx" ON "SupplierInvoiceAncillaryCostAllocation"("organizationId", "projectId");

ALTER TABLE "SupplierInvoiceAncillaryCost" ADD CONSTRAINT "SupplierInvoiceAncillaryCost_organization_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoiceAncillaryCost" ADD CONSTRAINT "SupplierInvoiceAncillaryCost_invoice_fkey"
  FOREIGN KEY ("organizationId", "supplierInvoiceId") REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoiceAncillaryCostAllocation" ADD CONSTRAINT "SupplierInvoiceAncillaryCostAllocation_organization_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoiceAncillaryCostAllocation" ADD CONSTRAINT "SupplierInvoiceAncillaryCostAllocation_cost_fkey"
  FOREIGN KEY ("organizationId", "ancillaryCostId") REFERENCES "SupplierInvoiceAncillaryCost"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoiceAncillaryCostAllocation" ADD CONSTRAINT "SupplierInvoiceAncillaryCostAllocation_order_fkey"
  FOREIGN KEY ("organizationId", "purchaseOrderId") REFERENCES "PurchaseOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "check_supplier_invoice_ancillary_cost_allocation"() RETURNS trigger AS $$
DECLARE
  checked_organization_id TEXT;
  checked_cost_id TEXT;
  expected_amount DECIMAL(18,2);
  allocated_amount DECIMAL(18,2);
BEGIN
  checked_organization_id := COALESCE(NEW."organizationId", OLD."organizationId");
  IF TG_TABLE_NAME = 'SupplierInvoiceAncillaryCost' THEN
    checked_cost_id := COALESCE(NEW."id", OLD."id");
  ELSE
    checked_cost_id := COALESCE(NEW."ancillaryCostId", OLD."ancillaryCostId");
  END IF;
  SELECT "netAmount" INTO expected_amount FROM "SupplierInvoiceAncillaryCost"
    WHERE "organizationId" = checked_organization_id AND "id" = checked_cost_id;
  IF expected_amount IS NULL THEN RETURN NULL; END IF;
  SELECT COALESCE(SUM("allocatedNetAmount"), 0) INTO allocated_amount FROM "SupplierInvoiceAncillaryCostAllocation"
    WHERE "organizationId" = checked_organization_id AND "ancillaryCostId" = checked_cost_id;
  IF allocated_amount <> expected_amount THEN
    RAISE EXCEPTION 'ancillary cost allocation must equal cost amount';
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER "SupplierInvoiceAncillaryCost_allocation_sum"
AFTER INSERT OR UPDATE ON "SupplierInvoiceAncillaryCost" DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "check_supplier_invoice_ancillary_cost_allocation"();
CREATE CONSTRAINT TRIGGER "SupplierInvoiceAncillaryCostAllocation_allocation_sum"
AFTER INSERT OR UPDATE OR DELETE ON "SupplierInvoiceAncillaryCostAllocation" DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW EXECUTE FUNCTION "check_supplier_invoice_ancillary_cost_allocation"();

CREATE FUNCTION "supplier_invoice_ancillary_cost_immutable"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'confirmed supplier invoice ancillary costs are immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "SupplierInvoiceAncillaryCost_immutable" BEFORE UPDATE OR DELETE ON "SupplierInvoiceAncillaryCost"
FOR EACH ROW EXECUTE FUNCTION "supplier_invoice_ancillary_cost_immutable"();
CREATE TRIGGER "SupplierInvoiceAncillaryCostAllocation_immutable" BEFORE UPDATE OR DELETE ON "SupplierInvoiceAncillaryCostAllocation"
FOR EACH ROW EXECUTE FUNCTION "supplier_invoice_ancillary_cost_immutable"();
