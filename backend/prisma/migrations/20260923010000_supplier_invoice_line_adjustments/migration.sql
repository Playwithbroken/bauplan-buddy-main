-- Additive only: existing invoice lines and their amounts are not rewritten.
CREATE TYPE "SupplierInvoiceLineAdjustmentKind" AS ENUM ('ALLOWANCE', 'CHARGE');

CREATE TABLE "SupplierInvoiceLineAdjustment" (
  "id" TEXT NOT NULL,
  "invoiceLineId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL,
  "kind" "SupplierInvoiceLineAdjustmentKind" NOT NULL,
  "netAmount" DECIMAL(18,2) NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "SupplierInvoiceLineAdjustment_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "SupplierInvoiceLineAdjustment_values_check" CHECK (
    "sequence" > 0 AND "netAmount" >= 0 AND "netAmount" < 10000000000000000
  ),
  CONSTRAINT "SupplierInvoiceLineAdjustment_invoiceLineId_fkey"
    FOREIGN KEY ("invoiceLineId") REFERENCES "SupplierInvoiceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "SupplierInvoiceLineAdjustment_invoiceLineId_sequence_key"
  ON "SupplierInvoiceLineAdjustment"("invoiceLineId", "sequence");
