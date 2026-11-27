CREATE TABLE "DocumentInboxEInvoiceValidation" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "documentInboxItemId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "standard" TEXT NOT NULL,
  "accepted" BOOLEAN NOT NULL,
  "exitCode" INTEGER,
  "documentSha256" TEXT NOT NULL,
  "reportXmlSha256" TEXT NOT NULL,
  "reportHtmlSha256" TEXT NOT NULL,
  "reportXml" BYTEA NOT NULL,
  "reportHtml" BYTEA NOT NULL,
  "policy" JSONB NOT NULL,
  "validatedBy" TEXT NOT NULL,
  "validatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentInboxEInvoiceValidation_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "DocumentInboxEInvoiceValidation_values_check" CHECK (
    "sequence" > 0
    AND length(btrim("standard")) > 0
    AND length(btrim("validatedBy")) > 0
    AND "documentSha256" ~ '^[0-9a-f]{64}$'
    AND "reportXmlSha256" ~ '^[0-9a-f]{64}$'
    AND "reportHtmlSha256" ~ '^[0-9a-f]{64}$'
    AND octet_length("reportXml") > 0 AND octet_length("reportXml") <= 20971520
    AND octet_length("reportHtml") > 0 AND octet_length("reportHtml") <= 20971520
  )
);

CREATE UNIQUE INDEX "DocumentInboxEInvoiceValidation_org_id_key"
  ON "DocumentInboxEInvoiceValidation"("organizationId", "id");
CREATE UNIQUE INDEX "DocumentInboxItem_org_id_key"
  ON "DocumentInboxItem"("organizationId", "id");
CREATE UNIQUE INDEX "DocumentInboxEInvoiceValidation_org_item_sequence_key"
  ON "DocumentInboxEInvoiceValidation"("organizationId", "documentInboxItemId", "sequence");
CREATE INDEX "DocumentInboxEInvoiceValidation_org_item_validated_idx"
  ON "DocumentInboxEInvoiceValidation"("organizationId", "documentInboxItemId", "validatedAt");
CREATE INDEX "DocumentInboxEInvoiceValidation_org_accepted_validated_idx"
  ON "DocumentInboxEInvoiceValidation"("organizationId", "accepted", "validatedAt");

ALTER TABLE "DocumentInboxEInvoiceValidation" ADD CONSTRAINT "DocumentInboxEInvoiceValidation_organization_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DocumentInboxEInvoiceValidation" ADD CONSTRAINT "DocumentInboxEInvoiceValidation_document_fkey"
  FOREIGN KEY ("organizationId", "documentInboxItemId") REFERENCES "DocumentInboxItem"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION "document_inbox_einvoice_validation_immutable"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'document inbox e-invoice validation evidence is immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "DocumentInboxEInvoiceValidation_immutable"
BEFORE UPDATE OR DELETE ON "DocumentInboxEInvoiceValidation"
FOR EACH ROW EXECUTE FUNCTION "document_inbox_einvoice_validation_immutable"();
