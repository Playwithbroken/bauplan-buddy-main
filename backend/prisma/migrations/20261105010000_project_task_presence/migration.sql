CREATE TABLE "ProjectTaskPresenceLease" (
  "id" TEXT PRIMARY KEY CHECK ("id" ~ '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$'),
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "sequence" INTEGER NOT NULL DEFAULT 0 CHECK ("sequence" BETWEEN 0 AND 1000000),
  "mode" TEXT NOT NULL CHECK ("mode" IN ('viewing', 'editing')),
  "activeField" TEXT,
  "lastSeenAt" TIMESTAMPTZ(3) NOT NULL,
  "expiresAt" TIMESTAMPTZ(3) NOT NULL,
  "closedAt" TIMESTAMPTZ(3),
  CONSTRAINT "ProjectTaskPresenceLease_field_check" CHECK (
    "activeField" IS NULL OR ("mode" = 'editing' AND "activeField" IN ('details', 'schedule', 'assignment'))
  ),
  CONSTRAINT "ProjectTaskPresenceLease_task_fkey" FOREIGN KEY ("organizationId", "projectId", "taskId")
    REFERENCES "ProjectTask"("organizationId", "projectId", "id") ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT "ProjectTaskPresenceLease_actor_fkey" FOREIGN KEY ("organizationId", "actorId")
    REFERENCES "User"("organizationId", "id") ON DELETE CASCADE ON UPDATE RESTRICT
);

CREATE INDEX "TaskPresenceLease_task_expiry_idx" ON "ProjectTaskPresenceLease"("organizationId", "projectId", "taskId", "expiresAt");
CREATE INDEX "TaskPresenceLease_org_expiry_idx" ON "ProjectTaskPresenceLease"("organizationId", "expiresAt");
