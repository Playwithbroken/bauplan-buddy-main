import { Router, type Response } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import type { OrganizationRequest } from '../middleware/organization';
import { AgendaError, agendaDay, agendaDate, agendaId, agendaText, agendaBody, agendaTimes, assigneeIds, agendaName, presentAppointment } from '../domain/agenda';
const router: Router = Router();
const db = getPrismaClient();
const manager = (req: OrganizationRequest) => ['ADMIN', 'MANAGER'].includes(req.actorRole!);
const include = { assignees: { orderBy: { userId: 'asc' as const } }, project: { select: { id: true, name: true, number: true } } };
const readOptions = { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 };
async function actor(tx: Prisma.TransactionClient, req: OrganizationRequest) {
  const user = await tx.user.findFirst({ where: { supabaseId: req.actorId, organizationId: req.tenantId, status: 'ACTIVE', role: req.actorRole } });
  if (!user) throw new AgendaError('agenda_permission_denied', 403);
  return user;
}
const failure = (res: Response, error: unknown) => error instanceof AgendaError
  ? res.status(error.status).json({ error: error.code }) : res.status(503).json({ error: 'agenda_unavailable' });
router.use('/agenda', (_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); });
router.get('/agenda/options', async (req: OrganizationRequest, res) => {
  try {
    if (Object.keys(req.query).length) throw new AgendaError('agenda_query_invalid');
    const data = await db.$transaction(async tx => {
      const current = await actor(tx, req);
      // Probe the actual source too: missing migrations must not offer a working-looking editor.
      await tx.companyAppointment.findFirst({ where: { organizationId: req.tenantId }, select: { id: true } });
      const people = await tx.user.findMany({ where: { organizationId: req.tenantId, status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER', 'USER'] },
        ...(!manager(req) ? { id: current.id } : {}) }, orderBy: { id: 'asc' }, take: 1001 });
      const projects = await tx.project.findMany({ where: { organizationId: req.tenantId, status: { not: 'CANCELLED' }, archivedAt: null },
        select: { id: true, name: true, number: true }, orderBy: { name: 'asc' }, take: 1001 });
      if (people.length > 1000 || projects.length > 1000) throw new AgendaError('agenda_options_limit', 503);
      return { organizationId: req.tenantId, viewerId: req.actorId, selfId: current.id, canReadCompany: manager(req),
        people: people.map(person => ({ id: person.id, name: agendaName(person) })), projects };
    }, readOptions);
    return res.json({ data });
  } catch (error) { return failure(res, error); }
});
router.get('/agenda', async (req: OrganizationRequest, res) => {
  try {
    if (Object.keys(req.query).some(key => !['date', 'scope'].includes(key))) throw new AgendaError('agenda_query_invalid');
    const selectedDay = req.query.date ?? agendaDay(); const date = agendaDate(selectedDay);
    const scope = req.query.scope ?? 'self';
    if (!['self', 'company'].includes(scope as string)) throw new AgendaError('agenda_query_invalid');
    if (scope === 'company' && !manager(req)) throw new AgendaError('agenda_permission_denied', 403);
    const data = await db.$transaction(async tx => {
      const current = await actor(tx, req);
      const rows = await tx.companyAppointment.findMany({ where: { organizationId: req.tenantId, date,
        ...(scope === 'self' ? { OR: [{ creatorId: current.id }, { assignees: { some: { organizationId: req.tenantId, userId: current.id } } }] } : {}) },
        include, orderBy: [{ startMinute: { sort: 'asc', nulls: 'first' } }, { id: 'asc' }], take: 501 });
      if (rows.length > 500) throw new AgendaError('agenda_day_limit', 503);
      return { schemaVersion: 1, source: 'central_company_appointments', organizationId: req.tenantId, viewerId: req.actorId,
        date: selectedDay, timeZone: 'Europe/Berlin', scope: scope === 'self' ? 'SELF' : 'COMPANY', canReadCompany: manager(req),
        generatedAt: new Date().toISOString(), entries: rows.map(entry => presentAppointment(entry, current.id, manager(req))) };
    }, readOptions);
    return res.json({ data });
  } catch (error) { return failure(res, error); }
});
router.post('/agenda', async (req: OrganizationRequest, res) => {
  try {
    if (Object.keys(req.query).length) throw new AgendaError('agenda_query_invalid');
    const body = agendaBody(req.body, ['title', 'description', 'location', 'date', 'startTime', 'endTime', 'projectId', 'assigneeIds', 'requestKey']);
    const title = agendaText(body.title, 160, true), description = agendaText(body.description, 2000), location = agendaText(body.location, 300);
    const date = agendaDate(body.date), times = agendaTimes(body.startTime, body.endTime), ids = assigneeIds(body.assigneeIds), requestKey = agendaId(body.requestKey);
    const projectId = body.projectId === null ? null : agendaId(body.projectId);
    const result = await db.$transaction(async tx => {
      const current = await actor(tx, req);
      if (!manager(req) && (ids.length !== 1 || ids[0] !== current.id)) throw new AgendaError('agenda_permission_denied', 403);
      await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${JSON.stringify(['agenda', req.tenantId, current.id, requestKey])}, 0))`);
      const existing = await tx.companyAppointment.findUnique({ where: { organizationId_creatorId_requestKey: { organizationId: req.tenantId!, creatorId: current.id, requestKey } }, include });
      if (existing) {
        if (existing.title !== title || existing.description !== description || existing.location !== location || existing.date.getTime() !== date.getTime()
          || existing.startMinute !== times.startMinute || existing.endMinute !== times.endMinute || existing.projectId !== projectId
          || JSON.stringify(existing.assignees.map(member => member.userId)) !== JSON.stringify(ids)) throw new AgendaError('agenda_request_conflict', 409);
        return { created: false, entry: existing, selfId: current.id };
      }
      const members = await tx.user.findMany({ where: { organizationId: req.tenantId, id: { in: ids }, status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER', 'USER'] } } });
      if (members.length !== ids.length) throw new AgendaError('agenda_assignee_unavailable', 409);
      if (projectId && !await tx.project.findFirst({ where: { id: projectId, organizationId: req.tenantId, status: { not: 'CANCELLED' }, archivedAt: null }, select: { id: true } })) throw new AgendaError('agenda_project_unavailable', 409);
      const entry = await tx.companyAppointment.create({ data: { organizationId: req.tenantId!, creatorId: current.id, projectId, title, description, location, date, ...times, requestKey,
        assignees: { create: members.map(member => ({ userId: member.id, name: agendaName(member) })) } }, include });
      await tx.auditLog.create({ data: { organizationId: req.tenantId!, userId: current.id, action: 'APPOINTMENT_CREATED', resource: 'CompanyAppointment', resourceId: entry.id,
        changes: { date: date.toISOString().slice(0, 10), assigneeIds: ids, projectId } } });
      return { created: true, entry, selfId: current.id };
    }, { timeout: 30000 });
    return res.status(result.created ? 201 : 200).json({ data: presentAppointment(result.entry, result.selfId, manager(req)) });
  } catch (error) { return failure(res, error); }
});
router.post('/agenda/:entryId/status', async (req: OrganizationRequest, res) => {
  try {
    if (Object.keys(req.query).length) throw new AgendaError('agenda_query_invalid');
    const body = agendaBody(req.body, ['expectedVersion', 'status', 'reason']);
    if (!Number.isSafeInteger(body.expectedVersion) || Number(body.expectedVersion) < 1 || !['COMPLETED', 'CANCELLED'].includes(String(body.status))) throw new AgendaError('agenda_input_invalid');
    const reason = agendaText(body.reason, 500, true), entryId = agendaId(req.params.entryId);
    const entry = await db.$transaction(async tx => {
      const current = await actor(tx, req);
      const found = await tx.companyAppointment.findFirst({ where: { id: entryId, organizationId: req.tenantId,
        ...(!manager(req) ? { creatorId: current.id } : {}) } });
      if (!found) throw new AgendaError('agenda_entry_not_found', 404);
      const changed = await tx.companyAppointment.updateMany({ where: { id: entryId, organizationId: req.tenantId, version: Number(body.expectedVersion), status: 'SCHEDULED' },
        data: { version: { increment: 1 }, status: body.status as 'COMPLETED' | 'CANCELLED', changedBy: current.id, changeReason: reason } });
      if (changed.count !== 1) throw new AgendaError('agenda_version_conflict', 409);
      await tx.auditLog.create({ data: { organizationId: req.tenantId!, userId: current.id, action: 'APPOINTMENT_STATUS_CHANGED', resource: 'CompanyAppointment', resourceId: entryId,
        changes: { status: String(body.status), reason, version: Number(body.expectedVersion) + 1 } } });
      return { data: await tx.companyAppointment.findUniqueOrThrow({ where: { id: entryId }, include }), selfId: current.id };
    }, { timeout: 30000 });
    return res.json({ data: presentAppointment(entry.data, entry.selfId, manager(req)) });
  } catch (error) { return failure(res, error); }
});
export default router;
