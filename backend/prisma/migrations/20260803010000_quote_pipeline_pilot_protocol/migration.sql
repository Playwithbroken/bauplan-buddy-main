CREATE TYPE "QuotePipelinePilotDecision" AS ENUM ('GO', 'OBSERVE', 'NO_GO');

CREATE TYPE "QuotePipelinePilotAssessmentStatus" AS ENUM (
  'INSUFFICIENT_DATA',
  'GO',
  'OBSERVE',
  'NO_GO'
);

CREATE TYPE "QuotePipelinePilotRolloutAction" AS ENUM ('ACTIVATED', 'REVOKED');

CREATE TYPE "QuotePipelinePilotRolloutReason" AS ENUM (
  'EXPLICIT_ACTIVATION',
  'EXPLICIT_REVOCATION',
  'PERIOD_CHANGED',
  'DECISION_RECORDED'
);

CREATE TABLE "QuotePipelinePilotProtocol" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "periodStart" TIMESTAMP(3),
  "periodEnd" TIMESTAMP(3),
  "periodRevision" INTEGER NOT NULL DEFAULT 0,
  "importedAt" TIMESTAMP(3),
  "importedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "QuotePipelinePilotProtocol_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "QuotePipelinePilotDecisionRecord" (
  "id" TEXT NOT NULL,
  "protocolId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "protocolRevision" INTEGER NOT NULL,
  "periodRevision" INTEGER NOT NULL,
  "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "decidedBy" TEXT NOT NULL,
  "decidedByUserId" TEXT,
  "decision" "QuotePipelinePilotDecision" NOT NULL,
  "assessedStatus" "QuotePipelinePilotAssessmentStatus" NOT NULL,
  "reasons" JSONB NOT NULL,
  "loadAttempts" INTEGER NOT NULL,
  "writeAttempts" INTEGER NOT NULL,
  CONSTRAINT "QuotePipelinePilotDecisionRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "QuotePipelinePilotImportReceipt" (
  "id" TEXT NOT NULL,
  "protocolId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "sourceHash" TEXT NOT NULL,
  "hashAlgorithm" TEXT NOT NULL DEFAULT 'sha256',
  "canonicalization" TEXT NOT NULL DEFAULT 'bauplan-pilot-protocol-source-v1',
  "sourceSchemaVersion" INTEGER NOT NULL,
  "sourceRevision" INTEGER NOT NULL,
  "sourcePeriodRevision" INTEGER NOT NULL,
  "sourceDecisionCount" INTEGER NOT NULL,
  "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "importedByUserId" TEXT,
  CONSTRAINT "QuotePipelinePilotImportReceipt_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "QuotePipelinePilotImportReceipt_sourceHash_check"
    CHECK ("sourceHash" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "QuotePipelinePilotImportReceipt_hashAlgorithm_check"
    CHECK ("hashAlgorithm" = 'sha256'),
  CONSTRAINT "QuotePipelinePilotImportReceipt_canonicalization_check"
    CHECK ("canonicalization" = 'bauplan-pilot-protocol-source-v1'),
  CONSTRAINT "QuotePipelinePilotImportReceipt_sourceVersions_check"
    CHECK (
      "sourceSchemaVersion" = 1
      AND "sourceRevision" > 0
      AND "sourcePeriodRevision" > 0
      AND "sourceDecisionCount" BETWEEN 0 AND 50
    )
);

CREATE TABLE "QuotePipelinePilotRolloutEvent" (
  "id" TEXT NOT NULL,
  "protocolId" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "protocolRevision" INTEGER NOT NULL,
  "action" "QuotePipelinePilotRolloutAction" NOT NULL,
  "reason" "QuotePipelinePilotRolloutReason" NOT NULL,
  "boundDecisionVersion" INTEGER,
  "boundPeriodRevision" INTEGER,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actorUserId" TEXT,
  CONSTRAINT "QuotePipelinePilotRolloutEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "QuotePipelinePilotRolloutEvent_versions_check"
    CHECK (
      "version" > 0
      AND "protocolRevision" > 0
      AND ("boundDecisionVersion" IS NULL OR "boundDecisionVersion" > 0)
      AND ("boundPeriodRevision" IS NULL OR "boundPeriodRevision" > 0)
    )
);

CREATE UNIQUE INDEX "QuotePipelinePilotProtocol_organizationId_key"
ON "QuotePipelinePilotProtocol"("organizationId");

CREATE UNIQUE INDEX "QuotePipelinePilotProtocol_organizationId_id_key"
ON "QuotePipelinePilotProtocol"("organizationId", "id");

CREATE UNIQUE INDEX "QuotePipelinePilotDecisionRecord_protocolId_version_key"
ON "QuotePipelinePilotDecisionRecord"("protocolId", "version");

CREATE INDEX "QuotePipelinePilotDecisionRecord_organizationId_decidedAt_idx"
ON "QuotePipelinePilotDecisionRecord"("organizationId", "decidedAt");

CREATE UNIQUE INDEX "QuotePipelinePilotImportReceipt_protocolId_key"
ON "QuotePipelinePilotImportReceipt"("protocolId");

CREATE UNIQUE INDEX "QuotePipelinePilotImportReceipt_organizationId_key"
ON "QuotePipelinePilotImportReceipt"("organizationId");

CREATE UNIQUE INDEX "QuotePipelinePilotImportReceipt_organizationId_protocolId_key"
ON "QuotePipelinePilotImportReceipt"("organizationId", "protocolId");

CREATE INDEX "QuotePipelinePilotImportReceipt_organizationId_importedAt_idx"
ON "QuotePipelinePilotImportReceipt"("organizationId", "importedAt");

CREATE UNIQUE INDEX "QuotePipelinePilotRolloutEvent_protocolId_version_key"
ON "QuotePipelinePilotRolloutEvent"("protocolId", "version");

CREATE INDEX "QuotePipelinePilotRolloutEvent_organizationId_occurredAt_idx"
ON "QuotePipelinePilotRolloutEvent"("organizationId", "occurredAt");

ALTER TABLE "QuotePipelinePilotProtocol"
ADD CONSTRAINT "QuotePipelinePilotProtocol_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuotePipelinePilotDecisionRecord"
ADD CONSTRAINT "QuotePipelinePilotDecisionRecord_organizationId_protocolId_fkey"
FOREIGN KEY ("organizationId", "protocolId")
REFERENCES "QuotePipelinePilotProtocol"("organizationId", "id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuotePipelinePilotDecisionRecord"
ADD CONSTRAINT "QuotePipelinePilotDecisionRecord_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuotePipelinePilotImportReceipt"
ADD CONSTRAINT "QuotePipelinePilotImportReceipt_organizationId_protocolId_fkey"
FOREIGN KEY ("organizationId", "protocolId")
REFERENCES "QuotePipelinePilotProtocol"("organizationId", "id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuotePipelinePilotImportReceipt"
ADD CONSTRAINT "QuotePipelinePilotImportReceipt_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuotePipelinePilotRolloutEvent"
ADD CONSTRAINT "QuotePipelinePilotRolloutEvent_organizationId_protocolId_fkey"
FOREIGN KEY ("organizationId", "protocolId")
REFERENCES "QuotePipelinePilotProtocol"("organizationId", "id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "QuotePipelinePilotRolloutEvent"
ADD CONSTRAINT "QuotePipelinePilotRolloutEvent_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
