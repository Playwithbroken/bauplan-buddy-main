BEGIN;
CREATE TABLE "OrderAdvanceTransfer" (
  "organizationId" TEXT NOT NULL,
  "sourceInvoiceId" TEXT NOT NULL,
  "finalInvoiceId" TEXT NOT NULL,
  "netAmount" NUMERIC(18,2) NOT NULL CHECK ("netAmount" >= 0),
  "taxAmount" NUMERIC(18,2) NOT NULL CHECK ("taxAmount" >= 0),
  "grossAmount" NUMERIC(18,2) NOT NULL CHECK ("grossAmount" > 0 AND "grossAmount" = "netAmount" + "taxAmount"),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("organizationId", "sourceInvoiceId"),
  FOREIGN KEY ("organizationId", "sourceInvoiceId") REFERENCES "Invoice" ("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY ("organizationId", "finalInvoiceId") REFERENCES "Invoice" ("organizationId", "id") ON DELETE RESTRICT ON UPDATE RESTRICT,
  CHECK ("sourceInvoiceId" <> "finalInvoiceId")
);
CREATE INDEX "OrderAdvanceTransfer_organizationId_finalInvoiceId_idx" ON "OrderAdvanceTransfer" ("organizationId", "finalInvoiceId");

CREATE FUNCTION order_advance_transfer_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE source "Invoice"%ROWTYPE; target "Invoice"%ROWTYPE; received NUMERIC;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT * INTO target FROM "Invoice" WHERE "organizationId" = OLD."organizationId" AND id = OLD."finalInvoiceId" FOR UPDATE;
    IF target.status <> 'DRAFT' THEN RAISE EXCEPTION 'order_advance_transfer_locked'; END IF;
    RETURN OLD;
  END IF;
  IF TG_OP = 'UPDATE' AND ROW(NEW."organizationId",NEW."sourceInvoiceId",NEW."finalInvoiceId",NEW."createdAt") IS DISTINCT FROM ROW(OLD."organizationId",OLD."sourceInvoiceId",OLD."finalInvoiceId",OLD."createdAt") THEN
    RAISE EXCEPTION 'order_advance_transfer_identity_locked';
  END IF;
  SELECT * INTO target FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND id = NEW."finalInvoiceId" FOR UPDATE;
  SELECT * INTO source FROM "Invoice" WHERE "organizationId" = NEW."organizationId" AND id = NEW."sourceInvoiceId" FOR UPDATE;
  IF target.status <> 'DRAFT' OR source.status NOT IN ('SENT','OVERDUE') OR source.currency <> 'EUR' OR source.currency <> target.currency
    OR source."customerId" <> target."customerId" OR source."projectId" <> target."projectId" OR source."taxTreatment" <> target."taxTreatment"
    OR EXISTS (SELECT 1 FROM "InvoiceDispatch" WHERE "organizationId"=target."organizationId" AND "invoiceId"=target.id)
    OR EXISTS (SELECT 1 FROM "InvoiceRelease" WHERE "organizationId"=target."organizationId" AND "invoiceId"=target.id)
    OR EXISTS (SELECT 1 FROM "InvoiceCancellationBooking" WHERE "organizationId"=source."organizationId" AND "invoiceId"=source.id)
    OR EXISTS (SELECT 1 FROM "InvoicePartialCancellationBooking" WHERE "organizationId"=source."organizationId" AND "invoiceId"=source.id)
    OR NOT EXISTS (SELECT 1 FROM "CustomerOrderBillingInvoice" a JOIN "CustomerOrderBillingInvoice" f ON a."organizationId"=f."organizationId" AND a."orderConfirmationId"=f."orderConfirmationId"
      WHERE a."organizationId"=NEW."organizationId" AND a."invoiceId"=source.id AND a."billingType"='ADVANCE' AND f."invoiceId"=target.id AND f."billingType"='FINAL') THEN
    RAISE EXCEPTION 'order_advance_transfer_source_invalid';
  END IF;
  SELECT COALESCE(SUM(CASE WHEN kind='RECEIPT' THEN amount ELSE -amount END),0) INTO received FROM "InvoicePayment" WHERE "organizationId"=source."organizationId" AND "invoiceId"=source.id;
  IF received <= 0 OR received >= source."totalAmount" OR received + NEW."grossAmount" <> source."totalAmount" THEN RAISE EXCEPTION 'order_advance_transfer_amount_invalid'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "OrderAdvanceTransfer_guard" BEFORE INSERT OR UPDATE OR DELETE ON "OrderAdvanceTransfer" FOR EACH ROW EXECUTE FUNCTION order_advance_transfer_guard();

CREATE FUNCTION order_advance_transferred_payment_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM "Invoice" WHERE "organizationId"=NEW."organizationId" AND id=NEW."invoiceId" FOR UPDATE;
  IF EXISTS (SELECT 1 FROM "OrderAdvanceTransfer" transfer JOIN "Invoice" target ON target."organizationId"=transfer."organizationId" AND target.id=transfer."finalInvoiceId"
    WHERE transfer."organizationId"=NEW."organizationId" AND transfer."sourceInvoiceId"=NEW."invoiceId" AND target.status IN ('RELEASED','SENT','OVERDUE','PAID')) THEN
    RAISE EXCEPTION 'order_advance_payment_transferred';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "InvoicePayment_transfer_guard" BEFORE INSERT ON "InvoicePayment" FOR EACH ROW EXECUTE FUNCTION order_advance_transferred_payment_guard();

CREATE FUNCTION order_advance_source_header_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "OrderAdvanceTransfer" transfer JOIN "Invoice" target ON target."organizationId"=transfer."organizationId" AND target.id=transfer."finalInvoiceId"
    WHERE transfer."organizationId"=OLD."organizationId" AND transfer."sourceInvoiceId"=OLD.id AND target.status IN ('RELEASED','SENT','OVERDUE','PAID'))
    AND (NEW.status NOT IN ('SENT','OVERDUE') OR ROW(NEW."subtotalAmount",NEW."taxAmount",NEW."totalAmount",NEW.currency,NEW."taxTreatment") IS DISTINCT FROM ROW(OLD."subtotalAmount",OLD."taxAmount",OLD."totalAmount",OLD.currency,OLD."taxTreatment")) THEN
    RAISE EXCEPTION 'order_advance_source_transferred';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Invoice_advance_transfer_source_guard" BEFORE UPDATE ON "Invoice" FOR EACH ROW EXECUTE FUNCTION order_advance_source_header_guard();

CREATE FUNCTION order_advance_target_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE transfer RECORD; received NUMERIC; proof JSONB; receipt_ids JSONB;
BEGIN
  IF NEW.status='CANCELLED' AND OLD.status <> 'DRAFT' AND EXISTS (SELECT 1 FROM "OrderAdvanceTransfer" WHERE "organizationId"=NEW."organizationId" AND "finalInvoiceId"=NEW.id) THEN
    RAISE EXCEPTION 'order_advance_transfer_cancellation_requires_settlement';
  END IF;
  IF NEW.status IN ('RELEASED','SENT','OVERDUE','PAID') THEN
    FOR transfer IN SELECT * FROM "OrderAdvanceTransfer" WHERE "organizationId"=NEW."organizationId" AND "finalInvoiceId"=NEW.id ORDER BY "sourceInvoiceId" LOOP
      PERFORM 1 FROM "Invoice" WHERE "organizationId"=transfer."organizationId" AND id=transfer."sourceInvoiceId" FOR UPDATE;
      SELECT COALESCE(SUM(CASE WHEN kind='RECEIPT' THEN amount ELSE -amount END),0) INTO received FROM "InvoicePayment" WHERE "organizationId"=transfer."organizationId" AND "invoiceId"=transfer."sourceInvoiceId";
      IF NOT EXISTS (SELECT 1 FROM "Invoice" WHERE "organizationId"=transfer."organizationId" AND id=transfer."sourceInvoiceId" AND status IN ('SENT','OVERDUE') AND "totalAmount"=received+transfer."grossAmount") THEN
        RAISE EXCEPTION 'order_advance_transfer_source_changed';
      END IF;
      SELECT entry INTO proof FROM "InvoiceItem" item CROSS JOIN LATERAL jsonb_array_elements(item.metadata->'advancePaymentBasis'->'advances') entry
        WHERE item."invoiceId"=NEW.id AND entry->>'invoiceId'=transfer."sourceInvoiceId";
      SELECT COALESCE(jsonb_agg(p.id ORDER BY p.id),'[]'::jsonb) INTO receipt_ids FROM "InvoicePayment" p WHERE p."organizationId"=transfer."organizationId" AND p."invoiceId"=transfer."sourceInvoiceId"
        AND p.kind='RECEIPT' AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId"=p.id);
      IF proof IS NULL OR (proof->>'grossAmount')::numeric <> received OR proof->'receiptIds' IS DISTINCT FROM receipt_ids THEN
        RAISE EXCEPTION 'order_advance_transfer_evidence_changed';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "Invoice_advance_transfer_target_guard" BEFORE UPDATE ON "Invoice" FOR EACH ROW EXECUTE FUNCTION order_advance_target_guard();
COMMIT;
