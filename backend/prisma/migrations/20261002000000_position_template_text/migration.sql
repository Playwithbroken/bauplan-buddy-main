-- Additive only: legacy descriptions, names, prices and versions remain unchanged.
-- The internal catalog name is not automatically made a customer-facing heading.
ALTER TABLE "CommercialPositionTemplate"
  ADD COLUMN "positionTitle" VARCHAR(150);

ALTER TABLE "CommercialPositionTemplate"
  ADD CONSTRAINT "CommercialPositionTemplate_positionTitle_check"
    CHECK ("positionTitle" IS NULL OR (
      CHAR_LENGTH("positionTitle") BETWEEN 1 AND 150
      AND "positionTitle" = BTRIM("positionTitle")
      AND "positionTitle" !~ '[[:cntrl:]]'
    ));
