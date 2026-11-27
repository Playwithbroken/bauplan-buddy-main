import { Router, type Request, type Response, type NextFunction } from 'express';
import { positionTitleFields, verifiedPurchaseUnitCost } from '@bauplan/common';
import { Prisma, readMaterialExperienceBasis, type PrismaClient } from '@bauplan/database';
import { requireProcurementPermission, type ProcurementRequest } from '../middleware/context';
import { PurchaseSectionError, purchaseSectionId } from '../domain/projectPurchaseSections';

const byPosition = '/projects/:id/material-experience/:positionId';
const searchPath = '/calculation-material-experience';
const readOptions = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 };
const invalid = () => new PurchaseSectionError(400, 'material_experience_input_invalid');
const conflict = () => new PurchaseSectionError(409, 'material_experience_changed');
function positionScope(req: ProcurementRequest) {
  const { id: projectId, positionId: quoteItemId } = req.params;
  if (!purchaseSectionId(projectId) || !purchaseSectionId(quoteItemId) || Object.keys(req.query).length) throw invalid();
  return { organizationId: req.tenantId!, projectId, quoteItemId };
}
async function actor(tx: Prisma.TransactionClient, req: ProcurementRequest) {
  const user = await tx.user.findFirst({ where: {
    organizationId: req.tenantId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE',
  }, select: { id: true } });
  if (!user) throw new PurchaseSectionError(403, 'material_experience_permission_denied');
  return user.id;
}
function presentCandidate(value: Awaited<ReturnType<typeof readMaterialExperienceBasis>>) {
  if (!value) return null;
  const { projectNumber, quoteNumber, position, unit, quantity, materialNet, materialPerUnit, fingerprint } = value;
  return { projectNumber, quoteNumber, position, unit, quantity, materialNet, materialPerUnit, fingerprint,
    title: positionTitleFields(value.metadata).title ?? value.title, evidenceCount: value.evidence.length };
}
function change(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  const { action, fingerprint, expectedVersion, reason, materialConfirmed } = value as Record<string, unknown>;
  if (Object.keys(value).some(key => !['action', 'fingerprint', 'expectedVersion', 'reason', 'materialConfirmed'].includes(key)) ||
    typeof expectedVersion !== 'number' || !Number.isInteger(expectedVersion) || expectedVersion < 0 || expectedVersion >= 2147483647 ||
    typeof reason !== 'string' || reason.trim().length < 5 || reason.trim().length > 500 || /[\x00-\x1f\x7f]/.test(reason) ||
    (action === 'APPROVE' ? materialConfirmed !== true || typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint)
      : action !== 'REVOKE' || fingerprint !== undefined || materialConfirmed !== undefined)) throw invalid();
  return { action, fingerprint, expectedVersion, reason: reason.trim() };
}

export function createMaterialExperienceRouter(db: PrismaClient): Router {
  const router = Router();
  router.use([byPosition, searchPath], (_req, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store'); next();
  }, requireProcurementPermission('PROJECT_COST_READ'));
  router.get(searchPath, async (req: ProcurementRequest, res, next) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    if (search.length < 2 || search.length > 100 || Object.keys(req.query).length !== 1 || /[\x00-\x1f\x7f]/.test(search)) return next(invalid());
    try {
      const organizationId = req.tenantId!;
      const data = await db.$transaction(async tx => {
        await actor(tx, req);
        const saved = await tx.projectMaterialExperience.findMany({ where: {
          organizationId, revokedAt: null, project: { status: 'COMPLETED' },
          title: { contains: search.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' },
        }, orderBy: [{ approvedAt: 'desc' }, { id: 'asc' }], take: 26 });
        const results = [];
        for (const row of saved.slice(0, 25)) {
          const basis = await readMaterialExperienceBasis(tx, organizationId, row.projectId, row.quoteItemId, verifiedPurchaseUnitCost);
          const verified = presentCandidate(basis);
          if (basis && verified?.fingerprint === row.fingerprint) results.push({
            ...verified, description: basis.description, id: row.id, approvedAt: row.approvedAt.toISOString(),
          });
        }
        return { organizationId, results, hasMore: saved.length > 25 };
      }, readOptions);
      return res.json({ data });
    } catch (error) { return next(error); }
  });
  router.get(byPosition, async (req: ProcurementRequest, res, next) => {
    try {
      const key = positionScope(req);
      const data = await db.$transaction(async tx => {
        await actor(tx, req);
        const selected = await tx.project.findFirst({ where: { id: key.projectId, organizationId: key.organizationId }, select: { id: true } });
        if (!selected) throw new PurchaseSectionError(404, 'project_not_found');
        const candidate = presentCandidate(await readMaterialExperienceBasis(tx, key.organizationId, key.projectId, key.quoteItemId, verifiedPurchaseUnitCost));
        const saved = await tx.projectMaterialExperience.findUnique({ where: { organizationId_projectId_quoteItemId: key } });
        return { organizationId: key.organizationId, projectId: key.projectId, positionId: key.quoteItemId, candidate,
          version: saved?.version ?? 0, state: !saved ? 'NONE' : saved.revokedAt ? 'REVOKED' :
            candidate?.fingerprint === saved.fingerprint ? 'APPROVED' : 'STALE' };
      }, readOptions);
      return res.json({ data });
    } catch (error) { return next(error); }
  });
  router.post(byPosition, async (req: ProcurementRequest, res, next) => {
    try {
      const key = positionScope(req);
      const input = change(req.body);
      const data = await db.$transaction(async tx => {
        const userId = await actor(tx, req);
        const [project] = await tx.$queryRaw<{ id: string }[]>`
          SELECT "id" FROM "Project" WHERE "organizationId" = ${key.organizationId} AND "id" = ${key.projectId} FOR UPDATE`;
        if (!project) throw new PurchaseSectionError(404, 'project_not_found');
        const where = { organizationId_projectId_quoteItemId: key };
        const before = await tx.projectMaterialExperience.findUnique({ where });
        if ((before?.version ?? 0) !== input.expectedVersion) throw conflict();
        const version = input.expectedVersion + 1;
        const now = new Date();
        const basis = input.action === 'APPROVE' ?
          await readMaterialExperienceBasis(tx, key.organizationId, key.projectId, key.quoteItemId, verifiedPurchaseUnitCost) : null;
        if (input.action === 'APPROVE' && (!basis || basis.fingerprint !== input.fingerprint)) throw conflict();
        if (basis) {
          const after = { title: positionTitleFields(basis.metadata).title ?? basis.title, fingerprint: basis.fingerprint,
            approvedBy: userId, approvedAt: now, reason: input.reason, version, revokedAt: null };
          await tx.projectMaterialExperience.upsert({ where, create: { ...key, ...after }, update: after });
        } else {
          if (!before || before.revokedAt) throw conflict();
          await tx.projectMaterialExperience.update({ where, data: { revokedAt: now, version } });
        }
        await tx.auditLog.create({ data: {
          organizationId: key.organizationId, userId, action: 'PROJECT_MATERIAL_EXPERIENCE_' + input.action,
          resource: 'ProjectMaterialExperience', resourceId: key.quoteItemId,
          changes: { projectId: key.projectId, reason: input.reason, version,
            ...(basis ? { fingerprint: basis.fingerprint, materialPerUnit: basis.materialPerUnit,
              quantity: basis.quantity, materialNet: basis.materialNet, evidence: basis.evidence } : {}) },
        } });
        return { projectId: key.projectId, positionId: key.quoteItemId, version };
      }, { ...readOptions, isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.json({ data });
    } catch (error) { return next(error); }
  });
  router.use([byPosition, searchPath], (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof PurchaseSectionError) return res.status(error.status).json({ error: error.code });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return res.status(409).json({ error: 'material_experience_changed' });
    return res.status(503).json({ error: 'material_experience_unavailable' });
  });
  return router;
}
