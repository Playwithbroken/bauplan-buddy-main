-- Creation-only policy: existing invoices, accepted ABs and worksheet conversions
-- keep NULL, their original amounts and their existing commercial policy.
ALTER TABLE "Invoice" ADD COLUMN "calculationSnapshot" JSONB;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_calculation_v1_shape" CHECK (
  "calculationSnapshot" IS NULL OR (
    jsonb_typeof("calculationSnapshot") = 'object'
    AND "calculationSnapshot"->>'policy' = 'LINE_NET_VAT_GROUP_HALF_UP_V1'
    AND "calculationSnapshot"->>'currency' = 'EUR' AND currency = 'EUR'
    AND jsonb_typeof("calculationSnapshot"->'lines') = 'array'
    AND jsonb_array_length("calculationSnapshot"->'lines') BETWEEN 1 AND 500
    AND jsonb_typeof("calculationSnapshot"->'taxBreakdown') = 'array'
    AND "calculationSnapshot" ?& ARRAY['policy','currency','lines','taxBreakdown','subtotalAmount','taxAmount','totalAmount']
  ) IS TRUE
);

CREATE FUNCTION protect_invoice_calculation_v1() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."calculationSnapshot" IS NOT NULL THEN
      RAISE EXCEPTION 'invoice_calculation_immutable' USING ERRCODE = '23514';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW."calculationSnapshot" IS DISTINCT FROM OLD."calculationSnapshot"
    OR (OLD."calculationSnapshot" IS NOT NULL AND
      (to_jsonb(NEW) - 'status' - 'updatedAt') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updatedAt')) THEN
    RAISE EXCEPTION 'invoice_calculation_immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "Invoice_calculation_v1_update_guard" BEFORE UPDATE ON "Invoice"
  FOR EACH ROW EXECUTE FUNCTION protect_invoice_calculation_v1();
CREATE TRIGGER "Invoice_calculation_v1_delete_guard" BEFORE DELETE ON "Invoice"
  FOR EACH ROW EXECUTE FUNCTION protect_invoice_calculation_v1();

CREATE FUNCTION protect_invoice_calculation_v1_item() RETURNS trigger AS $$
DECLARE snapshot JSONB;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    SELECT "calculationSnapshot" INTO snapshot FROM "Invoice" WHERE id = OLD."invoiceId" FOR KEY SHARE;
    IF snapshot IS NOT NULL THEN
      RAISE EXCEPTION 'invoice_calculation_items_immutable' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    SELECT "calculationSnapshot" INTO snapshot FROM "Invoice" WHERE id = NEW."invoiceId" FOR KEY SHARE;
    -- Preassigned IDs allow the initial nested insert, not later extra positions.
    IF snapshot IS NOT NULL AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(snapshot->'lines') line
      WHERE line->>'itemId' = NEW.id AND (line->>'quantity')::numeric = NEW.quantity
        AND (line->>'unitPrice')::numeric = NEW."unitPrice" AND (line->>'taxRate')::numeric = NEW."taxRate") THEN
      RAISE EXCEPTION 'invoice_calculation_item_not_in_snapshot' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "InvoiceItem_calculation_v1_guard" BEFORE INSERT OR UPDATE OR DELETE ON "InvoiceItem"
  FOR EACH ROW EXECUTE FUNCTION protect_invoice_calculation_v1_item();

-- Deferred until nested positions exist. Also protects direct SQL/imports from
-- a partial snapshot or inconsistent header, line and VAT-group amounts.
CREATE FUNCTION validate_invoice_calculation_v1() RETURNS trigger AS $$
DECLARE snapshot JSONB; net NUMERIC; tax NUMERIC; breakdown JSONB;
BEGIN
  snapshot := NEW."calculationSnapshot";
  IF snapshot IS NULL THEN RETURN NEW; END IF;
  IF jsonb_array_length(snapshot->'lines') <> (SELECT count(*) FROM "InvoiceItem" WHERE "invoiceId" = NEW.id)
    OR EXISTS (SELECT 1 FROM jsonb_array_elements(snapshot->'lines') line
      LEFT JOIN "InvoiceItem" item ON item.id = line->>'itemId' AND item."invoiceId" = NEW.id
      WHERE item.id IS NULL OR item.quantity <= 0 OR item.quantity > 1000000000 OR round(item.quantity,8) <> item.quantity
        OR item."unitPrice" < 0 OR item."unitPrice" > 1000000000000 OR round(item."unitPrice",4) <> item."unitPrice"
        OR item."taxRate" < 0 OR item."taxRate" > 100 OR round(item."taxRate",2) <> item."taxRate"
        OR (line->>'quantity')::numeric IS DISTINCT FROM item.quantity
        OR (line->>'unitPrice')::numeric IS DISTINCT FROM item."unitPrice"
        OR (line->>'taxRate')::numeric IS DISTINCT FROM item."taxRate"
        OR (line->>'netAmount')::numeric IS DISTINCT FROM round(item.quantity * item."unitPrice",2))
    OR (SELECT count(DISTINCT line->>'itemId') FROM jsonb_array_elements(snapshot->'lines') line) <> jsonb_array_length(snapshot->'lines') THEN
    RAISE EXCEPTION 'invoice_calculation_lines_invalid' USING ERRCODE = '23514';
  END IF;
  SELECT sum(base), sum(round(base * rate / 100,2)), jsonb_agg(jsonb_build_object(
    'rate', rate::numeric(5,2)::text, 'taxableAmount', base::numeric(18,2)::text,
    'taxAmount', round(base * rate / 100,2)::numeric(18,2)::text) ORDER BY rate)
    INTO net, tax, breakdown FROM (
      SELECT "taxRate" AS rate, sum(round(quantity * "unitPrice",2)) AS base
        FROM "InvoiceItem" WHERE "invoiceId" = NEW.id GROUP BY "taxRate"
    ) groups;
  IF net IS NULL OR net + tax > 1000000000000
    OR NEW."subtotalAmount" <> net OR NEW."taxAmount" <> tax OR NEW."totalAmount" <> net + tax
    OR (snapshot->>'subtotalAmount')::numeric IS DISTINCT FROM net
    OR (snapshot->>'taxAmount')::numeric IS DISTINCT FROM tax
    OR (snapshot->>'totalAmount')::numeric IS DISTINCT FROM net + tax
    OR snapshot->'taxBreakdown' IS DISTINCT FROM breakdown THEN
    RAISE EXCEPTION 'invoice_calculation_totals_invalid' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE CONSTRAINT TRIGGER "Invoice_calculation_v1_complete" AFTER INSERT ON "Invoice"
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_invoice_calculation_v1();
