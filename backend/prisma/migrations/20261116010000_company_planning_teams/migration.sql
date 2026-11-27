BEGIN;

ALTER TABLE "User" ALTER COLUMN "planningTeam" TYPE TEXT USING "planningTeam"::TEXT;
DROP TYPE "PlanningTeam";
ALTER TABLE "User" ADD CONSTRAINT "User_planningTeam_identifier_check"
  CHECK ("planningTeam" IS NULL OR "planningTeam" IN ('CONSTRUCTION', 'WORKSHOP', 'ASSEMBLY')
    OR "planningTeam" ~ '^TEAM_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$');

CREATE TABLE "CompanyPlanningTeamSettings" (
  "organizationId" TEXT NOT NULL,
  "teams" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "CompanyPlanningTeamSettings_pkey" PRIMARY KEY ("organizationId"),
  CONSTRAINT "CompanyPlanningTeamSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CompanyPlanningTeamSettings_version_check" CHECK ("version" > 0),
  CONSTRAINT "CompanyPlanningTeamSettings_teams_check" CHECK (
    CASE WHEN jsonb_typeof("teams") = 'array' THEN jsonb_array_length("teams") BETWEEN 3 AND 24 ELSE FALSE END
  )
);

COMMIT;
