ALTER TABLE "Invoice"
ADD COLUMN "issuerSnapshot" JSONB,
ADD COLUMN "customerSnapshot" JSONB;

COMMENT ON COLUMN "Invoice"."issuerSnapshot" IS 'Immutable legal issuer data captured when the invoice was created';
COMMENT ON COLUMN "Invoice"."customerSnapshot" IS 'Immutable legal recipient data captured when the invoice was created';
