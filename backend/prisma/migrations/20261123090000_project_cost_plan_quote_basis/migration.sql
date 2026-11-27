ALTER TABLE "ProjectCostPlan"
  ADD COLUMN "quoteBasis" JSONB,
  ADD CONSTRAINT "ProjectCostPlan_quote_basis_check"
    CHECK ("quoteBasis" IS NULL OR ("kind" = 'BUDGET' AND jsonb_typeof("quoteBasis") = 'object'));
