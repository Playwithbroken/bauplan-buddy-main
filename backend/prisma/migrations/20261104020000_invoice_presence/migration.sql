-- Ephemeral, advisory presence only. No invoice values or edited text.
CREATE TABLE "InvoicePresenceLease" (
  "id" TEXT PRIMARY KEY CHECK ("id" ~ '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'),
  "organizationId" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL DEFAULT 0 CHECK ("sequence" BETWEEN 0 AND 1000000),
  "mode" TEXT NOT NULL CHECK ("mode" IN ('viewing', 'editing')),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "closedAt" TIMESTAMPTZ(3),
  CONSTRAINT "InvoicePresenceLease_invoice_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "Invoice"("organizationId", "id") ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT "InvoicePresenceLease_actor_fkey" FOREIGN KEY ("organizationId", "actorId") REFERENCES "User"("organizationId", "id") ON DELETE CASCADE ON UPDATE RESTRICT
);
CREATE INDEX "InvoicePresenceLease_organizationId_invoiceId_expiresAt_idx" ON "InvoicePresenceLease"("organizationId", "invoiceId", "expiresAt");
CREATE INDEX "InvoicePresenceLease_organizationId_actorId_expiresAt_idx" ON "InvoicePresenceLease"("organizationId", "actorId", "expiresAt");
CREATE INDEX "InvoicePresenceLease_organizationId_expiresAt_idx" ON "InvoicePresenceLease"("organizationId", "expiresAt");
