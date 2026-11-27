BEGIN;

ALTER TABLE "ProjectTask" ADD COLUMN "surfaceSourceKey" VARCHAR(64), ADD COLUMN "surfaceSource" JSONB;
ALTER TABLE "ProjectTask" ADD CONSTRAINT "ProjectTask_surface_source_pair_check"
  CHECK (("surfaceSourceKey" IS NULL AND "surfaceSource" IS NULL) OR
         ("surfaceSourceKey" IS NOT NULL AND "surfaceSourceKey" ~ '^[a-f0-9]{64}$' AND jsonb_typeof("surfaceSource") IS NOT DISTINCT FROM 'object'));
CREATE UNIQUE INDEX "ProjectTask_surfaceSource_key" ON "ProjectTask" ("organizationId", "projectId", "surfaceSourceKey");

COMMIT;
