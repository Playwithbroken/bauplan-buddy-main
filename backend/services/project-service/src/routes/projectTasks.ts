import { Router, type Response } from 'express';
import { Prisma, type PrismaClient } from '@bauplan/database';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { ProjectInputError, projectId } from '../domain/projectRecord';
import { agendaDay, agendaName } from '../domain/agenda';
import { sectionBody, taskBody, taskDependencyState, taskFingerprint, taskGraph, taskPlan, taskPredecessors, taskSnapshot, type TaskPlan } from '../domain/projectTask';
import { calendarBody, calendarPlan, calendarWarnings, planningBufferEnd, type WorkCalendar } from '../domain/projectWorkCalendar';
import { surfaceInput, surfacePreview, surfaceRequestKey, surfaceTitles } from '../domain/projectSurfaceWork';
import { logisticsInput, materialInput, sectionMaterials, writeSectionMaterial } from '../domain/projectSectionLogistics';

const options = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 };
const roles = ['ADMIN', 'MANAGER', 'USER'] as const;
const manager = (req: OrganizationRequest) => ['ADMIN', 'MANAGER'].includes(req.actorRole!);
const person = { firstName: true, lastName: true, email: true, status: true, role: true } as const;
const predecessors = { select: { predecessorId: true }, orderBy: { predecessorId: 'asc' as const } };
const include = { predecessors, assignee: { include: { user: { select: person } } }, changes: { orderBy: { version: 'desc' as const }, take: 10, select: { version: true, reason: true, createdAt: true } } };
const node = <T extends { predecessors: { predecessorId: string }[]; surfaceLogistics?: unknown }>(row: T) => ({
  ...row,
  predecessorIds: row.predecessors.map(item => item.predecessorId),
  surfaceLogistics: (row.surfaceLogistics && typeof row.surfaceLogistics === 'object' ? row.surfaceLogistics : null) as { expectedReturn?: string | null; actualReturn?: string | null } | null,
});
async function graphRows(tx: Prisma.TransactionClient, organizationId: string, projectId: string) {
  return (await tx.projectTask.findMany({ where: { organizationId, projectId }, include: { predecessors }, take: 1001 })).map(node);
}
async function readCalendar(tx: Prisma.TransactionClient, organizationId: string, projectId: string, manage = false) {
  const row = await tx.projectWorkCalendar.findUnique({ where: { organizationId_projectId: { organizationId, projectId } }, include: { changes: { orderBy: { version: 'desc' }, take: 10, select: { version: true, reason: true, createdAt: true } } } });
  return row ? { ...calendarPlan(row), version: row.version, changes: manage ? row.changes : [] } : null;
}
function checkCalendar(plan: TaskPlan, input: Record<string, unknown>, calendar: WorkCalendar | null, checkVersion: boolean) {
  if (plan.calendarMode === 'WORKING_DAYS' && checkVersion && (!Number.isInteger(input.calendarVersion) || input.calendarVersion !== calendar?.version)) throw new ProjectInputError('project_calendar_conflict', 409);
  if (plan.calendarMode !== 'WORKING_DAYS' && Object.hasOwn(input, 'calendarVersion')) throw new ProjectInputError('project_calendar_version_unexpected');
  return planningBufferEnd(plan.endDate, plan.bufferDays, plan.calendarMode, calendar).toISOString().slice(0, 10);
}
const journalSnapshot = (plan: Parameters<typeof taskSnapshot>[0], calendar: WorkCalendar | null) => ({ ...taskSnapshot(plan),
  calendarVersion: plan.calendarMode === 'WORKING_DAYS' ? calendar?.version ?? null : null,
  bufferUntil: planningBufferEnd(plan.endDate, plan.bufferDays, plan.calendarMode, calendar).toISOString().slice(0, 10) });
const available = (member: { removedAt: Date | null; user: { status: string; role: string } } | null) => !!member && !member.removedAt && member.user.status === 'ACTIVE' && (roles as readonly string[]).includes(member.user.role);
const failure = (res: Response, error: unknown) => {
  if (error instanceof ProjectInputError) return res.status(error.status).json({ error: error.code });
  if (['P2002', 'P2003', 'P2025', 'P2034'].includes((error as { code?: string })?.code ?? '')) return res.status(409).json({ error: 'project_task_conflict' });
  return res.status(503).json({ error: 'project_tasks_unavailable' });
};
async function context(tx: Prisma.TransactionClient, req: OrganizationRequest, id: string) {
  const actor = await tx.user.findFirst({ where: { organizationId: req.tenantId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
  if (!actor) throw new ProjectInputError('project_permission_denied', 403);
  const project = await tx.project.findUnique({ where: { organizationId: req.tenantId, id }, select: { id: true, name: true, archivedAt: true, status: true, endDate: true } });
  if (!project) throw new ProjectInputError('project_not_found', 404);
  return { actor, project, writable: !project.archivedAt && project.status !== 'CANCELLED' };
}
async function assignable(tx: Prisma.TransactionClient, organizationId: string, projectId: string, userId: string | null) {
  if (!userId) return;
  const member = await tx.projectTeamMember.findUnique({ where: { organizationId_projectId_userId: { organizationId, projectId, userId } }, include: { user: { select: person } } });
  if (!available(member)) throw new ProjectInputError('project_task_assignee_unavailable', 409);
}
async function requireSection(tx: Prisma.TransactionClient, organizationId: string, projectId: string, sectionId?: string | null) {
  if (sectionId && !await tx.projectSection.findUnique({ where: { organizationId_projectId_id: { organizationId, projectId, id: sectionId } }, select: { id: true } })) {
    throw new ProjectInputError('project_section_not_found', 409);
  }
}
export function createProjectTasksRouter(db: PrismaClient): Router {
  const router = Router();
  router.use((req: OrganizationRequest, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!req.tenantId || !req.actorId || !req.actorRole) return res.status(401).json({ error: 'project_context_required' });
    return next();
  });
  router.use(requireProjectRole(...roles));
  router.get('/:id/tasks', async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id);
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        const { actor, project, writable } = await context(tx, req, id), manage = manager(req);
        // Evaluate the complete project graph, but never return another worker's tasks.
        const rows = (await tx.projectTask.findMany({ where: { organizationId: req.tenantId, projectId: id }, include, orderBy: [{ startDate: 'asc' }, { id: 'asc' }], take: 1001 })).map(node);
        const graph = taskGraph(rows);
        const visible = manage ? rows : rows.filter(row => row.assigneeId === actor.id);
        const sectionIds = [...new Set(visible.flatMap(row => row.sectionId ? [row.sectionId] : []))];
        const sections = manage || sectionIds.length ? await tx.projectSection.findMany({
          where: { organizationId: req.tenantId, projectId: id, ...(manage ? {} : { id: { in: sectionIds } }) },
          orderBy: [{ position: 'asc' }, { id: 'asc' }], take: 1001,
          select: { id: true, name: true, position: true, startDate: true, endDate: true, version: true, responsibleUserId: true, responsible: { select: person } },
        }) : [];
        const calendar = await readCalendar(tx, req.tenantId!, id, manage);
        const people = manage && writable ? await tx.projectTeamMember.findMany({ where: { organizationId: req.tenantId, projectId: id, removedAt: null,
          user: { is: { status: 'ACTIVE', role: { in: [...roles] } } } }, include: { user: { select: person } }, orderBy: { userId: 'asc' }, take: 1001 }) : [];
        if (rows.length > 1000 || people.length > 1000 || sections.length > 1000) throw new ProjectInputError('project_tasks_limit', 503);
        return { schemaVersion: 4, calendar, dependencyMode: 'FINISH_TO_START_AFTER_BUFFER', source: 'central_project_tasks', organizationId: req.tenantId, projectId: id, viewerId: req.actorId, scope: manage ? 'PROJECT' : 'SELF',
          canPlan: manage && writable, today: agendaDay(), projectEndDate: project.endDate?.toISOString().slice(0, 10) ?? null, projectName: project.name,
          people: people.map(member => ({ id: member.userId, name: agendaName(member.user) })),
          sections: sections.map(section => ({
            id: section.id,
            name: section.name,
            position: section.position,
            startDate: section.startDate.toISOString().slice(0, 10),
            endDate: section.endDate.toISOString().slice(0, 10),
            version: section.version,
            responsibleUserId: section.responsibleUserId ?? null,
            responsibleName: section.responsible ? agendaName(section.responsible) : null,
          })),
          tasks: visible.map(row => ({ id: row.id, ...taskSnapshot(row), predecessorIds: manage ? row.predecessorIds : null,
            surfaceSource: row.surfaceSource,
            surfaceLogistics: row.surfaceLogistics,
            dependencyState: taskDependencyState(row, graph, calendar), calendarWarnings: calendarWarnings(row, calendar), version: row.version, bufferUntil: planningBufferEnd(row.endDate, row.bufferDays, row.calendarMode, calendar).toISOString().slice(0, 10),
            assigneeName: row.assignee ? agendaName(row.assignee.user) : null, assigneeAvailable: available(row.assignee),
            requestKey: row.createdBy === actor.id ? row.requestKey : null, canChangeStatus: writable && (manage || (row.assigneeId === actor.id && available(row.assignee) && !taskDependencyState(row, graph, calendar).blocked && !['DONE', 'CANCELLED'].includes(row.status))),
            changes: row.changes })) };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.get('/:id/section-materials', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), organizationId = req.tenantId!;
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        await context(tx, req, id);
        return { projectId: id, organizationId, viewerId: req.actorId, ...await sectionMaterials(tx, organizationId, id) };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.put('/:id/sections/:sectionId/materials/:lineId', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), sectionId = projectId(req.params.sectionId), lineId = projectId(req.params.lineId), organizationId = req.tenantId!;
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const input = materialInput(req.body);
      const version = await db.$transaction(async tx => {
        const { writable } = await context(tx, req, id);
        if (!writable) throw new ProjectInputError('project_tasks_read_only', 409);
        await requireSection(tx, organizationId, id, sectionId);
        return writeSectionMaterial(tx, { organizationId, projectId: id, sectionId }, lineId, input);
      }, options);
      return res.json({ data: { sectionId, lineId, version } });
    } catch (error) { return failure(res, error); }
  });
  router.put('/:id/tasks/:taskId/surface-logistics', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), taskId = projectId(req.params.taskId), organizationId = req.tenantId!;
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const { plan, version } = logisticsInput(req.body, agendaDay());
      const data = await db.$transaction(async tx => {
        const { actor, writable } = await context(tx, req, id);
        if (!writable) throw new ProjectInputError('project_tasks_read_only', 409);
        const current = await tx.projectTask.findUnique({ where: { organizationId_projectId_id: { organizationId, projectId: id, id: taskId } }, include: { predecessors } });
        if (!current?.surfaceSource || current.status === 'CANCELLED') throw new ProjectInputError('project_surface_task_unavailable', 409);
        const previous = current.surfaceLogistics as typeof plan;
        const same = previous === null || plan === null ? previous === plan : Object.keys(plan).every(key => plan[key as keyof typeof plan] === previous[key as keyof typeof plan]);
        if (same && [version, version + 1].includes(current.version)) return { taskId, version: current.version };
        if (current.version !== version) throw new ProjectInputError('project_task_conflict', 409);
        const saved = await tx.projectTask.update({ where: { id: taskId, organizationId, projectId: id, version },
          data: { surfaceLogistics: plan ?? Prisma.DbNull, version: { increment: 1 } } });
        const calendar = await readCalendar(tx, organizationId, id);
        await tx.projectTaskChange.create({ data: { organizationId, taskId, actorId: actor.id, version: saved.version, reason: 'Oberflächentermine aktualisiert',
          snapshot: { ...journalSnapshot(node({ ...saved, predecessors: current.predecessors }), calendar), surfaceLogistics: plan } as Prisma.InputJsonValue } });
        return { taskId, version: saved.version };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.post('/:id/surface-work/:action', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), organizationId = req.tenantId!;
      const action = req.params.action;
      if (!['preview', 'import'].includes(action) || Object.keys(req.query).length) throw new ProjectInputError('project_surface_input_invalid');
      const input = surfaceInput(req.body, action === 'import');
      const data = await db.$transaction(async tx => {
        const { actor, writable } = await context(tx, req, id);
        const view = await surfacePreview(tx, organizationId, id, input);
        if (action === 'preview') return { projectId: id, sectionId: input.sectionId, organizationId, viewerId: req.actorId,
          preview: view.preview, candidates: view.candidates, removed: view.removed, versions: view.versions };
        if (!writable) throw new ProjectInputError('project_tasks_read_only', 409);
        const byKey = new Map(view.candidates.map(candidate => [candidate.key, candidate]));
        const steps = input.steps!;
        if (input.preview !== view.preview || steps.some(step => byKey.get(step.key)?.state !== 'NEW')) {
          throw new ProjectInputError('project_surface_preview_stale', 409);
        }
        const count = await tx.projectTask.count({ where: { organizationId, projectId: id } });
        if (count + steps.length > 1000) throw new ProjectInputError('project_tasks_limit', 409);
        for (const step of steps) {
          const candidate = byKey.get(step.key)!;
          const { evidence } = candidate;
          const title = `${surfaceTitles[evidence.work]} · Pos. ${evidence.position}`;
          const task = await tx.projectTask.create({ data: { organizationId, projectId: id, sectionId: input.sectionId,
            title, description: evidence.excerpt, startDate: step.startDate, endDate: step.endDate, bufferDays: 0,
            createdBy: actor.id, requestKey: surfaceRequestKey(step.key), fingerprint: step.key,
            surfaceSourceKey: step.key, surfaceSource: { ...evidence, group: view.group },
          } });
          await tx.projectTaskChange.create({ data: { organizationId, taskId: task.id, actorId: actor.id, version: task.version,
            reason: 'Oberflächenarbeit aus geprüfter Position übernommen', snapshot: { ...journalSnapshot(task, null), surfaceSource: task.surfaceSource } as Prisma.InputJsonValue,
          } });
        }
        return { projectId: id, sectionId: input.sectionId, created: steps.length };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.put('/:id/sections/:sectionId', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), sectionId = projectId(req.params.sectionId), body = sectionBody(req.body);
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        const { writable } = await context(tx, req, id);
        if (!writable) throw new ProjectInputError('project_tasks_read_only', 409);
        const scope = { organizationId: req.tenantId!, projectId: id }, key = { ...scope, id: sectionId };
        if (body.plan.responsibleUserId) {
          const resp = await tx.user.findFirst({ where: { organizationId: req.tenantId, id: body.plan.responsibleUserId, status: 'ACTIVE' }, select: { id: true } });
          if (!resp) throw new ProjectInputError('project_section_responsible_unavailable', 409);
        }
        const current = await tx.projectSection.findUnique({ where: { organizationId_projectId_id: key } });
        const samePlan = current && current.name === body.plan.name && current.position === body.plan.position
          && current.startDate.getTime() === body.plan.startDate.getTime() && current.endDate.getTime() === body.plan.endDate.getTime()
          && (current.responsibleUserId ?? null) === (body.plan.responsibleUserId ?? null);
        if ((current?.version ?? 0) !== body.version) {
          if (samePlan && current.version === body.version + 1) return { sectionId, version: current.version };
          throw new ProjectInputError('project_section_conflict', 409);
        }
        if (samePlan) return { sectionId, version: current.version };
        if (!current && await tx.projectSection.count({ where: scope }) >= 1000) throw new ProjectInputError('project_sections_limit', 409);
        const saved = current
          ? await tx.projectSection.update({ where: { ...key, version: body.version }, data: { ...body.plan, version: { increment: 1 } } })
          : await tx.projectSection.create({ data: { ...key, ...body.plan } });
        return { sectionId, version: saved.version };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.put('/:id/work-calendar', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), body = calendarBody(req.body);
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        const { actor, writable } = await context(tx, req, id);
        if (!writable) throw new ProjectInputError('project_tasks_read_only', 409);
        const current = await readCalendar(tx, req.tenantId!, id, true);
        if ((current?.version ?? 0) !== body.version) throw new ProjectInputError('project_calendar_conflict', 409);
        if (current && JSON.stringify(calendarPlan(current)) === JSON.stringify(body.plan)) return { version: current.version, projectId: id };
        const rows = await graphRows(tx, req.tenantId!, id); taskGraph(rows);
        rows.forEach(row => planningBufferEnd(row.endDate, row.bufferDays, row.calendarMode, body.plan));
        const saved = current ? await tx.projectWorkCalendar.update({ where: { organizationId_projectId: { organizationId: req.tenantId!, projectId: id }, version: body.version }, data: { ...body.plan, version: { increment: 1 } } })
          : await tx.projectWorkCalendar.create({ data: { ...body.plan, projectId: id, organizationId: req.tenantId! } });
        await tx.projectWorkCalendarChange.create({ data: { organizationId: req.tenantId!, projectId: id, actorId: actor.id, version: saved.version, reason: body.reason, snapshot: { ...body.plan, version: saved.version } } });
        return { projectId: id, version: saved.version };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.post('/:id/tasks', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), body = taskBody(req.body, true);
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        const { actor, writable } = await context(tx, req, id);
        if (!writable) throw new ProjectInputError('project_tasks_read_only', 409);
        const predecessorIds = taskPredecessors(Object.hasOwn(body.input, 'predecessorIds') ? body.input.predecessorIds : []);
        const fingerprint = taskFingerprint(body.plan!, predecessorIds, body.input.calendarVersion);
        const previous = await tx.projectTask.findUnique({ where: { organizationId_createdBy_requestKey: { organizationId: req.tenantId!, createdBy: actor.id, requestKey: body.requestKey! } } });
        if (previous) {
          if (previous.projectId !== id || previous.fingerprint !== fingerprint) throw new ProjectInputError('project_task_request_conflict', 409);
          return { taskId: previous.id, version: previous.version };
        }
        await assignable(tx, req.tenantId!, id, body.plan!.assigneeId);
        await requireSection(tx, req.tenantId!, id, body.plan!.sectionId);
        const calendar = await readCalendar(tx, req.tenantId!, id);
        checkCalendar(body.plan!, body.input, calendar, true);
        const rows = await graphRows(tx, req.tenantId!, id);
        const graph = taskGraph([...rows, { id: '__new_task__', ...body.plan!, status: 'TODO', predecessorIds }]);
        if (predecessorIds.some(key => graph.get(key)?.status === 'CANCELLED')) throw new ProjectInputError('project_task_predecessor_cancelled', 409);
        const saved = await tx.projectTask.create({ data: { ...body.plan!, projectId: id, organizationId: req.tenantId!, createdBy: actor.id, requestKey: body.requestKey!, fingerprint } });
        if (predecessorIds.length) await tx.projectTaskDependency.createMany({ data: predecessorIds.map(predecessorId => ({ organizationId: req.tenantId!, projectId: id, taskId: saved.id, predecessorId })) });
        await tx.projectTaskChange.create({ data: { organizationId: req.tenantId!, taskId: saved.id, actorId: actor.id, version: saved.version, reason: body.reason, snapshot: journalSnapshot({ ...saved, predecessorIds }, calendar) } });
        return { taskId: saved.id, version: saved.version };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.patch('/:id/tasks/:taskId', async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), taskId = projectId(req.params.taskId), body = taskBody(req.body, false, !manager(req));
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        const { actor, writable } = await context(tx, req, id);
        if (!writable) throw new ProjectInputError('project_tasks_read_only', 409);
        const stored = await tx.projectTask.findUnique({ where: { id: taskId, organizationId: req.tenantId }, include: { predecessors, assignee: { include: { user: { select: person } } } } });
        const current = stored ? node(stored) : null;
        if (!current || current.projectId !== id || (!manager(req) && current.assigneeId !== actor.id)) throw new ProjectInputError('project_task_not_found', 404);
        if (current.version !== body.version) throw new ProjectInputError('project_task_conflict', 409);
        if (!manager(req) && (!available(current.assignee) || ['DONE', 'CANCELLED'].includes(current.status))) throw new ProjectInputError('project_task_status_read_only', 409);
        const plan = taskPlan(body.input, current);
        const calendar = await readCalendar(tx, req.tenantId!, id);
        checkCalendar(plan, body.input, calendar, Object.keys(body.input).some(key => !['version', 'reason', 'status'].includes(key)));
        if (Object.hasOwn(body.input, 'assigneeId')) await assignable(tx, req.tenantId!, id, plan.assigneeId);
        if (Object.hasOwn(body.input, 'sectionId')) await requireSection(tx, req.tenantId!, id, plan.sectionId);
        const status = (body.input.status ?? current.status) as typeof current.status;
        const predecessorIds = Object.hasOwn(body.input, 'predecessorIds') ? taskPredecessors(body.input.predecessorIds) : current.predecessorIds;
        const proposed = { id: taskId, ...plan, status, predecessorIds }, rows = await graphRows(tx, req.tenantId!, id);
        const graph = taskGraph(rows.map(row => row.id === taskId ? proposed : row));
        if (predecessorIds.some(key => !current.predecessorIds.includes(key) && graph.get(key)?.status === 'CANCELLED')) throw new ProjectInputError('project_task_predecessor_cancelled', 409);
        const dependenciesChanged = JSON.stringify(predecessorIds) !== JSON.stringify(current.predecessorIds);
        if (['IN_PROGRESS', 'DONE'].includes(status) && (status !== current.status || dependenciesChanged) && taskDependencyState(proposed, graph, calendar).blocked) throw new ProjectInputError('project_task_predecessors_unfinished', 409);
        if (JSON.stringify(taskSnapshot({ ...plan, status, predecessorIds })) === JSON.stringify(taskSnapshot(current))) return { taskId, version: current.version };
        const saved = await tx.projectTask.update({ where: { id: taskId, organizationId: req.tenantId, version: body.version }, data: { ...plan, status, version: { increment: 1 } } });
        if (dependenciesChanged) {
          await tx.projectTaskDependency.deleteMany({ where: { organizationId: req.tenantId!, projectId: id, taskId } });
          if (predecessorIds.length) await tx.projectTaskDependency.createMany({ data: predecessorIds.map(predecessorId => ({ organizationId: req.tenantId!, projectId: id, taskId, predecessorId })) });
        }
        await tx.projectTaskChange.create({ data: { organizationId: req.tenantId!, taskId, actorId: actor.id, version: saved.version, reason: body.reason, snapshot: journalSnapshot({ ...saved, predecessorIds }, calendar) } });
        return { taskId, version: saved.version };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  return router;
}
