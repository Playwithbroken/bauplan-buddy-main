-- Explicit creation-time attribution only. Historical labor remains taskId NULL.
ALTER TABLE "ProjectLaborEntry" ADD COLUMN "taskId" TEXT;
ALTER TABLE "ProjectLaborEntry" ADD CONSTRAINT "ProjectLaborEntry_task_fkey"
  FOREIGN KEY ("organizationId", "projectId", "taskId")
  REFERENCES "ProjectTask" ("organizationId", "projectId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;
CREATE INDEX "ProjectLaborEntry_organizationId_projectId_taskId_idx" ON "ProjectLaborEntry" ("organizationId", "projectId", "taskId");
-- Existing protect_project_labor_entry compares all source fields via to_jsonb:
-- this new field is already immutable, including on pending or approved entries.
