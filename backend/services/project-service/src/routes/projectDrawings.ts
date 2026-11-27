import { Router, type Response } from 'express';
import { Prisma, type PrismaClient } from '@bauplan/database';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { ProjectInputError, projectId } from '../domain/projectRecord';
import { agendaName } from '../domain/agenda';
import {
  assertDrawingTransitionAllowed,
  formatIsoDate,
  parseDrawingCreateInput,
  parseDrawingUpdateInput,
  type ProjectDrawingStatus,
} from '../domain/projectDrawing';

const options = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 };
const roles = ['ADMIN', 'MANAGER', 'USER'] as const;
const isManager = (req: OrganizationRequest) => ['ADMIN', 'MANAGER'].includes(req.actorRole!);
const personSelect = { id: true, firstName: true, lastName: true, email: true, status: true, role: true } as const;

const failure = (res: Response, error: unknown) => {
  if (error instanceof ProjectInputError) return res.status(error.status).json({ error: error.code });
  if (['P2002', 'P2003', 'P2025', 'P2034'].includes((error as { code?: string })?.code ?? '')) {
    return res.status(409).json({ error: 'project_drawing_conflict' });
  }
  return res.status(503).json({ error: 'project_drawings_unavailable' });
};

async function resolveActor(tx: Prisma.TransactionClient, req: OrganizationRequest) {
  const actor = await tx.user.findFirst({
    where: { organizationId: req.tenantId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' },
    select: { id: true, role: true },
  });
  if (!actor) throw new ProjectInputError('project_permission_denied', 403);
  return actor;
}

async function resolveProject(tx: Prisma.TransactionClient, req: OrganizationRequest, id: string) {
  const actor = await resolveActor(tx, req);
  const project = await tx.project.findUnique({
    where: { organizationId: req.tenantId, id },
    select: { id: true, name: true, number: true, archivedAt: true, status: true },
  });
  if (!project) throw new ProjectInputError('project_not_found', 404);
  if (!isManager(req)) {
    const member = await tx.projectTeamMember.findUnique({
      where: { organizationId_projectId_userId: { organizationId: req.tenantId!, projectId: id, userId: actor.id } },
      select: { removedAt: true },
    });
    if (!member || member.removedAt) {
      throw new ProjectInputError('project_permission_denied', 403);
    }
  }
  return { actor, project, writable: !project.archivedAt && project.status !== 'CANCELLED' };
}

function serializeDrawing(row: {
  id: string;
  projectId: string;
  sectionId: string | null;
  section?: { id: string; name: string } | null;
  project?: { id: string; name: string; number: string } | null;
  drawingNumber: string;
  title: string;
  revision: string;
  status: string;
  measurementDate: Date | null;
  dueDate: Date | null;
  authorUserId: string | null;
  author?: { firstName: string | null; lastName: string | null; email: string } | null;
  reviewerUserId: string | null;
  reviewer?: { firstName: string | null; lastName: string | null; email: string } | null;
  reviewedAt: Date | null;
  releasedByUserId: string | null;
  releasedBy?: { firstName: string | null; lastName: string | null; email: string } | null;
  releasedToWorkshopAt: Date | null;
  notes: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    projectId: row.projectId,
    projectName: row.project?.name ?? null,
    projectNumber: row.project?.number ?? null,
    sectionId: row.sectionId,
    sectionName: row.section?.name ?? null,
    drawingNumber: row.drawingNumber,
    title: row.title,
    revision: row.revision,
    status: row.status as ProjectDrawingStatus,
    measurementDate: formatIsoDate(row.measurementDate),
    dueDate: formatIsoDate(row.dueDate),
    authorUserId: row.authorUserId,
    authorName: row.author ? agendaName(row.author) : null,
    reviewerUserId: row.reviewerUserId,
    reviewerName: row.reviewer ? agendaName(row.reviewer) : null,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    releasedByUserId: row.releasedByUserId,
    releasedByName: row.releasedBy ? agendaName(row.releasedBy) : null,
    releasedToWorkshopAt: row.releasedToWorkshopAt ? row.releasedToWorkshopAt.toISOString() : null,
    notes: row.notes,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function createProjectDrawingsRouter(db: PrismaClient): Router {
  const router = Router();
  router.use((req: OrganizationRequest, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!req.tenantId || !req.actorId || !req.actorRole) {
      return res.status(401).json({ error: 'project_context_required' });
    }
    return next();
  });
  router.use(requireProjectRole(...roles));

  // Cross-project drawing overview for Technical Drawing dashboard & overview
  router.get('/drawings/overview', async (req: OrganizationRequest, res) => {
    try {
      const data = await db.$transaction(async tx => {
        const actor = await resolveActor(tx, req);
        const manage = isManager(req);
        const allowedProjectIds = manage
          ? undefined
          : (
              await tx.projectTeamMember.findMany({
                where: { organizationId: req.tenantId, userId: actor.id, removedAt: null },
                select: { projectId: true },
              })
            ).map(m => m.projectId);

        if (!manage && (!allowedProjectIds || allowedProjectIds.length === 0)) {
          return {
            organizationId: req.tenantId!,
            viewerId: req.actorId!,
            canApprove: false,
            drawings: [],
          };
        }

        const rows = await tx.projectDrawing.findMany({
          where: {
            organizationId: req.tenantId,
            status: { not: 'SUPERSEDED' },
            ...(allowedProjectIds ? { projectId: { in: allowedProjectIds } } : {}),
            project: { archivedAt: null, status: { not: 'CANCELLED' } },
          },
          include: {
            project: { select: { id: true, name: true, number: true } },
            section: { select: { id: true, name: true } },
            author: { select: personSelect },
            reviewer: { select: personSelect },
            releasedBy: { select: personSelect },
          },
          orderBy: [{ dueDate: 'asc' }, { updatedAt: 'desc' }],
          take: 200,
        });

        return {
          organizationId: req.tenantId!,
          viewerId: req.actorId!,
          canApprove: manage,
          drawings: rows.map(serializeDrawing),
        };
      }, options);
      return res.json({ data });
    } catch (error) {
      return failure(res, error);
    }
  });

  router.get('/:id/drawings', async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id);
      const sectionFilter = typeof req.query.sectionId === 'string' && req.query.sectionId.trim()
        ? projectId(req.query.sectionId)
        : undefined;
      const data = await db.$transaction(async tx => {
        const { project, writable } = await resolveProject(tx, req, id);
        const manage = isManager(req);
        const [rows, sections, team] = await Promise.all([
          tx.projectDrawing.findMany({
            where: {
              organizationId: req.tenantId,
              projectId: id,
              ...(sectionFilter ? { sectionId: sectionFilter } : {}),
            },
            include: {
              section: { select: { id: true, name: true } },
              author: { select: personSelect },
              reviewer: { select: personSelect },
              releasedBy: { select: personSelect },
            },
            orderBy: [{ drawingNumber: 'asc' }, { revision: 'desc' }, { updatedAt: 'desc' }],
            take: 500,
          }),
          tx.projectSection.findMany({
            where: { organizationId: req.tenantId, projectId: id },
            orderBy: [{ position: 'asc' }, { id: 'asc' }],
            select: { id: true, name: true, position: true, startDate: true, endDate: true },
          }),
          tx.projectTeamMember.findMany({
            where: {
              organizationId: req.tenantId,
              projectId: id,
              removedAt: null,
              user: { is: { status: 'ACTIVE', role: { in: [...roles] } } },
            },
            include: { user: { select: personSelect } },
            orderBy: { userId: 'asc' },
          }),
        ]);

        return {
          organizationId: req.tenantId!,
          projectId: id,
          projectName: project.name,
          viewerId: req.actorId!,
          canEdit: writable,
          canApprove: manage && writable,
          sections: sections.map(s => ({
            id: s.id,
            name: s.name,
            position: s.position,
            startDate: formatIsoDate(s.startDate),
            endDate: formatIsoDate(s.endDate),
          })),
          reviewers: team
            .filter(m => ['ADMIN', 'MANAGER'].includes(m.user.role))
            .map(m => ({ id: m.userId, name: agendaName(m.user) })),
          drawings: rows.map(serializeDrawing),
        };
      }, options);
      return res.json({ data });
    } catch (error) {
      return failure(res, error);
    }
  });

  router.post('/:id/drawings', async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id);
      const input = parseDrawingCreateInput(req.body);
      const data = await db.$transaction(async tx => {
        const { actor, writable } = await resolveProject(tx, req, id);
        if (!writable) throw new ProjectInputError('project_drawings_read_only', 409);
        if (input.sectionId) {
          const section = await tx.projectSection.findUnique({
            where: { organizationId_projectId_id: { organizationId: req.tenantId!, projectId: id, id: input.sectionId } },
            select: { id: true },
          });
          if (!section) throw new ProjectInputError('project_section_not_found', 409);
        }
        if (input.reviewerUserId) {
          const reviewer = await tx.user.findFirst({
            where: { organizationId: req.tenantId, id: input.reviewerUserId, status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER'] } },
            select: { id: true },
          });
          if (!reviewer) throw new ProjectInputError('project_drawing_reviewer_invalid', 409);
        }
        const created = await tx.projectDrawing.create({
          data: {
            organizationId: req.tenantId!,
            projectId: id,
            sectionId: input.sectionId,
            drawingNumber: input.drawingNumber,
            title: input.title,
            revision: input.revision,
            status: 'DRAFT',
            measurementDate: input.measurementDate,
            dueDate: input.dueDate,
            authorUserId: actor.id,
            reviewerUserId: input.reviewerUserId,
            notes: input.notes,
          },
          include: {
            section: { select: { id: true, name: true } },
            author: { select: personSelect },
            reviewer: { select: personSelect },
            releasedBy: { select: personSelect },
          },
        });
        return serializeDrawing(created);
      }, options);
      return res.status(201).json({ data });
    } catch (error) {
      return failure(res, error);
    }
  });

  router.patch('/:id/drawings/:drawingId', async (req: OrganizationRequest, res) => {
    try {
      const id = projectId(req.params.id);
      const drawingId = projectId(req.params.drawingId);
      const input = parseDrawingUpdateInput(req.body);
      const data = await db.$transaction(async tx => {
        const { actor, writable } = await resolveProject(tx, req, id);
        if (!writable) throw new ProjectInputError('project_drawings_read_only', 409);
        const existing = await tx.projectDrawing.findFirst({
          where: { id: drawingId, organizationId: req.tenantId, projectId: id },
        });
        if (!existing) throw new ProjectInputError('project_drawing_not_found', 404);
        if (existing.version !== input.expectedVersion) {
          throw new ProjectInputError('project_drawing_version_conflict', 409);
        }
        const manage = isManager(req);
        if (!manage && existing.status !== 'DRAFT' && existing.status !== 'IN_REVIEW') {
          throw new ProjectInputError('project_drawing_locked', 403);
        }
        if (input.sectionId) {
          const section = await tx.projectSection.findUnique({
            where: { organizationId_projectId_id: { organizationId: req.tenantId!, projectId: id, id: input.sectionId } },
            select: { id: true },
          });
          if (!section) throw new ProjectInputError('project_section_not_found', 409);
        }
        if (input.reviewerUserId) {
          const reviewer = await tx.user.findFirst({
            where: { organizationId: req.tenantId, id: input.reviewerUserId, status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER'] } },
            select: { id: true },
          });
          if (!reviewer) throw new ProjectInputError('project_drawing_reviewer_invalid', 409);
        }

        const nextStatus = input.status ?? (existing.status as ProjectDrawingStatus);
        assertDrawingTransitionAllowed(existing.status as ProjectDrawingStatus, nextStatus, manage);

        const now = new Date();
        const updateData: Prisma.ProjectDrawingUncheckedUpdateInput = {
          version: existing.version + 1,
          ...(Object.hasOwn(input, 'sectionId') ? { sectionId: input.sectionId ?? null } : {}),
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.revision !== undefined ? { revision: input.revision } : {}),
          ...(Object.hasOwn(input, 'measurementDate') ? { measurementDate: input.measurementDate ?? null } : {}),
          ...(Object.hasOwn(input, 'dueDate') ? { dueDate: input.dueDate ?? null } : {}),
          ...(Object.hasOwn(input, 'reviewerUserId') ? { reviewerUserId: input.reviewerUserId ?? null } : {}),
          ...(Object.hasOwn(input, 'notes') ? { notes: input.notes ?? null } : {}),
          status: nextStatus,
        };

        if (nextStatus === 'APPROVED' && existing.status !== 'APPROVED') {
          updateData.reviewerUserId = existing.reviewerUserId ?? actor.id;
          updateData.reviewedAt = now;
        }
        if (nextStatus === 'RELEASED_TO_WORKSHOP' && existing.status !== 'RELEASED_TO_WORKSHOP') {
          updateData.releasedByUserId = actor.id;
          updateData.releasedToWorkshopAt = now;
        }

        const updated = await tx.projectDrawing.update({
          where: { id: existing.id },
          data: updateData,
          include: {
            section: { select: { id: true, name: true } },
            author: { select: personSelect },
            reviewer: { select: personSelect },
            releasedBy: { select: personSelect },
          },
        });
        return serializeDrawing(updated);
      }, options);
      return res.json({ data });
    } catch (error) {
      return failure(res, error);
    }
  });

  return router;
}
