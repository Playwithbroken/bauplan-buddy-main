BEGIN;
CREATE TABLE "ProjectMaterialExperience" (
  "id" TEXT PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "quoteItemId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL CHECK ("fingerprint" ~ '^[a-f0-9]{64}$'),
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "reason" TEXT NOT NULL CHECK (char_length(btrim("reason")) BETWEEN 5 AND 500),
  "approvedBy" TEXT NOT NULL,
  "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  CONSTRAINT "ProjectMaterialExperience_project_fkey" FOREIGN KEY ("organizationId", "projectId")
    REFERENCES "Project" ("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectMaterialExperience_item_fkey" FOREIGN KEY ("quoteItemId")
    REFERENCES "QuoteItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ProjectMaterialExperience_project_position_key"
  ON "ProjectMaterialExperience" ("organizationId", "projectId", "quoteItemId");
CREATE INDEX "ProjectMaterialExperience_search_idx"
  ON "ProjectMaterialExperience" ("organizationId", "revokedAt", "approvedAt");
COMMIT;
