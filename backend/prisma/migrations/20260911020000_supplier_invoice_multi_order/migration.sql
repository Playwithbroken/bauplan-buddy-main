CREATE TABLE "SupplierInvoiceOrderAllocation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "supplierInvoiceId" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "allocatedNetAmount" DECIMAL(18,2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierInvoiceOrderAllocation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierInvoiceOrderAllocation_amount_check" CHECK ("allocatedNetAmount" >= 0)
);

CREATE UNIQUE INDEX "SupplierInvoiceOrderAllocation_org_invoice_order_key"
  ON "SupplierInvoiceOrderAllocation"("organizationId", "supplierInvoiceId", "purchaseOrderId");
CREATE INDEX "SupplierInvoiceOrderAllocation_org_order_idx"
  ON "SupplierInvoiceOrderAllocation"("organizationId", "purchaseOrderId");

ALTER TABLE "SupplierInvoiceOrderAllocation"
  ADD CONSTRAINT "SupplierInvoiceOrderAllocation_organization_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoiceOrderAllocation"
  ADD CONSTRAINT "SupplierInvoiceOrderAllocation_invoice_fkey"
  FOREIGN KEY ("organizationId", "supplierInvoiceId") REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoiceOrderAllocation"
  ADD CONSTRAINT "SupplierInvoiceOrderAllocation_order_fkey"
  FOREIGN KEY ("organizationId", "purchaseOrderId") REFERENCES "PurchaseOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "SupplierInvoiceOrderAllocation" ("id", "organizationId", "supplierInvoiceId", "purchaseOrderId", "allocatedNetAmount")
SELECT 'allocation-' || invoice."id", invoice."organizationId", invoice."id", invoice."purchaseOrderId", invoice."netAmount"
FROM "SupplierInvoice" invoice;
