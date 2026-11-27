-- Add an idempotent, retryable email-delivery state machine to immutable order dispatches.
CREATE TYPE "PurchaseOrderDispatchStatus" AS ENUM ('RECORDED', 'QUEUED', 'SENDING', 'SENT', 'FAILED');

ALTER TABLE "PurchaseOrderDispatch"
  ADD COLUMN "status" "PurchaseOrderDispatchStatus" NOT NULL DEFAULT 'RECORDED',
  ADD COLUMN "subject" TEXT,
  ADD COLUMN "idempotencyKey" TEXT,
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN "nextAttemptAt" TIMESTAMP(3),
  ADD COLUMN "lastError" TEXT,
  ADD COLUMN "providerMessageId" TEXT,
  ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "PurchaseOrderDispatch" ALTER COLUMN "sentAt" DROP DEFAULT;
ALTER TABLE "PurchaseOrderDispatch" ALTER COLUMN "sentAt" DROP NOT NULL;

CREATE UNIQUE INDEX "PurchaseOrderDispatch_organizationId_idempotencyKey_key"
  ON "PurchaseOrderDispatch"("organizationId", "idempotencyKey");
CREATE INDEX "PurchaseOrderDispatch_status_nextAttemptAt_idx"
  ON "PurchaseOrderDispatch"("status", "nextAttemptAt");
