-- Ephemeral, advisory presence only. No quote values or edited text.
CREATE TABLE "QuotePresenceLease" (
  "id" TEXT PRIMARY KEY CHECK ("id" ~ '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'),
  "organizationId" TEXT NOT NULL,
  "quoteId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL DEFAULT 0 CHECK ("sequence" BETWEEN 0 AND 1000000),
  "mode" TEXT NOT NULL CHECK ("mode" IN ('viewing', 'editing')),
  "activeField" TEXT CHECK ("activeField" IS NULL OR ("mode" = 'editing' AND "activeField" IN ('reference','positions','conditions'))),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "closedAt" TIMESTAMPTZ(3),
  CONSTRAINT "QuotePresenceLease_quote_fkey" FOREIGN KEY ("organizationId", "quoteId") REFERENCES "Quote"("organizationId", "id") ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT "QuotePresenceLease_actor_fkey" FOREIGN KEY ("organizationId", "actorId") REFERENCES "User"("organizationId", "id") ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX "QuotePresenceLease_organizationId_quoteId_expiresAt_idx" ON "QuotePresenceLease"("organizationId", "quoteId", "expiresAt");
CREATE INDEX "QuotePresenceLease_organizationId_actorId_expiresAt_idx" ON "QuotePresenceLease"("organizationId", "actorId", "expiresAt");
CREATE INDEX "QuotePresenceLease_organizationId_expiresAt_idx" ON "QuotePresenceLease"("organizationId", "expiresAt");
