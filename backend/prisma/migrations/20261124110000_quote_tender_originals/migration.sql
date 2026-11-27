CREATE TABLE "QuoteTenderOriginal" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "quoteId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL CHECK (char_length("fileName") BETWEEN 1 AND 180),
  "sha256" TEXT NOT NULL CHECK ("sha256" ~ '^[a-f0-9]{64}$'),
  "byteSize" INTEGER NOT NULL CHECK ("byteSize" BETWEEN 1 AND 10485760),
  "content" BYTEA NOT NULL CHECK (octet_length("content") = "byteSize"),
  CONSTRAINT "QuoteTenderOriginal_organizationId_quoteId_fkey"
    FOREIGN KEY ("organizationId", "quoteId") REFERENCES "Quote"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "QuoteTenderOriginal_organizationId_quoteId_idx" ON "QuoteTenderOriginal"("organizationId", "quoteId");
ALTER TABLE "QuoteItem" ADD COLUMN "tenderOriginalId" TEXT;
ALTER TABLE "QuoteItem" ADD CONSTRAINT "QuoteItem_tenderOriginalId_fkey"
  FOREIGN KEY ("tenderOriginalId") REFERENCES "QuoteTenderOriginal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "QuoteItem_tenderOriginalId_idx" ON "QuoteItem"("tenderOriginalId");
