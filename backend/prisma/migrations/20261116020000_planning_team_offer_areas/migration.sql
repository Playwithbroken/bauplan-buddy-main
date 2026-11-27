BEGIN;

ALTER TABLE "CompanyPlanningTeamSettings"
  ADD COLUMN "offerTeams" JSONB NOT NULL DEFAULT '{"CONSTRUCTION":"CONSTRUCTION","WORKSHOP":"WORKSHOP","ASSEMBLY":"ASSEMBLY"}'::JSONB,
  ADD CONSTRAINT "CompanyPlanningTeamSettings_offerTeams_check" CHECK (
    jsonb_typeof("offerTeams") = 'object'
      AND "offerTeams" ?& ARRAY['CONSTRUCTION', 'WORKSHOP', 'ASSEMBLY']
      AND ("offerTeams" - ARRAY['CONSTRUCTION', 'WORKSHOP', 'ASSEMBLY']) = '{}'::JSONB
      AND jsonb_typeof("offerTeams"->'CONSTRUCTION') = 'string'
      AND jsonb_typeof("offerTeams"->'WORKSHOP') = 'string'
      AND jsonb_typeof("offerTeams"->'ASSEMBLY') = 'string'
  );

COMMIT;
