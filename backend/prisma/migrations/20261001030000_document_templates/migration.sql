ALTER TABLE "Quote" ADD COLUMN "documentTemplate" JSONB;
ALTER TABLE "Invoice" ADD COLUMN "documentTemplate" JSONB;
ALTER TABLE "DeliveryNote" ADD COLUMN "documentTemplate" JSONB;
CREATE TABLE "DocumentTemplateProfile" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL REFERENCES "Organization"("id") ON DELETE RESTRICT,
  "profileKey" TEXT NOT NULL,
  "customerId" TEXT,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('quote', 'orderConfirmation', 'invoice', 'deliveryNote')),
  "template" JSONB NOT NULL CHECK (jsonb_typeof("template") = 'object'),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" >= 1),
  "updatedBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DocumentTemplateProfile_scope_check" CHECK (("customerId" IS NULL AND "profileKey" = 'company') OR ("customerId" IS NOT NULL AND "profileKey" = 'customer:' || "customerId")),
  CONSTRAINT "DocumentTemplateProfile_customer_fk" FOREIGN KEY ("organizationId", "customerId") REFERENCES "BusinessPartner"("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE UNIQUE INDEX "DocumentTemplateProfile_scope_kind_key" ON "DocumentTemplateProfile"("organizationId", "profileKey", "kind");
