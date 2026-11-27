BEGIN;

ALTER TABLE "QuotePresenceLease" DROP CONSTRAINT "QuotePresenceLease_check";

ALTER TABLE "QuotePresenceLease" ADD CONSTRAINT "QuotePresenceLease_check" CHECK (
  "activeField" IS NULL OR (
    "mode" = 'editing' AND (
      "activeField" IN ('reference', 'positions', 'conditions') OR (
        "activeField" LIKE 'position:%'
        AND length(substr("activeField", 10)) BETWEEN 1 AND 100
        AND btrim(substr("activeField", 10)) <> ''
        AND substr("activeField", 10) !~ '[[:cntrl:]]'
      )
    )
  )
);

COMMIT;
