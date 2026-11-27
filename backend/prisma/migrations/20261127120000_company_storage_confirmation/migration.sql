ALTER TABLE "Organization" ADD COLUMN "storageConfirmation" JSONB;
ALTER TABLE "Organization" ADD COLUMN "storageSelectionRequired" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Organization" ADD CONSTRAINT "Organization_storageConfirmation_object"
  CHECK ("storageConfirmation" IS NULL OR
    COALESCE((jsonb_typeof("storageConfirmation") = 'object'
      AND "storageConfirmation"->>'version' = '1'
      AND jsonb_typeof("storageConfirmation"->'installation') = 'object'
      AND "storageConfirmation"->'installation'->>'mode' IN ('cloud', 'self-hosted')
      AND jsonb_typeof("storageConfirmation"->'confirmedAt') = 'string'), false));

-- A destination change requires a separately reviewed data migration. A user
-- deletion may remove an audit actor but must never remove the company binding.
CREATE FUNCTION protect_company_storage_confirmation() RETURNS trigger AS $$
BEGIN
  IF OLD."storageConfirmation" IS NOT NULL
    AND NEW."storageConfirmation" IS DISTINCT FROM OLD."storageConfirmation" THEN
    RAISE EXCEPTION 'company storage migration required';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "Organization_storageConfirmation_immutable"
  BEFORE UPDATE OF "storageConfirmation" ON "Organization"
  FOR EACH ROW EXECUTE FUNCTION protect_company_storage_confirmation();
