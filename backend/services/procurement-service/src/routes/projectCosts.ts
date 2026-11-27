import { Router, type Response } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { positionTitleFields, readQuotePositionCalculation } from '@bauplan/common';
import { requireProcurementPermission, type ProcurementRequest } from '../middleware/context';
import { buildProjectProcurementCosts, projectInvoiceCostEvidence, purchaseLineUnitCost } from '../domain/projectProcurementCosts';
import { buildPurchaseSections, PurchaseSectionError, purchaseSectionChange, purchaseSectionId, verifyPurchaseSectionSplits } from '../domain/projectPurchaseSections';
import { buildPurchasePositions, readPurchasePositionChange, verifyPurchasePositionSplits } from '../domain/projectPurchasePositions';
import { createMaterialExperienceRouter } from './materialExperience';

const router: Router = Router();
const db = getPrismaClient();
const recordLimit = 2000;
const detailLimit = 20000;
const sectionPath = '/projects/:id/purchase-sections';
const positionPath = '/projects/:id/purchase-positions';
router.use(createMaterialExperienceRouter(db));

router.get('/calculation-purchase-prices', requireProcurementPermission('PROJECT_COST_READ'), async (req: ProcurementRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const { search, ...other } = req.query;
  if (typeof search !== 'string' || search.length > 100 || search.trim().length < 2 || /[\x00-\x1f\x7f]/.test(search) || Object.keys(other).length) {
    return res.status(400).json({ error: 'calculation_purchase_price_query_invalid' });
  }
  const organizationId = req.tenantId!;
  const term = search.trim();
  const contains = { contains: term.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const };
  const asOfDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  const pageSize = 25;
  try {
    const data = await db.$transaction(async tx => {
      const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
      if (!actor) throw new PurchaseSectionError(403, 'project_cost_permission_denied');
      const rows = await tx.supplierInvoiceLine.findMany({
        where: {
          netAmount: { gt: 0 }, quantity: { gt: 0 }, unit: { not: '' },
          supplierInvoice: { organizationId, status: { in: ['APPROVED', 'PAID'] }, currency: 'EUR', approvedAt: { not: null },
            approvedBy: { not: null }, matchStatus: { not: 'BLOCKED' }, invoiceDate: { lte: new Date(asOfDate) },
            supplier: { organizationId }, originalDocument: { is: { organizationId } } },
          purchaseOrderLine: { inventoryItem: { organizationId }, purchaseOrder: { organizationId, currency: 'EUR' } },
          OR: [{ description: contains }, { purchaseOrderLine: { inventoryItem: { OR: [{ sku: contains }, { name: contains }] } } }],
        },
        select: {
          id: true, description: true, unit: true, netAmount: true, quantity: true, unitPrice: true,
          adjustments: { take: 1001, select: { kind: true, netAmount: true } },
          purchaseOrderLine: { select: { inventoryItem: { select: { sku: true, name: true } },
            purchaseOrder: { select: { supplierId: true, projectId: true } } } },
          supplierInvoice: { select: { id: true, number: true, invoiceNumber: true, invoiceDate: true, supplierId: true,
            supplier: { select: { name: true } }, originalDocument: { select: { sha256: true } } } },
        },
        orderBy: [{ supplierInvoice: { invoiceDate: 'desc' } }, { id: 'asc' }], take: pageSize + 1,
      });
      const visible = rows.slice(0, pageSize);
      const projectIds = [...new Set(visible.flatMap(line => line.purchaseOrderLine.purchaseOrder.projectId ?? []))];
      const projects = projectIds.length ? await tx.project.findMany({
        where: { organizationId, id: { in: projectIds } }, select: { id: true, number: true, name: true },
      }) : [];
      const projectById = new Map(projects.map(({ id, ...project }) => [id, project]));
      const entries = visible.map(line => {
        const invoice = line.supplierInvoice;
        const { supplierId, projectId } = line.purchaseOrderLine.purchaseOrder;
        const originalSha256 = invoice.originalDocument?.sha256;
        if (supplierId !== invoice.supplierId || !line.unit.trim() ||
          !originalSha256 || !/^[a-f0-9]{64}$/.test(originalSha256) || line.adjustments.length > 1000) throw new Error('project_cost_source_inconsistent');
        return {
          id: line.id, description: line.description, unit: line.unit, ...purchaseLineUnitCost(line),
          invoiceId: invoice.id, invoiceNumber: invoice.number, supplierInvoiceNumber: invoice.invoiceNumber, supplierName: invoice.supplier.name,
          invoiceDate: invoice.invoiceDate.toISOString().slice(0, 10), originalSha256, item: line.purchaseOrderLine.inventoryItem,
          project: projectId ? projectById.get(projectId) ?? null : null,
        };
      });
      return { schemaVersion: 1 as const, organizationId, asOfDate, search: term, hasMore: rows.length > pageSize, entries };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    return res.json({ data });
  } catch (error) {
    if (error instanceof PurchaseSectionError) return res.status(error.status).json({ error: error.code });
    return res.status(503).json({ error: 'calculation_purchase_prices_unavailable' });
  }
});

async function loadProjectCosts(tx: Prisma.TransactionClient, organizationId: string, projectId: string, invoiceId?: string) {
  const project = await tx.project.findFirst({ where: { id: projectId, organizationId }, select: { id: true, number: true, name: true } });
  if (!project) return null;
  const invoiceWhere: Prisma.SupplierInvoiceWhereInput = { organizationId, id: invoiceId, status: { not: 'REJECTED' }, OR: [
    { directProjectId: projectId },
    { purchaseOrder: { projectId, organizationId } }, { lines: { some: { purchaseOrderLine: { purchaseOrder: { projectId, organizationId } } } } },
    { orderAllocations: { some: { organizationId, purchaseOrder: { projectId, organizationId } } } },
    { ancillaryCosts: { some: { allocations: { some: { organizationId, OR: [{ projectId }, { purchaseOrder: { projectId, organizationId } }] } } } } },
  ] };
  const counts = await Promise.all([
    tx.supplierInvoice.count({ where: invoiceWhere }),
    tx.supplierInvoiceLine.count({ where: { supplierInvoice: invoiceWhere } }),
    tx.supplierInvoiceLineAdjustment.count({ where: { invoiceLine: { supplierInvoice: invoiceWhere } } }),
    tx.supplierInvoiceAncillaryCost.count({ where: { supplierInvoice: invoiceWhere } }),
    tx.supplierInvoiceAncillaryCostAllocation.count({ where: { ancillaryCost: { supplierInvoice: invoiceWhere } } }),
    tx.supplierInvoiceOrderAllocation.count({ where: { supplierInvoice: invoiceWhere } }),
  ]);
  if (counts[0] > recordLimit || counts.slice(1).some(count => count > detailLimit)) throw new Error('project_cost_limit');
  const invoices = await tx.supplierInvoice.findMany({ where: invoiceWhere, orderBy: { id: 'asc' }, take: recordLimit + 1,
    include: { supplier: { select: { name: true } }, originalDocument: { select: { id: true, fileName: true, sha256: true } },
      lines: { include: { adjustments: { orderBy: { sequence: 'asc' } }, purchaseOrderLine: { select: { purchaseOrderId: true } } } },
      ancillaryCosts: { include: { allocations: true } }, orderAllocations: true } });
  const projectOrderIds = invoiceId ? [] : await tx.purchaseOrder.findMany({ where: { organizationId, projectId }, select: { id: true }, take: recordLimit + 1 });
  const relatedIds = [...new Set([...projectOrderIds.map(order => order.id), ...invoices.flatMap(invoice => [invoice.purchaseOrderId,
    ...invoice.lines.map(line => line.purchaseOrderLine.purchaseOrderId), ...invoice.orderAllocations.map(allocation => allocation.purchaseOrderId),
    ...invoice.ancillaryCosts.flatMap(cost => cost.allocations.map(allocation => allocation.purchaseOrderId))].filter((id): id is string => id !== null))])];
  if (relatedIds.length > recordLimit) throw new Error('project_cost_limit');
  const orderWhere = { organizationId, id: { in: relatedIds } };
  const orderCounts = await Promise.all([
    tx.purchaseOrderLine.count({ where: { purchaseOrder: orderWhere } }),
    tx.goodsReceiptLine.count({ where: { goodsReceipt: { organizationId, status: 'COMPLETED', purchaseOrder: orderWhere } } }),
    tx.goodsReceipt.count({ where: { organizationId, status: 'COMPLETED', purchaseOrder: orderWhere } }),
  ]);
  if (orderCounts.some(count => count > detailLimit)) throw new Error('project_cost_limit');
  const orders = await tx.purchaseOrder.findMany({ where: orderWhere, include: { lines: true,
    goodsReceipts: { where: { organizationId, status: 'COMPLETED' }, select: { supplierDeliveryNoteNumber: true, lines: { select: { purchaseOrderLineId: true } } } } } });
  return buildProjectProcurementCosts({ organizationId, project, now: new Date(), orders,
    invoices: invoices.map(({ supplier, originalDocument, ...invoice }) => ({ ...invoice, supplierName: supplier.name, original: originalDocument })) });
}

router.get('/projects/:id/costs', requireProcurementPermission('PROJECT_COST_READ'), async (req: ProcurementRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.params.id || req.params.id.length > 128 || Object.keys(req.query).length) return res.status(400).json({ error: 'project_cost_query_invalid' });
  const organizationId = req.tenantId!; const projectId = req.params.id;
  try {
    const result = await db.$transaction(tx => loadProjectCosts(tx, organizationId, projectId),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    if (!result) return res.status(404).json({ error: 'project_not_found' });
    return res.json({ data: result });
  } catch {
    // Missing or inconsistent sources must not appear as a successful zero-cost report.
    return res.status(503).json({ error: 'project_cost_report_unavailable' });
  }
});

router.get('/projects/:id/costs/invoices/:invoiceId', requireProcurementPermission('PROJECT_COST_READ'), async (req: ProcurementRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const { id: projectId, invoiceId } = req.params;
  const { entryId, ...other } = req.query;
  if (!purchaseSectionId(projectId) || !purchaseSectionId(invoiceId) || typeof entryId !== 'string' ||
      entryId.length > 500 || !entryId.startsWith(invoiceId + '/') || !/^[a-zA-Z0-9._/-]+$/.test(entryId) || Object.keys(other).length) {
    return res.status(400).json({ error: 'project_cost_query_invalid' });
  }
  const organizationId = req.tenantId!;
  try {
    const result = await db.$transaction(async tx => {
      const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
      if (!actor) throw new PurchaseSectionError(403, 'project_cost_permission_denied');
      const report = await loadProjectCosts(tx, organizationId, projectId, invoiceId);
      return report ? projectInvoiceCostEvidence(report, entryId) : null;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    if (!result) return res.status(404).json({ error: 'project_cost_invoice_not_found' });
    return res.json({ data: result });
  } catch (error) {
    if (error instanceof PurchaseSectionError) return res.status(error.status).json({ error: error.code });
    return res.status(503).json({ error: 'project_cost_report_unavailable' });
  }
});

async function purchaseSectionContext(tx: Prisma.TransactionClient, req: ProcurementRequest, lock: boolean) {
  const { tenantId: organizationId, actorId: viewerId, actorRole } = req;
  const projectId = req.params.id;
  if (!organizationId || !viewerId || (actorRole !== 'ADMIN' && actorRole !== 'MANAGER')) throw new PurchaseSectionError(403, 'purchase_section_permission_denied');
  if (!purchaseSectionId(projectId) || Object.keys(req.query).length) throw new PurchaseSectionError(400, 'purchase_section_input_invalid');
  const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: viewerId, role: actorRole, status: 'ACTIVE' }, select: { id: true } });
  if (!actor) throw new PurchaseSectionError(403, 'purchase_section_permission_denied');
  const projectSelect = { status: true, archivedAt: true, quoteId: true, customerId: true } as const;
  const project = lock ? (await tx.$queryRaw<{ status: string; archivedAt: Date | null; quoteId: string | null; customerId: string }[]>`
    SELECT status, "archivedAt", "quoteId", "customerId" FROM "Project" WHERE "organizationId" = ${organizationId} AND "id" = ${projectId} FOR UPDATE
  `)[0] : await tx.project.findUnique({ where: { organizationId_id: { organizationId, id: projectId } }, select: projectSelect });
  if (!project) throw new PurchaseSectionError(404, 'project_not_found');
  const canWrite = !project.archivedAt && project.status !== 'CANCELLED';
  if (lock && !canWrite) throw new PurchaseSectionError(409, 'purchase_section_read_only');
  return { organizationId, projectId, viewerId, userId: actor.id, canWrite, project };
}

async function readPurchaseSections(tx: Prisma.TransactionClient, context: Awaited<ReturnType<typeof purchaseSectionContext>>) {
  const { organizationId, projectId, canWrite, viewerId } = context;
  const report = await loadProjectCosts(tx, organizationId, projectId);
  if (!report) throw new PurchaseSectionError(404, 'project_not_found');
  const sections = await tx.projectSection.findMany({
    where: { organizationId, projectId }, select: { id: true, name: true }, orderBy: [{ position: 'asc' }, { id: 'asc' }], take: 1001,
  });
  const saved = await tx.projectPurchaseSectionDistribution.findMany({
    where: { organizationId, projectId }, select: { supplierInvoiceId: true, version: true, basis: true, splits: true }, take: recordLimit + 1,
  });
  return buildPurchaseSections(report, sections, saved, canWrite, viewerId);
}

function sectionFailure(res: Response, error: unknown) {
  if (error instanceof PurchaseSectionError) return res.status(error.status).json({ error: error.code });
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2034', 'P2002'].includes(error.code)) {
    return res.status(409).json({ error: 'purchase_section_conflict' });
  }
  return res.status(503).json({ error: 'purchase_section_unavailable' });
}

router.use(sectionPath, (_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); }, requireProcurementPermission('PROJECT_COST_READ'));
router.get(sectionPath, async (req: ProcurementRequest, res) => {
  try {
    const data = await db.$transaction(async tx => readPurchaseSections(tx, await purchaseSectionContext(tx, req, false)),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    return res.json({ data });
  } catch (error) { return sectionFailure(res, error); }
});

router.post(sectionPath + '/:invoiceId', async (req: ProcurementRequest, res) => {
  try {
    const supplierInvoiceId = req.params.invoiceId;
    if (!purchaseSectionId(supplierInvoiceId)) throw new PurchaseSectionError(400, 'purchase_section_input_invalid');
    const change = purchaseSectionChange(req.body);
    const version = await db.$transaction(async tx => {
      const context = await purchaseSectionContext(tx, req, true);
      const { organizationId, projectId, userId } = context;
      const report = await readPurchaseSections(tx, context);
      const invoice = report.invoices.find(row => row.invoiceId === supplierInvoiceId);
      if (!invoice) throw new PurchaseSectionError(404, 'purchase_section_invoice_unavailable');
      if (invoice.basis !== change.basis || invoice.version !== change.expectedVersion) throw new PurchaseSectionError(409, 'purchase_section_conflict');
      verifyPurchaseSectionSplits(change.splits, report.sections, invoice.projectNet);
      if (!invoice.needsReview && JSON.stringify(invoice.splits) === JSON.stringify(change.splits)) return invoice.version;
      const key = { organizationId, projectId, supplierInvoiceId };
      const where = { organizationId_projectId_supplierInvoiceId: key };
      const before = invoice.version > 0 ? await tx.projectPurchaseSectionDistribution.findUniqueOrThrow({ where }) : null;
      const after = { basis: change.basis, version: invoice.version + 1, splits: change.splits };
      await tx.projectPurchaseSectionDistribution.upsert({ where, create: { ...key, ...after }, update: after });
      await tx.auditLog.create({ data: {
        organizationId, userId, action: 'PROJECT_PURCHASE_SECTION_DISTRIBUTION_CHANGED', resource: 'ProjectPurchaseSectionDistribution',
        resourceId: supplierInvoiceId, changes: { projectId, reason: change.reason, projectNet: invoice.projectNet,
          before: before ? { basis: before.basis, version: before.version, splits: before.splits as Prisma.InputJsonValue } : null,
          after },
      } });
      return after.version;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    return res.json({ data: { projectId: req.params.id, invoiceId: supplierInvoiceId, basis: change.basis, version } });
  } catch (error) { return sectionFailure(res, error); }
});

async function readPurchasePositions(tx: Prisma.TransactionClient, context: Awaited<ReturnType<typeof purchaseSectionContext>>) {
  const { organizationId, projectId, project, canWrite } = context;
  if (!project.quoteId) return null;
  const quote = await tx.quote.findFirst({
    where: { id: project.quoteId, organizationId, customerId: project.customerId, currency: 'EUR',
      status: { in: ['APPROVED', 'CONVERTED'] }, nextRevision: { is: null } },
    select: { id: true, number: true, items: {
      select: { id: true, position: true, description: true, metadata: true, quantity: true, unitPrice: true, calculation: true },
      orderBy: [{ position: 'asc' }, { id: 'asc' }], take: 501,
    } },
  });
  if (!quote || !quote.number.trim() || quote.number.length > 120 || !quote.items.length || quote.items.length > 500 ||
    quote.items.some(item => item.position < 1 || !purchaseSectionId(item.id))) return null;
  const positions = quote.items.map(item => {
    const basis = readQuotePositionCalculation(item.calculation?.calculation);
    const plannedNet = basis?.plannedNet != null && item.quantity.eq(basis.quantity) && item.unitPrice.eq(basis.salesPerUnit)
      ? new Prisma.Decimal(basis.inputs.materialCost).plus(basis.inputs.equipmentCost).plus(basis.inputs.subcontractorCost)
        .times(item.quantity).toFixed(2, Prisma.Decimal.ROUND_HALF_UP) : null;
    return { positionId: item.id, position: item.position, title: (positionTitleFields(item.metadata).title ?? item.description).trim().slice(0, 200) || `Position ${item.position}`,
      plannedNet };
  });
  const [report, saved] = await Promise.all([
    loadProjectCosts(tx, organizationId, projectId),
    tx.projectPurchasePositionDistribution.findMany({ where: { organizationId, projectId }, take: recordLimit + 1 }),
  ]);
  if (!report) throw new PurchaseSectionError(404, 'project_not_found');
  return { ...buildPurchasePositions(report, { id: quote.id, number: quote.number, positions }, saved, canWrite),
    canLearn: project.status === 'COMPLETED' };
}

function positionFailure(res: Response, error: unknown) {
  if (error instanceof PurchaseSectionError) return res.status(error.status).json({ error: error.code });
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2034', 'P2002'].includes(error.code)) {
    return res.status(409).json({ error: 'purchase_position_conflict' });
  }
  return res.status(503).json({ error: 'purchase_position_unavailable' });
}

router.use(positionPath, (_req, res, next) => { res.setHeader('Cache-Control', 'private, no-store'); next(); }, requireProcurementPermission('PROJECT_COST_READ'));
router.get(positionPath, async (req: ProcurementRequest, res) => {
  try {
    const data = await db.$transaction(async tx => readPurchasePositions(tx, await purchaseSectionContext(tx, req, false)),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    return res.json({ data });
  } catch (error) { return positionFailure(res, error); }
});

router.post(positionPath, async (req: ProcurementRequest, res) => {
  try {
    const change = readPurchasePositionChange(req.body);
    const { entryId, basis } = change;
    const version = await db.$transaction(async tx => {
      const context = await purchaseSectionContext(tx, req, true);
      const { organizationId, projectId, userId } = context;
      const report = await readPurchasePositions(tx, context);
      const entry = report?.entries.find(row => row.entryId === entryId);
      if (!report || !entry) throw new PurchaseSectionError(404, 'purchase_position_entry_unavailable');
      if (entry.basis !== basis || entry.version !== change.expectedVersion) throw new PurchaseSectionError(409, 'purchase_position_conflict');
      verifyPurchasePositionSplits(change.splits, report.positions, entry.amount);
      if (!entry.needsReview && JSON.stringify(entry.splits) === JSON.stringify(change.splits)) return entry.version;

      const key = { organizationId, projectId, entryId };
      const where = { organizationId_projectId_entryId: key };
      const existing = await tx.projectPurchasePositionDistribution.findUnique({ where });
      if (!existing && await tx.projectPurchasePositionDistribution.count({ where: { organizationId, projectId } }) >= recordLimit) {
        throw new PurchaseSectionError(422, 'purchase_position_limit');
      }
      const after = { basis, version: entry.version + 1, splits: change.splits };
      await tx.projectPurchasePositionDistribution.upsert({ where, create: { ...key, supplierInvoiceId: entry.invoiceId, ...after }, update: after });
      await tx.auditLog.create({ data: {
        organizationId, userId, action: 'PROJECT_PURCHASE_POSITION_DISTRIBUTION_CHANGED', resource: 'ProjectPurchasePositionDistribution',
        resourceId: entryId, changes: { projectId, invoiceId: entry.invoiceId, quoteNumber: report.quoteNumber, reason: change.reason, amount: entry.amount,
          before: existing ? { basis: existing.basis, version: existing.version, splits: existing.splits as Prisma.InputJsonValue } : null,
          after },
      } });
      return after.version;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    return res.json({ data: { projectId: req.params.id, entryId, basis, version } });
  } catch (error) { return positionFailure(res, error); }
});

export default router;
