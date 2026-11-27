-- No assignments are inferred from appointments, labor or old local UI state.
CREATE TABLE "ProjectTeamMember" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "addedBy" TEXT NOT NULL,
  "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "removedAt" TIMESTAMP(3),
  "removedBy" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProjectTeamMember_organization_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectTeamMember_project_fkey" FOREIGN KEY ("organizationId", "projectId") REFERENCES "Project"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectTeamMember_user_fkey" FOREIGN KEY ("organizationId", "userId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectTeamMember_version_check" CHECK ("version" > 0),
  CONSTRAINT "ProjectTeamMember_removal_check" CHECK (("removedAt" IS NULL AND "removedBy" IS NULL) OR ("removedAt" IS NOT NULL AND "removedBy" IS NOT NULL))
);
CREATE UNIQUE INDEX "ProjectTeamMember_organizationId_projectId_userId_key" ON "ProjectTeamMember"("organizationId", "projectId", "userId");
CREATE INDEX "ProjectTeamMember_organizationId_projectId_removedAt_idx" ON "ProjectTeamMember"("organizationId", "projectId", "removedAt");
CREATE UNIQUE INDEX "ProjectTeamMember_organizationId_id_key" ON "ProjectTeamMember"("organizationId", "id");
CREATE TABLE "ProjectTeamChange" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "membershipId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "active" BOOLEAN NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProjectTeamChange_member_fkey" FOREIGN KEY ("organizationId", "membershipId") REFERENCES "ProjectTeamMember"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectTeamChange_actor_fkey" FOREIGN KEY ("organizationId", "actorId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ProjectTeamChange_membershipId_version_key" ON "ProjectTeamChange"("membershipId", "version");
CREATE FUNCTION protect_project_team_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Project team change history is immutable';
END;
$$;
CREATE TRIGGER "ProjectTeamChange_immutable" BEFORE UPDATE OR DELETE ON "ProjectTeamChange" FOR EACH ROW EXECUTE FUNCTION protect_project_team_change();
