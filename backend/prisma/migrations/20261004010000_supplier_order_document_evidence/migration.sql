-- Reuse the existing original-document store; do not duplicate files or historical orders.
CREATE FUNCTION guard_supplier_order_document_link() RETURNS trigger AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND OLD."status" = 'LINKED' AND (
    OLD."linkedEntityType" = 'SupplierOrderConfirmation'
    OR (OLD."linkedEntityType" = 'PurchaseOrder' AND OLD."documentType" = 'PURCHASE_ORDER')
  ) THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'supplier order document evidence is immutable';
    END IF;
    IF (to_jsonb(NEW) - 'updatedAt') IS DISTINCT FROM (to_jsonb(OLD) - 'updatedAt') THEN
      RAISE EXCEPTION 'supplier order document evidence is immutable';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW."linkedEntityType" = 'SupplierOrderConfirmation' THEN
    IF NEW."status" <> 'LINKED' OR NEW."extraction"->>'kind' IS DISTINCT FROM 'SUPPLIER_ORDER_CONFIRMATION'
      OR NEW."extraction"->>'schemaVersion' IS DISTINCT FROM '1'
      OR jsonb_typeof(NEW."extraction"->'confirmationLines') IS DISTINCT FROM 'array'
      OR NOT EXISTS (SELECT 1 FROM "SupplierOrderConfirmation" c
        WHERE c."id" = NEW."linkedEntityId" AND c."organizationId" = NEW."organizationId"
        AND c."confirmationNumber" = NEW."extraction"->>'documentNumber') THEN
      RAISE EXCEPTION 'supplier confirmation document target is invalid';
    END IF;
  ELSIF NEW."linkedEntityType" = 'PurchaseOrder' AND NEW."documentType" = 'PURCHASE_ORDER' THEN
    IF NEW."status" <> 'LINKED' OR NEW."extraction"->>'kind' IS DISTINCT FROM 'PURCHASE_ORDER'
      OR NEW."extraction"->>'schemaVersion' IS DISTINCT FROM '1'
      OR NOT EXISTS (SELECT 1 FROM "PurchaseOrder" p WHERE p."id" = NEW."linkedEntityId"
        AND p."organizationId" = NEW."organizationId" AND p."number" = NEW."extraction"->>'documentNumber') THEN
      RAISE EXCEPTION 'purchase order document target is invalid';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "DocumentInboxItem_supplier_order_evidence"
BEFORE INSERT OR UPDATE OR DELETE ON "DocumentInboxItem" FOR EACH ROW EXECUTE FUNCTION guard_supplier_order_document_link();
CREATE UNIQUE INDEX "DocumentInboxItem_supplier_order_target_key"
ON "DocumentInboxItem" ("organizationId", "linkedEntityType", "linkedEntityId")
WHERE "status" = 'LINKED' AND ("linkedEntityType" = 'SupplierOrderConfirmation'
  OR ("linkedEntityType" = 'PurchaseOrder' AND "documentType" = 'PURCHASE_ORDER'));
CREATE FUNCTION protect_document_sourced_confirmation() RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "DocumentInboxItem" d WHERE d."organizationId" = OLD."organizationId"
    AND d."linkedEntityType" = 'SupplierOrderConfirmation' AND d."linkedEntityId" = OLD."id" AND d."status" = 'LINKED') THEN
    RAISE EXCEPTION 'document sourced supplier confirmation is immutable';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "SupplierOrderConfirmation_document_evidence"
BEFORE UPDATE OR DELETE ON "SupplierOrderConfirmation" FOR EACH ROW EXECUTE FUNCTION protect_document_sourced_confirmation();
CREATE FUNCTION protect_document_sourced_order_delete() RETURNS trigger AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "DocumentInboxItem" d WHERE d."organizationId" = OLD."organizationId"
    AND d."linkedEntityType" = 'PurchaseOrder' AND d."linkedEntityId" = OLD."id" AND d."documentType" = 'PURCHASE_ORDER') THEN
    RAISE EXCEPTION 'document sourced purchase order cannot be deleted';
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "PurchaseOrder_document_evidence_delete"
BEFORE DELETE ON "PurchaseOrder" FOR EACH ROW EXECUTE FUNCTION protect_document_sourced_order_delete();
