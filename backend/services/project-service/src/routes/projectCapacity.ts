import { Router, type Response } from 'express';
import { Prisma, type PrismaClient } from '@bauplan/database';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { ProjectInputError, projectDate, projectId } from '../domain/projectRecord';
import { agendaName } from '../domain/agenda';
import { capacityBody, capacityDays, capacityLoad, capacityPlan, capacityWindow } from '../domain/projectCapacity';
import { companyWeekPlan, companyWeekWindow, planningTeamChange } from '../domain/companyWeekPlan';
import { absencePeriod, planningAbsences, savePlanningAbsences } from '../domain/planningAbsence';
import { companyCapacityPreview, companyPreviewWindow } from '../domain/companyCapacityPreview';
import { loadPlanningCalendar, planningCalendar, planningClosedDays, savePlanningCalendar } from '../domain/companyPlanningCalendar';
import { taskCapacityPreview, taskCapacityQuery } from '../domain/taskCapacityPreview';
import { changePlanningTeamStatus, loadPlanningTeamSettings, planningTeamSettings, planningTeamStatusChange, savePlanningTeamSettings } from '../domain/companyPlanningTeams';

const options = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 };
const roles = ['ADMIN', 'MANAGER', 'USER'] as const;
const person = { id: true, firstName: true, lastName: true, email: true, status: true, role: true } as const;
const active = (user: { role: string; status: string }) => user.status === 'ACTIVE' && (roles as readonly string[]).includes(user.role);
const manage = (req: OrganizationRequest) => ['ADMIN', 'MANAGER'].includes(req.actorRole!);
const failure = (res: Response, error: unknown) => {
  if (error instanceof ProjectInputError) return res.status(error.status).json({ error: error.code });
  if (['P2002', 'P2003', 'P2025', 'P2034'].includes((error as { code?: string })?.code ?? '')) return res.status(409).json({ error: 'capacity_conflict' });
  return res.status(503).json({ error: 'capacity_unavailable' });
};
async function companyActor(tx: Prisma.TransactionClient, req: OrganizationRequest) {
  const actor = await tx.user.findFirst({ where: { organizationId: req.tenantId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
  if (!actor) throw new ProjectInputError('project_permission_denied', 403);
  return actor;
}
async function context(tx: Prisma.TransactionClient, req: OrganizationRequest, id: string) {
  const actor = await companyActor(tx, req);
  const project = await tx.project.findUnique({ where: { id, organizationId: req.tenantId }, select: { archivedAt: true, status: true } });
  if (!project) throw new ProjectInputError('project_not_found', 404);
  return { actor, project, writable: !project.archivedAt && !['CANCELLED', 'COMPLETED'].includes(project.status) };
}
export function createProjectCapacityRouter(db: PrismaClient): Router {
  const router = Router();
  router.use((req: OrganizationRequest, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!req.tenantId || !req.actorId || !req.actorRole) return res.status(401).json({ error: 'project_context_required' });
    return next();
  });
  router.use(requireProjectRole(...roles));
  router.get('/week-plan', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const week = companyWeekWindow(req.query), organizationId = req.tenantId!;
      const data = await db.$transaction(async tx => {
        await companyActor(tx, req);
        const closed = planningClosedDays(await loadPlanningCalendar(tx, organizationId), week.dates);
        const { teams } = await loadPlanningTeamSettings(tx, organizationId);
        return { schemaVersion: 1, organizationId, viewerId: req.actorId, ...await companyWeekPlan(tx, organizationId, week, closed, teams.filter(team => !team.archived)) };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.get('/week-plan/preview', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const window = companyPreviewWindow(req.query), organizationId = req.tenantId!;
      const data = await db.$transaction(async tx => {
        await companyActor(tx, req);
        const closed = planningClosedDays(await loadPlanningCalendar(tx, organizationId), window.dates);
        const { teams, offerTeams } = await loadPlanningTeamSettings(tx, organizationId);
        return { schemaVersion: 1, organizationId, viewerId: req.actorId,
          ...await companyCapacityPreview(tx, organizationId, window, closed, teams.filter(team => !team.archived), offerTeams) };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.get('/week-plan/calendar', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      if (Object.keys(req.query).length) throw new ProjectInputError('capacity_query_invalid');
      const organizationId = req.tenantId!;
      const calendar = await db.$transaction(async tx => {
        await companyActor(tx, req);
        return loadPlanningCalendar(tx, organizationId);
      }, options);
      return res.json({ data: { organizationId, viewerId: req.actorId, ...calendar } });
    } catch (error) { return failure(res, error); }
  });
  router.put('/week-plan/calendar', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      if (Object.keys(req.query).length) throw new ProjectInputError('capacity_query_invalid');
      const calendar = planningCalendar(req.body), organizationId = req.tenantId!;
      const saved = await db.$transaction(async tx => {
        await companyActor(tx, req);
        return savePlanningCalendar(tx, organizationId, calendar);
      }, options);
      return res.json({ data: { organizationId, viewerId: req.actorId, ...saved } });
    } catch (error) { return failure(res, error); }
  });
  router.get('/week-plan/team-settings', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      if (Object.keys(req.query).length) throw new ProjectInputError('capacity_query_invalid');
      const organizationId = req.tenantId!;
      const settings = await db.$transaction(async tx => {
        await companyActor(tx, req);
        return loadPlanningTeamSettings(tx, organizationId);
      }, options);
      return res.json({ data: { organizationId, viewerId: req.actorId, ...settings } });
    } catch (error) { return failure(res, error); }
  });
  router.put('/week-plan/team-settings', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      if (Object.keys(req.query).length) throw new ProjectInputError('capacity_query_invalid');
      const organizationId = req.tenantId!, input = planningTeamSettings(req.body);
      const settings = await db.$transaction(async tx => {
        await companyActor(tx, req);
        return savePlanningTeamSettings(tx, organizationId, input);
      }, options);
      return res.json({ data: { organizationId, viewerId: req.actorId, ...settings } });
    } catch (error) { return failure(res, error); }
  });
  router.put('/week-plan/team-settings/:teamId/status', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      if (Object.keys(req.query).length) throw new ProjectInputError('capacity_query_invalid');
      const organizationId = req.tenantId!, input = planningTeamStatusChange(req.params.teamId, req.body);
      const settings = await db.$transaction(async tx => {
        await companyActor(tx, req);
        return changePlanningTeamStatus(tx, organizationId, input);
      }, options);
      return res.json({ data: { organizationId, viewerId: req.actorId, ...settings } });
    } catch (error) { return failure(res, error); }
  });
  router.put('/week-plan/teams/:userId', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const userId = projectId(req.params.userId), organizationId = req.tenantId!;
      const { team, previousTeam } = planningTeamChange(req.body);
      if (Object.keys(req.query).length) throw new ProjectInputError('capacity_query_invalid');
      await db.$transaction(async tx => {
        await companyActor(tx, req);
        if (team) {
          const { teams } = await loadPlanningTeamSettings(tx, organizationId);
          if (!teams.some(item => item.id === team && !item.archived)) throw new ProjectInputError('planning_team_unavailable', 409);
        }
        const member = { id: userId, organizationId, status: 'ACTIVE' as const, role: { in: [...roles] } };
        const updated = await tx.user.updateMany({ where: { ...member, planningTeam: previousTeam }, data: { planningTeam: team } });
        if (!updated.count && !await tx.user.findFirst({ where: { ...member, planningTeam: team }, select: { id: true } })) {
          throw new ProjectInputError('planning_team_conflict', 409);
        }
      }, options);
      return res.json({ data: { userId, team } });
    } catch (error) { return failure(res, error); }
  });
  router.put('/week-plan/absences/:userId', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const userId = projectId(req.params.userId), organizationId = req.tenantId!, period = absencePeriod(req.body);
      if (Object.keys(req.query).length) throw new ProjectInputError('capacity_query_invalid');
      await db.$transaction(async tx => {
        const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
        if (!actor) throw new ProjectInputError('project_permission_denied', 403);
        const member = await tx.user.findFirst({ where: { id: userId, organizationId, status: 'ACTIVE', role: { in: [...roles] } }, select: { id: true } });
        if (!member) throw new ProjectInputError('capacity_member_unavailable', 409);
        await savePlanningAbsences(tx, { organizationId, userId }, period);
      }, options);
      return res.json({ data: { userId, start: period.start.toISOString().slice(0, 10), end: period.end.toISOString().slice(0, 10), kind: period.kind } });
    } catch (error) { return failure(res, error); }
  });
  router.delete('/week-plan/absences/:userId', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const userId = projectId(req.params.userId), organizationId = req.tenantId!;
      const date = projectDate(req.body?.date), kind = req.body?.kind;
      if (!date || Object.keys(req.query).length || Object.keys(req.body).length !== 2 || (kind !== 'VACATION' && kind !== 'SICKNESS')) {
        throw new ProjectInputError('planning_absence_invalid');
      }
      await db.$transaction(async tx => {
        const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
        if (!actor) throw new ProjectInputError('project_permission_denied', 403);
        const result = await tx.planningAbsence.deleteMany({ where: { organizationId, userId, date, kind } });
        if (!result.count) throw new ProjectInputError('planning_absence_conflict', 409);
      }, options);
      return res.json({ data: { userId, date: date.toISOString().slice(0, 10) } });
    } catch (error) { return failure(res, error); }
  });
  router.get('/:id/tasks/:taskId/capacity-preview', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), taskId = projectId(req.params.taskId), draft = taskCapacityQuery(req.query);
      const organizationId = req.tenantId!;
      const data = await db.$transaction(async tx => {
        const { writable } = await context(tx, req, id);
        if (!writable) throw new ProjectInputError('capacity_read_only', 409);
        return { schemaVersion: 1, organizationId, viewerId: req.actorId, ...await taskCapacityPreview(tx, organizationId, id, taskId, draft) };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.get('/:id/capacity', async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), window = capacityWindow(req.query);
      const data = await db.$transaction(async tx => {
        const { actor, writable } = await context(tx, req, id), manager = manage(req);
        const members = await tx.projectTeamMember.findMany({ where: { organizationId: req.tenantId!, projectId: id, ...(!manager ? { userId: actor.id } : {}) }, include: { user: { select: person } }, orderBy: { userId: 'asc' }, take: 201 });
        if (members.length > 200) throw new ProjectInputError('capacity_members_limit', 503);
        const ids = members.map(member => member.userId);
        const closed = planningClosedDays(await loadPlanningCalendar(tx, req.tenantId!), window.dates);
        const absences = await planningAbsences(tx, req.tenantId!, ids, window.start, window.end);
        const profiles = await tx.userWorkCapacity.findMany({ where: { organizationId: req.tenantId!, userId: { in: ids } }, include: { changes: { orderBy: { version: 'desc' }, take: 10, select: { version: true, reason: true, createdAt: true } } }, take: 201 });
        const tasks = await tx.projectTask.findMany({ where: { organizationId: req.tenantId!, assigneeId: { in: ids }, status: { in: ['TODO', 'IN_PROGRESS'] },
          startDate: { lte: window.end }, endDate: { gte: window.start }, project: { is: { archivedAt: null, status: { notIn: ['CANCELLED', 'COMPLETED'] } } } },
          select: { projectId: true, assigneeId: true, plannedMinutes: true, startDate: true, endDate: true, calendarMode: true }, take: 5001 });
        if (tasks.length > 5000 || profiles.length > 200) throw new ProjectInputError('capacity_source_limit', 503);
        const calendarIds = [...new Set(tasks.filter(task => task.calendarMode === 'WORKING_DAYS').map(task => task.projectId))];
        if (calendarIds.length > 500) throw new ProjectInputError('capacity_calendars_limit', 503);
        const calendars = calendarIds.length ? await tx.projectWorkCalendar.findMany({ where: { organizationId: req.tenantId!, projectId: { in: calendarIds } }, select: { projectId: true, workingWeekdays: true, exceptions: true }, take: 501 }) : [];
        const byProject = new Map(calendars.map(calendar => [calendar.projectId, calendar]));
        const load = capacityLoad(tasks.map(task => ({ ...task, project: { workCalendar: byProject.get(task.projectId) ?? null } })), window.dates, id);
        const unassignedTasks = manager && writable ? await tx.projectTask.count({ where: { organizationId: req.tenantId!, projectId: id, assigneeId: null, status: { in: ['TODO', 'IN_PROGRESS'] }, startDate: { lte: window.end }, endDate: { gte: window.start } } }) : 0;
        return { schemaVersion: 1, source: 'central_project_capacity', organizationId: req.tenantId, projectId: id, viewerId: req.actorId, scope: manager ? 'PROJECT' : 'SELF',
          canManage: manager && writable, start: window.dates[0], end: window.dates.at(-1), days: window.days, allocationBasis: 'EVEN_ELIGIBLE_DAYS_IN_TASK_SPAN',
          loadScope: 'ALL_OPEN_NON_ARCHIVED_COMPANY_PROJECTS', unassignedTasks: manager ? unassignedTasks : null,
          members: members.map(member => {
            const profile = profiles.find(profile => profile.userId === member.userId), plan = profile ? capacityPlan(profile) : null, demand = load.get(member.userId);
            const daily = capacityDays(window.dates, plan, active(member.user), demand, absences.get(member.userId), closed);
            return { userId: member.userId, name: agendaName(member.user), memberActive: !member.removedAt, accountActive: active(member.user), canManage: manager && writable && !member.removedAt && active(member.user),
              profile: profile ? { ...plan, version: profile.version, changes: manager ? profile.changes.map(change => ({ version: change.version, reason: change.reason, createdAt: change.createdAt })) : [] } : null,
              missingPlans: demand?.missingPlans ?? 0, unallocatedTasks: demand?.unallocatedTasks ?? 0, unallocatedMinutes: demand?.unallocatedMinutes ?? 0,
              complete: !!plan && active(member.user) && !member.removedAt && !demand?.missingPlans && !demand?.unallocatedTasks,
              plannedMinutes: daily.reduce((sum, day) => sum + day.plannedMinutes, 0), projectMinutes: daily.reduce((sum, day) => sum + day.projectMinutes, 0),
              availableMinutes: plan && active(member.user) ? daily.reduce((sum, day) => sum + day.availableMinutes!, 0) : null,
              overloadMinutes: plan && active(member.user) ? daily.reduce((sum, day) => sum + day.overloadMinutes!, 0) : null, daily };
          }) };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  router.put('/:id/capacity/:userId', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id), userId = projectId(req.params.userId), body = capacityBody(req.body);
      if (Object.keys(req.query).length) throw new ProjectInputError('capacity_query_invalid');
      const data = await db.$transaction(async tx => {
        const { actor, writable } = await context(tx, req, id);
        if (!writable) throw new ProjectInputError('capacity_read_only', 409);
        const member = await tx.projectTeamMember.findUnique({ where: { organizationId_projectId_userId: { organizationId: req.tenantId!, projectId: id, userId } }, include: { user: { select: person } } });
        if (!member || member.removedAt || !active(member.user)) throw new ProjectInputError('capacity_member_unavailable', 409);
        const current = await tx.userWorkCapacity.findUnique({ where: { organizationId_userId: { organizationId: req.tenantId!, userId } } });
        if ((current?.version ?? 0) !== body.version) throw new ProjectInputError('capacity_conflict', 409);
        if (current && JSON.stringify(capacityPlan(current)) === JSON.stringify(body.plan)) return { userId, version: current.version };
        const saved = current ? await tx.userWorkCapacity.update({ where: { organizationId_userId: { organizationId: req.tenantId!, userId }, version: body.version }, data: { ...body.plan, version: { increment: 1 } } })
          : await tx.userWorkCapacity.create({ data: { organizationId: req.tenantId!, userId, ...body.plan } });
        await tx.userWorkCapacityChange.create({ data: { organizationId: req.tenantId!, userId, actorId: actor.id, version: saved.version, reason: body.reason, snapshot: { ...body.plan, version: saved.version } } });
        return { userId, version: saved.version };
      }, options);
      return res.json({ data });
    } catch (error) { return failure(res, error); }
  });
  return router;
}
