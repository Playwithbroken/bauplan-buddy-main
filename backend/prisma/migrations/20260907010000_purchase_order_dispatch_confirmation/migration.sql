-- Preserve the exact order revision sent to a supplier and append immutable confirmations.
CREATE TYPE "PurchaseOrderDispatchChannel" AS ENUM ('EMAIL', 'PORTAL', 'HANDOVER', 'OTHER');
CREATE TYPE "SupplierConfirmationStatus" AS ENUM ('CONFIRMED', 'DEVIATION', 'REJECTED');

CREATE TABLE "PurchaseOrderDispatch" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "orderVersion" INTEGER NOT NULL,
  "channel" "PurchaseOrderDispatchChannel" NOT NULL,
  "recipient" TEXT NOT NULL,
  "note" TEXT,
  "snapshot" JSONB NOT NULL,
  "snapshotHash" TEXT NOT NULL,
  "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "sentBy" TEXT NOT NULL,
  CONSTRAINT "PurchaseOrderDispatch_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SupplierOrderConfirmation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "purchaseOrderId" TEXT NOT NULL,
  "dispatchId" TEXT NOT NULL,
  "confirmationNumber" TEXT NOT NULL,
  "status" "SupplierConfirmationStatus" NOT NULL,
  "confirmedExpectedDate" TIMESTAMP(3),
  "confirmedTotalAmount" DECIMAL(18,2) NOT NULL,
  "confirmedCurrency" TEXT NOT NULL,
  "notes" TEXT,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "recordedBy" TEXT NOT NULL,
  "isCurrentRevision" BOOLEAN NOT NULL,
  CONSTRAINT "SupplierOrderConfirmation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PurchaseOrderDispatch_organizationId_id_key"
  ON "PurchaseOrderDispatch"("organizationId", "id");
CREATE INDEX "PurchaseOrderDispatch_organizationId_purchaseOrderId_sentAt_idx"
  ON "PurchaseOrderDispatch"("organizationId", "purchaseOrderId", "sentAt");
CREATE INDEX "PurchaseOrderDispatch_organizationId_snapshotHash_idx"
  ON "PurchaseOrderDispatch"("organizationId", "snapshotHash");
CREATE UNIQUE INDEX "SupplierOrderConfirmation_organizationId_purchaseOrderId_confirmationNumber_key"
  ON "SupplierOrderConfirmation"("organizationId", "purchaseOrderId", "confirmationNumber");
CREATE INDEX "SupplierOrderConfirmation_organizationId_purchaseOrderId_receivedAt_idx"
  ON "SupplierOrderConfirmation"("organizationId", "purchaseOrderId", "receivedAt");
CREATE INDEX "SupplierOrderConfirmation_organizationId_dispatchId_idx"
  ON "SupplierOrderConfirmation"("organizationId", "dispatchId");

ALTER TABLE "PurchaseOrderDispatch"
  ADD CONSTRAINT "PurchaseOrderDispatch_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PurchaseOrderDispatch"
  ADD CONSTRAINT "PurchaseOrderDispatch_organizationId_purchaseOrderId_fkey"
  FOREIGN KEY ("organizationId", "purchaseOrderId") REFERENCES "PurchaseOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierOrderConfirmation"
  ADD CONSTRAINT "SupplierOrderConfirmation_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierOrderConfirmation"
  ADD CONSTRAINT "SupplierOrderConfirmation_organizationId_purchaseOrderId_fkey"
  FOREIGN KEY ("organizationId", "purchaseOrderId") REFERENCES "PurchaseOrder"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierOrderConfirmation"
  ADD CONSTRAINT "SupplierOrderConfirmation_organizationId_dispatchId_fkey"
  FOREIGN KEY ("organizationId", "dispatchId") REFERENCES "PurchaseOrderDispatch"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
