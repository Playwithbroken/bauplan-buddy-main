BEGIN;

CREATE TABLE "ProjectPurchasePositionDistribution" (
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "entryId" TEXT NOT NULL CHECK (char_length("entryId") BETWEEN 1 AND 500),
  "supplierInvoiceId" TEXT NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "basis" TEXT NOT NULL CHECK ("basis" ~ '^[a-f0-9]{64}$'),
  "splits" JSONB NOT NULL CHECK (jsonb_typeof("splits") = 'array'),
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PurchasePositionDistribution_pkey" PRIMARY KEY ("organizationId", "projectId", "entryId"),
  CONSTRAINT "PurchasePositionDistribution_project_fkey" FOREIGN KEY ("organizationId", "projectId")
    REFERENCES "Project" ("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT "PurchasePositionDistribution_invoice_fkey" FOREIGN KEY ("organizationId", "supplierInvoiceId")
    REFERENCES "SupplierInvoice" ("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX "PurchasePositionDistribution_invoice_idx"
  ON "ProjectPurchasePositionDistribution" ("organizationId", "supplierInvoiceId");

COMMIT;
