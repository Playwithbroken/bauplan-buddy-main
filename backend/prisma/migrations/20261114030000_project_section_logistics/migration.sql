BEGIN;

CREATE TABLE "ProjectSectionMaterial" (
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "sectionId" TEXT NOT NULL,
  "orderLineId" TEXT NOT NULL,
  "required" DECIMAL(18,3) NOT NULL,
  "received" DECIMAL(18,3) NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "ProjectSectionMaterial_pkey" PRIMARY KEY ("sectionId", "orderLineId"),
  CONSTRAINT "ProjectSectionMaterial_amounts_check" CHECK ("required" > 0 AND "received" >= 0 AND "received" <= "required" AND "version" > 0),
  CONSTRAINT "ProjectSectionMaterial_section_fkey" FOREIGN KEY ("organizationId", "projectId", "sectionId") REFERENCES "ProjectSection" ("organizationId", "projectId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectSectionMaterial_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "PurchaseOrderLine" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ProjectSectionMaterial_orderLineId_idx" ON "ProjectSectionMaterial"("orderLineId");

-- A section and an order line must always belong to the same company and project.
CREATE FUNCTION validate_project_section_material() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "PurchaseOrderLine" l JOIN "PurchaseOrder" o ON o."id" = l."purchaseOrderId"
    WHERE l."id" = NEW."orderLineId" AND o."organizationId" = NEW."organizationId" AND o."projectId" = NEW."projectId") THEN
    RAISE EXCEPTION 'Order line is outside the section project' USING ERRCODE = '23503';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "ProjectSectionMaterial_scope_guard" BEFORE INSERT OR UPDATE ON "ProjectSectionMaterial"
  FOR EACH ROW EXECUTE FUNCTION validate_project_section_material();

ALTER TABLE "ProjectTask" ADD COLUMN "surfaceLogistics" JSONB;
ALTER TABLE "ProjectTask" ADD CONSTRAINT "ProjectTask_surface_logistics_check" CHECK ("surfaceLogistics" IS NULL OR jsonb_typeof("surfaceLogistics") = 'object');

COMMIT;
