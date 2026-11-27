CREATE TYPE "ProjectDrawingStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'APPROVED', 'RELEASED_TO_WORKSHOP', 'SUPERSEDED');

CREATE TABLE "ProjectDrawing" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "sectionId" TEXT,
  "drawingNumber" VARCHAR(64) NOT NULL,
  "title" VARCHAR(180) NOT NULL,
  "revision" VARCHAR(32) NOT NULL,
  "status" "ProjectDrawingStatus" NOT NULL DEFAULT 'DRAFT',
  "measurementDate" DATE,
  "dueDate" DATE,
  "authorUserId" TEXT,
  "reviewerUserId" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "releasedByUserId" TEXT,
  "releasedToWorkshopAt" TIMESTAMP(3),
  "notes" TEXT,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ProjectDrawing_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ProjectDrawing_organizationId_fkey"
    FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectDrawing_organizationId_projectId_fkey"
    FOREIGN KEY ("organizationId", "projectId") REFERENCES "Project"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectDrawing_organizationId_projectId_sectionId_fkey"
    FOREIGN KEY ("organizationId", "projectId", "sectionId") REFERENCES "ProjectSection"("organizationId", "projectId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectDrawing_author_fkey"
    FOREIGN KEY ("organizationId", "authorUserId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectDrawing_reviewer_fkey"
    FOREIGN KEY ("organizationId", "reviewerUserId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectDrawing_releaser_fkey"
    FOREIGN KEY ("organizationId", "releasedByUserId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ProjectDrawing_org_proj_num_rev_key" ON "ProjectDrawing"("organizationId", "projectId", "drawingNumber", "revision");
CREATE INDEX "ProjectDrawing_organizationId_projectId_sectionId_idx" ON "ProjectDrawing"("organizationId", "projectId", "sectionId");
CREATE INDEX "ProjectDrawing_organizationId_status_idx" ON "ProjectDrawing"("organizationId", "status");
