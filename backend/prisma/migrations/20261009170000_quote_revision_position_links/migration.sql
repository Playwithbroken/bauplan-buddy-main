-- No legacy inference or receipt rewriting. Existing revisions intentionally remain NULL.
ALTER TABLE "QuoteRevision" ADD COLUMN "positionLinks" JSONB;
ALTER TABLE "QuoteRevision" ADD CONSTRAINT "QuoteRevision_position_links_shape"
CHECK ("positionLinks" IS NULL OR CASE WHEN jsonb_typeof("positionLinks") = 'array'
  THEN jsonb_array_length("positionLinks") BETWEEN 1 AND 500 ELSE false END);
-- Existing QuoteRevision_immutable trigger also protects this new creation-time field.
