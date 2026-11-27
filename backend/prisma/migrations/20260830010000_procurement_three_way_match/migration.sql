-- Shared procurement foundation for web and desktop clients.
ALTER TABLE "PurchaseOrderLine"
  ALTER COLUMN "quantity" TYPE DECIMAL(18,3) USING "quantity"::DECIMAL,
  ALTER COLUMN "receivedQuantity" TYPE DECIMAL(18,3) USING "receivedQuantity"::DECIMAL;

ALTER TABLE "GoodsReceiptLine"
  ALTER COLUMN "receivedQuantity" TYPE DECIMAL(18,3) USING "receivedQuantity"::DECIMAL;

ALTER TABLE "PurchaseOrder" ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "GoodsReceipt" ADD COLUMN "supplierDeliveryNoteNumber" TEXT;
ALTER TABLE "GoodsReceipt" ADD COLUMN "organizationId" TEXT;

UPDATE "GoodsReceipt" receipt
SET "organizationId" = purchase_order."organizationId"
FROM "PurchaseOrder" purchase_order
WHERE receipt."purchaseOrderId" = purchase_order."id";

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "GoodsReceipt" WHERE "organizationId" IS NULL) THEN
    RAISE EXCEPTION 'Procurement migration blocked: goods receipt without tenant';
  END IF;
END $$;

ALTER TABLE "GoodsReceipt" ALTER COLUMN "organizationId" SET NOT NULL;

DROP INDEX IF EXISTS "PurchaseOrder_number_key";
DROP INDEX IF EXISTS "GoodsReceipt_number_key";
CREATE UNIQUE INDEX "PurchaseOrder_organizationId_number_key" ON "PurchaseOrder"("organizationId", "number");
CREATE UNIQUE INDEX "PurchaseOrder_organizationId_id_key" ON "PurchaseOrder"("organizationId", "id");
CREATE UNIQUE INDEX "Supplier_organizationId_id_key" ON "Supplier"("organizationId", "id");
CREATE UNIQUE INDEX "GoodsReceipt_organizationId_number_key" ON "GoodsReceipt"("organizationId", "number");
CREATE INDEX "GoodsReceipt_organizationId_receiptDate_idx" ON "GoodsReceipt"("organizationId", "receiptDate");

ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GoodsReceipt" DROP CONSTRAINT "GoodsReceipt_purchaseOrderId_fkey";
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_organizationId_purchaseOrderId_fkey"
  FOREIGN KEY ("organizationId", "purchaseOrderId") REFERENCES "PurchaseOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TYPE "SupplierInvoiceStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'REJECTED', 'PAID');
CREATE TYPE "SupplierInvoiceMatchStatus" AS ENUM ('MATCHED', 'REVIEW_REQUIRED', 'BLOCKED');

CREATE TABLE "SupplierInvoice" (
  "id" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "invoiceNumber" TEXT NOT NULL,
  "invoiceDate" TIMESTAMP(3) NOT NULL,
  "dueDate" TIMESTAMP(3) NOT NULL,
  "status" "SupplierInvoiceStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
  "matchStatus" "SupplierInvoiceMatchStatus" NOT NULL DEFAULT 'MATCHED',
  "netAmount" DECIMAL(18,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'EUR',
  "version" INTEGER NOT NULL DEFAULT 1,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "paidBy" TEXT,
  "paidAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "organizationId" TEXT NOT NULL,
  "supplierId" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  CONSTRAINT "SupplierInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SupplierInvoiceLine" (
  "id" TEXT NOT NULL,
  "supplierInvoiceId" TEXT NOT NULL,
  "purchaseOrderLineId" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "quantity" DECIMAL(18,3) NOT NULL,
  "unitPrice" DECIMAL(18,4) NOT NULL,
  "netAmount" DECIMAL(18,2) NOT NULL,
  "priceDeviationPercent" DECIMAL(9,4) NOT NULL,
  CONSTRAINT "SupplierInvoiceLine_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProcurementAuditEvent" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "actorRole" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProcurementAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SupplierInvoice_organizationId_number_key" ON "SupplierInvoice"("organizationId", "number");
CREATE UNIQUE INDEX "SupplierInvoice_organizationId_supplierId_invoiceNumber_key" ON "SupplierInvoice"("organizationId", "supplierId", "invoiceNumber");
CREATE INDEX "SupplierInvoice_organizationId_status_dueDate_idx" ON "SupplierInvoice"("organizationId", "status", "dueDate");
CREATE INDEX "SupplierInvoice_organizationId_matchStatus_idx" ON "SupplierInvoice"("organizationId", "matchStatus");
CREATE INDEX "ProcurementAuditEvent_organizationId_occurredAt_idx" ON "ProcurementAuditEvent"("organizationId", "occurredAt");
CREATE INDEX "ProcurementAuditEvent_organizationId_entityType_entityId_idx" ON "ProcurementAuditEvent"("organizationId", "entityType", "entityId");

ALTER TABLE "SupplierInvoice" ADD CONSTRAINT "SupplierInvoice_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoice" ADD CONSTRAINT "SupplierInvoice_organizationId_supplierId_fkey"
  FOREIGN KEY ("organizationId", "supplierId") REFERENCES "Supplier"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoice" ADD CONSTRAINT "SupplierInvoice_organizationId_purchaseOrderId_fkey"
  FOREIGN KEY ("organizationId", "purchaseOrderId") REFERENCES "PurchaseOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoiceLine" ADD CONSTRAINT "SupplierInvoiceLine_supplierInvoiceId_fkey"
  FOREIGN KEY ("supplierInvoiceId") REFERENCES "SupplierInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoiceLine" ADD CONSTRAINT "SupplierInvoiceLine_purchaseOrderLineId_fkey"
  FOREIGN KEY ("purchaseOrderLineId") REFERENCES "PurchaseOrderLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ProcurementAuditEvent" ADD CONSTRAINT "ProcurementAuditEvent_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
