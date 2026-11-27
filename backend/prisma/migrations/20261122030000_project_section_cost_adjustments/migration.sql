BEGIN;

ALTER TABLE "ProjectCostAdjustment" ADD COLUMN "sectionId" TEXT;
ALTER TABLE "ProjectCostAdjustment" ADD CONSTRAINT "ProjectCostAdjustment_section_fkey"
  FOREIGN KEY ("organizationId", "projectId", "sectionId")
  REFERENCES "ProjectSection" ("organizationId", "projectId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX "ProjectCostAdjustment_project_section_idx" ON "ProjectCostAdjustment" ("organizationId", "projectId", "sectionId");

COMMIT;
