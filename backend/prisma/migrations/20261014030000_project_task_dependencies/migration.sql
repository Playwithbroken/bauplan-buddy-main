-- Additive only. No inferred links or rewrites of historical task snapshots.
CREATE UNIQUE INDEX "ProjectTask_organizationId_projectId_id_key" ON "ProjectTask"("organizationId", "projectId", "id");

CREATE TABLE "ProjectTaskDependency" (
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "predecessorId" TEXT NOT NULL,
  CONSTRAINT "ProjectTaskDependency_pkey" PRIMARY KEY ("taskId", "predecessorId"),
  CONSTRAINT "ProjectTaskDependency_no_self" CHECK ("taskId" <> "predecessorId"),
  CONSTRAINT "ProjectTaskDependency_task_fkey" FOREIGN KEY ("organizationId", "projectId", "taskId") REFERENCES "ProjectTask"("organizationId", "projectId", "id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectTaskDependency_predecessor_fkey" FOREIGN KEY ("organizationId", "projectId", "predecessorId") REFERENCES "ProjectTask"("organizationId", "projectId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ProjectTaskDependency_organizationId_projectId_predecessorId_idx" ON "ProjectTaskDependency"("organizationId", "projectId", "predecessorId");

CREATE FUNCTION protect_project_task_dependency() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF current_setting('transaction_isolation') = 'repeatable read' THEN
    RAISE EXCEPTION 'task dependency changes require read committed or serializable';
  END IF;
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'task dependencies must be replaced, not updated';
  END IF;
  IF TG_OP = 'DELETE' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(OLD."organizationId" || ':' || OLD."projectId", 0));
    RETURN OLD;
  END IF;
  -- Serialize graph changes per project; Serializable API transactions additionally
  -- reject stale graph reads. Direct SQL inserts receive the same cycle check.
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW."organizationId" || ':' || NEW."projectId", 0));
  IF EXISTS (
    WITH RECURSIVE upstream(id) AS (
      SELECT NEW."predecessorId"
      UNION
      SELECT d."predecessorId" FROM "ProjectTaskDependency" d JOIN upstream u ON d."taskId" = u.id
      WHERE d."organizationId" = NEW."organizationId" AND d."projectId" = NEW."projectId"
    ) SELECT 1 FROM upstream WHERE id = NEW."taskId"
  ) THEN
    RAISE EXCEPTION 'task dependency cycle' USING ERRCODE = '23514';
  END IF;
  IF (SELECT count(*) FROM "ProjectTaskDependency" WHERE "taskId" = NEW."taskId") >= 50 THEN
    RAISE EXCEPTION 'task dependency limit' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "ProjectTaskDependency_guard" BEFORE INSERT OR UPDATE OR DELETE ON "ProjectTaskDependency"
FOR EACH ROW EXECUTE FUNCTION protect_project_task_dependency();
