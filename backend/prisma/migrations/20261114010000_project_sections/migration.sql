BEGIN;

CREATE TABLE "ProjectSection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "organizationId" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    CONSTRAINT "ProjectSection_plan_check" CHECK (char_length(btrim("name")) BETWEEN 1 AND 120 AND "position" BETWEEN 1 AND 999 AND "endDate" >= "startDate" AND "version" >= 1),
    CONSTRAINT "ProjectSection_organizationId_projectId_fkey" FOREIGN KEY ("organizationId", "projectId") REFERENCES "Project" ("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ProjectSection_organizationId_projectId_id_key" ON "ProjectSection"("organizationId", "projectId", "id");
CREATE INDEX "ProjectSection_organizationId_projectId_position_idx" ON "ProjectSection"("organizationId", "projectId", "position");

ALTER TABLE "ProjectTask" ADD COLUMN "sectionId" TEXT;
ALTER TABLE "ProjectTask" ADD CONSTRAINT "ProjectTask_organizationId_projectId_sectionId_fkey"
    FOREIGN KEY ("organizationId", "projectId", "sectionId") REFERENCES "ProjectSection" ("organizationId", "projectId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
