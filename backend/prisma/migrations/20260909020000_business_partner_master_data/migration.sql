CREATE TYPE "BusinessPartnerRole" AS ENUM ('CUSTOMER', 'SUPPLIER');
CREATE TYPE "BusinessPartnerStatus" AS ENUM ('ACTIVE', 'BLOCKED', 'NEEDS_REVIEW', 'ARCHIVED');
CREATE TYPE "BusinessPartnerAddressType" AS ENUM ('REGISTERED', 'BILLING', 'DELIVERY', 'OTHER');

ALTER TABLE "Organization"
  ADD COLUMN "legalName" TEXT,
  ADD COLUMN "street" TEXT,
  ADD COLUMN "postalCode" TEXT,
  ADD COLUMN "city" TEXT,
  ADD COLUMN "countryCode" TEXT DEFAULT 'DE',
  ADD COLUMN "taxNumber" TEXT,
  ADD COLUMN "vatId" TEXT,
  ADD COLUMN "iban" TEXT,
  ADD COLUMN "bic" TEXT,
  ADD COLUMN "email" TEXT,
  ADD COLUMN "phone" TEXT,
  ADD COLUMN "eInvoiceAddress" TEXT,
  ADD COLUMN "eInvoiceAddressScheme" TEXT;

CREATE TABLE "BusinessPartner" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "legalName" TEXT NOT NULL,
  "displayName" TEXT,
  "roles" "BusinessPartnerRole"[] NOT NULL,
  "status" "BusinessPartnerStatus" NOT NULL DEFAULT 'ACTIVE',
  "vatId" TEXT,
  "taxNumber" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "website" TEXT,
  "eInvoiceAddress" TEXT,
  "eInvoiceAddressScheme" TEXT,
  "leitwegId" TEXT,
  "paymentTermsDays" INTEGER,
  "paymentTermsText" TEXT,
  "legacyAddress" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessPartner_pkey" PRIMARY KEY ("organizationId", "id"),
  CONSTRAINT "BusinessPartner_roles_check" CHECK (cardinality("roles") > 0),
  CONSTRAINT "BusinessPartner_payment_terms_check" CHECK ("paymentTermsDays" IS NULL OR ("paymentTermsDays" >= 0 AND "paymentTermsDays" <= 365))
);

CREATE UNIQUE INDEX "BusinessPartner_organizationId_number_key" ON "BusinessPartner"("organizationId", "number");
CREATE UNIQUE INDEX "BusinessPartner_organizationId_number_ci_key" ON "BusinessPartner"("organizationId", lower("number"));
CREATE INDEX "BusinessPartner_organizationId_legalName_idx" ON "BusinessPartner"("organizationId", "legalName");
CREATE INDEX "BusinessPartner_organizationId_status_idx" ON "BusinessPartner"("organizationId", "status");
ALTER TABLE "BusinessPartner" ADD CONSTRAINT "BusinessPartner_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "BusinessPartnerAddress" (
  "id" TEXT NOT NULL,
  "businessPartnerId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "type" "BusinessPartnerAddressType" NOT NULL,
  "label" TEXT,
  "street" TEXT NOT NULL,
  "additionalLine" TEXT,
  "postalCode" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "region" TEXT,
  "countryCode" TEXT NOT NULL DEFAULT 'DE',
  "isDefault" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessPartnerAddress_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "BusinessPartnerAddress_organizationId_businessPartnerId_type_idx" ON "BusinessPartnerAddress"("organizationId", "businessPartnerId", "type");
CREATE UNIQUE INDEX "BusinessPartnerAddress_default_key" ON "BusinessPartnerAddress"("organizationId", "businessPartnerId") WHERE "isDefault" = true;
ALTER TABLE "BusinessPartnerAddress" ADD CONSTRAINT "BusinessPartnerAddress_partner_fkey" FOREIGN KEY ("organizationId", "businessPartnerId") REFERENCES "BusinessPartner"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "BusinessPartnerContact" (
  "id" TEXT NOT NULL,
  "businessPartnerId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "firstName" TEXT,
  "lastName" TEXT NOT NULL,
  "role" TEXT,
  "email" TEXT,
  "phone" TEXT,
  "isPrimary" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "BusinessPartnerContact_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "BusinessPartnerContact_organizationId_businessPartnerId_idx" ON "BusinessPartnerContact"("organizationId", "businessPartnerId");
CREATE UNIQUE INDEX "BusinessPartnerContact_primary_key" ON "BusinessPartnerContact"("organizationId", "businessPartnerId") WHERE "isPrimary" = true;
ALTER TABLE "BusinessPartnerContact" ADD CONSTRAINT "BusinessPartnerContact_partner_fkey" FOREIGN KEY ("organizationId", "businessPartnerId") REFERENCES "BusinessPartner"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "BusinessPartner" ("id", "organizationId", "number", "legalName", "roles", "status", "createdAt", "updatedAt")
SELECT customer."customerId", customer."organizationId", 'KND-' || upper(substr(md5(customer."organizationId" || ':' || customer."customerId"), 1, 12)), customer."customerId", ARRAY['CUSTOMER']::"BusinessPartnerRole"[], 'NEEDS_REVIEW', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (
  SELECT "organizationId", "customerId" FROM "Quote"
  UNION SELECT "organizationId", "customerId" FROM "Project"
  UNION SELECT "organizationId", "customerId" FROM "Invoice"
  UNION SELECT "organizationId", "customerId" FROM "DeliveryNote"
) customer
WHERE customer."customerId" <> ''
ON CONFLICT ("organizationId", "id") DO NOTHING;

INSERT INTO "BusinessPartner" ("id", "organizationId", "number", "legalName", "displayName", "roles", "status", "email", "phone", "paymentTermsText", "legacyAddress", "createdAt", "updatedAt")
SELECT supplier."id", supplier."organizationId", supplier."code", supplier."name", supplier."name", ARRAY['SUPPLIER']::"BusinessPartnerRole"[],
  CASE WHEN supplier."status" = 'BLOCKED' THEN 'BLOCKED'::"BusinessPartnerStatus" ELSE 'ACTIVE'::"BusinessPartnerStatus" END,
  supplier."email", supplier."phone", supplier."paymentTerms", supplier."address", supplier."createdAt", supplier."updatedAt"
FROM "Supplier" supplier
ON CONFLICT ("organizationId", "id") DO UPDATE SET
  "roles" = CASE WHEN 'SUPPLIER'::"BusinessPartnerRole" = ANY("BusinessPartner"."roles") THEN "BusinessPartner"."roles" ELSE array_append("BusinessPartner"."roles", 'SUPPLIER'::"BusinessPartnerRole") END,
  "displayName" = EXCLUDED."displayName";

ALTER TABLE "Supplier" ADD COLUMN "businessPartnerId" TEXT;
UPDATE "Supplier" SET "businessPartnerId" = "id";
ALTER TABLE "Supplier" ALTER COLUMN "businessPartnerId" SET NOT NULL;
CREATE UNIQUE INDEX "Supplier_organizationId_businessPartnerId_key" ON "Supplier"("organizationId", "businessPartnerId");
ALTER TABLE "Supplier" ADD CONSTRAINT "Supplier_business_partner_fkey" FOREIGN KEY ("organizationId", "businessPartnerId") REFERENCES "BusinessPartner"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Quote" ADD CONSTRAINT "Quote_customer_fkey" FOREIGN KEY ("organizationId", "customerId") REFERENCES "BusinessPartner"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Project" ADD CONSTRAINT "Project_customer_fkey" FOREIGN KEY ("organizationId", "customerId") REFERENCES "BusinessPartner"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_customer_fkey" FOREIGN KEY ("organizationId", "customerId") REFERENCES "BusinessPartner"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "DeliveryNote" ADD CONSTRAINT "DeliveryNote_customer_fkey" FOREIGN KEY ("organizationId", "customerId") REFERENCES "BusinessPartner"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
