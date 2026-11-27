CREATE TYPE "CommercialPositionType" AS ENUM ('LABOR', 'MATERIAL', 'TRAVEL', 'FLAT_RATE', 'REPAIR', 'OTHER');
CREATE TYPE "WorkSheetStatus" AS ENUM ('DRAFT', 'CONFIRMED', 'INVOICED', 'CANCELLED');

CREATE TABLE "CommercialPositionTemplate" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "type" "CommercialPositionType" NOT NULL,
  "category" TEXT,
  "unit" TEXT NOT NULL,
  "unitPrice" DECIMAL(65,30) NOT NULL,
  "taxRate" DECIMAL(65,30) NOT NULL DEFAULT 19,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CommercialPositionTemplate_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WorkSheet" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "number" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "status" "WorkSheetStatus" NOT NULL DEFAULT 'DRAFT',
  "workDate" TIMESTAMP(3) NOT NULL,
  "technicianName" TEXT NOT NULL,
  "serviceLocation" TEXT,
  "customerContact" TEXT,
  "workDescription" TEXT,
  "notes" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "confirmedAt" TIMESTAMP(3),
  "confirmedBy" TEXT,
  "customerConfirmedName" TEXT,
  "confirmationNote" TEXT,
  "customerSignature" BYTEA,
  "customerSignatureMimeType" TEXT,
  "customerSignatureSha256" TEXT,
  "issuerSnapshot" JSONB,
  "customerSnapshot" JSONB,
  "pricedAt" TIMESTAMP(3),
  "pricedBy" TEXT,
  "invoiceId" TEXT,
  "invoicedAt" TIMESTAMP(3),
  "invoicedBy" TEXT,
  "createdBy" TEXT,
  "updatedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "WorkSheet_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WorkSheetLine" (
  "id" TEXT NOT NULL,
  "workSheetId" TEXT NOT NULL,
  "positionTemplateId" TEXT,
  "position" INTEGER NOT NULL,
  "type" "CommercialPositionType" NOT NULL,
  "description" TEXT NOT NULL,
  "quantity" DECIMAL(65,30) NOT NULL,
  "unit" TEXT NOT NULL,
  "unitPrice" DECIMAL(65,30) NOT NULL,
  "taxRate" DECIMAL(65,30) NOT NULL,
  "metadata" JSONB,
  CONSTRAINT "WorkSheetLine_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CommercialPositionTemplate_organizationId_code_key" ON "CommercialPositionTemplate"("organizationId", "code");
CREATE UNIQUE INDEX "CommercialPositionTemplate_organizationId_id_key" ON "CommercialPositionTemplate"("organizationId", "id");
CREATE INDEX "CommercialPositionTemplate_organizationId_active_type_idx" ON "CommercialPositionTemplate"("organizationId", "active", "type");
CREATE UNIQUE INDEX "WorkSheet_organizationId_number_key" ON "WorkSheet"("organizationId", "number");
CREATE UNIQUE INDEX "Invoice_organizationId_id_key" ON "Invoice"("organizationId", "id");
CREATE UNIQUE INDEX "WorkSheet_organizationId_id_key" ON "WorkSheet"("organizationId", "id");
CREATE INDEX "WorkSheet_organizationId_projectId_workDate_idx" ON "WorkSheet"("organizationId", "projectId", "workDate");
CREATE INDEX "WorkSheet_organizationId_status_workDate_idx" ON "WorkSheet"("organizationId", "status", "workDate");
CREATE INDEX "WorkSheet_invoiceId_idx" ON "WorkSheet"("invoiceId");
CREATE UNIQUE INDEX "WorkSheetLine_workSheetId_position_key" ON "WorkSheetLine"("workSheetId", "position");
CREATE INDEX "WorkSheetLine_positionTemplateId_idx" ON "WorkSheetLine"("positionTemplateId");

ALTER TABLE "CommercialPositionTemplate" ADD CONSTRAINT "CommercialPositionTemplate_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkSheet" ADD CONSTRAINT "WorkSheet_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkSheet" ADD CONSTRAINT "WorkSheet_organizationId_projectId_fkey" FOREIGN KEY ("organizationId", "projectId") REFERENCES "Project"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkSheet" ADD CONSTRAINT "WorkSheet_organizationId_customerId_fkey" FOREIGN KEY ("organizationId", "customerId") REFERENCES "BusinessPartner"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkSheet" ADD CONSTRAINT "WorkSheet_organizationId_invoiceId_fkey" FOREIGN KEY ("organizationId", "invoiceId") REFERENCES "Invoice"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkSheetLine" ADD CONSTRAINT "WorkSheetLine_workSheetId_fkey" FOREIGN KEY ("workSheetId") REFERENCES "WorkSheet"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "WorkSheetLine" ADD CONSTRAINT "WorkSheetLine_positionTemplateId_fkey" FOREIGN KEY ("positionTemplateId") REFERENCES "CommercialPositionTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "CommercialPositionTemplate" ADD CONSTRAINT "CommercialPositionTemplate_values_check"
  CHECK (length(trim("code")) > 0 AND length(trim("name")) > 0 AND length(trim("description")) > 0 AND length(trim("unit")) > 0 AND "unitPrice" >= 0 AND "taxRate" >= 0 AND "taxRate" <= 100);
ALTER TABLE "WorkSheetLine" ADD CONSTRAINT "WorkSheetLine_values_check"
  CHECK ("position" > 0 AND length(trim("description")) > 0 AND "quantity" > 0 AND length(trim("unit")) > 0 AND "unitPrice" >= 0 AND "taxRate" >= 0 AND "taxRate" <= 100);
ALTER TABLE "WorkSheet" ADD CONSTRAINT "WorkSheet_state_check" CHECK (
  ("status" = 'DRAFT' AND "confirmedAt" IS NULL AND "invoiceId" IS NULL)
  OR ("status" = 'CONFIRMED' AND "confirmedAt" IS NOT NULL AND length(trim("customerConfirmedName")) > 0 AND "customerSignature" IS NOT NULL AND "customerSignatureMimeType" = 'image/png' AND length("customerSignatureSha256") = 64 AND "issuerSnapshot" IS NOT NULL AND "customerSnapshot" IS NOT NULL AND "invoiceId" IS NULL)
  OR ("status" = 'INVOICED' AND "confirmedAt" IS NOT NULL AND length(trim("customerConfirmedName")) > 0 AND "customerSignature" IS NOT NULL AND "customerSignatureMimeType" = 'image/png' AND length("customerSignatureSha256") = 64 AND "issuerSnapshot" IS NOT NULL AND "customerSnapshot" IS NOT NULL AND "pricedAt" IS NOT NULL AND length(trim("pricedBy")) > 0 AND "invoiceId" IS NOT NULL AND "invoicedAt" IS NOT NULL)
  OR "status" = 'CANCELLED'
);

CREATE FUNCTION "prevent_final_work_sheet_line_change"() RETURNS trigger AS $$
DECLARE parent_status "WorkSheetStatus";
BEGIN
  SELECT "status" INTO parent_status FROM "WorkSheet" WHERE "id" = COALESCE(OLD."workSheetId", NEW."workSheetId");
  IF parent_status IS DISTINCT FROM 'DRAFT' THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'confirmed work sheet evidence is immutable';
    END IF;
    IF NEW."workSheetId" IS DISTINCT FROM OLD."workSheetId"
      OR NEW."positionTemplateId" IS DISTINCT FROM OLD."positionTemplateId"
      OR NEW."position" IS DISTINCT FROM OLD."position"
      OR NEW."type" IS DISTINCT FROM OLD."type"
      OR NEW."description" IS DISTINCT FROM OLD."description"
      OR NEW."quantity" IS DISTINCT FROM OLD."quantity"
      OR NEW."unit" IS DISTINCT FROM OLD."unit"
      OR NEW."metadata" IS DISTINCT FROM OLD."metadata" THEN
      RAISE EXCEPTION 'confirmed work sheet evidence is immutable';
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "WorkSheetLine_final_immutable"
BEFORE UPDATE OR DELETE ON "WorkSheetLine"
FOR EACH ROW EXECUTE FUNCTION "prevent_final_work_sheet_line_change"();

CREATE FUNCTION "prevent_final_work_sheet_evidence_change"() RETURNS trigger AS $$
BEGIN
  IF OLD."status" <> 'DRAFT' AND (
    NEW."organizationId" IS DISTINCT FROM OLD."organizationId"
    OR NEW."projectId" IS DISTINCT FROM OLD."projectId"
    OR NEW."customerId" IS DISTINCT FROM OLD."customerId"
    OR NEW."workDate" IS DISTINCT FROM OLD."workDate"
    OR NEW."technicianName" IS DISTINCT FROM OLD."technicianName"
    OR NEW."serviceLocation" IS DISTINCT FROM OLD."serviceLocation"
    OR NEW."customerContact" IS DISTINCT FROM OLD."customerContact"
    OR NEW."workDescription" IS DISTINCT FROM OLD."workDescription"
    OR NEW."notes" IS DISTINCT FROM OLD."notes"
    OR NEW."confirmedAt" IS DISTINCT FROM OLD."confirmedAt"
    OR NEW."confirmedBy" IS DISTINCT FROM OLD."confirmedBy"
    OR NEW."customerConfirmedName" IS DISTINCT FROM OLD."customerConfirmedName"
    OR NEW."confirmationNote" IS DISTINCT FROM OLD."confirmationNote"
    OR NEW."customerSignature" IS DISTINCT FROM OLD."customerSignature"
    OR NEW."customerSignatureMimeType" IS DISTINCT FROM OLD."customerSignatureMimeType"
    OR NEW."customerSignatureSha256" IS DISTINCT FROM OLD."customerSignatureSha256"
    OR NEW."issuerSnapshot" IS DISTINCT FROM OLD."issuerSnapshot"
    OR NEW."customerSnapshot" IS DISTINCT FROM OLD."customerSnapshot"
  ) THEN
    RAISE EXCEPTION 'confirmed work sheet evidence is immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "WorkSheet_final_evidence_immutable"
BEFORE UPDATE ON "WorkSheet"
FOR EACH ROW EXECUTE FUNCTION "prevent_final_work_sheet_evidence_change"();
