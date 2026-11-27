CREATE TABLE "QuoteItemPurchaseCostSource" (
  "quoteItemId" TEXT PRIMARY KEY,
  "evidence" JSONB NOT NULL CHECK (jsonb_typeof("evidence") = 'object'),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY ("quoteItemId") REFERENCES "QuoteItem"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
