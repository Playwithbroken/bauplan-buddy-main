-- Additive only; intentionally not applied to customer databases by this change.
CREATE TABLE "QuoteRevision" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "sourceQuoteId" TEXT NOT NULL,
  "targetQuoteId" TEXT NOT NULL,
  "sourceVersion" TIMESTAMP(3) NOT NULL,
  "sourceNumber" TEXT NOT NULL,
  "targetNumber" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "QuoteRevision_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "QuoteRevision_distinct_quotes" CHECK ("sourceQuoteId" <> "targetQuoteId"),
  CONSTRAINT "QuoteRevision_reason_length" CHECK (length(btrim("reason")) BETWEEN 1 AND 500),
  CONSTRAINT "QuoteRevision_source_fkey" FOREIGN KEY ("organizationId", "sourceQuoteId", "customerId") REFERENCES "Quote"("organizationId", "id", "customerId") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "QuoteRevision_target_fkey" FOREIGN KEY ("organizationId", "targetQuoteId", "customerId") REFERENCES "Quote"("organizationId", "id", "customerId") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "QuoteRevision_organizationId_sourceQuoteId_customerId_key" ON "QuoteRevision"("organizationId", "sourceQuoteId", "customerId");
CREATE UNIQUE INDEX "QuoteRevision_organizationId_targetQuoteId_customerId_key" ON "QuoteRevision"("organizationId", "targetQuoteId", "customerId");
CREATE UNIQUE INDEX "QuoteRevision_organizationId_idempotencyKey_key" ON "QuoteRevision"("organizationId", "idempotencyKey");
-- Receipts are append-only. Removing/changing a link could re-enable an obsolete offer.
CREATE FUNCTION "guard_quote_revision_receipt"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'quote_revision_receipt_immutable';
END;
$$;
CREATE TRIGGER "QuoteRevision_immutable" BEFORE UPDATE OR DELETE ON "QuoteRevision"
FOR EACH ROW EXECUTE FUNCTION "guard_quote_revision_receipt"();

CREATE FUNCTION "guard_superseded_quote"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "QuoteRevision" WHERE "organizationId" = OLD."organizationId" AND "sourceQuoteId" = OLD."id") THEN
    RAISE EXCEPTION 'quote_superseded';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "Quote_superseded_immutable" BEFORE UPDATE OR DELETE ON "Quote"
FOR EACH ROW EXECUTE FUNCTION "guard_superseded_quote"();

CREATE FUNCTION "guard_superseded_quote_item"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Share the parent's serialization boundary with revision creation, even for direct item writes.
  IF TG_OP = 'INSERT' THEN
    PERFORM 1 FROM "Quote" WHERE "id" = NEW."quoteId" FOR UPDATE;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM 1 FROM "Quote" WHERE "id" = OLD."quoteId" FOR UPDATE;
  ELSE
    PERFORM 1 FROM "Quote" WHERE "id" IN (OLD."quoteId", NEW."quoteId") ORDER BY "id" FOR UPDATE;
  END IF;
  IF TG_OP <> 'INSERT' AND EXISTS (SELECT 1 FROM "QuoteRevision" WHERE "sourceQuoteId" = OLD."quoteId") THEN
    RAISE EXCEPTION 'quote_superseded';
  END IF;
  IF TG_OP <> 'DELETE' AND EXISTS (SELECT 1 FROM "QuoteRevision" WHERE "sourceQuoteId" = NEW."quoteId") THEN
    RAISE EXCEPTION 'quote_superseded';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "QuoteItem_superseded_immutable" BEFORE INSERT OR UPDATE OR DELETE ON "QuoteItem"
FOR EACH ROW EXECUTE FUNCTION "guard_superseded_quote_item"();
