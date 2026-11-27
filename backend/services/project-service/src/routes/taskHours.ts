import { Router } from 'express';
import { Prisma, type PrismaClient } from '@bauplan/database';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { ProjectInputError, projectId } from '../domain/projectRecord';
import { agendaDay } from '../domain/agenda';
import { taskHours } from '../domain/taskHours';

export function createTaskHoursRouter(db: PrismaClient): Router {
  const router = Router();
  router.get('/:id/task-hours', requireProjectRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      if (!req.tenantId || !req.actorId || !req.actorRole) throw new ProjectInputError('project_context_required', 401);
      const id = projectId(req.params.id);
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        const actor = await tx.user.findFirst({ where: { organizationId: req.tenantId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
        if (!actor) throw new ProjectInputError('project_permission_denied', 403);
        if (!await tx.project.findUnique({ where: { id, organizationId: req.tenantId }, select: { id: true } })) throw new ProjectInputError('project_not_found', 404);
        const self = req.actorRole === 'USER';
        const tasks = await tx.projectTask.findMany({ where: { organizationId: req.tenantId, projectId: id, ...(self ? { assigneeId: actor.id } : {}) }, select: { id: true, title: true, status: true, plannedMinutes: true }, take: 1001 });
        const entries = await tx.projectLaborEntry.findMany({ where: { organizationId: req.tenantId, projectId: id, ...(self ? { employeeId: actor.id } : {}) }, select: { id: true, taskId: true, minutes: true, status: true, workDate: true, approvedAt: true, cancelledAt: true }, take: 10001 });
        const asOfDate = agendaDay();
        return { schemaVersion: 1, source: 'central_task_hours', organizationId: req.tenantId, projectId: id, viewerId: req.actorId, scope: self ? 'SELF' : 'PROJECT', asOfDate,
          generatedAt: new Date().toISOString(), attribution: 'EXPLICIT_IMMUTABLE_TASK_ID', ...taskHours(tasks, entries, asOfDate, self) };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
      return res.json({ data });
    } catch (error) {
      return res.status(error instanceof ProjectInputError ? error.status : 503).json({ error: error instanceof ProjectInputError ? error.code : 'task_hours_unavailable' });
    }
  });
  return router;
}
