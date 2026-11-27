-- Existing task semantics stay calendar-day based; no calendar or holidays inferred.
CREATE TYPE "ProjectTaskCalendarMode" AS ENUM ('CALENDAR_DAYS', 'WORKING_DAYS');
ALTER TABLE "ProjectTask" ADD COLUMN "calendarMode" "ProjectTaskCalendarMode" NOT NULL DEFAULT 'CALENDAR_DAYS';

CREATE FUNCTION valid_project_work_calendar(weekdays integer[], exceptions jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE item jsonb; dates text[] := '{}'; day_text text;
BEGIN
  IF cardinality(weekdays) NOT BETWEEN 1 AND 7 OR array_ndims(weekdays) <> 1
    OR EXISTS (SELECT 1 FROM unnest(weekdays) d WHERE d IS NULL OR d NOT BETWEEN 1 AND 7)
    OR cardinality(weekdays) <> (SELECT count(DISTINCT d) FROM unnest(weekdays) d)
    OR jsonb_typeof(exceptions) <> 'array' THEN RETURN false; END IF;
  IF jsonb_array_length(exceptions) > 366 THEN RETURN false; END IF;
  FOR item IN SELECT value FROM jsonb_array_elements(exceptions) LOOP
    IF jsonb_typeof(item) <> 'object' OR (SELECT count(*) FROM jsonb_object_keys(item)) <> 3
      OR jsonb_typeof(item->'date') IS DISTINCT FROM 'string'
      OR jsonb_typeof(item->'working') IS DISTINCT FROM 'boolean'
      OR jsonb_typeof(item->'label') IS DISTINCT FROM 'string' THEN RETURN false; END IF;
    day_text := item->>'date';
    IF day_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR day_text < '1900-01-01'
      OR to_char(day_text::date, 'YYYY-MM-DD') <> day_text OR day_text = ANY(dates)
      OR length(btrim(item->>'label')) NOT BETWEEN 1 AND 120 OR length(item->>'label') > 120
      OR (item->>'label') ~ '[[:cntrl:]]' OR (item->>'label') ~ U&'[\2028\2029]' THEN RETURN false; END IF;
    dates := array_append(dates, day_text);
  END LOOP;
  RETURN true;
EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN RETURN false;
END;
$$;
CREATE TABLE "ProjectWorkCalendar" (
  "projectId" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1 CHECK ("version" > 0),
  "workingWeekdays" INTEGER[] NOT NULL,
  "exceptions" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProjectWorkCalendar_plan_check" CHECK (valid_project_work_calendar("workingWeekdays", "exceptions")),
  CONSTRAINT "ProjectWorkCalendar_project_fkey" FOREIGN KEY ("organizationId", "projectId") REFERENCES "Project"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ProjectWorkCalendar_organizationId_projectId_key" ON "ProjectWorkCalendar"("organizationId", "projectId");
CREATE TABLE "ProjectWorkCalendarChange" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "organizationId" TEXT NOT NULL,
  "projectId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "version" INTEGER NOT NULL CHECK ("version" > 0),
  "snapshot" JSONB NOT NULL,
  "reason" TEXT NOT NULL CHECK (length("reason") BETWEEN 1 AND 500),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProjectWorkCalendarChange_calendar_fkey" FOREIGN KEY ("organizationId", "projectId") REFERENCES "ProjectWorkCalendar"("organizationId", "projectId") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ProjectWorkCalendarChange_actor_fkey" FOREIGN KEY ("organizationId", "actorId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ProjectWorkCalendarChange_projectId_version_key" ON "ProjectWorkCalendarChange"("projectId", "version");
CREATE FUNCTION protect_project_work_calendar_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Project work calendar history is immutable';
END;
$$;
CREATE TRIGGER "ProjectWorkCalendarChange_immutable" BEFORE UPDATE OR DELETE ON "ProjectWorkCalendarChange" FOR EACH ROW EXECUTE FUNCTION protect_project_work_calendar_change();
CREATE FUNCTION require_project_work_calendar() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."calendarMode" = 'WORKING_DAYS' AND NOT EXISTS (
    SELECT 1 FROM "ProjectWorkCalendar" WHERE "organizationId" = NEW."organizationId" AND "projectId" = NEW."projectId"
  ) THEN RAISE EXCEPTION 'Project work calendar required' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER "ProjectTask_calendar_required" BEFORE INSERT OR UPDATE ON "ProjectTask" FOR EACH ROW EXECUTE FUNCTION require_project_work_calendar();
