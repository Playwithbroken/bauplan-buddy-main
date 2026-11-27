import { createHash } from 'node:crypto';
import { ProjectTaskStatus, type Prisma } from '@bauplan/database';
import { ProjectInputError, projectDate, projectId } from './projectRecord';
import { agendaDay } from './agenda';
import { nextPlanningDay, planningBufferEnd, type WorkCalendarPlan } from './projectWorkCalendar';

export type TaskPlan = { title: string; description: string; startDate: Date; endDate: Date; bufferDays: number; assigneeId: string | null; sectionId?: string | null; calendarMode?: 'CALENDAR_DAYS' | 'WORKING_DAYS'; plannedMinutes?: number | null };
const text = (value: unknown, maximum: number, required = false, multiline = false) => {
  if (typeof value !== 'string' || value.length > maximum || [...value].some(character => {
    const code = character.charCodeAt(0); return code === 127 || (code < 32 && (!multiline || ![9, 10, 13].includes(code))) || (!multiline && [0x2028, 0x2029].includes(code));
  }) || (required && !value.trim())) throw new ProjectInputError('project_task_text_invalid');
  return value.trim();
};
export function sectionBody(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !['name', 'position', 'startDate', 'endDate', 'version', 'responsibleUserId'].includes(key))) {
    throw new ProjectInputError('project_section_body_invalid');
  }
  const input = body as Record<string, unknown>;
  const startDate = projectDate(input.startDate), endDate = projectDate(input.endDate);
  const position = input.position as number, version = input.version as number;
  const responsibleUserId = input.responsibleUserId === undefined || input.responsibleUserId === null || input.responsibleUserId === ''
    ? null
    : projectId(input.responsibleUserId);
  if (!startDate || !endDate || endDate < startDate || !Number.isInteger(position) || position < 1 || position > 999
    || !Number.isInteger(version) || version < 0 || version >= 2147483647) throw new ProjectInputError('project_section_plan_invalid');
  return { version, plan: { name: text(input.name, 120, true), position, startDate, endDate, responsibleUserId } };
}
export function taskPlan(body: Record<string, unknown>, current?: TaskPlan): TaskPlan {
  const value = { ...current, ...body };
  const startDate = value.startDate instanceof Date ? value.startDate : projectDate(value.startDate);
  const endDate = value.endDate instanceof Date ? value.endDate : projectDate(value.endDate);
  const bufferDays = value.bufferDays;
  const calendarMode = value.calendarMode === undefined ? 'CALENDAR_DAYS' : value.calendarMode;
  const plannedMinutes = value.plannedMinutes === undefined ? null : value.plannedMinutes;
  if (plannedMinutes !== null && (!Number.isInteger(plannedMinutes) || (plannedMinutes as number) < 0 || (plannedMinutes as number) > 600000)) throw new ProjectInputError('project_task_effort_invalid');
  if (!startDate || !endDate || endDate < startDate || endDate.getTime() - startDate.getTime() > 3660 * 86400000
    || !Number.isInteger(bufferDays) || (bufferDays as number) < 0 || (bufferDays as number) > 365
    || new Date(endDate.getTime() + (bufferDays as number) * 86400000).getUTCFullYear() > 9999 || !['CALENDAR_DAYS', 'WORKING_DAYS'].includes(calendarMode as string)) throw new ProjectInputError('project_task_plan_invalid');
  return { title: text(value.title, 200, true), description: text(value.description, 2000, false, true), startDate, endDate, bufferDays: bufferDays as number,
    assigneeId: value.assigneeId === null ? null : projectId(value.assigneeId), calendarMode: calendarMode as 'CALENDAR_DAYS' | 'WORKING_DAYS', plannedMinutes: plannedMinutes as number | null,
    ...(value.sectionId === undefined ? {} : { sectionId: value.sectionId === null ? null : projectId(value.sectionId) }) };
}
export function taskBody(body: unknown, create: boolean, self = false) {
  const allowed = create ? ['requestKey', 'title', 'description', 'startDate', 'endDate', 'bufferDays', 'assigneeId', 'predecessorIds', 'calendarMode', 'calendarVersion', 'plannedMinutes']
    : self ? ['version', 'status', 'reason'] : ['version', 'title', 'description', 'startDate', 'endDate', 'bufferDays', 'assigneeId', 'predecessorIds', 'calendarMode', 'calendarVersion', 'plannedMinutes', 'status', 'reason'];
  if (!self) allowed.push('sectionId');
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) throw new ProjectInputError('project_task_body_invalid');
  const input = body as Record<string, unknown>;
  if (create) {
    if (typeof input.requestKey !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.requestKey)) throw new ProjectInputError('project_task_request_key_invalid');
    return { input, requestKey: input.requestKey.toLowerCase(), plan: taskPlan(input), reason: 'Aufgabe angelegt' };
  }
  if (!Number.isInteger(input.version) || (input.version as number) < 1 || (input.version as number) >= 2147483647
    || !Object.keys(input).some(key => !['version', 'reason', 'calendarVersion'].includes(key))) throw new ProjectInputError('project_task_version_invalid');
  if (input.status !== undefined && (!(Object.values(ProjectTaskStatus) as unknown[]).includes(input.status)
    || (self && !['IN_PROGRESS', 'DONE'].includes(input.status as string)))) throw new ProjectInputError('project_task_status_invalid');
  return { input, version: input.version as number, reason: text(input.reason, 500, true) };
}
export const taskSnapshot = (plan: TaskPlan & { status: string; predecessorIds?: string[] }) => ({ title: plan.title, description: plan.description,
  startDate: plan.startDate.toISOString().slice(0, 10), endDate: plan.endDate.toISOString().slice(0, 10), bufferDays: plan.bufferDays, assigneeId: plan.assigneeId, status: plan.status,
  predecessorIds: [...(plan.predecessorIds ?? [])].sort(), calendarMode: plan.calendarMode ?? 'CALENDAR_DAYS', plannedMinutes: plan.plannedMinutes ?? null,
  ...(plan.sectionId ? { sectionId: plan.sectionId } : {}) });
export const taskFingerprint = (plan: TaskPlan, predecessorIds: string[] = [], calendarVersion?: unknown) => {
  const { predecessorIds: ids, calendarMode, plannedMinutes, sectionId, ...legacy } = taskSnapshot({ ...plan, status: 'TODO', predecessorIds });
  // Preserve creation replay keys for pre-dependency tasks with an empty graph.
  const prior = ids.length ? { ...legacy, predecessorIds: ids } : legacy;
  const withCalendar = calendarMode === 'WORKING_DAYS' ? { ...prior, calendarMode, calendarVersion } : prior;
  const withMinutes = plannedMinutes === null ? withCalendar : { ...withCalendar, plannedMinutes };
  return createHash('sha256').update(JSON.stringify(sectionId ? { ...withMinutes, sectionId } : withMinutes)).digest('hex');
};
export const taskBufferUntil = (end: Date, days: number) => new Date(end.getTime() + days * 86400000).toISOString().slice(0, 10);
export function taskPredecessors(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 50) throw new ProjectInputError('project_task_dependencies_invalid');
  const ids = value.map(projectId);
  if (new Set(ids).size !== ids.length) throw new ProjectInputError('project_task_dependencies_invalid');
  return ids.sort();
}
export type TaskNode = {
  id: string;
  startDate: Date;
  endDate: Date;
  bufferDays: number;
  status: string;
  predecessorIds: string[];
  calendarMode?: string;
  surfaceLogistics?: { expectedReturn?: string | null; actualReturn?: string | null } | null;
};
export function taskGraph(rows: TaskNode[]) {
  if (rows.length > 1000) throw new ProjectInputError('project_tasks_limit', 503);
  const graph = new Map(rows.map(row => [row.id, row]));
  if (graph.size !== rows.length) throw new ProjectInputError('project_task_graph_invalid', 409);
  const visited = new Set<string>(), visiting = new Set<string>();
  const visit = (id: string) => {
    if (visiting.has(id)) throw new ProjectInputError('project_task_dependency_cycle', 409);
    if (visited.has(id)) return;
    const row = graph.get(id);
    if (!row) throw new ProjectInputError('project_task_predecessor_not_found', 409);
    visiting.add(id); row.predecessorIds.forEach(visit); visiting.delete(id); visited.add(id);
  };
  rows.forEach(row => visit(row.id));
  return graph;
}

function effectiveFinishDate(item: TaskNode): Date {
  const logisticsReturn = item.surfaceLogistics?.actualReturn ?? item.surfaceLogistics?.expectedReturn ?? null;
  if (logisticsReturn && /^\d{4}-\d{2}-\d{2}$/.test(logisticsReturn)) {
    const returnDate = new Date(`${logisticsReturn}T00:00:00Z`);
    if (!Number.isNaN(returnDate.getTime()) && returnDate.getTime() > item.endDate.getTime()) {
      return returnDate;
    }
  }
  return item.endDate;
}

/**
 * Computes transitive earliest start date across direct AND indirect predecessor chains
 * (including surface return delays propagating through intermediate tasks).
 */
export function transitiveEarliestStart(
  row: TaskNode,
  graph: Map<string, TaskNode>,
  calendar?: WorkCalendarPlan | null,
  memo = new Map<string, { earliestMs: number | null; delayedAncestorIds: string[] }>(),
): { earliestMs: number | null; delayedAncestorIds: string[] } {
  const cached = memo.get(row.id);
  if (cached) return cached;
  if (!row.predecessorIds.length) {
    const empty = { earliestMs: null, delayedAncestorIds: [] };
    memo.set(row.id, empty);
    return empty;
  }

  let maxEarliest = -Infinity;
  const delayedAncestors = new Set<string>();

  for (const predId of row.predecessorIds) {
    const pred = graph.get(predId);
    if (!pred) continue;
    const predChain = transitiveEarliestStart(pred, graph, calendar, memo);
    const predOwnEnd = effectiveFinishDate(pred);
    const predDurationMs = Math.max(0, pred.endDate.getTime() - pred.startDate.getTime());

    // If an upstream ancestor delays `pred` past its planned startDate, shift `pred`'s effective finish
    let effectivePredFinish = predOwnEnd;
    if (predChain.earliestMs !== null && Number.isFinite(predChain.earliestMs) && predChain.earliestMs > pred.startDate.getTime()) {
      const shiftedEnd = new Date(predChain.earliestMs + predDurationMs);
      if (shiftedEnd.getTime() > effectivePredFinish.getTime()) {
        effectivePredFinish = shiftedEnd;
      }
      predChain.delayedAncestorIds.forEach(id => delayedAncestors.add(id));
    }

    if (effectivePredFinish.getTime() > pred.endDate.getTime()) {
      delayedAncestors.add(pred.id);
    }

    const nextDay = nextPlanningDay(
      planningBufferEnd(effectivePredFinish, pred.bufferDays, pred.calendarMode, calendar),
      row.calendarMode ?? 'CALENDAR_DAYS',
      calendar,
    );
    const candidateMs = nextDay?.getTime() ?? Infinity;
    if (candidateMs > maxEarliest) {
      maxEarliest = candidateMs;
    }
  }

  const result = {
    earliestMs: maxEarliest === -Infinity ? null : maxEarliest,
    delayedAncestorIds: [...delayedAncestors],
  };
  memo.set(row.id, result);
  return result;
}

export function taskDependencyState(row: TaskNode, graph: Map<string, TaskNode>, calendar?: WorkCalendarPlan | null) {
  const predecessors = row.predecessorIds.map(id => graph.get(id)!);
  const openCount = predecessors.filter(item => ['TODO', 'IN_PROGRESS'].includes(item.status)).length;
  const cancelledCount = predecessors.filter(item => item.status === 'CANCELLED').length;
  const earliest = predecessors.length ? Math.max(...predecessors.map(item => nextPlanningDay(planningBufferEnd(item.endDate, item.bufferDays, item.calendarMode, calendar), row.calendarMode ?? 'CALENDAR_DAYS', calendar)?.getTime() ?? Infinity)) : null;
  const outsideCalendar = earliest !== null && (!Number.isFinite(earliest) || new Date(earliest).getUTCFullYear() > 9999);
  const chain = transitiveEarliestStart(row, graph, calendar);
  const chainOutside = chain.earliestMs !== null && (!Number.isFinite(chain.earliestMs) || new Date(chain.earliestMs).getUTCFullYear() > 9999);
  const transitiveEarliestStartDate = chain.earliestMs === null || chainOutside ? null : new Date(chain.earliestMs).toISOString().slice(0, 10);
  return { count: predecessors.length, openCount, cancelledCount, blocked: openCount + cancelledCount > 0,
    earliestStartDate: earliest === null || outsideCalendar ? null : new Date(earliest).toISOString().slice(0, 10), outsideCalendar,
    scheduleConflict: earliest !== null && row.startDate.getTime() < earliest,
    ...(chain.delayedAncestorIds.length > 0 ? {
      transitiveEarliestStartDate,
      indirectScheduleConflict: chain.earliestMs !== null && row.startDate.getTime() < chain.earliestMs,
      delayedAncestorIds: chain.delayedAncestorIds,
    } : {}) };
}
export async function taskSummary(tx: Prisma.TransactionClient, organizationId: string, projectId: string, selfId?: string) {
  const where = { organizationId, projectId, ...(selfId ? { assigneeId: selfId } : {}) };
  const rows = await tx.projectTask.groupBy({ by: ['status'], where, _count: { _all: true } });
  const count = (status: string) => rows.find(row => row.status === status)?._count._all ?? 0;
  const totalTasks = count('TODO') + count('IN_PROGRESS') + count('DONE'), completedTasks = count('DONE');
  const overdueTasks = await tx.projectTask.count({ where: { ...where, status: { in: ['TODO', 'IN_PROGRESS'] }, endDate: { lt: new Date(`${agendaDay()}T00:00:00Z`) } } });
  return { totalTasks, completedTasks, overdueTasks, cancelledTasks: count('CANCELLED'), taskCompletionPercent: totalTasks ? Math.round(completedTasks / totalTasks * 100) : null };
}
