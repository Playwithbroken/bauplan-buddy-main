BEGIN;

CREATE OR REPLACE FUNCTION protect_customer_order_billing_invoice() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  order_row "CustomerOrderConfirmation"%ROWTYPE;
  invoice_row "Invoice"%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'customer_order_billing_invoice_immutable' USING ERRCODE = '23514';
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD."billingType" <> 'FINAL' OR
      (to_jsonb(NEW) - ARRAY['deductedAdvanceNet','deductedAdvanceTax','deductedAdvanceTotal']) IS DISTINCT FROM
      (to_jsonb(OLD) - ARRAY['deductedAdvanceNet','deductedAdvanceTax','deductedAdvanceTotal']) THEN
      RAISE EXCEPTION 'customer_order_billing_invoice_immutable' USING ERRCODE = '23514';
    END IF;
    SELECT * INTO invoice_row FROM "Invoice" WHERE "organizationId" = OLD."organizationId" AND "id" = OLD."invoiceId" FOR UPDATE;
    SELECT * INTO order_row FROM "CustomerOrderConfirmation" WHERE "organizationId" = OLD."organizationId" AND "id" = OLD."orderConfirmationId" FOR UPDATE;
    IF invoice_row."status" IS DISTINCT FROM 'DRAFT' OR order_row."status" IS DISTINCT FROM 'INVOICED' OR order_row."invoiceId" IS DISTINCT FROM OLD."invoiceId"
      OR EXISTS (SELECT 1 FROM "InvoiceRelease" WHERE "organizationId" = OLD."organizationId" AND "invoiceId" = OLD."invoiceId")
      OR EXISTS (SELECT 1 FROM "InvoiceDispatch" WHERE "organizationId" = OLD."organizationId" AND "invoiceId" = OLD."invoiceId")
      OR EXISTS (SELECT 1 FROM "InvoicePayment" WHERE "organizationId" = OLD."organizationId" AND "invoiceId" = OLD."invoiceId")
      OR invoice_row."subtotalAmount" + NEW."deductedAdvanceNet" IS DISTINCT FROM (order_row.snapshot->>'subtotalAmount')::numeric
      OR invoice_row."taxAmount" + NEW."deductedAdvanceTax" IS DISTINCT FROM (order_row.snapshot->>'taxAmount')::numeric
      OR invoice_row."totalAmount" + NEW."deductedAdvanceTotal" IS DISTINCT FROM (order_row.snapshot->>'totalAmount')::numeric THEN
      RAISE EXCEPTION 'customer_order_billing_draft_recalculation_invalid' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  SELECT * INTO order_row FROM "CustomerOrderConfirmation"
  WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."orderConfirmationId" FOR UPDATE;
  IF NOT FOUND OR order_row."status" <> 'CONFIRMED' OR order_row."customerId" IS DISTINCT FROM NEW."customerId" THEN
    RAISE EXCEPTION 'customer_order_billing_order_invalid' USING ERRCODE = '23514';
  END IF;
  IF EXISTS (SELECT 1 FROM "CustomerOrderBillingInvoice" WHERE "organizationId" = NEW."organizationId"
      AND "orderConfirmationId" = NEW."orderConfirmationId" AND "billingType" = 'FINAL') THEN
    RAISE EXCEPTION 'customer_order_billing_already_finalized' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

COMMIT;
