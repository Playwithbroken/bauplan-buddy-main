import { apiClient, type ApiRequestOptions } from '@/services/apiClient';
import type { SurfaceEvidence } from './projectSurfaceWork.api';
import type { SurfaceLogistics } from './projectSectionLogistics.api';

export const taskStatuses = ['TODO', 'IN_PROGRESS', 'DONE', 'CANCELLED'] as const;
export type TaskStatus = typeof taskStatuses[number];
export type CalendarMode = 'CALENDAR_DAYS' | 'WORKING_DAYS';
export type WorkCalendarPlan = { workingWeekdays: number[]; exceptions: Array<{ date: string; working: boolean; label: string }> };
export type WorkCalendar = WorkCalendarPlan & { version: number; changes: Array<{ version: number; reason: string; createdAt: string }> };
export type CalendarWrite = { projectId: string; data: WorkCalendarPlan & { version: number; reason: string } };
export type ProjectSection = { id: string; name: string; position: number; startDate: string; endDate: string; version: number; responsibleUserId?: string | null; responsibleName?: string | null };
export type TaskPlanInput = { title: string; description: string; startDate: string; endDate: string; bufferDays: number; assigneeId: string | null; sectionId?: string | null; predecessorIds?: string[]; calendarMode?: CalendarMode; calendarVersion?: number; plannedMinutes?: number | null };
export type TaskDependencyState = { count: number; openCount: number; cancelledCount: number; blocked: boolean; earliestStartDate: string | null; outsideCalendar: boolean; scheduleConflict: boolean; transitiveEarliestStartDate?: string | null; indirectScheduleConflict?: boolean; delayedAncestorIds?: string[] };
export type CentralTask = Omit<TaskPlanInput, 'predecessorIds'> & { plannedMinutes: number | null; surfaceSource?: SurfaceEvidence | null; surfaceLogistics?: SurfaceLogistics | null; calendarMode: CalendarMode; calendarWarnings: { nonWorkingStart: boolean; nonWorkingEnd: boolean }; predecessorIds: string[] | null; dependencyState: TaskDependencyState; id: string; status: TaskStatus; version: number; bufferUntil: string; assigneeName: string | null;
  assigneeAvailable: boolean; requestKey: string | null; canChangeStatus: boolean; changes: Array<{ version: number; reason: string; createdAt: string }> };
export type ProjectTasksReport = { schemaVersion: 4; calendar: WorkCalendar | null; dependencyMode: 'FINISH_TO_START_AFTER_BUFFER'; source: 'central_project_tasks'; organizationId: string; projectId: string; viewerId: string;
  scope: 'SELF' | 'PROJECT'; canPlan: boolean; today: string; projectEndDate: string | null; projectName?: string; people: Array<{ id: string; name: string }>; tasks: CentralTask[]; sections?: ProjectSection[] };
export type TaskWrite = { projectId: string } & ({ kind: 'create'; data: TaskPlanInput & { requestKey: string } }
  | { kind: 'update'; taskId: string; data: Partial<TaskPlanInput> & { version: number; reason: string; status?: TaskStatus } });
type Envelope<T> = { data: T } | T;
const unwrap = <T>(value: Envelope<T>): T => (value as { data: T }).data ?? value as T;
export const taskIdentifier = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
export const taskRequestKey = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
export const taskDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01'
  && Number.isFinite(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
export const taskPredecessorsValid = (value: unknown): value is string[] => Array.isArray(value) && value.length <= 50 && value.every(taskIdentifier) && new Set(value).size === value.length;
export function sectionPlanValid(section: Omit<ProjectSection, 'id' | 'version'>) {
  return typeof section.name === 'string' && !!section.name.trim() && section.name.length <= 120
    && ![...section.name].some(character => { const code = character.charCodeAt(0); return code < 32 || [127, 0x2028, 0x2029].includes(code); })
    && Number.isInteger(section.position)
    && section.position >= 1 && section.position <= 999 && taskDate(section.startDate) && taskDate(section.endDate)
    && section.startDate <= section.endDate;
}
export function workCalendarPlanValid(value: unknown): value is WorkCalendarPlan {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const plan = value as WorkCalendarPlan;
  return Array.isArray(plan.workingWeekdays) && plan.workingWeekdays.length > 0 && plan.workingWeekdays.length <= 7
    && plan.workingWeekdays.every(value => Number.isInteger(value) && value >= 1 && value <= 7) && new Set(plan.workingWeekdays).size === plan.workingWeekdays.length
    && Array.isArray(plan.exceptions) && plan.exceptions.length <= 366 && new Set(plan.exceptions.map(value => value?.date)).size === plan.exceptions.length
    && plan.exceptions.every(value => !!value && typeof value === 'object' && Object.keys(value).every(key => ['date', 'working', 'label'].includes(key))
      && taskDate(value.date) && typeof value.working === 'boolean' && typeof value.label === 'string' && !!value.label.trim() && value.label.length <= 120
      && ![...value.label].some(character => { const code = character.charCodeAt(0); return code < 32 || [127, 0x2028, 0x2029].includes(code); }));
}
export function calendarWorkingDay(date: string, calendar: WorkCalendarPlan) {
  const override = calendar.exceptions.find(value => value.date === date);
  return override ? override.working : calendar.workingWeekdays.includes(new Date(`${date}T00:00:00Z`).getUTCDay() || 7);
}

export function surfaceScheduleImpact(task: CentralTask, tasks: CentralTask[], today: string, calendar?: WorkCalendarPlan | null) {
  if (task.status === 'DONE' || task.status === 'CANCELLED') return [];
  const impacts = tasks.flatMap(source => {
    if (!task.predecessorIds?.includes(source.id) || source.status === 'CANCELLED' || !source.surfaceLogistics) return [];
    const { actualReturn, expectedReturn } = source.surfaceLogistics;
    const relevant = actualReturn ?? expectedReturn;
    if (!relevant) return [];
    const overdue = !actualReturn && relevant < today;
    const earliestReturn = overdue ? today : relevant;
    const buffered = calendarAdvance(earliestReturn, source.bufferDays, source.calendarMode, calendar);
    const earliestStart = buffered && calendarAdvance(buffered, 1, task.calendarMode, calendar);
    return [{ sourceId: source.id, source: source.title, earliestStart: earliestStart && earliestStart > task.startDate ? earliestStart : null, overdue }];
  });
  return impacts.filter(impact => impact.overdue || impact.earliestStart);
}
export function calendarAdvance(date: string, count: number, mode: CalendarMode = 'CALENDAR_DAYS', calendar?: WorkCalendarPlan | null): string | null {
  let cursor = Date.parse(`${date}T00:00:00Z`), remaining = count;
  const last = Date.parse('9999-12-31T00:00:00Z');
  if (mode === 'CALENDAR_DAYS') { cursor += count * 86400000; return cursor > last ? null : new Date(cursor).toISOString().slice(0, 10); }
  if (!calendar) return null;
  const overrides = new Map(calendar.exceptions.map(value => [value.date, value.working])), weekdays = new Set(calendar.workingWeekdays);
  for (let steps = 0; remaining > 0 && steps < count * 7 + 367; steps++) {
    cursor += 86400000; if (cursor > last) return null;
    const next = new Date(cursor), iso = next.toISOString().slice(0, 10);
    if (overrides.has(iso) ? overrides.get(iso) : weekdays.has(next.getUTCDay() || 7)) remaining--;
  }
  return remaining ? null : new Date(cursor).toISOString().slice(0, 10);
}
export function taskPredecessorWouldCycle(tasks: CentralTask[], targetId: string | null, predecessorId: string) {
  if (!targetId) return false;
  const graph = new Map(tasks.map(task => [task.id, task.predecessorIds ?? []])), pending = [predecessorId], seen = new Set<string>();
  while (pending.length) {
    const id = pending.pop()!; if (id === targetId) return true;
    if (seen.has(id)) continue; seen.add(id); pending.push(...(graph.get(id) ?? []));
  }
  return false;
}
export function taskDependencyPreview(tasks: CentralTask[], predecessorIds: string[], startDate: string, mode: CalendarMode = 'CALENDAR_DAYS', calendar?: WorkCalendarPlan | null): TaskDependencyState {
  const graph = new Map(tasks.map(task => [task.id, task])), predecessors = predecessorIds.map(id => graph.get(id)).filter((task): task is CentralTask => !!task);
  const openCount = predecessors.filter(task => ['TODO', 'IN_PROGRESS'].includes(task.status)).length, cancelledCount = predecessors.filter(task => task.status === 'CANCELLED').length;
  const earliest = predecessors.length ? Math.max(...predecessors.map(task => {
    const end = calendarAdvance(task.endDate, task.bufferDays, task.calendarMode, calendar), next = end && calendarAdvance(end, 1, mode, calendar);
    return next ? Date.parse(next) : Infinity;
  })) : null;
  const outsideCalendar = earliest !== null && (!Number.isFinite(earliest) || new Date(earliest).getUTCFullYear() > 9999);
  return { count: predecessors.length, openCount, cancelledCount, blocked: openCount + cancelledCount > 0,
    earliestStartDate: earliest === null || outsideCalendar ? null : new Date(earliest).toISOString().slice(0, 10), outsideCalendar,
    scheduleConflict: earliest !== null && Date.parse(startDate) < earliest };
}
export function taskPlanValid(value: Omit<TaskPlanInput, 'predecessorIds'>) {
  const control = (text: string, multiline = false) => [...text].some(character => { const code = character.charCodeAt(0);
    return code === 127 || (code < 32 && (!multiline || ![9, 10, 13].includes(code))) || (!multiline && [0x2028, 0x2029].includes(code)); });
  return typeof value?.title === 'string' && !!value.title.trim() && value.title.length <= 200 && typeof value.description === 'string' && value.description.length <= 2000
    && !control(value.title) && !control(value.description, true)
    && (value.plannedMinutes === undefined || value.plannedMinutes === null || (Number.isInteger(value.plannedMinutes) && value.plannedMinutes >= 0 && value.plannedMinutes <= 600000))
    && taskDate(value.startDate) && taskDate(value.endDate) && value.startDate <= value.endDate
    && Date.parse(value.endDate) - Date.parse(value.startDate) <= 3660 * 86400000 && Number.isInteger(value.bufferDays) && value.bufferDays >= 0 && value.bufferDays <= 365
    && new Date(Date.parse(value.endDate) + value.bufferDays * 86400000).getUTCFullYear() <= 9999 && (value.assigneeId === null || taskIdentifier(value.assigneeId));
}
export async function getProjectTasks(projectId: string, options?: ApiRequestOptions): Promise<ProjectTasksReport> {
  const path = `/projects/${encodeURIComponent(projectId)}/tasks`;
  const data = unwrap(options ? await apiClient.get<Envelope<ProjectTasksReport>>(path, { ...options, retries: 0 }) : await apiClient.get<Envelope<ProjectTasksReport>>(path));
  if (!data || data.schemaVersion !== 4 || data.dependencyMode !== 'FINISH_TO_START_AFTER_BUFFER' || data.source !== 'central_project_tasks' || data.projectId !== projectId || !taskIdentifier(data.organizationId) || !taskIdentifier(data.viewerId)
    || !['SELF', 'PROJECT'].includes(data.scope) || typeof data.canPlan !== 'boolean' || (data.scope === 'SELF' && data.canPlan) || !taskDate(data.today)
    || !(data.projectEndDate === null || taskDate(data.projectEndDate)) || (data.projectName !== undefined && (typeof data.projectName !== 'string' || !data.projectName.trim()))
    || !Array.isArray(data.tasks) || data.tasks.length > 1000 || !Array.isArray(data.people) || data.people.length > 1000
    || (data.scope === 'SELF' && data.people.length > 0) || new Set(data.tasks.map(task => task?.id)).size !== data.tasks.length
    || new Set(data.people.map(person => person?.id)).size !== data.people.length
    || data.people.some(person => !person || !taskIdentifier(person.id) || typeof person.name !== 'string' || !person.name.trim())
    || !(data.calendar === null || (workCalendarPlanValid(data.calendar) && Number.isInteger(data.calendar.version) && data.calendar.version > 0 && Array.isArray(data.calendar.changes)
      && data.calendar.changes.length === (data.scope === 'SELF' ? 0 : Math.min(data.calendar.version, 10))
      && data.calendar.changes.every((change, index) => change && change.version === data.calendar!.version - index && typeof change.reason === 'string' && !!change.reason.trim() && change.reason.length <= 500 && typeof change.createdAt === 'string' && Number.isFinite(Date.parse(change.createdAt)))))
    || data.tasks.some(task => !task || !taskIdentifier(task.id) || !taskPlanValid(task) || !taskStatuses.includes(task.status) || !Number.isInteger(task.version) || task.version < 1
      || !(task.plannedMinutes === null || (Number.isInteger(task.plannedMinutes) && task.plannedMinutes >= 0 && task.plannedMinutes <= 600000))
      || !['CALENDAR_DAYS', 'WORKING_DAYS'].includes(task.calendarMode) || (task.calendarMode === 'WORKING_DAYS' && !data.calendar)
      || task.bufferUntil !== calendarAdvance(task.endDate, task.bufferDays, task.calendarMode, data.calendar) || !taskDate(task.bufferUntil)
      || !task.calendarWarnings || task.calendarWarnings.nonWorkingStart !== (task.calendarMode === 'WORKING_DAYS' && !calendarWorkingDay(task.startDate, data.calendar!))
      || task.calendarWarnings.nonWorkingEnd !== (task.calendarMode === 'WORKING_DAYS' && !calendarWorkingDay(task.endDate, data.calendar!))
      || !(task.assigneeName === null || typeof task.assigneeName === 'string') || typeof task.assigneeAvailable !== 'boolean' || typeof task.canChangeStatus !== 'boolean'
      || (data.scope === 'SELF' ? task.predecessorIds !== null : !taskPredecessorsValid(task.predecessorIds))
      || !task.dependencyState || ![task.dependencyState.count, task.dependencyState.openCount, task.dependencyState.cancelledCount].every(value => Number.isInteger(value) && value >= 0 && value <= 50)
      || task.dependencyState.openCount + task.dependencyState.cancelledCount > task.dependencyState.count
      || task.dependencyState.blocked !== (task.dependencyState.openCount + task.dependencyState.cancelledCount > 0)
      || typeof task.dependencyState.scheduleConflict !== 'boolean' || typeof task.dependencyState.outsideCalendar !== 'boolean'
      || !(task.dependencyState.earliestStartDate === null || taskDate(task.dependencyState.earliestStartDate))
      || (task.dependencyState.outsideCalendar && (task.dependencyState.earliestStartDate !== null || !task.dependencyState.scheduleConflict))
      || (task.dependencyState.count === 0 && (task.dependencyState.earliestStartDate !== null || task.dependencyState.outsideCalendar || task.dependencyState.scheduleConflict))
      || (task.dependencyState.count > 0 && !task.dependencyState.outsideCalendar && task.dependencyState.earliestStartDate === null)
      || (task.dependencyState.earliestStartDate !== null && task.dependencyState.scheduleConflict !== (task.startDate < task.dependencyState.earliestStartDate))
      || (data.scope === 'SELF' && task.dependencyState.blocked && task.canChangeStatus)
      || !(task.requestKey === null || taskRequestKey(task.requestKey)) || !Array.isArray(task.changes) || task.changes.length !== Math.min(task.version, 10)
      || task.changes.some((change, index) => !change || change.version !== task.version - index || typeof change.reason !== 'string' || !change.reason.trim() || change.reason.length > 500 || typeof change.createdAt !== 'string' || !Number.isFinite(Date.parse(change.createdAt))))) {
    throw new Error('Aufgabenstand ist unvollständig oder nicht für dieses Projekt bestimmt.');
  }
  const sections = data.sections === undefined ? [] : data.sections;
  if (!Array.isArray(sections) || sections.length > 1000 || sections.some(section => !section || !taskIdentifier(section.id)
    || !sectionPlanValid(section) || !Number.isInteger(section.version) || section.version < 1)
    || new Set(sections.map(section => section.id)).size !== sections.length) throw new Error('Bauabschnitte konnten nicht bestätigt werden.');
  const sectionIds = new Set(sections.map(section => section.id));
  const assignedSectionIds = new Set(data.tasks.map(task => task.sectionId));
  if (data.tasks.some(task => task.sectionId != null && !sectionIds.has(task.sectionId))
    || (data.scope === 'SELF' && sections.some(section => !assignedSectionIds.has(section.id)))) throw new Error('Bauabschnitt passt nicht zur Aufgabenplanung.');
  const graph = new Map(data.tasks.map(task => [task.id, task.predecessorIds ?? []])), visited = new Set<string>(), visiting = new Set<string>();
  const cyclicOrMissing = (id: string): boolean => {
    if (visiting.has(id) || !graph.has(id)) return true;
    if (visited.has(id)) return false;
    visiting.add(id); if (graph.get(id)!.some(cyclicOrMissing)) return true;
    visiting.delete(id); visited.add(id); return false;
  };
  if (data.scope === 'PROJECT' && (data.tasks.some(task => cyclicOrMissing(task.id)) || data.tasks.some(task => {
    const ids = task.predecessorIds!;
    const expected = taskDependencyPreview(data.tasks, ids, task.startDate, task.calendarMode, data.calendar);
    return (Object.keys(expected) as Array<keyof TaskDependencyState>).some(key => expected[key] !== task.dependencyState[key]);
  }))) throw new Error('Aufgabenstand enthält widersprüchliche Vorgängerbeziehungen.');
  return data;
}
export async function writeProjectTask(write: TaskWrite) {
  if (Object.prototype.hasOwnProperty.call(write.data, 'predecessorIds') && !taskPredecessorsValid(write.data.predecessorIds)) throw new Error('Vorgänger der Aufgabe sind ungültig.');
  const path = `/projects/${encodeURIComponent(write.projectId)}/tasks`;
  const result = unwrap(await (write.kind === 'create'
    ? apiClient.post<Envelope<{ taskId: string; version: number }>>(path, write.data, { retries: 0 })
    : apiClient.patch<Envelope<{ taskId: string; version: number }>>(`${path}/${encodeURIComponent(write.taskId)}`, write.data, { retries: 0 })));
  if (!result || !taskIdentifier(result.taskId) || !Number.isInteger(result.version) || result.version < 1
    || (write.kind === 'update' && (result.taskId !== write.taskId || ![write.data.version, write.data.version + 1].includes(result.version)))) throw new Error('Aufgabenspeicherung nicht bestätigt.');
  return result;
}
export async function writeProjectCalendar(write: CalendarWrite) {
  if (!workCalendarPlanValid(write.data) || !Number.isInteger(write.data.version) || write.data.version < 0 || typeof write.data.reason !== 'string' || !write.data.reason.trim() || write.data.reason.length > 500) throw new Error('Arbeitskalender ist ungültig.');
  const result = unwrap(await apiClient.put<Envelope<{ projectId: string; version: number }>>(`/projects/${encodeURIComponent(write.projectId)}/work-calendar`, write.data, { retries: 0 }));
  if (!result || result.projectId !== write.projectId || !Number.isInteger(result.version) || ![write.data.version, write.data.version + 1].includes(result.version) || result.version < 1) throw new Error('Kalenderspeicherung nicht bestätigt.');
  return result;
}

export async function writeProjectSection(projectId: string, section: ProjectSection) {
  const { id, ...plan } = section;
  if (!taskIdentifier(projectId) || !taskIdentifier(id) || !sectionPlanValid(plan) || !Number.isInteger(plan.version) || plan.version < 0) {
    throw new Error('Bauabschnitt ist ungültig.');
  }
  const path = `/projects/${encodeURIComponent(projectId)}/sections/${encodeURIComponent(id)}`;
  const result = unwrap(await apiClient.put<Envelope<{ sectionId: string; version: number }>>(path, plan, { retries: 0 }));
  if (!result || result.sectionId !== id || result.version < 1 || ![plan.version, plan.version + 1].includes(result.version)) {
    throw new Error('Speicherung des Bauabschnitts nicht bestätigt.');
  }
  return result;
}
