CREATE TYPE "InvoiceDispatchStatus" AS ENUM ('QUEUED', 'SENDING', 'SENT', 'FAILED');

CREATE TABLE "InvoiceDispatch" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "subject" TEXT,
  "note" TEXT,
  "snapshot" JSONB NOT NULL,
  "snapshotHash" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "status" "InvoiceDispatchStatus" NOT NULL DEFAULT 'QUEUED',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  "nextAttemptAt" TIMESTAMP(3),
  "lastError" TEXT,
  "providerMessageId" TEXT,
  "sentAt" TIMESTAMP(3),
  "sentBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "InvoiceDispatch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "InvoiceDispatch_organizationId_id_key" ON "InvoiceDispatch"("organizationId", "id");
CREATE UNIQUE INDEX "InvoiceDispatch_organizationId_idempotencyKey_key" ON "InvoiceDispatch"("organizationId", "idempotencyKey");
CREATE INDEX "InvoiceDispatch_organizationId_invoiceId_createdAt_idx" ON "InvoiceDispatch"("organizationId", "invoiceId", "createdAt");
CREATE INDEX "InvoiceDispatch_status_nextAttemptAt_idx" ON "InvoiceDispatch"("status", "nextAttemptAt");

ALTER TABLE "InvoiceDispatch" ADD CONSTRAINT "InvoiceDispatch_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InvoiceDispatch" ADD CONSTRAINT "InvoiceDispatch_organizationId_invoiceId_fkey"
  FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "Invoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
