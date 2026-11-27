import { Router, Response } from 'express';
import {
  getPrismaClient,
  Prisma,
  QuoteCapacityArea,
  QuotePipelineHistoryField,
  QuotePipelinePilotAssessmentStatus,
  QuotePipelinePilotDecision,
  QuotePipelinePilotRolloutAction,
  QuotePipelinePilotRolloutReason,
} from '@bauplan/database';
import type { OrganizationRequest } from '../middleware/organization';
import { enqueueEvent } from '../messaging/outbox';
import {
  defaultPipelineProbabilities,
  defaultPipelineSettings,
  isExecutionRangeValid,
  matchesExpectedRevision,
  parsePipelinePatch,
  parsePipelineSettingsPatch,
  resolveDefaultPipelineStatus,
  toDateOnly,
  type PipelinePatch,
  type StoredQuotePipelineStatus,
} from '../domain/quotePipeline';
import {
  buildPipelineMigrationPreview,
  parsePipelineMigrationPreviewRequest,
  type PipelineMigrationCandidate,
} from '../domain/quotePipelineMigration';
import { requireQuotePipelinePermission } from '../middleware/quotePipelineAccess';
import {
  createPilotProtocolImportSourceHash,
  parsePilotDecisionInput,
  parsePilotPeriodPatch,
  parsePilotProtocolImport,
  parsePilotRolloutAction,
  pilotProtocolImportCanonicalization,
  pilotProtocolImportHashAlgorithm,
} from '../domain/quotePipelinePilotProtocol';

const router: Router = Router();
const db = getPrismaClient();

const isUniqueConstraintError = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === 'P2002';

const mutableFields = (value: Record<string, unknown>) =>
  Object.keys(value).filter((field) => field !== 'expectedUpdatedAt');

class PipelineConflictError extends Error {}
class PilotImportTargetNotEmptyError extends Error {}
class PilotRolloutPreconditionError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const pipelineConflictResponse = {
  error: 'Quote pipeline data has changed since it was loaded',
  code: 'PIPELINE_REVISION_CONFLICT',
};

const pilotProtocolConflictResponse = {
  error: 'Quote pipeline pilot protocol has changed since it was loaded',
  code: 'PILOT_PROTOCOL_REVISION_CONFLICT',
};

const pilotImportTargetNotEmptyResponse = {
  error: 'Central pilot protocol is not empty',
  code: 'PILOT_PROTOCOL_IMPORT_TARGET_NOT_EMPTY',
};

const pilotProtocolInclude = {
  decisions: { orderBy: { version: 'desc' as const }, take: 500 },
  importReceipt: true,
  rolloutEvents: { orderBy: { version: 'desc' as const }, take: 100 },
} satisfies Prisma.QuotePipelinePilotProtocolInclude;

type PilotProtocolWithDecisions =
  Prisma.QuotePipelinePilotProtocolGetPayload<{
    include: typeof pilotProtocolInclude;
  }>;

const pilotEpoch = '1970-01-01T00:00:00.000Z';

const serializePilotProtocol = (
  protocol: PilotProtocolWithDecisions | null,
) => ({
  schemaVersion: 1 as const,
  revision: protocol?.revision ?? 0,
  createdAt: protocol?.createdAt.toISOString() ?? pilotEpoch,
  updatedAt: protocol?.updatedAt.toISOString() ?? pilotEpoch,
  importReceipt: protocol?.importReceipt
    ? {
        schemaVersion: 1 as const,
        receiptId: protocol.importReceipt.id,
        sourceHash: protocol.importReceipt.sourceHash,
        hashAlgorithm: protocol.importReceipt.hashAlgorithm,
        canonicalization: protocol.importReceipt.canonicalization,
        sourceSchemaVersion: protocol.importReceipt.sourceSchemaVersion,
        sourceRevision: protocol.importReceipt.sourceRevision,
        sourcePeriodRevision: protocol.importReceipt.sourcePeriodRevision,
        sourceDecisionCount: protocol.importReceipt.sourceDecisionCount,
        importedAt: protocol.importReceipt.importedAt.toISOString(),
        actorRecorded: Boolean(protocol.importReceipt.importedByUserId),
      }
    : null,
  rolloutAuthorization:
    protocol?.rolloutEvents[0]?.action === QuotePipelinePilotRolloutAction.ACTIVATED
      ? {
          active: true as const,
          eventVersion: protocol.rolloutEvents[0].version,
          protocolRevision: protocol.rolloutEvents[0].protocolRevision,
          decisionVersion: protocol.rolloutEvents[0].boundDecisionVersion,
          periodRevision: protocol.rolloutEvents[0].boundPeriodRevision,
          authorizedAt: protocol.rolloutEvents[0].occurredAt.toISOString(),
          actorRecorded: Boolean(protocol.rolloutEvents[0].actorUserId),
        }
      : null,
  rolloutEvents: [...(protocol?.rolloutEvents ?? [])].reverse().map((event) => ({
    version: event.version,
    protocolRevision: event.protocolRevision,
    action: event.action.toLowerCase(),
    reason: event.reason.toLowerCase(),
    decisionVersion: event.boundDecisionVersion,
    periodRevision: event.boundPeriodRevision,
    occurredAt: event.occurredAt.toISOString(),
    actorRecorded: Boolean(event.actorUserId),
  })),
  period:
    protocol?.periodStart && protocol.periodEnd
      ? {
          startDate: toDateOnly(protocol.periodStart)!,
          endDate: toDateOnly(protocol.periodEnd)!,
          revision: protocol.periodRevision,
        }
      : null,
  decisions: [...(protocol?.decisions ?? [])].reverse().map((record) => ({
    version: record.version,
    protocolRevision: record.protocolRevision,
    periodRevision: record.periodRevision,
    decidedAt: record.decidedAt.toISOString(),
    decidedBy: record.decidedBy,
    decision: record.decision.toLowerCase(),
    assessedStatus: record.assessedStatus.toLowerCase(),
    reasons: Array.isArray(record.reasons) ? record.reasons : [],
    sample: {
      loadAttempts: record.loadAttempts,
      writeAttempts: record.writeAttempts,
    },
  })),
});

const forecastInclude = {
  capacityDemands: true,
} satisfies Prisma.QuotePipelineForecastInclude;

type ForecastWithCapacity = Prisma.QuotePipelineForecastGetPayload<{
  include: typeof forecastInclude;
}>;

type QuoteWithForecast = Prisma.QuoteGetPayload<{
  include: {
    pipelineForecast: {
      include: typeof forecastInclude;
    };
  };
}>;

const capacityAreaMap = {
  constructionHours: QuoteCapacityArea.CONSTRUCTION,
  workshopHours: QuoteCapacityArea.WORKSHOP,
  assemblyHours: QuoteCapacityArea.ASSEMBLY,
} as const;

const serializeCapacity = (
  forecast: ForecastWithCapacity | null | undefined,
) => {
  const values = {
    constructionHours: 0,
    workshopHours: 0,
    assemblyHours: 0,
  };
  for (const demand of forecast?.capacityDemands ?? []) {
    if (demand.area === QuoteCapacityArea.CONSTRUCTION) {
      values.constructionHours = Number(demand.hours);
    } else if (demand.area === QuoteCapacityArea.WORKSHOP) {
      values.workshopHours = Number(demand.hours);
    } else if (demand.area === QuoteCapacityArea.ASSEMBLY) {
      values.assemblyHours = Number(demand.hours);
    }
  }
  return values;
};

const serializePipelineQuote = (quote: QuoteWithForecast) => {
  const forecast = quote.pipelineForecast;
  const pipelineStatus =
    (forecast?.pipelineStatus as StoredQuotePipelineStatus | undefined) ??
    resolveDefaultPipelineStatus(quote.status);
  const winProbability = forecast
    ? Number(forecast.winProbability)
    : defaultPipelineProbabilities[pipelineStatus];

  return {
    quoteId: quote.id,
    quoteNumber: quote.number,
    customerId: quote.customerId,
    quoteStatus: quote.status,
    totalAmount: Number(quote.totalAmount),
    currency: quote.currency,
    validUntil: toDateOnly(quote.validUntil),
    pipelineStatus,
    winProbability,
    expectedDecisionDate: toDateOnly(forecast?.expectedDecisionDate),
    lastCustomerContact: toDateOnly(forecast?.lastCustomerContact),
    nextFollowUpDate: toDateOnly(forecast?.nextFollowUpDate),
    executionStart: toDateOnly(forecast?.executionStart),
    executionEnd: toDateOnly(forecast?.executionEnd),
    responsibleEstimator: forecast?.responsibleEstimator ?? null,
    competitionSituation: forecast?.competitionSituation ?? 'UNKNOWN',
    rejectionReason: forecast?.rejectionReason ?? null,
    notes: forecast?.notes ?? null,
    capacity: serializeCapacity(forecast),
    createdAt: forecast?.createdAt.toISOString() ?? null,
    updatedAt: forecast?.updatedAt.toISOString() ?? null,
  };
};

const toNullableDate = (value: string | null) =>
  value === null ? null : new Date(`${value}T00:00:00.000Z`);

const buildForecastDateUpdates = (patch: PipelinePatch) => {
  const updates: Record<string, Date | null> = {};
  for (const field of [
    'expectedDecisionDate',
    'lastCustomerContact',
    'nextFollowUpDate',
    'executionStart',
    'executionEnd',
  ] as const) {
    if (patch[field] !== undefined) {
      updates[field] = toNullableDate(patch[field]);
    }
  }
  return updates;
};

const buildForecastTextUpdates = (patch: PipelinePatch) => {
  const updates: Record<string, string | null> = {};
  for (const field of [
    'responsibleEstimator',
    'rejectionReason',
    'notes',
  ] as const) {
    if (patch[field] !== undefined) updates[field] = patch[field];
  }
  return updates;
};

const getChangedBy = (req: OrganizationRequest) => {
  const raw = req.header('x-user-id')?.trim();
  return raw ? raw.slice(0, 160) : null;
};

router.get('/pipeline/overview', async (req: OrganizationRequest, res: Response) => {
  try {
    const quotes = await db.quote.findMany({
      where: { organizationId: req.tenantId!, nextRevision: { is: null } },
      include: {
        pipelineForecast: {
          include: forecastInclude,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return res.json({
      data: quotes.map((quote) =>
        serializePipelineQuote(quote as QuoteWithForecast),
      ),
    });
  } catch (error) {
    console.error('Failed to fetch quote pipeline', error);
    return res.status(500).json({ error: 'Failed to fetch quote pipeline' });
  }
});

router.get('/pipeline/settings', async (req: OrganizationRequest, res: Response) => {
  try {
    const settings = await db.quotePipelineSettings.findUnique({
      where: { organizationId: req.tenantId! },
    });
    return res.json({
      data: settings
        ? {
            planningYear: settings.planningYear,
            targetUtilizationPercent: Number(
              settings.targetUtilizationPercent,
            ),
            constructionWeeklyHours: Number(
              settings.constructionWeeklyHours,
            ),
            workshopWeeklyHours: Number(settings.workshopWeeklyHours),
            assemblyWeeklyHours: Number(settings.assemblyWeeklyHours),
            updatedAt: settings.updatedAt.toISOString(),
          }
        : {
            ...defaultPipelineSettings,
            updatedAt: null,
          },
    });
  } catch (error) {
    console.error('Failed to fetch quote pipeline settings', error);
    return res
      .status(500)
      .json({ error: 'Failed to fetch quote pipeline settings' });
  }
});

router.get(
  '/pipeline/pilot-protocol',
  async (req: OrganizationRequest, res: Response) => {
    try {
      const protocol = await db.quotePipelinePilotProtocol.findUnique({
        where: { organizationId: req.tenantId! },
        include: pilotProtocolInclude,
      });
      return res.json({ data: serializePilotProtocol(protocol) });
    } catch (error) {
      console.error('Failed to fetch quote pipeline pilot protocol', error);
      return res.status(500).json({ error: 'Failed to fetch pilot protocol' });
    }
  },
);

router.post(
  '/pipeline/pilot-protocol/import-preview',
  requireQuotePipelinePermission('PILOT_GOVERNANCE_UPDATE'),
  async (req: OrganizationRequest, res: Response) => {
    const parsed = parsePilotProtocolImport(req.body);
    if (parsed.ok === false) {
      return res.status(400).json({
        error: 'Invalid local pilot protocol import',
        details: parsed.errors,
      });
    }
    try {
      const existing = await db.quotePipelinePilotProtocol.findUnique({
        where: { organizationId: req.tenantId! },
        select: { revision: true },
      });
      if (existing) {
        return res.status(409).json(pilotImportTargetNotEmptyResponse);
      }
      const source = parsed.value.source;
      const sourceHash = createPilotProtocolImportSourceHash(source);
      return res.json({
        data: {
          schemaVersion: 1,
          importable: true,
          expectedServerRevision: 0,
          sourceRevision: source.revision,
          sourceHash,
          hashAlgorithm: pilotProtocolImportHashAlgorithm,
          canonicalization: pilotProtocolImportCanonicalization,
          period: source.period,
          decisionCount: source.decisions.length,
          firstDecisionAt: source.decisions[0]?.decidedAt ?? null,
          lastDecisionAt: source.decisions.at(-1)?.decidedAt ?? null,
        },
      });
    } catch (error) {
      console.error('Failed to preview local pilot protocol import', error);
      return res.status(500).json({ error: 'Failed to preview pilot import' });
    }
  },
);

router.post(
  '/pipeline/pilot-protocol/import',
  requireQuotePipelinePermission('PILOT_GOVERNANCE_UPDATE'),
  async (req: OrganizationRequest, res: Response) => {
    const parsed = parsePilotProtocolImport(req.body, true);
    if (parsed.ok === false) {
      return res.status(400).json({
        error: 'Invalid confirmed local pilot protocol import',
        details: parsed.errors,
      });
    }
    try {
      const organizationId = req.tenantId!;
      const source = parsed.value.source;
      const sourceHash = createPilotProtocolImportSourceHash(source);
      const importedAt = new Date();
      const importedByUserId = getChangedBy(req);
      const protocol = await db.$transaction(async (transaction) => {
        const existing = await transaction.quotePipelinePilotProtocol.findUnique({
          where: { organizationId },
          select: { id: true },
        });
        if (existing) throw new PilotImportTargetNotEmptyError();
        const created = await transaction.quotePipelinePilotProtocol.create({
          data: {
            organizationId,
            revision: source.revision,
            periodRevision: source.period.revision,
            periodStart: toNullableDate(source.period.startDate),
            periodEnd: toNullableDate(source.period.endDate),
            importedAt,
            importedByUserId,
            createdAt: new Date(source.createdAt),
            updatedAt: new Date(source.updatedAt),
          },
        });
        if (source.decisions.length) {
          await transaction.quotePipelinePilotDecisionRecord.createMany({
            data: source.decisions.map((record) => ({
              protocolId: created.id,
              organizationId,
              version: record.version,
              protocolRevision: record.protocolRevision,
              periodRevision: record.periodRevision,
              decidedAt: new Date(record.decidedAt),
              decidedBy: record.decidedBy,
              decidedByUserId: null,
              decision: record.decision as QuotePipelinePilotDecision,
              assessedStatus:
                record.assessedStatus as QuotePipelinePilotAssessmentStatus,
              reasons: record.reasons,
              loadAttempts: record.sample.loadAttempts,
              writeAttempts: record.sample.writeAttempts,
            })),
          });
        }
        await transaction.quotePipelinePilotImportReceipt.create({
          data: {
            protocolId: created.id,
            organizationId,
            sourceHash,
            hashAlgorithm: pilotProtocolImportHashAlgorithm,
            canonicalization: pilotProtocolImportCanonicalization,
            sourceSchemaVersion: source.schemaVersion,
            sourceRevision: source.revision,
            sourcePeriodRevision: source.period.revision,
            sourceDecisionCount: source.decisions.length,
            importedAt,
            importedByUserId,
          },
        });
        return transaction.quotePipelinePilotProtocol.findUniqueOrThrow({
          where: { id: created.id },
          include: pilotProtocolInclude,
        });
      });
      await enqueueEvent('quotes.pipeline.pilot.protocol.imported', {
        organizationId,
        sourceRevision: source.revision,
        periodRevision: source.period.revision,
        decisionCount: source.decisions.length,
        sourceHash,
        hashAlgorithm: pilotProtocolImportHashAlgorithm,
        canonicalization: pilotProtocolImportCanonicalization,
        importedBy: importedByUserId,
        occurredAt: importedAt.toISOString(),
      }).catch((error) => {
        console.error('Failed to enqueue pilot protocol import event', error);
      });
      return res.status(201).json({ data: serializePilotProtocol(protocol) });
    } catch (error) {
      if (
        error instanceof PilotImportTargetNotEmptyError ||
        isUniqueConstraintError(error)
      ) {
        return res.status(409).json(pilotImportTargetNotEmptyResponse);
      }
      console.error('Failed to import local pilot protocol', error);
      return res.status(500).json({ error: 'Failed to import pilot protocol' });
    }
  },
);

router.post(
  '/pipeline/pilot-protocol/rollout-authorization/activate',
  requireQuotePipelinePermission('PILOT_ROLLOUT_AUTHORIZE'),
  async (req: OrganizationRequest, res: Response) => {
    const parsed = parsePilotRolloutAction(req.body, 'activate');
    if (parsed.ok === false) {
      return res.status(400).json({
        error: 'Invalid pilot rollout authorization',
        details: parsed.errors,
      });
    }
    try {
      const organizationId = req.tenantId!;
      const occurredAt = new Date();
      const today = occurredAt.toISOString().slice(0, 10);
      const protocol = await db.$transaction(async (transaction) => {
        const existing = await transaction.quotePipelinePilotProtocol.findUnique({
          where: { organizationId },
        });
        if (!existing || existing.revision !== parsed.value.expectedRevision) {
          throw new PipelineConflictError();
        }
        const [latestDecision, latestEvent] = await Promise.all([
          transaction.quotePipelinePilotDecisionRecord.findFirst({
            where: { protocolId: existing.id, organizationId },
            orderBy: { version: 'desc' },
          }),
          transaction.quotePipelinePilotRolloutEvent.findFirst({
            where: { protocolId: existing.id, organizationId },
            orderBy: { version: 'desc' },
          }),
        ]);
        if (latestEvent?.action === QuotePipelinePilotRolloutAction.ACTIVATED) {
          throw new PilotRolloutPreconditionError('PILOT_ROLLOUT_ALREADY_ACTIVE');
        }
        const startDate = toDateOnly(existing.periodStart);
        const endDate = toDateOnly(existing.periodEnd);
        if (!startDate || !endDate || today < startDate || today > endDate) {
          throw new PilotRolloutPreconditionError('PILOT_ROLLOUT_PERIOD_INACTIVE');
        }
        if (
          !latestDecision ||
          latestDecision.decision !== QuotePipelinePilotDecision.GO ||
          latestDecision.assessedStatus !== QuotePipelinePilotAssessmentStatus.GO ||
          latestDecision.periodRevision !== existing.periodRevision ||
          latestDecision.protocolRevision !== existing.revision
        ) {
          throw new PilotRolloutPreconditionError('PILOT_ROLLOUT_CURRENT_GO_REQUIRED');
        }
        const updated = await transaction.quotePipelinePilotProtocol.updateMany({
          where: {
            id: existing.id,
            organizationId,
            revision: parsed.value.expectedRevision,
          },
          data: { revision: { increment: 1 } },
        });
        if (updated.count !== 1) throw new PipelineConflictError();
        await transaction.quotePipelinePilotRolloutEvent.create({
          data: {
            protocolId: existing.id,
            organizationId,
            version: (latestEvent?.version ?? 0) + 1,
            protocolRevision: existing.revision + 1,
            action: QuotePipelinePilotRolloutAction.ACTIVATED,
            reason: QuotePipelinePilotRolloutReason.EXPLICIT_ACTIVATION,
            boundDecisionVersion: latestDecision.version,
            boundPeriodRevision: existing.periodRevision,
            occurredAt,
            actorUserId: getChangedBy(req),
          },
        });
        return transaction.quotePipelinePilotProtocol.findUniqueOrThrow({
          where: { id: existing.id },
          include: pilotProtocolInclude,
        });
      });
      await enqueueEvent('quotes.pipeline.pilot.rollout.activated', {
        organizationId,
        revision: protocol.revision,
        decisionVersion: protocol.rolloutEvents[0]?.boundDecisionVersion,
        periodRevision: protocol.periodRevision,
        changedBy: getChangedBy(req),
        occurredAt: occurredAt.toISOString(),
      }).catch((error) => {
        console.error('Failed to enqueue pilot rollout activation event', error);
      });
      return res.status(201).json({ data: serializePilotProtocol(protocol) });
    } catch (error) {
      if (error instanceof PipelineConflictError || isUniqueConstraintError(error)) {
        return res.status(409).json(pilotProtocolConflictResponse);
      }
      if (error instanceof PilotRolloutPreconditionError) {
        return res.status(422).json({ error: error.message, code: error.code });
      }
      console.error('Failed to activate pilot rollout authorization', error);
      return res.status(500).json({ error: 'Failed to activate rollout authorization' });
    }
  },
);

router.post(
  '/pipeline/pilot-protocol/rollout-authorization/revoke',
  requireQuotePipelinePermission('PILOT_ROLLOUT_AUTHORIZE'),
  async (req: OrganizationRequest, res: Response) => {
    const parsed = parsePilotRolloutAction(req.body, 'revoke');
    if (parsed.ok === false) {
      return res.status(400).json({
        error: 'Invalid pilot rollout revocation',
        details: parsed.errors,
      });
    }
    try {
      const organizationId = req.tenantId!;
      const occurredAt = new Date();
      const protocol = await db.$transaction(async (transaction) => {
        const existing = await transaction.quotePipelinePilotProtocol.findUnique({
          where: { organizationId },
        });
        if (!existing || existing.revision !== parsed.value.expectedRevision) {
          throw new PipelineConflictError();
        }
        const latestEvent = await transaction.quotePipelinePilotRolloutEvent.findFirst({
          where: { protocolId: existing.id, organizationId },
          orderBy: { version: 'desc' },
        });
        if (latestEvent?.action !== QuotePipelinePilotRolloutAction.ACTIVATED) {
          throw new PilotRolloutPreconditionError('PILOT_ROLLOUT_NOT_ACTIVE');
        }
        const updated = await transaction.quotePipelinePilotProtocol.updateMany({
          where: {
            id: existing.id,
            organizationId,
            revision: parsed.value.expectedRevision,
          },
          data: { revision: { increment: 1 } },
        });
        if (updated.count !== 1) throw new PipelineConflictError();
        await transaction.quotePipelinePilotRolloutEvent.create({
          data: {
            protocolId: existing.id,
            organizationId,
            version: latestEvent.version + 1,
            protocolRevision: existing.revision + 1,
            action: QuotePipelinePilotRolloutAction.REVOKED,
            reason: QuotePipelinePilotRolloutReason.EXPLICIT_REVOCATION,
            occurredAt,
            actorUserId: getChangedBy(req),
          },
        });
        return transaction.quotePipelinePilotProtocol.findUniqueOrThrow({
          where: { id: existing.id },
          include: pilotProtocolInclude,
        });
      });
      await enqueueEvent('quotes.pipeline.pilot.rollout.revoked', {
        organizationId,
        revision: protocol.revision,
        reason: QuotePipelinePilotRolloutReason.EXPLICIT_REVOCATION,
        changedBy: getChangedBy(req),
        occurredAt: occurredAt.toISOString(),
      }).catch((error) => {
        console.error('Failed to enqueue pilot rollout revocation event', error);
      });
      return res.status(201).json({ data: serializePilotProtocol(protocol) });
    } catch (error) {
      if (error instanceof PipelineConflictError || isUniqueConstraintError(error)) {
        return res.status(409).json(pilotProtocolConflictResponse);
      }
      if (error instanceof PilotRolloutPreconditionError) {
        return res.status(422).json({ error: error.message, code: error.code });
      }
      console.error('Failed to revoke pilot rollout authorization', error);
      return res.status(500).json({ error: 'Failed to revoke rollout authorization' });
    }
  },
);

router.patch(
  '/pipeline/pilot-protocol/period',
  requireQuotePipelinePermission('PILOT_GOVERNANCE_UPDATE'),
  async (req: OrganizationRequest, res: Response) => {
    const parsed = parsePilotPeriodPatch(req.body);
    if (parsed.ok === false) {
      return res.status(400).json({
        error: 'Invalid pilot period',
        details: parsed.errors,
      });
    }
    try {
      const organizationId = req.tenantId!;
      const protocol = await db.$transaction(async (transaction) => {
        const existing = await transaction.quotePipelinePilotProtocol.findUnique({
          where: { organizationId },
        });
        if ((existing?.revision ?? 0) !== parsed.value.expectedRevision) {
          throw new PipelineConflictError();
        }
        const latestRolloutEvent = existing
          ? await transaction.quotePipelinePilotRolloutEvent.findFirst({
              where: { protocolId: existing.id, organizationId },
              orderBy: { version: 'desc' },
            })
          : null;
        if (!existing) {
          if (parsed.value.expectedRevision !== 0) {
            throw new PipelineConflictError();
          }
          return transaction.quotePipelinePilotProtocol.create({
            data: {
              organizationId,
              revision: 1,
              periodRevision: 1,
              periodStart: toNullableDate(parsed.value.startDate),
              periodEnd: toNullableDate(parsed.value.endDate),
            },
            include: pilotProtocolInclude,
          });
        }
        const updated = await transaction.quotePipelinePilotProtocol.updateMany({
          where: {
            id: existing.id,
            organizationId,
            revision: parsed.value.expectedRevision,
          },
          data: {
            revision: { increment: 1 },
            periodRevision: { increment: 1 },
            periodStart: toNullableDate(parsed.value.startDate),
            periodEnd: toNullableDate(parsed.value.endDate),
          },
        });
        if (updated.count !== 1) throw new PipelineConflictError();
        if (
          latestRolloutEvent?.action === QuotePipelinePilotRolloutAction.ACTIVATED
        ) {
          await transaction.quotePipelinePilotRolloutEvent.create({
            data: {
              protocolId: existing.id,
              organizationId,
              version: latestRolloutEvent.version + 1,
              protocolRevision: existing.revision + 1,
              action: QuotePipelinePilotRolloutAction.REVOKED,
              reason: QuotePipelinePilotRolloutReason.PERIOD_CHANGED,
              occurredAt: new Date(),
              actorUserId: getChangedBy(req),
            },
          });
        }
        return transaction.quotePipelinePilotProtocol.findUniqueOrThrow({
          where: { id: existing.id },
          include: pilotProtocolInclude,
        });
      });
      await enqueueEvent('quotes.pipeline.pilot.period.updated', {
        organizationId,
        revision: protocol.revision,
        periodRevision: protocol.periodRevision,
        changedBy: getChangedBy(req),
        occurredAt: new Date().toISOString(),
      }).catch((error) => {
        console.error('Failed to enqueue pilot period event', error);
      });
      return res.json({ data: serializePilotProtocol(protocol) });
    } catch (error) {
      if (
        error instanceof PipelineConflictError ||
        isUniqueConstraintError(error)
      ) {
        return res.status(409).json(pilotProtocolConflictResponse);
      }
      console.error('Failed to update pilot period', error);
      return res.status(500).json({ error: 'Failed to update pilot period' });
    }
  },
);

router.post(
  '/pipeline/pilot-protocol/decisions',
  requireQuotePipelinePermission('PILOT_GOVERNANCE_UPDATE'),
  async (req: OrganizationRequest, res: Response) => {
    const parsed = parsePilotDecisionInput(req.body);
    if (parsed.ok === false) {
      return res.status(400).json({
        error: 'Invalid pilot decision',
        details: parsed.errors,
      });
    }
    try {
      const organizationId = req.tenantId!;
      const protocol = await db.$transaction(async (transaction) => {
        const existing = await transaction.quotePipelinePilotProtocol.findUnique({
          where: { organizationId },
        });
        if (
          !existing ||
          !existing.periodStart ||
          !existing.periodEnd ||
          existing.revision !== parsed.value.expectedRevision
        ) {
          throw new PipelineConflictError();
        }
        const updated = await transaction.quotePipelinePilotProtocol.updateMany({
          where: {
            id: existing.id,
            organizationId,
            revision: parsed.value.expectedRevision,
          },
          data: { revision: { increment: 1 } },
        });
        if (updated.count !== 1) throw new PipelineConflictError();
        const [latest, latestRolloutEvent] = await Promise.all([
          transaction.quotePipelinePilotDecisionRecord.findFirst({
            where: { protocolId: existing.id, organizationId },
            orderBy: { version: 'desc' },
            select: { version: true },
          }),
          transaction.quotePipelinePilotRolloutEvent.findFirst({
            where: { protocolId: existing.id, organizationId },
            orderBy: { version: 'desc' },
          }),
        ]);
        await transaction.quotePipelinePilotDecisionRecord.create({
          data: {
            protocolId: existing.id,
            organizationId,
            version: (latest?.version ?? 0) + 1,
            protocolRevision: existing.revision + 1,
            periodRevision: existing.periodRevision,
            decidedBy: parsed.value.decidedBy,
            decidedByUserId: getChangedBy(req),
            decision: parsed.value.decision as QuotePipelinePilotDecision,
            assessedStatus:
              parsed.value.assessment.status as QuotePipelinePilotAssessmentStatus,
            reasons: parsed.value.assessment.reasons,
            loadAttempts: parsed.value.assessment.loadAttempts,
            writeAttempts: parsed.value.assessment.writeAttempts,
          },
        });
        if (
          latestRolloutEvent?.action === QuotePipelinePilotRolloutAction.ACTIVATED
        ) {
          await transaction.quotePipelinePilotRolloutEvent.create({
            data: {
              protocolId: existing.id,
              organizationId,
              version: latestRolloutEvent.version + 1,
              protocolRevision: existing.revision + 1,
              action: QuotePipelinePilotRolloutAction.REVOKED,
              reason: QuotePipelinePilotRolloutReason.DECISION_RECORDED,
              occurredAt: new Date(),
              actorUserId: getChangedBy(req),
            },
          });
        }
        return transaction.quotePipelinePilotProtocol.findUniqueOrThrow({
          where: { id: existing.id },
          include: pilotProtocolInclude,
        });
      });
      await enqueueEvent('quotes.pipeline.pilot.decision.recorded', {
        organizationId,
        revision: protocol.revision,
        decision: parsed.value.decision,
        changedBy: getChangedBy(req),
        occurredAt: new Date().toISOString(),
      }).catch((error) => {
        console.error('Failed to enqueue pilot decision event', error);
      });
      return res.status(201).json({ data: serializePilotProtocol(protocol) });
    } catch (error) {
      if (
        error instanceof PipelineConflictError ||
        isUniqueConstraintError(error)
      ) {
        return res.status(409).json(pilotProtocolConflictResponse);
      }
      console.error('Failed to record pilot decision', error);
      return res.status(500).json({ error: 'Failed to record pilot decision' });
    }
  },
);

router.post(
  '/pipeline/migration-preview',
  requireQuotePipelinePermission('SETTINGS_UPDATE'),
  async (req: OrganizationRequest, res: Response) => {
    const parsed = parsePipelineMigrationPreviewRequest(req.body);
    if (parsed.ok === false) {
      return res.status(400).json({
        error: 'Invalid quote pipeline migration preview',
        details: parsed.errors,
      });
    }

    try {
      const quotes = await db.quote.findMany({
        where: { organizationId: req.tenantId! },
        select: {
          id: true,
          number: true,
          customerId: true,
          totalAmount: true,
          validUntil: true,
          pipelineForecast: {
            select: { updatedAt: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 5_001,
      });
      if (quotes.length > 5_000) {
        return res.status(409).json({
          error:
            'Migration preview requires a filtered server dataset above 5000 quotes',
          code: 'PIPELINE_MIGRATION_DATASET_TOO_LARGE',
        });
      }
      const candidates: PipelineMigrationCandidate[] = quotes.map(
        (quote) => ({
          quoteId: quote.id,
          quoteNumber: quote.number,
          customerId: quote.customerId,
          totalAmount: Number(quote.totalAmount),
          validUntil: toDateOnly(quote.validUntil),
          updatedAt:
            quote.pipelineForecast?.updatedAt.toISOString() ?? null,
        }),
      );
      const rows = buildPipelineMigrationPreview(
        parsed.value.records,
        candidates,
      );
      return res.json({
        data: {
          schemaVersion: parsed.value.schemaVersion,
          summary: {
            total: rows.length,
            ready: rows.filter((row) => row.status === 'ready').length,
            blocked: rows.filter((row) => row.status !== 'ready').length,
          },
          rows,
        },
      });
    } catch (error) {
      console.error('Failed to preview quote pipeline migration', error);
      return res
        .status(500)
        .json({ error: 'Failed to preview quote pipeline migration' });
    }
  },
);

router.patch(
  '/pipeline/settings',
  requireQuotePipelinePermission('SETTINGS_UPDATE'),
  async (req: OrganizationRequest, res: Response) => {
  const parsed = parsePipelineSettingsPatch(req.body);
  if (parsed.ok === false) {
    return res.status(400).json({
      error: 'Invalid quote pipeline settings',
      details: parsed.errors,
    });
  }

  try {
    const organizationId = req.tenantId!;
    const decimalFields = [
      'targetUtilizationPercent',
      'constructionWeeklyHours',
      'workshopWeeklyHours',
      'assemblyWeeklyHours',
    ] as const;
    const updates: Record<string, unknown> = {};
    if (parsed.value.planningYear !== undefined) {
      updates.planningYear = parsed.value.planningYear;
    }
    for (const field of decimalFields) {
      if (parsed.value[field] !== undefined) {
        updates[field] = new Prisma.Decimal(parsed.value[field]);
      }
    }

    const settings = await db.$transaction(async (transaction) => {
      const existing = await transaction.quotePipelineSettings.findUnique({
        where: { organizationId },
      });
      if (
        !matchesExpectedRevision(
          parsed.value.expectedUpdatedAt,
          existing?.updatedAt,
        )
      ) {
        throw new PipelineConflictError();
      }
      if (!existing) {
        return transaction.quotePipelineSettings.create({
          data: {
            organizationId,
            planningYear:
              parsed.value.planningYear ??
              defaultPipelineSettings.planningYear,
            targetUtilizationPercent: new Prisma.Decimal(
              parsed.value.targetUtilizationPercent ??
                defaultPipelineSettings.targetUtilizationPercent,
            ),
            constructionWeeklyHours: new Prisma.Decimal(
              parsed.value.constructionWeeklyHours ??
                defaultPipelineSettings.constructionWeeklyHours,
            ),
            workshopWeeklyHours: new Prisma.Decimal(
              parsed.value.workshopWeeklyHours ??
                defaultPipelineSettings.workshopWeeklyHours,
            ),
            assemblyWeeklyHours: new Prisma.Decimal(
              parsed.value.assemblyWeeklyHours ??
                defaultPipelineSettings.assemblyWeeklyHours,
            ),
          },
        });
      }
      const updated = await transaction.quotePipelineSettings.updateMany({
        where: {
          id: existing.id,
          organizationId,
          updatedAt: existing.updatedAt,
        },
        data: updates,
      });
      if (updated.count !== 1) {
        throw new PipelineConflictError();
      }
      return transaction.quotePipelineSettings.findUniqueOrThrow({
        where: { id: existing.id },
      });
    });
    await enqueueEvent('quotes.pipeline.settings.updated', {
      organizationId,
      changedFields: mutableFields(parsed.value),
      occurredAt: new Date().toISOString(),
    }).catch((error) => {
      console.error('Failed to enqueue pipeline settings event', error);
    });

    return res.json({
      data: {
        planningYear: settings.planningYear,
        targetUtilizationPercent: Number(settings.targetUtilizationPercent),
        constructionWeeklyHours: Number(settings.constructionWeeklyHours),
        workshopWeeklyHours: Number(settings.workshopWeeklyHours),
        assemblyWeeklyHours: Number(settings.assemblyWeeklyHours),
        updatedAt: settings.updatedAt.toISOString(),
      },
    });
  } catch (error) {
    if (
      error instanceof PipelineConflictError ||
      isUniqueConstraintError(error)
    ) {
      return res.status(409).json({
        error: 'Quote pipeline settings were changed by another user',
      });
    }
    console.error('Failed to update quote pipeline settings', error);
    return res
      .status(500)
      .json({ error: 'Failed to update quote pipeline settings' });
  }
  },
);

router.get('/:id/pipeline', async (req: OrganizationRequest, res: Response) => {
  try {
    const quote = await db.quote.findFirst({
      where: {
        id: req.params.id,
        organizationId: req.tenantId!,
      },
      include: {
        pipelineForecast: {
          include: forecastInclude,
        },
      },
    });
    if (!quote) {
      return res.status(404).json({ error: 'Quote not found' });
    }
    return res.json({
      data: serializePipelineQuote(quote as QuoteWithForecast),
    });
  } catch (error) {
    console.error('Failed to fetch quote pipeline data', error);
    return res
      .status(500)
      .json({ error: 'Failed to fetch quote pipeline data' });
  }
});

router.patch(
  '/:id/pipeline',
  requireQuotePipelinePermission('PIPELINE_UPDATE'),
  async (req: OrganizationRequest, res: Response) => {
  const parsed = parsePipelinePatch(req.body);
  if (parsed.ok === false) {
    return res.status(400).json({
      error: 'Invalid quote pipeline data',
      details: parsed.errors,
    });
  }

  try {
    const organizationId = req.tenantId!;
    const quote = await db.quote.findFirst({
      where: { id: req.params.id, organizationId },
    });
    if (!quote) {
      return res.status(404).json({ error: 'Quote not found' });
    }

    const existing = await db.quotePipelineForecast.findFirst({
      where: { quoteId: quote.id, organizationId },
      include: forecastInclude,
    });
    const actualUpdatedAt = existing?.updatedAt.toISOString() ?? null;
    if (
      !matchesExpectedRevision(
        parsed.value.expectedUpdatedAt,
        existing?.updatedAt,
      )
    ) {
      return res.status(409).json({
        ...pipelineConflictResponse,
        actualUpdatedAt,
      });
    }
    const previousStatus =
      (existing?.pipelineStatus as StoredQuotePipelineStatus | undefined) ??
      resolveDefaultPipelineStatus(quote.status);
    const nextStatus = parsed.value.pipelineStatus ?? previousStatus;
    const previousProbability = existing
      ? Number(existing.winProbability)
      : defaultPipelineProbabilities[previousStatus];
    const nextProbability =
      parsed.value.winProbability ??
      (parsed.value.pipelineStatus !== undefined
        ? defaultPipelineProbabilities[nextStatus]
        : previousProbability);
    const changedBy = getChangedBy(req);
    const resolveExecutionDate = (
      field: 'executionStart' | 'executionEnd',
    ) =>
      parsed.value[field] === undefined
        ? existing?.[field] ?? null
        : toNullableDate(parsed.value[field]);
    const nextExecutionStart = resolveExecutionDate('executionStart');
    const nextExecutionEnd = resolveExecutionDate('executionEnd');
    if (!isExecutionRangeValid(nextExecutionStart, nextExecutionEnd)) {
      return res.status(400).json({
        error: 'Invalid quote pipeline data',
        details: ['executionStart must not be after executionEnd'],
      });
    }

    await db.$transaction(async (transaction) => {
      const forecastData = {
        pipelineStatus: nextStatus,
        winProbability: new Prisma.Decimal(nextProbability),
        ...buildForecastDateUpdates(parsed.value),
        ...buildForecastTextUpdates(parsed.value),
        ...(parsed.value.competitionSituation !== undefined
          ? {
              competitionSituation: parsed.value.competitionSituation,
            }
          : {}),
      };
      let forecast: { id: string };

      if (existing) {
        const result = await transaction.quotePipelineForecast.updateMany({
          where: {
            id: existing.id,
            organizationId,
            updatedAt: existing.updatedAt,
          },
          data: forecastData,
        });
        if (result.count !== 1) {
          throw new PipelineConflictError();
        }
        forecast = { id: existing.id };
      } else {
        forecast = await transaction.quotePipelineForecast.create({
          data: {
          quoteId: quote.id,
          organizationId,
          pipelineStatus: nextStatus,
          winProbability: new Prisma.Decimal(nextProbability),
          expectedDecisionDate:
            parsed.value.expectedDecisionDate === undefined
              ? null
              : toNullableDate(parsed.value.expectedDecisionDate),
          lastCustomerContact:
            parsed.value.lastCustomerContact === undefined
              ? null
              : toNullableDate(parsed.value.lastCustomerContact),
          nextFollowUpDate:
            parsed.value.nextFollowUpDate === undefined
              ? null
              : toNullableDate(parsed.value.nextFollowUpDate),
          executionStart:
            parsed.value.executionStart === undefined
              ? null
              : toNullableDate(parsed.value.executionStart),
          executionEnd:
            parsed.value.executionEnd === undefined
              ? null
              : toNullableDate(parsed.value.executionEnd),
          responsibleEstimator:
            parsed.value.responsibleEstimator ?? null,
          competitionSituation:
            parsed.value.competitionSituation ?? 'UNKNOWN',
          rejectionReason: parsed.value.rejectionReason ?? null,
          notes: parsed.value.notes ?? null,
          },
        });
      }

      for (const [field, area] of Object.entries(capacityAreaMap)) {
        const value =
          parsed.value.capacity?.[
            field as keyof typeof capacityAreaMap
          ];
        if (value === undefined) continue;
        await transaction.quoteCapacityDemand.upsert({
          where: {
            forecastId_area: {
              forecastId: forecast.id,
              area,
            },
          },
          create: {
            forecastId: forecast.id,
            organizationId,
            area,
            hours: new Prisma.Decimal(value),
          },
          update: {
            hours: new Prisma.Decimal(value),
          },
        });
      }

      const history: Prisma.QuotePipelineHistoryCreateManyInput[] = [];
      if (nextStatus !== previousStatus) {
        history.push({
          forecastId: forecast.id,
          organizationId,
          field: QuotePipelineHistoryField.PIPELINE_STATUS,
          previousValue: previousStatus,
          nextValue: nextStatus,
          changedBy,
        });
      }
      if (nextProbability !== previousProbability) {
        history.push({
          forecastId: forecast.id,
          organizationId,
          field: QuotePipelineHistoryField.WIN_PROBABILITY,
          previousValue: String(previousProbability),
          nextValue: String(nextProbability),
          changedBy,
        });
      }
      if (history.length) {
        await transaction.quotePipelineHistory.createMany({ data: history });
      }
    });
    await enqueueEvent('quotes.pipeline.updated', {
      quoteId: quote.id,
      organizationId,
      changedBy,
      changedFields: mutableFields(parsed.value),
      occurredAt: new Date().toISOString(),
    }).catch((error) => {
      console.error('Failed to enqueue pipeline update event', error);
    });

    const updated = await db.quote.findFirst({
      where: { id: quote.id, organizationId },
      include: {
        pipelineForecast: {
          include: forecastInclude,
        },
      },
    });
    return res.json({
      data: serializePipelineQuote(updated as QuoteWithForecast),
    });
  } catch (error) {
    if (
      error instanceof PipelineConflictError ||
      isUniqueConstraintError(error)
    ) {
      return res.status(409).json(pipelineConflictResponse);
    }
    console.error('Failed to update quote pipeline data', error);
    return res
      .status(500)
      .json({ error: 'Failed to update quote pipeline data' });
  }
  },
);

router.get('/:id/pipeline/history', async (req: OrganizationRequest, res: Response) => {
  try {
    const quote = await db.quote.findFirst({
      where: { id: req.params.id, organizationId: req.tenantId! },
      select: { id: true },
    });
    if (!quote) {
      return res.status(404).json({ error: 'Quote not found' });
    }
    const history = await db.quotePipelineHistory.findMany({
      where: {
        organizationId: req.tenantId!,
        forecast: { quoteId: quote.id },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    return res.json({
      data: history.map((entry) => ({
        id: entry.id,
        field: entry.field,
        previousValue: entry.previousValue,
        nextValue: entry.nextValue,
        changedBy: entry.changedBy,
        timestamp: entry.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Failed to fetch quote pipeline history', error);
    return res
      .status(500)
      .json({ error: 'Failed to fetch quote pipeline history' });
  }
});

export default router;
