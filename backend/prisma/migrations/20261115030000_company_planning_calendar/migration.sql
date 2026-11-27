BEGIN;

CREATE TABLE "CompanyPlanningCalendar" (
  "organizationId" TEXT NOT NULL,
  "country" TEXT,
  "region" TEXT,
  "periods" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "CompanyPlanningCalendar_pkey" PRIMARY KEY ("organizationId"),
  CONSTRAINT "CompanyPlanningCalendar_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

COMMIT;
