ALTER TABLE "DeliveryNoteItem"
  ADD COLUMN "articleNumber" TEXT,
  ADD COLUMN "unitPriceSnapshot" DECIMAL(18,4),
  ADD COLUMN "currencySnapshot" TEXT NOT NULL DEFAULT 'EUR';

ALTER TABLE "DeliveryNoteItem"
  ADD CONSTRAINT "DeliveryNoteItem_commercial_snapshot_check"
  CHECK (
    ("articleNumber" IS NULL OR char_length("articleNumber") BETWEEN 1 AND 80)
    AND ("unitPriceSnapshot" IS NULL OR "unitPriceSnapshot" >= 0)
    AND "currencySnapshot" ~ '^[A-Z]{3}$'
  );

CREATE OR REPLACE FUNCTION prevent_delivery_note_item_snapshot_change()
RETURNS trigger AS $$
BEGIN
  IF OLD."articleNumber" IS DISTINCT FROM NEW."articleNumber"
     OR OLD."unitPriceSnapshot" IS DISTINCT FROM NEW."unitPriceSnapshot"
     OR OLD."currencySnapshot" IS DISTINCT FROM NEW."currencySnapshot" THEN
    RAISE EXCEPTION 'delivery note commercial snapshot is immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "DeliveryNoteItem_commercial_snapshot_immutable"
BEFORE UPDATE ON "DeliveryNoteItem"
FOR EACH ROW EXECUTE FUNCTION prevent_delivery_note_item_snapshot_change();
