ALTER TABLE "QuotePresenceLease"
  ADD COLUMN "activePositionField" TEXT,
  ADD CONSTRAINT "QuotePresenceLease_position_field_check" CHECK (
    "activePositionField" IS NULL OR (
      "mode" = 'editing'
      AND "activeField" IS NOT NULL
      AND "activeField" LIKE 'position:%'
      AND "activePositionField" IN ('title', 'description', 'quantity', 'unit', 'price', 'adjustment', 'percent')
    )
  );
