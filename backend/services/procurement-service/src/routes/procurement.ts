import { createHash, randomUUID } from 'node:crypto';
import { readCompanyLetterhead } from '@bauplan/common';
import { raw, Router, type NextFunction, type Response } from 'express';
import {
  getPrismaClient,
  InvoiceTaxTreatment,
  Prisma,
  PurchaseOrderStatus,
  SupplierInvoiceMatchStatus,
  SupplierInvoiceStatus,
} from '@bauplan/database';
import { buildThreeWayMatch, buildInvoiceReview, validateGoodsReceipt } from '../domain/threeWayMatch';
import { calculateInvoiceLineAmounts } from '../domain/invoiceLineAmounts';
import { projectSupplierInvoiceHistory, supplierInvoiceHistoryActions } from '../domain/supplierInvoiceHistory';
import { readSupplierInvoicePriceHistory } from '../domain/supplierInvoicePriceHistory';
import { parsePriceClarification, priceClarificationAction, projectPriceClarification, readPriceClarifications } from '../domain/supplierInvoicePriceClarification';
import { MAX_SUPPLIER_INVOICE_ORIGINAL_BYTES, validateDocumentInboxOriginal, validateSupplierInvoiceOriginal } from '../domain/supplierInvoiceOriginal';
import { extractStructuredInvoice, invoiceProjectReferenceLookup, invoiceProjectReferences, type InvoiceExtraction } from '../domain/documentInboxExtraction';
import { buildDocumentInboxMatchProposal, type MatchCandidate } from '../domain/documentInboxMatch';
import { extractDocumentText } from '../domain/documentTextExtraction';
import { extractDeliveryNoteFromText } from '../domain/deliveryNoteExtraction';
import { buildSupplierConfirmationProposal, orderDocumentKey, orderDocumentUnit } from '../domain/supplierOrderDocument';
import { assertSupplierOrderEvidenceSchema, confirmationCandidates, dispatchMatchesCurrentOrder, loadConfirmationOrders, readSupplierOrderOriginal, supplierOrderEvidenceReady } from '../domain/supplierOrderDocumentContext';
import { buildDeliveryNoteMatchProposal } from '../domain/deliveryNoteMatch';
import { hasProcurementPermission } from '../domain/procurementAccess';
import { assertNoDuplicateReceipt } from '../domain/receiptDuplicate';
import { buildMultiOrderDeliveryProposal, type DeliveryPositionAssignment } from '../domain/deliveryNoteMultiOrderMatch';
import { canReprocessDocument, parseDocumentReprocessInput } from '../domain/documentInboxReprocess';
import { DocumentInboxSearchError, parseDocumentInboxSearch, documentInboxSearchWhere, documentInboxCursor } from '../domain/documentInboxSearch';
import { assertAcceptedEInvoiceValidation, buildEInvoiceValidationRecord, toEInvoiceValidationSummary } from '../domain/documentEInvoiceValidation';
import { loadSelectableDirectProject, parseDirectInvoiceProjectChange, parseDirectSupplierInvoice, verifyDirectStructuredInvoice } from '../domain/directSupplierInvoice';
import { confirmAncillaryCostSelections } from '../domain/ancillaryCostConfirmation';
import { projectPurchaseOrderHistory, purchaseOrderHistoryActions } from '../domain/purchaseOrderHistory';
import { buildPurchaseOrderDispatchSnapshot, deriveSupplierConfirmationStatus, hashPurchaseOrderDispatchSnapshot, type PurchaseOrderDispatchSnapshot } from '../domain/purchaseOrderDispatch';
import { buildPurchaseOrderEmailSubject } from '../domain/purchaseOrderEmail';
import { parseBusinessPartnerInput, parseBusinessPartnerUpdateInput, parseSupplierInput, parseInventoryItemInput, parseSupplierStatusInput, parseInventoryPriceInput, masterDataHistoryActions, projectMasterDataHistory } from '../domain/procurementMasterData';
import { formatProjectDeliveryAddress } from '../domain/businessPartnerAddress';
import { enforceDocumentMalwareScan } from '../security/documentMalwareScanner';
import projectCostsRouter from './projectCosts';
import documentInboxLinksRouter from './documentInboxLinks';
import { validateEInvoiceXml } from '../security/eInvoiceStandardValidator';
import {
  calculateProcurementMigrationHash,
  parseProcurementMigrationSource,
  PROCUREMENT_MIGRATION_CANONICALIZATION,
  PROCUREMENT_MIGRATION_CONFIRMATION,
  stableProcurementCode,
  type ProcurementMigrationSource,
} from '../domain/procurementMigration';
import { verifyProcurementMigration } from '../domain/procurementMigrationVerification';
import {
  parseProcurementRolloutAction,
  parseProcurementWriteAction,
  procurementRolloutActive,
  procurementWriteActive,
} from '../domain/procurementRollout';
import {
  type ProcurementRequest,
  requireProcurementPermission,
} from '../middleware/context';

const router: Router = Router();
const db = getPrismaClient();
router.use(projectCostsRouter);
router.use(documentInboxLinksRouter);

const asNumber = (value: unknown) => Number(String(value));
const asDate = (value: unknown) => {
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) throw new Error('date_invalid');
  return date;
};

const nextNumber = async (
  transaction: Prisma.TransactionClient,
  organizationId: string,
  type: 'order' | 'receipt' | 'invoice',
) => {
  const year = new Date().getFullYear();
  const count = type === 'order'
    ? await transaction.purchaseOrder.count({ where: { organizationId } })
    : type === 'receipt'
      ? await transaction.goodsReceipt.count({ where: { organizationId } })
      : await transaction.supplierInvoice.count({ where: { organizationId } });
  const prefix = type === 'order' ? 'BE' : type === 'receipt' ? 'WE' : 'ER';
  return `${prefix}-${year}-${String(count + 1).padStart(4, '0')}`;
};

const audit = (
  transaction: Prisma.TransactionClient,
  req: ProcurementRequest,
  action: string,
  entityType: string,
  entityId: string,
  payload: Prisma.InputJsonValue,
) => transaction.procurementAuditEvent.create({
  data: {
    id: randomUUID(),
    organizationId: req.tenantId!,
    actorId: req.actorId!,
    actorRole: req.actorRole!,
    action,
    entityType,
    entityId,
    payload,
  },
});

const loadDocumentInboxMatchContext = async (
  transaction: Prisma.TransactionClient,
  organizationId: string,
  itemId: string,
) => {
  const item = await transaction.documentInboxItem.findFirst({
    where: { id: itemId, organizationId, documentType: 'SUPPLIER_INVOICE' },
    include: { eInvoiceValidations: { orderBy: { sequence: 'desc' }, take: 1 } },
  });
  if (!item?.extraction) throw new Error('document_inbox_extraction_not_found');
  const orders = await transaction.purchaseOrder.findMany({
    where: {
      organizationId,
      status: { in: [PurchaseOrderStatus.ORDERED, PurchaseOrderStatus.PARTIALLY_RECEIVED, PurchaseOrderStatus.RECEIVED] },
    },
    include: {
      supplier: true,
      lines: { include: { inventoryItem: true, supplierInvoiceLines: { include: { supplierInvoice: true } } } },
      goodsReceipts: { where: { status: 'COMPLETED' }, include: { lines: true } },
      confirmations: { where: { isCurrentRevision: true }, orderBy: { receivedAt: 'desc' }, take: 1 },
    },
    orderBy: { orderDate: 'desc' },
    take: 200,
  });
  const candidates: MatchCandidate[] = orders.map((order) => ({
    id: order.id, number: order.number, version: order.version, supplierName: order.supplier.name, currency: order.currency,
    totalAmount: asNumber(order.totalAmount), projectId: order.projectId,
    confirmationNumber: order.confirmations[0]?.confirmationNumber,
    confirmationAmount: order.confirmations[0] ? asNumber(order.confirmations[0].confirmedTotalAmount) : undefined,
    deliveryNoteNumbers: order.goodsReceipts.map((receipt) => receipt.supplierDeliveryNoteNumber).filter((value): value is string => Boolean(value)),
    lines: order.lines.map((line) => ({
      id: line.id, description: line.inventoryItem.name, sku: line.inventoryItem.sku, unit: line.inventoryItem.unit,
      quantity: asNumber(line.quantity), receivedQuantity: asNumber(line.receivedQuantity), unitPrice: asNumber(line.unitPrice),
      alreadyInvoicedQuantity: line.supplierInvoiceLines
        .filter((invoiceLine) => invoiceLine.supplierInvoice.status !== SupplierInvoiceStatus.REJECTED)
        .reduce((sum, invoiceLine) => sum + asNumber(invoiceLine.quantity), 0),
    })),
  }));
  const extraction = item.extraction as unknown as InvoiceExtraction;
  const latestValidation = item.eInvoiceValidations[0];
  if (latestValidation) extraction.standardValidation = toEInvoiceValidationSummary(latestValidation);
  const projectReferences = invoiceProjectReferences(extraction.projectReferences ?? []);
  const projectMatches = await Promise.all(projectReferences.map(async reference => {
    const { numbers, description } = invoiceProjectReferenceLookup(reference);
    const lookup = Prisma.sql`lower(number) IN (${Prisma.join(numbers)}) OR lower(name) = lower(${reference})`;
    const matches = await transaction.$queryRaw<{ id: string; number: string; name: string; directMatch: boolean }[]>`
      SELECT id, number, name, (${lookup}) AS "directMatch"
      FROM "Project" WHERE "organizationId" = ${organizationId}
        AND ((${lookup}) OR lower(name) = lower(${description}::text))
      ORDER BY "directMatch" DESC, id LIMIT 2`;
    const direct = matches[0]?.directMatch ? matches[0] : null;
    return { reference, project: direct && matches.length === 1 ? { id: direct.id, number: direct.number, name: direct.name } : null,
      ambiguous: Boolean(direct && matches.length > 1) };
  }));
  return { item, orders, extraction, proposal: { ...buildDocumentInboxMatchProposal(extraction, candidates), projectMatches } };
};

const loadStoredSupplierInvoiceReview = async (
  transaction: Prisma.TransactionClient,
  organizationId: string,
  invoiceId: string,
) => {
  const invoice = await transaction.supplierInvoice.findFirst({
    where: { id: invoiceId, organizationId },
    include: { lines: { include: { adjustments: { orderBy: { sequence: 'asc' } } } }, orderAllocations: true, ancillaryCosts: { include: { allocations: true } },
      originalDocument: { select: { id: true, sha256: true } }, directProject: { select: { id: true, number: true, name: true } } },
  });
  if (!invoice) throw new Error('supplier_invoice_not_found');
  if (invoice.directProjectId) {
    const invoiceNetAmount = asNumber(invoice.netAmount);
    const totalsMatch = Boolean(invoice.directProject && !invoice.purchaseOrderId && invoice.originalDocument && invoice.netAmount.gt(0)
      && !invoice.lines.length && !invoice.ancillaryCosts.length && !invoice.orderAllocations.length);
    return { invoice, orders: [], comparison: { currentMatchStatus: null, priceTolerancePercent: null, warnings: [], lines: [] },
      financialConsistency: { lineNetAmount: 0, ancillaryNetAmount: 0, allocatedNetAmount: 0, invoiceNetAmount, totalsMatch } };
  }
  if (!invoice.purchaseOrderId) throw new Error('invoice_match_unreliable');
  const orderIds = invoice.orderAllocations.length ? invoice.orderAllocations.map((allocation) => allocation.purchaseOrderId) : [invoice.purchaseOrderId];
  const orders = await transaction.purchaseOrder.findMany({
    where: { organizationId, id: { in: orderIds } },
    include: { lines: true },
  });
  if (orders.length !== new Set(orderIds).size) throw new Error('purchase_order_not_found');
  const orderLineIds = orders.flatMap((order) => order.lines.map((line) => line.id));
  const others = await transaction.supplierInvoice.findMany({
    where: { organizationId, id: { not: invoice.id }, lines: { some: { purchaseOrderLineId: { in: orderLineIds } } } },
    include: { lines: { where: { purchaseOrderLineId: { in: orderLineIds } } } },
  });
  const normalizeLine = (line: { purchaseOrderLineId: string; quantity: Prisma.Decimal; unitPrice: Prisma.Decimal;
    adjustments?: Array<{ kind: 'ALLOWANCE' | 'CHARGE'; netAmount: Prisma.Decimal; reason: string | null }> }) => ({
    purchaseOrderLineId: line.purchaseOrderLineId, quantity: asNumber(line.quantity), unitPrice: asNumber(line.unitPrice),
    adjustments: line.adjustments?.map((adjustment) => ({ kind: adjustment.kind, amount: asNumber(adjustment.netAmount), reason: adjustment.reason ?? undefined })),
  });
  const comparison = buildInvoiceReview(
    orders.flatMap((order) => order.lines.map((line) => ({ id: line.id, quantity: asNumber(line.quantity), receivedQuantity: asNumber(line.receivedQuantity), unitPrice: asNumber(line.unitPrice) }))),
    others.map((other) => ({ status: other.status, lines: other.lines.map(normalizeLine) })),
    invoice.lines.map(normalizeLine),
    orders.every((order) => invoice.currency === order.currency),
  );
  const lineNetAmount = invoice.lines.reduce((sum, line) => sum + asNumber(line.netAmount), 0);
  const ancillaryNetAmount = invoice.ancillaryCosts.reduce((sum, cost) => sum + asNumber(cost.netAmount), 0);
  const allocatedNetAmount = invoice.orderAllocations.reduce((sum, allocation) => sum + asNumber(allocation.allocatedNetAmount), 0);
  const invoiceNetAmount = asNumber(invoice.netAmount);
  const financialConsistency = {
    lineNetAmount, ancillaryNetAmount, allocatedNetAmount, invoiceNetAmount,
    totalsMatch: invoice.lines.every((line) => Math.abs(calculateInvoiceLineAmounts({ ...normalizeLine(line), lineNumber: 1, description: '' }).netAmount - asNumber(line.netAmount)) <= 0.005)
      && Math.abs(lineNetAmount + ancillaryNetAmount - invoiceNetAmount) <= 0.005
      && Math.abs(allocatedNetAmount - invoiceNetAmount) <= 0.005,
  };
  return { invoice, orders, comparison, financialConsistency };
};

const respondWithError = (res: Response, error: unknown) => {
  const message = error instanceof Error ? error.message : 'procurement_request_failed';
  if (message === 'procurement_permission_denied') return res.status(403).json({ error: message });
  const prismaCode = typeof error === 'object' && error && 'code' in error
    ? String((error as { code?: unknown }).code ?? '')
    : '';
  // Never return SQL, paths or stored business values from a database exception.
  if (/^P\d{4}$/.test(prismaCode)) {
    const conflict = prismaCode === 'P2002' || prismaCode === 'P2034';
    return res.status(conflict ? 409 : 500).json({ error: prismaCode === 'P2002' ? 'procurement_unique_conflict'
      : prismaCode === 'P2034' ? 'version_conflict' : 'procurement_storage_failed' });
  }
  const conflictErrors = new Set([
    'order_document_review_required',
    'order_document_revision_conflict',
    'order_document_source_mismatch',
    'inventory_revision_conflict',
    'inventory_price_unchanged',
    'supplier_revision_conflict',
    'supplier_status_unchanged',
    'supplier_not_active',
    'supplier_code_exists',
    'business_partner_number_exists',
    'business_partner_revision_conflict',
    'business_partner_supplier_role_in_use',
    'inventory_sku_exists',
    'version_conflict',
    'receipt_exceeds_order_quantity',
    'invoice_blocked',
    'invoice_match_unreliable',
    'supplier_invoice_direct_confirmation_required',
    'supplier_invoice_direct_project_not_editable',
    'supplier_invoice_direct_project_unchanged',
    'invoice_not_approvable',
    'invoice_not_rejectable',
    'invoice_not_payable',
    'supplier_invoice_original_exists',
    'supplier_invoice_original_duplicate',
    'supplier_invoice_original_missing',
    'document_inbox_duplicate',
    'delivery_note_review_changed',
    'delivery_note_match_not_safe',
    'supplier_delivery_note_already_received',
    'document_inbox_already_linked',
    'document_inbox_match_not_safe',
    'document_inbox_project_review_required',
    'document_inbox_line_match_not_safe',
    'document_inbox_tax_review_required',
    'document_inbox_total_mismatch',
    'document_inbox_einvoice_validation_missing',
    'document_inbox_einvoice_validation_mismatch',
    'document_inbox_einvoice_validation_failed',
    'document_inbox_email_original_quarantined',
    'document_reprocess_revision_conflict',
    'document_reprocess_not_allowed',
    'order_not_rejectable',
    'order_not_cancellable',
    'order_not_reschedulable',
    'order_expected_date_unchanged',
    'order_not_amendable',
    'order_amendment_unchanged',
    'order_not_follow_up_source',
    'order_not_dispatchable',
    'dispatch_revision_not_current',
    'purchase_order_dispatch_not_sent',
    'idempotency_key_conflict',
    'supplier_confirmation_number_exists',
    'order_has_downstream_documents',
    'order_not_invoiceable',
    'procurement_target_not_empty',
    'procurement_import_already_completed',
    'procurement_source_hash_mismatch',
    'procurement_projects_missing',
    'procurement_rollout_revision_conflict',
    'procurement_rollout_verification_required',
    'procurement_rollout_already_active',
    'procurement_rollout_not_active',
    'procurement_import_not_completed',
    'procurement_write_revision_conflict',
    'procurement_write_already_active',
    'procurement_write_not_active',
    'procurement_write_rollout_not_active',
  ]);
  const notFoundErrors = new Set([
    'purchase_order_not_found',
    'supplier_not_found',
    'business_partner_not_found',
    'inventory_item_not_found',
    'project_not_found',
    'supplier_invoice_not_found',
    'purchase_order_dispatch_not_found',
    'document_inbox_item_not_found',
    'document_inbox_extraction_not_found',
    'document_inbox_email_not_found',
    'einvoice_validation_not_found',
  ]);
  const serviceUnavailableErrors = new Set(['document_scanner_unavailable', 'order_document_schema_unavailable']);
  const status = notFoundErrors.has(message)
    ? 404
    : serviceUnavailableErrors.has(message)
      ? 503
    : conflictErrors.has(message)
      ? 409
      : 400;
  return res.status(status).json({ error: message });
};

const localOrderStatus = {
  draft: PurchaseOrderStatus.DRAFT,
  pending_approval: PurchaseOrderStatus.PENDING_APPROVAL,
  approved: PurchaseOrderStatus.APPROVED,
  ordered: PurchaseOrderStatus.ORDERED,
  partially_received: PurchaseOrderStatus.PARTIALLY_RECEIVED,
  received: PurchaseOrderStatus.RECEIVED,
  cancelled: PurchaseOrderStatus.CANCELLED,
} as const;

const localPriority = {
  low: 'LOW',
  medium: 'MEDIUM',
  high: 'HIGH',
  critical: 'URGENT',
} as const;

const localInvoiceStatus = {
  pending_review: SupplierInvoiceStatus.PENDING_REVIEW,
  approved: SupplierInvoiceStatus.APPROVED,
  rejected: SupplierInvoiceStatus.REJECTED,
  paid: SupplierInvoiceStatus.PAID,
} as const;

const requireActiveProcurementWriteRollout = async (
  req: ProcurementRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const receipt = await db.procurementImportReceipt.findUnique({
      where: { organizationId: req.tenantId! },
    });
    if (!receipt || !procurementWriteActive(receipt)) {
      return res.status(409).json({ error: 'procurement_write_rollout_not_active' });
    }
    return next();
  } catch (error) {
    return respondWithError(res, error);
  }
};

const lockProcurementWriteRollout = async (
  transaction: Prisma.TransactionClient,
  organizationId: string,
) => {
  await transaction.$queryRaw(
    Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${organizationId}), 731001)::text AS "lock"`,
  );
};

const assertActiveProcurementWriteRollout = async (
  transaction: Prisma.TransactionClient,
  organizationId: string,
) => {
  await lockProcurementWriteRollout(transaction, organizationId);
  const receipt = await transaction.procurementImportReceipt.findUnique({
    where: { organizationId },
  });
  if (!receipt || !procurementWriteActive(receipt)) {
    throw new Error('procurement_write_rollout_not_active');
  }
};

const getMigrationTargetState = async (
  transaction: Prisma.TransactionClient,
  organizationId: string,
) => {
  const [purchaseOrders, goodsReceipts, supplierInvoices, importReceipt] = await Promise.all([
    transaction.purchaseOrder.count({ where: { organizationId } }),
    transaction.goodsReceipt.count({ where: { organizationId } }),
    transaction.supplierInvoice.count({ where: { organizationId } }),
    transaction.procurementImportReceipt.findUnique({ where: { organizationId } }),
  ]);
  return {
    purchaseOrders,
    goodsReceipts,
    supplierInvoices,
    importReceipt,
    empty: purchaseOrders === 0 && goodsReceipts === 0 && supplierInvoices === 0 && !importReceipt,
  };
};

const missingMigrationProjects = async (
  transaction: Prisma.TransactionClient,
  organizationId: string,
  source: ProcurementMigrationSource,
) => {
  const requested = Array.from(new Set(
    source.purchaseOrders.map((order) => order.projectId).filter((id): id is string => Boolean(id)),
  ));
  if (requested.length === 0) return [];
  const projects = await transaction.project.findMany({
    where: { organizationId, id: { in: requested } },
    select: { id: true },
  });
  const found = new Set(projects.map((project) => project.id));
  return requested.filter((id) => !found.has(id));
};

type ProcurementMigrationReader = Pick<
  Prisma.TransactionClient,
  'procurementImportReceipt' | 'purchaseOrder' | 'goodsReceipt' | 'supplierInvoice'
>;

const readMigrationVerification = async (
  transaction: ProcurementMigrationReader,
  organizationId: string,
  source: ProcurementMigrationSource,
) => {
  const [receipt, purchaseOrders, goodsReceipts, supplierInvoices] = await Promise.all([
    transaction.procurementImportReceipt.findUnique({ where: { organizationId } }),
    transaction.purchaseOrder.findMany({
      where: { organizationId, sourceLocalId: { not: null } },
      select: { sourceLocalId: true },
    }),
    transaction.goodsReceipt.findMany({
      where: { organizationId, sourceLocalId: { not: null } },
      select: { sourceLocalId: true },
    }),
    transaction.supplierInvoice.findMany({
      where: { organizationId, sourceLocalId: { not: null } },
      select: { sourceLocalId: true },
    }),
  ]);
  const verification = verifyProcurementMigration(source, receipt, {
    purchaseOrders: purchaseOrders.flatMap((item) => item.sourceLocalId ? [item.sourceLocalId] : []),
    goodsReceipts: goodsReceipts.flatMap((item) => item.sourceLocalId ? [item.sourceLocalId] : []),
    supplierInvoices: supplierInvoices.flatMap((item) => item.sourceLocalId ? [item.sourceLocalId] : []),
  });
  return { receipt, verification };
};

router.post(
  '/migration-preview',
  requireProcurementPermission('MIGRATION_IMPORT'),
  async (req: ProcurementRequest, res: Response) => {
    const parsed = parseProcurementMigrationSource(req.body?.source);
    if (!parsed.ok) return res.status(400).json({ error: 'procurement_source_invalid', details: parsed.errors });
    try {
      const [target, missingProjectIds] = await Promise.all([
        getMigrationTargetState(db, req.tenantId!),
        missingMigrationProjects(db, req.tenantId!, parsed.value),
      ]);
      const sourceHash = calculateProcurementMigrationHash(parsed.value);
      return res.json({
        data: {
          schemaVersion: parsed.value.schemaVersion,
          sourceHash,
          hashAlgorithm: 'sha256',
          canonicalization: PROCUREMENT_MIGRATION_CANONICALIZATION,
          importable: target.empty && missingProjectIds.length === 0,
          target: {
            empty: target.empty,
            purchaseOrders: target.purchaseOrders,
            goodsReceipts: target.goodsReceipts,
            supplierInvoices: target.supplierInvoices,
            importedAt: target.importReceipt?.importedAt ?? null,
          },
          source: {
            purchaseOrders: parsed.value.purchaseOrders.length,
            goodsReceipts: parsed.value.goodsReceipts.length,
            supplierInvoices: parsed.value.supplierInvoices.length,
          },
          missingProjectIds,
        },
      });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/migration-import',
  requireProcurementPermission('MIGRATION_IMPORT'),
  async (req: ProcurementRequest, res: Response) => {
    if (req.body?.confirmation !== PROCUREMENT_MIGRATION_CONFIRMATION) {
      return res.status(400).json({ error: 'procurement_import_confirmation_required' });
    }
    const parsed = parseProcurementMigrationSource(req.body?.source);
    if (!parsed.ok) return res.status(400).json({ error: 'procurement_source_invalid', details: parsed.errors });
    const sourceHash = calculateProcurementMigrationHash(parsed.value);
    if (req.body?.sourceHash !== sourceHash) {
      return res.status(409).json({ error: 'procurement_source_hash_mismatch' });
    }

    try {
      const result = await db.$transaction(async (transaction) => {
        const target = await getMigrationTargetState(transaction, req.tenantId!);
        if (target.importReceipt) throw new Error('procurement_import_already_completed');
        if (!target.empty) throw new Error('procurement_target_not_empty');
        const missingProjectIds = await missingMigrationProjects(transaction, req.tenantId!, parsed.value);
        if (missingProjectIds.length > 0) throw new Error('procurement_projects_missing');

        const receivedByLine = new Map<string, number>();
        for (const receipt of parsed.value.goodsReceipts) {
          for (const line of receipt.lines) {
            receivedByLine.set(
              line.purchaseOrderLineId,
              (receivedByLine.get(line.purchaseOrderLineId) ?? 0) + line.quantity,
            );
          }
        }

        const supplierByName = new Map<string, { id: string }>();
        const orderIdByLocalId = new Map<string, string>();
        const orderLineByLocalId = new Map<string, { id: string; inventoryItemId: string }>();
        for (const order of parsed.value.purchaseOrders) {
          const supplierKey = order.supplierName.trim().toLocaleUpperCase('de-DE');
          let supplier = supplierByName.get(supplierKey);
          if (!supplier) {
            const supplierCode = stableProcurementCode('SUP', supplierKey);
            const existingPartner = await transaction.businessPartner.findFirst({
              where: { organizationId: req.tenantId!, number: supplierCode }, select: { id: true },
            });
            const partner = existingPartner ?? await transaction.businessPartner.create({
              data: {
                id: randomUUID(), organizationId: req.tenantId!, number: supplierCode,
                legalName: order.supplierName, displayName: order.supplierName, roles: ['SUPPLIER'],
                createdBy: req.actorId!, updatedBy: req.actorId!,
              },
              select: { id: true },
            });
            supplier = await transaction.supplier.upsert({
              where: { organizationId_code: { organizationId: req.tenantId!, code: supplierCode } },
              update: { name: order.supplierName },
              create: {
                organizationId: req.tenantId!,
                businessPartnerId: partner.id,
                code: supplierCode,
                name: order.supplierName,
              },
              select: { id: true },
            });
            supplierByName.set(supplierKey, supplier);
          }

          const preparedLines: Array<{
            localId: string;
            serverId: string;
            inventoryItemId: string;
            quantity: Prisma.Decimal;
            receivedQuantity: Prisma.Decimal;
            unitPrice: Prisma.Decimal;
            totalPrice: Prisma.Decimal;
            requiredDate: Date;
            notes?: string;
          }> = [];
          for (const line of order.lines) {
            const sku = stableProcurementCode('SKU', `${supplierKey}|${line.description}|${line.unit}`);
            const inventory = await transaction.inventoryItem.upsert({
              where: { organizationId_sku: { organizationId: req.tenantId!, sku } },
              update: {
                name: line.description,
                unit: line.unit,
                unitPrice: new Prisma.Decimal(line.unitPrice),
                supplierId: supplier.id,
              },
              create: {
                organizationId: req.tenantId!,
                sku,
                name: line.description,
                category: 'Lokaler Import',
                unit: line.unit,
                unitPrice: new Prisma.Decimal(line.unitPrice),
                supplierId: supplier.id,
              },
              select: { id: true },
            });
            preparedLines.push({
              localId: line.id,
              serverId: randomUUID(),
              inventoryItemId: inventory.id,
              quantity: new Prisma.Decimal(line.quantity),
              receivedQuantity: new Prisma.Decimal(receivedByLine.get(line.id) ?? 0),
              unitPrice: new Prisma.Decimal(line.unitPrice),
              totalPrice: new Prisma.Decimal(line.quantity * line.unitPrice),
              requiredDate: new Date(order.requiredDate),
              notes: line.projectPhaseId ? `Projektphase: ${line.projectPhaseId}` : undefined,
            });
          }
          const totalAmount = preparedLines.reduce(
            (sum, line) => sum.plus(line.totalPrice),
            new Prisma.Decimal(0),
          );
          const created = await transaction.purchaseOrder.create({
            data: {
              organizationId: req.tenantId!,
              sourceLocalId: order.id,
              number: order.number,
              supplierId: supplier.id,
              projectId: order.projectId ?? undefined,
              status: localOrderStatus[order.status],
              priority: localPriority[order.priority],
              costCenter: order.costCenterId,
              orderDate: new Date(order.orderDate),
              expectedDate: new Date(order.confirmedDeliveryDate ?? order.requiredDate),
              totalAmount,
              deliveryAddress: order.deliveryAddress,
              requestedBy: order.requestedBy,
              notes: order.notes || undefined,
              approvedBy: order.approvedBy ?? undefined,
              approvedAt: order.approvedBy ? new Date(order.updatedAt) : undefined,
              createdAt: new Date(order.createdAt),
              updatedAt: new Date(order.updatedAt),
              lines: {
                create: preparedLines.map(({ localId: _localId, serverId, ...line }) => ({
                  id: serverId,
                  ...line,
                })),
              },
            },
          });
          orderIdByLocalId.set(order.id, created.id);
          preparedLines.forEach((line) => {
            orderLineByLocalId.set(line.localId, {
              id: line.serverId,
              inventoryItemId: line.inventoryItemId,
            });
          });
        }

        for (const receipt of parsed.value.goodsReceipts) {
          const purchaseOrderId = orderIdByLocalId.get(receipt.purchaseOrderId)!;
          const receiptOrder = await transaction.purchaseOrder.findFirstOrThrow({ where: { id: purchaseOrderId, organizationId: req.tenantId! } });
          await assertNoDuplicateReceipt(transaction, req.tenantId!, receiptOrder.supplierId, receipt.supplierDeliveryNoteNumber);
          await transaction.goodsReceipt.create({
            data: {
              organizationId: req.tenantId!,
              sourceLocalId: receipt.id,
              number: receipt.number,
              purchaseOrderId,
              supplierDeliveryNoteNumber: receipt.supplierDeliveryNoteNumber,
              receiptDate: new Date(receipt.receivedAt),
              receivedBy: receipt.receivedBy,
              status: 'COMPLETED',
              notes: receipt.notes || undefined,
              createdAt: new Date(receipt.receivedAt),
              lines: {
                create: receipt.lines.map((line) => {
                  const mapped = orderLineByLocalId.get(line.purchaseOrderLineId)!;
                  return {
                    purchaseOrderLineId: mapped.id,
                    inventoryItemId: mapped.inventoryItemId,
                    receivedQuantity: new Prisma.Decimal(line.quantity),
                    qualityCheck: 'PASSED' as const,
                  };
                }),
              },
            },
          });
        }

        const sourceOrderById = new Map(parsed.value.purchaseOrders.map((order) => [order.id, order]));
        const previousInvoicesByOrder = new Map<string, ProcurementMigrationSource['supplierInvoices']>();
        for (const invoice of [...parsed.value.supplierInvoices].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
          const sourceOrder = sourceOrderById.get(invoice.purchaseOrderId)!;
          const previous = previousInvoicesByOrder.get(sourceOrder.id) ?? [];
          const match = buildThreeWayMatch(
            sourceOrder.lines.map((line) => ({
              id: line.id,
              quantity: line.quantity,
              receivedQuantity: receivedByLine.get(line.id) ?? 0,
              unitPrice: line.unitPrice,
            })),
            previous.map((item) => ({
              status: localInvoiceStatus[item.status],
              lines: item.lines.map((line) => ({
                purchaseOrderLineId: line.purchaseOrderLineId,
                quantity: line.quantity,
                unitPrice: line.unitPrice,
              })),
            })),
            invoice.lines.map((line) => ({
              purchaseOrderLineId: line.purchaseOrderLineId,
              quantity: line.quantity,
              unitPrice: line.unitPrice,
            })),
          );
          const orderId = orderIdByLocalId.get(sourceOrder.id)!;
          const supplierKey = sourceOrder.supplierName.trim().toLocaleUpperCase('de-DE');
          const supplier = supplierByName.get(supplierKey)!;
          const importedInvoice = await transaction.supplierInvoice.create({
            data: {
              organizationId: req.tenantId!,
              sourceLocalId: invoice.id,
              number: invoice.number,
              invoiceNumber: invoice.number,
              invoiceDate: new Date(invoice.invoiceDate),
              dueDate: new Date(invoice.dueDate),
              status: localInvoiceStatus[invoice.status],
              matchStatus: match.status,
              netAmount: new Prisma.Decimal(match.netAmount),
              taxRate: new Prisma.Decimal(invoice.taxRate),
              supplierId: supplier.id,
              purchaseOrderId: orderId,
              approvedBy: invoice.approvedBy ?? undefined,
              approvedAt: invoice.approvedBy ? new Date(invoice.updatedAt) : undefined,
              paidBy: invoice.status === 'paid' ? (invoice.approvedBy ?? invoice.createdBy) : undefined,
              paidAt: invoice.paidAt ? new Date(invoice.paidAt) : undefined,
              createdAt: new Date(invoice.createdAt),
              updatedAt: new Date(invoice.updatedAt),
              lines: {
                create: match.lines.map((line, index) => ({
                  purchaseOrderLineId: orderLineByLocalId.get(line.purchaseOrderLineId)!.id,
                  description: invoice.lines[index].description,
                  unit: invoice.lines[index].unit,
                  quantity: new Prisma.Decimal(line.quantity),
                  unitPrice: new Prisma.Decimal(line.unitPrice),
                  netAmount: new Prisma.Decimal(line.netAmount),
                  priceDeviationPercent: new Prisma.Decimal(line.priceDeviationPercent),
                })),
              },
            },
          });
          await transaction.supplierInvoiceOrderAllocation.create({
            data: {
              organizationId: req.tenantId!, supplierInvoiceId: importedInvoice.id,
              purchaseOrderId: orderId, allocatedNetAmount: new Prisma.Decimal(match.netAmount),
            },
          });
          previousInvoicesByOrder.set(sourceOrder.id, [...previous, invoice]);
        }

        const receipt = await transaction.procurementImportReceipt.create({
          data: {
            organizationId: req.tenantId!,
            schemaVersion: parsed.value.schemaVersion,
            sourceHash,
            canonicalization: PROCUREMENT_MIGRATION_CANONICALIZATION,
            purchaseOrderCount: parsed.value.purchaseOrders.length,
            goodsReceiptCount: parsed.value.goodsReceipts.length,
            supplierInvoiceCount: parsed.value.supplierInvoices.length,
            importedBy: req.actorId!,
            sourceExportedAt: new Date(parsed.value.exportedAt),
          },
        });
        await audit(transaction, req, 'LOCAL_PROCUREMENT_IMPORTED', 'ProcurementImportReceipt', receipt.id, {
          sourceHash,
          purchaseOrders: parsed.value.purchaseOrders.length,
          goodsReceipts: parsed.value.goodsReceipts.length,
          supplierInvoices: parsed.value.supplierInvoices.length,
        });
        return receipt;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      return res.status(201).json({ data: result });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/migration-verification',
  requireProcurementPermission('MIGRATION_IMPORT'),
  async (req: ProcurementRequest, res: Response) => {
    const parsed = parseProcurementMigrationSource(req.body?.source);
    if (!parsed.ok) return res.status(400).json({ error: 'procurement_source_invalid', details: parsed.errors });
    try {
      const organizationId = req.tenantId!;
      const { receipt, verification } = await readMigrationVerification(db, organizationId, parsed.value);
      return res.json({
        data: {
          ...verification,
          receipt,
          rollout: receipt ? {
            active: procurementRolloutActive(receipt),
            revision: receipt.rolloutRevision,
            authorizedAt: receipt.rolloutAuthorizedAt,
            revokedAt: receipt.rolloutRevokedAt,
          } : null,
        },
      });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/migration-rollout/authorize',
  requireProcurementPermission('MIGRATION_IMPORT'),
  async (req: ProcurementRequest, res: Response) => {
    const action = parseProcurementRolloutAction(req.body, 'authorize');
    if (action.ok === false) return res.status(400).json({ error: 'procurement_rollout_input_invalid', details: action.errors });
    const source = parseProcurementMigrationSource(req.body?.source);
    if (source.ok === false) return res.status(400).json({ error: 'procurement_source_invalid', details: source.errors });
    try {
      const organizationId = req.tenantId!;
      const receipt = await db.$transaction(async (transaction) => {
        const state = await readMigrationVerification(transaction, organizationId, source.value);
        if (!state.receipt) throw new Error('procurement_import_not_completed');
        if (state.receipt.rolloutRevision !== action.value.expectedRevision) {
          throw new Error('procurement_rollout_revision_conflict');
        }
        if (!state.verification.verified) throw new Error('procurement_rollout_verification_required');
        if (procurementRolloutActive(state.receipt)) throw new Error('procurement_rollout_already_active');
        const authorizedAt = new Date();
        const updated = await transaction.procurementImportReceipt.updateMany({
          where: {
            id: state.receipt.id,
            organizationId,
            rolloutRevision: action.value.expectedRevision,
          },
          data: {
            rolloutRevision: { increment: 1 },
            rolloutAuthorizedAt: authorizedAt,
            rolloutAuthorizedBy: req.actorId!,
            rolloutRevokedAt: null,
            rolloutRevokedBy: null,
          },
        });
        if (updated.count !== 1) throw new Error('procurement_rollout_revision_conflict');
        await audit(transaction, req, 'PROCUREMENT_SERVER_ROLLOUT_AUTHORIZED', 'ProcurementImportReceipt', state.receipt.id, {
          sourceHash: state.verification.sourceHash,
          previousRevision: action.value.expectedRevision,
          nextRevision: action.value.expectedRevision + 1,
        });
        return transaction.procurementImportReceipt.findUniqueOrThrow({ where: { id: state.receipt.id } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(201).json({ data: receipt });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/migration-rollout/revoke',
  requireProcurementPermission('MIGRATION_IMPORT'),
  async (req: ProcurementRequest, res: Response) => {
    const action = parseProcurementRolloutAction(req.body, 'revoke');
    if (action.ok === false) return res.status(400).json({ error: 'procurement_rollout_input_invalid', details: action.errors });
    try {
      const organizationId = req.tenantId!;
      const receipt = await db.$transaction(async (transaction) => {
        await lockProcurementWriteRollout(transaction, organizationId);
        const current = await transaction.procurementImportReceipt.findUnique({ where: { organizationId } });
        if (!current) throw new Error('procurement_import_not_completed');
        if (current.rolloutRevision !== action.value.expectedRevision) {
          throw new Error('procurement_rollout_revision_conflict');
        }
        if (!procurementRolloutActive(current)) throw new Error('procurement_rollout_not_active');
        const revokedAt = new Date();
        const revokeWrites = procurementWriteActive(current);
        const updated = await transaction.procurementImportReceipt.updateMany({
          where: {
            id: current.id,
            organizationId,
            rolloutRevision: action.value.expectedRevision,
          },
          data: {
            rolloutRevision: { increment: 1 },
            rolloutRevokedAt: revokedAt,
            rolloutRevokedBy: req.actorId!,
            ...(revokeWrites ? {
              writeRevision: { increment: 1 },
              writeRevokedAt: revokedAt,
              writeRevokedBy: req.actorId!,
            } : {}),
          },
        });
        if (updated.count !== 1) throw new Error('procurement_rollout_revision_conflict');
        await audit(transaction, req, 'PROCUREMENT_SERVER_ROLLOUT_REVOKED', 'ProcurementImportReceipt', current.id, {
          previousRevision: action.value.expectedRevision,
          nextRevision: action.value.expectedRevision + 1,
        });
        return transaction.procurementImportReceipt.findUniqueOrThrow({ where: { id: current.id } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(201).json({ data: receipt });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/migration-rollout/write-access/authorize',
  requireProcurementPermission('MIGRATION_IMPORT'),
  async (req: ProcurementRequest, res: Response) => {
    const action = parseProcurementWriteAction(req.body, 'authorize');
    if (action.ok === false) return res.status(400).json({ error: 'procurement_write_input_invalid', details: action.errors });
    const source = parseProcurementMigrationSource(req.body?.source);
    if (source.ok === false) return res.status(400).json({ error: 'procurement_source_invalid', details: source.errors });
    try {
      const organizationId = req.tenantId!;
      const receipt = await db.$transaction(async (transaction) => {
        await lockProcurementWriteRollout(transaction, organizationId);
        const state = await readMigrationVerification(transaction, organizationId, source.value);
        if (!state.receipt) throw new Error('procurement_import_not_completed');
        if (!procurementRolloutActive(state.receipt)) throw new Error('procurement_rollout_not_active');
        if (!state.verification.verified) throw new Error('procurement_rollout_verification_required');
        if (state.receipt.writeRevision !== action.value.expectedRevision) {
          throw new Error('procurement_write_revision_conflict');
        }
        if (procurementWriteActive(state.receipt)) throw new Error('procurement_write_already_active');
        const updated = await transaction.procurementImportReceipt.updateMany({
          where: {
            id: state.receipt.id,
            organizationId,
            writeRevision: action.value.expectedRevision,
          },
          data: {
            writeRevision: { increment: 1 },
            writeAuthorizedAt: new Date(),
            writeAuthorizedBy: req.actorId!,
            writeRevokedAt: null,
            writeRevokedBy: null,
          },
        });
        if (updated.count !== 1) throw new Error('procurement_write_revision_conflict');
        await audit(transaction, req, 'PROCUREMENT_SERVER_WRITES_AUTHORIZED', 'ProcurementImportReceipt', state.receipt.id, {
          sourceHash: state.verification.sourceHash,
          previousRevision: action.value.expectedRevision,
          nextRevision: action.value.expectedRevision + 1,
        });
        return transaction.procurementImportReceipt.findUniqueOrThrow({ where: { id: state.receipt.id } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(201).json({ data: receipt });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/migration-rollout/write-access/revoke',
  requireProcurementPermission('MIGRATION_IMPORT'),
  async (req: ProcurementRequest, res: Response) => {
    const action = parseProcurementWriteAction(req.body, 'revoke');
    if (action.ok === false) return res.status(400).json({ error: 'procurement_write_input_invalid', details: action.errors });
    try {
      const organizationId = req.tenantId!;
      const receipt = await db.$transaction(async (transaction) => {
        await lockProcurementWriteRollout(transaction, organizationId);
        const current = await transaction.procurementImportReceipt.findUnique({ where: { organizationId } });
        if (!current) throw new Error('procurement_import_not_completed');
        if (current.writeRevision !== action.value.expectedRevision) {
          throw new Error('procurement_write_revision_conflict');
        }
        if (!procurementWriteActive(current)) throw new Error('procurement_write_not_active');
        const updated = await transaction.procurementImportReceipt.updateMany({
          where: { id: current.id, organizationId, writeRevision: action.value.expectedRevision },
          data: {
            writeRevision: { increment: 1 },
            writeRevokedAt: new Date(),
            writeRevokedBy: req.actorId!,
          },
        });
        if (updated.count !== 1) throw new Error('procurement_write_revision_conflict');
        await audit(transaction, req, 'PROCUREMENT_SERVER_WRITES_REVOKED', 'ProcurementImportReceipt', current.id, {
          previousRevision: action.value.expectedRevision,
          nextRevision: action.value.expectedRevision + 1,
        });
        return transaction.procurementImportReceipt.findUniqueOrThrow({ where: { id: current.id } });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(201).json({ data: receipt });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.get(
  '/migration-rollout/status',
  requireProcurementPermission('PROCUREMENT_READ'),
  async (req: ProcurementRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const [receipt, purchaseOrders, goodsReceipts, supplierInvoices] = await Promise.all([
      db.procurementImportReceipt.findUnique({ where: { organizationId } }),
      db.purchaseOrder.count({ where: { organizationId } }),
      db.goodsReceipt.count({ where: { organizationId } }),
      db.supplierInvoice.count({ where: { organizationId } }),
    ]);
    return res.json({
      data: {
        imported: Boolean(receipt),
        active: receipt ? procurementRolloutActive(receipt) : false,
        revision: receipt?.rolloutRevision ?? 0,
        authorizedAt: receipt?.rolloutAuthorizedAt ?? null,
        revokedAt: receipt?.rolloutRevokedAt ?? null,
        sourceExportedAt: receipt?.sourceExportedAt ?? null,
        writeAccess: receipt ? {
          active: procurementWriteActive(receipt),
          revision: receipt.writeRevision,
          authorizedAt: receipt.writeAuthorizedAt,
          revokedAt: receipt.writeRevokedAt,
        } : null,
        counts: { purchaseOrders, goodsReceipts, supplierInvoices },
      },
    });
  } catch (error) {
    return respondWithError(res, error);
  }
  },
);

router.get(
  '/overview',
  requireProcurementPermission('PROCUREMENT_READ'),
  async (req: ProcurementRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const [purchaseOrders, goodsReceipts, supplierInvoices] = await Promise.all([
      db.purchaseOrder.findMany({
        where: { organizationId },
        include: {
          supplier: true,
          lines: { include: { inventoryItem: true } },
          dispatches: {
            orderBy: { createdAt: 'desc' },
            select: {
              id: true, orderVersion: true, channel: true, recipient: true, note: true,
              snapshotHash: true, status: true, subject: true, attempts: true, maxAttempts: true,
              snapshot: true,
              nextAttemptAt: true, lastError: true, providerMessageId: true,
              sentAt: true, sentBy: true, createdAt: true, updatedAt: true,
              confirmations: { orderBy: { receivedAt: 'desc' } },
            },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      db.goodsReceipt.findMany({
        where: { organizationId },
        include: { lines: true },
        orderBy: { receiptDate: 'desc' },
      }),
      db.supplierInvoice.findMany({
        where: { organizationId },
        include: {
          supplier: true,
          directProject: { select: { id: true, number: true, name: true } },
          lines: true,
          orderAllocations: true,
          originalDocument: { select: { id: true, fileName: true, mimeType: true, byteSize: true, sha256: true, createdAt: true, createdBy: true } },
          _count: { select: { bankAllocationLines: { where: { allocation: { reversedAt: null } } } } },
        },
        orderBy: { invoiceDate: 'desc' },
      }),
    ]);
    res.setHeader('Cache-Control', 'private, no-store');
    const actor = hasProcurementPermission(req.actorRole, 'PROJECT_COST_READ') ? await db.user.findFirst({
      where: { organizationId, supabaseId: req.actorId, role: req.actorRole, status: 'ACTIVE' }, select: { id: true },
    }) : null;
    const openClarifications = actor ? await db.$queryRaw<Array<{ invoiceId: string; count: bigint }>>`
      SELECT latest."entityId" AS "invoiceId", count(*) AS "count"
      FROM (
        SELECT DISTINCT ON (event."entityId", event."payload"->>'lineId')
          event."entityId", event."payload"
        FROM "ProcurementAuditEvent" event
        JOIN "SupplierInvoice" invoice ON invoice."id" = event."entityId" AND invoice."organizationId" = event."organizationId"
        JOIN "SupplierInvoiceLine" line ON line."supplierInvoiceId" = invoice."id" AND line."id" = event."payload"->>'lineId'
        WHERE event."organizationId" = ${organizationId} AND event."entityType" = 'SupplierInvoice'
          AND event."action" = ${priceClarificationAction}
        ORDER BY event."entityId", event."payload"->>'lineId', event."occurredAt" DESC, event."id" DESC
      ) latest
      WHERE latest."payload"->>'status' = 'OPEN'
      GROUP BY latest."entityId"
    ` : [];
    const openClarificationCounts = new Map(openClarifications.map(row => [row.invoiceId, Number(row.count)]));
    const confirmationIds = purchaseOrders.flatMap(order => order.dispatches.flatMap(dispatch => dispatch.confirmations.map(confirmation => confirmation.id)));
    const projectIds = [...new Set(purchaseOrders.flatMap(order => order.projectId ? [order.projectId] : []))];
    const projects = projectIds.length ? await db.project.findMany({ where: { organizationId, id: { in: projectIds } }, select: { id: true, name: true, number: true } }) : [];
    const documents = confirmationIds.length ? await db.documentInboxItem.findMany({
      where: { organizationId, status: 'LINKED', linkedEntityType: 'SupplierOrderConfirmation', linkedEntityId: { in: confirmationIds } },
      select: { id: true, fileName: true, sha256: true, linkedEntityId: true, extraction: true },
    }) : [];
    const enrichedOrders = purchaseOrders.map(order => ({ ...order, projectName: projects.find(project => project.id === order.projectId)?.name ?? null,
      projectNumber: projects.find(project => project.id === order.projectId)?.number ?? null, dispatches: order.dispatches.map(({ snapshot: rawSnapshot, ...dispatch }) => {
      const snapshot = rawSnapshot as unknown as PurchaseOrderDispatchSnapshot;
      const applicable = dispatchMatchesCurrentOrder(snapshot, order) && hashPurchaseOrderDispatchSnapshot(snapshot) === dispatch.snapshotHash;
      return { ...dispatch, confirmations: dispatch.confirmations.map(confirmation => {
        const document = documents.find(document => document.linkedEntityId === confirmation.id);
        const evidence = document?.extraction as unknown as { schemaVersion?: number; kind?: string; confirmationLines?: unknown[] } | null;
        return { ...confirmation, appliesToCurrentOrder: applicable,
          sourceDocument: document ? { id: document.id, fileName: document.fileName, sha256: document.sha256 } : null,
          confirmedLines: evidence?.schemaVersion === 1 && evidence.kind === 'SUPPLIER_ORDER_CONFIRMATION' && Array.isArray(evidence.confirmationLines)
            ? evidence.confirmationLines : null };
      }) };
    }) }));
    return res.json({ data: { purchaseOrders: enrichedOrders, goodsReceipts, supplierInvoices: supplierInvoices.map(({ _count, ...invoice }) => ({
      ...invoice, hasBankAllocation: _count.bankAllocationLines > 0,
      ...(actor ? { openPriceClarifications: openClarificationCounts.get(invoice.id) ?? 0 } : {}),
    })) } });
  } catch (error) {
    return respondWithError(res, error);
  }
  },
);

const supplierMasterSelect = {
  updatedAt: true,
  id: true, code: true, name: true, status: true, contactPerson: true,
  email: true, phone: true, address: true, paymentTerms: true,
} as const;
const inventoryMasterSelect = {
  updatedAt: true,
  id: true, sku: true, name: true, category: true, unit: true, unitPrice: true, supplierId: true,
} as const;
const businessPartnerMasterSelect = {
  id: true, number: true, legalName: true, displayName: true, roles: true, status: true,
  vatId: true, taxNumber: true, email: true, phone: true, website: true,
  eInvoiceAddress: true, eInvoiceAddressScheme: true, leitwegId: true,
  paymentTermsDays: true, paymentTermsText: true, version: true, createdAt: true, updatedAt: true,
  addresses: { orderBy: { isDefault: 'desc' as const } },
  contacts: { orderBy: { isPrimary: 'desc' as const } },
} as const;

router.get('/business-partners/options', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  try {
    const requestedRole = typeof req.query.role === 'string' ? req.query.role : 'CUSTOMER';
    if (requestedRole !== 'CUSTOMER' && requestedRole !== 'SUPPLIER') throw new Error('business_partner_role_invalid');
    const partners = await db.businessPartner.findMany({
      where: {
        organizationId: req.tenantId!,
        status: 'ACTIVE',
        roles: { has: requestedRole },
      },
      select: {
        id: true,
        number: true,
        legalName: true,
        displayName: true,
        email: true,
        phone: true,
        paymentTermsDays: true,
        paymentTermsText: true,
        addresses: {
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
          select: {
            type: true, street: true, additionalLine: true, postalCode: true,
            city: true, region: true, countryCode: true, isDefault: true,
          },
        },
        contacts: {
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
          take: 1,
          select: { firstName: true, lastName: true, email: true, phone: true, isPrimary: true },
        },
      },
      orderBy: [{ displayName: 'asc' }, { legalName: 'asc' }],
    });
    return res.json({ data: partners });
  } catch (error) { return respondWithError(res, error); }
});

router.get('/master-data', requireProcurementPermission('MASTER_DATA_MANAGE'), async (req: ProcurementRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const [businessPartners, suppliers, inventoryItems] = await Promise.all([
      db.businessPartner.findMany({ where: { organizationId }, select: businessPartnerMasterSelect, orderBy: { legalName: 'asc' } }),
      db.supplier.findMany({ where: { organizationId }, select: supplierMasterSelect, orderBy: { name: 'asc' } }),
      db.inventoryItem.findMany({ where: { organizationId }, select: inventoryMasterSelect, orderBy: { name: 'asc' } }),
    ]);
    return res.json({ data: { businessPartners, suppliers, inventoryItems } });
  } catch (error) { return respondWithError(res, error); }
});

router.get('/master-data/:kind/:id/history', requireProcurementPermission('MASTER_DATA_MANAGE'), async (req: ProcurementRequest, res: Response) => {
  try {
    const kind = req.params.kind;
    if (kind !== 'supplier' && kind !== 'item') throw new Error('master_data_history_kind_invalid');
    const organizationId = req.tenantId!;
    const entityId = req.params.id;
    const entityType = kind === 'supplier' ? 'Supplier' : 'InventoryItem';
    const entity = kind === 'supplier'
      ? await db.supplier.findFirst({ where: { organizationId, id: entityId }, select: { id: true } })
      : await db.inventoryItem.findFirst({ where: { organizationId, id: entityId }, select: { id: true } });
    if (!entity) throw new Error(kind === 'supplier' ? 'supplier_not_found' : 'inventory_item_not_found');
    const scope = { organizationId, entityId, entityType, action: { in: [...masterDataHistoryActions[kind]] } };
    const cursorId = req.query.cursor;
    if (cursorId !== undefined && (typeof cursorId !== 'string' || !cursorId || cursorId.length > 200)) throw new Error('master_data_history_cursor_invalid');
    const cursor = typeof cursorId === 'string' ? await db.procurementAuditEvent.findFirst({ where: { ...scope, id: cursorId }, select: { id: true, occurredAt: true } }) : null;
    if (cursorId && !cursor) throw new Error('master_data_history_cursor_invalid');
    const events = await db.procurementAuditEvent.findMany({
      where: { ...scope, ...(cursor ? { OR: [{ occurredAt: { lt: cursor.occurredAt } }, { occurredAt: cursor.occurredAt, id: { lt: cursor.id } }] } : {}) },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }], take: 21,
      select: { id: true, action: true, actorId: true, actorRole: true, occurredAt: true, payload: true },
    });
    const page = events.slice(0, 20);
    return res.json({ data: { entries: page.map(projectMasterDataHistory), nextCursor: events.length > 20 ? page[page.length - 1].id : null } });
  } catch (error) { return respondWithError(res, error); }
});

router.post('/business-partners', requireProcurementPermission('MASTER_DATA_MANAGE'), requireActiveProcurementWriteRollout, async (req: ProcurementRequest, res: Response) => {
  try {
    const input = parseBusinessPartnerInput(req.body);
    const organizationId = req.tenantId!;
    const partner = await db.$transaction(async (transaction) => {
      await assertActiveProcurementWriteRollout(transaction, organizationId);
      const duplicate = await transaction.businessPartner.findFirst({ where: { organizationId, number: { equals: input.number, mode: 'insensitive' } }, select: { id: true } });
      if (duplicate) throw new Error('business_partner_number_exists');
      const id = randomUUID();
      const created = await transaction.businessPartner.create({
        data: {
          id, organizationId, number: input.number, legalName: input.legalName, displayName: input.displayName,
          roles: input.roles, vatId: input.vatId, taxNumber: input.taxNumber, email: input.email, phone: input.phone,
          website: input.website, eInvoiceAddress: input.eInvoiceAddress, eInvoiceAddressScheme: input.eInvoiceAddressScheme,
          leitwegId: input.leitwegId, paymentTermsDays: input.paymentTermsDays, paymentTermsText: input.paymentTermsText,
          createdBy: req.actorId!, updatedBy: req.actorId!,
          ...(input.addresses.length ? { addresses: { create: input.addresses.map((address) => ({ id: randomUUID(), ...address })) } } : {}),
          ...(input.contact ? { contacts: { create: { id: randomUUID(), ...input.contact } } } : {}),
        },
        select: businessPartnerMasterSelect,
      });
      if (input.roles.includes('SUPPLIER')) {
        const contactName = input.contact ? [input.contact.firstName, input.contact.lastName].filter(Boolean).join(' ') : undefined;
        const supplierAddress = input.addresses.find((address) => address.type === 'BILLING') ?? input.addresses.find((address) => address.type === 'REGISTERED') ?? input.addresses[0];
        const legacyAddress = supplierAddress ? [supplierAddress.street, supplierAddress.additionalLine, `${supplierAddress.postalCode} ${supplierAddress.city}`, supplierAddress.countryCode].filter(Boolean).join(', ') : undefined;
        await transaction.supplier.create({ data: {
          organizationId, businessPartnerId: id, code: input.number, name: input.displayName ?? input.legalName,
          contactPerson: contactName, email: input.email ?? input.contact?.email, phone: input.phone ?? input.contact?.phone,
          address: legacyAddress, paymentTerms: input.paymentTermsText ?? (input.paymentTermsDays === undefined ? undefined : `${input.paymentTermsDays} Tage`), status: 'ACTIVE',
        } });
      }
      await audit(transaction, req, 'BUSINESS_PARTNER_CREATED', 'BusinessPartner', created.id, { number: created.number, roles: created.roles });
      return created;
    });
    return res.status(201).json({ data: partner });
  } catch (error) { return respondWithError(res, error); }
});

router.put('/business-partners/:id', requireProcurementPermission('MASTER_DATA_MANAGE'), requireActiveProcurementWriteRollout, async (req: ProcurementRequest, res: Response) => {
  try {
    const input = parseBusinessPartnerUpdateInput(req.body);
    const organizationId = req.tenantId!;
    const partner = await db.$transaction(async (transaction) => {
      await assertActiveProcurementWriteRollout(transaction, organizationId);
      const current = await transaction.businessPartner.findFirst({
        where: { id: req.params.id, organizationId },
        include: { addresses: true, contacts: { where: { isPrimary: true }, take: 1 }, supplierExtension: { select: { id: true } } },
      });
      if (!current) throw new Error('business_partner_not_found');
      if (current.version !== input.expectedVersion) throw new Error('business_partner_revision_conflict');
      const duplicate = await transaction.businessPartner.findFirst({ where: { organizationId, id: { not: current.id }, number: { equals: input.number, mode: 'insensitive' } }, select: { id: true } });
      if (duplicate) throw new Error('business_partner_number_exists');
      if (current.supplierExtension && !input.roles.includes('SUPPLIER')) throw new Error('business_partner_supplier_role_in_use');
      const changed = await transaction.businessPartner.updateMany({
        where: { organizationId, id: current.id, version: input.expectedVersion },
        data: {
          number: input.number, legalName: input.legalName, displayName: input.displayName, roles: input.roles,
          status: current.status === 'NEEDS_REVIEW' ? 'ACTIVE' : current.status,
          vatId: input.vatId, taxNumber: input.taxNumber, email: input.email, phone: input.phone, website: input.website,
          eInvoiceAddress: input.eInvoiceAddress, eInvoiceAddressScheme: input.eInvoiceAddressScheme, leitwegId: input.leitwegId,
          paymentTermsDays: input.paymentTermsDays, paymentTermsText: input.paymentTermsText,
          version: { increment: 1 }, updatedBy: req.actorId!,
        },
      });
      if (changed.count !== 1) throw new Error('business_partner_revision_conflict');
      if (input.addressesSupplied) {
        await transaction.businessPartnerAddress.deleteMany({ where: { organizationId, businessPartnerId: current.id } });
        if (input.addresses.length) await transaction.businessPartnerAddress.createMany({ data: input.addresses.map((address) => ({ id: randomUUID(), organizationId, businessPartnerId: current.id, ...address })) });
      }
      if (input.contact) {
        if (current.contacts[0]) await transaction.businessPartnerContact.update({ where: { id: current.contacts[0].id }, data: input.contact });
        else await transaction.businessPartnerContact.create({ data: { id: randomUUID(), organizationId, businessPartnerId: current.id, ...input.contact } });
      }
      const contactName = input.contact ? [input.contact.firstName, input.contact.lastName].filter(Boolean).join(' ') : undefined;
      const supplierAddress = input.addresses.find((address) => address.type === 'BILLING') ?? input.addresses.find((address) => address.type === 'REGISTERED') ?? input.addresses[0];
      const legacyAddress = supplierAddress ? [supplierAddress.street, supplierAddress.additionalLine, `${supplierAddress.postalCode} ${supplierAddress.city}`, supplierAddress.countryCode].filter(Boolean).join(', ') : undefined;
      const supplierData = {
        code: input.number, name: input.displayName ?? input.legalName, contactPerson: contactName,
        email: input.email ?? input.contact?.email, phone: input.phone ?? input.contact?.phone, address: legacyAddress,
        paymentTerms: input.paymentTermsText ?? (input.paymentTermsDays === undefined ? undefined : `${input.paymentTermsDays} Tage`),
      };
      if (current.supplierExtension) await transaction.supplier.update({ where: { id: current.supplierExtension.id }, data: supplierData });
      else if (input.roles.includes('SUPPLIER')) await transaction.supplier.create({ data: { id: randomUUID(), organizationId, businessPartnerId: current.id, ...supplierData, status: 'ACTIVE' } });
      await audit(transaction, req, 'BUSINESS_PARTNER_UPDATED', 'BusinessPartner', current.id, { number: input.number, roles: input.roles, previousVersion: current.version, version: current.version + 1 });
      return transaction.businessPartner.findUniqueOrThrow({ where: { organizationId_id: { organizationId, id: current.id } }, select: businessPartnerMasterSelect });
    });
    return res.json({ data: partner });
  } catch (error) { return respondWithError(res, error); }
});

router.post('/suppliers', requireProcurementPermission('MASTER_DATA_MANAGE'), requireActiveProcurementWriteRollout, async (req: ProcurementRequest, res: Response) => {
  try {
    const input = parseSupplierInput(req.body);
    const organizationId = req.tenantId!;
    const supplier = await db.$transaction(async (transaction) => {
      await assertActiveProcurementWriteRollout(transaction, organizationId);
      const duplicate = await transaction.supplier.findFirst({ where: { organizationId, code: { equals: input.code, mode: 'insensitive' } }, select: { id: true } });
      if (duplicate) throw new Error('supplier_code_exists');
      const duplicatePartner = await transaction.businessPartner.findFirst({ where: { organizationId, number: { equals: input.code, mode: 'insensitive' } }, select: { id: true } });
      if (duplicatePartner) throw new Error('business_partner_number_exists');
      const partnerId = randomUUID();
      await transaction.businessPartner.create({ data: {
        id: partnerId, organizationId, number: input.code, legalName: input.name, displayName: input.name, roles: ['SUPPLIER'],
        email: input.email, phone: input.phone, paymentTermsText: input.paymentTerms, legacyAddress: input.address,
        createdBy: req.actorId!, updatedBy: req.actorId!,
      } });
      const created = await transaction.supplier.create({ data: { ...input, organizationId, businessPartnerId: partnerId, status: 'ACTIVE' }, select: supplierMasterSelect });
      await audit(transaction, req, 'SUPPLIER_CREATED', 'Supplier', created.id, { code: created.code });
      await audit(transaction, req, 'BUSINESS_PARTNER_CREATED', 'BusinessPartner', partnerId, { number: created.code, roles: ['SUPPLIER'] });
      return created;
    });
    return res.status(201).json({ data: supplier });
  } catch (error) { return respondWithError(res, error); }
});

router.post('/inventory-items', requireProcurementPermission('MASTER_DATA_MANAGE'), requireActiveProcurementWriteRollout, async (req: ProcurementRequest, res: Response) => {
  try {
    const input = parseInventoryItemInput(req.body);
    const organizationId = req.tenantId!;
    const item = await db.$transaction(async (transaction) => {
      await assertActiveProcurementWriteRollout(transaction, organizationId);
      const duplicate = await transaction.inventoryItem.findFirst({ where: { organizationId, sku: { equals: input.sku, mode: 'insensitive' } }, select: { id: true } });
      if (duplicate) throw new Error('inventory_sku_exists');
      if (input.supplierId && !await transaction.supplier.findFirst({ where: { id: input.supplierId, organizationId, status: 'ACTIVE' }, select: { id: true } })) throw new Error('supplier_not_found');
      const created = await transaction.inventoryItem.create({ data: { ...input, unitPrice: new Prisma.Decimal(input.unitPrice), organizationId }, select: inventoryMasterSelect });
      await audit(transaction, req, 'INVENTORY_ITEM_CREATED', 'InventoryItem', created.id, { sku: created.sku });
      return created;
    });
    return res.status(201).json({ data: item });
  } catch (error) { return respondWithError(res, error); }
});

router.post('/suppliers/:id/status', requireProcurementPermission('MASTER_DATA_MANAGE'), requireActiveProcurementWriteRollout, async (req: ProcurementRequest, res: Response) => {
  try {
    const input = parseSupplierStatusInput(req.body);
    const organizationId = req.tenantId!;
    const supplier = await db.$transaction(async (transaction) => {
      await assertActiveProcurementWriteRollout(transaction, organizationId);
      const current = await transaction.supplier.findFirst({ where: { id: req.params.id, organizationId }, select: supplierMasterSelect });
      if (!current) throw new Error('supplier_not_found');
      if (current.updatedAt.getTime() !== input.expectedUpdatedAt.getTime()) throw new Error('supplier_revision_conflict');
      if (current.status === input.status) throw new Error('supplier_status_unchanged');
      // Keep the revision token strictly increasing, including same-millisecond changes.
      const updatedAt = new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1));
      const changed = await transaction.supplier.updateMany({
        where: { id: current.id, organizationId, updatedAt: input.expectedUpdatedAt },
        data: { status: input.status, updatedAt },
      });
      if (changed.count !== 1) throw new Error('supplier_revision_conflict');
      await audit(transaction, req, 'SUPPLIER_STATUS_CHANGED', 'Supplier', current.id, {
        previousStatus: current.status, status: input.status, reason: input.reason,
        previousUpdatedAt: current.updatedAt.toISOString(), updatedAt: updatedAt.toISOString(),
      });
      return transaction.supplier.findUniqueOrThrow({ where: { id: current.id }, select: supplierMasterSelect });
    });
    return res.json({ data: supplier });
  } catch (error) { return respondWithError(res, error); }
});

router.post('/inventory-items/:id/price', requireProcurementPermission('MASTER_DATA_MANAGE'), requireActiveProcurementWriteRollout, async (req: ProcurementRequest, res: Response) => {
  try {
    const input = parseInventoryPriceInput(req.body);
    const organizationId = req.tenantId!;
    const item = await db.$transaction(async (transaction) => {
      await assertActiveProcurementWriteRollout(transaction, organizationId);
      const current = await transaction.inventoryItem.findFirst({ where: { id: req.params.id, organizationId }, select: inventoryMasterSelect });
      if (!current) throw new Error('inventory_item_not_found');
      if (current.updatedAt.getTime() !== input.expectedUpdatedAt.getTime()) throw new Error('inventory_revision_conflict');
      const unitPrice = new Prisma.Decimal(input.unitPrice);
      if (current.unitPrice.equals(unitPrice)) throw new Error('inventory_price_unchanged');
      const updatedAt = new Date(Math.max(Date.now(), current.updatedAt.getTime() + 1));
      const changed = await transaction.inventoryItem.updateMany({
        where: { id: current.id, organizationId, updatedAt: input.expectedUpdatedAt }, data: { unitPrice, updatedAt },
      });
      if (changed.count !== 1) throw new Error('inventory_revision_conflict');
      await audit(transaction, req, 'INVENTORY_PRICE_CHANGED', 'InventoryItem', current.id, {
        previousUnitPrice: current.unitPrice.toString(), unitPrice: unitPrice.toString(), reason: input.reason,
        previousUpdatedAt: current.updatedAt.toISOString(), updatedAt: updatedAt.toISOString(),
      });
      return transaction.inventoryItem.findUniqueOrThrow({ where: { id: current.id }, select: inventoryMasterSelect });
    });
    return res.json({ data: item });
  } catch (error) { return respondWithError(res, error); }
});

router.get(
  '/order-options',
  requireProcurementPermission('ORDER_CREATE'),
  async (req: ProcurementRequest, res: Response) => {
    try {
      const organizationId = req.tenantId!;
      const [suppliers, inventoryItems, projects] = await Promise.all([
        db.supplier.findMany({
          where: { organizationId, status: 'ACTIVE' },
          select: { id: true, name: true, code: true }, orderBy: { name: 'asc' },
        }),
        db.inventoryItem.findMany({
          where: { organizationId },
          select: { id: true, sku: true, name: true, unit: true, unitPrice: true }, orderBy: { name: 'asc' },
        }),
        db.project.findMany({
          where: { organizationId, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
          select: { id: true, number: true, name: true, customer: { select: {
            legacyAddress: true,
            addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] },
          } } }, orderBy: { name: 'asc' },
        }),
      ]);
      return res.json({ data: { suppliers, inventoryItems, projects: projects.map(({ customer, ...project }) => ({
        ...project, deliveryAddress: formatProjectDeliveryAddress(customer),
      })) } });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/orders',
  requireProcurementPermission('ORDER_CREATE'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const organizationId = req.tenantId!;
      const lines = Array.isArray(req.body.lines) ? req.body.lines : [];
      if (typeof req.body.supplierId !== 'string' || !req.body.supplierId.trim() || lines.length === 0 || lines.length > 100) throw new Error('order_input_invalid');
      if (lines.some((line: unknown) => !line || typeof line !== 'object')) throw new Error('order_line_invalid');
      if (new Set(lines.map((line: { inventoryItemId?: unknown }) => line.inventoryItemId)).size !== lines.length) throw new Error('duplicate_order_line');
      const expectedDate = req.body.expectedDate ? String(req.body.expectedDate) : undefined;
      const deliveryAddress = typeof req.body.deliveryAddress === 'string' ? req.body.deliveryAddress.trim() : '';
      if (expectedDate && (!/^\d{4}-\d{2}-\d{2}$/.test(expectedDate) || asDate(expectedDate).toISOString().slice(0, 10) !== expectedDate)) throw new Error('date_invalid');
      if (deliveryAddress.length > 500 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(deliveryAddress)) throw new Error('order_input_invalid');
      const source = req.body.sourceDocument;
      if (source !== undefined && (!source || typeof source.itemId !== 'string' || typeof source.expectedSha256 !== 'string'
        || typeof source.expectedExtractionHash !== 'string' || source.confirmation !== 'IMPORT_PURCHASE_ORDER_DOCUMENT')) throw new Error('order_document_input_invalid');
      // OCR is performed outside the transaction; the exact original and revision are rechecked inside it.
      const sourceReview = source ? await readSupplierOrderOriginal(db, organizationId, source.itemId) : null;
      if (sourceReview && (sourceReview.extraction.kind !== 'PURCHASE_ORDER' || sourceReview.extraction.reviewReasons.length)) throw new Error('order_document_review_required');
      if (sourceReview && (source.expectedSha256 !== sourceReview.item.sha256 || source.expectedExtractionHash !== sourceReview.extractionHash)) throw new Error('order_document_revision_conflict');

      const order = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const supplier = await transaction.supplier.findFirst({
          where: { id: String(req.body.supplierId), organizationId, status: 'ACTIVE' },
        });
        if (!supplier) throw new Error('supplier_not_found');
        const projectId = req.body.projectId ? String(req.body.projectId) : undefined;
        if (projectId) {
          const project = await transaction.project.findFirst({
            where: { id: projectId, organizationId, status: { notIn: ['COMPLETED', 'CANCELLED'] } },
            select: { id: true },
          });
          if (!project) throw new Error('project_not_found');
        }

        const inventoryIds = lines.map((line: { inventoryItemId?: unknown }) => String(line.inventoryItemId));
        const inventoryItems = await transaction.inventoryItem.findMany({
          where: { organizationId, id: { in: inventoryIds } },
        });
        if (inventoryItems.length !== new Set(inventoryIds).size) {
          throw new Error('inventory_item_not_found');
        }

        const normalizedLines = lines.map((line: Record<string, unknown>) => {
          const quantity = asNumber(line.quantity);
          const unitPrice = asNumber(line.unitPrice);
          if (!Number.isFinite(quantity) || !(quantity > 0) || !Number.isFinite(unitPrice) || !(unitPrice >= 0)
            || !/^\d+(?:\.\d{1,3})?$/.test(String(line.quantity))
            || !/^\d+(?:\.\d{1,4})?$/.test(String(line.unitPrice))
            || quantity * 1000 > Number.MAX_SAFE_INTEGER || unitPrice * 10000 > Number.MAX_SAFE_INTEGER) throw new Error('order_line_invalid');
          return {
            inventoryItemId: String(line.inventoryItemId),
            quantity: new Prisma.Decimal(quantity),
            unitPrice: new Prisma.Decimal(unitPrice),
            totalPrice: new Prisma.Decimal(quantity).mul(new Prisma.Decimal(unitPrice)),
            requiredDate: line.requiredDate ? asDate(line.requiredDate) : undefined,
            notes: line.notes ? String(line.notes) : undefined,
          };
        });
        const totalAmount = normalizedLines.reduce(
          (sum: Prisma.Decimal, line: { totalPrice: Prisma.Decimal }) => sum.plus(line.totalPrice),
          new Prisma.Decimal(0),
        );
        if (totalAmount.mul(100).gt(Number.MAX_SAFE_INTEGER)) throw new Error('order_total_invalid');
        if (sourceReview) {
          await assertSupplierOrderEvidenceSchema(transaction);
          const document = sourceReview.extraction;
          if (orderDocumentKey(supplier.name) !== orderDocumentKey(document.supplierName!) || (req.body.currency ?? 'EUR') !== document.currency
            || expectedDate !== document.expectedDate || normalizedLines.length !== document.positions.length
            || normalizedLines.some((line: { inventoryItemId: string; quantity: Prisma.Decimal; unitPrice: Prisma.Decimal; requiredDate?: Date }, index: number) => {
              const position = document.positions[index]; const item = inventoryItems.find(item => item.id === line.inventoryItemId);
              return !item || orderDocumentKey(item.name) !== orderDocumentKey(position.description) || orderDocumentUnit(item.unit) !== orderDocumentUnit(position.unit)
                || Number(line.quantity) !== position.quantity || Number(line.unitPrice) !== position.unitPrice
                || line.requiredDate?.toISOString().slice(0, 10) !== position.expectedDate;
            })) throw new Error('order_document_source_mismatch');
        }
        const created = await transaction.purchaseOrder.create({
          data: {
            number: sourceReview?.extraction.documentNumber ?? await nextNumber(transaction, organizationId, 'order'),
            organizationId,
            supplierId: supplier.id,
            ...(sourceReview ? { orderDate: asDate(sourceReview.extraction.documentDate!) } : {}),
            projectId,
            status: PurchaseOrderStatus.PENDING_APPROVAL,
            priority: req.body.priority ?? 'MEDIUM',
            costCenter: req.body.costCenter ? String(req.body.costCenter) : undefined,
            expectedDate: expectedDate ? asDate(expectedDate) : undefined,
            deliveryAddress: deliveryAddress || undefined,
            totalAmount,
            currency: req.body.currency ? String(req.body.currency) : 'EUR',
            notes: req.body.notes ? String(req.body.notes) : undefined,
            lines: { create: normalizedLines },
          },
          include: { lines: true, supplier: true },
        });
        await audit(transaction, req, 'ORDER_CREATED', 'PurchaseOrder', created.id, {
          number: created.number,
          totalAmount: created.totalAmount.toString(),
        });
        if (sourceReview) {
          const linked = await transaction.documentInboxItem.updateMany({
            where: { id: sourceReview.item.id, organizationId, sha256: sourceReview.item.sha256, updatedAt: sourceReview.item.updatedAt,
              status: { in: ['RECEIVED', 'REVIEW_REQUIRED'] }, linkedEntityId: null },
            data: { status: 'LINKED', linkedEntityType: 'PurchaseOrder', linkedEntityId: created.id, documentType: 'PURCHASE_ORDER',
              extraction: sourceReview.extraction as unknown as Prisma.InputJsonValue, extractionScore: new Prisma.Decimal(sourceReview.extraction.confidence) },
          });
          if (linked.count !== 1) throw new Error('order_document_revision_conflict');
          await audit(transaction, req, 'DOCUMENT_INBOX_LINKED', 'DocumentInboxItem', sourceReview.item.id, {
            linkedEntityType: 'PurchaseOrder', linkedEntityId: created.id, sha256: sourceReview.item.sha256, extractionHash: sourceReview.extractionHash,
          });
        }
        await transaction.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(201).json({ data: order });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/orders/:id/follow-ups',
  requireProcurementPermission('ORDER_FOLLOW_UP'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedVersion = asNumber(req.body.expectedVersion);
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
      const lines = Array.isArray(req.body.lines) ? req.body.lines : [];
      const expectedDate = req.body.expectedDate ? String(req.body.expectedDate) : undefined;
      const allowedPriorities = new Set(['LOW', 'MEDIUM', 'HIGH', 'URGENT']);
      const priority = req.body.priority === undefined ? 'MEDIUM' : String(req.body.priority);
      if (!Number.isInteger(expectedVersion) || !reason || reason.length > 500 || req.body.confirmation !== 'CREATE_FOLLOW_UP_ORDER' || lines.length === 0 || lines.length > 100 || lines.some((line: unknown) => !line || typeof line !== 'object') || !allowedPriorities.has(priority)) throw new Error('follow_up_order_input_invalid');
      if (new Set(lines.map((line: { inventoryItemId?: unknown }) => line.inventoryItemId)).size !== lines.length) throw new Error('duplicate_order_line');
      if (expectedDate && (!/^\d{4}-\d{2}-\d{2}$/.test(expectedDate) || asDate(expectedDate).toISOString().slice(0, 10) !== expectedDate)) throw new Error('date_invalid');
      const order = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const source = await transaction.purchaseOrder.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, include: { supplier: true } });
        if (!source) throw new Error('purchase_order_not_found');
        if (source.version !== expectedVersion) throw new Error('version_conflict');
        if (source.status !== PurchaseOrderStatus.ORDERED && source.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED && source.status !== PurchaseOrderStatus.RECEIVED) throw new Error('order_not_follow_up_source');
        if (source.supplier.status !== 'ACTIVE') throw new Error('supplier_not_active');
        const inventoryIds = lines.map((line: { inventoryItemId?: unknown }) => String(line.inventoryItemId));
        const inventoryItems = await transaction.inventoryItem.findMany({ where: { organizationId: req.tenantId!, id: { in: inventoryIds } } });
        if (inventoryItems.length !== new Set(inventoryIds).size) throw new Error('inventory_item_not_found');
        const normalizedLines = (lines as Array<Record<string, unknown>>).map((line) => {
          const quantityText = String(line.quantity); const unitPriceText = String(line.unitPrice);
          const quantity = asNumber(line.quantity); const unitPrice = asNumber(line.unitPrice);
          const requiredDate = line.requiredDate ? String(line.requiredDate) : undefined;
          if (!/^\d+(?:\.\d{1,3})?$/.test(quantityText) || !/^\d+(?:\.\d{1,4})?$/.test(unitPriceText) || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0 || quantity * 1000 > Number.MAX_SAFE_INTEGER || unitPrice * 10000 > Number.MAX_SAFE_INTEGER) throw new Error('follow_up_order_line_invalid');
          if (requiredDate && (!/^\d{4}-\d{2}-\d{2}$/.test(requiredDate) || asDate(requiredDate).toISOString().slice(0, 10) !== requiredDate)) throw new Error('date_invalid');
          const quantityDecimal = new Prisma.Decimal(quantityText); const unitPriceDecimal = new Prisma.Decimal(unitPriceText);
          return { inventoryItemId: String(line.inventoryItemId), quantity: quantityDecimal, unitPrice: unitPriceDecimal, totalPrice: quantityDecimal.mul(unitPriceDecimal), requiredDate: requiredDate ? asDate(requiredDate) : undefined, notes: line.notes ? String(line.notes).slice(0, 500) : undefined };
        });
        const totalAmount = normalizedLines.reduce((sum: Prisma.Decimal, line: { totalPrice: Prisma.Decimal }) => sum.plus(line.totalPrice), new Prisma.Decimal(0));
        if (totalAmount.mul(100).gt(Number.MAX_SAFE_INTEGER)) throw new Error('order_total_invalid');
        const reserved = await transaction.purchaseOrder.updateMany({ where: { id: source.id, organizationId: req.tenantId!, version: expectedVersion, status: source.status }, data: { version: { increment: 1 } } });
        if (reserved.count !== 1) throw new Error('version_conflict');
        const created = await transaction.purchaseOrder.create({ data: {
          number: await nextNumber(transaction, req.tenantId!, 'order'), organizationId: req.tenantId!, supplierId: source.supplierId, projectId: source.projectId,
          parentOrderId: source.id, status: PurchaseOrderStatus.PENDING_APPROVAL, priority: priority as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT',
          costCenter: source.costCenter, expectedDate: expectedDate ? asDate(expectedDate) : undefined, totalAmount, currency: source.currency,
          deliveryAddress: source.deliveryAddress,
          notes: req.body.notes ? String(req.body.notes).slice(0, 1000) : undefined, requestedBy: req.actorId!, lines: { create: normalizedLines },
        }, include: { lines: true, supplier: true } });
        await audit(transaction, req, 'ORDER_CREATED', 'PurchaseOrder', created.id, { number: created.number, totalAmount: created.totalAmount.toString(), version: created.version, parentOrderId: source.id, parentOrderNumber: source.number, reason });
        await audit(transaction, req, 'ORDER_FOLLOW_UP_CREATED', 'PurchaseOrder', source.id, { previousVersion: source.version, version: source.version + 1, followUpOrderId: created.id, followUpOrderNumber: created.number, totalAmount: created.totalAmount.toString(), reason });
        return created;
      });
      return res.status(201).json({ data: order });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.post(
  '/orders/:id/commercial-amendment',
  requireProcurementPermission('ORDER_AMEND'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedVersion = asNumber(req.body.expectedVersion);
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
      const inputLines = Array.isArray(req.body.lines) ? req.body.lines : [];
      if (!Number.isInteger(expectedVersion) || !reason || reason.length > 500 || req.body.confirmation !== 'AMEND_PURCHASE_ORDER' || inputLines.length === 0 || inputLines.length > 100 || inputLines.some((line: unknown) => !line || typeof line !== 'object')) {
        throw new Error('purchase_order_amendment_input_invalid');
      }
      const normalizedInput: Array<{ purchaseOrderLineId: string; quantity: Prisma.Decimal; unitPrice: Prisma.Decimal }> = (inputLines as Array<Record<string, unknown>>).map((raw) => {
        const purchaseOrderLineId = typeof raw.purchaseOrderLineId === 'string' ? raw.purchaseOrderLineId : '';
        const quantityText = String(raw.quantity);
        const unitPriceText = String(raw.unitPrice);
        const quantity = asNumber(raw.quantity);
        const unitPrice = asNumber(raw.unitPrice);
        if (!purchaseOrderLineId || !/^\d+(?:\.\d{1,3})?$/.test(quantityText) || !/^\d+(?:\.\d{1,4})?$/.test(unitPriceText) || !Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(unitPrice) || unitPrice < 0 || quantity * 1000 > Number.MAX_SAFE_INTEGER || unitPrice * 10000 > Number.MAX_SAFE_INTEGER) {
          throw new Error('purchase_order_amendment_input_invalid');
        }
        return { purchaseOrderLineId, quantity: new Prisma.Decimal(quantityText), unitPrice: new Prisma.Decimal(unitPriceText) };
      });
      if (new Set(normalizedInput.map((line) => line.purchaseOrderLineId)).size !== normalizedInput.length) throw new Error('purchase_order_amendment_input_invalid');
      const order = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const current = await transaction.purchaseOrder.findFirst({
          where: { id: req.params.id, organizationId: req.tenantId! },
          include: { lines: { include: { inventoryItem: { select: { sku: true, name: true } } } }, _count: { select: { goodsReceipts: true, supplierInvoices: true, invoiceAllocations: true } } },
        });
        if (!current) throw new Error('purchase_order_not_found');
        if (current.version !== expectedVersion) throw new Error('version_conflict');
        if (current.status !== PurchaseOrderStatus.APPROVED && current.status !== PurchaseOrderStatus.ORDERED) throw new Error('order_not_amendable');
        if (current._count.goodsReceipts || current._count.supplierInvoices || current._count.invoiceAllocations || current.lines.some((line) => asNumber(line.receivedQuantity) > 0)) throw new Error('order_has_downstream_documents');
        if (normalizedInput.length !== current.lines.length || normalizedInput.some((line) => !current.lines.some((currentLine) => currentLine.id === line.purchaseOrderLineId))) throw new Error('purchase_order_amendment_input_invalid');
        const inputById = new Map(normalizedInput.map((line) => [line.purchaseOrderLineId, line]));
        const changes = current.lines.flatMap((line) => {
          const input = inputById.get(line.id)!;
          if (line.quantity.equals(input.quantity) && line.unitPrice.equals(input.unitPrice)) return [];
          const totalPrice = input.quantity.mul(input.unitPrice);
          return [{
            purchaseOrderLineId: line.id, inventoryItemId: line.inventoryItemId, sku: line.inventoryItem.sku, itemName: line.inventoryItem.name,
            previousQuantity: line.quantity.toString(), quantity: input.quantity.toString(), previousUnitPrice: line.unitPrice.toString(), unitPrice: input.unitPrice.toString(), previousTotalPrice: line.totalPrice.toString(), totalPrice: totalPrice.toString(),
          }];
        });
        if (!changes.length) throw new Error('order_amendment_unchanged');
        const totalAmount = current.lines.reduce((sum: Prisma.Decimal, line) => {
          const input = inputById.get(line.id)!;
          return sum.plus(input.quantity.mul(input.unitPrice));
        }, new Prisma.Decimal(0));
        if (totalAmount.mul(100).gt(Number.MAX_SAFE_INTEGER)) throw new Error('order_total_invalid');
        const reserved = await transaction.purchaseOrder.updateMany({ where: { id: current.id, organizationId: req.tenantId!, version: expectedVersion, status: current.status }, data: { totalAmount, version: { increment: 1 } } });
        if (reserved.count !== 1) throw new Error('version_conflict');
        for (const change of changes) {
          const input = inputById.get(change.purchaseOrderLineId)!;
          const updatedLine = await transaction.purchaseOrderLine.updateMany({ where: { id: change.purchaseOrderLineId, purchaseOrderId: current.id }, data: { quantity: input.quantity, unitPrice: input.unitPrice, totalPrice: input.quantity.mul(input.unitPrice) } });
          if (updatedLine.count !== 1) throw new Error('version_conflict');
        }
        const updated = await transaction.purchaseOrder.findUniqueOrThrow({ where: { id: current.id }, include: { lines: true, supplier: true } });
        await audit(transaction, req, 'ORDER_COMMERCIAL_AMENDED', 'PurchaseOrder', current.id, {
          previousVersion: current.version, version: updated.version, previousTotalAmount: current.totalAmount.toString(), totalAmount: updated.totalAmount.toString(), reason, lineChanges: changes,
        });
        return updated;
      });
      return res.json({ data: order });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.post(
  '/orders/:id/expected-date',
  requireProcurementPermission('ORDER_RESCHEDULE'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedVersion = asNumber(req.body.expectedVersion);
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
      const hasExpectedDate = Object.prototype.hasOwnProperty.call(req.body, 'expectedDate');
      const rawExpectedDate = req.body.expectedDate;
      const expectedDate = rawExpectedDate === null ? null : typeof rawExpectedDate === 'string' ? rawExpectedDate : undefined;
      if (!Number.isInteger(expectedVersion) || !hasExpectedDate || expectedDate === undefined || !reason || reason.length > 500 || req.body.confirmation !== 'CHANGE_ORDER_EXPECTED_DATE') {
        throw new Error('purchase_order_expected_date_input_invalid');
      }
      if (expectedDate !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(expectedDate) || asDate(expectedDate).toISOString().slice(0, 10) !== expectedDate)) {
        throw new Error('purchase_order_expected_date_input_invalid');
      }
      const order = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const current = await transaction.purchaseOrder.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! } });
        if (!current) throw new Error('purchase_order_not_found');
        if (current.version !== expectedVersion) throw new Error('version_conflict');
        if (current.status !== PurchaseOrderStatus.APPROVED && current.status !== PurchaseOrderStatus.ORDERED && current.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED) throw new Error('order_not_reschedulable');
        const previousExpectedDate = current.expectedDate?.toISOString().slice(0, 10) ?? null;
        if (previousExpectedDate === expectedDate) throw new Error('order_expected_date_unchanged');
        const reserved = await transaction.purchaseOrder.updateMany({
          where: { id: current.id, organizationId: req.tenantId!, version: expectedVersion, status: current.status },
          data: { expectedDate: expectedDate === null ? null : asDate(expectedDate), version: { increment: 1 } },
        });
        if (reserved.count !== 1) throw new Error('version_conflict');
        const updated = await transaction.purchaseOrder.findUniqueOrThrow({ where: { id: current.id }, include: { lines: true, supplier: true } });
        await audit(transaction, req, 'ORDER_EXPECTED_DATE_CHANGED', 'PurchaseOrder', current.id, {
          previousVersion: current.version,
          version: updated.version,
          previousExpectedDate,
          expectedDate,
          reason,
        });
        return updated;
      });
      return res.json({ data: order });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.post(
  '/orders/:id/cancel',
  requireProcurementPermission('ORDER_CANCEL'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedVersion = asNumber(req.body.expectedVersion);
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
      if (!Number.isInteger(expectedVersion) || !reason || reason.length > 500 || req.body.confirmation !== 'CANCEL_PURCHASE_ORDER') {
        throw new Error('purchase_order_cancellation_input_invalid');
      }
      const order = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const current = await transaction.purchaseOrder.findFirst({
          where: { id: req.params.id, organizationId: req.tenantId! },
          include: { lines: true, _count: { select: { goodsReceipts: true, supplierInvoices: true, invoiceAllocations: true } } },
        });
        if (!current) throw new Error('purchase_order_not_found');
        if (current.version !== expectedVersion) throw new Error('version_conflict');
        if (current.status !== PurchaseOrderStatus.APPROVED && current.status !== PurchaseOrderStatus.ORDERED) throw new Error('order_not_cancellable');
        if (current._count.goodsReceipts || current._count.supplierInvoices || current._count.invoiceAllocations || current.lines.some((line) => asNumber(line.receivedQuantity) > 0)) {
          throw new Error('order_has_downstream_documents');
        }
        const reserved = await transaction.purchaseOrder.updateMany({
          where: { id: current.id, organizationId: req.tenantId!, version: expectedVersion, status: current.status },
          data: { status: PurchaseOrderStatus.CANCELLED, version: { increment: 1 } },
        });
        if (reserved.count !== 1) throw new Error('version_conflict');
        const updated = await transaction.purchaseOrder.findUniqueOrThrow({ where: { id: current.id }, include: { lines: true, supplier: true } });
        await audit(transaction, req, 'ORDER_CANCELLED', 'PurchaseOrder', current.id, {
          previousVersion: current.version,
          version: updated.version,
          previousStatus: current.status,
          status: updated.status,
          reason,
        });
        return updated;
      });
      return res.json({ data: order });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.post(
  '/orders/:id/dispatches',
  requireProcurementPermission('ORDER_DISPATCH'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedOrderVersion = asNumber(req.body.expectedOrderVersion);
      const channel = typeof req.body.channel === 'string' ? req.body.channel : '';
      const recipient = typeof req.body.recipient === 'string' ? req.body.recipient.trim() : '';
      const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
      const orientation = req.body.orientation === 'landscape' ? 'landscape' : req.body.orientation === 'portrait' ? 'portrait' : null;
      if (!Number.isInteger(expectedOrderVersion)
        || !new Set(['EMAIL', 'PORTAL', 'HANDOVER', 'OTHER']).has(channel)
        || !orientation || !recipient || recipient.length > 320 || note.length > 500
        || req.body.confirmation !== 'RECORD_ORDER_DISPATCH') throw new Error('purchase_order_dispatch_input_invalid');
      const dispatch = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        await transaction.$queryRaw(Prisma.sql`SELECT "id" FROM "PurchaseOrder" WHERE "organizationId" = ${req.tenantId!} AND "id" = ${req.params.id} FOR UPDATE`);
        const order = await transaction.purchaseOrder.findFirst({
          where: { id: req.params.id, organizationId: req.tenantId! },
          include: { organization: { select: { id: true, name: true, legalName: true, street: true, postalCode: true, city: true, phone: true, email: true, website: true, taxNumber: true, vatId: true, iban: true, bic: true, logoUrl: true, primaryColor: true } }, supplier: true, lines: { include: { inventoryItem: true } } },
        });
        if (!order) throw new Error('purchase_order_not_found');
        if (order.version !== expectedOrderVersion) throw new Error('version_conflict');
        if (order.status !== PurchaseOrderStatus.ORDERED && order.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED) throw new Error('order_not_dispatchable');
        const snapshot = buildPurchaseOrderDispatchSnapshot(order, orientation);
        const stationery = await readCompanyLetterhead(transaction, req.tenantId!);
        if (stationery.letterhead) snapshot.documentTemplate = stationery;
        const snapshotHash = hashPurchaseOrderDispatchSnapshot(snapshot);
        const created = await transaction.purchaseOrderDispatch.create({
          data: {
            organizationId: req.tenantId!, purchaseOrderId: order.id, orderVersion: order.version,
            channel: channel as 'EMAIL' | 'PORTAL' | 'HANDOVER' | 'OTHER', recipient,
            status: 'RECORDED', note: note || undefined, snapshot: snapshot as unknown as Prisma.InputJsonValue,
            snapshotHash, sentBy: req.actorId!, sentAt: new Date(),
          },
        });
        await audit(transaction, req, 'ORDER_DISPATCHED', 'PurchaseOrder', order.id, {
          dispatchId: created.id, orderVersion: order.version, channel, recipient, snapshotHash,
        });
        return created;
      });
      return res.status(201).json({ data: dispatch });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.post(
  '/orders/:id/email-dispatches',
  requireProcurementPermission('ORDER_DISPATCH'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedOrderVersion = asNumber(req.body.expectedOrderVersion);
      const idempotencyKey = typeof req.body.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
      const recipient = typeof req.body.recipient === 'string' ? req.body.recipient.trim().toLowerCase() : '';
      const subjectInput = typeof req.body.subject === 'string' ? req.body.subject.trim() : '';
      const note = typeof req.body.note === 'string' ? req.body.note.trim() : '';
      const orientation = req.body.orientation === 'landscape' ? 'landscape' : req.body.orientation === 'portrait' ? 'portrait' : null;
      if (!Number.isInteger(expectedOrderVersion) || !/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)
        || recipient.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)
        || !orientation || subjectInput.length > 200 || /[\r\n]/.test(subjectInput) || note.length > 500
        || req.body.confirmation !== 'QUEUE_ORDER_EMAIL') throw new Error('purchase_order_email_input_invalid');
      const existing = await db.purchaseOrderDispatch.findFirst({ where: { organizationId: req.tenantId!, idempotencyKey } });
      if (existing) {
        if (existing.purchaseOrderId !== req.params.id || existing.orderVersion !== expectedOrderVersion || existing.recipient !== recipient) throw new Error('idempotency_key_conflict');
        return res.json({ data: existing, replayed: true });
      }
      const dispatch = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        await transaction.$queryRaw(Prisma.sql`SELECT "id" FROM "PurchaseOrder" WHERE "organizationId" = ${req.tenantId!} AND "id" = ${req.params.id} FOR UPDATE`);
        const duplicate = await transaction.purchaseOrderDispatch.findFirst({ where: { organizationId: req.tenantId!, idempotencyKey } });
        if (duplicate) {
          if (duplicate.purchaseOrderId !== req.params.id || duplicate.orderVersion !== expectedOrderVersion || duplicate.recipient !== recipient) throw new Error('idempotency_key_conflict');
          return duplicate;
        }
        const order = await transaction.purchaseOrder.findFirst({
          where: { id: req.params.id, organizationId: req.tenantId! },
          include: { organization: { select: { id: true, name: true, legalName: true, street: true, postalCode: true, city: true, phone: true, email: true, website: true, taxNumber: true, vatId: true, iban: true, bic: true, logoUrl: true, primaryColor: true } }, supplier: true, lines: { include: { inventoryItem: true } } },
        });
        if (!order) throw new Error('purchase_order_not_found');
        if (order.version !== expectedOrderVersion) throw new Error('version_conflict');
        if (order.status !== PurchaseOrderStatus.ORDERED && order.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED) throw new Error('order_not_dispatchable');
        const snapshot = buildPurchaseOrderDispatchSnapshot(order, orientation);
        const stationery = await readCompanyLetterhead(transaction, req.tenantId!);
        if (stationery.letterhead) snapshot.documentTemplate = stationery;
        const snapshotHash = hashPurchaseOrderDispatchSnapshot(snapshot);
        const created = await transaction.purchaseOrderDispatch.create({ data: {
          organizationId: req.tenantId!, purchaseOrderId: order.id, orderVersion: order.version,
          channel: 'EMAIL', status: 'QUEUED', recipient, subject: subjectInput || buildPurchaseOrderEmailSubject(snapshot),
          note: note || undefined, snapshot: snapshot as unknown as Prisma.InputJsonValue, snapshotHash, idempotencyKey,
          nextAttemptAt: new Date(), sentBy: req.actorId!, sentAt: null,
        } });
        await audit(transaction, req, 'ORDER_EMAIL_QUEUED', 'PurchaseOrder', order.id, {
          dispatchId: created.id, orderVersion: order.version, channel: 'EMAIL', recipient,
          snapshotHash, deliveryStatus: 'QUEUED',
        });
        return created;
      });
      return res.status(201).json({ data: dispatch, replayed: false });
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: unknown }).code) : '';
      if (code === 'P2002' && typeof req.body.idempotencyKey === 'string') {
        const replay = await db.purchaseOrderDispatch.findFirst({ where: { organizationId: req.tenantId!, idempotencyKey: req.body.idempotencyKey.trim() } });
        if (replay && replay.purchaseOrderId === req.params.id && replay.orderVersion === asNumber(req.body.expectedOrderVersion) && replay.recipient === String(req.body.recipient).trim().toLowerCase()) return res.json({ data: replay, replayed: true });
      }
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/orders/:id/dispatches/:dispatchId/confirmations',
  requireProcurementPermission('ORDER_CONFIRMATION_RECORD'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedOrderVersion = asNumber(req.body.expectedOrderVersion);
      const confirmationNumber = typeof req.body.confirmationNumber === 'string' ? req.body.confirmationNumber.trim() : '';
      const confirmedExpectedDate = req.body.confirmedExpectedDate === null ? null : typeof req.body.confirmedExpectedDate === 'string' ? req.body.confirmedExpectedDate : undefined;
      const confirmedTotalAmountText = String(req.body.confirmedTotalAmount ?? '');
      const confirmedCurrency = typeof req.body.confirmedCurrency === 'string' ? req.body.confirmedCurrency.trim().toUpperCase() : '';
      const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';
      if (!Number.isInteger(expectedOrderVersion) || !confirmationNumber || confirmationNumber.length > 200
        || typeof req.body.accepted !== 'boolean' || confirmedExpectedDate === undefined
        || (confirmedExpectedDate !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(confirmedExpectedDate) || asDate(confirmedExpectedDate).toISOString().slice(0, 10) !== confirmedExpectedDate))
        || !/^\d+(?:\.\d{1,2})?$/.test(confirmedTotalAmountText) || asNumber(confirmedTotalAmountText) * 100 > Number.MAX_SAFE_INTEGER
        || !/^[A-Z]{3}$/.test(confirmedCurrency) || notes.length > 1000
        || req.body.confirmation !== 'RECORD_SUPPLIER_CONFIRMATION') throw new Error('supplier_confirmation_input_invalid');
      const confirmation = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const dispatch = await transaction.purchaseOrderDispatch.findFirst({
          where: { id: req.params.dispatchId, purchaseOrderId: req.params.id, organizationId: req.tenantId! },
          include: { purchaseOrder: { select: { id: true, version: true } } },
        });
        if (!dispatch) throw new Error('purchase_order_dispatch_not_found');
        if (dispatch.status !== 'RECORDED' && dispatch.status !== 'SENT') throw new Error('purchase_order_dispatch_not_sent');
        const snapshot = dispatch.snapshot as unknown as PurchaseOrderDispatchSnapshot;
        if (snapshot.schemaVersion !== 1 || snapshot.order.id !== req.params.id || snapshot.order.version !== dispatch.orderVersion) throw new Error('purchase_order_dispatch_snapshot_invalid');
        const status = deriveSupplierConfirmationStatus({
          accepted: req.body.accepted,
          dispatchedExpectedDate: snapshot.order.expectedDate,
          confirmedExpectedDate,
          dispatchedTotalAmount: snapshot.order.totalAmount,
          confirmedTotalAmount: confirmedTotalAmountText,
          dispatchedCurrency: snapshot.order.currency,
          confirmedCurrency,
        });
        const isCurrentRevision = dispatch.purchaseOrder.version === dispatch.orderVersion && expectedOrderVersion === dispatch.purchaseOrder.version;
        if (expectedOrderVersion !== dispatch.purchaseOrder.version) throw new Error('version_conflict');
        try {
          const created = await transaction.supplierOrderConfirmation.create({
            data: {
              organizationId: req.tenantId!, purchaseOrderId: req.params.id, dispatchId: dispatch.id,
              confirmationNumber, status, confirmedExpectedDate: confirmedExpectedDate ? asDate(confirmedExpectedDate) : null,
              confirmedTotalAmount: new Prisma.Decimal(confirmedTotalAmountText), confirmedCurrency,
              notes: notes || undefined, recordedBy: req.actorId!, isCurrentRevision,
            },
          });
          await audit(transaction, req, 'SUPPLIER_ORDER_CONFIRMATION_RECORDED', 'PurchaseOrder', req.params.id, {
            confirmationId: created.id, confirmationNumber, confirmationStatus: status,
            dispatchId: dispatch.id, orderVersion: dispatch.orderVersion, isCurrentRevision,
          });
          return created;
        } catch (error) {
          if (typeof error === 'object' && error && 'code' in error && String((error as { code?: unknown }).code) === 'P2002') throw new Error('supplier_confirmation_number_exists');
          throw error;
        }
      });
      return res.status(201).json({ data: confirmation });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.get('/orders/:id/history', requireProcurementPermission('ORDER_HISTORY'), async (req: ProcurementRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const entityId = req.params.id;
    if (!await db.purchaseOrder.findFirst({ where: { organizationId, id: entityId }, select: { id: true } })) throw new Error('purchase_order_not_found');
    const scope = { organizationId, entityId, entityType: 'PurchaseOrder', action: { in: [...purchaseOrderHistoryActions] } };
    const cursorId = req.query.cursor;
    if (cursorId !== undefined && (typeof cursorId !== 'string' || !cursorId || cursorId.length > 200)) throw new Error('purchase_order_history_cursor_invalid');
    const cursor = typeof cursorId === 'string' ? await db.procurementAuditEvent.findFirst({ where: { ...scope, id: cursorId }, select: { id: true, occurredAt: true } }) : null;
    if (cursorId && !cursor) throw new Error('purchase_order_history_cursor_invalid');
    const events = await db.procurementAuditEvent.findMany({
      where: { ...scope, ...(cursor ? { OR: [{ occurredAt: { lt: cursor.occurredAt } }, { occurredAt: cursor.occurredAt, id: { lt: cursor.id } }] } : {}) },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }], take: 21,
      select: { id: true, action: true, actorId: true, actorRole: true, occurredAt: true, payload: true },
    });
    const page = events.slice(0, 20);
    return res.json({ data: { entries: page.map(projectPurchaseOrderHistory), nextCursor: events.length > 20 ? page[page.length - 1].id : null } });
  } catch (error) { return respondWithError(res, error); }
});

router.post(
  '/orders/:id/reject',
  requireProcurementPermission('ORDER_REJECT'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedVersion = asNumber(req.body.expectedVersion);
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
      if (
        !Number.isInteger(expectedVersion)
        || !reason
        || reason.length > 500
        || req.body.confirmation !== 'REJECT_PURCHASE_ORDER'
      ) {
        throw new Error('purchase_order_rejection_input_invalid');
      }
      const order = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const current = await transaction.purchaseOrder.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! } });
        if (!current) throw new Error('purchase_order_not_found');
        if (current.version !== expectedVersion) throw new Error('version_conflict');
        if (current.status !== PurchaseOrderStatus.PENDING_APPROVAL) throw new Error('order_not_rejectable');
        const reserved = await transaction.purchaseOrder.updateMany({
          where: { id: current.id, organizationId: req.tenantId!, version: expectedVersion, status: PurchaseOrderStatus.PENDING_APPROVAL },
          data: { status: PurchaseOrderStatus.REJECTED, version: { increment: 1 } },
        });
        if (reserved.count !== 1) throw new Error('version_conflict');
        const updated = await transaction.purchaseOrder.findUniqueOrThrow({ where: { id: current.id }, include: { lines: true, supplier: true } });
        await audit(transaction, req, 'ORDER_REJECTED', 'PurchaseOrder', current.id, {
          previousVersion: current.version,
          version: updated.version,
          previousStatus: current.status,
          status: updated.status,
          reason,
        });
        return updated;
      });
      return res.json({ data: order });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.post(
  '/orders/:id/approve',
  requireProcurementPermission('ORDER_APPROVE'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedVersion = asNumber(req.body.expectedVersion);
      const order = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const current = await transaction.purchaseOrder.findFirst({
          where: { id: req.params.id, organizationId: req.tenantId! },
        });
        if (!current) throw new Error('purchase_order_not_found');
        if (current.version !== expectedVersion) throw new Error('version_conflict');
        if (current.status !== PurchaseOrderStatus.PENDING_APPROVAL) {
          throw new Error('order_not_approvable');
        }
        const supplier = await transaction.supplier.findFirst({ where: { id: current.supplierId, organizationId: req.tenantId!, status: 'ACTIVE' }, select: { id: true } });
        if (!supplier) throw new Error('supplier_not_active');
        const reserved = await transaction.purchaseOrder.updateMany({
          where: {
            id: current.id,
            organizationId: req.tenantId!,
            version: expectedVersion,
            status: PurchaseOrderStatus.PENDING_APPROVAL,
          },
          data: {
            status: PurchaseOrderStatus.ORDERED,
            approvedBy: req.actorId,
            approvedAt: new Date(),
            version: { increment: 1 },
          },
        });
        if (reserved.count !== 1) throw new Error('version_conflict');
        const updated = await transaction.purchaseOrder.findUniqueOrThrow({
          where: { id: current.id },
        });
        await audit(transaction, req, 'ORDER_APPROVED', 'PurchaseOrder', current.id, {
          previousVersion: current.version,
          version: updated.version,
        });
        return updated;
      });
      return res.json({ data: order });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/orders/:id/goods-receipts',
  requireProcurementPermission('RECEIPT_CREATE'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedVersion = asNumber(req.body.expectedVersion);
      const inputLines = Array.isArray(req.body.lines) ? req.body.lines.map(
        (line: Record<string, unknown>) => ({
          purchaseOrderLineId: String(line.purchaseOrderLineId),
          quantity: asNumber(line.quantity),
        }),
      ) : [];
      if (inputLines.length === 0) throw new Error('receipt_input_invalid');
      const supplierDeliveryNoteNumber = req.body.supplierDeliveryNoteNumber == null ? undefined : String(req.body.supplierDeliveryNoteNumber).trim();

      const receipt = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const order = await transaction.purchaseOrder.findFirst({
          where: { id: req.params.id, organizationId: req.tenantId! },
          include: { lines: true },
        });
        if (!order) throw new Error('purchase_order_not_found');
        if (order.version !== expectedVersion) throw new Error('version_conflict');
        if (
          order.status !== PurchaseOrderStatus.ORDERED &&
          order.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED
        ) {
          throw new Error('order_not_receivable');
        }
        await assertNoDuplicateReceipt(transaction, req.tenantId!, order.supplierId, supplierDeliveryNoteNumber);
        const validated = validateGoodsReceipt(
          order.lines.map((line) => ({
            id: line.id,
            quantity: asNumber(line.quantity),
            receivedQuantity: asNumber(line.receivedQuantity),
            unitPrice: asNumber(line.unitPrice),
          })),
          inputLines,
        );
        const nextById = new Map(validated.map((line) => [line.purchaseOrderLineId, line.nextReceivedQuantity]));
        const allReceived = order.lines.every(
          (line) => (nextById.get(line.id) ?? asNumber(line.receivedQuantity)) >= asNumber(line.quantity) - 0.0005,
        );
        const reserved = await transaction.purchaseOrder.updateMany({
          where: { id: order.id, organizationId: req.tenantId!, version: expectedVersion },
          data: {
            version: { increment: 1 },
            status: allReceived ? PurchaseOrderStatus.RECEIVED : PurchaseOrderStatus.PARTIALLY_RECEIVED,
          },
        });
        if (reserved.count !== 1) throw new Error('version_conflict');

        for (const line of validated) {
          await transaction.purchaseOrderLine.update({
            where: { id: line.purchaseOrderLineId },
            data: { receivedQuantity: new Prisma.Decimal(line.nextReceivedQuantity) },
          });
        }
        const lineById = new Map(order.lines.map((line) => [line.id, line]));
        const created = await transaction.goodsReceipt.create({
          data: {
            number: await nextNumber(transaction, req.tenantId!, 'receipt'),
            organizationId: req.tenantId!,
            purchaseOrderId: order.id,
            supplierDeliveryNoteNumber: supplierDeliveryNoteNumber || undefined,
            receiptDate: req.body.receiptDate ? asDate(req.body.receiptDate) : new Date(),
            receivedBy: req.actorId!,
            status: 'COMPLETED',
            notes: req.body.notes ? String(req.body.notes) : undefined,
            lines: {
              create: validated.map((line) => ({
                purchaseOrderLineId: line.purchaseOrderLineId,
                inventoryItemId: lineById.get(line.purchaseOrderLineId)!.inventoryItemId,
                receivedQuantity: new Prisma.Decimal(line.quantity),
                qualityCheck: 'PASSED',
              })),
            },
          },
          include: { lines: true },
        });
        await audit(transaction, req, 'GOODS_RECEIPT_COMPLETED', 'GoodsReceipt', created.id, {
          purchaseOrderId: order.id,
          orderVersion: expectedVersion + 1,
        });
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(201).json({ data: receipt });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/document-inbox',
  requireProcurementPermission('INVOICE_CREATE'),
  requireActiveProcurementWriteRollout,
  raw({ type: () => true, limit: MAX_SUPPLIER_INVOICE_ORIGINAL_BYTES }),
  async (req: ProcurementRequest, res: Response) => {
    try {
      const document = validateDocumentInboxOriginal({
        content: req.body,
        mimeType: String(req.headers['content-type'] ?? ''),
        encodedFileName: typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined,
      });
      const malwareScan = await enforceDocumentMalwareScan(document.content);
      const extraction = ['application/xml', 'text/xml'].includes(document.mimeType)
        ? extractStructuredInvoice(document.content)
        : null;
      const eInvoiceValidation = extraction ? await validateEInvoiceXml(document.content) : null;
      const item = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const duplicate = await transaction.documentInboxItem.findUnique({
          where: { organizationId_sha256: { organizationId: req.tenantId!, sha256: document.sha256 } },
          select: { id: true },
        });
        if (duplicate) throw new Error('document_inbox_duplicate');
        const created = await transaction.documentInboxItem.create({
          data: {
            organizationId: req.tenantId!, source: 'UPLOAD',
            fileName: document.fileName, mimeType: document.mimeType,
            byteSize: document.byteSize, sha256: document.sha256,
            content: document.content, createdBy: req.actorId!,
            documentType: document.mimeType === 'model/step' ? 'CAD_STEP' : extraction ? 'SUPPLIER_INVOICE' : null,
            ...(extraction ? {
              extraction: extraction as unknown as Prisma.InputJsonValue,
              extractionScore: new Prisma.Decimal(extraction.confidence),
            } : {}),
            status: extraction ? 'REVIEW_REQUIRED' : 'RECEIVED',
          },
        });
        if (eInvoiceValidation) {
          await transaction.documentInboxEInvoiceValidation.create({
            data: {
              organizationId: req.tenantId!, documentInboxItemId: created.id,
              ...buildEInvoiceValidationRecord(eInvoiceValidation, 1, req.actorId!),
            },
          });
        }
        await audit(transaction, req, 'DOCUMENT_INBOX_RECEIVED', 'DocumentInboxItem', created.id, {
          source: created.source, fileName: created.fileName, mimeType: created.mimeType,
          byteSize: created.byteSize, sha256: created.sha256,
          malwareScan,
          ...(eInvoiceValidation ? { eInvoiceValidation: { accepted: eInvoiceValidation.accepted, standard: eInvoiceValidation.policy.standard, documentSha256: eInvoiceValidation.documentSha256, reportXmlSha256: eInvoiceValidation.reportXmlSha256, reportHtmlSha256: eInvoiceValidation.reportHtmlSha256 } } : {}),
        });
        return created;
      });
      const { content: _content, ...metadata } = item;
      return res.status(201).json({ data: metadata });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.get('/document-inbox', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  try {
    const items = await db.documentInboxItem.findMany({
      where: { organizationId: req.tenantId! },
      select: {
        id: true, source: true, status: true, fileName: true, mimeType: true,
        byteSize: true, sha256: true, senderEmail: true, emailSubject: true,
        documentType: true, extractionScore: true, linkedEntityType: true,
        linkedEntityId: true, createdBy: true, receivedAt: true, updatedAt: true,
      },
      orderBy: { receivedAt: 'desc' },
      take: 200,
    });
    return res.json({ data: items.map((item) => ({
      ...item,
      extractionScore: item.extractionScore === null ? null : Number(item.extractionScore),
    })) });
  } catch (error) { return respondWithError(res, error); }
});

router.get('/document-inbox/search', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const search = parseDocumentInboxSearch(req.query, organizationId);
    const [rows, total] = await db.$transaction([
      db.documentInboxItem.findMany({ where: documentInboxSearchWhere(organizationId, search),
        select: { id: true, source: true, status: true, fileName: true, mimeType: true, byteSize: true, sha256: true, senderEmail: true, emailSubject: true, documentType: true, extractionScore: true, linkedEntityType: true, linkedEntityId: true, createdBy: true, receivedAt: true, updatedAt: true },
        orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }], take: search.limit + 1 }),
      db.documentInboxItem.count({ where: documentInboxSearchWhere(organizationId, search, false) }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    const hasMore = rows.length > search.limit; const items = rows.slice(0, search.limit);
    return res.json({ data: { items: items.map(item => ({ ...item, extractionScore: item.extractionScore === null ? null : Number(item.extractionScore) })),
      page: { total, limit: search.limit, hasMore, nextCursor: hasMore ? documentInboxCursor(organizationId, search, items[items.length - 1]) : null } } });
  } catch (error) {
    if (error instanceof DocumentInboxSearchError) return res.status(400).json({ error: 'document_inbox_search_invalid' });
    return respondWithError(res, error);
  }
});

router.get('/document-inbox/emails', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  try {
    const emails = await db.documentInboxEmail.findMany({
      where: { organizationId: req.tenantId! },
      select: { id: true, messageId: true, senderEmail: true, subject: true, receivedAt: true, status: true, rawSha256: true, rawByteSize: true, rejectionReason: true, processedAt: true, _count: { select: { attachments: true } } },
      orderBy: { receivedAt: 'desc' }, take: 200,
    });
    return res.json({ data: emails.map(({ _count, ...email }) => ({ ...email, attachmentCount: _count.attachments })) });
  } catch (error) { return respondWithError(res, error); }
});

router.get('/document-inbox/emails/:id/original', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  try {
    const email = await db.documentInboxEmail.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, select: { rawMime: true, rawByteSize: true } });
    if (!email) throw new Error('document_inbox_email_not_found');
    if (!email.rawMime) return res.status(409).json({ error: 'document_inbox_email_original_quarantined' });
    res.setHeader('Content-Type', 'message/rfc822');
    res.setHeader('Content-Length', String(email.rawByteSize));
    res.setHeader('Content-Disposition', `attachment; filename="Eingangs-E-Mail-${req.params.id}.eml"`);
    return res.send(email.rawMime);
  } catch (error) { return respondWithError(res, error); }
});

router.get('/document-inbox/:id/order-document-review', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  try {
    const { item, extraction, extractionHash } = await readSupplierOrderOriginal(db, req.tenantId!, req.params.id);
    const orders = extraction.kind === 'SUPPLIER_ORDER_CONFIRMATION' ? await loadConfirmationOrders(db, req.tenantId!) : [];
    const proposal = extraction.kind === 'SUPPLIER_ORDER_CONFIRMATION'
      ? buildSupplierConfirmationProposal(extraction, req.tenantId!, confirmationCandidates(orders)) : null;
    if (orders.length > 500 && proposal) { proposal.reasons.push('ORDER_SEARCH_LIMIT_REACHED'); proposal.decision = 'REVIEW_REQUIRED'; }
    const schemaReady = await supplierOrderEvidenceReady(db);
    return res.json({ data: { itemId: item.id, sha256: item.sha256, extractionHash, extraction, proposal, schemaReady,
      bookingEnabled: schemaReady && hasProcurementPermission(req.actorRole!, extraction.kind === 'SUPPLIER_ORDER_CONFIRMATION' ? 'ORDER_CONFIRMATION_RECORD' : 'ORDER_CREATE') } });
  } catch (error) { return respondWithError(res, error); }
});

router.post('/document-inbox/:id/convert-to-supplier-confirmation', requireProcurementPermission('ORDER_CONFIRMATION_RECORD'), requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const input = req.body;
      if (!input || typeof input.orderId !== 'string' || typeof input.dispatchId !== 'string' || !Number.isSafeInteger(input.expectedOrderVersion)
        || typeof input.expectedSha256 !== 'string' || typeof input.expectedExtractionHash !== 'string'
        || input.confirmation !== 'IMPORT_SUPPLIER_CONFIRMATION_DOCUMENT') throw new Error('order_document_input_invalid');
      const source = await readSupplierOrderOriginal(db, req.tenantId!, req.params.id);
      if (source.item.sha256 !== input.expectedSha256 || source.extractionHash !== input.expectedExtractionHash) throw new Error('order_document_revision_conflict');
      const created = await db.$transaction(async transaction => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        await assertSupplierOrderEvidenceSchema(transaction);
        const orders = await loadConfirmationOrders(transaction, req.tenantId!);
        if (orders.length > 500) throw new Error('order_document_review_required');
        const proposal = buildSupplierConfirmationProposal(source.extraction, req.tenantId!, confirmationCandidates(orders));
        if (proposal.decision !== 'READY_FOR_CONFIRMATION') throw new Error('order_document_review_required');
        if (proposal.orderId !== input.orderId || proposal.dispatchId !== input.dispatchId || proposal.expectedOrderVersion !== input.expectedOrderVersion) throw new Error('order_document_revision_conflict');
        // Reserve the current order without changing commercial terms or received quantities.
        const reserved = await transaction.purchaseOrder.updateMany({ where: { id: proposal.orderId!, organizationId: req.tenantId!, version: input.expectedOrderVersion },
          data: { version: { increment: 1 } } });
        if (reserved.count !== 1) throw new Error('version_conflict');
        const dates = [...new Set(proposal.lines.map(line => line.confirmedExpectedDate))];
        const confirmation = await transaction.supplierOrderConfirmation.create({ data: {
          organizationId: req.tenantId!, purchaseOrderId: proposal.orderId!, dispatchId: proposal.dispatchId!,
          confirmationNumber: source.extraction.documentNumber!, status: proposal.status,
          // Different position dates remain different. Do not invent a whole-order date.
          confirmedExpectedDate: dates.length === 1 && dates[0] ? asDate(dates[0]) : null,
          confirmedTotalAmount: new Prisma.Decimal(source.extraction.netAmount!), confirmedCurrency: source.extraction.currency!,
          notes: proposal.deviations.length ? `Belegabweichungen: ${proposal.deviations.join(', ')}` : null,
          recordedBy: req.actorId!, isCurrentRevision: true,
        } });
        const linked = await transaction.documentInboxItem.updateMany({ where: {
          id: source.item.id, organizationId: req.tenantId!, sha256: source.item.sha256, updatedAt: source.item.updatedAt,
          status: { in: ['RECEIVED', 'REVIEW_REQUIRED'] }, linkedEntityId: null,
        }, data: { status: 'LINKED', documentType: 'SUPPLIER_ORDER_CONFIRMATION', linkedEntityType: 'SupplierOrderConfirmation', linkedEntityId: confirmation.id,
          extraction: { ...source.extraction, confirmationLines: proposal.lines } as unknown as Prisma.InputJsonValue,
          extractionScore: new Prisma.Decimal(source.extraction.confidence) } });
        if (linked.count !== 1) throw new Error('order_document_revision_conflict');
        await audit(transaction, req, 'SUPPLIER_ORDER_CONFIRMATION_RECORDED', 'PurchaseOrder', proposal.orderId!, {
          confirmationId: confirmation.id, confirmationNumber: confirmation.confirmationNumber, confirmationStatus: confirmation.status,
          dispatchId: proposal.dispatchId, orderVersion: proposal.dispatchOrderVersion, isCurrentRevision: true,
          sourceDocumentId: source.item.id, sourceSha256: source.item.sha256, extractionHash: source.extractionHash,
          deviations: proposal.deviations, lines: proposal.lines,
        });
        await audit(transaction, req, 'DOCUMENT_INBOX_LINKED', 'DocumentInboxItem', source.item.id, {
          linkedEntityType: 'SupplierOrderConfirmation', linkedEntityId: confirmation.id,
        });
        await transaction.$executeRawUnsafe('SET CONSTRAINTS ALL IMMEDIATE');
        return confirmation;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(201).json({ data: created });
    } catch (error) { return respondWithError(res, error); }
  });

const loadDeliveryOrders = (client: Prisma.TransactionClient, organizationId: string) => client.purchaseOrder.findMany({
  where: { organizationId }, take: 501, orderBy: { id: 'asc' },
  include: { supplier: true, lines: { include: { inventoryItem: true } }, goodsReceipts: { where: { status: 'COMPLETED' } } },
});
const deliveryProposal = (extraction: NonNullable<ReturnType<typeof extractDeliveryNoteFromText>>, organizationId: string,
  orders: Awaited<ReturnType<typeof loadDeliveryOrders>>) => {
  if (orders.length > 500) extraction.reviewReasons.push('ORDER_SEARCH_LIMIT_REACHED');
  return buildDeliveryNoteMatchProposal(extraction, organizationId, deliveryCandidates(orders));
};
const deliveryCandidates = (orders: Awaited<ReturnType<typeof loadDeliveryOrders>>) => orders.map(order => ({
    id: order.id, organizationId: order.organizationId, number: order.number, version: order.version,
    supplierId: order.supplierId, supplierName: order.supplier.name, status: order.status,
    deliveryNoteNumbers: order.goodsReceipts.flatMap(receipt => receipt.supplierDeliveryNoteNumber ? [receipt.supplierDeliveryNoteNumber] : []),
    lines: order.lines.map(line => ({ id: line.id, description: line.inventoryItem.name, unit: line.inventoryItem.unit,
      quantity: asNumber(line.quantity), receivedQuantity: asNumber(line.receivedQuantity) })),
  }));
const deliveryExtractionHash = (extraction: NonNullable<ReturnType<typeof extractDeliveryNoteFromText>>) => createHash('sha256').update(JSON.stringify(extraction)).digest('hex');

router.post('/document-inbox/:id/convert-to-goods-receipt', requireProcurementPermission('RECEIPT_CREATE'), requireActiveProcurementWriteRollout, async (req: ProcurementRequest, res: Response) => {
  try {
    if (req.body.confirmation !== 'CONFIRM_DELIVERY_NOTE_GOODS_RECEIPT'
      || !Number.isSafeInteger(req.body.expectedOrderVersion) || typeof req.body.orderId !== 'string'
      || !/^[a-f0-9]{64}$/.test(req.body.expectedSha256 ?? '') || !/^[a-f0-9]{64}$/.test(req.body.expectedExtractionHash ?? '')) {
      return res.status(400).json({ error: 'delivery_note_confirmation_invalid' });
    }
    const item = await db.documentInboxItem.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! } });
    if (!item) throw new Error('document_inbox_item_not_found');
    if (item.linkedEntityId || !['RECEIVED', 'REVIEW_REQUIRED'].includes(item.status)) throw new Error('document_inbox_already_linked');
    if (!['application/pdf', 'image/png', 'image/jpeg', 'image/tiff'].includes(item.mimeType)) throw new Error('delivery_note_match_not_safe');
    const original = Buffer.from(item.content);
    if (item.sha256 !== req.body.expectedSha256 || createHash('sha256').update(original).digest('hex') !== item.sha256) throw new Error('delivery_note_review_changed');
    // OCR happens outside the transaction. Recheck the original's revision before writes.
    const text = await extractDocumentText(original, item.mimeType);
    const extraction = extractDeliveryNoteFromText(text.text, text.source, text.confidence);
    if (!extraction || deliveryExtractionHash(extraction) !== req.body.expectedExtractionHash) throw new Error('delivery_note_review_changed');
    const receipt = await db.$transaction(async transaction => {
      await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
      const current = await transaction.documentInboxItem.findFirst({ where: { id: item.id, organizationId: req.tenantId! } });
      if (!current || current.linkedEntityId || current.updatedAt.getTime() !== item.updatedAt.getTime()
        || !['RECEIVED', 'REVIEW_REQUIRED'].includes(current.status)) throw new Error('delivery_note_review_changed');
      const orders = await loadDeliveryOrders(transaction, req.tenantId!);
      const proposal = deliveryProposal(extraction, req.tenantId!, orders);
      if (proposal.decision !== 'READY_FOR_CONFIRMATION' || proposal.orderId !== req.body.orderId) throw new Error('delivery_note_match_not_safe');
      if (proposal.expectedOrderVersion !== req.body.expectedOrderVersion) throw new Error('version_conflict');
      const order = orders.find(candidate => candidate.id === proposal.orderId)!;
      await assertNoDuplicateReceipt(transaction, req.tenantId!, order.supplierId, extraction.deliveryNoteNumber);
      const validated = validateGoodsReceipt(order.lines.map(line => ({ id: line.id, quantity: asNumber(line.quantity),
        receivedQuantity: asNumber(line.receivedQuantity), unitPrice: asNumber(line.unitPrice) })),
        proposal.lines.map(line => ({ purchaseOrderLineId: line.orderLineId!, quantity: line.deliveredQuantity })));
      const next = new Map(validated.map(line => [line.purchaseOrderLineId, line.nextReceivedQuantity]));
      const reserved = await transaction.purchaseOrder.updateMany({ where: { id: order.id, organizationId: req.tenantId!, version: req.body.expectedOrderVersion },
        data: { version: { increment: 1 }, status: order.lines.every(line => (next.get(line.id) ?? asNumber(line.receivedQuantity)) >= asNumber(line.quantity)) ? 'RECEIVED' : 'PARTIALLY_RECEIVED' } });
      if (reserved.count !== 1) throw new Error('version_conflict');
      for (const line of validated) await transaction.purchaseOrderLine.update({ where: { id: line.purchaseOrderLineId }, data: { receivedQuantity: line.nextReceivedQuantity } });
      const created = await transaction.goodsReceipt.create({ data: {
        organizationId: req.tenantId!, number: await nextNumber(transaction, req.tenantId!, 'receipt'), purchaseOrderId: order.id,
        supplierDeliveryNoteNumber: extraction.deliveryNoteNumber, receiptDate: new Date(`${extraction.deliveryDate}T00:00:00Z`),
        receivedBy: req.actorId!, status: 'COMPLETED',
        lines: { create: validated.map(line => ({ purchaseOrderLineId: line.purchaseOrderLineId,
          inventoryItemId: order.lines.find(candidate => candidate.id === line.purchaseOrderLineId)!.inventoryItemId,
          receivedQuantity: line.quantity, qualityCheck: 'PASSED' })) },
      }, include: { lines: true } });
      const linked = await transaction.documentInboxItem.updateMany({ where: { id: item.id, organizationId: req.tenantId!, linkedEntityId: null, updatedAt: item.updatedAt },
        data: { status: 'LINKED', documentType: 'SUPPLIER_DELIVERY_NOTE', linkedEntityType: 'GoodsReceipt', linkedEntityId: created.id } });
      if (linked.count !== 1) throw new Error('delivery_note_review_changed');
      await audit(transaction, req, 'GOODS_RECEIPT_COMPLETED', 'GoodsReceipt', created.id, { purchaseOrderId: order.id,
        orderVersion: order.version + 1, documentInboxItemId: item.id, originalSha256: item.sha256, extractionHash: req.body.expectedExtractionHash });
      return created;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return res.status(201).json({ data: receipt });
  } catch (error) { return respondWithError(res, error); }
});

router.post('/document-inbox/:id/convert-to-goods-receipt-batch', requireProcurementPermission('RECEIPT_CREATE'), requireActiveProcurementWriteRollout, async (req: ProcurementRequest, res: Response) => {
  try {
    const assignments = req.body.assignments as DeliveryPositionAssignment[];
    const versions = req.body.expectedOrderVersions as Array<{ orderId: string; version: number }>;
    if (req.body.confirmation !== 'CONFIRM_MULTI_ORDER_GOODS_RECEIPT'
      || !Array.isArray(assignments) || assignments.length < 2 || assignments.length > 200
      || assignments.some(entry => !entry || !Number.isSafeInteger(entry.deliveryLineNumber) || entry.deliveryLineNumber <= 0
        || typeof entry.orderId !== 'string' || !entry.orderId || entry.orderId.length > 128
        || typeof entry.orderLineId !== 'string' || !entry.orderLineId || entry.orderLineId.length > 128)
      || !Array.isArray(versions) || versions.length < 2 || versions.length > 200
      || versions.some(entry => !entry || typeof entry.orderId !== 'string' || !entry.orderId || !Number.isSafeInteger(entry.version) || entry.version < 0)
      || new Set(versions.map(entry => entry.orderId)).size !== versions.length
      || !/^[a-f0-9]{64}$/.test(req.body.expectedSha256 ?? '') || !/^[a-f0-9]{64}$/.test(req.body.expectedExtractionHash ?? '')) {
      return res.status(400).json({ error: 'delivery_note_confirmation_invalid' });
    }
    const item = await db.documentInboxItem.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! } });
    if (!item) throw new Error('document_inbox_item_not_found');
    if (item.linkedEntityId || !['RECEIVED', 'REVIEW_REQUIRED'].includes(item.status)) throw new Error('document_inbox_already_linked');
    if (!['application/pdf', 'image/png', 'image/jpeg', 'image/tiff'].includes(item.mimeType)) throw new Error('delivery_note_match_not_safe');
    const original = Buffer.from(item.content);
    if (item.sha256 !== req.body.expectedSha256 || createHash('sha256').update(original).digest('hex') !== item.sha256) throw new Error('delivery_note_review_changed');
    const text = await extractDocumentText(original, item.mimeType);
    const extraction = extractDeliveryNoteFromText(text.text, text.source, text.confidence);
    if (!extraction || deliveryExtractionHash(extraction) !== req.body.expectedExtractionHash) throw new Error('delivery_note_review_changed');
    const batch = await db.$transaction(async transaction => {
      await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
      const current = await transaction.documentInboxItem.findFirst({ where: { id: item.id, organizationId: req.tenantId! } });
      if (!current || current.linkedEntityId || current.updatedAt.getTime() !== item.updatedAt.getTime()
        || !['RECEIVED', 'REVIEW_REQUIRED'].includes(current.status)) throw new Error('delivery_note_review_changed');
      const orders = await loadDeliveryOrders(transaction, req.tenantId!);
      if (orders.length > 500) throw new Error('delivery_note_match_not_safe');
      const proposal = buildMultiOrderDeliveryProposal(extraction, req.tenantId!, deliveryCandidates(orders), assignments);
      if (proposal.decision !== 'READY_FOR_CONFIRMATION') throw new Error('delivery_note_match_not_safe');
      const expected = new Map(versions.map(entry => [entry.orderId, entry.version]));
      if (expected.size !== proposal.expectedOrderVersions.length || proposal.expectedOrderVersions.some(entry => expected.get(entry.orderId) !== entry.version)) throw new Error('version_conflict');
      const selected = orders.filter(order => expected.has(order.id)).sort((a, b) => a.id.localeCompare(b.id));
      // One shared supplier/reference check before any batch child is inserted.
      // Existing receipts are never exempted; only these newly created children share the reference.
      await assertNoDuplicateReceipt(transaction, req.tenantId!, selected[0].supplierId, extraction.deliveryNoteNumber);
      const created = await transaction.goodsReceiptBatch.create({ data: {
        organizationId: req.tenantId!, documentInboxItemId: item.id, extractionHash: req.body.expectedExtractionHash,
        assignments: assignments.map(entry => ({ deliveryLineNumber: entry.deliveryLineNumber, orderId: entry.orderId, orderLineId: entry.orderLineId })), createdBy: req.actorId!,
      } });
      for (const order of selected) {
        const validated = validateGoodsReceipt(order.lines.map(line => ({ id: line.id, quantity: asNumber(line.quantity), receivedQuantity: asNumber(line.receivedQuantity), unitPrice: asNumber(line.unitPrice) })),
          proposal.lines.filter(line => line.orderId === order.id).map(line => ({ purchaseOrderLineId: line.orderLineId!, quantity: line.deliveredQuantity })));
        const next = new Map(validated.map(line => [line.purchaseOrderLineId, line.nextReceivedQuantity]));
        const reserved = await transaction.purchaseOrder.updateMany({ where: { id: order.id, organizationId: req.tenantId!, version: expected.get(order.id)! },
          data: { version: { increment: 1 }, status: order.lines.every(line => (next.get(line.id) ?? asNumber(line.receivedQuantity)) >= asNumber(line.quantity)) ? 'RECEIVED' : 'PARTIALLY_RECEIVED' } });
        if (reserved.count !== 1) throw new Error('version_conflict');
        for (const line of validated) await transaction.purchaseOrderLine.update({ where: { id: line.purchaseOrderLineId }, data: { receivedQuantity: line.nextReceivedQuantity } });
        const receipt = await transaction.goodsReceipt.create({ data: {
          organizationId: req.tenantId!, batchId: created.id, number: await nextNumber(transaction, req.tenantId!, 'receipt'), purchaseOrderId: order.id,
          supplierDeliveryNoteNumber: extraction.deliveryNoteNumber, receiptDate: new Date(`${extraction.deliveryDate}T00:00:00Z`), receivedBy: req.actorId!, status: 'COMPLETED',
          lines: { create: validated.map(line => ({ purchaseOrderLineId: line.purchaseOrderLineId, inventoryItemId: order.lines.find(candidate => candidate.id === line.purchaseOrderLineId)!.inventoryItemId,
            receivedQuantity: line.quantity, qualityCheck: 'PASSED' })) },
        } });
        await audit(transaction, req, 'GOODS_RECEIPT_COMPLETED', 'GoodsReceipt', receipt.id, {
          purchaseOrderId: order.id, orderVersion: order.version + 1, batchId: created.id, documentInboxItemId: item.id, originalSha256: item.sha256,
        });
      }
      const linked = await transaction.documentInboxItem.updateMany({ where: { id: item.id, organizationId: req.tenantId!, linkedEntityId: null, updatedAt: item.updatedAt },
        data: { status: 'LINKED', documentType: 'SUPPLIER_DELIVERY_NOTE', linkedEntityType: 'GoodsReceiptBatch', linkedEntityId: created.id } });
      if (linked.count !== 1) throw new Error('delivery_note_review_changed');
      await audit(transaction, req, 'GOODS_RECEIPT_BATCH_COMPLETED', 'GoodsReceiptBatch', created.id, { documentInboxItemId: item.id, receiptCount: selected.length, originalSha256: item.sha256 });
      return transaction.goodsReceiptBatch.findUniqueOrThrow({ where: { id: created.id }, include: { receipts: { include: { lines: true } } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return res.status(201).json({ data: batch });
  } catch (error) { return respondWithError(res, error); }
});

const reviewDeliveryNote = async (req: ProcurementRequest, res: Response) => {
  try {
    let assignments: DeliveryPositionAssignment[] | undefined;
    if (req.method === 'POST') {
      const input = req.body.assignments;
      if (!Array.isArray(input) || input.length > 200 || input.some(entry => !entry || !Number.isSafeInteger(entry.deliveryLineNumber)
        || entry.deliveryLineNumber <= 0 || typeof entry.orderId !== 'string' || !entry.orderId || entry.orderId.length > 128
        || typeof entry.orderLineId !== 'string' || !entry.orderLineId || entry.orderLineId.length > 128)
        || !/^[a-f0-9]{64}$/.test(req.body.expectedSha256 ?? '') || !/^[a-f0-9]{64}$/.test(req.body.expectedExtractionHash ?? '')) {
        return res.status(400).json({ error: 'delivery_note_allocation_invalid' });
      }
      assignments = input.map(entry => ({ deliveryLineNumber: entry.deliveryLineNumber, orderId: entry.orderId, orderLineId: entry.orderLineId }));
    }
    // Read-only preview from the original. No classification or receipt is persisted.
    const item = await db.documentInboxItem.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! } });
    if (!item || !['RECEIVED', 'REVIEW_REQUIRED'].includes(item.status) || item.linkedEntityId
      || !['application/pdf', 'image/png', 'image/jpeg', 'image/tiff'].includes(item.mimeType)) {
      return res.status(404).json({ error: 'delivery_note_review_not_available' });
    }
    const original = Buffer.from(item.content);
    if (createHash('sha256').update(original).digest('hex') !== item.sha256) {
      return res.status(409).json({ error: 'document_original_hash_mismatch' });
    }
    const text = await extractDocumentText(original, item.mimeType);
    const extraction = extractDeliveryNoteFromText(text.text, text.source, text.confidence);
    if (!extraction) return res.status(422).json({ error: 'delivery_note_not_recognized' });
    const extractionHash = deliveryExtractionHash(extraction);
    if (assignments && (req.body.expectedSha256 !== item.sha256 || req.body.expectedExtractionHash !== extractionHash)) {
      return res.status(409).json({ error: 'delivery_note_review_changed' });
    }
    // Include closed orders for duplicate detection. A capped result must never
    // claim completeness; transaction-level checks remain required before booking.
    const orders = await loadDeliveryOrders(db, req.tenantId!);
    const proposal = deliveryProposal(extraction, req.tenantId!, orders);
    const referenceKey = (value: string) => value.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
    const references = new Set(extraction.orderReferences.map(referenceKey));
    const allocationCandidates = orders.filter(order => references.has(referenceKey(order.number))).map(order => ({
      orderId: order.id, number: order.number, version: order.version, supplierName: order.supplier.name,
      lines: order.lines.map(line => ({ orderLineId: line.id, description: line.inventoryItem.name, unit: line.inventoryItem.unit,
        openQuantity: Math.max(0, asNumber(line.quantity) - asNumber(line.receivedQuantity)) })),
    }));
    const multiOrderProposal = assignments ? buildMultiOrderDeliveryProposal(extraction, req.tenantId!, deliveryCandidates(orders), assignments) : null;
    // Do not advertise the new action on installations where the additive migration
    // has not yet been applied. Existing single-order workflows remain available.
    const [batchSchema] = await db.$queryRaw<Array<{ available: boolean }>>`SELECT to_regclass('"GoodsReceiptBatch"') IS NOT NULL AS available`;
    return res.json({ data: { itemId: item.id, sha256: item.sha256, extractionHash, extraction, proposal,
      allocationCandidates, multiOrderProposal, multiOrderBookingEnabled: batchSchema.available && hasProcurementPermission(req.actorRole, 'RECEIPT_CREATE'),
      bookingEnabled: hasProcurementPermission(req.actorRole, 'RECEIPT_CREATE') } });
  } catch (error) {
    return respondWithError(res, error);
  }
};
router.get('/document-inbox/:id/delivery-note-review', requireProcurementPermission('PROCUREMENT_READ'), reviewDeliveryNote);
router.post('/document-inbox/:id/delivery-note-review', requireProcurementPermission('PROCUREMENT_READ'), reviewDeliveryNote);

router.get('/document-inbox/:id/extraction', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  try {
    const item = await db.documentInboxItem.findFirst({
      where: { id: req.params.id, organizationId: req.tenantId!, documentType: 'SUPPLIER_INVOICE' },
      select: { id: true, fileName: true, status: true, extractionScore: true, extraction: true, eInvoiceValidations: { orderBy: { sequence: 'desc' }, take: 1 } },
    });
    if (!item?.extraction) throw new Error('document_inbox_extraction_not_found');
    const { eInvoiceValidations, ...metadata } = item;
    return res.json({ data: {
      ...metadata,
      extractionScore: item.extractionScore === null ? null : Number(item.extractionScore),
      eInvoiceValidation: eInvoiceValidations[0] ? toEInvoiceValidationSummary(eInvoiceValidations[0]) : null,
    } });
  } catch (error) { return respondWithError(res, error); }
});

router.get('/document-inbox/:id/einvoice-validation/:validationId/report/:format', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  try {
    if (!['xml', 'html'].includes(req.params.format)) throw new Error('einvoice_validation_report_format_invalid');
    const validation = await db.documentInboxEInvoiceValidation.findFirst({
      where: { id: req.params.validationId, documentInboxItemId: req.params.id, organizationId: req.tenantId! },
      select: { reportXml: true, reportHtml: true, reportXmlSha256: true, reportHtmlSha256: true },
    });
    if (!validation) throw new Error('einvoice_validation_not_found');
    const xml = req.params.format === 'xml';
    const content = Buffer.from(xml ? validation.reportXml : validation.reportHtml);
    const expectedSha256 = xml ? validation.reportXmlSha256 : validation.reportHtmlSha256;
    if (createHash('sha256').update(content).digest('hex') !== expectedSha256) throw new Error('einvoice_validation_report_integrity_failed');
    res.setHeader('Content-Type', xml ? 'application/xml; charset=utf-8' : 'text/html; charset=utf-8');
    res.setHeader('Content-Length', String(content.byteLength));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Content-SHA256', expectedSha256);
    res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'");
    res.setHeader('Content-Disposition', `attachment; filename="Normpruefbericht-${req.params.validationId}.${req.params.format}"`);
    return res.send(content);
  } catch (error) { return respondWithError(res, error); }
});

router.get('/document-inbox/:id/match-proposal', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  try {
    const proposal = await db.$transaction(async (transaction) => {
      return (await loadDocumentInboxMatchContext(transaction, req.tenantId!, req.params.id)).proposal;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return res.json({ data: proposal });
  } catch (error) { return respondWithError(res, error); }
});

router.post(
  '/document-inbox/:id/reprocess',
  requireProcurementPermission('DOCUMENT_REPROCESS'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const input = parseDocumentReprocessInput(req.body as Record<string, unknown>);
      const item = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const current = await transaction.documentInboxItem.findFirst({
          where: { id: req.params.id, organizationId: req.tenantId! },
          select: {
            id: true, status: true, mimeType: true, documentType: true,
            linkedEntityId: true, updatedAt: true, fileName: true, sha256: true,
          },
        });
        if (!current) throw new Error('document_inbox_item_not_found');
        if (!canReprocessDocument(current)) throw new Error('document_reprocess_not_allowed');
        if (current.updatedAt.getTime() !== input.expectedUpdatedAt.getTime()) throw new Error('document_reprocess_revision_conflict');
        const reset = await transaction.documentInboxItem.updateMany({
          where: {
            id: current.id, organizationId: req.tenantId!, status: 'REVIEW_REQUIRED',
            linkedEntityId: null, updatedAt: input.expectedUpdatedAt,
          },
          data: {
            status: 'RECEIVED', documentType: null,
            extraction: Prisma.DbNull, extractionScore: null,
          },
        });
        if (reset.count !== 1) throw new Error('document_reprocess_revision_conflict');
        await audit(transaction, req, 'DOCUMENT_REPROCESS_REQUESTED', 'DocumentInboxItem', current.id, {
          reason: input.reason,
          previousDocumentType: current.documentType,
          previousUpdatedAt: current.updatedAt.toISOString(),
          fileName: current.fileName,
          sha256: current.sha256,
        });
        return transaction.documentInboxItem.findFirstOrThrow({
          where: { id: current.id, organizationId: req.tenantId! },
          select: {
            id: true, source: true, status: true, fileName: true, mimeType: true,
            byteSize: true, sha256: true, senderEmail: true, emailSubject: true,
            documentType: true, extractionScore: true, linkedEntityType: true,
            linkedEntityId: true, createdBy: true, receivedAt: true, updatedAt: true,
          },
        });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(202).json({ data: item });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.get('/direct-invoice-options', requireProcurementPermission('ORDER_CREATE'), async (req: ProcurementRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const organizationId = req.tenantId!;
    const [suppliers, projects] = await Promise.all([
      db.supplier.findMany({ where: { organizationId, status: 'ACTIVE' }, select: { id: true, name: true, code: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 2001 }),
      db.project.findMany({ where: { organizationId, archivedAt: null, status: { not: 'CANCELLED' } }, select: { id: true, name: true, number: true }, orderBy: [{ name: 'asc' }, { id: 'asc' }], take: 2001 }),
    ]);
    if (projects.length > 2000 || suppliers.length > 2000) return res.status(503).json({ error: 'direct_invoice_options_limit' });
    return res.json({ data: { suppliers, projects } });
  } catch (error) { return respondWithError(res, error); }
});

router.post('/document-inbox/:id/convert-to-direct-invoice', requireProcurementPermission('ORDER_CREATE'), requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const input = parseDirectSupplierInvoice(req.body);
      const organizationId = req.tenantId!;
      const invoice = await db.$transaction(async tx => {
        await assertActiveProcurementWriteRollout(tx, organizationId);
        const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId, status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER'] } }, select: { id: true, role: true } });
        if (!actor || actor.role !== req.actorRole) throw new Error('procurement_permission_denied');
        const item = await tx.documentInboxItem.findFirst({
          where: { id: req.params.id, organizationId, documentType: 'SUPPLIER_INVOICE' },
          include: { eInvoiceValidations: { orderBy: { sequence: 'desc' }, take: 1 } },
        });
        if (!item || !item.extraction) throw new Error('document_inbox_extraction_not_found');
        if (item.status !== 'REVIEW_REQUIRED' || item.linkedEntityId || item.linkedEntityType) throw new Error('document_inbox_already_linked');
        if (item.sha256 !== input.expectedSha256 || createHash('sha256').update(item.content).digest('hex') !== item.sha256) throw new Error('version_conflict');
        const extraction = { ...(item.extraction as unknown as InvoiceExtraction) };
        if (!['OCR', 'PDF_TEXT', 'UBL', 'CII', 'ZUGFERD'].includes(extraction.format)) throw new Error('supplier_invoice_input_invalid');
        if (['application/xml', 'text/xml'].includes(item.mimeType) && !['UBL', 'CII'].includes(extraction.format)) {
          throw new Error('document_inbox_einvoice_validation_missing');
        }
        extraction.standardValidation = item.eInvoiceValidations[0] ? toEInvoiceValidationSummary(item.eInvoiceValidations[0]) : undefined;
        assertAcceptedEInvoiceValidation(extraction, item.sha256);
        verifyDirectStructuredInvoice(input, extraction);
        const project = await loadSelectableDirectProject(tx, organizationId, input.projectId);
        const supplier = await tx.supplier.findFirst({ where: { id: input.supplierId, organizationId, status: 'ACTIVE' }, select: { id: true } });
        if (!supplier) throw new Error('supplier_not_found');
        const now = new Date();
        const created = await tx.supplierInvoice.create({ data: {
          organizationId, number: await nextNumber(tx, organizationId, 'invoice'), supplierId: supplier.id,
          directProjectId: project.id, directAssignmentReason: input.assignmentReason,
          invoiceNumber: input.invoiceNumber, invoiceDate: input.invoiceDate, dueDate: input.dueDate,
          status: 'PENDING_REVIEW', matchStatus: 'REVIEW_REQUIRED', netAmount: input.netAmount, currency: input.currency,
          taxRate: input.taxRate, taxTreatment: input.taxTreatment,
          taxNote: input.taxEvidence ? 'Steuerschuldnerschaft des Leistungsempfängers' : null,
          taxEvidence: input.taxEvidence, taxConfirmedAt: input.taxEvidence ? now : null, taxConfirmedBy: input.taxEvidence ? req.actorId : null,
        }, include: { lines: true } });
        await tx.supplierInvoiceOriginal.create({ data: {
          organizationId, supplierInvoiceId: created.id, fileName: item.fileName, mimeType: item.mimeType,
          byteSize: item.byteSize, content: item.content, sha256: item.sha256, createdBy: req.actorId!,
        } });
        const linked = await tx.documentInboxItem.updateMany({
          where: { id: item.id, organizationId, status: 'REVIEW_REQUIRED', linkedEntityId: null, updatedAt: item.updatedAt },
          data: { status: 'LINKED', linkedEntityType: 'SupplierInvoice', linkedEntityId: created.id },
        });
        if (linked.count !== 1) throw new Error('document_inbox_already_linked');
        await audit(tx, req, 'SUPPLIER_INVOICE_CREATED', 'SupplierInvoice', created.id, { documentInboxItemId: item.id,
          directProjectId: project.id, reason: input.assignmentReason, netAmount: input.netAmount.toFixed(2), taxTreatment: input.taxTreatment });
        await audit(tx, req, 'SUPPLIER_INVOICE_ORIGINAL_STORED', 'SupplierInvoice', created.id, { documentInboxItemId: item.id,
          fileName: item.fileName, mimeType: item.mimeType, byteSize: item.byteSize, sha256: item.sha256 });
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
      return res.status(201).json({ data: invoice });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.post(
  '/document-inbox/:id/convert-to-supplier-invoice',
  requireProcurementPermission('INVOICE_CREATE'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedOrderVersions: Array<{ orderId: string; version: number }> = Array.isArray(req.body.expectedOrderVersions)
        ? req.body.expectedOrderVersions.map((entry: Record<string, unknown>) => ({ orderId: String(entry.orderId ?? ''), version: asNumber(entry.version) }))
        : req.body.expectedOrderVersion !== undefined && req.body.purchaseOrderId
          ? [{ orderId: String(req.body.purchaseOrderId), version: asNumber(req.body.expectedOrderVersion) }]
          : [];
      const taxTreatment = String(req.body.taxTreatment ?? 'STANDARD');
      const taxEvidence = typeof req.body.taxEvidence === 'string' ? req.body.taxEvidence.trim() : '';
      if (!expectedOrderVersions.length || expectedOrderVersions.some((entry) => !entry.orderId || !Number.isInteger(entry.version))
        || new Set(expectedOrderVersions.map((entry) => entry.orderId)).size !== expectedOrderVersions.length
        || req.body.confirmation !== 'CREATE_SUPPLIER_INVOICE_FROM_INBOX') {
        throw new Error('supplier_invoice_input_invalid');
      }
      const invoice = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const context = await loadDocumentInboxMatchContext(transaction, req.tenantId!, req.params.id);
        const { item, extraction, proposal, orders } = context;
        assertAcceptedEInvoiceValidation(extraction, item.sha256);
        const confirmedAncillaryCosts = confirmAncillaryCostSelections(
          proposal.ancillaryCostSuggestions,
          req.body.ancillaryCostSelections,
          req.body.ancillaryCostConfirmation,
        );
        const ancillaryLineNumbers = new Set(confirmedAncillaryCosts.map((cost) => cost.invoiceLineNumber));
        if (item.status !== 'REVIEW_REQUIRED' || item.linkedEntityId) throw new Error('document_inbox_already_linked');
        if (!['LIKELY_MATCH', 'LIKELY_MULTI_MATCH'].includes(proposal.decision) || !proposal.recommendedOrderId) throw new Error('document_inbox_match_not_safe');
        if (!extraction.invoiceNumber || !extraction.invoiceDate || !extraction.dueDate || !extraction.currency
          || extraction.netAmount === undefined || extraction.taxRate === undefined || extraction.positions.length === 0) {
          throw new Error('supplier_invoice_input_invalid');
        }
        if (proposal.lineComparisons.length !== extraction.positions.length
          || proposal.lineComparisons.some((line) => line.status === 'MATCHED'
            ? !line.orderLineId || !('orderId' in line) || !line.orderId
            : line.status !== 'UNASSIGNED' || !ancillaryLineNumbers.has(line.invoiceLineNumber))) {
          throw new Error('document_inbox_line_match_not_safe');
        }
        const reverseCharge = extraction.taxRate === 0;
        if (reverseCharge) {
          if (taxTreatment !== 'REVERSE_CHARGE_13B' || taxEvidence.length < 3 || req.body.reverseChargeConfirmation !== 'CONFIRM_REVERSE_CHARGE_13B') {
            throw new Error('document_inbox_tax_review_required');
          }
        } else if (taxTreatment !== 'STANDARD') throw new Error('document_inbox_tax_review_required');
        const unsafeDocumentCheck = proposal.documentChecks.find((check) => check.severity !== 'INFO'
          && !(reverseCharge && check.code === 'ZERO_TAX_REVIEW')
          && !(confirmedAncillaryCosts.length && check.code === 'ANCILLARY_COST_ALLOCATION_REQUIRED'));
        if (unsafeDocumentCheck) throw new Error(unsafeDocumentCheck.severity === 'BLOCKED' ? 'document_inbox_total_mismatch' : 'document_inbox_match_not_safe');

        const inputLines = extraction.positions.flatMap((position, index) => {
          const comparison = proposal.lineComparisons[index];
          if (comparison.status === 'UNASSIGNED' && ancillaryLineNumbers.has(comparison.invoiceLineNumber)) return [];
          if (!('orderId' in comparison) || !comparison.orderId || !comparison.orderLineId || position.quantity === undefined || position.unitPrice === undefined
            || !Number.isFinite(position.quantity) || position.quantity <= 0 || !Number.isFinite(position.unitPrice) || position.unitPrice < 0) {
            throw new Error('document_inbox_line_match_not_safe');
          }
          const amounts = calculateInvoiceLineAmounts(position);
          return [{ orderId: comparison.orderId, purchaseOrderLineId: comparison.orderLineId, quantity: position.quantity, unitPrice: position.unitPrice,
            adjustments: amounts.adjustments, netAmount: amounts.netAmount }];
        });
        if (new Set(inputLines.map((line) => line.purchaseOrderLineId)).size !== inputLines.length) throw new Error('document_inbox_line_match_not_safe');
        const usedOrderIds = [...new Set([
          ...inputLines.map((line) => line.orderId),
          ...confirmedAncillaryCosts.flatMap((cost) => cost.allocations.map((allocation) => allocation.orderId)),
        ])];
        const selectedOrders = usedOrderIds.map((orderId) => orders.find((candidate) => candidate.id === orderId));
        if (selectedOrders.some((order) => !order)) throw new Error('purchase_order_not_found');
        const selected = selectedOrders.filter((order): order is NonNullable<typeof order> => Boolean(order));
        const orderProjects = new Set(selected.map(order => order.projectId));
        const conflictingProjectIds = [...new Set(proposal.projectMatches.flatMap(match =>
          match.project && !orderProjects.has(match.project.id) ? [match.project.id] : []))].sort();
        const projectReview = req.body.projectReview;
        const projectReviewReason = typeof projectReview?.reason === 'string' ? projectReview.reason.trim() : '';
        if (conflictingProjectIds.length && (projectReviewReason.length < 5 || projectReviewReason.length > 240
          || /[\u0000-\u001f\u007f]/.test(projectReviewReason) || !Array.isArray(projectReview?.conflictingProjectIds)
          || projectReview.conflictingProjectIds.length !== conflictingProjectIds.length
          || !conflictingProjectIds.every(id => projectReview.conflictingProjectIds.includes(id)))) throw new Error('document_inbox_project_review_required');
        if (new Set(selected.map((order) => order.supplierId)).size !== 1 || selected.some((order) => order.currency !== extraction.currency)) {
          throw new Error('document_inbox_match_not_safe');
        }
        const versionByOrder = new Map(expectedOrderVersions.map((entry) => [entry.orderId, entry.version]));
        if (versionByOrder.size !== selected.length || selected.some((order) => versionByOrder.get(order.id) !== order.version)) throw new Error('version_conflict');

        const matchedByOrderLineId = new Map<string, ReturnType<typeof buildThreeWayMatch>['lines'][number]>();
        let matchedNetAmount = 0;
        for (const order of selected) {
          const priorByInvoice = new Map<string, { status: SupplierInvoiceStatus; lines: Array<{ purchaseOrderLineId: string; quantity: number; unitPrice: number }> }>();
          for (const orderLine of order.lines) {
            for (const priorLine of orderLine.supplierInvoiceLines) {
              const prior = priorByInvoice.get(priorLine.supplierInvoiceId) ?? { status: priorLine.supplierInvoice.status, lines: [] };
              prior.lines.push({ purchaseOrderLineId: priorLine.purchaseOrderLineId, quantity: asNumber(priorLine.quantity), unitPrice: asNumber(priorLine.unitPrice) });
              priorByInvoice.set(priorLine.supplierInvoiceId, prior);
            }
          }
          const orderInputLines = inputLines.filter((line) => line.orderId === order.id);
          const orderMatch = buildThreeWayMatch(
            order.lines.map((line) => ({ id: line.id, quantity: asNumber(line.quantity), receivedQuantity: asNumber(line.receivedQuantity), unitPrice: asNumber(line.unitPrice) })),
            [...priorByInvoice.values()],
            orderInputLines,
          );
          if (orderMatch.status !== 'MATCHED') throw new Error('document_inbox_line_match_not_safe');
          matchedNetAmount += orderMatch.netAmount;
          orderMatch.lines.forEach((line) => matchedByOrderLineId.set(line.purchaseOrderLineId, line));
        }
        const ancillaryNetAmount = confirmedAncillaryCosts.reduce((sum, cost) => sum + cost.netAmount, 0);
        const invoiceNetAmount = Math.round((matchedNetAmount + ancillaryNetAmount + Number.EPSILON) * 100) / 100;
        if (Math.abs(invoiceNetAmount - extraction.netAmount) > 0.02) throw new Error('document_inbox_total_mismatch');
        for (const order of selected) {
          const reservedOrder = await transaction.purchaseOrder.updateMany({
            where: { id: order.id, organizationId: req.tenantId!, version: versionByOrder.get(order.id)! },
            data: { version: { increment: 1 } },
          });
          if (reservedOrder.count !== 1) throw new Error('version_conflict');
        }
        const primaryOrder = selected.find((order) => order.id === proposal.recommendedOrderId) ?? selected[0];
        const orderLineById = new Map(selected.flatMap((order) => order.lines).map((line) => [line.id, line]));
        const created = await transaction.supplierInvoice.create({
          data: {
            number: await nextNumber(transaction, req.tenantId!, 'invoice'),
            invoiceNumber: extraction.invoiceNumber,
            invoiceDate: asDate(extraction.invoiceDate),
            dueDate: asDate(extraction.dueDate),
            status: SupplierInvoiceStatus.PENDING_REVIEW,
            matchStatus: SupplierInvoiceMatchStatus.MATCHED,
            netAmount: new Prisma.Decimal(invoiceNetAmount),
            taxRate: new Prisma.Decimal(extraction.taxRate),
            taxTreatment: reverseCharge ? InvoiceTaxTreatment.REVERSE_CHARGE_13B : InvoiceTaxTreatment.STANDARD,
            taxNote: reverseCharge ? 'Steuerschuldnerschaft des Leistungsempfängers' : null,
            taxEvidence: reverseCharge ? taxEvidence : null,
            taxConfirmedAt: reverseCharge ? new Date() : null,
            taxConfirmedBy: reverseCharge ? req.actorId! : null,
            currency: extraction.currency,
            organizationId: req.tenantId!,
            supplierId: primaryOrder.supplierId,
            purchaseOrderId: primaryOrder.id,
            lines: { create: inputLines.map((inputLine) => {
              const line = matchedByOrderLineId.get(inputLine.purchaseOrderLineId)!;
              const orderLine = orderLineById.get(inputLine.purchaseOrderLineId)!;
              return {
                purchaseOrderLineId: line.purchaseOrderLineId, description: orderLine.inventoryItem.name, unit: orderLine.inventoryItem.unit,
                quantity: new Prisma.Decimal(line.quantity), unitPrice: new Prisma.Decimal(line.unitPrice),
                netAmount: new Prisma.Decimal(line.netAmount), priceDeviationPercent: new Prisma.Decimal(line.priceDeviationPercent),
                adjustments: { create: inputLine.adjustments.map((adjustment, index) => ({
                  sequence: index + 1, kind: adjustment.kind, netAmount: new Prisma.Decimal(adjustment.amount), reason: adjustment.reason,
                })) },
              };
            }) },
          },
          include: { lines: true, supplier: true },
        });
        await transaction.supplierInvoiceOrderAllocation.createMany({
          data: selected.map((order) => ({
            organizationId: req.tenantId!, supplierInvoiceId: created.id, purchaseOrderId: order.id,
            allocatedNetAmount: new Prisma.Decimal(Math.round((
              inputLines.filter((line) => line.orderId === order.id).reduce((sum, line) => sum + line.netAmount, 0)
              + confirmedAncillaryCosts.flatMap((cost) => cost.allocations).filter((allocation) => allocation.orderId === order.id)
                .reduce((sum, allocation) => sum + allocation.allocatedNetAmount, 0)
            ) * 100) / 100),
          })),
        });
        for (const cost of confirmedAncillaryCosts) {
          await transaction.supplierInvoiceAncillaryCost.create({
            data: {
              organizationId: req.tenantId!, supplierInvoiceId: created.id,
              invoiceLineNumber: cost.invoiceLineNumber, description: cost.description,
              costType: cost.costType, netAmount: new Prisma.Decimal(cost.netAmount),
              allocationMethod: cost.allocationMethod, confirmedBy: req.actorId!,
              allocations: { create: cost.allocations.map((allocation) => ({
                organizationId: req.tenantId!, purchaseOrderId: allocation.orderId,
                projectId: allocation.projectId, allocatedNetAmount: new Prisma.Decimal(allocation.allocatedNetAmount),
                sharePercent: new Prisma.Decimal(allocation.sharePercent),
              })) },
            },
          });
        }
        await transaction.supplierInvoiceOriginal.create({
          data: {
            organizationId: req.tenantId!, supplierInvoiceId: created.id, fileName: item.fileName, mimeType: item.mimeType,
            byteSize: item.byteSize, sha256: item.sha256, content: item.content, createdBy: req.actorId!,
          },
        });
        const linked = await transaction.documentInboxItem.updateMany({
          where: { id: item.id, organizationId: req.tenantId!, status: 'REVIEW_REQUIRED', linkedEntityId: null },
          data: { status: 'LINKED', linkedEntityType: 'SupplierInvoice', linkedEntityId: created.id },
        });
        if (linked.count !== 1) throw new Error('document_inbox_already_linked');
        await audit(transaction, req, 'SUPPLIER_INVOICE_CREATED', 'SupplierInvoice', created.id, {
          documentInboxItemId: item.id, purchaseOrderIds: selected.map((order) => order.id),
          purchaseOrderVersions: selected.map((order) => ({ orderId: order.id, version: versionByOrder.get(order.id)! })),
          matchScore: proposal.score, netAmount: invoiceNetAmount, taxTreatment,
          ...(conflictingProjectIds.length ? { projectReviewReason, projectMatches: proposal.projectMatches, orderProjectIds: [...orderProjects] } : {}),
          lineAdjustments: inputLines.filter((line) => line.adjustments.length).map((line) => ({
            purchaseOrderLineId: line.purchaseOrderLineId, netAmount: line.netAmount, adjustments: line.adjustments,
          })),
          ancillaryCosts: confirmedAncillaryCosts.map((cost) => ({
            invoiceLineNumber: cost.invoiceLineNumber, costType: cost.costType,
            netAmount: cost.netAmount, allocationMethod: cost.allocationMethod,
            allocations: cost.allocations.map((allocation) => ({
              orderId: allocation.orderId, projectId: allocation.projectId,
              allocatedNetAmount: allocation.allocatedNetAmount, sharePercent: allocation.sharePercent,
            })),
          })),
        });
        await audit(transaction, req, 'SUPPLIER_INVOICE_ORIGINAL_STORED', 'SupplierInvoice', created.id, {
          documentInboxItemId: item.id, fileName: item.fileName, mimeType: item.mimeType,
          byteSize: item.byteSize, sha256: item.sha256,
        });
        await audit(transaction, req, 'DOCUMENT_INBOX_LINKED', 'DocumentInboxItem', item.id, {
          linkedEntityType: 'SupplierInvoice', linkedEntityId: created.id,
        });
        return created;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(201).json({ data: invoice });
    } catch (error) { return respondWithError(res, error); }
  },
);

router.get('/document-inbox/:id/original', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  try {
    const item = await db.documentInboxItem.findFirst({
      where: { id: req.params.id, organizationId: req.tenantId! },
    });
    if (!item) throw new Error('document_inbox_item_not_found');
    res.setHeader('Content-Type', item.mimeType);
    res.setHeader('Content-Length', String(item.byteSize));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(item.fileName)}`);
    return res.send(item.content);
  } catch (error) { return respondWithError(res, error); }
});

router.post(
  '/supplier-invoices',
  requireProcurementPermission('INVOICE_CREATE'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const inputLines = Array.isArray(req.body.lines) ? req.body.lines.map(
        (line: Record<string, unknown>) => ({
          purchaseOrderLineId: String(line.purchaseOrderLineId),
          quantity: asNumber(line.quantity),
          unitPrice: asNumber(line.unitPrice),
        }),
      ) : [];
      const expectedOrderVersion = asNumber(req.body.expectedOrderVersion);
      if (
        !req.body.purchaseOrderId ||
        !req.body.invoiceNumber ||
        !Number.isInteger(expectedOrderVersion) ||
        inputLines.length === 0
      ) {
        throw new Error('supplier_invoice_input_invalid');
      }

      const invoice = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const order = await transaction.purchaseOrder.findFirst({
          where: { id: String(req.body.purchaseOrderId), organizationId: req.tenantId! },
          include: {
            lines: { include: { inventoryItem: true, supplierInvoiceLines: { include: { supplierInvoice: true } } } },
          },
        });
        if (!order) throw new Error('purchase_order_not_found');
        if (order.version !== expectedOrderVersion) throw new Error('version_conflict');
        if (
          order.status !== PurchaseOrderStatus.ORDERED
          && order.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED
          && order.status !== PurchaseOrderStatus.RECEIVED
        ) {
          throw new Error('order_not_invoiceable');
        }
        const priorByInvoice = new Map<string, { status: SupplierInvoiceStatus; lines: Array<{ purchaseOrderLineId: string; quantity: number; unitPrice: number }> }>();
        for (const orderLine of order.lines) {
          for (const priorLine of orderLine.supplierInvoiceLines) {
            const prior = priorByInvoice.get(priorLine.supplierInvoiceId) ?? { status: priorLine.supplierInvoice.status, lines: [] };
            prior.lines.push({ purchaseOrderLineId: priorLine.purchaseOrderLineId, quantity: asNumber(priorLine.quantity), unitPrice: asNumber(priorLine.unitPrice) });
            priorByInvoice.set(priorLine.supplierInvoiceId, prior);
          }
        }
        const match = buildThreeWayMatch(
          order.lines.map((line) => ({
            id: line.id,
            quantity: asNumber(line.quantity),
            receivedQuantity: asNumber(line.receivedQuantity),
            unitPrice: asNumber(line.unitPrice),
          })),
          [...priorByInvoice.values()],
          inputLines,
        );
        const reserved = await transaction.purchaseOrder.updateMany({
          where: {
            id: order.id,
            organizationId: req.tenantId!,
            version: expectedOrderVersion,
          },
          data: { version: { increment: 1 } },
        });
        if (reserved.count !== 1) throw new Error('version_conflict');
        const orderLineById = new Map(order.lines.map((line) => [line.id, line]));
        const created = await transaction.supplierInvoice.create({
          data: {
            number: await nextNumber(transaction, req.tenantId!, 'invoice'),
            invoiceNumber: String(req.body.invoiceNumber).trim(),
            invoiceDate: asDate(req.body.invoiceDate),
            dueDate: asDate(req.body.dueDate),
            status: SupplierInvoiceStatus.PENDING_REVIEW,
            matchStatus: match.status as SupplierInvoiceMatchStatus,
            netAmount: new Prisma.Decimal(match.netAmount),
            currency: req.body.currency ? String(req.body.currency) : order.currency,
            organizationId: req.tenantId!,
            supplierId: order.supplierId,
            purchaseOrderId: order.id,
            lines: {
              create: match.lines.map((line) => {
                const orderLine = orderLineById.get(line.purchaseOrderLineId)!;
                return {
                  purchaseOrderLineId: line.purchaseOrderLineId,
                  description: orderLine.inventoryItem.name,
                  unit: orderLine.inventoryItem.unit,
                  quantity: new Prisma.Decimal(line.quantity),
                  unitPrice: new Prisma.Decimal(line.unitPrice),
                  netAmount: new Prisma.Decimal(line.netAmount),
                  priceDeviationPercent: new Prisma.Decimal(line.priceDeviationPercent),
                };
              }),
            },
          },
          include: { lines: true, supplier: true },
        });
        await transaction.supplierInvoiceOrderAllocation.create({
          data: {
            organizationId: req.tenantId!, supplierInvoiceId: created.id,
            purchaseOrderId: order.id, allocatedNetAmount: new Prisma.Decimal(match.netAmount),
          },
        });
        await audit(transaction, req, 'SUPPLIER_INVOICE_CREATED', 'SupplierInvoice', created.id, {
          matchStatus: match.status,
          netAmount: match.netAmount,
        });
        return created;
      });
      return res.status(201).json({ data: invoice });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.get(
  '/supplier-invoices/:id/original',
  requireProcurementPermission('PROCUREMENT_READ'),
  async (req: ProcurementRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const invoice = await db.supplierInvoice.findFirst({
        where: { id: req.params.id, organizationId: req.tenantId! },
        include: { originalDocument: true },
      });
      if (!invoice) throw new Error('supplier_invoice_not_found');
      if (!invoice.originalDocument) throw new Error('supplier_invoice_original_missing');
      const orig = invoice.originalDocument;
      res.setHeader('Content-Type', orig.mimeType);
      res.setHeader('Content-Length', String(orig.byteSize));
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(orig.fileName)}`);
      return res.send(orig.content);
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.put(
  '/supplier-invoices/:id/original',
  requireProcurementPermission('INVOICE_CREATE'),
  requireActiveProcurementWriteRollout,
  raw({ type: () => true, limit: MAX_SUPPLIER_INVOICE_ORIGINAL_BYTES }),
  async (req: ProcurementRequest, res: Response) => {
    try {
      const original = validateSupplierInvoiceOriginal({
        content: req.body,
        mimeType: String(req.headers['content-type'] ?? ''),
        encodedFileName: typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined,
      });
      const malwareScan = await enforceDocumentMalwareScan(original.content);
      const stored = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const invoice = await transaction.supplierInvoice.findFirst({
          where: { id: req.params.id, organizationId: req.tenantId! },
          include: { originalDocument: true },
        });
        if (!invoice) throw new Error('supplier_invoice_not_found');
        if (invoice.status !== SupplierInvoiceStatus.PENDING_REVIEW) throw new Error('invoice_not_approvable');
        if (invoice.originalDocument) {
          if (invoice.originalDocument.sha256 === original.sha256) return invoice.originalDocument;
          throw new Error('supplier_invoice_original_exists');
        }
        const duplicate = await transaction.supplierInvoiceOriginal.findFirst({
          where: { organizationId: req.tenantId!, sha256: original.sha256 },
          select: { id: true },
        });
        if (duplicate) throw new Error('supplier_invoice_original_duplicate');
        const created = await transaction.supplierInvoiceOriginal.create({
          data: {
            organizationId: req.tenantId!, supplierInvoiceId: invoice.id,
            fileName: original.fileName, mimeType: original.mimeType,
            byteSize: original.byteSize, sha256: original.sha256,
            content: original.content, createdBy: req.actorId!,
          },
        });
        await audit(transaction, req, 'SUPPLIER_INVOICE_ORIGINAL_STORED', 'SupplierInvoice', invoice.id, {
          originalId: created.id, fileName: created.fileName, mimeType: created.mimeType,
          byteSize: created.byteSize, sha256: created.sha256,
          malwareScan,
        });
        return created;
      });
      const { content: _content, ...metadata } = stored;
      return res.status(201).json({ data: metadata });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.get('/supplier-invoices/:id/review', requireProcurementPermission('PROCUREMENT_READ'), async (req: ProcurementRequest, res: Response) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const review = await db.$transaction(async (transaction) => {
      const { invoice, orders, comparison, financialConsistency } = await loadStoredSupplierInvoiceReview(transaction, req.tenantId!, req.params.id);
      if (invoice.directProjectId) {
        if (!invoice.directProject || !invoice.directAssignmentReason) throw new Error('invoice_match_unreliable');
        return {
          invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, invoiceVersion: invoice.version, invoiceStatus: invoice.status,
          invoiceCurrency: invoice.currency, invoiceNetAmount: invoice.netAmount.toFixed(2), savedMatchStatus: invoice.matchStatus,
          directProject: invoice.directProject, directAssignmentReason: invoice.directAssignmentReason,
          originalSha256: invoice.originalDocument?.sha256 ?? null, financialConsistency, checkedAt: new Date().toISOString(),
          orderId: null, orderNumber: null, orderVersion: null, orderCurrency: null, orderIds: [], orderNumbers: [], ancillaryCosts: [],
          ...comparison, lines: [],
        };
      }
      const primaryOrder = orders.find((order) => order.id === invoice.purchaseOrderId) ?? orders[0];
      const historicalPriceReader = comparison.lines.length && hasProcurementPermission(req.actorRole, 'PROJECT_COST_READ')
        ? await transaction.user.findFirst({ where: { organizationId: invoice.organizationId, supabaseId: req.actorId,
          role: req.actorRole, status: 'ACTIVE' }, select: { id: true } }) : null;
      const priceHistory = historicalPriceReader ? await readSupplierInvoicePriceHistory(transaction, invoice, orders) : undefined;
      const priceClarifications = historicalPriceReader ? await readPriceClarifications(transaction, invoice.organizationId, invoice.id) : undefined;
      return {
        invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, invoiceVersion: invoice.version, invoiceStatus: invoice.status,
        savedMatchStatus: invoice.matchStatus, invoiceCurrency: invoice.currency, invoiceNetAmount: invoice.netAmount.toString(),
        orderId: primaryOrder.id, orderNumber: orders.map((order) => order.number).join(', '), orderVersion: primaryOrder.version,
        orderCurrency: primaryOrder.currency, orderIds: orders.map((order) => order.id), orderNumbers: orders.map((order) => order.number),
        ancillaryCosts: invoice.ancillaryCosts.map((cost) => ({
          invoiceLineNumber: cost.invoiceLineNumber, description: cost.description, costType: cost.costType,
          netAmount: cost.netAmount.toString(), allocationMethod: cost.allocationMethod,
          confirmedBy: cost.confirmedBy, confirmedAt: cost.confirmedAt,
          allocations: cost.allocations.map((allocation) => ({
            purchaseOrderId: allocation.purchaseOrderId, projectId: allocation.projectId,
            allocatedNetAmount: allocation.allocatedNetAmount.toString(), sharePercent: allocation.sharePercent.toString(),
          })),
        })),
        financialConsistency,
        checkedAt: new Date().toISOString(),
        ...(priceHistory && { priceHistory: { lookbackDays: priceHistory.lookbackDays, unavailable: priceHistory.unavailable,
          impact: financialConsistency.totalsMatch && !comparison.warnings.length ? priceHistory.impact : undefined } }),
        ...(priceClarifications && { priceClarificationsAvailable: true }),
        ...comparison, lines: comparison.lines.map((line, index) => {
          const { id, description, unit } = invoice.lines[index];
          return { ...line, id, description, unit, recentPrice: priceHistory?.references.get(id), priceClarification: priceClarifications?.get(id) };
        }),
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return res.json({ data: review });
  } catch (error) { return respondWithError(res, error); }
});

router.post('/supplier-invoices/:id/price-clarifications/:lineId', requireProcurementPermission('INVOICE_APPROVE'), requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const input = parsePriceClarification(req.body);
      const organizationId = req.tenantId!;
      const { id: invoiceId, lineId } = req.params;
      const result = await db.$transaction(async tx => {
        await assertActiveProcurementWriteRollout(tx, organizationId);
        const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId, status: 'ACTIVE', role: req.actorRole },
          select: { firstName: true, lastName: true } });
        if (!actor) throw new Error('procurement_permission_denied');
        const line = await tx.supplierInvoiceLine.findFirst({ where: { id: lineId, supplierInvoice: { id: invoiceId, organizationId } },
          select: { description: true, supplierInvoice: { select: { version: true } } } });
        if (!line) throw new Error('supplier_invoice_not_found');
        if (line.supplierInvoice.version !== input.expectedVersion) throw new Error('version_conflict');
        const previous = (await readPriceClarifications(tx, organizationId, invoiceId, lineId)).get(lineId);
        if ((previous?.id ?? null) !== input.expectedClarificationId ||
          (input.status === 'RESOLVED' ? previous?.status !== 'OPEN' : previous?.status === 'OPEN')) throw new Error('version_conflict');
        const actorName = [actor.firstName, actor.lastName].filter(Boolean).join(' ').trim() || (req.actorRole === 'ADMIN' ? 'Admin' : 'Projektleitung');
        const event = await tx.procurementAuditEvent.create({ data: {
          organizationId, entityType: 'SupplierInvoice', entityId: invoiceId, action: priceClarificationAction,
          actorId: req.actorId!, actorRole: req.actorRole!,
          occurredAt: new Date(Math.max(Date.now(), previous ? Date.parse(previous.updatedAt) + 1 : 0)),
          payload: { lineId, position: line.description, status: input.status, reason: input.note, actorName,
            previousClarificationId: previous?.id ?? null, invoiceVersion: input.expectedVersion },
        } });
        return projectPriceClarification(event);
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
      return res.status(201).json({ data: result });
    } catch (error) { return respondWithError(res, error); }
  });

router.get('/supplier-invoices/:id/history', requireProcurementPermission('INVOICE_HISTORY'), async (req: ProcurementRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!;
    const entityId = req.params.id;
    const invoice = await db.supplierInvoice.findFirst({ where: { organizationId, id: entityId }, select: { id: true } });
    if (!invoice) throw new Error('supplier_invoice_not_found');
    const scope = { organizationId, entityId, entityType: 'SupplierInvoice', action: { in: [...supplierInvoiceHistoryActions] } };
    const cursorId = req.query.cursor;
    if (cursorId !== undefined && (typeof cursorId !== 'string' || !cursorId || cursorId.length > 200)) throw new Error('supplier_invoice_history_cursor_invalid');
    const cursor = typeof cursorId === 'string'
      ? await db.procurementAuditEvent.findFirst({ where: { ...scope, id: cursorId }, select: { id: true, occurredAt: true } })
      : null;
    if (cursorId && !cursor) throw new Error('supplier_invoice_history_cursor_invalid');
    const events = await db.procurementAuditEvent.findMany({
      where: { ...scope, ...(cursor ? { OR: [{ occurredAt: { lt: cursor.occurredAt } }, { occurredAt: cursor.occurredAt, id: { lt: cursor.id } }] } : {}) },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: 21,
      select: { id: true, action: true, actorId: true, actorRole: true, occurredAt: true, payload: true },
    });
    const page = events.slice(0, 20);
    return res.json({ data: { entries: page.map(projectSupplierInvoiceHistory), nextCursor: events.length > 20 ? page[page.length - 1].id : null } });
  } catch (error) { return respondWithError(res, error); }
});

router.post('/supplier-invoices/:id/direct-project', requireProcurementPermission('INVOICE_APPROVE'), requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store');
    try {
      const input = parseDirectInvoiceProjectChange(req.body);
      const organizationId = req.tenantId!;
      const result = await db.$transaction(async tx => {
        await assertActiveProcurementWriteRollout(tx, organizationId);
        const actor = await tx.user.findFirst({
          where: { organizationId, supabaseId: req.actorId, status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER'] } },
          select: { role: true },
        });
        if (!actor || actor.role !== req.actorRole) throw new Error('procurement_permission_denied');
        const current = await tx.supplierInvoice.findFirst({
          where: { id: req.params.id, organizationId },
          select: { id: true, version: true, status: true, purchaseOrderId: true, directAssignmentReason: true,
            directProject: { select: { id: true, number: true, name: true } }, originalDocument: { select: { sha256: true } } },
        });
        if (!current) throw new Error('supplier_invoice_not_found');
        if (current.status !== SupplierInvoiceStatus.PENDING_REVIEW || current.purchaseOrderId || !current.directProject) {
          throw new Error('supplier_invoice_direct_project_not_editable');
        }
        if (!current.originalDocument) throw new Error('supplier_invoice_original_missing');
        if (current.version !== input.expectedVersion || current.directProject.id !== input.previousProjectId ||
            current.originalDocument.sha256 !== input.originalSha256) throw new Error('version_conflict');
        const project = await loadSelectableDirectProject(tx, organizationId, input.projectId);
        const updated = await tx.supplierInvoice.updateMany({
          where: { id: current.id, organizationId, directProjectId: input.previousProjectId, purchaseOrderId: null,
            status: SupplierInvoiceStatus.PENDING_REVIEW, version: input.expectedVersion },
          data: { directProjectId: project.id, directAssignmentReason: input.reason, version: { increment: 1 } },
        });
        if (updated.count !== 1) throw new Error('version_conflict');
        const revision = current.version + 1;
        await audit(tx, req, 'SUPPLIER_INVOICE_DIRECT_PROJECT_CHANGED', 'SupplierInvoice', current.id, {
          previousProject: current.directProject, project, previousAssignmentReason: current.directAssignmentReason, reason: input.reason,
          previousVersion: current.version, version: revision, previousStatus: current.status, status: current.status,
        });
        return { invoiceId: current.id, invoiceVersion: revision, invoiceStatus: current.status,
          directProject: project, directAssignmentReason: input.reason };
      });
      return res.json({ data: result });
    } catch (error) {
      if (error instanceof Error && error.message === 'procurement_permission_denied') return res.status(403).json({ error: error.message });
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/supplier-invoices/:id/reject',
  requireProcurementPermission('INVOICE_REJECT'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedVersion = asNumber(req.body.expectedVersion);
      const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
      if (
        !Number.isInteger(expectedVersion)
        || !reason
        || reason.length > 500
        || req.body.confirmation !== 'REJECT_SUPPLIER_INVOICE'
      ) {
        throw new Error('supplier_invoice_rejection_input_invalid');
      }
      const invoice = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const current = await transaction.supplierInvoice.findFirst({
          where: { id: req.params.id, organizationId: req.tenantId! },
        });
        if (!current) throw new Error('supplier_invoice_not_found');
        if (current.version !== expectedVersion) throw new Error('version_conflict');
        if (current.status !== SupplierInvoiceStatus.PENDING_REVIEW) throw new Error('invoice_not_rejectable');
        const reserved = await transaction.supplierInvoice.updateMany({
          where: {
            id: current.id,
            organizationId: req.tenantId!,
            version: expectedVersion,
            status: SupplierInvoiceStatus.PENDING_REVIEW,
          },
          data: {
            status: SupplierInvoiceStatus.REJECTED,
            version: { increment: 1 },
          },
        });
        if (reserved.count !== 1) throw new Error('version_conflict');
        const updated = await transaction.supplierInvoice.findUniqueOrThrow({
          where: { id: current.id },
          include: { lines: true },
        });
        await audit(transaction, req, 'SUPPLIER_INVOICE_REJECTED', 'SupplierInvoice', current.id, {
          previousVersion: current.version,
          version: updated.version,
          previousStatus: current.status,
          status: updated.status,
          matchStatus: current.matchStatus,
          reason,
        });
        return updated;
      });
      return res.json({ data: invoice });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/supplier-invoices/:id/approve',
  requireProcurementPermission('INVOICE_APPROVE'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedVersion = asNumber(req.body.expectedVersion);
      const invoice = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const { invoice: current, orders, comparison: currentReview, financialConsistency } = await loadStoredSupplierInvoiceReview(
          transaction, req.tenantId!, req.params.id,
        );
        if (current.version !== expectedVersion) throw new Error('version_conflict');
        if (current.status !== SupplierInvoiceStatus.PENDING_REVIEW) throw new Error('invoice_not_approvable');
        if (!current.originalDocument) throw new Error('supplier_invoice_original_missing');
        if (!financialConsistency.totalsMatch) throw new Error('invoice_match_unreliable');
        const direct = !!current.directProjectId;
        const confirmation = req.body.directProjectConfirmation;
        if (direct && !await transaction.user.findFirst({
          where: { organizationId: req.tenantId, supabaseId: req.actorId, status: 'ACTIVE', role: req.actorRole as 'ADMIN' | 'MANAGER' },
          select: { id: true },
        })) throw new Error('procurement_permission_denied');
        if (direct && (!confirmation || confirmation.projectId !== current.directProjectId
          || confirmation.netAmount !== current.netAmount.toFixed(2) || confirmation.originalSha256 !== current.originalDocument.sha256)) {
          throw new Error('supplier_invoice_direct_confirmation_required');
        }
        if (!direct && (currentReview.warnings.length || currentReview.currentMatchStatus === null)) {
          throw new Error('invoice_match_unreliable');
        }
        if (!direct && currentReview.currentMatchStatus === SupplierInvoiceMatchStatus.BLOCKED) throw new Error('invoice_blocked');
        if (
          !direct && currentReview.currentMatchStatus === SupplierInvoiceMatchStatus.REVIEW_REQUIRED &&
          req.actorRole !== 'ADMIN'
        ) {
          throw new Error('price_deviation_requires_admin');
        }
        const currentMatchStatus = direct ? SupplierInvoiceMatchStatus.MATCHED : currentReview.currentMatchStatus!;
        const reserved = await transaction.supplierInvoice.updateMany({
          where: {
            id: current.id,
            organizationId: req.tenantId!,
            version: expectedVersion,
            status: SupplierInvoiceStatus.PENDING_REVIEW,
          },
          data: {
            status: SupplierInvoiceStatus.APPROVED,
            matchStatus: currentMatchStatus,
            approvedBy: req.actorId,
            approvedAt: new Date(),
            version: { increment: 1 },
          },
        });
        if (reserved.count !== 1) throw new Error('version_conflict');
        const updated = await transaction.supplierInvoice.findUniqueOrThrow({
          where: { id: current.id },
          include: { lines: true },
        });
        await audit(transaction, req, 'SUPPLIER_INVOICE_APPROVED', 'SupplierInvoice', current.id, {
          previousVersion: current.version,
          version: updated.version,
          previousMatchStatus: current.matchStatus,
          currentMatchStatus,
          orderVersions: orders.map((order) => ({ orderId: order.id, version: order.version })),
          priceDeviationOverride: !direct && currentMatchStatus === SupplierInvoiceMatchStatus.REVIEW_REQUIRED,
          ...(direct ? { directProjectId: current.directProjectId, confirmedNet: current.netAmount.toFixed(2), originalSha256: current.originalDocument.sha256 } : {}),
        });
        return updated;
      });
      return res.json({ data: invoice });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

router.post(
  '/supplier-invoices/:id/pay',
  requireProcurementPermission('INVOICE_PAY'),
  requireActiveProcurementWriteRollout,
  async (req: ProcurementRequest, res: Response) => {
    try {
      const expectedVersion = asNumber(req.body.expectedVersion);
      const invoice = await db.$transaction(async (transaction) => {
        await assertActiveProcurementWriteRollout(transaction, req.tenantId!);
        const current = await transaction.supplierInvoice.findFirst({
          where: { id: req.params.id, organizationId: req.tenantId! },
        });
        if (!current) throw new Error('supplier_invoice_not_found');
        if (current.version !== expectedVersion) throw new Error('version_conflict');
        if (current.status !== SupplierInvoiceStatus.APPROVED) throw new Error('invoice_not_payable');
        if (await transaction.supplierBankAllocationLine.findFirst({ where: { organizationId: req.tenantId!, supplierInvoiceId: current.id, allocation: { reversedAt: null } }, select: { allocationId: true } })) {
          throw new Error('invoice_not_payable');
        }
        const { financialConsistency } = await loadStoredSupplierInvoiceReview(transaction, req.tenantId!, current.id);
        if (!financialConsistency.totalsMatch) throw new Error('invoice_match_unreliable');
        const reserved = await transaction.supplierInvoice.updateMany({
          where: {
            id: current.id,
            organizationId: req.tenantId!,
            version: expectedVersion,
            status: SupplierInvoiceStatus.APPROVED,
          },
          data: {
            status: SupplierInvoiceStatus.PAID,
            paidBy: req.actorId,
            paidAt: new Date(),
            version: { increment: 1 },
          },
        });
        if (reserved.count !== 1) throw new Error('version_conflict');
        const updated = await transaction.supplierInvoice.findUniqueOrThrow({
          where: { id: current.id },
          include: { lines: true },
        });
        await audit(transaction, req, 'SUPPLIER_INVOICE_PAID', 'SupplierInvoice', current.id, {
          previousVersion: current.version,
          version: updated.version,
        });
        return updated;
      });
      return res.json({ data: invoice });
    } catch (error) {
      return respondWithError(res, error);
    }
  },
);

export default router;
