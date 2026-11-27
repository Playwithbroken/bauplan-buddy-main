-- CreateEnum
CREATE TYPE "QuotePipelineStatus" AS ENUM (
  'CALCULATION_IN_PROGRESS',
  'OFFER_SUBMITTED',
  'OFFER_UNDER_REVIEW',
  'CUSTOMER_QUESTION',
  'NEGOTIATION',
  'DECISION_PENDING',
  'VERBALLY_ACCEPTED',
  'ORDER_RECEIVED',
  'POSTPONED',
  'CANCELLED',
  'LOST'
);

-- CreateEnum
CREATE TYPE "QuoteCompetitionSituation" AS ENUM ('UNKNOWN', 'LOW', 'NORMAL', 'HIGH');

-- CreateEnum
CREATE TYPE "QuoteCapacityArea" AS ENUM ('CONSTRUCTION', 'WORKSHOP', 'ASSEMBLY');

-- CreateEnum
CREATE TYPE "QuotePipelineHistoryField" AS ENUM ('PIPELINE_STATUS', 'WIN_PROBABILITY');

-- CreateTable
CREATE TABLE "QuotePipelineForecast" (
  "id" TEXT NOT NULL,
  "quoteId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "pipelineStatus" "QuotePipelineStatus" NOT NULL,
  "winProbability" DECIMAL(65,30) NOT NULL,
  "expectedDecisionDate" TIMESTAMP(3),
  "lastCustomerContact" TIMESTAMP(3),
  "nextFollowUpDate" TIMESTAMP(3),
  "executionStart" TIMESTAMP(3),
  "executionEnd" TIMESTAMP(3),
  "responsibleEstimator" TEXT,
  "competitionSituation" "QuoteCompetitionSituation" NOT NULL DEFAULT 'UNKNOWN',
  "rejectionReason" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "QuotePipelineForecast_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuoteCapacityDemand" (
  "id" TEXT NOT NULL,
  "forecastId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "area" "QuoteCapacityArea" NOT NULL,
  "hours" DECIMAL(65,30) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "QuoteCapacityDemand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuotePipelineHistory" (
  "id" TEXT NOT NULL,
  "forecastId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "field" "QuotePipelineHistoryField" NOT NULL,
  "previousValue" TEXT,
  "nextValue" TEXT,
  "changedBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "QuotePipelineHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuotePipelineSettings" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "planningYear" INTEGER NOT NULL DEFAULT 2026,
  "targetUtilizationPercent" DECIMAL(65,30) NOT NULL DEFAULT 85,
  "constructionWeeklyHours" DECIMAL(65,30) NOT NULL DEFAULT 80,
  "workshopWeeklyHours" DECIMAL(65,30) NOT NULL DEFAULT 400,
  "assemblyWeeklyHours" DECIMAL(65,30) NOT NULL DEFAULT 200,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "QuotePipelineSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QuotePipelineForecast_quoteId_key"
ON "QuotePipelineForecast"("quoteId");

-- CreateIndex
CREATE UNIQUE INDEX "QuotePipelineForecast_organizationId_quoteId_key"
ON "QuotePipelineForecast"("organizationId", "quoteId");

-- CreateIndex
CREATE INDEX "QuotePipelineForecast_organizationId_pipelineStatus_idx"
ON "QuotePipelineForecast"("organizationId", "pipelineStatus");

-- CreateIndex
CREATE INDEX "QuotePipelineForecast_organizationId_nextFollowUpDate_idx"
ON "QuotePipelineForecast"("organizationId", "nextFollowUpDate");

-- CreateIndex
CREATE UNIQUE INDEX "QuoteCapacityDemand_forecastId_area_key"
ON "QuoteCapacityDemand"("forecastId", "area");

-- CreateIndex
CREATE INDEX "QuoteCapacityDemand_organizationId_area_idx"
ON "QuoteCapacityDemand"("organizationId", "area");

-- CreateIndex
CREATE INDEX "QuotePipelineHistory_organizationId_createdAt_idx"
ON "QuotePipelineHistory"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "QuotePipelineHistory_forecastId_createdAt_idx"
ON "QuotePipelineHistory"("forecastId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "QuotePipelineSettings_organizationId_key"
ON "QuotePipelineSettings"("organizationId");

-- AddForeignKey
ALTER TABLE "QuotePipelineForecast"
ADD CONSTRAINT "QuotePipelineForecast_quoteId_fkey"
FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotePipelineForecast"
ADD CONSTRAINT "QuotePipelineForecast_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteCapacityDemand"
ADD CONSTRAINT "QuoteCapacityDemand_forecastId_fkey"
FOREIGN KEY ("forecastId") REFERENCES "QuotePipelineForecast"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteCapacityDemand"
ADD CONSTRAINT "QuoteCapacityDemand_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotePipelineHistory"
ADD CONSTRAINT "QuotePipelineHistory_forecastId_fkey"
FOREIGN KEY ("forecastId") REFERENCES "QuotePipelineForecast"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotePipelineHistory"
ADD CONSTRAINT "QuotePipelineHistory_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuotePipelineSettings"
ADD CONSTRAINT "QuotePipelineSettings_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
