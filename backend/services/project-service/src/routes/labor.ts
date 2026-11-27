import { Router } from 'express';
import { Prisma, readLaborExperienceBasis, type PrismaClient } from '@bauplan/database';
import { positionTitleFields } from '@bauplan/common';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { LaborError, approvedLaborValue, berlinDate, exactBody, identifier, workDate, text, minutes, version, rate, laborCost, presentLabor } from '../domain/projectLabor';
import { readProjectQuotePositions } from '../domain/projectQuoteBudget';

const financial = (req: OrganizationRequest) => req.actorRole === 'ADMIN' || req.actorRole === 'MANAGER';
const txnOptions = { timeout: 30000 };
const readOptions = { ...txnOptions, isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead };
async function actor(tx: Prisma.TransactionClient, req: OrganizationRequest) {
  const user = await tx.user.findFirst({ where: { organizationId: req.tenantId, supabaseId: req.actorId, status: 'ACTIVE', role: req.actorRole } });
  if (!user) throw new LaborError('labor_actor_unavailable', 403);
  return user;
}
async function project(tx: Prisma.TransactionClient, req: OrganizationRequest) {
  const found = await tx.project.findFirst({ where: { organizationId: req.tenantId, id: identifier(req.params.id) },
    select: { id: true, number: true, name: true, status: true, archivedAt: true, quoteId: true, customerId: true } });
  if (!found) throw new LaborError('project_not_found', 404);
  return found;
}
async function offerLaborPlan(tx: Prisma.TransactionClient, organizationId: string, selected: Awaited<ReturnType<typeof project>>) {
  const offer = await readProjectQuotePositions(tx, organizationId, selected);
  if (!offer || !offer.quoteNumber.trim() || offer.quoteNumber.length > 120 || offer.positions.some(row => row.position < 1)) return null;
  return {
    quoteId: offer.quoteId, quoteNumber: offer.quoteNumber, canAssign: !selected.archivedAt && selected.status !== 'CANCELLED',
    canLearn: selected.status === 'COMPLETED',
    positions: offer.positions.map(({ positionId, position, title, basis }) => {
      const hours = basis?.plannedNet != null ? new Prisma.Decimal(basis.quantity).times(basis.inputs.laborHours) : null;
      return {
        positionId, position, title: title.trim().slice(0, 200) || `Position ${position}`,
        plannedMinutes: hours?.times(60).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber() ?? null,
        plannedNet: hours && basis ? hours.times(basis.inputs.laborRate).toFixed(2, Prisma.Decimal.ROUND_HALF_UP) : null,
      };
    }),
  };
}
async function lock(tx: Prisma.TransactionClient, key: string) {
  // Bound parameters, shared across projects: protects both repeat submits and daily totals.
  await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
}
function failure(res: any, error: unknown) {
  if (error instanceof LaborError) return res.status(error.status).json({ error: error.code });
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return res.status(409).json({ error: 'labor_version_conflict' });
  return res.status(503).json({ error: 'project_labor_unavailable' });
}
function presentCandidate(value: Awaited<ReturnType<typeof readLaborExperienceBasis>>) {
  if (!value) return null;
  const { projectNumber, quoteNumber, position, unit, quantity, bookedMinutes, bookingCount, hoursPerUnit, fingerprint } = value;
  return { projectNumber, quoteNumber, position, unit, quantity, bookedMinutes, bookingCount, hoursPerUnit, fingerprint,
    title: positionTitleFields(value.metadata).title ?? value.title };
}
export function createLaborRouter(db: PrismaClient): Router {
const router = Router();
router.get('/calculation-labor-experience', (_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store'); next();
}, requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  try {
    const search = text(req.query.search, 100);
    if (search.length < 2 || Object.keys(req.query).length !== 1 || /[\x00-\x1f\x7f]/.test(search)) throw new LaborError('labor_experience_search_invalid');
    const organizationId = req.tenantId!;
    const data = await db.$transaction(async tx => {
      await actor(tx, req);
      const saved = await tx.projectLaborExperience.findMany({ where: {
        organizationId, revokedAt: null, project: { status: 'COMPLETED' },
        title: { contains: search.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' },
      }, orderBy: [{ approvedAt: 'desc' }, { id: 'asc' }], take: 26 });
      const results = [];
      for (const row of saved.slice(0, 25)) {
        const basis = await readLaborExperienceBasis(tx, organizationId, row.projectId, row.quoteItemId);
        const verified = presentCandidate(basis);
        if (basis && verified?.fingerprint === row.fingerprint) results.push({
          ...verified, description: basis.description, id: row.id, approvedAt: row.approvedAt.toISOString(),
        });
      }
      return { organizationId, results, hasMore: saved.length > 25 };
    }, readOptions);
    return res.json({ data });
  } catch (error) { return failure(res, error); }
});
router.use('/:id/labor', requireProjectRole('ADMIN', 'MANAGER', 'USER'), (req: OrganizationRequest, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.tenantId || !req.actorId) return res.status(401).json({ error: 'project_context_required' });
  if (Object.keys(req.query).length) return res.status(400).json({ error: 'labor_query_invalid' });
  next();
});
const experiencePath = '/:id/labor/experience/:positionId';
router.get(experiencePath, requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  try {
    const quoteItemId = identifier(req.params.positionId);
    const organizationId = req.tenantId!;
    const data = await db.$transaction(async tx => {
      await actor(tx, req);
      const selected = await project(tx, req);
      const key = { organizationId, projectId: selected.id, quoteItemId };
      const candidate = presentCandidate(await readLaborExperienceBasis(tx, organizationId, selected.id, quoteItemId));
      const saved = await tx.projectLaborExperience.findUnique({ where: { organizationId_projectId_quoteItemId: key } });
      return { organizationId, projectId: selected.id, positionId: quoteItemId, candidate,
        version: saved?.version ?? 0, state: !saved ? 'NONE' : saved.revokedAt ? 'REVOKED' :
          candidate?.fingerprint === saved.fingerprint ? 'APPROVED' : 'STALE' };
    }, readOptions);
    return res.json({ data });
  } catch (error) { return failure(res, error); }
});
router.post(experiencePath, requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  try {
    const input = exactBody(req.body, ['action', 'fingerprint', 'expectedVersion', 'reason', 'quantityConfirmed']);
    const { action, fingerprint, expectedVersion, quantityConfirmed } = input;
    const reason = text(input.reason);
    if (reason.length < 5 || /[\x00-\x1f\x7f]/.test(reason) || typeof expectedVersion !== 'number' ||
      !Number.isInteger(expectedVersion) || expectedVersion < 0 || expectedVersion >= 2147483647 ||
      (action === 'APPROVE' ? quantityConfirmed !== true || typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint)
        : action !== 'REVOKE' || fingerprint !== undefined || quantityConfirmed !== undefined)) throw new LaborError('labor_experience_input_invalid');
    const key = { organizationId: req.tenantId!, projectId: identifier(req.params.id), quoteItemId: identifier(req.params.positionId) };
    const data = await db.$transaction(async tx => {
      const current = await actor(tx, req);
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "Project" WHERE "organizationId" = ${key.organizationId} AND "id" = ${key.projectId} FOR UPDATE`;
      if (!locked) throw new LaborError('project_not_found', 404);
      const where = { organizationId_projectId_quoteItemId: key };
      const before = await tx.projectLaborExperience.findUnique({ where });
      if ((before?.version ?? 0) !== expectedVersion) throw new LaborError('labor_version_conflict', 409);
      const now = new Date();
      const candidate = action === 'APPROVE' ? await readLaborExperienceBasis(tx, key.organizationId, key.projectId, key.quoteItemId) : null;
      if (action === 'APPROVE' && (!candidate || candidate.fingerprint !== fingerprint)) throw new LaborError('labor_experience_basis_changed', 409);
      if (action === 'REVOKE' && (!before || before.revokedAt)) throw new LaborError('labor_version_conflict', 409);
      if (candidate) {
        const after = { title: positionTitleFields(candidate.metadata).title ?? candidate.title, fingerprint: candidate.fingerprint,
          version: expectedVersion + 1, reason, approvedBy: current.id, approvedAt: now, revokedAt: null };
        await tx.projectLaborExperience.upsert({ where, create: { ...key, ...after }, update: after });
      } else {
        await tx.projectLaborExperience.update({ where, data: { revokedAt: now, version: { increment: 1 } } });
      }
      await tx.auditLog.create({ data: {
        organizationId: key.organizationId, userId: current.id, action: 'PROJECT_LABOR_EXPERIENCE_' + action,
        resource: 'ProjectLaborExperience', resourceId: key.quoteItemId,
        changes: { projectId: key.projectId, reason, version: expectedVersion + 1,
          ...(candidate ? { fingerprint: candidate.fingerprint, bookingIds: candidate.bookingIds,
            quantity: candidate.quantity, bookedMinutes: candidate.bookedMinutes, hoursPerUnit: candidate.hoursPerUnit } : {}) },
      } });
      return { projectId: key.projectId, positionId: key.quoteItemId, version: expectedVersion + 1 };
    }, { ...txnOptions, isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return res.json({ data });
  } catch (error) { return failure(res, error); }
});
router.get('/:id/labor/people', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  try {
    const result = await db.$transaction(async tx => {
      await actor(tx, req); await project(tx, req);
      const people = await tx.user.findMany({ where: { organizationId: req.tenantId, status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER', 'USER'] } },
        select: { id: true, firstName: true, lastName: true, email: true }, orderBy: { id: 'asc' }, take: 1001 });
      if (people.length > 1000) throw new LaborError('labor_people_limit', 503);
      return people.map(person => ({ id: person.id, name: ([person.firstName, person.lastName].filter(Boolean).join(' ') || person.email).slice(0, 300) }));
    }, readOptions);
    return res.json({ data: result });
  } catch (error) { return failure(res, error); }
});
router.get('/:id/labor', async (req: OrganizationRequest, res) => {
  try {
    const result = await db.$transaction(async tx => {
      const current = await actor(tx, req); const selected = await project(tx, req);
      const entries = await tx.projectLaborEntry.findMany({ where: { organizationId: req.tenantId, projectId: selected.id,
        ...(!financial(req) ? { employeeId: current.id } : {}) }, include: { offerAssignment: financial(req) },
        orderBy: [{ workDate: 'desc' }, { id: 'asc' }], take: 10001 });
      if (entries.length > 10000) throw new LaborError('labor_report_limit', 503);
      let approvedMinutes = 0, pendingMinutes = 0, cost = new Prisma.Decimal(0);
      const now = new Date();
      for (const entry of entries) {
        const value = approvedLaborValue(entry, now);
        if (value) { approvedMinutes += entry.minutes; cost = cost.plus(value); }
        else if (entry.status === 'PENDING') pendingMinutes += entry.minutes;
      }
      return { schemaVersion: financial(req) ? 2 : 1, source: 'central_project_labor', organizationId: req.tenantId,
        project: { id: selected.id, number: selected.number, name: selected.name }, scope: financial(req) ? 'PROJECT' : 'SELF',
        generatedAt: now.toISOString(), asOfDate: berlinDate(now), approvedMinutes, pendingMinutes,
        ...(financial(req) ? { approvedLaborCost: cost.toFixed(2), currency: 'EUR',
          offer: await offerLaborPlan(tx, req.tenantId!, selected) } : {}),
        entries: entries.map(entry => presentLabor(entry, financial(req))) };
    }, readOptions);
    return res.json({ data: result });
  } catch (error) { return failure(res, error); }
});
router.post('/:id/labor/:entryId/offer-position', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  try {
    const body = exactBody(req.body, ['expectedVersion', 'expectedAssignmentVersion', 'positionId']);
    const expectedVersion = version(body.expectedVersion);
    const expectedAssignmentVersion = body.expectedAssignmentVersion;
    if (typeof expectedAssignmentVersion !== 'number' || !Number.isSafeInteger(expectedAssignmentVersion)
      || expectedAssignmentVersion < 0 || expectedAssignmentVersion >= 2147483647) throw new LaborError('labor_version_invalid');
    const positionId = body.positionId === null ? null : identifier(body.positionId);
    const projectId = identifier(req.params.id), entryId = identifier(req.params.entryId);
    const organizationId = req.tenantId!;
    const entry = await db.$transaction(async tx => {
      const current = await actor(tx, req);
      const [selected] = await tx.$queryRaw<{ status: string; archivedAt: Date | null; quoteId: string | null; customerId: string }[]>`
        SELECT status, "archivedAt", "quoteId", "customerId" FROM "Project"
        WHERE "organizationId" = ${organizationId} AND "id" = ${projectId} FOR UPDATE`;
      if (!selected) throw new LaborError('project_not_found', 404);
      if (selected.archivedAt || selected.status === 'CANCELLED') throw new LaborError('labor_project_read_only', 409);
      // Coordinate with edits to the underlying status while keeping the protected labor entry immutable.
      const [locked] = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "ProjectLaborEntry" WHERE "organizationId" = ${organizationId}
        AND "projectId" = ${projectId} AND "id" = ${entryId} FOR UPDATE`;
      if (!locked) throw new LaborError('labor_entry_not_found', 404);
      const found = await tx.projectLaborEntry.findUniqueOrThrow({ where: { id: entryId }, include: { offerAssignment: true } });
      if (found.version !== expectedVersion || (found.offerAssignment?.version ?? 0) !== expectedAssignmentVersion ||
        !approvedLaborValue(found)) throw new LaborError('labor_version_conflict', 409);
      if (positionId !== null) {
        const offer = await readProjectQuotePositions(tx, organizationId, selected);
        if (!offer?.positions.some(position => position.positionId === positionId)) throw new LaborError('labor_offer_position_unavailable', 409);
      }
      const before = found.offerAssignment?.quoteItemId ?? null;
      if (positionId === before) return found;
      const offerAssignment = await tx.projectLaborOfferAssignment.upsert({
        where: { entryId },
        create: { entryId, quoteItemId: positionId },
        update: { quoteItemId: positionId, version: { increment: 1 } },
      });
      await tx.auditLog.create({ data: {
        organizationId, userId: current.id, action: 'PROJECT_LABOR_OFFER_POSITION_CHANGED', resource: 'ProjectLaborEntry', resourceId: entryId,
        changes: { projectId, before, after: positionId, assignmentVersion: offerAssignment.version },
      } });
      return { ...found, offerAssignment };
    }, txnOptions);
    return res.json({ data: presentLabor(entry, true) });
  } catch (error) { return failure(res, error); }
});
router.post('/:id/labor', async (req: OrganizationRequest, res) => {
  try {
    const body = exactBody(req.body, ['employeeId', 'workDate', 'minutes', 'activity', 'requestKey', 'taskId']);
    const date = workDate(body.workDate); const minuteCount = minutes(body.minutes); const activity = text(body.activity);
    const requestKey = identifier(body.requestKey);
    const taskId = body.taskId === undefined || body.taskId === null ? null : identifier(body.taskId);
    const result = await db.$transaction(async tx => {
      const current = await actor(tx, req); const selected = await project(tx, req);
      const employeeId = body.employeeId === undefined ? current.id : identifier(body.employeeId);
      if (!financial(req) && employeeId !== current.id) throw new LaborError('labor_permission_denied', 403);
      await lock(tx, JSON.stringify(['labor-request', req.tenantId, current.id, requestKey]));
      const existing = await tx.projectLaborEntry.findUnique({ where: { organizationId_createdBy_requestKey: { organizationId: req.tenantId!, createdBy: current.id, requestKey } } });
      if (existing) {
        if (existing.projectId !== selected.id || existing.employeeId !== employeeId || existing.workDate.getTime() !== date.getTime()
          || existing.minutes !== minuteCount || existing.activity !== activity || existing.taskId !== taskId) throw new LaborError('labor_request_conflict', 409);
        return { created: false, entry: existing };
      }
      if (selected.archivedAt || selected.status === 'CANCELLED') throw new LaborError('labor_project_read_only', 409);
      const employee = await tx.user.findFirst({ where: { id: employeeId, organizationId: req.tenantId, status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER', 'USER'] } } });
      if (!employee) throw new LaborError('labor_employee_unavailable', 409);
      if (!financial(req)) {
        const member = await tx.projectTeamMember.findUnique({ where: { organizationId_projectId_userId: { organizationId: req.tenantId!, projectId: selected.id, userId: current.id } } });
        if (!member || member.removedAt) throw new LaborError('labor_project_membership_required', 409);
      }
      let sectionId: string | null = null;
      if (taskId) {
        // SHARE blocks concurrent changes to the task until the booking is committed.
        const rows = await tx.$queryRaw<Array<{ id: string; status: string; assigneeId: string | null; sectionId: string | null }>>(Prisma.sql`
          SELECT "id", "status", "assigneeId", "sectionId" FROM "ProjectTask"
          WHERE "organizationId" = ${req.tenantId!} AND "projectId" = ${selected.id} AND "id" = ${taskId} FOR SHARE`);
        const task = rows[0];
        if (!task || task.status === 'CANCELLED' || (!financial(req) && task.assigneeId !== current.id)) throw new LaborError('labor_task_unavailable', 409);
        sectionId = task.sectionId ?? null;
      }
      await lock(tx, JSON.stringify(['labor-day', req.tenantId, employeeId, body.workDate]));
      const sum = await tx.projectLaborEntry.aggregate({ where: { organizationId: req.tenantId, employeeId, workDate: date, status: { not: 'CANCELLED' } }, _sum: { minutes: true } });
      if ((sum._sum.minutes ?? 0) + minuteCount > 1440) throw new LaborError('labor_day_limit', 409);
      const entry = await tx.projectLaborEntry.create({ data: { organizationId: req.tenantId!, projectId: selected.id, employeeId,
        employeeName: ([employee.firstName, employee.lastName].filter(Boolean).join(' ') || employee.email).slice(0, 300),
        taskId, sectionId, sectionCapturedAt: new Date(), workDate: date, minutes: minuteCount, activity, requestKey, createdBy: current.id } });
      await tx.auditLog.create({ data: { organizationId: req.tenantId!, userId: current.id, action: 'PROJECT_LABOR_CREATED', resource: 'ProjectLaborEntry', resourceId: entry.id,
        changes: { projectId: selected.id, employeeId, taskId, sectionId, workDate: date.toISOString().slice(0, 10), minutes: minuteCount } } });
      return { created: true, entry };
    }, txnOptions);
    return res.status(result.created ? 201 : 200).json({ data: presentLabor(result.entry, financial(req)) });
  } catch (error) { return failure(res, error); }
});
router.post('/:id/labor/:entryId/approve', requireProjectRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  try {
    const body = exactBody(req.body, ['expectedVersion', 'hourlyCostRate', 'currency']);
    const expectedVersion = version(body.expectedVersion); const hourlyCostRate = rate(body.hourlyCostRate);
    if (body.currency !== 'EUR') throw new LaborError('labor_currency_invalid');
    const entry = await db.$transaction(async tx => {
      const current = await actor(tx, req); await project(tx, req);
      const found = await tx.projectLaborEntry.findFirst({ where: { id: identifier(req.params.entryId), projectId: req.params.id, organizationId: req.tenantId } });
      if (!found) throw new LaborError('labor_entry_not_found', 404);
      const cost = laborCost(found.minutes, hourlyCostRate); const approvedAt = new Date();
      const changed = await tx.projectLaborEntry.updateMany({ where: { id: found.id, organizationId: req.tenantId, status: 'PENDING', version: expectedVersion },
        data: { status: 'APPROVED', version: { increment: 1 }, hourlyCostRate, laborCost: cost, currency: 'EUR', approvedBy: current.id, approvedAt } });
      if (changed.count !== 1) throw new LaborError('labor_version_conflict', 409);
      await tx.auditLog.create({ data: { organizationId: req.tenantId!, userId: current.id, action: 'PROJECT_LABOR_APPROVED', resource: 'ProjectLaborEntry', resourceId: found.id,
        changes: { hourlyCostRate: hourlyCostRate.toFixed(2), laborCost: cost.toFixed(2), currency: 'EUR', version: expectedVersion + 1 } } });
      return tx.projectLaborEntry.findUniqueOrThrow({ where: { id: found.id } });
    }, txnOptions);
    return res.json({ data: presentLabor(entry, true) });
  } catch (error) { return failure(res, error); }
});
router.post('/:id/labor/:entryId/cancel', async (req: OrganizationRequest, res) => {
  try {
    const body = exactBody(req.body, ['expectedVersion', 'reason']); const expectedVersion = version(body.expectedVersion); const reason = text(body.reason);
    const entry = await db.$transaction(async tx => {
      const current = await actor(tx, req); await project(tx, req);
      let found = await tx.projectLaborEntry.findFirst({ where: { id: identifier(req.params.entryId), projectId: req.params.id, organizationId: req.tenantId,
        ...(!financial(req) ? { employeeId: current.id } : {}) } });
      if (!found) throw new LaborError('labor_entry_not_found', 404);
      await lock(tx, JSON.stringify(['labor-day', req.tenantId, found.employeeId, found.workDate.toISOString().slice(0, 10)]));
      found = await tx.projectLaborEntry.findUniqueOrThrow({ where: { id: found.id } });
      if (!financial(req) && found.status !== 'PENDING') throw new LaborError('labor_permission_denied', 403);
      const changed = await tx.projectLaborEntry.updateMany({ where: { id: found.id, organizationId: req.tenantId, version: expectedVersion,
        status: financial(req) ? { not: 'CANCELLED' } : 'PENDING' },
        data: { status: 'CANCELLED', version: { increment: 1 }, cancelledBy: current.id, cancelledAt: new Date(), cancellationReason: reason } });
      if (changed.count !== 1) throw new LaborError('labor_version_conflict', 409);
      await tx.auditLog.create({ data: { organizationId: req.tenantId!, userId: current.id, action: 'PROJECT_LABOR_CANCELLED', resource: 'ProjectLaborEntry', resourceId: found.id,
        changes: { reason, version: expectedVersion + 1 } } });
      return tx.projectLaborEntry.findUniqueOrThrow({ where: { id: found.id } });
    }, txnOptions);
    return res.json({ data: presentLabor(entry, financial(req)) });
  } catch (error) { return failure(res, error); }
});
return router;
}
