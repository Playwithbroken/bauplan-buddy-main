-- One-time, auditable migration bridge from the local desktop workspace.
DROP INDEX IF EXISTS "Supplier_code_key";
DROP INDEX IF EXISTS "InventoryItem_sku_key";
CREATE UNIQUE INDEX "Supplier_organizationId_code_key" ON "Supplier"("organizationId", "code");
CREATE UNIQUE INDEX "InventoryItem_organizationId_sku_key" ON "InventoryItem"("organizationId", "sku");

ALTER TABLE "PurchaseOrder"
  ADD COLUMN "deliveryAddress" TEXT,
  ADD COLUMN "requestedBy" TEXT,
  ADD COLUMN "sourceLocalId" TEXT;

ALTER TABLE "GoodsReceipt" ADD COLUMN "sourceLocalId" TEXT;
ALTER TABLE "SupplierInvoice"
  ADD COLUMN "taxRate" DECIMAL(6,3) NOT NULL DEFAULT 19,
  ADD COLUMN "sourceLocalId" TEXT;

CREATE UNIQUE INDEX "PurchaseOrder_organizationId_sourceLocalId_key"
  ON "PurchaseOrder"("organizationId", "sourceLocalId");
CREATE UNIQUE INDEX "GoodsReceipt_organizationId_sourceLocalId_key"
  ON "GoodsReceipt"("organizationId", "sourceLocalId");
CREATE UNIQUE INDEX "SupplierInvoice_organizationId_sourceLocalId_key"
  ON "SupplierInvoice"("organizationId", "sourceLocalId");

CREATE TABLE "ProcurementImportReceipt" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "schemaVersion" INTEGER NOT NULL,
  "sourceHash" TEXT NOT NULL,
  "hashAlgorithm" TEXT NOT NULL DEFAULT 'sha256',
  "canonicalization" TEXT NOT NULL DEFAULT 'bauplan-procurement-import-v1',
  "purchaseOrderCount" INTEGER NOT NULL,
  "goodsReceiptCount" INTEGER NOT NULL,
  "supplierInvoiceCount" INTEGER NOT NULL,
  "importedBy" TEXT NOT NULL,
  "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProcurementImportReceipt_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProcurementImportReceipt_organizationId_key"
  ON "ProcurementImportReceipt"("organizationId");
CREATE INDEX "ProcurementImportReceipt_sourceHash_idx"
  ON "ProcurementImportReceipt"("sourceHash");
ALTER TABLE "ProcurementImportReceipt" ADD CONSTRAINT "ProcurementImportReceipt_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
