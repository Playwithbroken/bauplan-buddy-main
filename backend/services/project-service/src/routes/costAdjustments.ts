import { Router, type Response } from 'express';
import { Prisma, type ProjectStatus, type PrismaClient } from '@bauplan/database';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { AdjustmentError, adjustmentIdentifier, adjustmentLimit, parseAdjustmentChange, parseAdjustmentCreate, presentCostAdjustment } from '../domain/projectCostAdjustments';
import { berlinDate } from '../domain/projectLabor';

type Scope = { organizationId: string; projectId: string; actorId: string; role: 'ADMIN' | 'MANAGER' };
const path = '/:id/cost-adjustments';
const txOptions = { timeout: 30000 };
const writable = (project: { status: ProjectStatus; archivedAt: Date | null }) => !project.archivedAt && project.status !== 'CANCELLED';

function scopeFrom(req: OrganizationRequest): Scope {
  if (!req.actorId || !req.tenantId || (req.actorRole !== 'ADMIN' && req.actorRole !== 'MANAGER')) {
    throw new AdjustmentError('project_adjustment_actor_unavailable', 403);
  }
  if (Object.keys(req.query).length) throw new AdjustmentError('project_adjustment_input_invalid');
  return { organizationId: req.tenantId, projectId: adjustmentIdentifier(req.params.id), actorId: req.actorId, role: req.actorRole };
}

async function findActor(tx: Prisma.TransactionClient, scope: Scope) {
  const actor = await tx.user.findFirst({ where: { organizationId: scope.organizationId, supabaseId: scope.actorId, status: 'ACTIVE', role: scope.role }, select: { id: true } });
  if (!actor) throw new AdjustmentError('project_adjustment_actor_unavailable', 403);
  return actor.id;
}

async function lockProject(tx: Prisma.TransactionClient, organizationId: string, projectId: string) {
  // Serialize mutations and archive/status changes against the same project row.
  const [project] = await tx.$queryRaw<{ status: ProjectStatus; archivedAt: Date | null }[]>`
    SELECT status, "archivedAt" FROM "Project" WHERE "organizationId" = ${organizationId} AND "id" = ${projectId} FOR UPDATE`;
  if (!project) throw new AdjustmentError('project_not_found', 404);
  return project;
}

function failure(res: Response, error: unknown) {
  if (error instanceof AdjustmentError) return res.status(error.status).json({ error: error.code });
  return res.status(503).json({ error: 'project_adjustments_unavailable' });
}

async function verifySection(tx: Prisma.TransactionClient, { organizationId, projectId }: Scope, sectionId: string | null | undefined) {
  if (sectionId && !await tx.projectSection.findUnique({
    where: { organizationId_projectId_id: { organizationId, projectId, id: sectionId } }, select: { id: true },
  })) throw new AdjustmentError('project_adjustment_section_unavailable', 422);
}

export function createCostAdjustmentRouter(db: PrismaClient): Router {
  const router = Router();
  router.use(path, (_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); }, requireProjectRole('ADMIN', 'MANAGER'));
  router.get(path, async (req: OrganizationRequest, res) => {
    try {
      const scope = scopeFrom(req);
      const { organizationId, projectId } = scope;
      const report = await db.$transaction(async tx => {
        await findActor(tx, scope);
        const project = await tx.project.findUnique({ where: { organizationId_id: { organizationId, id: projectId } },
          select: { status: true, archivedAt: true } });
        if (!project) throw new AdjustmentError('project_not_found', 404);
        const sections = await tx.projectSection.findMany({
          where: { organizationId, projectId }, select: { id: true, name: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }], take: 1001,
        });
        const rows = await tx.projectCostAdjustment.findMany({ where: { organizationId, projectId },
          orderBy: [{ costDate: 'desc' }, { createdAt: 'desc' }, { id: 'asc' }], take: adjustmentLimit + 1 });
        if (rows.length > adjustmentLimit || sections.length > 1000) throw new AdjustmentError('project_adjustment_limit', 503);
        const now = new Date();
        const asOfDate = berlinDate(now);
        const entries = rows.map(presentCostAdjustment);
        if (entries.some(row => row.costDate > asOfDate || !/^20\d{2}-\d{2}-\d{2}$/.test(row.costDate))) {
          throw new AdjustmentError('project_adjustments_unavailable', 503);
        }
        const total = rows.reduce((sum, row) => row.cancelledAt ? sum : sum.plus(row.netAmount), new Prisma.Decimal(0));
        return { schemaVersion: 1, organizationId, projectId, currency: 'EUR', asOfDate, generatedAt: now.toISOString(),
          canWrite: writable(project), netAmount: total.toFixed(2), entries, sections };
      }, { ...txOptions, isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
      return res.json({ data: report });
    } catch (error) { return failure(res, error); }
  });
  router.post(path, async (req: OrganizationRequest, res) => {
    try {
      const scope = scopeFrom(req);
      const { organizationId, projectId } = scope;
      const input = parseAdjustmentCreate(req.body);
      const result = await db.$transaction(async tx => {
        const actor = await findActor(tx, scope);
        const project = await lockProject(tx, organizationId, projectId);
        const previous = await tx.projectCostAdjustment.findUnique({ where: {
          organizationId_projectId_createdBy_requestKey: { organizationId, projectId, createdBy: actor, requestKey: input.requestKey },
        } });
        if (previous) {
          if (previous.requestHash !== input.requestHash) throw new AdjustmentError('project_adjustment_request_conflict', 409);
          return { created: false, entry: presentCostAdjustment(previous) };
        }
        if (!writable(project)) throw new AdjustmentError('project_adjustment_read_only', 409);
        await verifySection(tx, scope, input.values.sectionId);
        const count = await tx.projectCostAdjustment.count({ where: { organizationId, projectId } });
        if (count >= adjustmentLimit) throw new AdjustmentError('project_adjustment_limit', 409);
        const row = await tx.projectCostAdjustment.create({ data: { organizationId, projectId, ...input.values,
          requestKey: input.requestKey, requestHash: input.requestHash, createdBy: actor, updatedBy: actor } });
        const entry = presentCostAdjustment(row);
        await tx.auditLog.create({ data: { organizationId, userId: actor, action: 'PROJECT_COST_ADJUSTMENT_CREATED',
          resource: 'ProjectCostAdjustment', resourceId: row.id, changes: { projectId, after: entry } } });
        return { created: true, entry };
      }, txOptions);
      return res.status(result.created ? 201 : 200).json({ data: result.entry });
    } catch (error) { return failure(res, error); }
  });
  const change = (action: 'edit' | 'cancel') => async (req: OrganizationRequest, res: Response) => {
    try {
      const scope = scopeFrom(req);
      const { organizationId, projectId } = scope;
      const id = adjustmentIdentifier(req.params.entryId);
      const input = parseAdjustmentChange(req.body, action);
      const result = await db.$transaction(async tx => {
        const actor = await findActor(tx, scope);
        const project = await lockProject(tx, organizationId, projectId);
        if (!writable(project)) throw new AdjustmentError('project_adjustment_read_only', 409);
        const entry = await tx.projectCostAdjustment.findFirst({ where: { id, organizationId, projectId } });
        if (!entry) throw new AdjustmentError('project_adjustment_not_found', 404);
        if (entry.version !== input.expectedVersion || entry.cancelledAt) throw new AdjustmentError('project_adjustment_version_conflict', 409);
        await verifySection(tx, scope, input.values?.sectionId);
        const updated = await tx.projectCostAdjustment.update({ where: { id }, data: {
          ...(input.values ?? { cancelledAt: new Date() }), version: { increment: 1 }, updatedBy: actor, changeReason: input.reason,
        } });
        const after = presentCostAdjustment(updated);
        await tx.auditLog.create({ data: { organizationId, userId: actor,
          action: action === 'cancel' ? 'PROJECT_COST_ADJUSTMENT_CANCELLED' : 'PROJECT_COST_ADJUSTMENT_EDITED',
          resource: 'ProjectCostAdjustment', resourceId: id, changes: { projectId, before: presentCostAdjustment(entry), after } } });
        return after;
      }, txOptions);
      return res.json({ data: result });
    } catch (error) { return failure(res, error); }
  };
  router.post(path + '/:entryId/edit', change('edit'));
  router.post(path + '/:entryId/cancel', change('cancel'));
  return router;
}
