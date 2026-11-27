-- Preserve the original commercial document while linking separately approved follow-up orders.
ALTER TABLE "PurchaseOrder" ADD COLUMN "parentOrderId" TEXT;

CREATE INDEX "PurchaseOrder_organizationId_parentOrderId_idx"
  ON "PurchaseOrder"("organizationId", "parentOrderId");

ALTER TABLE "PurchaseOrder"
  ADD CONSTRAINT "PurchaseOrder_organizationId_parentOrderId_fkey"
  FOREIGN KEY ("organizationId", "parentOrderId")
  REFERENCES "PurchaseOrder"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
