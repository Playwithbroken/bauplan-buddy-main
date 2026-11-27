-- Only explicitly entered planning data. No inferred local phases or progress.
CREATE TYPE "ProjectTaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED');
CREATE TABLE "ProjectTask" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "assigneeId" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "startDate" DATE NOT NULL,
  "endDate" DATE NOT NULL,
  "bufferDays" INTEGER NOT NULL DEFAULT 0,
  "status" "ProjectTaskStatus" NOT NULL DEFAULT 'TODO',
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT NOT NULL,
  "requestKey" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProjectTask_organization_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectTask_project_fkey" FOREIGN KEY ("organizationId", "projectId") REFERENCES "Project"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectTask_assignee_fkey" FOREIGN KEY ("organizationId", "projectId", "assigneeId") REFERENCES "ProjectTeamMember"("organizationId", "projectId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectTask_text_check" CHECK (length("title") BETWEEN 1 AND 200 AND length("description") <= 2000),
  CONSTRAINT "ProjectTask_plan_check" CHECK ("endDate" >= "startDate" AND "endDate" - "startDate" <= 3660 AND "bufferDays" BETWEEN 0 AND 365 AND "startDate" >= DATE '1900-01-01' AND "endDate" + "bufferDays" <= DATE '9999-12-31'),
  CONSTRAINT "ProjectTask_version_check" CHECK ("version" > 0),
  CONSTRAINT "ProjectTask_fingerprint_check" CHECK ("fingerprint" ~ '^[0-9a-f]{64}$')
);
CREATE UNIQUE INDEX "ProjectTask_organizationId_id_key" ON "ProjectTask"("organizationId", "id");
CREATE UNIQUE INDEX "ProjectTask_organizationId_createdBy_requestKey_key" ON "ProjectTask"("organizationId", "createdBy", "requestKey");
CREATE INDEX "ProjectTask_organizationId_projectId_endDate_idx" ON "ProjectTask"("organizationId", "projectId", "endDate");
CREATE INDEX "ProjectTask_organizationId_projectId_assigneeId_idx" ON "ProjectTask"("organizationId", "projectId", "assigneeId");
CREATE TABLE "ProjectTaskChange" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "snapshot" JSONB NOT NULL,
  "reason" TEXT NOT NULL CHECK (length("reason") BETWEEN 1 AND 500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProjectTaskChange_task_fkey" FOREIGN KEY ("organizationId", "taskId") REFERENCES "ProjectTask"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectTaskChange_actor_fkey" FOREIGN KEY ("organizationId", "actorId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ProjectTaskChange_taskId_version_key" ON "ProjectTaskChange"("taskId", "version");
CREATE FUNCTION protect_project_task_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Project task change history is immutable';
END;
$$;
CREATE TRIGGER "ProjectTaskChange_immutable" BEFORE UPDATE OR DELETE ON "ProjectTaskChange" FOR EACH ROW EXECUTE FUNCTION protect_project_task_change();
