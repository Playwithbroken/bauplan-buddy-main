-- Archiving is reversible and independent of commercial project status.
-- Existing projects remain unarchived; no business data is rewritten.
ALTER TABLE "Project" ADD COLUMN "archivedAt" TIMESTAMP(3);
