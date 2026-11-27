import { Router, type Response } from 'express';
import { Prisma, type PrismaClient } from '@bauplan/database';
import { type OrganizationRequest, requireProjectRole } from '../middleware/organization';
import { ProjectInputError } from '../domain/projectRecord';
import {
  allowedCardsForRole,
  allowedPresetsForRole,
  defaultLayoutForPreset,
  defaultPresetForRole,
  parseDashboardPreferenceInput,
  sanitizeLayoutForRole,
  type DashboardPreset,
} from '../domain/dashboardPreferences';

const roles = ['ADMIN', 'MANAGER', 'USER'] as const;

const failure = (res: Response, error: unknown) => {
  if (error instanceof ProjectInputError) return res.status(error.status).json({ error: error.code });
  return res.status(503).json({ error: 'dashboard_preferences_unavailable' });
};

async function resolveActor(db: PrismaClient, req: OrganizationRequest) {
  const actor = await db.user.findFirst({
    where: {
      organizationId: req.tenantId,
      supabaseId: req.actorId,
      role: req.actorRole,
      status: 'ACTIVE',
    },
    select: { id: true, role: true },
  });
  if (!actor) throw new ProjectInputError('dashboard_permission_denied', 403);
  return actor;
}

export function createDashboardPreferencesRouter(db: PrismaClient): Router {
  const router = Router();

  router.use('/dashboard-preferences', (req: OrganizationRequest, res, next) => {
    res.setHeader('Cache-Control', 'private, no-store');
    if (!req.tenantId || !req.actorId || !req.actorRole) {
      return res.status(401).json({ error: 'project_context_required' });
    }
    return next();
  });
  router.use('/dashboard-preferences', requireProjectRole(...roles));

  router.get('/dashboard-preferences', async (req: OrganizationRequest, res) => {
    try {
      const actor = await resolveActor(db, req);
      const role = req.actorRole!;
      const existing = await db.userDashboardPreference.findUnique({
        where: {
          organizationId_userId: { organizationId: req.tenantId!, userId: actor.id },
        },
      });

      const resolved = existing
        ? sanitizeLayoutForRole(existing.preset as DashboardPreset, existing.cards, role)
        : {
            preset: defaultPresetForRole(role),
            cards: defaultLayoutForPreset(defaultPresetForRole(role), role),
          };

      return res.json({
        data: {
          organizationId: req.tenantId!,
          userId: actor.id,
          role,
          preset: resolved.preset,
          cards: resolved.cards,
          availablePresets: allowedPresetsForRole(role),
          availableCards: allowedCardsForRole(role).map(card => ({
            cardId: card.cardId,
            title: card.title,
            description: card.description,
            route: card.route,
            defaultPresets: card.defaultPresets,
          })),
          version: existing?.version ?? 0,
        },
      });
    } catch (error) {
      return failure(res, error);
    }
  });

  router.put('/dashboard-preferences', async (req: OrganizationRequest, res) => {
    try {
      const actor = await resolveActor(db, req);
      const role = req.actorRole!;
      const parsed = parseDashboardPreferenceInput(req.body, role);

      const saved = await db.userDashboardPreference.upsert({
        where: {
          organizationId_userId: { organizationId: req.tenantId!, userId: actor.id },
        },
        create: {
          organizationId: req.tenantId!,
          userId: actor.id,
          preset: parsed.preset,
          cards: parsed.cards as unknown as Prisma.InputJsonValue,
          version: 1,
        },
        update: {
          preset: parsed.preset,
          cards: parsed.cards as unknown as Prisma.InputJsonValue,
          version: { increment: 1 },
        },
      });

      return res.json({
        data: {
          organizationId: req.tenantId!,
          userId: actor.id,
          role,
          preset: saved.preset as DashboardPreset,
          cards: parsed.cards,
          availablePresets: allowedPresetsForRole(role),
          availableCards: allowedCardsForRole(role).map(card => ({
            cardId: card.cardId,
            title: card.title,
            description: card.description,
            route: card.route,
            defaultPresets: card.defaultPresets,
          })),
          version: saved.version,
        },
      });
    } catch (error) {
      return failure(res, error);
    }
  });

  router.post('/dashboard-preferences/reset', async (req: OrganizationRequest, res) => {
    try {
      const actor = await resolveActor(db, req);
      const role = req.actorRole!;
      const requestedPreset = (req.body as Record<string, unknown> | undefined)?.preset;
      const preset =
        typeof requestedPreset === 'string' &&
        allowedPresetsForRole(role).includes(requestedPreset as DashboardPreset)
          ? (requestedPreset as DashboardPreset)
          : defaultPresetForRole(role);
      const defaultCards = defaultLayoutForPreset(preset, role);

      const saved = await db.userDashboardPreference.upsert({
        where: {
          organizationId_userId: { organizationId: req.tenantId!, userId: actor.id },
        },
        create: {
          organizationId: req.tenantId!,
          userId: actor.id,
          preset,
          cards: defaultCards as unknown as Prisma.InputJsonValue,
          version: 1,
        },
        update: {
          preset,
          cards: defaultCards as unknown as Prisma.InputJsonValue,
          version: { increment: 1 },
        },
      });

      return res.json({
        data: {
          organizationId: req.tenantId!,
          userId: actor.id,
          role,
          preset: saved.preset as DashboardPreset,
          cards: defaultCards,
          availablePresets: allowedPresetsForRole(role),
          availableCards: allowedCardsForRole(role).map(card => ({
            cardId: card.cardId,
            title: card.title,
            description: card.description,
            route: card.route,
            defaultPresets: card.defaultPresets,
          })),
          version: saved.version,
        },
      });
    } catch (error) {
      return failure(res, error);
    }
  });

  return router;
}
