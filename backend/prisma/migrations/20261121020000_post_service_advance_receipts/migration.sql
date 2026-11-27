BEGIN;

-- Keep the receipt on its original invoice. Once the final invoice is issued,
-- corrections must reconcile the full chain, even for a fully settled source
-- without a remaining OrderAdvanceTransfer.
CREATE FUNCTION issued_final_using_late_advance(company_id TEXT, source_id TEXT)
RETURNS BOOLEAN LANGUAGE SQL STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM "CustomerOrderBillingInvoice" source
    JOIN "CustomerOrderBillingInvoice" final ON final."organizationId"=source."organizationId"
      AND final."orderConfirmationId"=source."orderConfirmationId" AND final."billingType"='FINAL'
    JOIN "Invoice" target ON target."organizationId"=final."organizationId" AND target.id=final."invoiceId"
    JOIN "InvoiceItem" item ON item."invoiceId"=target.id
    WHERE source."organizationId"=company_id AND source."invoiceId"=source_id AND source."billingType"='ADVANCE'
      AND target.status IN ('RELEASED','SENT','OVERDUE','PAID')
      AND item.metadata->>'isAdvanceDeduction'='true'
      AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(item.metadata->'advancePaymentBasis'->'advances') entry
        WHERE entry->>'invoiceId'=source_id AND entry ? 'afterService'
      )
  );
$$;

CREATE FUNCTION order_advance_late_receipt_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.kind='REVERSAL' THEN
    PERFORM 1 FROM "Invoice" WHERE "organizationId"=NEW."organizationId" AND id=NEW."invoiceId" FOR UPDATE;
    IF issued_final_using_late_advance(NEW."organizationId",NEW."invoiceId") THEN
      RAISE EXCEPTION 'order_advance_late_receipt_locked';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "InvoicePayment_late_advance_guard" BEFORE INSERT ON "InvoicePayment"
  FOR EACH ROW EXECUTE FUNCTION order_advance_late_receipt_guard();

CREATE FUNCTION order_advance_late_status_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status='CANCELLED' AND OLD.status IN ('RELEASED','SENT','OVERDUE','PAID')
    AND (issued_final_using_late_advance(OLD."organizationId",OLD.id) OR EXISTS (
      SELECT 1 FROM "InvoiceItem" item
      CROSS JOIN LATERAL jsonb_array_elements(item.metadata->'advancePaymentBasis'->'advances') entry
      WHERE item."invoiceId"=OLD.id AND item.metadata->>'isAdvanceDeduction'='true' AND entry ? 'afterService'
    )) THEN
    RAISE EXCEPTION 'order_advance_late_receipt_locked';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER "Invoice_late_advance_status_guard" BEFORE UPDATE OF status ON "Invoice"
  FOR EACH ROW EXECUTE FUNCTION order_advance_late_status_guard();

COMMIT;
