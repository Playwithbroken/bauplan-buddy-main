import { Router, type Response } from 'express';
import { Prisma, type PrismaClient } from '@bauplan/database';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { ProjectInputError, customerInclude, presentProject, projectDateRange, projectFields, projectId, projectStatus } from '../domain/projectRecord';
import { createProjectTeamRouter } from './projectTeam';
import { createProjectTasksRouter } from './projectTasks';
import { createProjectTaskPresenceRouter } from './projectTaskPresence';
import { taskSummary } from '../domain/projectTask';
import { createProjectCapacityRouter } from './projectCapacity';
import { createProjectHoursRouter } from './projectHours';
import { createTaskHoursRouter } from './taskHours';
import { createPersonalLaborRouter } from './personalLabor';

const transactionOptions = { timeout: 30000, isolationLevel: Prisma.TransactionIsolationLevel.Serializable };
const failure = (res: Response, error: unknown) => {
  if (error instanceof ProjectInputError) return res.status(error.status).json({ error: error.code });
  const code = (error as { code?: string })?.code;
  if (code === 'P2025') return res.status(404).json({ error: 'project_not_found' });
  if (['P2002', 'P2003', 'P2034'].includes(code ?? '')) return res.status(409).json({ error: 'project_conflict' });
  return res.status(503).json({ error: 'project_service_unavailable' });
};
async function actor(tx: Prisma.TransactionClient, req: OrganizationRequest) {
  const found = await tx.user.findFirst({ where: { organizationId: req.tenantId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
  if (!found) throw new ProjectInputError('project_permission_denied', 403);
  return found;
}
async function activeCustomer(tx: Prisma.TransactionClient, organizationId: string, customerId: string) {
  const found = await tx.businessPartner.findFirst({ where: { id: customerId, organizationId, roles: { has: 'CUSTOMER' }, status: 'ACTIVE' }, select: { id: true } });
  if (!found) throw new ProjectInputError('customer_not_active', 409);
}
async function matchingQuote(tx: Prisma.TransactionClient, organizationId: string, customerId: string, quoteId: string | null) {
  if (!quoteId) return;
  const found = await tx.quote.findFirst({ where: { id: quoteId, organizationId, customerId }, select: { id: true } });
  if (!found) throw new ProjectInputError('project_quote_not_available', 409);
}
async function nextNumber(tx: Prisma.TransactionClient) {
  // Project.number is currently globally unique, also used by quote conversion.
  // Read the maximum, not row count (deleting an old project must not reuse a number).
  const prefix = `PRJ-${new Date().getFullYear()}-`;
  const rows = await tx.project.findMany({ where: { number: { startsWith: prefix } }, select: { number: true } });
  const maximum = rows.reduce((max, row) => {
    const suffix = row.number.slice(prefix.length);
    return /^\d+$/.test(suffix) ? Math.max(max, Number(suffix)) : max;
  }, 0);
  if (!Number.isSafeInteger(maximum + 1)) throw new ProjectInputError('project_number_unavailable', 503);
  return `${prefix}${String(maximum + 1).padStart(4, '0')}`;
}

// Injection keeps HTTP contract tests on the production handlers without a real DB.
export function createProjectRouter(db: PrismaClient): Router {
  const router = Router();
  router.use(createProjectTeamRouter(db));
  router.use(createProjectTaskPresenceRouter(db));
  router.use(createProjectTasksRouter(db));
  router.use(createProjectCapacityRouter(db));
  router.use(createProjectHoursRouter(db));
  router.use(createTaskHoursRouter(db));
  router.use(createPersonalLaborRouter(db));
  router.use((req: OrganizationRequest, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!req.tenantId || !req.actorId || !req.actorRole) return res.status(401).json({ error: 'project_context_required' });
    return next();
  });
  router.get('/', async (req: OrganizationRequest, res) => {
    try {
      if (Object.keys(req.query).some(key => !['status', 'customerId', 'search', 'archive'].includes(key))) throw new ProjectInputError('project_query_invalid');
      const filters: Prisma.ProjectWhereInput = { organizationId: req.tenantId };
      const archive = req.query.archive ?? 'active';
      if (!['active', 'include', 'only'].includes(archive as string)) throw new ProjectInputError('project_query_invalid');
      if (archive !== 'include') filters.archivedAt = archive === 'only' ? { not: null } : null;
      if (req.query.status !== undefined) filters.status = projectStatus(req.query.status);
      if (req.query.customerId !== undefined) filters.customerId = projectId(req.query.customerId);
      if (req.query.search !== undefined) {
        if (typeof req.query.search !== 'string' || req.query.search.length > 200) throw new ProjectInputError('project_query_invalid');
        const contains = req.query.search.trim();
        filters.OR = [{ name: { contains, mode: 'insensitive' } }, { number: { contains, mode: 'insensitive' } }];
      }
      const projects = await db.$transaction(async tx => {
        await actor(tx, req);
        return tx.project.findMany({ where: filters, include: { customer: customerInclude,
          ...(req.actorRole === 'USER' ? {} : { deliveryNotes: { select: { id: true } }, invoices: { select: { id: true, totalAmount: true } } }) }, orderBy: { createdAt: 'desc' } });
      }, transactionOptions);
      return res.json({ data: projects.map(project => presentProject(project, req.actorRole === 'ADMIN' || req.actorRole === 'MANAGER')) });
    } catch (error) { return failure(res, error); }
  });
  router.get('/:id/stats', async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id);
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        const currentActor = await actor(tx, req);
        const project = await tx.project.findUnique({ where: { id, organizationId: req.tenantId }, select: { id: true } });
        if (!project) throw new ProjectInputError('project_not_found', 404);
        const self = req.actorRole === 'USER';
        const appointments = await tx.companyAppointment.groupBy({ by: ['status'],
          where: { organizationId: req.tenantId, projectId: id, ...(self ? { OR: [
            { creatorId: currentActor.id }, { assignees: { some: { organizationId: req.tenantId, userId: currentActor.id } } },
          ] } : {}) }, _count: { _all: true } });
        const labor = await tx.projectLaborEntry.groupBy({ by: ['status'],
          where: { organizationId: req.tenantId, projectId: id, ...(self ? { employeeId: currentActor.id } : {}) }, _count: { _all: true } });
        const count = (rows: Array<{ status: string; _count: { _all: number } }>, status: string) => rows.find(row => row.status === status)?._count._all ?? 0;
        const teamMembers = await tx.projectTeamMember.count({ where: { organizationId: req.tenantId, projectId: id, removedAt: null,
          user: { is: { status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER', 'USER'] } } }, ...(self ? { userId: currentActor.id } : {}) } });
        const tasks = await taskSummary(tx, req.tenantId!, id, self ? currentActor.id : undefined);
        return { schemaVersion: 3, source: 'central_project_records', organizationId: req.tenantId, projectId: id,
          scope: self ? 'SELF' : 'PROJECT',
          // Neither appointment completion nor booked time measures construction progress.
          ...tasks, taskCompletionBasis: 'COUNT_OF_NON_CANCELLED_TASKS', teamMembers, progress: null,
          appointments: { scheduled: count(appointments, 'SCHEDULED'), completed: count(appointments, 'COMPLETED'), cancelled: count(appointments, 'CANCELLED') },
          laborEntries: { pending: count(labor, 'PENDING'), approved: count(labor, 'APPROVED'), cancelled: count(labor, 'CANCELLED') } };
      }, transactionOptions);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  for (const action of ['archive', 'restore'] as const) {
    router.post(`/:id/${action}`, requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
      try {
        const id = projectId(req.params.id);
        if (Object.keys(req.query).length || Array.isArray(req.body) || (req.body && Object.keys(req.body).length)) throw new ProjectInputError('project_body_invalid');
        const project = await db.$transaction(async tx => {
          await actor(tx, req);
          const current = await tx.project.findUnique({ where: { id, organizationId: req.tenantId }, include: { customer: customerInclude } });
          if (!current) throw new ProjectInputError('project_not_found', 404);
          const alreadyApplied = action === 'archive' ? current.archivedAt !== null : current.archivedAt === null;
          if (alreadyApplied) return current;
          return tx.project.update({ where: { id, organizationId: req.tenantId },
            data: { archivedAt: action === 'archive' ? new Date() : null }, include: { customer: customerInclude } });
        }, transactionOptions);
        return res.json({ data: presentProject(project) });
      } catch (error) { return failure(res, error); }
    });
  }
  router.get('/:id', async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id);
      const project = await db.$transaction(async tx => {
        await actor(tx, req);
        return tx.project.findUnique({ where: { id, organizationId: req.tenantId }, include: { customer: customerInclude,
          ...(req.actorRole === 'USER' ? {} : { quote: { include: { items: true } }, deliveryNotes: { include: { items: true } }, invoices: { include: { items: true } } }) } });
      }, transactionOptions);
      if (!project) throw new ProjectInputError('project_not_found', 404);
      return res.json({ data: presentProject(project, req.actorRole === 'ADMIN' || req.actorRole === 'MANAGER') });
    } catch (error) { return failure(res, error); }
  });
  router.post('/', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const fields = projectFields(req.body, true);
      const project = await db.$transaction(async tx => {
        await actor(tx, req);
        await activeCustomer(tx, req.tenantId!, fields.customerId!);
        await matchingQuote(tx, req.tenantId!, fields.customerId!, fields.quoteId ?? null);
        return tx.project.create({ data: { ...fields, name: fields.name!, customerId: fields.customerId!,
          number: await nextNumber(tx), organizationId: req.tenantId! }, include: { customer: customerInclude } });
      }, transactionOptions);
      return res.status(201).json({ data: presentProject(project) });
    } catch (error) { return failure(res, error); }
  });
  router.patch('/:id', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), fields = projectFields(req.body, false);
      const project = await db.$transaction(async tx => {
        await actor(tx, req);
        const current = await tx.project.findUnique({ where: { id, organizationId: req.tenantId }, select: { customerId: true, quoteId: true, startDate: true, endDate: true } });
        if (!current) throw new ProjectInputError('project_not_found', 404);
        projectDateRange(fields.startDate === undefined ? current.startDate : fields.startDate,
          fields.endDate === undefined ? current.endDate : fields.endDate);
        if (fields.customerId !== undefined) {
          await activeCustomer(tx, req.tenantId!, fields.customerId);
          await matchingQuote(tx, req.tenantId!, fields.customerId, current.quoteId);
        }
        return tx.project.update({ where: { id, organizationId: req.tenantId }, data: fields, include: { customer: customerInclude } });
      }, transactionOptions);
      return res.json({ data: presentProject(project) });
    } catch (error) { return failure(res, error); }
  });
  router.delete('/:id', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id);
      if (Object.keys(req.query).length || (req.body && Object.keys(req.body).length)) throw new ProjectInputError('project_body_invalid');
      await db.$transaction(async tx => { await actor(tx, req); await tx.project.delete({ where: { id, organizationId: req.tenantId } }); }, transactionOptions);
      return res.status(204).send();
    } catch (error) { return failure(res, error); }
  });
  return router;
}
