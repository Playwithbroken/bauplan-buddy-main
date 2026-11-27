-- Additive only: historical invoices retain NULL and are not recalculated.
ALTER TABLE "Invoice" ADD COLUMN "creationIdempotencyKey" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "creationRequestHash" TEXT;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_creation_attempt_pair_check" CHECK (
  ("creationIdempotencyKey" IS NULL AND "creationRequestHash" IS NULL) OR
  ("creationIdempotencyKey" ~ '^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$' AND "creationRequestHash" ~ '^[a-f0-9]{64}$'
    AND "creationIdempotencyKey" IS NOT NULL AND "creationRequestHash" IS NOT NULL)
);
CREATE UNIQUE INDEX "Invoice_organizationId_creationIdempotencyKey_key"
  ON "Invoice" ("organizationId", "creationIdempotencyKey");

-- Never forget/reassign a committed creation attempt, including through a
-- parent project's cascading deletion. Cancellation remains the normal path.
CREATE FUNCTION protect_invoice_creation_attempt() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."creationIdempotencyKey" IS NOT NULL THEN
      RAISE EXCEPTION 'invoice_creation_attempt_immutable' USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW."creationIdempotencyKey" IS DISTINCT FROM OLD."creationIdempotencyKey"
    OR NEW."creationRequestHash" IS DISTINCT FROM OLD."creationRequestHash"
    OR (OLD."creationIdempotencyKey" IS NOT NULL AND NEW."organizationId" IS DISTINCT FROM OLD."organizationId") THEN
    RAISE EXCEPTION 'invoice_creation_attempt_immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "Invoice_creation_attempt_update_guard" BEFORE UPDATE OF "creationIdempotencyKey", "creationRequestHash", "organizationId" ON "Invoice"
  FOR EACH ROW EXECUTE FUNCTION protect_invoice_creation_attempt();
CREATE TRIGGER "Invoice_creation_attempt_delete_guard" BEFORE DELETE ON "Invoice"
  FOR EACH ROW EXECUTE FUNCTION protect_invoice_creation_attempt();
