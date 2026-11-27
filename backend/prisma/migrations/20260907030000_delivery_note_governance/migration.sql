-- Tenant-safe, revisioned outgoing delivery-note workflow.
ALTER TYPE "DeliveryNoteStatus" ADD VALUE IF NOT EXISTS 'ACCEPTED';

ALTER TABLE "DeliveryNote"
  ADD COLUMN "deliveryDate" TIMESTAMP(3),
  ADD COLUMN "version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "issuedBy" TEXT,
  ADD COLUMN "deliveredAt" TIMESTAMP(3),
  ADD COLUMN "deliveredBy" TEXT,
  ADD COLUMN "acceptedAt" TIMESTAMP(3),
  ADD COLUMN "acceptedBy" TEXT,
  ADD COLUMN "acceptanceRecipient" TEXT,
  ADD COLUMN "acceptanceNote" TEXT,
  ADD COLUMN "cancelledAt" TIMESTAMP(3),
  ADD COLUMN "cancelledBy" TEXT,
  ADD COLUMN "cancellationReason" TEXT,
  ADD COLUMN "recipientName" TEXT,
  ADD COLUMN "deliveryAddress" TEXT,
  ADD COLUMN "orderReference" TEXT;

UPDATE "DeliveryNote" SET "issuedBy" = 'migration:legacy' WHERE "issuedBy" IS NULL;
ALTER TABLE "DeliveryNote" ALTER COLUMN "issuedBy" SET NOT NULL;

ALTER TABLE "DeliveryNote" DROP CONSTRAINT "DeliveryNote_projectId_fkey";
DROP INDEX "DeliveryNote_number_key";

CREATE UNIQUE INDEX "Project_organizationId_id_key" ON "Project"("organizationId", "id");
CREATE UNIQUE INDEX "DeliveryNote_organizationId_id_key" ON "DeliveryNote"("organizationId", "id");
CREATE UNIQUE INDEX "DeliveryNote_organizationId_number_key" ON "DeliveryNote"("organizationId", "number");
CREATE INDEX "DeliveryNote_organizationId_projectId_issuedAt_idx" ON "DeliveryNote"("organizationId", "projectId", "issuedAt");
CREATE INDEX "DeliveryNoteItem_quoteItemId_idx" ON "DeliveryNoteItem"("quoteItemId");

ALTER TABLE "DeliveryNote" ADD CONSTRAINT "DeliveryNote_organizationId_projectId_fkey"
  FOREIGN KEY ("organizationId", "projectId") REFERENCES "Project"("organizationId", "id")
  ON DELETE CASCADE ON UPDATE CASCADE;
