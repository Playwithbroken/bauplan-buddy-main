BEGIN;

ALTER TABLE "SupplierInvoice" ALTER COLUMN "purchaseOrderId" DROP NOT NULL,
  ADD COLUMN "directProjectId" TEXT,
  ADD COLUMN "directAssignmentReason" TEXT;
ALTER TABLE "SupplierInvoice" ADD CONSTRAINT "SupplierInvoice_direct_project_fkey"
  FOREIGN KEY ("organizationId", "directProjectId") REFERENCES "Project" ("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "SupplierInvoice" ADD CONSTRAINT "SupplierInvoice_source_check" CHECK (
  ("purchaseOrderId" IS NOT NULL AND "directProjectId" IS NULL AND "directAssignmentReason" IS NULL)
  OR ("purchaseOrderId" IS NULL AND "directProjectId" IS NOT NULL AND "directAssignmentReason" IS NOT NULL
      AND char_length(btrim("directAssignmentReason")) BETWEEN 5 AND 240 AND "netAmount" > 0)
);
CREATE INDEX "SupplierInvoice_direct_project_idx" ON "SupplierInvoice" ("organizationId", "directProjectId");

COMMIT;
