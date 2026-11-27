CREATE TYPE "ProjectLaborStatus" AS ENUM ('PENDING', 'APPROVED', 'CANCELLED');
CREATE TABLE "ProjectLaborEntry" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "employeeId" TEXT NOT NULL,
  "employeeName" TEXT NOT NULL,
  "workDate" DATE NOT NULL,
  "minutes" INTEGER NOT NULL,
  "activity" TEXT NOT NULL,
  "status" "ProjectLaborStatus" NOT NULL DEFAULT 'PENDING',
  "version" INTEGER NOT NULL DEFAULT 1,
  "requestKey" TEXT NOT NULL,
  "createdBy" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "hourlyCostRate" DECIMAL(7,2),
  "laborCost" DECIMAL(12,2),
  "currency" TEXT,
  "approvedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "cancelledBy" TEXT,
  "cancelledAt" TIMESTAMP(3),
  "cancellationReason" TEXT,
  CONSTRAINT "ProjectLaborEntry_organization_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectLaborEntry_project_fkey" FOREIGN KEY ("organizationId", "projectId") REFERENCES "Project"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectLaborEntry_employee_fkey" FOREIGN KEY ("organizationId", "employeeId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectLaborEntry_minutes_check" CHECK ("minutes" BETWEEN 1 AND 1440),
  CONSTRAINT "ProjectLaborEntry_version_check" CHECK ("version" > 0),
  CONSTRAINT "ProjectLaborEntry_text_check" CHECK (length("activity") BETWEEN 1 AND 500 AND length("employeeName") BETWEEN 1 AND 300),
  CONSTRAINT "ProjectLaborEntry_cost_check" CHECK (
    ("hourlyCostRate" IS NULL AND "laborCost" IS NULL AND "currency" IS NULL AND "approvedBy" IS NULL AND "approvedAt" IS NULL AND "status" <> 'APPROVED')
    OR ("hourlyCostRate" IS NOT NULL AND "hourlyCostRate" > 0 AND "hourlyCostRate" <= 1000 AND "laborCost" IS NOT NULL
      AND "laborCost" = round("hourlyCostRate" * "minutes" / 60, 2) AND "currency" IS NOT NULL AND "currency" = 'EUR'
      AND "approvedBy" IS NOT NULL AND "approvedAt" IS NOT NULL AND "status" <> 'PENDING')),
  CONSTRAINT "ProjectLaborEntry_cancel_check" CHECK (
    ("status" = 'CANCELLED' AND "cancelledBy" IS NOT NULL AND "cancelledAt" IS NOT NULL AND "cancellationReason" IS NOT NULL AND length("cancellationReason") BETWEEN 1 AND 500)
    OR ("status" <> 'CANCELLED' AND "cancelledBy" IS NULL AND "cancelledAt" IS NULL AND "cancellationReason" IS NULL))
);
CREATE UNIQUE INDEX "ProjectLaborEntry_organizationId_id_key" ON "ProjectLaborEntry"("organizationId", "id");
CREATE UNIQUE INDEX "ProjectLaborEntry_organizationId_createdBy_requestKey_key" ON "ProjectLaborEntry"("organizationId", "createdBy", "requestKey");
CREATE INDEX "ProjectLaborEntry_organizationId_projectId_workDate_idx" ON "ProjectLaborEntry"("organizationId", "projectId", "workDate");
CREATE INDEX "ProjectLaborEntry_organizationId_employeeId_workDate_idx" ON "ProjectLaborEntry"("organizationId", "employeeId", "workDate");

-- Approved snapshots cannot be repriced, overwritten or physically deleted.
CREATE FUNCTION protect_project_labor_entry() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Project labor entries require cancellation'; END IF;
  IF OLD."status" = 'CANCELLED' THEN RAISE EXCEPTION 'Cancelled project labor entry is immutable'; END IF;
  IF (to_jsonb(NEW) - ARRAY['status','version','hourlyCostRate','laborCost','currency','approvedBy','approvedAt','cancelledBy','cancelledAt','cancellationReason'])
    IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['status','version','hourlyCostRate','laborCost','currency','approvedBy','approvedAt','cancelledBy','cancelledAt','cancellationReason'])
    THEN RAISE EXCEPTION 'Project labor source is immutable'; END IF;
  IF NEW."version" <> OLD."version" + 1 OR NOT ((OLD."status" = 'PENDING' AND NEW."status" IN ('APPROVED','CANCELLED'))
    OR (OLD."status" = 'APPROVED' AND NEW."status" = 'CANCELLED')) THEN RAISE EXCEPTION 'Invalid project labor transition'; END IF;
  IF OLD."status" = 'APPROVED' AND (NEW."hourlyCostRate", NEW."laborCost", NEW."currency", NEW."approvedBy", NEW."approvedAt")
    IS DISTINCT FROM (OLD."hourlyCostRate", OLD."laborCost", OLD."currency", OLD."approvedBy", OLD."approvedAt")
    THEN RAISE EXCEPTION 'Approved project labor snapshot is immutable'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "ProjectLaborEntry_protect" BEFORE UPDATE OR DELETE ON "ProjectLaborEntry" FOR EACH ROW EXECUTE FUNCTION protect_project_labor_entry();
