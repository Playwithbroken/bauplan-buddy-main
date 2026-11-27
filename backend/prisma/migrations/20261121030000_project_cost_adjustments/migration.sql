BEGIN;

CREATE TYPE "ProjectCostAdjustmentCategory" AS ENUM ('MATERIAL', 'FREIGHT', 'EXTERNAL_SERVICE', 'EQUIPMENT', 'OTHER');

CREATE TABLE "ProjectCostAdjustment" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "costDate" DATE NOT NULL,
  "category" "ProjectCostAdjustmentCategory" NOT NULL,
  "description" TEXT NOT NULL,
  "reference" TEXT,
  "netAmount" DECIMAL(14,2) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "requestKey" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedBy" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "changeReason" TEXT,
  "cancelledAt" TIMESTAMP(3),
  CONSTRAINT "ProjectCostAdjustment_project_fkey" FOREIGN KEY ("organizationId", "projectId")
    REFERENCES "Project" ("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectCostAdjustment_amount_check" CHECK ("netAmount" <> 0),
  CONSTRAINT "ProjectCostAdjustment_description_check" CHECK (char_length(btrim("description")) BETWEEN 1 AND 240),
  CONSTRAINT "ProjectCostAdjustment_reference_check" CHECK ("reference" IS NULL OR char_length(btrim("reference")) BETWEEN 1 AND 120),
  CONSTRAINT "ProjectCostAdjustment_version_check" CHECK (
    ("version" = 1 AND "changeReason" IS NULL AND "cancelledAt" IS NULL)
    OR ("version" > 1 AND "changeReason" IS NOT NULL AND char_length(btrim("changeReason")) BETWEEN 5 AND 500)
  )
);

CREATE UNIQUE INDEX "ProjectCostAdjustment_request_key" ON "ProjectCostAdjustment" ("organizationId", "projectId", "createdBy", "requestKey");
CREATE INDEX "ProjectCostAdjustment_project_date_idx" ON "ProjectCostAdjustment" ("organizationId", "projectId", "costDate");

COMMIT;
