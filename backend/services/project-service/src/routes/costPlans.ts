import { Router, type Response } from 'express';
import { Prisma, type PrismaClient, type ProjectCostPlan } from '@bauplan/database';
import { isCostPlanFingerprint, isCostPlanQuoteId, isProjectCostBasis, isProjectPlanAmount, isProjectQuoteBudgetSource, type ProjectQuoteBudgetSource } from '@bauplan/common';
import { requireProjectRole, type OrganizationRequest } from '../middleware/organization';
import { readProjectQuoteBudget } from '../domain/projectQuoteBudget';

const route = '/:id/cost-plan';
class PlanError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}
const fail = (res: Response, error: unknown) => error instanceof PlanError
  ? res.status(error.status).json({ error: error.code })
  : res.status(503).json({ error: 'project_cost_plan_unavailable' });
function scopeFrom(req: OrganizationRequest) {
  if (!req.tenantId || !req.actorId) throw new PlanError('project_cost_plan_actor_unavailable', 403);
  if (Object.keys(req.query).length || !isCostPlanQuoteId(req.params.id)) throw new PlanError('project_cost_plan_invalid');
  return { organizationId: req.tenantId, projectId: req.params.id };
}
async function actorFor(tx: Prisma.TransactionClient, req: OrganizationRequest) {
  const actor = await tx.user.findFirst({ where: {
    organizationId: req.tenantId, supabaseId: req.actorId, status: 'ACTIVE', role: req.actorRole,
  }, select: { id: true } });
  if (!actor) throw new PlanError('project_cost_plan_actor_unavailable', 403);
  return actor.id;
}
const canWrite = (project: { status: string; archivedAt: Date | null }) => !project.archivedAt && project.status !== 'CANCELLED';

function parseChange(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new PlanError('project_cost_plan_invalid');
  const { kind, amount, reason, basis, expectedVersion, quoteId, fingerprint } = value as Record<string, unknown>;
  if (typeof reason !== 'string' || reason.trim().length < 5 || reason.trim().length > 500 || /[\u0000-\u001f\u007f]/.test(reason)
    || typeof expectedVersion !== 'number' || !Number.isInteger(expectedVersion) || expectedVersion < 0 || expectedVersion >= 2147483647) {
    throw new PlanError('project_cost_plan_invalid');
  }
  if (kind === 'QUOTE_BUDGET') {
    if (Object.keys(value).some(key => !['kind', 'reason', 'expectedVersion', 'quoteId', 'fingerprint'].includes(key))
      || !isCostPlanQuoteId(quoteId) || !isCostPlanFingerprint(fingerprint)) throw new PlanError('project_cost_plan_invalid');
    return { kind, reason: reason.trim(), expectedVersion, quoteId, fingerprint } as const;
  }
  if (Object.keys(value).some(key => !['kind', 'amount', 'reason', 'basis', 'expectedVersion'].includes(key))
    || (kind !== 'BUDGET' && kind !== 'FORECAST') || !isProjectPlanAmount(amount)
    || (kind === 'BUDGET' ? basis != null : !isProjectCostBasis(basis))) throw new PlanError('project_cost_plan_invalid');
  return { kind, amount, reason: reason.trim(), expectedVersion, basis: isProjectCostBasis(basis) ? basis : null } as const;
}

function present(row: ProjectCostPlan | null) {
  if (!row) return null;
  const amount = row.amount.toFixed(2);
  if (!isProjectPlanAmount(amount) || (row.kind === 'FORECAST' ? !isProjectCostBasis(row.basis) : row.basis !== null)
    || (row.quoteBasis !== null && (row.kind !== 'BUDGET' || !isProjectQuoteBudgetSource(row.quoteBasis)))) {
    throw new PlanError('project_cost_plan_history_invalid', 503);
  }
  return { version: row.version, amount, reason: row.reason, confirmedAt: row.confirmedAt.toISOString(), basis: row.basis,
    ...(row.quoteBasis ? { quoteBasis: row.quoteBasis } : {}) };
}
async function readPlan(tx: Prisma.TransactionClient, where: { organizationId: string; projectId: string }, writable: boolean) {
  const orderBy = { version: 'desc' } as const;
  const [budget, forecast] = await Promise.all([
    tx.projectCostPlan.findFirst({ where: { ...where, kind: 'BUDGET' }, orderBy }),
    tx.projectCostPlan.findFirst({ where: { ...where, kind: 'FORECAST' }, orderBy }),
  ]);
  if (forecast && !budget) throw new PlanError('project_cost_plan_history_invalid', 503);
  return { schemaVersion: 1, ...where, currency: 'EUR', version: Math.max(budget?.version ?? 0, forecast?.version ?? 0),
    canWrite: writable, budget: present(budget), forecast: present(forecast) };
}

export function createCostPlanRouter(db: PrismaClient): Router {
  const router = Router();
  router.use(route, (_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); }, requireProjectRole('ADMIN', 'MANAGER'));
  router.get(route, async (req: OrganizationRequest, res) => {
    try {
      const where = scopeFrom(req);
      const data = await db.$transaction(async tx => {
        await actorFor(tx, req);
        const project = await tx.project.findUnique({ where: { organizationId_id: { organizationId: where.organizationId, id: where.projectId } },
          select: { status: true, archivedAt: true, quoteId: true, customerId: true } });
        if (!project) throw new PlanError('project_not_found', 404);
        const [plan, quoteProposal] = await Promise.all([
          readPlan(tx, where, canWrite(project)),
          readProjectQuoteBudget(tx, where.organizationId, project),
        ]);
        return { ...plan, quoteProposal };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
      return res.json({ data });
    } catch (error) { return fail(res, error); }
  });
  router.post(route, async (req: OrganizationRequest, res) => {
    try {
      const where = scopeFrom(req);
      const input = parseChange(req.body);
      const data = await db.$transaction(async tx => {
        const actor = await actorFor(tx, req);
        const [project] = await tx.$queryRaw<{ status: string; archivedAt: Date | null; quoteId: string | null; customerId: string }[]>`
          SELECT status, "archivedAt", "quoteId", "customerId" FROM "Project"
          WHERE "organizationId" = ${where.organizationId} AND "id" = ${where.projectId} FOR UPDATE`;
        if (!project) throw new PlanError('project_not_found', 404);
        if (!canWrite(project)) throw new PlanError('project_cost_plan_read_only', 409);
        const current = await readPlan(tx, where, true);
        if (input.expectedVersion !== current.version) throw new PlanError('project_cost_plan_version_conflict', 409);
        if (input.kind === 'FORECAST' && !current.budget) throw new PlanError('project_cost_plan_budget_required', 409);
        const quoteProposal = input.kind === 'QUOTE_BUDGET' ? await readProjectQuoteBudget(tx, where.organizationId, project) : null;
        const kind = input.kind === 'QUOTE_BUDGET' ? 'BUDGET' : input.kind;
        let quoteBasis: ProjectQuoteBudgetSource | undefined;
        let amount: string;
        if (input.kind === 'QUOTE_BUDGET') {
          if (current.budget) throw new PlanError('project_cost_plan_budget_exists', 409);
          if (!quoteProposal || quoteProposal.amount === null || quoteProposal.quoteId !== input.quoteId || quoteProposal.fingerprint !== input.fingerprint) {
            throw new PlanError('project_cost_plan_quote_basis_changed', 409);
          }
          const { quoteId, quoteNumber, fingerprint, positionCount } = quoteProposal;
          quoteBasis = { quoteId, quoteNumber, fingerprint, positionCount };
          amount = quoteProposal.amount;
        } else {
          amount = input.amount;
        }
        // Basis records the displayed values accepted for this estimate. Actual cost records stay in their source modules.
        const basis = input.kind === 'FORECAST' ? input.basis : null;
        const row = await tx.projectCostPlan.create({ data: { ...where, kind, amount, reason: input.reason,
          basis: basis ?? Prisma.DbNull, ...(quoteBasis ? { quoteBasis } : {}), version: current.version + 1, confirmedBy: actor } });
        await tx.auditLog.create({ data: { organizationId: where.organizationId, userId: actor, action: 'PROJECT_COST_PLAN_' + kind,
          resource: 'ProjectCostPlan', resourceId: row.id, changes: { projectId: where.projectId, kind, version: row.version,
            amount, reason: input.reason, ...(basis ? { basis } : {}), ...(quoteBasis ? { quoteBasis } : {}) },
        } });
        return { ...current, version: row.version, budget: kind === 'BUDGET' ? present(row) : current.budget,
          forecast: kind === 'FORECAST' ? present(row) : current.forecast, ...(quoteProposal ? { quoteProposal } : {}) };
      }, { timeout: 30000 });
      return res.status(201).json({ data });
    } catch (error) { return fail(res, error); }
  });
  return router;
}
