BEGIN;

CREATE TYPE "PlanningAbsenceKind" AS ENUM ('VACATION', 'SICKNESS');
CREATE TABLE "PlanningAbsence" (
  "organizationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "date" DATE NOT NULL,
  "kind" "PlanningAbsenceKind" NOT NULL,
  CONSTRAINT "PlanningAbsence_pkey" PRIMARY KEY ("organizationId", "userId", "date"),
  CONSTRAINT "PlanningAbsence_organizationId_userId_fkey" FOREIGN KEY ("organizationId", "userId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "PlanningAbsence_organizationId_date_idx" ON "PlanningAbsence"("organizationId", "date");

COMMIT;
