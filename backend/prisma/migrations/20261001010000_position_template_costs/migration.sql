-- Additive only: unknown internal costs remain NULL, never guessed from selling prices.
ALTER TABLE "CommercialPositionTemplate"
  ADD COLUMN "costPrice" DECIMAL(65,30),
  ADD COLUMN "costNote" TEXT;

ALTER TABLE "CommercialPositionTemplate"
  ADD CONSTRAINT "CommercialPositionTemplate_costPrice_check"
    CHECK ("costPrice" IS NULL OR ("costPrice" >= 0 AND "costPrice" <= 1000000000000 AND "costPrice" = ROUND("costPrice", 4))),
  ADD CONSTRAINT "CommercialPositionTemplate_costNote_check"
    CHECK ("costNote" IS NULL OR CHAR_LENGTH("costNote") <= 500);
