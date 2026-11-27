import { Router, type Response } from 'express';
import { Prisma, type PrismaClient } from '@bauplan/database';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { ProjectInputError, projectId } from '../domain/projectRecord';
import { agendaName } from '../domain/agenda';

const options = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 };
const personSelect = { id: true, firstName: true, lastName: true, email: true, role: true, status: true } as const;
const roles = ['ADMIN', 'MANAGER', 'USER'] as const;
const manager = (req: OrganizationRequest) => ['ADMIN', 'MANAGER'].includes(req.actorRole!);
const failure = (res: Response, error: unknown) => {
  if (error instanceof ProjectInputError) return res.status(error.status).json({ error: error.code });
  if (['P2002', 'P2003', 'P2025', 'P2034'].includes((error as { code?: string })?.code ?? '')) return res.status(409).json({ error: 'project_team_conflict' });
  return res.status(503).json({ error: 'project_team_unavailable' });
};
async function context(tx: Prisma.TransactionClient, req: OrganizationRequest, id: string) {
  const actor = await tx.user.findFirst({ where: { organizationId: req.tenantId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
  if (!actor) throw new ProjectInputError('project_permission_denied', 403);
  const project = await tx.project.findUnique({ where: { organizationId: req.tenantId, id }, select: { id: true, archivedAt: true, status: true } });
  if (!project) throw new ProjectInputError('project_not_found', 404);
  return { actor, project };
}

export function createProjectTeamRouter(db: PrismaClient): Router {
  const router = Router();
  router.use((req: OrganizationRequest, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!req.tenantId || !req.actorId || !req.actorRole) return res.status(401).json({ error: 'project_context_required' });
    return next();
  });
  router.use(requireProjectRole(...roles));
  router.get('/:id/team', async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id);
      if (Object.keys(req.query).length) throw new ProjectInputError('project_query_invalid');
      const data = await db.$transaction(async tx => {
        const { actor, project } = await context(tx, req, id);
        const canManage = manager(req) && !project.archivedAt && project.status !== 'CANCELLED';
        const members = await tx.projectTeamMember.findMany({ where: { organizationId: req.tenantId, projectId: id, ...(!manager(req) ? { userId: actor.id } : {}) },
          include: { user: { select: personSelect }, changes: { orderBy: { version: 'desc' }, take: 10, select: { version: true, active: true, createdAt: true } } }, orderBy: { userId: 'asc' }, take: 1001 });
        const people = canManage ? await tx.user.findMany({ where: { organizationId: req.tenantId, status: 'ACTIVE', role: { in: [...roles] } }, select: personSelect, orderBy: { id: 'asc' }, take: 1001 }) : [];
        if (members.length > 1000 || people.length > 1000) throw new ProjectInputError('project_team_limit', 503);
        return { schemaVersion: 1, source: 'central_project_team', organizationId: req.tenantId, projectId: id, viewerId: req.actorId,
          scope: manager(req) ? 'PROJECT' : 'SELF', canManage,
          members: members.map(member => ({ userId: member.userId, name: agendaName(member.user), version: member.version,
            isActive: member.user.status === 'ACTIVE' && (roles as readonly string[]).includes(member.user.role),
            joinedAt: member.joinedAt, removedAt: member.removedAt, changes: member.changes })),
          people: people.map(person => ({ id: person.id, name: agendaName(person) })) };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.put('/:id/team/:userId', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), userId = projectId(req.params.userId);
      const body = req.body;
      if (Object.keys(req.query).length || !body || Array.isArray(body) || typeof body !== 'object'
        || Object.keys(body).length !== 2 || Object.keys(body).some(key => !['version', 'active'].includes(key))
        || typeof body.active !== 'boolean' || !(body.version === null || (Number.isInteger(body.version) && body.version >= 1 && body.version < 2147483647))) throw new ProjectInputError('project_team_body_invalid');
      const data = await db.$transaction(async tx => {
        const { actor, project } = await context(tx, req, id);
        if (project.archivedAt || project.status === 'CANCELLED') throw new ProjectInputError('project_team_read_only', 409);
        const where = { organizationId_projectId_userId: { organizationId: req.tenantId!, projectId: id, userId } };
        const current = await tx.projectTeamMember.findUnique({ where });
        if ((current?.version ?? null) !== body.version || (!current && !body.active)) throw new ProjectInputError('project_team_conflict', 409);
        if (body.active && !await tx.user.findFirst({ where: { id: userId, organizationId: req.tenantId, status: 'ACTIVE', role: { in: [...roles] } }, select: { id: true } })) throw new ProjectInputError('project_team_person_unavailable', 409);
        if (current && (current.removedAt === null) === body.active) return { userId, version: current.version, active: body.active };
        const saved = current ? await tx.projectTeamMember.update({ where: { ...where, version: body.version }, data: { version: { increment: 1 },
          ...(body.active ? { removedAt: null, removedBy: null, joinedAt: new Date(), addedBy: actor.id } : { removedAt: new Date(), removedBy: actor.id }) } })
          : await tx.projectTeamMember.create({ data: { organizationId: req.tenantId!, projectId: id, userId, addedBy: actor.id } });
        await tx.projectTeamChange.create({ data: { organizationId: req.tenantId!, membershipId: saved.id, actorId: actor.id, version: saved.version, active: saved.removedAt === null } });
        return { userId, version: saved.version, active: saved.removedAt === null };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  return router;
}
