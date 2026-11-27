CREATE TABLE "GoodsReceiptBatch" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "documentInboxItemId" TEXT NOT NULL,
  "extractionHash" TEXT NOT NULL,
  "assignments" JSONB NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GoodsReceiptBatch_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "GoodsReceiptBatch_organizationId_id_key" ON "GoodsReceiptBatch"("organizationId", "id");
CREATE UNIQUE INDEX "GoodsReceiptBatch_organizationId_documentInboxItemId_key" ON "GoodsReceiptBatch"("organizationId", "documentInboxItemId");
ALTER TABLE "GoodsReceiptBatch" ADD CONSTRAINT "GoodsReceiptBatch_organizationId_documentInboxItemId_fkey"
  FOREIGN KEY ("organizationId", "documentInboxItemId") REFERENCES "DocumentInboxItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GoodsReceipt" ADD COLUMN "batchId" TEXT;
ALTER TABLE "GoodsReceipt" ADD CONSTRAINT "GoodsReceipt_organizationId_batchId_fkey"
  FOREIGN KEY ("organizationId", "batchId") REFERENCES "GoodsReceiptBatch"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
