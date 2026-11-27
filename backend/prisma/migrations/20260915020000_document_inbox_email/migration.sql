CREATE TYPE "DocumentInboxEmailStatus" AS ENUM ('PROCESSED', 'REJECTED', 'IGNORED');

CREATE TABLE "DocumentInboxEmail" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "messageId" TEXT NOT NULL,
  "senderEmail" TEXT,
  "subject" TEXT,
  "receivedAt" TIMESTAMP(3) NOT NULL,
  "status" "DocumentInboxEmailStatus" NOT NULL,
  "rawMime" BYTEA,
  "rawSha256" TEXT NOT NULL,
  "rawByteSize" INTEGER NOT NULL,
  "rejectionReason" TEXT,
  "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "DocumentInboxEmail_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "DocumentInboxItem" ADD COLUMN "emailId" TEXT;
ALTER TABLE "DocumentInboxItem" ADD COLUMN "emailAttachmentId" TEXT;

CREATE UNIQUE INDEX "DocumentInboxEmail_organizationId_id_key" ON "DocumentInboxEmail"("organizationId", "id");
CREATE UNIQUE INDEX "DocumentInboxEmail_organizationId_messageId_key" ON "DocumentInboxEmail"("organizationId", "messageId");
CREATE UNIQUE INDEX "DocumentInboxEmail_organizationId_rawSha256_key" ON "DocumentInboxEmail"("organizationId", "rawSha256");
CREATE INDEX "DocumentInboxEmail_organizationId_status_receivedAt_idx" ON "DocumentInboxEmail"("organizationId", "status", "receivedAt");
CREATE UNIQUE INDEX "DocumentInboxItem_organizationId_emailId_emailAttachmentId_key" ON "DocumentInboxItem"("organizationId", "emailId", "emailAttachmentId");

ALTER TABLE "DocumentInboxEmail" ADD CONSTRAINT "DocumentInboxEmail_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DocumentInboxItem" ADD CONSTRAINT "DocumentInboxItem_organizationId_emailId_fkey"
  FOREIGN KEY ("organizationId", "emailId") REFERENCES "DocumentInboxEmail"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "DocumentInboxEmail" ADD CONSTRAINT "DocumentInboxEmail_evidence_check" CHECK (
  "rawByteSize" > 0 AND "rawByteSize" <= 52428800
  AND (("status" = 'REJECTED' AND "rawMime" IS NULL AND "rejectionReason" IS NOT NULL)
    OR ("status" IN ('PROCESSED', 'IGNORED') AND "rawMime" IS NOT NULL AND "rejectionReason" IS NULL))
);

CREATE FUNCTION "prevent_document_inbox_email_mutation"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'document inbox email evidence is immutable';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "DocumentInboxEmail_immutable"
BEFORE UPDATE OR DELETE ON "DocumentInboxEmail"
FOR EACH ROW EXECUTE FUNCTION "prevent_document_inbox_email_mutation"();

CREATE OR REPLACE FUNCTION "protect_document_inbox_original"() RETURNS trigger AS $$
BEGIN
  IF NEW."organizationId" IS DISTINCT FROM OLD."organizationId"
    OR NEW."source" IS DISTINCT FROM OLD."source"
    OR NEW."fileName" IS DISTINCT FROM OLD."fileName"
    OR NEW."mimeType" IS DISTINCT FROM OLD."mimeType"
    OR NEW."byteSize" IS DISTINCT FROM OLD."byteSize"
    OR NEW."sha256" IS DISTINCT FROM OLD."sha256"
    OR NEW."content" IS DISTINCT FROM OLD."content"
    OR NEW."senderEmail" IS DISTINCT FROM OLD."senderEmail"
    OR NEW."emailSubject" IS DISTINCT FROM OLD."emailSubject"
    OR NEW."emailId" IS DISTINCT FROM OLD."emailId"
    OR NEW."emailAttachmentId" IS DISTINCT FROM OLD."emailAttachmentId"
    OR NEW."createdBy" IS DISTINCT FROM OLD."createdBy"
    OR NEW."receivedAt" IS DISTINCT FROM OLD."receivedAt" THEN
    RAISE EXCEPTION 'document inbox original is immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
