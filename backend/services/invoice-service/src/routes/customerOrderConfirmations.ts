import { Router, type Response } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { type OrganizationRequest, requireInvoiceRole } from '../middleware/organization';
import { assertConfirmationSnapshot as assertSnapshot, ChainError, chainHash, confirmationTotals, dateOnly, parseChainInvoice, parseCreateAdvanceInvoice, parseCreateConfirmation, parseCreateFinalInvoice, quoteContentHash, type ConfirmationSnapshot } from '../domain/customerOrderConfirmation';
import { calculateAdvanceOrderInvoice, calculateFinalOrderInvoice, summarizeOrderBillingProgress, type ExistingOrderBillingInvoice } from '@bauplan/common';
import { selectBillingAddress } from '../domain/businessPartnerAddress';
import { renderCustomerOrderConfirmationPdf } from '../domain/customerOrderConfirmationPdf';
import { freezeDocumentTemplate, REVERSE_CHARGE_INVOICE_NOTE } from '@bauplan/common';
import { positionTitleFields, parsePositionTitle, POSITION_DESCRIPTION_MAX } from '@bauplan/common';
import { confirmationCustomerForInvoice, parseCustomerDocumentReferences } from '../domain/customerDocumentReferences';
import { storedDocumentAdjustment, DocumentAdjustmentError, GROUPED_VAT_V1, validInvoiceServiceDate } from '@bauplan/common';
import { finalAdvancePaymentBasis, loadOrderAdvancePayments, previewOrderAdvanceReceipts, receivedFinalAdvancePaymentBasis } from '../domain/orderAdvancePayments';
import { saveOrderAdvanceTransfers } from '../domain/orderAdvanceTransfer';
import { berlinToday } from '../domain/invoicePayments';

const router: Router = Router(); const db = getPrismaClient();
const include = { invoice: { select: { id: true, number: true, status: true } } };
const fail = (res: Response, error: unknown) => {
  if (error instanceof ChainError) return res.status(error.status).json({ error: error.code });
  if (error instanceof DocumentAdjustmentError) return res.status(409).json({ error: 'document_adjustment_invalid' });
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) return res.status(409).json({ error: 'order_confirmation_concurrent_change' });
  // Deliberately do not log raw database connection details or document snapshots.
  console.error('Customer order confirmation operation failed'); return res.status(500).json({ error: 'order_confirmation_operation_failed' });
};
const present = (record: any) => ({ id: record.id, quoteId: record.quoteId, customerId: record.customerId, projectId: record.projectId, number: record.number,
  status: record.status, version: record.version, snapshot: record.snapshot, snapshotHash: record.snapshotHash, invoice: record.invoice, createdAt: record.createdAt, confirmedAt: record.confirmedAt });
const lock = (tx: Prisma.TransactionClient, label: string) => tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${label}))::text AS "lock"`);
const address = (value: any) => value ? { street: value.street, additionalLine: value.additionalLine, postalCode: value.postalCode, city: value.city, countryCode: value.countryCode } : null;

const searchPageSize = 25;
const searchStatuses = ['DRAFT', 'CONFIRMED', 'INVOICED'];

function readSearchCursor(value: unknown) {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || !/^[A-Za-z0-9_-]{1,240}$/.test(value)) {
    throw new ChainError('order_confirmation_search_invalid', 400);
  }
  try {
    const decoded: unknown = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (!Array.isArray(decoded) || decoded.length !== 2) throw new Error();
    const [date, id] = decoded;
    if (typeof date !== 'string' || typeof id !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(id)) throw new Error();
    const createdAt = new Date(date);
    if (createdAt.toISOString() !== date) throw new Error();
    return { createdAt, id };
  } catch {
    throw new ChainError('order_confirmation_search_invalid', 400);
  }
}

router.get('/customer-order-confirmations/search', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  res.set('Cache-Control', 'private, no-store');
  try {
    const { search, status, cursor } = req.query;
    if (Object.keys(req.query).some(key => !['search', 'status', 'cursor'].includes(key))
      || (search !== undefined && (typeof search !== 'string' || search.length > 160 || /[\u0000-\u001f\u007f]/.test(search)))
      || (status !== undefined && (typeof status !== 'string' || !searchStatuses.includes(status)))) {
      throw new ChainError('order_confirmation_search_invalid', 400);
    }
    const query = typeof search === 'string' ? search.trim() : undefined;
    const after = readSearchCursor(cursor);
    const organizationId = req.tenantId!;
    const { rows, nextCursor } = await db.$transaction(async tx => {
      const keys = await tx.$queryRaw<{ id: string; createdAt: Date }[]>(Prisma.sql`
        SELECT c.id, c."createdAt"
        FROM "CustomerOrderConfirmation" c
        ${query ? Prisma.sql`LEFT JOIN "Invoice" i ON i.id = c."invoiceId" AND i."organizationId" = c."organizationId"` : Prisma.empty}
        WHERE c."organizationId" = ${organizationId}
        ${status ? Prisma.sql`AND c.status = ${status}::"CustomerOrderConfirmationStatus"` : Prisma.empty}
        ${after ? Prisma.sql`AND (c."createdAt", c.id) < (${after.createdAt}, ${after.id})` : Prisma.empty}
        ${query ? Prisma.sql`AND EXISTS (
          SELECT 1 FROM unnest(ARRAY[
            c.number, c."customerId", c."projectId", i.number,
            c.snapshot #>> '{customer,name}', c.snapshot #>> '{quote,number}',
            c.snapshot #>> '{quote,projectName}', c.snapshot ->> 'customerOrderNumber', c.snapshot ->> 'customerReference'
          ]) AS search_value(term)
          WHERE strpos(lower(search_value.term), lower(${query})) > 0
        )` : Prisma.empty}
        ORDER BY c."createdAt" DESC, c.id DESC
        LIMIT ${searchPageSize + 1}
      `);
      const page = keys.slice(0, searchPageSize);
      const records = await tx.customerOrderConfirmation.findMany({
        where: { organizationId, id: { in: page.map(row => row.id) } }, include,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      const tail = page[page.length - 1];
      return {
        rows: records.map(present),
        nextCursor: keys.length > searchPageSize && tail
          ? Buffer.from(JSON.stringify([tail.createdAt.toISOString(), tail.id])).toString('base64url') : null,
      };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return res.json({ data: rows, nextCursor });
  } catch (error) { return fail(res, error); }
});

router.get('/customer-order-confirmations', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const quoteId = typeof req.query.quoteId === 'string' ? req.query.quoteId : undefined;
    const records = await db.customerOrderConfirmation.findMany({ where: { organizationId: req.tenantId!, quoteId }, include, orderBy: { createdAt: 'desc' }, take: 100 });
    return res.json({ data: records.map(present) });
  } catch (error) { return fail(res, error); }
});

router.post('/customer-order-confirmations', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  const input = parseCreateConfirmation(req.body); if (!input) return res.status(400).json({ error: 'order_confirmation_input_invalid' });
  const organizationId = req.tenantId!; const { idempotencyKey, ...request } = input; const requestHash = chainHash(request);
  try {
    const result = await db.$transaction(async tx => {
      await lock(tx, `customer-ab:${organizationId}:${input.quoteId}`);
      const byKey = await tx.customerOrderConfirmation.findFirst({ where: { organizationId, idempotencyKey }, include });
      if (byKey) { if (byKey.requestHash !== requestHash) throw new ChainError('order_confirmation_idempotency_conflict'); return { record: byKey, replayed: true }; }
      const byQuote = await tx.customerOrderConfirmation.findFirst({ where: { organizationId, quoteId: input.quoteId }, include });
      if (byQuote) { if (byQuote.requestHash !== requestHash) throw new ChainError('quote_already_has_order_confirmation'); return { record: byQuote, replayed: true }; }
      await tx.$queryRaw(Prisma.sql`SELECT id FROM "Quote" WHERE id=${input.quoteId} AND "organizationId"=${organizationId} FOR UPDATE`);
      const quote = await tx.quote.findFirst({ where: { id: input.quoteId, organizationId }, include: { nextRevision: true, items: { orderBy: { position: 'asc' } }, customer: { include: { addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] } } } } });
      if (!quote) throw new ChainError('quote_not_found', 404);
      if (quote.nextRevision) throw new ChainError('quote_superseded');
      if (!['APPROVED', 'CONVERTED'].includes(quote.status)) throw new ChainError('quote_not_approved');
      if (quote.updatedAt.toISOString() !== input.expectedQuoteUpdatedAt) throw new ChainError('quote_version_conflict');
      if (quote.customer.status !== 'ACTIVE' || !quote.customer.roles.includes('CUSTOMER')) throw new ChainError('customer_not_active');
      if (!quote.items.length || quote.items.length > 500 || quote.currency !== 'EUR' || quote.items.some(line => !line.description.trim() || line.description.length > POSITION_DESCRIPTION_MAX || parsePositionTitle((line.metadata as any)?.positionTitle) === null || !line.unit.trim() || line.unit.length > 30)) throw new ChainError('quote_positions_need_review');
      const adjustment = storedDocumentAdjustment(quote.items);
      const totals = confirmationTotals(quote.items, input.taxRate, adjustment, GROUPED_VAT_V1);
      if (new Prisma.Decimal(totals.subtotalAmount).toFixed(2) !== quote.totalAmount.toFixed(2)) throw new ChainError('quote_rounding_needs_review');
      const communicated = await tx.quoteDispatch.findFirst({ where: { organizationId, quoteId: quote.id, status: 'SENT' }, orderBy: { createdAt: 'desc' }, select: { snapshot: true } });
      if (communicated) {
        const tax = (communicated.snapshot as any)?.quote;
        if (!tax || tax.taxTreatment !== input.taxTreatment || Number(tax.taxRate) !== input.taxRate) throw new ChainError('quote_tax_context_conflict');
        if (tax.netAmount !== totals.subtotalAmount || tax.taxAmount !== totals.taxAmount || tax.grossAmount !== totals.totalAmount) throw new ChainError('quote_communicated_totals_conflict');
      }
      const organization = await tx.organization.findUniqueOrThrow({ where: { id: organizationId } });
      if (!(organization.legalName || organization.name)?.trim() || !organization.street?.trim() || !organization.postalCode?.trim() || !organization.city?.trim() || (!organization.taxNumber?.trim() && !organization.vatId?.trim())) throw new ChainError('order_confirmation_issuer_incomplete');
      const selectedBilling = selectBillingAddress(quote.customer.addresses);
      const billing = selectedBilling?.street?.trim() && selectedBilling.postalCode?.trim() && selectedBilling.city?.trim() ? selectedBilling : null;
      if (!billing && !quote.customer.legacyAddress?.trim()) throw new ChainError('customer_billing_address_missing');
      const linkedProject = await tx.project.findFirst({ where: { organizationId, quoteId: quote.id, ...(input.projectId ? { id: input.projectId } : {}) } });
      if (input.projectId && !linkedProject) throw new ChainError('quote_project_mismatch');
      if (linkedProject && (linkedProject.customerId !== quote.customerId || linkedProject.status === 'CANCELLED')) throw new ChainError('quote_project_mismatch');
      const context = (quote.items[0].metadata as any)?.quoteContext;
      const projectName = typeof context?.projectName === 'string' && context.projectName.trim() ? context.projectName.trim().slice(0, 250) : linkedProject?.name || quote.number;
      const snapshot: ConfirmationSnapshot = { ...parseCustomerDocumentReferences(input)!, schemaVersion: 1, quote: { id: quote.id, number: quote.number, updatedAt: quote.updatedAt.toISOString(), projectName },
        issuer: { name: organization.legalName?.trim() || organization.name, street: organization.street, postalCode: organization.postalCode, city: organization.city, countryCode: organization.countryCode,
          taxNumber: organization.taxNumber, vatId: organization.vatId, iban: organization.iban, bic: organization.bic, phone: organization.phone, email: organization.email, website: organization.website,
          logoUrl: organization.logoUrl, primaryColor: organization.primaryColor, documentFooter: organization.documentFooter },
        customer: { id: quote.customerId, number: quote.customer.number, name: quote.customer.legalName, displayName: quote.customer.displayName, vatId: quote.customer.vatId, taxNumber: quote.customer.taxNumber,
          email: quote.customer.email, phone: quote.customer.phone, address: billing ? address(billing) : { legacyAddress: quote.customer.legacyAddress } },
        deliveryAddress: address(quote.customer.addresses.find(row => row.type === 'DELIVERY')),
        issueDate: input.issueDate, deliveryDate: input.deliveryDate, paymentTerms: input.paymentTerms, deliveryTerms: input.deliveryTerms, currency: quote.currency,
        taxTreatment: input.taxTreatment, taxRate: String(input.taxRate), taxNote: input.taxNote, vatCalculation: GROUPED_VAT_V1,
        subtotalAmount: totals.subtotalAmount, taxAmount: totals.taxAmount, totalAmount: totals.totalAmount,
        lines: quote.items.map((line, index) => ({ ...positionTitleFields(line.metadata), position: index + 1, description: line.description, quantity: line.quantity.toFixed(), unit: line.unit, unitPrice: line.unitPrice.toFixed(), taxRate: String(input.taxRate), netAmount: totals.netAmounts[index] })) };
      snapshot.documentTemplate = await freezeDocumentTemplate(tx, organizationId, 'orderConfirmation', quote.customerId, input.documentTemplate);
      if ('documentAdjustment' in totals && totals.documentAdjustment) snapshot.documentAdjustment = totals.documentAdjustment;
      await lock(tx, `customer-ab-number:${organizationId}:${input.issueDate.slice(0, 4)}`);
      const prefix = `AB-${input.issueDate.slice(0, 4)}-`;
      const numbers = await tx.customerOrderConfirmation.findMany({ where: { organizationId, number: { startsWith: prefix } }, select: { number: true } });
      const next = numbers.reduce((highest, row) => Math.max(highest, Number(row.number.slice(prefix.length)) || 0), 0) + 1;
      const record = await tx.customerOrderConfirmation.create({ data: { organizationId, quoteId: quote.id, customerId: quote.customerId, projectId: linkedProject?.id || null,
        number: `${prefix}${String(next).padStart(5, '0')}`, snapshot: snapshot as unknown as Prisma.InputJsonValue, snapshotHash: chainHash(snapshot), sourceHash: quoteContentHash(quote), idempotencyKey, requestHash, createdBy: req.actorId! }, include });
      return { record, replayed: false };
    }, { timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json({ data: present(result.record), replayed: result.replayed });
  } catch (error) { return fail(res, error); }
});

router.post('/customer-order-confirmations/:id/confirm', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  if (!req.body || Object.keys(req.body).some(key => !['expectedVersion', 'confirmation'].includes(key)) || !Number.isSafeInteger(req.body.expectedVersion) || req.body.expectedVersion < 1 || req.body.confirmation !== 'CONFIRM_CUSTOMER_ORDER_CONFIRMATION') return res.status(400).json({ error: 'order_confirmation_approval_invalid' });
  try {
    const record = await db.$transaction(async tx => {
      await lock(tx, `customer-ab-record:${req.tenantId!}:${req.params.id}`);
      const current = await tx.customerOrderConfirmation.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, include });
      if (!current) throw new ChainError('order_confirmation_not_found', 404);
      assertSnapshot(current);
      if (current.status !== 'DRAFT') return current;
      if (current.version !== req.body.expectedVersion) throw new ChainError('order_confirmation_version_conflict');
      await tx.$queryRaw(Prisma.sql`SELECT id FROM "Quote" WHERE id=${current.quoteId} AND "organizationId"=${req.tenantId!} FOR UPDATE`);
      const quote = await tx.quote.findFirst({ where: { id: current.quoteId, organizationId: req.tenantId! }, include: { items: { orderBy: { position: 'asc' } } } });
      if (!quote || !['APPROVED', 'CONVERTED'].includes(quote.status) || quoteContentHash(quote) !== current.sourceHash) throw new ChainError('quote_changed_before_confirmation');
      return tx.customerOrderConfirmation.update({ where: { id: current.id }, data: { status: 'CONFIRMED', version: { increment: 1 }, confirmedAt: new Date(), confirmedBy: req.actorId! }, include });
    });
    return res.json({ data: present(record) });
  } catch (error) { return fail(res, error); }
});

router.post('/customer-order-confirmations/:id/create-invoice', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  const input = parseChainInvoice(req.body); if (!input) return res.status(400).json({ error: 'order_invoice_input_invalid' });
  const { expectedVersion, ...request } = input; const requestHash = chainHash(request);
  try {
    const result = await db.$transaction(async tx => {
      await lock(tx, `customer-ab-record:${req.tenantId!}:${req.params.id}`);
      const current = await tx.customerOrderConfirmation.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, include });
      if (!current) throw new ChainError('order_confirmation_not_found', 404);
      const snapshot = assertSnapshot(current);
      if (current.invoiceId) { if (current.invoiceRequestHash !== requestHash) throw new ChainError('order_already_invoiced'); return { record: current, replayed: true }; }
      if (current.status !== 'CONFIRMED' || current.version !== input.expectedVersion) throw new ChainError('order_confirmation_not_confirmed');
      if (snapshot.taxTreatment !== input.taxTreatment) throw new ChainError('order_invoice_tax_context_conflict');
      const project = await tx.project.findFirst({ where: { id: input.projectId, organizationId: current.organizationId, quoteId: current.quoteId, customerId: current.customerId } });
      if (!project || project.status === 'CANCELLED' || (current.projectId && current.projectId !== project.id)) throw new ChainError('quote_project_mismatch');
      const customer = await tx.businessPartner.findFirst({ where: { organizationId: current.organizationId, id: current.customerId, status: 'ACTIVE', roles: { has: 'CUSTOMER' } } });
      if (!customer) throw new ChainError('customer_not_active');
      await lock(tx, 'invoice-number-global');
      if (tx.customerOrderBillingInvoice && (await tx.customerOrderBillingInvoice.count({ where: { organizationId: current.organizationId, orderConfirmationId: current.id, invoice: { status: { not: 'CANCELLED' } } } }))) throw new ChainError('order_has_billing_invoices');
      if (await tx.invoice.count({ where: { organizationId: current.organizationId, projectId: project.id, status: { not: 'CANCELLED' } } })) throw new ChainError('project_already_billed_needs_reconciliation');
      const prefix = `INV-${input.issueDate.slice(0, 4)}-`;
      const numbers = await tx.invoice.findMany({ where: { number: { startsWith: prefix } }, select: { number: true } });
      const next = numbers.reduce((highest, row) => Math.max(highest, Number(row.number.slice(prefix.length)) || 0), 0) + 1;
      const invoice = await tx.invoice.create({ data: { organizationId: current.organizationId, projectId: project.id, customerId: current.customerId,
        number: `${prefix}${String(next).padStart(5, '0')}`, issueDate: dateOnly(input.issueDate)!, dueDate: dateOnly(input.dueDate)!, currency: snapshot.currency,
        subtotalAmount: new Prisma.Decimal(snapshot.subtotalAmount), taxAmount: new Prisma.Decimal(snapshot.taxAmount), totalAmount: new Prisma.Decimal(snapshot.totalAmount), taxTreatment: snapshot.taxTreatment,
        taxNote: snapshot.taxTreatment === 'REVERSE_CHARGE_13B' ? REVERSE_CHARGE_INVOICE_NOTE : snapshot.taxNote, taxEvidence: input.taxEvidence, taxConfirmedAt: input.taxTreatment === 'REVERSE_CHARGE_13B' ? new Date() : null,
        taxConfirmedBy: input.taxTreatment === 'REVERSE_CHARGE_13B' ? req.actorId : null,
        issuerSnapshot: snapshot.issuer as Prisma.InputJsonValue, customerSnapshot: confirmationCustomerForInvoice(snapshot) as Prisma.InputJsonValue,
        documentTemplate: await freezeDocumentTemplate(tx, current.organizationId, 'invoice', current.customerId, input.documentTemplate) as unknown as Prisma.InputJsonValue,
        items: { create: snapshot.lines.map(line => ({ description: line.description, quantity: new Prisma.Decimal(line.quantity), unit: line.unit, unitPrice: new Prisma.Decimal(line.unitPrice), taxRate: new Prisma.Decimal(line.taxRate),
          metadata: { ...(line.title ? { positionTitle: line.title } : {}), documentAdjustment: snapshot.documentAdjustment ? { type: snapshot.documentAdjustment.type, mode: snapshot.documentAdjustment.mode, value: snapshot.documentAdjustment.value, reason: snapshot.documentAdjustment.reason } : null, customerOrderConfirmationId: current.id, customerOrderConfirmationNumber: current.number, customerOrderPosition: line.position, projectName: snapshot.quote.projectName } })) } } });
      const record = await tx.customerOrderConfirmation.update({ where: { id: current.id }, data: { status: 'INVOICED', version: { increment: 1 }, invoiceId: invoice.id, projectId: project.id, invoicedAt: new Date(), invoiceRequestHash: requestHash }, include });
      return { record, replayed: false };
    }, { timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json({ data: present(result.record), replayed: result.replayed });
  } catch (error) { return fail(res, error); }
});

const billingInvoiceFields = {
  id: true, number: true, status: true, subtotalAmount: true, taxAmount: true, totalAmount: true, issueDate: true, dueDate: true,
} as const;
const billingInvoiceInclude = { invoice: { select: billingInvoiceFields } } as const;

function presentBillingInvoice(row: Prisma.CustomerOrderBillingInvoiceGetPayload<{ include: typeof billingInvoiceInclude }>) {
  return {
    id: row.id,
    invoiceId: row.invoiceId,
    invoiceNumber: row.invoice.number,
    invoiceStatus: row.invoice.status,
    billingType: row.billingType,
    sequenceNumber: row.sequenceNumber,
    percentage: row.percentage?.toFixed(2) ?? null,
    subtotalAmount: row.invoice.subtotalAmount.toFixed(2),
    taxAmount: row.invoice.taxAmount.toFixed(2),
    totalAmount: row.invoice.totalAmount.toFixed(2),
    deductedAdvanceNet: row.deductedAdvanceNet.toFixed(2),
    deductedAdvanceTax: row.deductedAdvanceTax.toFixed(2),
    deductedAdvanceTotal: row.deductedAdvanceTotal.toFixed(2),
    issueDate: row.invoice.issueDate.toISOString().slice(0, 10),
    dueDate: row.invoice.dueDate.toISOString().slice(0, 10),
    createdAt: row.createdAt,
  };
}

async function loadBillingEntries(tx: Prisma.TransactionClient, organizationId: string, orderConfirmationId: string) {
  const rows = await tx.customerOrderBillingInvoice.findMany({
    where: { organizationId, orderConfirmationId },
    include: { invoice: { select: { ...billingInvoiceFields, currency: true, taxTreatment: true, items: { select: { taxRate: true }, take: 1 } } } },
    orderBy: { sequenceNumber: 'asc' },
  });
  const entries: ExistingOrderBillingInvoice[] = rows.map(row => ({
    id: row.invoice.id,
    number: row.invoice.number,
    status: row.invoice.status,
    billingType: row.billingType,
    currency: row.invoice.currency,
    taxTreatment: row.invoice.taxTreatment as 'STANDARD' | 'REVERSE_CHARGE_13B',
    taxRate: row.invoice.items[0] ? String(row.invoice.items[0].taxRate) : '0.00',
    subtotalAmount: row.invoice.subtotalAmount.toFixed(2),
    taxAmount: row.invoice.taxAmount.toFixed(2),
    totalAmount: row.invoice.totalAmount.toFixed(2),
  }));
  return { rows, entries };
}

router.get('/customer-order-confirmations/:id/billing-progress', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  res.set('Cache-Control', 'private, no-store');
  const date = req.query.serviceCompletedOn;
  if (Object.keys(req.query).some(key => key !== 'serviceCompletedOn') || date !== undefined && (!validInvoiceServiceDate(date) || date > berlinToday())) {
    return res.status(400).json({ error: 'order_billing_service_date_invalid' });
  }
  const serviceCompletedOn = typeof date === 'string' ? date : undefined;
  try {
    const organizationId = req.tenantId!;
    const { current, snapshot, rows, entries, advancePayments, advancePaymentReviewHash, receiptPreview } = await db.$transaction(async tx => {
      const current = await tx.customerOrderConfirmation.findFirst({ where: { id: req.params.id, organizationId }, include });
      if (!current) throw new ChainError('order_confirmation_not_found', 404);
      const snapshot = assertSnapshot(current);
      const billing = await loadBillingEntries(tx, organizationId, current.id);
      const payments = await loadOrderAdvancePayments(tx, organizationId, current.id, false);
      return { current, snapshot, ...billing, advancePayments: payments.map(({ invoiceId, number, state, receivedAmount, paid }) =>
        ({ invoiceId, number, state, receivedAmount, lastPaidOn: paid?.lastPaidOn ?? null })),
        advancePaymentReviewHash: chainHash({ organizationId, orderId: current.id, payments }),
        receiptPreview: serviceCompletedOn ? previewOrderAdvanceReceipts(snapshot, payments, serviceCompletedOn) : undefined };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    if (current.invoice && !entries.some(entry => entry.id === current.invoice!.id)) {
      entries.push({
        id: current.invoice.id,
        number: current.invoice.number,
        status: current.invoice.status,
        billingType: 'FULL',
        currency: snapshot.currency,
        taxTreatment: snapshot.taxTreatment,
        taxRate: snapshot.taxRate,
        subtotalAmount: snapshot.subtotalAmount,
        taxAmount: snapshot.taxAmount,
        totalAmount: snapshot.totalAmount,
      });
    }
    const progress = summarizeOrderBillingProgress(snapshot, entries);
    if (!progress.ok) throw new ChainError((progress as { code: string }).code);
    return res.json({
      data: {
        progress: (progress as { ok: true; value: unknown }).value,
        billingInvoices: rows.map(presentBillingInvoice),
        advancePayments,
        advancePaymentReviewHash,
        ...(receiptPreview ? { receiptPreview } : {}),
      },
    });
  } catch (error) { return fail(res, error); }
});

router.post('/customer-order-confirmations/:id/advance-invoices', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  const input = parseCreateAdvanceInvoice(req.body); if (!input) return res.status(400).json({ error: 'order_advance_invoice_input_invalid' });
  const organizationId = req.tenantId!;
  const { idempotencyKey, expectedVersion, ...request } = input;
  const requestHash = chainHash(request);
  try {
    const result = await db.$transaction(async tx => {
      await lock(tx, `customer-ab-record:${organizationId}:${req.params.id}`);
      const existingByKey = await tx.customerOrderBillingInvoice.findFirst({
        where: { organizationId, idempotencyKey },
        include: billingInvoiceInclude,
      });
      if (existingByKey) {
        if (existingByKey.orderConfirmationId !== req.params.id || existingByKey.billingType !== 'ADVANCE' || existingByKey.requestHash !== requestHash) throw new ChainError('order_billing_idempotency_conflict');
        return { billing: existingByKey, replayed: true };
      }
      const current = await tx.customerOrderConfirmation.findFirst({ where: { id: req.params.id, organizationId }, include });
      if (!current) throw new ChainError('order_confirmation_not_found', 404);
      const snapshot = assertSnapshot(current);
      if (current.invoiceId || current.status !== 'CONFIRMED' || current.version !== expectedVersion) throw new ChainError('order_confirmation_not_confirmed');
      if (snapshot.taxTreatment !== input.taxTreatment) throw new ChainError('order_invoice_tax_context_conflict');
      const project = await tx.project.findFirst({ where: { id: input.projectId, organizationId, quoteId: current.quoteId, customerId: current.customerId } });
      if (!project || project.status === 'CANCELLED' || (current.projectId && current.projectId !== project.id)) throw new ChainError('quote_project_mismatch');
      const customer = await tx.businessPartner.findFirst({ where: { organizationId, id: current.customerId, status: 'ACTIVE', roles: { has: 'CUSTOMER' } } });
      if (!customer) throw new ChainError('customer_not_active');
      const { rows, entries } = await loadBillingEntries(tx, organizationId, current.id);
      const calc = calculateAdvanceOrderInvoice(snapshot, entries, input.mode === 'PERCENTAGE' ? { mode: 'PERCENTAGE', percentage: input.percentage! } : { mode: 'FIXED_NET', netAmount: input.netAmount! });
      if (!calc.ok) throw new ChainError((calc as { code: string }).code);
      const advance = (calc as { ok: true; value: import('@bauplan/common').AdvanceBillingCalculation }).value;
      const sequenceNumber = (rows[rows.length - 1]?.sequenceNumber ?? 0) + 1;
      await lock(tx, 'invoice-number-global');
      const prefix = `INV-${input.issueDate.slice(0, 4)}-`;
      const numbers = await tx.invoice.findMany({ where: { number: { startsWith: prefix } }, select: { number: true } });
      const next = numbers.reduce((highest, row) => Math.max(highest, Number(row.number.slice(prefix.length)) || 0), 0) + 1;
      const description = input.description || `${sequenceNumber}. Abschlagsrechnung zu ${current.number}${advance.percentage ? ` (${advance.percentage} %)` : ''}`;
      const invoice = await tx.invoice.create({
        data: {
          organizationId, projectId: project.id, customerId: current.customerId,
          number: `${prefix}${String(next).padStart(5, '0')}`, issueDate: dateOnly(input.issueDate)!, dueDate: dateOnly(input.dueDate)!,
          currency: snapshot.currency, subtotalAmount: new Prisma.Decimal(advance.subtotalAmount), taxAmount: new Prisma.Decimal(advance.taxAmount), totalAmount: new Prisma.Decimal(advance.totalAmount),
          taxTreatment: snapshot.taxTreatment, taxNote: snapshot.taxTreatment === 'REVERSE_CHARGE_13B' ? REVERSE_CHARGE_INVOICE_NOTE : snapshot.taxNote, taxEvidence: input.taxEvidence,
          taxConfirmedAt: input.taxTreatment === 'REVERSE_CHARGE_13B' ? new Date() : null,
          taxConfirmedBy: input.taxTreatment === 'REVERSE_CHARGE_13B' ? req.actorId : null,
          issuerSnapshot: snapshot.issuer as Prisma.InputJsonValue, customerSnapshot: confirmationCustomerForInvoice(snapshot) as Prisma.InputJsonValue,
          documentTemplate: await freezeDocumentTemplate(tx, organizationId, 'invoice', current.customerId, input.documentTemplate) as unknown as Prisma.InputJsonValue,
          items: {
            create: [{
              description,
              quantity: new Prisma.Decimal('1'),
              unit: 'Pausch.',
              unitPrice: new Prisma.Decimal(advance.subtotalAmount),
              taxRate: new Prisma.Decimal(snapshot.taxRate),
              metadata: {
                positionTitle: `${sequenceNumber}. Abschlagszahlung`,
                orderBillingType: 'ADVANCE',
                orderBillingSequence: sequenceNumber,
                orderBillingPercentage: advance.percentage,
                customerOrderConfirmationId: current.id,
                customerOrderConfirmationNumber: current.number,
                projectName: snapshot.quote.projectName,
              },
            }],
          },
        },
      });
      const billing = await tx.customerOrderBillingInvoice.create({
        data: {
          organizationId, orderConfirmationId: current.id, invoiceId: invoice.id, customerId: current.customerId, projectId: project.id,
          billingType: 'ADVANCE', sequenceNumber, percentage: advance.percentage ? new Prisma.Decimal(advance.percentage) : null,
          idempotencyKey, requestHash, createdBy: req.actorId!,
        },
        include: billingInvoiceInclude,
      });
      return { billing, replayed: false };
    }, { timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json({ data: { ...result.billing, ...presentBillingInvoice(result.billing) }, replayed: result.replayed });
  } catch (error) { return fail(res, error); }
});

router.post('/customer-order-confirmations/:id/final-invoice', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  const input = parseCreateFinalInvoice(req.body); if (!input) return res.status(400).json({ error: 'order_final_invoice_input_invalid' });
  if (input.serviceCompletedOn && input.serviceCompletedOn > berlinToday()) return res.status(400).json({ error: 'order_billing_service_date_invalid' });
  const organizationId = req.tenantId!;
  const { idempotencyKey, expectedVersion, ...request } = input;
  const requestHash = chainHash(request);
  try {
    const result = await db.$transaction(async tx => {
      await lock(tx, `customer-ab-record:${organizationId}:${req.params.id}`);
      const existingByKey = await tx.customerOrderBillingInvoice.findFirst({
        where: { organizationId, idempotencyKey },
        include: billingInvoiceInclude,
      });
      if (existingByKey) {
        if (existingByKey.orderConfirmationId !== req.params.id || existingByKey.billingType !== 'FINAL' || existingByKey.requestHash !== requestHash) throw new ChainError('order_billing_idempotency_conflict');
        const currentRecord = await tx.customerOrderConfirmation.findFirst({ where: { id: req.params.id, organizationId }, include });
        return { record: currentRecord, billing: existingByKey, replayed: true };
      }
      const current = await tx.customerOrderConfirmation.findFirst({ where: { id: req.params.id, organizationId }, include });
      if (!current) throw new ChainError('order_confirmation_not_found', 404);
      const snapshot = assertSnapshot(current);
      if (current.invoiceId || current.status !== 'CONFIRMED' || current.version !== expectedVersion) throw new ChainError('order_confirmation_not_confirmed');
      if (snapshot.taxTreatment !== input.taxTreatment) throw new ChainError('order_invoice_tax_context_conflict');
      const project = await tx.project.findFirst({ where: { id: input.projectId, organizationId, quoteId: current.quoteId, customerId: current.customerId } });
      if (!project || project.status === 'CANCELLED' || (current.projectId && current.projectId !== project.id)) throw new ChainError('quote_project_mismatch');
      const customer = await tx.businessPartner.findFirst({ where: { organizationId, id: current.customerId, status: 'ACTIVE', roles: { has: 'CUSTOMER' } } });
      if (!customer) throw new ChainError('customer_not_active');
      const payments = await loadOrderAdvancePayments(tx, organizationId, current.id, true);
      if (input.sameDayEvidence && input.sameDayReviewHash !== chainHash({ organizationId, orderId: current.id, payments })) throw new ChainError('order_billing_same_day_review_stale');
      if (input.transferAdvanceBalances && input.paymentReviewHash !== chainHash({ organizationId, orderId: current.id, payments })) throw new ChainError('order_billing_same_day_review_stale');
      const paymentBasis = input.transferAdvanceBalances ? receivedFinalAdvancePaymentBasis(payments, input.serviceCompletedOn, input.sameDayEvidence)
        : finalAdvancePaymentBasis(payments, input.serviceCompletedOn, input.sameDayEvidence);
      if (paymentBasis?.advances.some(row => row.lastPaidOn > input.issueDate)) throw new ChainError('order_billing_payment_after_invoice_date');
      const { rows, entries } = await loadBillingEntries(tx, organizationId, current.id);
      const originalProgress = summarizeOrderBillingProgress(snapshot, entries);
      if (!originalProgress.ok) throw new ChainError((originalProgress as { code: string }).code);
      const billingEntries = input.transferAdvanceBalances ? entries.flatMap(entry => {
        if (paymentBasis?.unpaidAdvances?.some(row => row.invoiceId === entry.id)) return [];
        const received = paymentBasis?.advances.find(row => row.invoiceId === entry.id);
        return [received ? { ...entry, subtotalAmount: received.netAmount, taxAmount: received.taxAmount, totalAmount: received.grossAmount } : entry];
      }) : entries;
      const calc = calculateFinalOrderInvoice(snapshot, billingEntries);
      if (!calc.ok) throw new ChainError((calc as { code: string }).code);
      const finalCalc = (calc as { ok: true; value: import('@bauplan/common').FinalBillingCalculation }).value;
      const sequenceNumber = (rows[rows.length - 1]?.sequenceNumber ?? 0) + 1;
      await lock(tx, 'invoice-number-global');
      const prefix = `INV-${input.issueDate.slice(0, 4)}-`;
      const numbers = await tx.invoice.findMany({ where: { number: { startsWith: prefix } }, select: { number: true } });
      const next = numbers.reduce((highest, row) => Math.max(highest, Number(row.number.slice(prefix.length)) || 0), 0) + 1;
      const invoiceItems = snapshot.lines.map(line => ({
        description: line.description,
        quantity: new Prisma.Decimal(line.quantity),
        unit: line.unit,
        unitPrice: new Prisma.Decimal(line.unitPrice),
        taxRate: new Prisma.Decimal(line.taxRate),
        metadata: {
          ...(line.title ? { positionTitle: line.title } : {}),
          documentAdjustment: snapshot.documentAdjustment ? { type: snapshot.documentAdjustment.type, mode: snapshot.documentAdjustment.mode, value: snapshot.documentAdjustment.value, reason: snapshot.documentAdjustment.reason } : null,
          orderBillingType: 'FINAL',
          customerOrderConfirmationId: current.id,
          customerOrderConfirmationNumber: current.number,
          customerOrderPosition: line.position,
          projectName: snapshot.quote.projectName,
        },
      }));
      if (finalCalc.deductedAdvanceCount > 0 || paymentBasis?.unpaidAdvances?.length) {
        if (!paymentBasis || paymentBasis.advances.length !== finalCalc.deductedAdvanceCount) throw new ChainError('order_billing_advance_payment_review');
        invoiceItems.push({
          description: paymentBasis.advances.some(row => row.afterService) ? 'Abzüglich bereits erfasster Zahlungen' : 'Abzüglich vor Leistungsausführung vereinnahmter Abschläge',
          quantity: new Prisma.Decimal('1'),
          unit: 'Pausch.',
          unitPrice: new Prisma.Decimal(`-${finalCalc.deductedAdvanceSubtotalAmount}`),
          taxRate: new Prisma.Decimal(snapshot.taxRate),
          metadata: {
            positionTitle: 'Abzug geleisteter Abschläge',
            orderBillingType: 'FINAL',
            isAdvanceDeduction: true,
            advancePaymentBasis: paymentBasis,
            deductedAdvanceCount: finalCalc.deductedAdvanceCount,
            deductedAdvanceSubtotalAmount: finalCalc.deductedAdvanceSubtotalAmount,
            deductedAdvanceTaxAmount: finalCalc.deductedAdvanceTaxAmount,
            deductedAdvanceTotalAmount: finalCalc.deductedAdvanceTotalAmount,
            customerOrderConfirmationId: current.id,
            customerOrderConfirmationNumber: current.number,
            customerOrderPosition: snapshot.lines.length + 1,
            projectName: snapshot.quote.projectName,
          } as any,
        });
      }
      const invoice = await tx.invoice.create({
        data: {
          organizationId, projectId: project.id, customerId: current.customerId,
          number: `${prefix}${String(next).padStart(5, '0')}`, issueDate: dateOnly(input.issueDate)!, dueDate: dateOnly(input.dueDate)!,
          currency: snapshot.currency, subtotalAmount: new Prisma.Decimal(finalCalc.payableSubtotalAmount), taxAmount: new Prisma.Decimal(finalCalc.payableTaxAmount), totalAmount: new Prisma.Decimal(finalCalc.payableTotalAmount),
          taxTreatment: snapshot.taxTreatment, taxNote: snapshot.taxTreatment === 'REVERSE_CHARGE_13B' ? REVERSE_CHARGE_INVOICE_NOTE : snapshot.taxNote, taxEvidence: input.taxEvidence,
          taxConfirmedAt: input.taxTreatment === 'REVERSE_CHARGE_13B' ? new Date() : null,
          taxConfirmedBy: input.taxTreatment === 'REVERSE_CHARGE_13B' ? req.actorId : null,
          issuerSnapshot: snapshot.issuer as Prisma.InputJsonValue, customerSnapshot: confirmationCustomerForInvoice(snapshot) as Prisma.InputJsonValue,
          documentTemplate: await freezeDocumentTemplate(tx, organizationId, 'invoice', current.customerId, input.documentTemplate) as unknown as Prisma.InputJsonValue,
          items: { create: invoiceItems },
        },
      });
      const billing = await tx.customerOrderBillingInvoice.create({
        data: {
          organizationId, orderConfirmationId: current.id, invoiceId: invoice.id, customerId: current.customerId, projectId: project.id,
          billingType: 'FINAL', sequenceNumber,
          deductedAdvanceNet: new Prisma.Decimal(finalCalc.deductedAdvanceSubtotalAmount),
          deductedAdvanceTax: new Prisma.Decimal(finalCalc.deductedAdvanceTaxAmount),
          deductedAdvanceTotal: new Prisma.Decimal(finalCalc.deductedAdvanceTotalAmount),
          idempotencyKey, requestHash, createdBy: req.actorId!,
        },
        include: billingInvoiceInclude,
      });
      const updated = await tx.customerOrderConfirmation.update({
        where: { id: current.id },
        data: { status: 'INVOICED', version: { increment: 1 }, invoiceId: invoice.id, projectId: project.id, invoicedAt: new Date(), invoiceRequestHash: requestHash },
        include,
      });
      await saveOrderAdvanceTransfers(tx, organizationId, invoice.id, paymentBasis);
      return { record: updated, billing, replayed: false };
    }, { timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json({ data: { ...result.billing, ...presentBillingInvoice(result.billing) }, orderConfirmation: result.record ? present(result.record) : null, replayed: result.replayed });
  } catch (error) { return fail(res, error); }
});

router.get('/customer-order-confirmations/:id/pdf', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  if (!['portrait', 'landscape'].includes(String(req.query.orientation))) return res.status(400).json({ error: 'document_orientation_invalid' });
  if (req.query.paper !== undefined && !['digital', 'letterhead'].includes(String(req.query.paper))) return res.status(400).json({ error: 'document_paper_invalid' });
  try {
    const current = await db.customerOrderConfirmation.findFirst({ where: { organizationId: req.tenantId!, id: req.params.id }, include });
    if (!current) throw new ChainError('order_confirmation_not_found', 404);
    const pdf = await renderCustomerOrderConfirmationPdf(assertSnapshot(current), { number: current.number, status: current.status, version: current.version, orientation: req.query.orientation as 'portrait' | 'landscape', paper: req.query.paper === 'letterhead' ? 'letterhead' : 'digital' });
    return res.type('application/pdf').set('Cache-Control', 'private, no-store').set('Content-Disposition', `attachment; filename="Auftragsbestaetigung-${current.number}.pdf"`).send(pdf);
  } catch (error) { return fail(res, error); }
});
export default router;
