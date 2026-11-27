CREATE TYPE "DocumentInboxSource" AS ENUM ('UPLOAD', 'EMAIL', 'API');
CREATE TYPE "DocumentInboxStatus" AS ENUM ('RECEIVED', 'PROCESSING', 'REVIEW_REQUIRED', 'LINKED', 'REJECTED');

CREATE TABLE "DocumentInboxItem" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "source" "DocumentInboxSource" NOT NULL DEFAULT 'UPLOAD',
  "status" "DocumentInboxStatus" NOT NULL DEFAULT 'RECEIVED',
  "fileName" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "byteSize" INTEGER NOT NULL,
  "sha256" TEXT NOT NULL,
  "content" BYTEA NOT NULL,
  "senderEmail" TEXT,
  "emailSubject" TEXT,
  "documentType" TEXT,
  "extraction" JSONB,
  "extractionScore" DECIMAL(6,5),
  "linkedEntityType" TEXT,
  "linkedEntityId" TEXT,
  "createdBy" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DocumentInboxItem_content_size_check" CHECK (octet_length("content") BETWEEN 1 AND 20971520),
  CONSTRAINT "DocumentInboxItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DocumentInboxItem_organizationId_sha256_key" ON "DocumentInboxItem"("organizationId", "sha256");
CREATE INDEX "DocumentInboxItem_organizationId_status_receivedAt_idx" ON "DocumentInboxItem"("organizationId", "status", "receivedAt");
CREATE INDEX "DocumentInboxItem_organizationId_linkedEntityType_linkedEntityId_idx" ON "DocumentInboxItem"("organizationId", "linkedEntityType", "linkedEntityId");

ALTER TABLE "DocumentInboxItem"
ADD CONSTRAINT "DocumentInboxItem_organizationId_fkey"
FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE FUNCTION "protect_document_inbox_original"() RETURNS trigger AS $$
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
    OR NEW."createdBy" IS DISTINCT FROM OLD."createdBy"
    OR NEW."receivedAt" IS DISTINCT FROM OLD."receivedAt" THEN
    RAISE EXCEPTION 'document inbox original is immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "DocumentInboxItem_original_immutable"
BEFORE UPDATE ON "DocumentInboxItem"
FOR EACH ROW EXECUTE FUNCTION "protect_document_inbox_original"();
