CREATE TABLE "SupplierInvoicePayableConfirmation" (
  "organizationId" TEXT NOT NULL,
  "supplierInvoiceId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "amount" DECIMAL(18,2) NOT NULL,
  "originalSha256" TEXT NOT NULL,
  "reason" TEXT,
  "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "confirmedBy" TEXT NOT NULL,
  CONSTRAINT "SupplierInvoicePayableConfirmation_pkey" PRIMARY KEY ("organizationId", "supplierInvoiceId", "revision"),
  CONSTRAINT "SupplierInvoicePayableConfirmation_values" CHECK (
    "revision" > 0 AND "amount" > 0 AND "amount" <> 'NaN'::numeric AND "originalSha256" ~ '^[0-9a-f]{64}$'
    AND (("revision" = 1 AND "reason" IS NULL) OR ("revision" > 1 AND "reason" IS NOT NULL AND char_length(btrim("reason")) BETWEEN 5 AND 500))
  ),
  CONSTRAINT "SupplierInvoicePayableConfirmation_original_fkey"
    FOREIGN KEY ("organizationId", "supplierInvoiceId") REFERENCES "SupplierInvoiceOriginal"("organizationId", "supplierInvoiceId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "SupplierInvoicePayableConfirmation_actor_fkey"
    FOREIGN KEY ("organizationId", "confirmedBy") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE FUNCTION guard_supplier_invoice_payable_confirmation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  previous_revision INTEGER;
  previous_amount DECIMAL(18,2);
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'supplier_invoice_payable_immutable' USING ERRCODE = '23514';
  END IF;
  PERFORM 1 FROM "SupplierInvoice" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."supplierInvoiceId"
    AND "status" = 'APPROVED' AND "paidAt" IS NULL AND "currency" = 'EUR' FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM "SupplierInvoiceOriginal" WHERE "organizationId" = NEW."organizationId"
      AND "supplierInvoiceId" = NEW."supplierInvoiceId" AND "sha256" = NEW."originalSha256"
  ) THEN
    RAISE EXCEPTION 'supplier_invoice_payable_source_invalid' USING ERRCODE = '23514';
  END IF;
  SELECT "revision", "amount" INTO previous_revision, previous_amount FROM "SupplierInvoicePayableConfirmation"
    WHERE "organizationId" = NEW."organizationId" AND "supplierInvoiceId" = NEW."supplierInvoiceId"
    ORDER BY "revision" DESC LIMIT 1;
  IF NEW."revision" <> COALESCE(previous_revision, 0) + 1 OR NEW."amount" = previous_amount THEN
    RAISE EXCEPTION 'supplier_invoice_payable_revision_invalid' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "SupplierInvoicePayableConfirmation_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "SupplierInvoicePayableConfirmation"
  FOR EACH ROW EXECUTE FUNCTION guard_supplier_invoice_payable_confirmation();
