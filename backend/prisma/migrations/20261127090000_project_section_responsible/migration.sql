ALTER TABLE "ProjectSection" ADD COLUMN "responsibleUserId" TEXT;

ALTER TABLE "ProjectSection"
  ADD CONSTRAINT "ProjectSection_responsible_fkey"
  FOREIGN KEY ("organizationId", "responsibleUserId")
  REFERENCES "User"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "ProjectSection_organizationId_responsibleUserId_idx"
  ON "ProjectSection"("organizationId", "responsibleUserId");
