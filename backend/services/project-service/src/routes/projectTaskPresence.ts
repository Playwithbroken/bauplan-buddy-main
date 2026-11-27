import { Router, type Response } from 'express';
import { Prisma, type PrismaClient, type ProjectTaskPresenceLease } from '@bauplan/database';
import { ProjectInputError, projectId } from '../domain/projectRecord';
import { requireProjectRole, type OrganizationRequest } from '../middleware/organization';

const planners = ['ADMIN', 'MANAGER'] as const;
const areas = ['details', 'schedule', 'assignment'] as const;
type Area = typeof areas[number];
type Mode = 'viewing' | 'editing';
type Operation = 'join' | 'renew' | 'close';
type PresenceInput = { sessionId: string; sequence: number; mode: Mode; activeField: Area | null };
const ttlMs = 30_000;
const pollMs = 5_000;
const sessionPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const isArea = (value: unknown): value is Area => areas.some(area => area === value);

function readInput(req: OrganizationRequest, operation: Operation): PresenceInput {
  const value: unknown = req.body ?? {};
  if (Object.keys(req.query).length || typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ProjectInputError('project_task_presence_input_invalid');
  }
  const body = value as Record<string, unknown>;
  const sessionId = operation === 'join' ? body.sessionId : req.params.sessionId;
  if (typeof sessionId !== 'string' || !sessionPattern.test(sessionId)) {
    throw new ProjectInputError('project_task_presence_input_invalid');
  }
  if (operation === 'close' && Object.keys(body).length === 0) {
    return { sessionId, sequence: 0, mode: 'viewing', activeField: null };
  }
  const keys = operation === 'join' ? ['sessionId', 'mode', 'activeField'] : ['sequence', 'mode', 'activeField'];
  const sequence = operation === 'join' ? 0 : body.sequence;
  const field = body.activeField ?? null;
  if (operation === 'close' || Object.keys(body).some(key => !keys.includes(key))
    || typeof sequence !== 'number' || !Number.isSafeInteger(sequence) || sequence > 1_000_000
    || sequence < (operation === 'join' ? 0 : 1)
    || (body.mode !== 'viewing' && body.mode !== 'editing')
    || (field !== null && (!isArea(field) || body.mode !== 'editing'))) {
    throw new ProjectInputError('project_task_presence_input_invalid');
  }
  return { sessionId, sequence, mode: body.mode, activeField: isArea(field) ? field : null };
}

async function databaseTime(tx: Prisma.TransactionClient) {
  const [row] = await tx.$queryRaw<{ now: Date }[]>(Prisma.sql`SELECT clock_timestamp() AS "now"`);
  return row.now;
}

function peerList(rows: (Pick<ProjectTaskPresenceLease, 'actorId' | 'mode' | 'expiresAt'> & {
  activeField?: string | null;
  actor: { firstName: string | null; lastName: string | null };
})[]) {
  const people = new Map<string, { userId: string; name: string; mode: Mode; expiresAt: Date; activeFields: Map<Area, Date> }>();
  for (const row of rows) {
    const mode = row.mode === 'editing' ? 'editing' : 'viewing';
    const name = [row.actor.firstName, row.actor.lastName].filter(Boolean).join(' ')
      .replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Mitarbeiter';
    let peer = people.get(row.actorId);
    if (!peer) {
      peer = { userId: row.actorId, name, mode, expiresAt: row.expiresAt, activeFields: new Map() };
      people.set(row.actorId, peer);
    }
    if ((mode === 'editing' && peer.mode === 'viewing') || (mode === peer.mode && row.expiresAt > peer.expiresAt)) {
      peer.mode = mode;
      peer.expiresAt = row.expiresAt;
    }
    if (mode === 'editing' && isArea(row.activeField)) {
      const previous = peer.activeFields.get(row.activeField);
      if (!previous || row.expiresAt > previous) peer.activeFields.set(row.activeField, row.expiresAt);
    }
  }
  return {
    peers: [...people.values()].slice(0, 20).map(peer => ({
      ...peer,
      activeFields: [...peer.activeFields].map(([field, expiresAt]) => ({ field, expiresAt })),
    })),
    truncated: rows.length > 80 || people.size > 20,
  };
}

export function createProjectTaskPresenceRouter(db: PrismaClient): Router {
  const router = Router();
  const requirePlanner = requireProjectRole(...planners);
  router.post('/:id/tasks/presence-overview', requirePlanner, async (req: OrganizationRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const { tenantId: organizationId, actorId: subject, actorRole } = req;
      if (!organizationId || !subject || !actorRole) throw new ProjectInputError('project_context_required', 401);
      const id = projectId(req.params.id);
      const ids: unknown = req.body?.taskIds;
      if (Object.keys(req.query).length || !Array.isArray(ids) || !ids.length || ids.length > 50
        || new Set(ids).size !== ids.length || Object.keys(req.body).length !== 1) {
        throw new ProjectInputError('project_task_presence_overview_invalid');
      }
      const taskIds = ids.map(projectId);
      const actor = await db.user.findFirst({
        where: { organizationId, supabaseId: subject, status: 'ACTIVE', role: { in: [...planners] } },
        select: { id: true, role: true },
      });
      if (!actor || actor.role !== actorRole) throw new ProjectInputError('project_permission_denied', 403);

      const now = await databaseTime(db);
      const tasks = await db.projectTask.findMany({
        where: {
          organizationId, projectId: id, id: { in: taskIds },
          project: { archivedAt: null, status: { not: 'CANCELLED' } },
        },
        select: {
          id: true,
          presenceLeases: {
            where: {
              organizationId, projectId: id, actorId: { not: actor.id }, mode: 'editing',
              closedAt: null, expiresAt: { gt: now }, actor: { status: 'ACTIVE', role: { in: [...planners] } },
            },
            select: {
              actorId: true, mode: true, expiresAt: true,
              actor: { select: { firstName: true, lastName: true } },
            },
            orderBy: [{ expiresAt: 'desc' }, { actorId: 'asc' }],
            // Four leases per colleague, with room to find three different colleagues.
            take: 12,
          },
        },
      });
      const serverTime = await databaseTime(db);
      const activeTasks = tasks.flatMap(task => {
        const { peers } = peerList(task.presenceLeases.filter(lease => lease.expiresAt > serverTime));
        const editors = peers.slice(0, 3).map(({ userId, name, expiresAt }) => ({ userId, name, expiresAt }));
        return editors.length ? [{ taskId: task.id, editors }] : [];
      });
      return res.json({ data: { schemaVersion: 1, projectId: id, serverTime, tasks: activeTasks } });
    } catch (error) {
      if (error instanceof ProjectInputError) return res.status(error.status).json({ error: error.code });
      return res.status(503).json({ error: 'project_task_presence_unavailable' });
    }
  });
  const handle = (operation: Operation) => async (req: OrganizationRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const { tenantId: organizationId, actorId: subject, actorRole } = req;
      if (!organizationId || !subject || !actorRole) throw new ProjectInputError('project_context_required', 401);
      const scope = { organizationId, projectId: projectId(req.params.id), taskId: projectId(req.params.taskId) };
      const input = readInput(req, operation);
      const data = await db.$transaction(async tx => {
        // Serialize this planner's leases and read their current permission under the same lock.
        const [actor] = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
          SELECT id FROM "User"
          WHERE "organizationId" = ${organizationId} AND "supabaseId" = ${subject}
            AND role::text = ${actorRole} AND status = 'ACTIVE'
          FOR UPDATE
        `);
        if (!actor) throw new ProjectInputError('project_permission_denied', 403);
        const task = await tx.projectTask.findUnique({
          where: { organizationId_projectId_id: { organizationId, projectId: scope.projectId, id: scope.taskId } },
          select: { project: { select: { archivedAt: true, status: true } } },
        });
        if (!task) throw new ProjectInputError('project_task_not_found', 404);
        if (operation !== 'close' && (task.project.archivedAt || task.project.status === 'CANCELLED')) {
          throw new ProjectInputError('project_tasks_read_only', 403);
        }
        const now = await databaseTime(tx);
        const owner = { ...scope, actorId: actor.id };
        const expiresAt = new Date(now.getTime() + ttlMs);
        await tx.projectTaskPresenceLease.deleteMany({
          where: { organizationId, expiresAt: { lt: new Date(now.getTime() - 86_400_000) } },
        });
        if (operation !== 'renew') {
          const existing = await tx.projectTaskPresenceLease.findUnique({ where: { id: input.sessionId } });
          if (operation === 'join' && !existing && await tx.projectTaskPresenceLease.count({
            where: { ...owner, closedAt: null, expiresAt: { gt: now } },
          }) >= 4) throw new ProjectInputError('project_task_presence_limit', 429);
          await tx.projectTaskPresenceLease.createMany({
            data: [{ ...owner, id: input.sessionId, mode: input.mode, activeField: input.activeField,
              lastSeenAt: now, expiresAt: operation === 'close' ? now : expiresAt,
              closedAt: operation === 'close' ? now : null }],
            skipDuplicates: true,
          });
        }
        const lease = await tx.projectTaskPresenceLease.findUnique({ where: { id: input.sessionId } });
        if (!lease || lease.organizationId !== organizationId || lease.projectId !== scope.projectId
          || lease.taskId !== scope.taskId || lease.actorId !== actor.id) {
          throw new ProjectInputError('project_task_presence_session_missing', 404);
        }
        if (operation === 'close') {
          await tx.projectTaskPresenceLease.update({
            where: { id: lease.id }, data: { closedAt: lease.closedAt ?? now, expiresAt: now, mode: 'viewing', activeField: null },
          });
          return null;
        }
        if (lease.closedAt || lease.expiresAt <= now) throw new ProjectInputError('project_task_presence_expired', 409);
        const current = operation === 'renew' && input.sequence > lease.sequence
          ? await tx.projectTaskPresenceLease.update({
            where: { id: lease.id },
            data: { sequence: input.sequence, mode: input.mode, activeField: input.activeField, lastSeenAt: now, expiresAt },
          }) : lease;
        const serverTime = await databaseTime(tx);
        if (current.expiresAt <= serverTime) throw new ProjectInputError('project_task_presence_expired', 409);
        const rows = await tx.projectTaskPresenceLease.findMany({
          where: { ...scope, actorId: { not: actor.id }, closedAt: null, expiresAt: { gt: serverTime },
            actor: { status: 'ACTIVE', role: { in: [...planners] } } },
          include: { actor: { select: { firstName: true, lastName: true } } },
          orderBy: [{ mode: 'asc' }, { lastSeenAt: 'desc' }, { id: 'asc' }],
          take: 81,
        });
        return {
          schemaVersion: 1, projectId: scope.projectId, taskId: scope.taskId, advisoryOnly: true, pollMs, ttlMs, serverTime,
          lease: { sessionId: current.id, sequence: current.sequence, mode: current.mode, activeField: current.activeField, expiresAt: current.expiresAt },
          ...peerList(rows),
        };
      });
      return operation === 'close' ? res.status(204).end() : res.json({ data });
    } catch (error) {
      if (error instanceof ProjectInputError) return res.status(error.status).json({ error: error.code });
      return res.status(503).json({ error: 'project_task_presence_unavailable' });
    }
  };
  router.post('/:id/tasks/:taskId/presence', requirePlanner, handle('join'));
  router.patch('/:id/tasks/:taskId/presence/:sessionId', requirePlanner, handle('renew'));
  router.delete('/:id/tasks/:taskId/presence/:sessionId', requirePlanner, handle('close'));
  return router;
}
