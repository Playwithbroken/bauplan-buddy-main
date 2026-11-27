BEGIN;

CREATE TABLE "BankCamtDetailLinkEvent" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "entryId" TEXT NOT NULL,
  "detailNumber" INTEGER NOT NULL CHECK ("detailNumber" BETWEEN 1 AND 500),
  "revision" INTEGER NOT NULL CHECK ("revision" > 0),
  "kind" TEXT NOT NULL CHECK ("kind" IN ('LINK', 'UNLINK')),
  "invoiceId" TEXT,
  "supplierInvoiceId" TEXT,
  "invoiceNumber" TEXT NOT NULL CHECK (char_length("invoiceNumber") BETWEEN 1 AND 128),
  "partyName" TEXT NOT NULL CHECK (char_length("partyName") BETWEEN 1 AND 300),
  "reason" TEXT NOT NULL CHECK (char_length(btrim("reason")) BETWEEN 5 AND 1000 AND "reason" !~ '[[:cntrl:]]'),
  "recordedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (num_nonnulls("invoiceId", "supplierInvoiceId") = 1),
  CONSTRAINT "BankCamtDetailLinkEvent_revision_key" UNIQUE ("organizationId", "entryId", "detailNumber", "revision"),
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("organizationId", "entryId") REFERENCES "BankStatementEntry"("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "Invoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY ("organizationId", "supplierInvoiceId") REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY ("organizationId", "recordedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "BankCamtDetailLinkEvent_organizationId_invoiceId_idx" ON "BankCamtDetailLinkEvent" ("organizationId", "invoiceId");
CREATE INDEX "BankCamtDetailLinkEvent_organizationId_supplierInvoiceId_idx" ON "BankCamtDetailLinkEvent" ("organizationId", "supplierInvoiceId");

CREATE FUNCTION guard_bank_camt_detail_link() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  detail_amount TEXT;
  previous "BankCamtDetailLinkEvent"%ROWTYPE;
BEGIN
  SELECT "camtBatch" -> 'details' -> (NEW."detailNumber" - 1) ->> 'amount' INTO detail_amount
    FROM "BankStatementEntry" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."entryId" FOR UPDATE;
  IF detail_amount IS NULL OR detail_amount !~ '^-?(0|[1-9][0-9]{0,15})\.[0-9]{2}$'
    OR detail_amount IN ('0.00', '-0.00') OR ((left(detail_amount, 1) = '-') <> (NEW."supplierInvoiceId" IS NOT NULL)) THEN
    RAISE EXCEPTION 'bank_camt_detail_unavailable' USING ERRCODE = '23514';
  END IF;
  SELECT * INTO previous FROM "BankCamtDetailLinkEvent"
    WHERE "organizationId" = NEW."organizationId" AND "entryId" = NEW."entryId" AND "detailNumber" = NEW."detailNumber"
    ORDER BY "revision" DESC LIMIT 1;
  IF NEW."revision" <> COALESCE(previous."revision", 0) + 1
    OR (NEW."kind" = 'LINK' AND previous."kind" = 'LINK')
    OR (NEW."kind" = 'UNLINK' AND (previous."kind" IS DISTINCT FROM 'LINK'
      OR (NEW."invoiceId", NEW."supplierInvoiceId", NEW."invoiceNumber", NEW."partyName")
        IS DISTINCT FROM (previous."invoiceId", previous."supplierInvoiceId", previous."invoiceNumber", previous."partyName"))) THEN
    RAISE EXCEPTION 'bank_camt_detail_revision_conflict' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "BankCamtDetailLinkEvent_chain" BEFORE INSERT ON "BankCamtDetailLinkEvent"
  FOR EACH ROW EXECUTE FUNCTION guard_bank_camt_detail_link();
CREATE TRIGGER "BankCamtDetailLinkEvent_immutable" BEFORE UPDATE OR DELETE ON "BankCamtDetailLinkEvent"
  FOR EACH ROW EXECUTE FUNCTION "bank_statement_immutable"();

COMMIT;
