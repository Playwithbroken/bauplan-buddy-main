BEGIN;

CREATE TYPE "ProjectCostPlanKind" AS ENUM ('BUDGET', 'FORECAST');

CREATE TABLE "ProjectCostPlan" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "kind" "ProjectCostPlanKind" NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL CHECK ("amount" >= 0),
  "reason" TEXT NOT NULL CHECK (char_length(btrim("reason")) BETWEEN 5 AND 500),
  "basis" JSONB,
  "confirmedBy" TEXT NOT NULL,
  "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProjectCostPlan_project_fkey" FOREIGN KEY ("organizationId", "projectId")
    REFERENCES "Project" ("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK (("kind" = 'BUDGET' AND "basis" IS NULL)
    OR ("kind" = 'FORECAST' AND "basis" IS NOT NULL AND jsonb_typeof("basis") = 'object'))
);

CREATE UNIQUE INDEX "ProjectCostPlan_project_version_key" ON "ProjectCostPlan" ("organizationId", "projectId", "version");
CREATE INDEX "ProjectCostPlan_project_kind_idx" ON "ProjectCostPlan" ("organizationId", "projectId", "kind", "version");

COMMIT;
