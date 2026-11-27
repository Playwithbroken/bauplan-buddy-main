import { Router } from 'express';
import { Prisma, type PrismaClient } from '@bauplan/database';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { LaborError, berlinDate, identifier, minutes, presentLabor, workDate } from '../domain/projectLabor';

export function createPersonalLaborRouter(db: PrismaClient): Router {
  const router = Router();
  router.get('/:id/my-labor', requireProjectRole('USER'), async (req: OrganizationRequest, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      if (!req.tenantId || !req.actorId) throw new LaborError('labor_context_required', 401);
      if (Object.keys(req.query).length) throw new LaborError('labor_query_invalid');
      const id = identifier(req.params.id);
      const data = await db.$transaction(async tx => {
        const actor = await tx.user.findFirst({ where: { organizationId: req.tenantId, supabaseId: req.actorId, role: 'USER', status: 'ACTIVE' }, select: { id: true } });
        if (!actor) throw new LaborError('labor_actor_unavailable', 403);
        const project = await tx.project.findUnique({ where: { id, organizationId: req.tenantId }, select: { archivedAt: true, status: true } });
        if (!project) throw new LaborError('project_not_found', 404);
        const member = await tx.projectTeamMember.findUnique({ where: { organizationId_projectId_userId: { organizationId: req.tenantId!, projectId: id, userId: actor.id } } });
        const canCreate = !!member && !member.removedAt && !project.archivedAt && project.status !== 'CANCELLED';
        const entries = await tx.projectLaborEntry.findMany({ where: { organizationId: req.tenantId, projectId: id, employeeId: actor.id },
          select: { id: true, projectId: true, employeeId: true, employeeName: true, workDate: true, minutes: true, activity: true, status: true, version: true,
            createdAt: true, approvedAt: true, cancelledAt: true, cancellationReason: true, createdBy: true, requestKey: true }, orderBy: [{ workDate: 'desc' }, { id: 'asc' }], take: 10001 });
        const tasks = canCreate ? await tx.projectTask.findMany({ where: { organizationId: req.tenantId, projectId: id, assigneeId: actor.id, status: { not: 'CANCELLED' } },
          select: { id: true, title: true, status: true }, orderBy: { id: 'asc' }, take: 1001 }) : [];
        if (entries.length > 10000 || tasks.length > 1000) throw new LaborError('personal_labor_limit', 503);
        let approvedMinutes = 0, pendingMinutes = 0;
        for (const entry of entries) {
          try {
            workDate(entry.workDate.toISOString().slice(0, 10)); minutes(entry.minutes);
            if (!['PENDING', 'APPROVED', 'CANCELLED'].includes(entry.status)
              || (entry.status === 'APPROVED' && !entry.approvedAt) || (entry.status === 'PENDING' && entry.approvedAt)
              || (entry.status === 'CANCELLED' ? !entry.cancelledAt || !entry.cancellationReason?.trim() : entry.cancelledAt !== null || entry.cancellationReason !== null)) throw new Error('invalid');
          } catch { throw new LaborError('personal_labor_source_invalid', 503); }
          if (entry.status === 'APPROVED') approvedMinutes += entry.minutes;
          if (entry.status === 'PENDING') pendingMinutes += entry.minutes;
        }
        return { schemaVersion: 1, source: 'central_personal_labor', scope: 'SELF', organizationId: req.tenantId, projectId: id, viewerId: req.actorId, employeeId: actor.id,
          asOfDate: berlinDate(), generatedAt: new Date().toISOString(), canCreate, approvedMinutes, pendingMinutes,
          tasks: tasks.map(task => ({ id: task.id, title: task.title, status: task.status })),
          entries: entries.map(entry => ({ ...presentLabor(entry, false), ownRequestKey: entry.createdBy === actor.id ? entry.requestKey : null, canCancel: entry.status === 'PENDING' })) };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
      return res.json({ data });
    } catch (error) { return res.status(error instanceof LaborError ? error.status : 503).json({ error: error instanceof LaborError ? error.code : 'personal_labor_unavailable' }); }
  });
  return router;
}
