ALTER TABLE "Organization"
  ADD COLUMN "defaultDocumentOrientation" TEXT NOT NULL DEFAULT 'portrait',
  ADD COLUMN "onboardingCompletedAt" TIMESTAMP(3);

ALTER TABLE "Organization"
  ADD CONSTRAINT "Organization_defaultDocumentOrientation_check"
  CHECK ("defaultDocumentOrientation" IN ('portrait', 'landscape'));
