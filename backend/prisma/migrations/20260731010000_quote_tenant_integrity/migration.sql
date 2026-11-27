-- Quote numbers belong to an organization. Keep deployment fail-closed if
-- previously imported data already violates that ownership rule.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Quote"
    GROUP BY "organizationId", "number"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Quote tenant-integrity migration blocked: duplicate organizationId/number assignments exist';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "QuotePipelineForecast" AS forecast
    INNER JOIN "Quote" AS quote ON quote."id" = forecast."quoteId"
    WHERE quote."organizationId" <> forecast."organizationId"
  ) THEN
    RAISE EXCEPTION
      'Quote tenant-integrity migration blocked: forecast and quote organizations differ';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "QuoteCapacityDemand" AS demand
    INNER JOIN "QuotePipelineForecast" AS forecast
      ON forecast."id" = demand."forecastId"
    WHERE forecast."organizationId" <> demand."organizationId"
  ) THEN
    RAISE EXCEPTION
      'Quote tenant-integrity migration blocked: capacity and forecast organizations differ';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM "QuotePipelineHistory" AS history
    INNER JOIN "QuotePipelineForecast" AS forecast
      ON forecast."id" = history."forecastId"
    WHERE forecast."organizationId" <> history."organizationId"
  ) THEN
    RAISE EXCEPTION
      'Quote tenant-integrity migration blocked: history and forecast organizations differ';
  END IF;
END
$$;

ALTER TABLE "QuotePipelineForecast"
DROP CONSTRAINT "QuotePipelineForecast_quoteId_fkey";

ALTER TABLE "QuoteCapacityDemand"
DROP CONSTRAINT "QuoteCapacityDemand_forecastId_fkey";

ALTER TABLE "QuotePipelineHistory"
DROP CONSTRAINT "QuotePipelineHistory_forecastId_fkey";

DROP INDEX "Quote_number_key";

CREATE UNIQUE INDEX "Quote_organizationId_number_key"
ON "Quote"("organizationId", "number");

CREATE UNIQUE INDEX "Quote_organizationId_id_key"
ON "Quote"("organizationId", "id");

CREATE UNIQUE INDEX "QuotePipelineForecast_organizationId_id_key"
ON "QuotePipelineForecast"("organizationId", "id");

CREATE INDEX "event_outbox_status_idx"
ON "event_outbox"("status", "updatedAt");

ALTER TABLE "QuotePipelineForecast"
ADD CONSTRAINT "QuotePipelineForecast_organizationId_quoteId_fkey"
FOREIGN KEY ("organizationId", "quoteId")
REFERENCES "Quote"("organizationId", "id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuoteCapacityDemand"
ADD CONSTRAINT "QuoteCapacityDemand_organizationId_forecastId_fkey"
FOREIGN KEY ("organizationId", "forecastId")
REFERENCES "QuotePipelineForecast"("organizationId", "id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuotePipelineHistory"
ADD CONSTRAINT "QuotePipelineHistory_organizationId_forecastId_fkey"
FOREIGN KEY ("organizationId", "forecastId")
REFERENCES "QuotePipelineForecast"("organizationId", "id")
ON DELETE CASCADE ON UPDATE CASCADE;
