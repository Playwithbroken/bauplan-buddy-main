-- Abort instead of deleting or merging existing business data implicitly.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Project"
    WHERE "quoteId" IS NOT NULL
    GROUP BY "organizationId", "quoteId"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Project migration blocked: duplicate organizationId/quoteId assignments exist';
  END IF;
END
$$;

CREATE UNIQUE INDEX "Project_organizationId_quoteId_key"
ON "Project"("organizationId", "quoteId");
