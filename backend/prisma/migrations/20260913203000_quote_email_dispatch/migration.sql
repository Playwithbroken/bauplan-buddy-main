CREATE TYPE "QuoteDispatchStatus" AS ENUM ('QUEUED', 'SENDING', 'SENT', 'FAILED');

CREATE TABLE "QuoteDispatch" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "quoteId" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "subject" TEXT,
  "note" TEXT,
  "snapshot" JSONB NOT NULL,
  "snapshotHash" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "status" "QuoteDispatchStatus" NOT NULL DEFAULT 'QUEUED',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "maxAttempts" INTEGER NOT NULL DEFAULT 5,
  "nextAttemptAt" TIMESTAMP(3),
  "lastError" TEXT,
  "providerMessageId" TEXT,
  "sentAt" TIMESTAMP(3),
  "sentBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "QuoteDispatch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "QuoteDispatch_organizationId_id_key" ON "QuoteDispatch"("organizationId", "id");
CREATE UNIQUE INDEX "QuoteDispatch_organizationId_idempotencyKey_key" ON "QuoteDispatch"("organizationId", "idempotencyKey");
CREATE INDEX "QuoteDispatch_organizationId_quoteId_createdAt_idx" ON "QuoteDispatch"("organizationId", "quoteId", "createdAt");
CREATE INDEX "QuoteDispatch_status_nextAttemptAt_idx" ON "QuoteDispatch"("status", "nextAttemptAt");

ALTER TABLE "QuoteDispatch" ADD CONSTRAINT "QuoteDispatch_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "QuoteDispatch" ADD CONSTRAINT "QuoteDispatch_organizationId_quoteId_fkey"
  FOREIGN KEY ("organizationId", "quoteId") REFERENCES "Quote"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
