CREATE TYPE "CompanyAppointmentStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELLED');
CREATE TABLE "CompanyAppointment" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT,
  "creatorId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "location" TEXT NOT NULL,
  "date" DATE NOT NULL,
  "startMinute" INTEGER,
  "endMinute" INTEGER,
  "status" "CompanyAppointmentStatus" NOT NULL DEFAULT 'SCHEDULED',
  "version" INTEGER NOT NULL DEFAULT 1,
  "requestKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "changedBy" TEXT,
  "changeReason" TEXT,
  CONSTRAINT "CompanyAppointment_organization_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CompanyAppointment_project_fkey" FOREIGN KEY ("organizationId", "projectId") REFERENCES "Project"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CompanyAppointment_creator_fkey" FOREIGN KEY ("organizationId", "creatorId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CompanyAppointment_time_check" CHECK (("startMinute" IS NULL AND "endMinute" IS NULL) OR
    ("startMinute" IS NOT NULL AND "endMinute" IS NOT NULL AND "startMinute" >= 0 AND "startMinute" < 1440 AND "endMinute" > "startMinute" AND "endMinute" < 1440)),
  CONSTRAINT "CompanyAppointment_text_check" CHECK (length("title") BETWEEN 1 AND 160 AND length("description") <= 2000 AND length("location") <= 300),
  CONSTRAINT "CompanyAppointment_version_check" CHECK ("version" > 0),
  CONSTRAINT "CompanyAppointment_change_check" CHECK (("status" = 'SCHEDULED' AND "changedBy" IS NULL AND "changeReason" IS NULL)
    OR ("status" <> 'SCHEDULED' AND "changedBy" IS NOT NULL AND "changeReason" IS NOT NULL AND length("changeReason") BETWEEN 1 AND 500))
);
CREATE UNIQUE INDEX "CompanyAppointment_organizationId_id_key" ON "CompanyAppointment"("organizationId", "id");
CREATE UNIQUE INDEX "CompanyAppointment_organizationId_creatorId_requestKey_key" ON "CompanyAppointment"("organizationId", "creatorId", "requestKey");
CREATE INDEX "CompanyAppointment_organizationId_date_idx" ON "CompanyAppointment"("organizationId", "date");
CREATE TABLE "CompanyAppointmentAssignee" (
  "organizationId" TEXT NOT NULL,
  "appointmentId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  PRIMARY KEY ("appointmentId", "userId"),
  CONSTRAINT "CompanyAppointmentAssignee_appointment_fkey" FOREIGN KEY ("organizationId", "appointmentId") REFERENCES "CompanyAppointment"("organizationId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CompanyAppointmentAssignee_user_fkey" FOREIGN KEY ("organizationId", "userId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "CompanyAppointmentAssignee_organizationId_userId_appointmentId_idx" ON "CompanyAppointmentAssignee"("organizationId", "userId", "appointmentId");
