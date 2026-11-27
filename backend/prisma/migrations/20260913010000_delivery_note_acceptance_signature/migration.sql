ALTER TABLE "DeliveryNote"
  ADD COLUMN "acceptanceSignature" BYTEA,
  ADD COLUMN "acceptanceSignatureMimeType" TEXT,
  ADD COLUMN "acceptanceSignatureSha256" TEXT;

ALTER TABLE "DeliveryNote" ADD CONSTRAINT "DeliveryNote_acceptance_signature_check" CHECK (
  ("acceptanceSignature" IS NULL AND "acceptanceSignatureMimeType" IS NULL AND "acceptanceSignatureSha256" IS NULL)
  OR ("acceptanceSignature" IS NOT NULL AND "acceptanceSignatureMimeType" = 'image/png' AND length("acceptanceSignatureSha256") = 64)
);

CREATE FUNCTION "prevent_delivery_acceptance_signature_change"() RETURNS trigger AS $$
BEGIN
  IF OLD."acceptanceSignature" IS NOT NULL AND (
    NEW."acceptanceSignature" IS DISTINCT FROM OLD."acceptanceSignature"
    OR NEW."acceptanceSignatureMimeType" IS DISTINCT FROM OLD."acceptanceSignatureMimeType"
    OR NEW."acceptanceSignatureSha256" IS DISTINCT FROM OLD."acceptanceSignatureSha256"
  ) THEN
    RAISE EXCEPTION 'delivery acceptance signature is immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "DeliveryNote_acceptance_signature_immutable"
BEFORE UPDATE ON "DeliveryNote"
FOR EACH ROW EXECUTE FUNCTION "prevent_delivery_acceptance_signature_change"();
