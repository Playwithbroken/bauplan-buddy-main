-- An incoming invoice cannot be approved without its unchanged original.
-- Content is intentionally append-only; replacement would destroy the audit trail.
ALTER TABLE "SupplierInvoice"
  ADD CONSTRAINT "SupplierInvoice_organizationId_id_key" UNIQUE ("organizationId", "id");

CREATE TABLE "SupplierInvoiceOriginal" (
  "id" TEXT NOT NULL,
  "supplierInvoiceId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "byteSize" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "content" BYTEA NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierInvoiceOriginal_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierInvoiceOriginal_size_check" CHECK ("byteSize" > 0 AND "byteSize" <= 20971520),
  CONSTRAINT "SupplierInvoiceOriginal_hash_check" CHECK ("sha256" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "SupplierInvoiceOriginal_content_size_check" CHECK (octet_length("content") = "byteSize")
);

CREATE UNIQUE INDEX "SupplierInvoiceOriginal_supplierInvoiceId_key"
  ON "SupplierInvoiceOriginal"("supplierInvoiceId");
CREATE UNIQUE INDEX "SupplierInvoiceOriginal_organizationId_supplierInvoiceId_key"
  ON "SupplierInvoiceOriginal"("organizationId", "supplierInvoiceId");
CREATE UNIQUE INDEX "SupplierInvoiceOriginal_organizationId_sha256_key"
  ON "SupplierInvoiceOriginal"("organizationId", "sha256");
CREATE INDEX "SupplierInvoiceOriginal_organizationId_createdAt_idx"
  ON "SupplierInvoiceOriginal"("organizationId", "createdAt");

ALTER TABLE "SupplierInvoiceOriginal"
  ADD CONSTRAINT "SupplierInvoiceOriginal_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SupplierInvoiceOriginal"
  ADD CONSTRAINT "SupplierInvoiceOriginal_organizationId_supplierInvoiceId_fkey"
  FOREIGN KEY ("organizationId", "supplierInvoiceId")
  REFERENCES "SupplierInvoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION prevent_supplier_invoice_original_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'supplier_invoice_original_is_immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "SupplierInvoiceOriginal_immutable"
  BEFORE UPDATE OR DELETE ON "SupplierInvoiceOriginal"
  FOR EACH ROW EXECUTE FUNCTION prevent_supplier_invoice_original_mutation();
