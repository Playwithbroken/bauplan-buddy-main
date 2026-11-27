import { Router } from 'express';
import { Prisma, type PrismaClient } from '@bauplan/database';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { ProjectInputError, projectId } from '../domain/projectRecord';
import { agendaDay } from '../domain/agenda';
import { projectHours } from '../domain/projectHours';
import { projectSectionLabor } from '../domain/projectSectionLabor';
import { adjustmentLimit } from '../domain/projectCostAdjustments';

export function createProjectHoursRouter(db: PrismaClient): Router {
  const router = Router();
  router.get('/:id/hours-comparison', requireProjectRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      if (!req.tenantId || !req.actorId || !req.actorRole) throw new ProjectInputError('project_context_required', 401);
      const id = projectId(req.params.id);
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        const actor = await tx.user.findFirst({ where: { organizationId: req.tenantId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
        if (!actor) throw new ProjectInputError('project_permission_denied', 403);
        const project = await tx.project.findUnique({ where: { organizationId: req.tenantId, id }, select: { id: true } });
        if (!project) throw new ProjectInputError('project_not_found', 404);
        const self = req.actorRole === 'USER';
        const tasks = await tx.projectTask.findMany({ where: { organizationId: req.tenantId, projectId: id, ...(self ? { assigneeId: actor.id } : {}) },
          select: { id: true, status: true, plannedMinutes: true }, take: 1001 });
        const entries = await tx.projectLaborEntry.findMany({ where: { organizationId: req.tenantId, projectId: id, ...(self ? { employeeId: actor.id } : {}) },
          select: { id: true, status: true, minutes: true, workDate: true, approvedAt: true, cancelledAt: true }, take: 10001 });
        const asOfDate = agendaDay();
        return { schemaVersion: 1, source: 'central_project_hours', organizationId: req.tenantId, projectId: id, viewerId: req.actorId, scope: self ? 'SELF' : 'PROJECT',
          generatedAt: new Date().toISOString(), asOfDate, planBasis: 'CURRENT_NON_CANCELLED_TASK_ESTIMATES', actualBasis: 'APPROVED_PROJECT_LABOR_ENTRIES',
          attribution: 'PROJECT_ONLY_NO_TASK_MATCH', ...projectHours(tasks, entries, asOfDate) };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
      return res.json({ data });
    } catch (error) {
      return res.status(error instanceof ProjectInputError ? error.status : 503).json({ error: error instanceof ProjectInputError ? error.code : 'project_hours_unavailable' });
    }
  });
  router.get('/:id/section-labor', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const { tenantId: organizationId, actorId: viewerId, actorRole } = req;
      if (!organizationId || !viewerId || !actorRole) throw new ProjectInputError('project_context_required', 401);
      const id = projectId(req.params.id);
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: viewerId, role: actorRole, status: 'ACTIVE' }, select: { id: true } });
        if (!actor) throw new ProjectInputError('project_permission_denied', 403);
        const project = await tx.project.findUnique({ where: { organizationId, id }, select: { id: true } });
        if (!project) throw new ProjectInputError('project_not_found', 404);
        const where = { organizationId, projectId: id };
        const sections = await tx.projectSection.findMany({
          where, select: { id: true, name: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }], take: 1001,
        });
        const tasks = await tx.projectTask.findMany({
          where, select: { id: true, status: true, plannedMinutes: true, sectionId: true }, take: 1001,
        });
        const entries = await tx.projectLaborEntry.findMany({
          where, take: 10001, select: { id: true, status: true, minutes: true, workDate: true, sectionId: true,
            sectionCapturedAt: true, approvedAt: true, approvedBy: true, cancelledAt: true,
            hourlyCostRate: true, laborCost: true, currency: true },
        });
        const adjustments = await tx.projectCostAdjustment.findMany({
          where: { ...where, cancelledAt: null },
          select: { id: true, sectionId: true, netAmount: true }, take: adjustmentLimit + 1,
        });
        return {
          schemaVersion: 1, source: 'central_project_section_labor', organizationId, projectId: id, viewerId, currency: 'EUR',
          ...projectSectionLabor(sections, tasks, entries, new Date(), adjustments),
        };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
      return res.json({ data });
    } catch (error) {
      return res.status(error instanceof ProjectInputError ? error.status : 503)
        .json({ error: error instanceof ProjectInputError ? error.code : 'project_section_labor_unavailable' });
    }
  });
  return router;
}
