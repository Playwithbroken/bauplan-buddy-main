BEGIN;

CREATE TABLE "ProjectPurchaseSectionDistribution" (
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "supplierInvoiceId" TEXT NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "basis" TEXT NOT NULL CHECK ("basis" ~ '^[0-9a-f]{64}$'),
  "splits" JSONB NOT NULL CHECK (jsonb_typeof("splits") = 'array' AND jsonb_array_length("splits") <= 100),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PurchaseSectionDistribution_pkey" PRIMARY KEY ("organizationId", "projectId", "supplierInvoiceId"),
  CONSTRAINT "PurchaseSectionDistribution_project_fkey" FOREIGN KEY ("organizationId", "projectId")
    REFERENCES "Project" ("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "PurchaseSectionDistribution_invoice_fkey" FOREIGN KEY ("organizationId", "supplierInvoiceId")
    REFERENCES "SupplierInvoice" ("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "PurchaseSectionDistribution_invoice_idx" ON "ProjectPurchaseSectionDistribution" ("organizationId", "supplierInvoiceId");

COMMIT;
