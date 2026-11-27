BEGIN;

CREATE TABLE "ProjectLaborOfferAssignment" (
  "entryId" TEXT PRIMARY KEY,
  "quoteItemId" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  CONSTRAINT "ProjectLaborOfferAssignment_entry_fkey"
    FOREIGN KEY ("entryId") REFERENCES "ProjectLaborEntry" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectLaborOfferAssignment_item_fkey"
    FOREIGN KEY ("quoteItemId") REFERENCES "QuoteItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "ProjectLaborOfferAssignment_item_idx" ON "ProjectLaborOfferAssignment" ("quoteItemId");

COMMIT;
