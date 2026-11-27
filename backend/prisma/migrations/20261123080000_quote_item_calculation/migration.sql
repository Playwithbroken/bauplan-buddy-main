CREATE TABLE "QuoteItemCalculation" (
  "quoteItemId" TEXT PRIMARY KEY,
  "calculation" JSONB NOT NULL CHECK (jsonb_typeof("calculation") = 'object'),
  FOREIGN KEY ("quoteItemId") REFERENCES "QuoteItem"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
