import { json, Router, Response } from 'express';
import {createQuotePresenceRouter} from './quotePresence';
import crypto from 'crypto';
import type { ConversionJob } from '@bauplan/common';
import { getPrismaClient, Prisma, ProjectStatus, QuoteStatus } from '@bauplan/database';
import type { PrismaClient, Project } from '@bauplan/database';
import { enqueueEvent } from '../messaging/outbox';
import { findQuoteById, markQuoteConverted } from '../repositories/quoteRepository';
import type { OrganizationRequest } from '../middleware/organization';
import {
  buildNextQuoteNumber,
  buildNextProjectNumber,
  createWithQuoteNumberRetry,
  isConversionJobOwnedByTenant,
  isProjectQuoteCollision,
  isTerminalConversionJobExpired,
  resolveQuotePatchStatus,
} from '../domain/quoteSafety';
import type { StoredQuoteStatus } from '../domain/quoteSafety';
import { canRetryQuoteEmailDispatch, hashQuoteDispatchSnapshot, isValidEmailRecipient, type QuoteDispatchSnapshot } from '../domain/quoteDispatch';
import { readQuoteSmtpConfiguration } from '../messaging/quoteEmailWorker';
import { requireQuotePipelinePermission } from '../middleware/quotePipelineAccess';
import { freezeDocumentTemplate, parseDocumentTemplate, type DocumentTemplate } from '@bauplan/common';
import { parsePositionTitle, positionTitleFields, POSITION_DESCRIPTION_MAX } from '@bauplan/common';
import { isTenderOriginalId, QUOTE_TENDER_CONTENT_TYPE, readQuoteTenderFile, readQuoteTenderOrigin } from '@bauplan/common';
import { createCalculationHistoryRouter } from './calculationHistory';
import calculationCatalogRouter from './calculationCatalog';
import { assertDraftEditable, parseDraftEdit, prepareQuotePositions, quoteCommercialTotals, QuoteEditError, storedPriceAdjustment, type PriceAdjustment } from '../domain/quoteDraft';
import { GROUPED_VAT_V1 } from '@bauplan/common';
import { hasQuotePipelinePermission } from '../domain/quotePipelineAccess';
import { parseDocumentAdjustment, storedDocumentAdjustment, DocumentAdjustmentError, type DocumentAdjustment } from '@bauplan/common';
import { assertQuoteRevisable, isQuoteRevisable, parseQuoteRevisionInput } from '../domain/quoteRevision';
import { parseQuoteRevisionPositionLinks } from '@bauplan/common';
import { quoteRevisionPdfReference, QuoteRevisionReferenceError } from '@bauplan/common';
import type { QuotePurchaseCostEvidence } from '@bauplan/common';
import { calculateQuotePosition, type QuotePositionCalculation } from '@bauplan/common';
import { assertQuotePurchaseCostAccess, readQuotePurchaseCostSelections, verifyQuotePurchaseCostSources } from '../domain/quotePurchaseCostSource';

import { parseLaborExperienceSelection, verifyLaborExperienceSelection } from '../domain/quoteLaborExperience';
import { verifyMaterialExperienceSelection } from '../domain/quoteMaterialExperience';
import { readTenderOriginalUploads, saveTenderOriginalUploads, tenderOriginalDigest } from '../domain/quoteTenderOriginals';

type QuoteItemPayload = {
  laborExperience?: unknown;
  materialExperience?: unknown;
  purchaseCostSource?: unknown;
  calculationBasis?: unknown;
  tenderOrigin?: unknown;
  tenderOriginalKey?: unknown;
  priceAdjustment?: PriceAdjustment | null;
  title?: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  category?: string;
  metadata?: Record<string, unknown>;
};

type QuotePayload = {
  tenderOriginals?: unknown;
  documentAdjustment?: DocumentAdjustment | null;
  documentTemplate?: DocumentTemplate;
  customerId: string;
  customerName?: string;
  projectName?: string;
  validUntil?: string;
  positions: QuoteItemPayload[];
  source?: 'manual' | 'excel_metallbau';
  templateId?: string | null;
  calculationRunId?: string | null;
  approvalStatus?: string;
  sentAt?: string | null;
};

type QuoteWithItems = Awaited<ReturnType<typeof findQuoteById>>;

type QuoteContext = {
  customerName: string;
  projectName: string;
  source: NonNullable<QuotePayload['source']>;
  templateId: string | null;
  calculationRunId: string | null;
  approvalStatus: string;
  sentAt: string | null;
};

interface ConversionJobRecord extends ConversionJob {
  quoteId: string;
  tenantId: string;
  options: Record<string, unknown>;
}

const router: Router = Router();
const conversionJobs = new Map<string, ConversionJobRecord>();
const db = getPrismaClient();
const CONVERSION_JOB_RETENTION_MS = 24 * 60 * 60 * 1000;

const FRONTEND_STATUS_MAP: Record<QuoteStatus, 'draft' | 'sent' | 'accepted' | 'rejected'> = {
  DRAFT: 'draft',
  SENT: 'sent',
  APPROVED: 'accepted',
  REJECTED: 'rejected',
  CONVERTED: 'accepted',
};

const toDecimal = (value?: number) => {
  if (value === undefined || Number.isNaN(value)) {
    return undefined;
  }
  return new Prisma.Decimal(value);
};

const toInputJsonValue = (value: Record<string, unknown>): Prisma.InputJsonValue =>
  value as unknown as Prisma.InputJsonValue;

const getQuoteContext = (
  quote: QuoteWithItems | { customerId: string; customer?: { legalName: string; displayName: string | null } | null; items?: Array<{ metadata?: unknown }> },
): QuoteContext => {
  const fallback = {
    customerName: quote?.customerId ?? 'Unbekannter Kunde',
    projectName: 'Metallbau-Projekt',
    source: 'manual' as const,
    templateId: null,
    calculationRunId: null,
    approvalStatus: 'draft',
    sentAt: null,
  };

  const firstItem = quote?.items?.[0];
  const metadata = (firstItem?.metadata ?? {}) as Record<string, unknown>;
  const quoteContext = (metadata.quoteContext ?? metadata) as Record<string, unknown>;

  return {
    customerName: quote.customer?.displayName ?? quote.customer?.legalName ??
      (typeof quoteContext.customerName === 'string' ? quoteContext.customerName : fallback.customerName),
    projectName:
      typeof quoteContext.projectName === 'string'
        ? quoteContext.projectName
        : fallback.projectName,
    source:
      quoteContext.source === 'excel_metallbau' ? 'excel_metallbau' : fallback.source,
    templateId:
      typeof quoteContext.templateId === 'string' ? quoteContext.templateId : fallback.templateId,
    calculationRunId:
      typeof quoteContext.calculationRunId === 'string'
        ? quoteContext.calculationRunId
        : fallback.calculationRunId,
    approvalStatus:
      typeof quoteContext.approvalStatus === 'string'
        ? quoteContext.approvalStatus
        : fallback.approvalStatus,
    sentAt:
      typeof quoteContext.sentAt === 'string' ? quoteContext.sentAt : fallback.sentAt,
  };
};

const getCustomerPdfDetails = (customer: any) => {
  const addresses = Array.isArray(customer?.addresses) ? customer.addresses : [];
  const address = addresses.find((item: any) => item.type === 'BILLING' && item.isDefault)
    ?? addresses.find((item: any) => item.type === 'BILLING')
    ?? addresses.find((item: any) => item.type === 'REGISTERED' && item.isDefault)
    ?? addresses.find((item: any) => item.isDefault)
    ?? addresses[0];
  const primaryContact = (Array.isArray(customer?.contacts) ? customer.contacts : []).find((item: any) => item.isPrimary)
    ?? customer?.contacts?.[0];
  return {
    customerNumber: customer?.number ?? null,
    customerAddress: address
      ? [address.street, address.additionalLine, [address.postalCode, address.city].filter(Boolean).join(' '), address.countryCode && address.countryCode !== 'DE' ? address.countryCode : ''].filter(Boolean).join('\n')
      : customer?.legacyAddress ?? null,
    customerPhone: primaryContact?.phone ?? customer?.phone ?? null,
    customerEmail: primaryContact?.email ?? customer?.email ?? null,
    customerContact: primaryContact ? [primaryContact.firstName, primaryContact.lastName].filter(Boolean).join(' ') : null,
  };
};

function tenderOriginFromMetadata(metadata: unknown) {
  return metadata && typeof metadata === 'object' && !Array.isArray(metadata)
    ? readQuoteTenderOrigin((metadata as Record<string, unknown>).tenderOrigin) : null;
}

function withoutTenderOrigin<T>(metadata: T): T {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata) || !('tenderOrigin' in metadata)) return metadata;
  const clean = { ...metadata };
  delete clean.tenderOrigin;
  return clean;
}

const serializeQuote = (quote: QuoteWithItems, includeTenderOrigin = false) => {
  if (!quote) {
    return null;
  }

  const context = getQuoteContext(quote);
  const customerPdfDetails = getCustomerPdfDetails(quote.customer);
  const amount = Number(quote.totalAmount ?? 0);
  const documentAdjustment = storedDocumentAdjustment(quote.items);

  return {
    id: quote.id,
    number: quote.number,
    ...(quote.items.some(item => item.tenderOriginalId) ? { hasTenderOriginals: true } : {}),
    customerId: quote.customerId,
    customerName: context.customerName,
    ...customerPdfDetails,
    projectName: context.projectName,
    amount,
    currency: quote.currency,
    documentAdjustment,
    status: FRONTEND_STATUS_MAP[quote.status] ?? 'draft',
    date: quote.createdAt.toISOString().split('T')[0],
    validUntil: quote.validUntil ? quote.validUntil.toISOString().split('T')[0] : '',
    createdAt: quote.createdAt.toISOString(),
    documentTemplate: quote.documentTemplate ?? undefined,
    updatedAt: quote.updatedAt.toISOString(),
    source: context.source,
    templateId: context.templateId,
    calculationRunId: context.calculationRunId,
    approvalStatus: context.approvalStatus,
    sentAt: context.sentAt,
    linkedProjectId: quote.projects?.[0]?.id ?? null,
    editable: quote.status === QuoteStatus.DRAFT && !quote.projects?.length && !quote.dispatches?.length && !quote.customerOrderConfirmation && !quote.nextRevision,
    revisable: isQuoteRevisable(quote),
    superseded: Boolean(quote.nextRevision),
    previousRevision: quote.previousRevision ? { sourceQuoteId: quote.previousRevision.sourceQuoteId, sourceNumber: quote.previousRevision.sourceNumber, sourceVersion: quote.previousRevision.sourceVersion.toISOString(), reason: quote.previousRevision.reason, createdAt: quote.previousRevision.createdAt.toISOString(), positionLinks: parseQuoteRevisionPositionLinks(quote.previousRevision.positionLinks) } : null,
    nextRevision: quote.nextRevision ? { targetQuoteId: quote.nextRevision.targetQuoteId, targetNumber: quote.nextRevision.targetNumber } : null,
    positions: quote.items
      .sort((a, b) => a.position - b.position)
      .map((item) => {
        const tenderOrigin = includeTenderOrigin ? tenderOriginFromMetadata(item.metadata) : null;
        const tenderOriginal = tenderOrigin && item.tenderOriginal?.organizationId === quote.organizationId ? readQuoteTenderFile(item.tenderOriginal) : null;
        return {
          id: item.id,
          ...positionTitleFields(item.metadata),
          description: item.description,
          quantity: Number(item.quantity),
          unit: item.unit,
          unitPrice: Number(item.unitPrice),
          total: new Prisma.Decimal(item.quantity).times(item.unitPrice).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toNumber(),
          priceAdjustment: storedPriceAdjustment(item.metadata, item.unitPrice),
          category: item.category ?? 'other',
          metadata: withoutTenderOrigin(item.metadata) ?? null,
          ...(tenderOrigin ? { tenderOrigin } : {}),
          ...(tenderOriginal && tenderOriginal.fileName === tenderOrigin?.sourceLabel ? { tenderOriginal: { ...tenderOriginal, id: item.tenderOriginal.id } } : {}),
        };
      }),
  };
};

const parseStartDate = (options: Record<string, unknown>): Date | undefined => {
  const candidate = options.requestedStartDate ?? options.startDate;
  if (typeof candidate === 'string' && candidate.trim().length > 0) {
    const parsed = new Date(candidate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return undefined;
};

const deriveProjectName = (quote: QuoteWithItems): string => {
  const context = getQuoteContext(quote);
  if (context.projectName) {
    return context.projectName.slice(0, 120);
  }
  if (quote?.items?.length) {
    const headline = quote.items[0]?.description?.trim();
    if (headline) {
      return headline.slice(0, 120);
    }
  }
  return `Projekt ${quote?.number}`;
};

const generateProjectNumber = async (): Promise<string> => {
  const year = new Date().getFullYear();
  const prefix = `PRJ-${year}-`;
  const projects = await db.project.findMany({
    where: { number: { startsWith: prefix } },
    select: { number: true },
  });

  return buildNextProjectNumber(
    projects.map((project) => project.number),
    year,
  );
};

const ensureProjectForQuote = async (
  quote: NonNullable<QuoteWithItems>,
  job: ConversionJobRecord,
  organizationId: string
): Promise<Project | null> => {
  const existing = await db.project.findFirst({
    where: { quoteId: quote.id, organizationId },
  });
  if (existing) {
    return existing;
  }

  const startDate = parseStartDate(job.options);
  const budget = Number(quote.totalAmount ?? 0);
  const status = quote.status === QuoteStatus.APPROVED ? ProjectStatus.ACTIVE : ProjectStatus.PLANNING;

  try {
    return await createWithQuoteNumberRetry(async () =>
      db.project.create({
        data: {
          number: await generateProjectNumber(),
          quoteId: quote.id,
          customerId: quote.customerId,
          name: deriveProjectName(quote),
          budget: toDecimal(budget),
          startDate: startDate ?? undefined,
          status,
          organizationId,
        } as unknown as Prisma.ProjectUncheckedCreateInput,
      }),
    );
  } catch (error) {
    if (!isProjectQuoteCollision(error)) {
      throw error;
    }

    const concurrentlyCreated = await db.project.findFirst({
      where: { quoteId: quote.id, organizationId },
    });
    if (!concurrentlyCreated) {
      throw error;
    }

    return concurrentlyCreated;
  }
};

const buildJob = (
  quoteId: string,
  tenantId: string,
  options: Record<string, unknown>,
): ConversionJobRecord => {
  const now = new Date().toISOString();
  return {
    jobId: crypto.randomUUID(),
    status: 'queued',
    projectId: undefined,
    createdAt: now,
    updatedAt: now,
    quoteId,
    tenantId,
    options,
  };
};

const pruneConversionJobs = (now = Date.now()) => {
  for (const [jobId, job] of conversionJobs) {
    if (
      isTerminalConversionJobExpired(
        job.status,
        job.updatedAt,
        now,
        CONVERSION_JOB_RETENTION_MS,
      )
    ) {
      conversionJobs.delete(jobId);
    }
  }
};

const findActiveConversionJob = (
  quoteId: string,
  tenantId: string,
): ConversionJobRecord | undefined => {
  for (const job of conversionJobs.values()) {
    if (
      job.quoteId === quoteId &&
      job.tenantId === tenantId &&
      (job.status === 'queued' || job.status === 'running')
    ) {
      return job;
    }
  }

  return undefined;
};

const buildQuoteItemMetadata = (
  payload: QuotePayload,
  position: QuoteItemPayload,
) => ({
  ...withoutTenderOrigin(position.metadata ?? {}),
  ...(position.tenderOrigin ? { tenderOrigin: readQuoteTenderOrigin(position.tenderOrigin) } : {}),
  positionTitle: parsePositionTitle(position.title) ?? null,
  priceAdjustment: position.priceAdjustment ?? null,
  documentAdjustment: payload.documentAdjustment ?? null,
  quoteContext: {
    customerName: payload.customerName ?? payload.customerId,
    projectName: payload.projectName ?? 'Metallbau-Projekt',
    source: payload.source ?? 'manual',
    templateId: payload.templateId ?? null,
    calculationRunId: payload.calculationRunId ?? null,
    approvalStatus: payload.approvalStatus ?? 'draft',
    sentAt: payload.sentAt ?? null,
  },
});

const generateQuoteNumber = async (tx: Prisma.TransactionClient) => {
  const year = new Date().getFullYear();
  const prefix = `ANG-${year}-`;
  const quotes = await tx.quote.findMany({
    where: { number: { startsWith: prefix } },
    select: { number: true },
  });

  return buildNextQuoteNumber(
    quotes.map((quote) => quote.number),
    year,
  );
};

const scheduleCompletion = (job: ConversionJobRecord, quote: NonNullable<QuoteWithItems>, tenantId: string) => {
  const queuedJob = conversionJobs.get(job.jobId);
  if (queuedJob && isConversionJobOwnedByTenant(queuedJob.tenantId, tenantId)) {
    queuedJob.status = 'running';
    queuedJob.updatedAt = new Date().toISOString();
    conversionJobs.set(queuedJob.jobId, queuedJob);
  }

  setTimeout(async () => {
    const record = conversionJobs.get(job.jobId);
    if (
      !record ||
      !isConversionJobOwnedByTenant(record.tenantId, tenantId) ||
      record.status === 'failed'
    ) {
      return;
    }

    try {
      const project = await ensureProjectForQuote(quote, record, tenantId);
      if (project) {
        record.projectId = project.id;
      }
      await markQuoteConverted(record.quoteId, tenantId).catch((error) => {
        console.error('Failed to mark quote converted', error);
      });
      record.status = 'completed';
      record.updatedAt = new Date().toISOString();
      conversionJobs.set(record.jobId, record);

      await enqueueEvent('quotes.conversion.completed', {
        jobId: record.jobId,
        quoteId: record.quoteId,
        projectId: record.projectId,
        occurredAt: record.updatedAt,
      }).catch((error) => {
        console.error('Failed to enqueue conversion completed event', error);
      });
    } catch (error) {
      console.error('Conversion job failed', error);
      record.status = 'failed';
      record.updatedAt = new Date().toISOString();
      conversionJobs.set(record.jobId, record);
    }
  }, 500);
};

router.use('/calculation-history', createCalculationHistoryRouter(db));
router.use('/calculation-catalog', calculationCatalogRouter);
router.use(createQuotePresenceRouter(db,(id,tenant)=>Boolean(findActiveConversionJob(id,tenant))));

router.get('/', async (req: OrganizationRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';

    const quotes = await db.quote.findMany({
      where: { organizationId },
      include: {
        items: true,
        previousRevision: true,
        nextRevision: true,
        dispatches: { select: { id: true }, take: 1 },
        customerOrderConfirmation: { select: { id: true } },
        customer: {
          select: {
            number: true, legalName: true, displayName: true, legacyAddress: true, phone: true, email: true,
            addresses: { select: { type: true, street: true, additionalLine: true, postalCode: true, city: true, countryCode: true, isDefault: true } },
            contacts: { select: { firstName: true, lastName: true, phone: true, email: true, isPrimary: true } },
          },
        },
        projects: {
          select: { id: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const serialized = quotes
      .map((quote) => serializeQuote(quote as NonNullable<QuoteWithItems>))
      .filter(Boolean)
      .filter((quote) => {
        if (!quote) return false;
        const matchesStatus = !status || status === 'all' || quote.status === status;
        if (!matchesStatus) return false;
        if (!search) return true;
        return [quote.number, quote.customerName, quote.projectName]
          .join(' ')
          .toLowerCase()
          .includes(search);
      });

    res.json({ data: serialized });
  } catch (error) {
    console.error('Failed to fetch quotes', error);
    res.status(500).json({ error: 'Failed to fetch quotes' });
  }
});

function purchaseCostActor(req: OrganizationRequest) {
  return { organizationId: req.tenantId!, userId: req.header('x-user-id')?.trim(), role: req.header('x-role')?.trim().toUpperCase() };
}

router.get('/:id/purchase-cost-sources', async (req: OrganizationRequest, res: Response) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const actor = purchaseCostActor(req);
    const quote = await db.$transaction(async tx => {
      await assertQuotePurchaseCostAccess(tx, actor);
      return tx.quote.findFirst({
        where: { id: req.params.id, organizationId: actor.organizationId },
        select: { id: true, number: true, items: {
          where: { OR: [{ purchaseCostSource: { isNot: null } }, { calculation: { isNot: null } }] },
          select: { id: true, position: true, unit: true, metadata: true, description: true,
            purchaseCostSource: { select: { evidence: true } }, calculation: { select: { calculation: true } } },
          orderBy: { position: 'asc' },
        } },
      });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    if (!quote) return res.status(404).json({ error: 'quote_not_found' });
    const sources = quote.items.flatMap(item => item.purchaseCostSource ? [
      { positionId: item.id, position: item.position, evidence: item.purchaseCostSource.evidence },
    ] : []);
    const calculations = quote.items.flatMap(item => item.calculation ? [{
      positionId: item.id, position: item.position, title: positionTitleFields(item.metadata).title ?? item.description,
      unit: item.unit, basis: item.calculation.calculation,
    }] : []);
    return res.json({ data: { organizationId: actor.organizationId, quoteId: quote.id, quoteNumber: quote.number, sources, calculations } });
  } catch (error) {
    if (error instanceof QuoteEditError) return res.status(error.status).json({ error: error.code });
    console.error('Failed to fetch quote purchase costs', error);
    return res.status(503).json({ error: 'quote_purchase_cost_sources_unavailable' });
  }
});

router.get('/:id/tender-originals/:originalId', requireQuotePipelinePermission('QUOTE_DRAFT_UPDATE'), async (req: OrganizationRequest, res: Response) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.header('x-user-id')?.trim()) return res.status(401).json({ error: 'quote_tender_actor_required' });
  const { id, originalId } = req.params;
  if (id.length > 128 || !isTenderOriginalId(originalId)) return res.status(404).json({ error: 'quote_tender_original_not_found' });
  try {
    const original = await db.quoteTenderOriginal.findFirst({ where: { id: originalId, organizationId: req.tenantId!,
      items: { some: { quoteId: id, quote: { organizationId: req.tenantId! } } } } });
    if (!original) return res.status(404).json({ error: 'quote_tender_original_not_found' });
    const file = readQuoteTenderFile(original);
    if (!file || original.content.length !== file.byteSize || tenderOriginalDigest(original.content) !== file.sha256) {
      return res.status(409).json({ error: 'quote_tender_original_integrity_failed' });
    }
    return res.type('application/octet-stream').set('X-Content-Type-Options', 'nosniff')
      .set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName).replace(/['()*]/g, character => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)}`)
      .send(original.content);
  } catch (error) {
    console.error('Failed to retrieve quote tender original', error);
    return res.status(503).json({ error: 'quote_tender_original_unavailable' });
  }
});

router.get('/:id', async (req: OrganizationRequest, res: Response) => {
  try {
    const canReadTenderOrigin = !!req.header('x-user-id')?.trim() && hasQuotePipelinePermission(req.header('x-role'), 'QUOTE_DRAFT_UPDATE');
    const quote = await findQuoteById(req.params.id, req.tenantId!, canReadTenderOrigin);
    if (!quote) {
      return res.status(404).json({ error: 'Quote not found' });
    }

    res.setHeader('Cache-Control', 'private, no-store');
    res.json({ data: serializeQuote(quote, canReadTenderOrigin) });
  } catch (error) {
    console.error('Failed to fetch quote', error);
    res.status(500).json({ error: 'Failed to fetch quote' });
  }
});

router.post('/', requireQuotePipelinePermission('QUOTE_DRAFT_UPDATE'), json({ type: QUOTE_TENDER_CONTENT_TYPE, limit: '16mb', inflate: false }), async (req: OrganizationRequest, res: Response) => {
  try {
    const payload = req.body as QuotePayload;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return res.status(400).json({ error: 'quote_create_input_invalid' });
    if (payload.documentTemplate !== undefined && !parseDocumentTemplate(payload.documentTemplate)) return res.status(400).json({ error: 'document_template_invalid' });
    const organizationId = req.tenantId!;

    if (!payload.customerId || !payload.positions?.length) {
      return res.status(400).json({ error: 'customerId and positions are required' });
    }
    if (!Array.isArray(payload.positions) || payload.positions.length > 500 || payload.positions.some(position => !position || parsePositionTitle(position.title) === null || typeof position.description !== 'string' || !position.description.trim() || position.description.length > POSITION_DESCRIPTION_MAX)) return res.status(400).json({ error: 'quote_position_text_invalid' });
    if (payload.positions.some(position => position.tenderOrigin !== undefined && !readQuoteTenderOrigin(position.tenderOrigin))) return res.status(400).json({ error: 'quote_tender_origin_invalid' });
    const tenderOriginals = readTenderOriginalUploads(payload.tenderOriginals, payload.positions);
    if (tenderOriginals.length && !req.header('x-user-id')?.trim()) return res.status(401).json({ error: 'quote_tender_actor_required' });
    const selections = readQuotePurchaseCostSelections(payload.positions);
    const customer = await db.businessPartner.findFirst({ where: { id: payload.customerId, organizationId, roles: { has: 'CUSTOMER' }, status: 'ACTIVE' }, select: { id: true } });
    if (!customer) return res.status(409).json({ error: 'customer_not_active' });
    const prepared = prepareQuotePositions(payload.positions);
    payload.documentAdjustment = parseDocumentAdjustment(payload.documentAdjustment);
    const totals = quoteCommercialTotals(prepared.positions, 0, payload.documentAdjustment);
    const calculations = new Map<number, QuotePositionCalculation>();
    const laborSelections = new Map<number, NonNullable<ReturnType<typeof parseLaborExperienceSelection>>>();
    const materialSelections = new Map<number, NonNullable<ReturnType<typeof parseLaborExperienceSelection>>>();
    for (const [index, position] of prepared.positions.entries()) {
      const input = payload.positions[index].calculationBasis;
      const laborSelection = parseLaborExperienceSelection(payload.positions[index].laborExperience);
      if (laborSelection) {
        if (input === undefined) throw new QuoteEditError('quote_labor_experience_invalid');
        laborSelections.set(index, laborSelection);
      }
      const materialSelection = parseLaborExperienceSelection(payload.positions[index].materialExperience, 'quote_material_experience_invalid');
      if (materialSelection) {
        if (input === undefined || selections.has(index)) throw new QuoteEditError('quote_material_experience_invalid');
        materialSelections.set(index, materialSelection);
      }
      if (input === undefined) continue;
      const basis = calculateQuotePosition(position.quantity.toFixed(), input);
      if (!basis || payload.documentAdjustment || position.priceAdjustment) {
        throw new QuoteEditError('quote_calculation_invalid');
      }
      if (!position.unitPrice.eq(basis.salesPerUnit) || !position.total.eq(basis.salesNet)) {
        throw new QuoteEditError('quote_calculation_price_changed', 409);
      }
      const selection = selections.get(index);
      if (selection && basis.inputs.materialCost !== selection.effectiveUnitNet) {
        throw new QuoteEditError('quote_purchase_cost_source_changed', 409);
      }
      calculations.set(index, basis);
    }

    const createQuote = async (tx: PrismaClient | Prisma.TransactionClient, sources?: Map<number, QuotePurchaseCostEvidence>,
      laborSources?: Map<number, Awaited<ReturnType<typeof verifyLaborExperienceSelection>>>,
      materialSources?: Map<number, Awaited<ReturnType<typeof verifyMaterialExperienceSelection>>>) =>
      tx.quote.create({
        data: {
          documentTemplate: await freezeDocumentTemplate(tx, organizationId, 'quote', payload.customerId, payload.documentTemplate),
          number: await generateQuoteNumber(tx),
          customerId: payload.customerId,
          status: QuoteStatus.DRAFT,
          totalAmount: new Prisma.Decimal(totals.subtotalAmount),
          validUntil: payload.validUntil ? new Date(payload.validUntil) : null,
          organizationId,
          items: {
            create: prepared.positions.map((position, index) => {
              const evidence = sources?.get(index);
              const calculation = calculations.get(index);
              const laborExperience = laborSources?.get(index);
              const materialExperience = materialSources?.get(index);
              return {
                position: index + 1,
                description: position.description,
                quantity: new Prisma.Decimal(position.quantity),
                unit: position.unit,
                unitPrice: new Prisma.Decimal(position.unitPrice),
                category: position.category ?? null,
                metadata: toInputJsonValue(buildQuoteItemMetadata(payload, { ...payload.positions[index], priceAdjustment: position.priceAdjustment ?? null })),
                ...(evidence ? { purchaseCostSource: { create: { evidence } } } : {}),
                ...(calculation ? { calculation: { create: { calculation: { ...calculation,
                  ...(laborExperience ? { laborExperience } : {}), ...(materialExperience ? { materialExperience } : {}),
                } } } } : {}),
              };
            }),
          },
        } as unknown as Prisma.QuoteCreateInput,
        include: {
          items: true,
          customer: {
            select: {
              number: true, legalName: true, displayName: true, legacyAddress: true, phone: true, email: true,
              addresses: { select: { type: true, street: true, additionalLine: true, postalCode: true, city: true, countryCode: true, isDefault: true } },
              contacts: { select: { firstName: true, lastName: true, phone: true, email: true, isPrimary: true } },
            },
          },
          projects: {
            select: { id: true },
            take: 1,
          },
        },
      });

    const quote = await createWithQuoteNumberRetry(() => selections.size === 0 && calculations.size === 0 && !tenderOriginals.length ? createQuote(db) : db.$transaction(async tx => {
      const actor = purchaseCostActor(req);
      const sources = selections.size ? await verifyQuotePurchaseCostSources(tx, actor, prepared.positions, selections) : undefined;
      if (!sources && calculations.size) await assertQuotePurchaseCostAccess(tx, actor);
      const laborSources = new Map<number, Awaited<ReturnType<typeof verifyLaborExperienceSelection>>>();
      const verified = new Map<string, Awaited<ReturnType<typeof verifyLaborExperienceSelection>>>();
      for (const [index, selection] of laborSelections) {
        const calculation = calculations.get(index)!;
        const unit = prepared.positions[index].unit;
        const key = JSON.stringify([selection.id, selection.fingerprint, unit, calculation.inputs.laborHours, calculation.salesMode]);
        const evidence = verified.get(key) ?? await verifyLaborExperienceSelection(tx, organizationId, selection, unit, calculation);
        verified.set(key, evidence);
        laborSources.set(index, evidence);
      }
      const materialSources = new Map<number, Awaited<ReturnType<typeof verifyMaterialExperienceSelection>>>();
      const verifiedMaterial = new Map<string, Awaited<ReturnType<typeof verifyMaterialExperienceSelection>>>();
      for (const [index, selection] of materialSelections) {
        const calculation = calculations.get(index)!;
        const unit = prepared.positions[index].unit;
        const key = JSON.stringify([selection.id, selection.fingerprint, unit, calculation.inputs.materialCost, calculation.salesMode]);
        const evidence = verifiedMaterial.get(key) ?? await verifyMaterialExperienceSelection(tx, organizationId, selection, unit, calculation);
        verifiedMaterial.set(key, evidence);
        materialSources.set(index, evidence);
      }
      const created = await createQuote(tx, sources, laborSources, materialSources);
      if (tenderOriginals.length) await saveTenderOriginalUploads(tx, organizationId, created.id, tenderOriginals);
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 }));

    res.status(201).json({ data: { ...serializeQuote(quote as NonNullable<QuoteWithItems>),
      ...(tenderOriginals.length ? { hasTenderOriginals: true } : {}) } });
  } catch (error) {
    if (error instanceof QuoteEditError) return res.status(error.status).json({ error: error.code });
    if (error instanceof DocumentAdjustmentError) return res.status(400).json({ error: 'document_adjustment_invalid' });
    console.error('Failed to create quote', error);
    res.status(500).json({ error: 'Failed to create quote' });
  }
});

router.post('/:id/revisions', requireQuotePipelinePermission('QUOTE_REVISION_CREATE'), async (req: OrganizationRequest, res: Response) => {
  try {
    const input = parseQuoteRevisionInput(req.body);
    const organizationId = req.tenantId!;
    const createdBy = req.header('x-user-id')?.trim();
    if (!createdBy || createdBy.length > 128) return res.status(401).json({ error: 'quote_revision_actor_required' });
    // Retry the entire transaction on number contention, never a failed SQL statement within it.
    const result = await createWithQuoteNumberRetry(() => db.$transaction(async tx => {
      const readDraft = (id: string) => tx.quote.findFirst({ where: { id, organizationId }, include: { items: true, customer: { include: { addresses: true, contacts: true } }, previousRevision: true, nextRevision: true, projects: { select: { id: true }, take: 1 }, dispatches: { select: { id: true }, take: 1 }, customerOrderConfirmation: { select: { id: true } } } });
      await tx.$queryRaw(Prisma.sql`SELECT id FROM "Quote" WHERE id = ${req.params.id} AND "organizationId" = ${organizationId} FOR UPDATE`);
      const original = await tx.quote.findFirst({ where: { id: req.params.id, organizationId }, include: { items: { orderBy: { position: 'asc' } }, projects: { select: { id: true }, take: 1 }, dispatches: { select: { id: true }, take: 1 }, customerOrderConfirmation: { select: { id: true } }, nextRevision: true } });
      if (!original) throw new QuoteEditError('quote_not_found', 404);
      const replay = await tx.quoteRevision.findFirst({ where: { organizationId, idempotencyKey: input.idempotencyKey } });
      if (replay) {
        if (replay.sourceQuoteId !== original.id || replay.sourceVersion.toISOString() !== input.expectedUpdatedAt || replay.reason !== input.reason) throw new QuoteEditError('quote_revision_idempotency_conflict', 409);
        return { draft: await readDraft(replay.targetQuoteId), replayed: true };
      }
      assertQuoteRevisable(original, input.expectedUpdatedAt);
      if (findActiveConversionJob(original.id, organizationId)) throw new QuoteEditError('quote_document_locked', 409);
      if (await tx.quoteDispatch.count({ where: { organizationId, quoteId: original.id, status: { in: ['QUEUED', 'SENDING'] } } })) throw new QuoteEditError('quote_dispatch_pending', 409);
      const customer = await tx.businessPartner.findFirst({ where: { id: original.customerId, organizationId, roles: { has: 'CUSTOMER' }, status: 'ACTIVE' }, select: { id: true } });
      if (!customer) throw new QuoteEditError('customer_not_active', 409);
      if (original.currency !== 'EUR') throw new QuoteEditError('quote_revision_currency_unsupported', 409);
      // Validate/recompute server data, but copy decimal values rather than round-tripping through JS numbers.
      const prepared = prepareQuotePositions(original.items.map(item => ({ ...item, ...positionTitleFields(item.metadata), quantity: Number(item.quantity), unitPrice: Number(item.unitPrice), category: item.category ?? undefined })));
      if (original.items.some((item, index) => !item.quantity.eq(prepared.positions[index].quantity) || !item.unitPrice.eq(prepared.positions[index].unitPrice) || ((item.metadata as Record<string, unknown> | null)?.priceAdjustment != null && !storedPriceAdjustment(item.metadata, item.unitPrice)))) throw new QuoteEditError('quote_positions_need_review', 409);
      const documentAdjustment = storedDocumentAdjustment(original.items);
      const totals = quoteCommercialTotals(original.items, 0, documentAdjustment);
      if (!new Prisma.Decimal(totals.subtotalAmount).eq(original.totalAmount)) throw new QuoteEditError('quote_totals_require_review', 409);
      if (original.documentTemplate && !parseDocumentTemplate(original.documentTemplate)) throw new QuoteEditError('document_template_invalid', 409);
      const year = new Date().getFullYear();
      const numbers = await tx.quote.findMany({ where: { organizationId, number: { startsWith: `ANG-${year}-` } }, select: { number: true } });
      const context = { ...getQuoteContext(original), source: 'manual', calculationRunId: null, approvalStatus: 'draft', sentAt: null };
      const draft = await tx.quote.create({ data: { number: buildNextQuoteNumber(numbers.map(row => row.number), year), organizationId, customerId: original.customerId, currency: original.currency, status: 'DRAFT', totalAmount: original.totalAmount, validUntil: original.validUntil,
        ...(original.documentTemplate ? { documentTemplate: original.documentTemplate as Prisma.InputJsonValue } : {}),
        items: { create: original.items.map((item, index) => {
          const tenderOrigin = tenderOriginFromMetadata(item.metadata);
          return { position: index + 1, description: item.description, quantity: item.quantity, unit: item.unit,
            unitPrice: item.unitPrice, category: item.category, ...(item.tenderOriginalId ? { tenderOriginalId: item.tenderOriginalId } : {}), metadata: toInputJsonValue({
              positionTitle: positionTitleFields(item.metadata).title ?? null, priceAdjustment: storedPriceAdjustment(item.metadata, item.unitPrice) ?? null,
              documentAdjustment, quoteContext: context, ...(tenderOrigin ? { tenderOrigin } : {}),
            }) };
        }) },
      }, include: { items: { select: { id: true, position: true }, orderBy: { position: 'asc' } } } });
      const positionLinks = parseQuoteRevisionPositionLinks(original.items.map((item, index) => ({ sourceItemId: item.id, targetItemId: draft.items[index]?.id })));
      if (!positionLinks || draft.items.length !== original.items.length) throw new QuoteEditError('quote_revision_positions_unconfirmed', 409);
      await tx.quoteRevision.create({ data: { organizationId, customerId: original.customerId, sourceQuoteId: original.id, targetQuoteId: draft.id, sourceVersion: original.updatedAt, sourceNumber: original.number, targetNumber: draft.number, reason: input.reason, idempotencyKey: input.idempotencyKey, createdBy, positionLinks } });
      return { draft: await readDraft(draft.id), replayed: false };
    }));
    if (!result.draft) throw new QuoteEditError('quote_revision_response_unavailable', 409);
    return res.status(result.replayed ? 200 : 201).json({ data: serializeQuote(result.draft), replayed: result.replayed });
  } catch (error) {
    if (error instanceof QuoteEditError) return res.status(error.status).json({ error: error.code });
    if (error instanceof DocumentAdjustmentError) return res.status(409).json({ error: 'document_adjustment_invalid' });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'quote_revision_conflict' });
    console.error('Failed to create quote revision', error);
    return res.status(500).json({ error: 'quote_revision_creation_unconfirmed' });
  }
});

router.patch('/:id', requireQuotePipelinePermission('QUOTE_DRAFT_UPDATE'), async (req: OrganizationRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const payload = req.body;
    const statusOnly = payload && typeof payload === 'object' && !Array.isArray(payload) && Object.keys(payload).every(key => ['status', 'expectedUpdatedAt'].includes(key)) && typeof payload.status === 'string';
    if (statusOnly && !hasQuotePipelinePermission(req.header('x-role'), 'QUOTE_STATUS_UPDATE')) return res.status(403).json({ error: 'quote_status_permission_denied' });
    const edit = statusOnly ? null : parseDraftEdit(payload);
    const updated = await db.$transaction(async tx => {
      // Serialize content edits, status changes and dispatch capture for this tenant's quote.
      await tx.$queryRaw(Prisma.sql`SELECT id FROM "Quote" WHERE id = ${req.params.id} AND "organizationId" = ${organizationId} FOR UPDATE`);
      const existing = await tx.quote.findFirst({ where: { id: req.params.id, organizationId }, include: { items: true, projects: { select: { id: true }, take: 1 }, dispatches: { select: { id: true }, take: 1 }, customerOrderConfirmation: { select: { id: true } }, nextRevision: true } });
      if (!existing) throw new QuoteEditError('quote_not_found', 404);
      if (existing.nextRevision) throw new QuoteEditError('quote_superseded', 409);
      const updatedAt = new Date(Math.max(Date.now(), existing.updatedAt.getTime() + 1));
      if (!edit) {
        const status = resolveQuotePatchStatus(payload.status, existing.status as StoredQuoteStatus);
        if (!status.ok) throw new QuoteEditError('quote_status_invalid');
        // SENT comes only from successful delivery; no rollback of an accepted/linked document.
        if (status.status !== existing.status && (!(existing.status === 'DRAFT' || existing.status === 'SENT') || !['APPROVED', 'REJECTED'].includes(status.status))) throw new QuoteEditError('quote_status_transition_invalid', 409);
        if (payload.expectedUpdatedAt !== undefined && (typeof payload.expectedUpdatedAt !== 'string' || Date.parse(payload.expectedUpdatedAt) !== existing.updatedAt.getTime())) throw new QuoteEditError('quote_revision_conflict', 409);
        if (existing.projects.length || existing.customerOrderConfirmation) throw new QuoteEditError('quote_document_locked', 409);
        if (await tx.quoteDispatch.count({ where: { organizationId, quoteId: existing.id, status: { in: ['QUEUED', 'SENDING'] } } })) throw new QuoteEditError('quote_dispatch_pending', 409);
        const adjustment = storedDocumentAdjustment(existing.items);
        if (adjustment && !new Prisma.Decimal(quoteCommercialTotals(existing.items, 0, adjustment).subtotalAmount).eq(existing.totalAmount)) throw new QuoteEditError('quote_totals_require_review', 409);
        await tx.quote.update({ where: { id: existing.id }, data: { status: status.status as QuoteStatus, updatedAt } });
      } else {
        assertDraftEditable(existing, edit.expectedUpdatedAt);
        if (findActiveConversionJob(existing.id, organizationId)) throw new QuoteEditError('quote_document_locked', 409);
        const customer = await tx.businessPartner.findFirst({ where: { id: existing.customerId, organizationId, roles: { has: 'CUSTOMER' }, status: 'ACTIVE' }, select: { id: true } });
        if (!customer) throw new QuoteEditError('customer_not_active', 409);
        const original = new Map(existing.items.map(item => [item.id, item]));
        if (edit.positions.some(row => row.id && !original.has(row.id))) throw new QuoteEditError('quote_position_id_invalid');
        const originalAdjustment = storedDocumentAdjustment(existing.items);
        const documentAdjustment = edit.documentAdjustment === undefined ? originalAdjustment : edit.documentAdjustment;
        const totals = quoteCommercialTotals(edit.positions, 0, documentAdjustment);
        const adjustmentChanged = JSON.stringify(originalAdjustment) !== JSON.stringify(documentAdjustment);
        const positionChanged = (row: typeof edit.positions[number]) => {
          const before = row.id ? original.get(row.id) : undefined;
          return !before || before.description !== row.description || !before.quantity.eq(row.quantity) || !before.unitPrice.eq(row.unitPrice) ||
            before.unit !== row.unit || (before.category ?? 'other') !== (row.category ?? 'other') || positionTitleFields(before.metadata).title !== row.title ||
            JSON.stringify(storedPriceAdjustment(before.metadata, before.unitPrice) ?? null) !== JSON.stringify(row.priceAdjustment ?? null);
        };
        const commercialChanged = adjustmentChanged || existing.items.length !== edit.positions.length || edit.positions.some(positionChanged);
        const context = { ...getQuoteContext(existing), projectName: edit.projectName, ...(commercialChanged ? { source: 'manual', calculationRunId: null } : {}) };
        await tx.quoteItem.deleteMany({ where: { quoteId: existing.id, id: { notIn: edit.positions.flatMap(row => row.id ? [row.id] : []) } } });
        if (existing.items.some(item => item.tenderOriginalId && !edit.positions.some(row => row.id === item.id))) {
          await tx.quoteTenderOriginal.deleteMany({ where: { organizationId, quoteId: existing.id, items: { none: {} } } });
        }
        const changedIds = edit.positions.flatMap(row => row.id && (adjustmentChanged || positionChanged(row)) ? [row.id] : []);
        if (changedIds.length) {
          const where = { quoteItemId: { in: changedIds } };
          await tx.quoteItemPurchaseCostSource.deleteMany({ where });
          await tx.quoteItemCalculation.deleteMany({ where });
        }
        for (const [index, row] of edit.positions.entries()) {
          const before = row.id ? original.get(row.id) : undefined;
          const metadata = { ...((before?.metadata ?? {}) as Record<string, unknown>) };
          if (adjustmentChanged || positionChanged(row)) delete metadata.calculationReference;
          const data = { position: index + 1, description: row.description, quantity: row.quantity, unit: row.unit, unitPrice: row.unitPrice, category: row.category ?? null, metadata: toInputJsonValue({ ...metadata, quoteContext: context, positionTitle: row.title ?? null, priceAdjustment: row.priceAdjustment ?? null, documentAdjustment }) };
          if (row.id) await tx.quoteItem.update({ where: { id: row.id }, data });
          else await tx.quoteItem.create({ data: { ...data, quoteId: existing.id } });
        }
        await tx.quote.update({ where: { id: existing.id }, data: { totalAmount: new Prisma.Decimal(totals.subtotalAmount), validUntil: edit.validUntil, updatedAt } });
      }
      return tx.quote.findFirst({ where: { id: existing.id, organizationId }, include: { items: true, previousRevision: true, nextRevision: true, customer: { select: { number: true, legalName: true, displayName: true, legacyAddress: true, phone: true, email: true, addresses: { select: { type: true, street: true, additionalLine: true, postalCode: true, city: true, countryCode: true, isDefault: true } }, contacts: { select: { firstName: true, lastName: true, phone: true, email: true, isPrimary: true } } } }, projects: { select: { id: true }, take: 1 } } });
    });
    res.json({ data: serializeQuote(updated as NonNullable<QuoteWithItems>) });
  } catch (error) {
    if (error instanceof QuoteEditError) return res.status(error.status).json({ error: error.code });
    if (error instanceof DocumentAdjustmentError) return res.status(400).json({ error: 'document_adjustment_invalid' });
    console.error('Failed to update quote', error);
    res.status(500).json({ error: 'Failed to update quote' });
  }
});

router.delete('/:id', requireQuotePipelinePermission('QUOTE_DRAFT_UPDATE'), async (req: OrganizationRequest, res: Response) => {
  try {
    await db.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM "Quote" WHERE id = ${req.params.id} AND "organizationId" = ${req.tenantId!} FOR UPDATE`);
      const existing = await tx.quote.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, include: { previousRevision: true, nextRevision: true, projects: { select: { id: true }, take: 1 }, dispatches: { select: { id: true }, take: 1 }, customerOrderConfirmation: { select: { id: true } } } });
      if (!existing) throw new QuoteEditError('quote_not_found', 404);
      if (existing.previousRevision || existing.nextRevision) throw new QuoteEditError('quote_revision_retained', 409);
      assertDraftEditable(existing, existing.updatedAt);
      if (findActiveConversionJob(existing.id, req.tenantId!)) throw new QuoteEditError('quote_document_locked', 409);
      await tx.quote.delete({ where: { id: existing.id } });
    });
    res.status(204).send();
  } catch (error) {
    if (error instanceof QuoteEditError) return res.status(error.status).json({ error: error.code });
    if (error instanceof DocumentAdjustmentError) return res.status(400).json({ error: 'document_adjustment_invalid' });
    console.error('Failed to delete quote', error);
    res.status(500).json({ error: 'Failed to delete quote' });
  }
});

router.post('/:id/email-dispatches', requireQuotePipelinePermission('QUOTE_DISPATCH_SEND'), async (req: OrganizationRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const recipient = typeof req.body?.recipient === 'string' ? req.body.recipient.trim().toLowerCase() : '';
    const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    const expectedUpdatedAt = typeof req.body?.expectedUpdatedAt === 'string' ? req.body.expectedUpdatedAt : '';
    const taxTreatment = req.body?.taxTreatment === 'REVERSE_CHARGE_13B' ? 'REVERSE_CHARGE_13B' : 'STANDARD';
    const orientation = req.body?.orientation === 'landscape' ? 'landscape' : req.body?.orientation === 'portrait' ? 'portrait' : null;
    const taxRate = taxTreatment === 'REVERSE_CHARGE_13B' ? 0 : Number(req.body?.taxRate);
    if (req.body?.confirmation !== 'SEND_QUOTE_EMAIL' || !orientation || !isValidEmailRecipient(recipient) || idempotencyKey.length < 8 || idempotencyKey.length > 120 || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) return res.status(400).json({ error: 'quote_email_dispatch_input_invalid' });
    const replay = await db.quoteDispatch.findFirst({ where: { organizationId, idempotencyKey } });
    if (replay) {
      if (replay.quoteId !== req.params.id) return res.status(409).json({ error: 'quote_email_idempotency_conflict' });
      return res.status(200).json({ data: replay, replayed: true });
    }
    if (!readQuoteSmtpConfiguration()) return res.status(503).json({ error: 'quote_email_delivery_not_configured' });
    const quote = await findQuoteById(req.params.id, organizationId);
    if (!quote) return res.status(404).json({ error: 'Quote not found' });
    if (quote.nextRevision) return res.status(409).json({ error: 'quote_superseded' });
    if (!expectedUpdatedAt || new Date(expectedUpdatedAt).getTime() !== new Date(quote.updatedAt).getTime()) return res.status(409).json({ error: 'quote_revision_conflict' });
    if (quote.status === QuoteStatus.REJECTED || quote.status === QuoteStatus.CONVERTED) return res.status(409).json({ error: 'quote_not_dispatchable' });
    const organization = await db.organization.findUnique({ where: { id: organizationId }, select: { name: true, legalName: true, street: true, postalCode: true, city: true, countryCode: true, taxNumber: true, vatId: true, iban: true, bic: true, email: true, phone: true, website: true, logoUrl: true, primaryColor: true } });
    if (!organization?.name || !organization.street || !organization.postalCode || !organization.city) return res.status(409).json({ error: 'quote_issuer_profile_incomplete' });
    const customer = getCustomerPdfDetails(quote.customer); const context = getQuoteContext(quote);
    quote.items.sort((a: any, b: any) => a.position - b.position);
    const documentAdjustment = storedDocumentAdjustment(quote.items);
    const totals = quoteCommercialTotals(quote.items, taxRate, documentAdjustment, GROUPED_VAT_V1);
    if (!new Prisma.Decimal(quote.totalAmount).eq(totals.subtotalAmount)) return res.status(409).json({ error: 'quote_totals_require_review' });
    const snapshot: QuoteDispatchSnapshot = { schemaVersion: 1, capturedAt: new Date().toISOString(), quote: { id: quote.id, number: quote.number, status: quote.status, updatedAt: quote.updatedAt.toISOString(), currency: quote.currency, issueDate: quote.createdAt.toISOString(), validUntil: quote.validUntil?.toISOString() ?? null, projectName: context.projectName, netAmount: totals.subtotalAmount, taxTreatment, taxRate, taxAmount: totals.taxAmount, grossAmount: totals.totalAmount, orientation }, issuer: { ...organization }, customer: { id: quote.customerId, number: customer.customerNumber || quote.customerId, name: context.customerName, address: customer.customerAddress, contact: customer.customerContact, email: customer.customerEmail, phone: customer.customerPhone }, lines: quote.items.map((item: any, index: number) => ({ position: item.position, description: item.description, quantity: String(item.quantity), unit: item.unit, unitPrice: String(item.unitPrice), total: totals.netAmounts[index] })) };
    if (quote.documentTemplate) snapshot.documentTemplate = parseDocumentTemplate(quote.documentTemplate) ?? undefined;
    const revisionReference = quoteRevisionPdfReference(quote.previousRevision, quote.number);
    if (revisionReference) snapshot.revisionReference = revisionReference;
    if ('documentAdjustment' in totals && totals.documentAdjustment) snapshot.documentAdjustment = totals.documentAdjustment;
    snapshot.lines.forEach((line, index) => Object.assign(line, positionTitleFields(quote.items[index].metadata)));
    let dispatch;
    try {
      dispatch = await db.$transaction(async tx => {
        await tx.$queryRaw(Prisma.sql`SELECT id FROM "Quote" WHERE id = ${quote.id} AND "organizationId" = ${organizationId} FOR UPDATE`);
        const current = await tx.quote.findFirst({ where: { id: quote.id, organizationId }, select: { updatedAt: true, status: true, nextRevision: true } });
        if (!current) throw new QuoteEditError('quote_not_found', 404);
        if (current.nextRevision) throw new QuoteEditError('quote_superseded', 409);
        if (current.updatedAt.getTime() !== quote.updatedAt.getTime()) throw new QuoteEditError('quote_revision_conflict', 409);
        if (current.status === 'REJECTED' || current.status === 'CONVERTED') throw new QuoteEditError('quote_not_dispatchable', 409);
        return tx.quoteDispatch.create({ data: { organizationId, quoteId: quote.id, recipient, subject: typeof req.body.subject === 'string' ? req.body.subject.trim().slice(0, 200) || null : null, note: typeof req.body.note === 'string' ? req.body.note.trim().slice(0, 2000) || null : null, snapshot: snapshot as unknown as Prisma.InputJsonValue, snapshotHash: hashQuoteDispatchSnapshot(snapshot), idempotencyKey, status: 'QUEUED', sentBy: req.header('x-user-id')?.trim() || 'unknown' } });
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      dispatch = await db.quoteDispatch.findFirst({ where: { organizationId, idempotencyKey } });
      if (!dispatch) throw error;
      return res.status(200).json({ data: dispatch, replayed: true });
    }
    return res.status(202).json({ data: dispatch, replayed: false });
  } catch (error) {
    if (error instanceof QuoteEditError) return res.status(error.status).json({ error: error.code });
    if (error instanceof DocumentAdjustmentError) return res.status(409).json({ error: 'document_adjustment_invalid' });
    if (error instanceof QuoteRevisionReferenceError) return res.status(409).json({ error: error.message });
    console.error('Failed to queue quote email', error);
    return res.status(500).json({ error: 'Failed to queue quote email' });
  }
});

router.get('/:id/email-dispatches', requireQuotePipelinePermission('QUOTE_DISPATCH_READ'), async (req: OrganizationRequest, res: Response) => {
  const quote = await db.quote.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, select: { id: true } });
  if (!quote) return res.status(404).json({ error: 'Quote not found' });
  const dispatches = await db.quoteDispatch.findMany({
    where: { quoteId: req.params.id, organizationId: req.tenantId! },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { id: true, quoteId: true, recipient: true, status: true, attempts: true, maxAttempts: true, sentAt: true, lastError: true, createdAt: true, updatedAt: true },
  });
  return res.json({ data: dispatches });
});

router.get('/:id/email-dispatches/:dispatchId', requireQuotePipelinePermission('QUOTE_DISPATCH_READ'), async (req: OrganizationRequest, res: Response) => {
  const dispatch = await db.quoteDispatch.findFirst({ where: { id: req.params.dispatchId, quoteId: req.params.id, organizationId: req.tenantId! }, select: { id: true, quoteId: true, recipient: true, status: true, attempts: true, maxAttempts: true, sentAt: true, lastError: true, createdAt: true, updatedAt: true } });
  if (!dispatch) return res.status(404).json({ error: 'quote_dispatch_not_found' });
  return res.json({ data: dispatch });
});

router.post('/:id/email-dispatches/:dispatchId/retry', requireQuotePipelinePermission('QUOTE_DISPATCH_SEND'), async (req: OrganizationRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    if (req.body?.confirmation !== 'RETRY_QUOTE_EMAIL' || idempotencyKey.length < 8 || idempotencyKey.length > 120) return res.status(400).json({ error: 'quote_email_retry_input_invalid' });
    const replay = await db.quoteDispatch.findFirst({ where: { organizationId, idempotencyKey } });
    if (replay) {
      if (replay.quoteId !== req.params.id) return res.status(409).json({ error: 'quote_email_idempotency_conflict' });
      return res.status(200).json({ data: replay, replayed: true });
    }
    if (!readQuoteSmtpConfiguration()) return res.status(503).json({ error: 'quote_email_delivery_not_configured' });
    const original = await db.quoteDispatch.findFirst({ where: { id: req.params.dispatchId, quoteId: req.params.id, organizationId } });
    if (!original) return res.status(404).json({ error: 'quote_dispatch_not_found' });
    if (!canRetryQuoteEmailDispatch(original.status, original.attempts, original.maxAttempts)) return res.status(409).json({ error: 'quote_dispatch_not_retryable' });

    const dispatch = await db.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM "Quote" WHERE id = ${req.params.id} AND "organizationId" = ${organizationId} FOR UPDATE`);
      const quote = await tx.quote.findFirst({ where: { id: req.params.id, organizationId }, select: { nextRevision: true } });
      if (!quote) throw new QuoteEditError('quote_not_found', 404);
      if (quote.nextRevision) throw new QuoteEditError('quote_superseded', 409);
      return tx.quoteDispatch.create({
      data: {
        organizationId,
        quoteId: original.quoteId,
        recipient: original.recipient,
        subject: original.subject,
        note: original.note,
        snapshot: original.snapshot as Prisma.InputJsonValue,
        snapshotHash: original.snapshotHash,
        idempotencyKey,
        status: 'QUEUED',
        sentBy: req.header('x-user-id')?.trim() || 'unknown',
      },
      });
    });
    return res.status(202).json({ data: dispatch, replayed: false, restartedFrom: original.id });
  } catch (error) {
    if (error instanceof QuoteEditError) return res.status(error.status).json({ error: error.code });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'quote_dispatch_retry_conflict' });
    console.error('Failed to retry quote email', error);
    return res.status(500).json({ error: 'Failed to retry quote email' });
  }
});

router.post('/:id/send', async (req: OrganizationRequest, res: Response) => {
  return res.status(410).json({ error: 'unsafe_send_endpoint_removed', replacement: `/quotes/${req.params.id}/email-dispatches` });
});

router.post('/:quoteId/convert', requireQuotePipelinePermission('QUOTE_DRAFT_UPDATE'), async (req: OrganizationRequest, res: Response) => {
  const { quoteId } = req.params;
  const { requestedStartDate, templateId, options } = req.body ?? {};

  if (!quoteId) {
    return res.status(400).json({ error: 'quoteId is required' });
  }

  const tenantId = req.tenantId!;
  pruneConversionJobs();
  const quote = await findQuoteById(quoteId, tenantId);
  if (!quote) {
    return res.status(404).json({ error: 'Quote not found' });
  }
  if (![QuoteStatus.APPROVED, QuoteStatus.CONVERTED].includes(quote.status)) return res.status(409).json({ error: 'quote_not_accepted' });
  if (quote.nextRevision) return res.status(409).json({ error: 'quote_superseded' });

  const jobOptions: Record<string, unknown> = {
    requestedStartDate,
    templateId,
    ...(options ?? {}),
  };

  const activeJob = findActiveConversionJob(quoteId, tenantId);
  if (activeJob) {
    return res.status(202).json({
      data: {
        jobId: activeJob.jobId,
        status: activeJob.status,
        createdAt: activeJob.createdAt,
      },
    });
  }

  const job = buildJob(quoteId, tenantId, jobOptions);
  conversionJobs.set(job.jobId, job);
  scheduleCompletion(job, quote as NonNullable<QuoteWithItems>, tenantId);

  await enqueueEvent('quotes.conversion.requested', {
    jobId: job.jobId,
    quoteId,
    requestedStartDate,
    templateId,
    quoteStatus: quote.status,
  }).catch((error) => {
    console.error('Failed to enqueue conversion requested event', error);
  });

  return res.status(202).json({
    data: {
      jobId: job.jobId,
      status: job.status,
      createdAt: job.createdAt,
    },
  });
});

router.get('/conversion-jobs/:jobId', (req: OrganizationRequest, res: Response) => {
  pruneConversionJobs();
  const { jobId } = req.params;
  const job = conversionJobs.get(jobId);

  if (!job || !isConversionJobOwnedByTenant(job.tenantId, req.tenantId)) {
    return res.status(404).json({ error: 'Conversion job not found' });
  }

  const { quoteId, tenantId, options, ...publicJob } = job;
  return res.status(200).json({ data: publicJob });
});

export default router;
