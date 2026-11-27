BEGIN;
-- Extend the existing settlement guards without changing archived transfers.
CREATE OR REPLACE FUNCTION order_advance_transfer_guard() RETURNS trigger LANGUAGE plpgsql AS $$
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
  IF received < 0 OR received >= source."totalAmount" OR received + NEW."grossAmount" <> source."totalAmount" THEN RAISE EXCEPTION 'order_advance_transfer_amount_invalid'; END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION order_advance_target_guard() RETURNS trigger LANGUAGE plpgsql AS $$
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
        WHERE item."invoiceId"=NEW.id AND item.metadata->>'isAdvanceDeduction'='true' AND entry->>'invoiceId'=transfer."sourceInvoiceId";
      IF proof IS NULL AND received=0 THEN
        SELECT jsonb_build_object('grossAmount','0.00','receiptIds','[]'::jsonb) INTO proof
          FROM "InvoiceItem" item CROSS JOIN LATERAL jsonb_array_elements(item.metadata->'advancePaymentBasis'->'unpaidAdvances') entry
          WHERE item."invoiceId"=NEW.id AND item.metadata->>'isAdvanceDeduction'='true' AND entry->>'invoiceId'=transfer."sourceInvoiceId"
            AND (entry->>'grossAmount')::numeric=transfer."grossAmount"
            AND (entry->>'netAmount')::numeric=transfer."netAmount" AND (entry->>'taxAmount')::numeric=transfer."taxAmount";
      END IF;
      SELECT COALESCE(jsonb_agg(p.id ORDER BY p.id),'[]'::jsonb) INTO receipt_ids FROM "InvoicePayment" p WHERE p."organizationId"=transfer."organizationId" AND p."invoiceId"=transfer."sourceInvoiceId"
        AND p.kind='RECEIPT' AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" r WHERE r."reversalOfId"=p.id);
      IF proof IS NULL OR (proof->>'grossAmount')::numeric <> received OR proof->'receiptIds' IS DISTINCT FROM receipt_ids THEN
        RAISE EXCEPTION 'order_advance_transfer_evidence_changed';
      END IF;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;

COMMIT;
