BEGIN;

ALTER TABLE "ProjectLaborEntry" ADD COLUMN "sectionId" TEXT, ADD COLUMN "sectionCapturedAt" TIMESTAMP(3);
ALTER TABLE "ProjectLaborEntry" ADD CONSTRAINT "ProjectLaborEntry_section_fkey"
  FOREIGN KEY ("organizationId", "projectId", "sectionId")
  REFERENCES "ProjectSection" ("organizationId", "projectId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE "ProjectLaborEntry" ADD CONSTRAINT "ProjectLaborEntry_section_capture"
  CHECK ("sectionId" IS NULL OR ("sectionCapturedAt" IS NOT NULL AND "taskId" IS NOT NULL));

CREATE INDEX "ProjectLaborEntry_project_section_idx" ON "ProjectLaborEntry" ("organizationId", "projectId", "sectionId");

-- The existing labor-entry trigger protects both new fields on updates.
COMMIT;
