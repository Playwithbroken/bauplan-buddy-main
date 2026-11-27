-- Unknown effort remains NULL. No staff hours or capacity inferred from old data.
ALTER TABLE "ProjectTask" ADD COLUMN "plannedMinutes" INTEGER;
ALTER TABLE "ProjectTask" ADD CONSTRAINT "ProjectTask_planned_minutes_check" CHECK ("plannedMinutes" IS NULL OR "plannedMinutes" BETWEEN 0 AND 600000);
CREATE FUNCTION valid_user_work_capacity(weekly integer[], exceptions jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE item jsonb; dates text[] := '{}'; day_text text; minutes numeric;
BEGIN
  IF cardinality(weekly) <> 7 OR array_ndims(weekly) <> 1
    OR EXISTS (SELECT 1 FROM unnest(weekly) d WHERE d IS NULL OR d NOT BETWEEN 0 AND 1440)
    OR jsonb_typeof(exceptions) <> 'array' THEN RETURN false; END IF;
  IF jsonb_array_length(exceptions) > 366 THEN RETURN false; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(exceptions) LOOP
    IF jsonb_typeof(item) <> 'object' OR (SELECT count(*) FROM jsonb_object_keys(item)) <> 2
      OR jsonb_typeof(item->'date') IS DISTINCT FROM 'string'
      OR jsonb_typeof(item->'minutes') IS DISTINCT FROM 'number' THEN RETURN false; END IF;
    day_text := item->>'date'; minutes := (item->>'minutes')::numeric;
    IF day_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR day_text < '1900-01-01'
      OR to_char(day_text::date, 'YYYY-MM-DD') <> day_text OR day_text = ANY(dates)
      OR minutes NOT BETWEEN 0 AND 1440 OR minutes <> trunc(minutes) THEN RETURN false; END IF;
    dates := array_append(dates, day_text);
  END LOOP;
  RETURN true;
EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN RETURN false;
END;
$$;
CREATE TABLE "UserWorkCapacity" (
  "userId" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "weeklyMinutes" INTEGER[] NOT NULL,
  "exceptions" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "UserWorkCapacity_plan_check" CHECK (valid_user_work_capacity("weeklyMinutes", "exceptions")),
  CONSTRAINT "UserWorkCapacity_user_fkey" FOREIGN KEY ("organizationId", "userId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "UserWorkCapacity_organizationId_userId_key" ON "UserWorkCapacity"("organizationId", "userId");
CREATE TABLE "UserWorkCapacityChange" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "snapshot" JSONB NOT NULL,
  "reason" TEXT NOT NULL CHECK (length("reason") BETWEEN 1 AND 500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserWorkCapacityChange_capacity_fkey" FOREIGN KEY ("organizationId", "userId") REFERENCES "UserWorkCapacity"("organizationId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "UserWorkCapacityChange_actor_fkey" FOREIGN KEY ("organizationId", "actorId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "UserWorkCapacityChange_userId_version_key" ON "UserWorkCapacityChange"("userId", "version");
CREATE FUNCTION protect_user_work_capacity_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'User work capacity history is immutable'; END;
$$;
CREATE TRIGGER "UserWorkCapacityChange_immutable" BEFORE UPDATE OR DELETE ON "UserWorkCapacityChange" FOR EACH ROW EXECUTE FUNCTION protect_user_work_capacity_change();
