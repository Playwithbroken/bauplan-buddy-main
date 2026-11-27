-- Additive metadata only. Existing presence clients keep activeField NULL.
ALTER TABLE "InvoicePresenceLease" ADD COLUMN "activeField" TEXT;
ALTER TABLE "InvoicePresenceLease" ADD CONSTRAINT "InvoicePresenceLease_activeField_check"
  CHECK ("activeField" IS NULL OR (
    "mode" = 'editing' AND "activeField" IN
      ('service', 'buyer_reference', 'payment', 'electronic_addresses', 'seller_contact')
  ));
