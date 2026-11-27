-- Nullable additions preserve existing projects; no customer address is copied
-- into the project-specific site and no historical dates are inferred.
ALTER TABLE "Project"
  ADD COLUMN "description" TEXT,
  ADD COLUMN "address" TEXT;
