import { Router, Response } from 'express';
import { OrganizationRequest, requireInvoiceRole } from '../middleware/organization';
import { outstandingAmount, partialBookingSelect, PaymentError, paymentLimit, refundBalance, refundBookingSelect } from '../domain/invoicePayments';
import { parseOrganizationProfilePatch } from '../domain/organizationProfile';
import { parseCompanyDetailsUpdate } from '../../../../common/src/companyProfileDetails';
import { updateCompanyProfileDetails } from '../domain/companyProfileDetails';
import { getPrismaClient, InvoiceStatus, Prisma } from '@bauplan/database';
import { selectBillingAddress } from '../domain/businessPartnerAddress';
import { canRetryInvoiceDispatch, hashInvoiceDispatchSnapshot, parseInvoiceDispatchInput, releasedDispatchSnapshot, releasedInvoiceEmailEnabled, buildInvoiceDispatchSnapshot, releasedDispatchSelect } from '../domain/invoiceDispatch';
import { readInvoiceSmtpConfiguration } from '../messaging/invoiceEmailWorker';
import { freezeDocumentTemplate, parseDocumentTemplate, releasedInvoiceFilename, REVERSE_CHARGE_INVOICE_NOTE } from '@bauplan/common';
import { renderInvoicePdf, invoicePdfFilename } from '../domain/invoiceEmail';
import { parseCustomerDocumentReferences } from '../domain/customerDocumentReferences';
import { positionTitleFields } from '@bauplan/common';
import { invoiceDocumentAdjustment } from '../domain/invoiceDocumentAdjustment';
import { storedDocumentAdjustment } from '@bauplan/common';
import { invoiceCreationAttempt, assertInvoiceCreationReplay, InvoiceCreationConflict, parseInvoiceCreationLookup } from '../domain/invoiceCreation';
import { randomUUID } from 'node:crypto';
import { calculateInvoiceV1 } from '@bauplan/common';
import { freezeInvoiceCalculation, savedInvoiceCalculation } from '../domain/invoiceCalculation';
import { invoiceEInvoicePreflight } from '../domain/invoiceEInvoicePreflight';
import { invoiceXmlCalculation, xmlOrderConfirmationInclude } from '../domain/invoiceXmlCalculation';
import { EInvoiceDetailsError, eInvoiceDetailsHash, latestEInvoiceDetails } from '../domain/invoiceEInvoiceDetails';
import { checkedFinalInvoicePdf, currentInvoiceXmlPreview, finalInvoicePaymentInclude } from '../domain/invoiceFinalPaymentOutput';
import { verifyCurrentXmlArtifact, xmlArtifactBytesHash } from '../domain/invoiceXmlArtifact';

const router: Router = Router();
const db = getPrismaClient();
const generateInvoiceNumber = async (transaction: Prisma.TransactionClient, year: number): Promise<string> => {
  const prefix = `INV-${year}-`;
  const existing = await transaction.invoice.findMany({
    where: { number: { startsWith: prefix } },
    select: { number: true },
  });
  const highestSequence = existing.reduce((highest, invoice) => {
    const sequence = Number(invoice.number.slice(prefix.length));
    return Number.isSafeInteger(sequence) && sequence > highest ? sequence : highest;
  }, 0);
  return `${prefix}${String(highestSequence + 1).padStart(5, '0')}`;
};

const parseDateOnly = (value: unknown): Date | null => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? null : parsed;
};

const presentInvoice = (invoice: any) => {
  const { creationIdempotencyKey: _key, creationRequestHash: _hash, calculationSnapshot: _calculation, release, cancellationBooking, ...publicInvoice } = invoice;
  const saved = savedInvoiceCalculation<any>({ ...invoice, items: invoice.items ?? [] });
  const lineItems = saved.items.map((item: any, index: number) => ({
    ...item,
    ...(saved.calculation ? { netAmount: Number(saved.calculation.lines[index].netAmount) } : {}),
    ...positionTitleFields(item.metadata),
    quantity: Number(item.quantity),
    unitPrice: Number(item.unitPrice),
    taxRate: Number(item.taxRate),
  }));
  return {
    ...publicInvoice,
    ...(saved.calculation ? { calculationPolicy: saved.calculation.policy, taxBreakdown: saved.calculation.taxBreakdown } : {}),
    documentAdjustment: invoiceDocumentAdjustment(invoice),
    ...(parseCustomerDocumentReferences(invoice.customerSnapshot ?? {}) ?? {}),
    status: String(invoice.status).toLowerCase(),
    ...(release ? { released:true } : {}),
    ...(cancellationBooking?{refundDueAmount:cancellationBooking.refundDueAmount.toFixed(2),outstandingRefundAmount:refundBalance(cancellationBooking).outstandingAmount}:{}),
    taxTreatment: String(invoice.taxTreatment ?? 'STANDARD').toLowerCase(),
    subtotalAmount: Number(invoice.subtotalAmount),
    taxAmount: Number(invoice.taxAmount),
    totalAmount: Number(invoice.totalAmount),
    customerName: invoice.customer?.displayName ?? invoice.customer?.legalName ?? invoice.customerId,
    customerEmail: release ? invoice.customerSnapshot?.email ?? null : invoice.customer?.email ?? null,
    projectName: invoice.project?.name,
    items: lineItems,
    lineItems,
  };
};

const record = (value: unknown): Record<string, any> | null => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : null;
// List all invoices
router.get('/search-suggestions', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (query.length < 2 || query.length > 100 || /[\x00-\x1f\x7f]/.test(query)) return res.status(400).json({ error: 'search_invalid' });
  const contains = { contains: query.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const };
  try {
    const invoices = await db.invoice.findMany({
      where: { organizationId: req.tenantId!, OR: [{ number: contains }, { customer: { legalName: contains } },
        { customer: { displayName: contains } }, { project: { name: contains } }, { project: { number: contains } }] },
      select: { id: true, number: true, customer: { select: { legalName: true, displayName: true } }, project: { select: { name: true } } },
      orderBy: [{ issueDate: 'desc' }, { id: 'asc' }], take: 6,
    });
    return res.json({ data: invoices.map(invoice => ({ id: invoice.id, number: invoice.number,
      customer: invoice.customer.displayName || invoice.customer.legalName, project: invoice.project.name })) });
  } catch { return res.status(503).json({ error: 'invoice_search_unavailable' }); }
});

router.get('/', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const { status, projectId, customerId } = req.query;
    const organizationId = req.tenantId!;
    const filters: any = { organizationId };

    if (status && Object.values(InvoiceStatus).includes(status as any)) {
      filters.status = status as InvoiceStatus;
    }
    if (projectId) filters.projectId = projectId;
    if (customerId) filters.customerId = customerId;

    const invoices = await db.invoice.findMany({
      where: filters,
      include: {
        project: { select: { id: true, name: true, number: true } },
        customer: { select: { legalName: true, displayName: true, email: true } },
        release: { select:{ invoiceId:true } },
        cancellationBooking:{select:refundBookingSelect},
        items: true
      },
      orderBy: { issueDate: 'desc' }
    });

    res.json({ data: invoices.map(presentInvoice) });
  } catch (error) {
    console.error('Failed to fetch invoices', error);
    res.status(500).json({ error: 'Failed to fetch invoices' });
  }
});

// Read the tenant-owned issuer data used for invoice rendering. Keeping this
// behind the invoice service prevents a browser installation from inventing or
// silently overriding the legal sender of a central invoice.
router.get('/issuer-profile', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const organization = await db.organization.findUnique({
      where: { id: req.tenantId! },
      select: {
        name: true, legalName: true, street: true, postalCode: true, city: true,
        countryCode: true, taxNumber: true, vatId: true, iban: true, bic: true, bankName: true,
        email: true, phone: true, website: true, logoUrl: true, primaryColor: true,
        secondaryColor: true, accentColor: true, documentFooter: true,
        defaultTaxRate: true, defaultPaymentTermsDays: true, defaultDocumentOrientation: true, onboardingCompletedAt: true,
      },
    });
    if (!organization) return res.status(404).json({ error: 'Organization not found' });
    return res.set('Cache-Control', 'private, no-store').json({ data: organization });
  } catch (error) {
    console.error('Failed to fetch invoice issuer profile', error);
    return res.status(500).json({ error: 'Failed to fetch invoice issuer profile' });
  }
});

router.patch('/issuer-profile/details', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  const input = parseCompanyDetailsUpdate(req.body);
  if (!input) return res.status(400).json({ error: 'company_profile_details_invalid' });
  try {
    const organization = await db.$transaction(tx => updateCompanyProfileDetails(tx, req.tenantId!, input));
    return res.set('Cache-Control', 'private, no-store').json({ data: organization });
  } catch (error) {
    return res.status(error instanceof Error && error.message === 'company_profile_details_conflict' ? 409 : 500).json({ error: error instanceof Error && error.message === 'company_profile_details_conflict' ? 'company_profile_details_conflict' : 'company_profile_details_failed' });
  }
});

router.patch('/issuer-profile', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const patch = parseOrganizationProfilePatch(req.body);
    if (!patch) return res.status(400).json({ error: 'organization_profile_invalid' });
    const organization = await db.organization.update({ where: { id: req.tenantId! }, data: patch });
    return res.json({ data: organization });
  } catch (error) {
    console.error('Failed to update organization profile', error);
    return res.status(500).json({ error: 'Failed to update organization profile' });
  }
});

// Read-only reconciliation, not a retry or permission to start a new creation.
// Same commercial read boundary as the invoice PDF; a key is not authorization.
router.get('/creation-attempts/:key', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  res.set('Cache-Control', 'private, no-store');
  const input = parseInvoiceCreationLookup(req.params.key, req.query);
  if (!input) return res.status(400).json({ error: 'invoice_creation_lookup_invalid' });
  try {
    const invoice = await db.invoice.findFirst({ where: { organizationId: req.tenantId!, ...input }, include: {
      items: true, project: { select: { id: true, name: true, number: true } },
      customer: { select: { legalName: true, displayName: true, email: true } },
    } });
    if (!invoice) return res.status(404).json({ error: 'invoice_creation_attempt_not_found' });
    return res.json({ data: presentInvoice(invoice) });
  } catch { return res.status(500).json({ error: 'invoice_creation_lookup_failed' }); }
});

// Get single invoice
router.get('/:id', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const { id } = req.params;
    const organizationId = req.tenantId!;
    const invoice = await db.invoice.findUnique({
      where: { id, organizationId },
      include: {
        project: true,
        customer: { select: { legalName: true, displayName: true, email: true } },
        release: { select:{ invoiceId:true } },
        items: true
      }
    });

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    res.json({ data: presentInvoice(invoice) });
  } catch (error) {
    console.error('Failed to fetch invoice', error);
    res.status(500).json({ error: 'Failed to fetch invoice' });
  }
});

// Create invoice
router.post('/', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const attempt = invoiceCreationAttempt(req.body, req.actorId!);
    if (!attempt) return res.status(400).json({ error: 'invoice_creation_idempotency_key_required' });
    const creationWhere = { organizationId: req.tenantId!, creationIdempotencyKey: attempt.idempotencyKey };
    const creationInclude = { items: true, project: { select: { id: true, name: true, number: true } }, customer: { select: { legalName: true, displayName: true, email: true } } };
    // Resolve committed attempts before consulting mutable master data. A retry
    // must still find its invoice after a customer has since been deactivated.
    const previous = await db.invoice.findFirst({ where: creationWhere, include: creationInclude });
    if (previous) {
      assertInvoiceCreationReplay(previous, attempt.requestHash);
      return res.status(200).set('Cache-Control', 'private, no-store').json({ data: presentInvoice(previous), replayed: true });
    }
    const {
      projectId, customerId, issueDate, dueDate, items, currency = 'EUR',
      taxTreatment = 'STANDARD', taxNote, taxEvidence, reverseChargeConfirmation,
    } = req.body;
    const organizationId = req.tenantId!;

    if (!projectId || !customerId || !issueDate || !dueDate || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'ProjectId, customerId, issueDate, dueDate, and items are required' });
    }
    const parsedIssueDate = parseDateOnly(issueDate);
    if (req.body.documentTemplate !== undefined && !parseDocumentTemplate(req.body.documentTemplate)) return res.status(400).json({ error: 'document_template_invalid' });
    const parsedDueDate = parseDateOnly(dueDate);
    if (!parsedIssueDate || !parsedDueDate || parsedDueDate < parsedIssueDate) {
      return res.status(400).json({ error: 'invoice_dates_invalid' });
    }
    if (currency !== 'EUR') {
      return res.status(400).json({ error: 'invoice_currency_invalid' });
    }
    if (!['STANDARD', 'REVERSE_CHARGE_13B'].includes(taxTreatment)) {
      return res.status(400).json({ error: 'invoice_tax_treatment_invalid' });
    }
    if (items.length > 500 || items.some((item: any) =>
      !item || typeof item.description !== 'string' || !item.description.trim() || item.description.length > 500 ||
      !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0 || Number(item.quantity) > 1_000_000_000 ||
      !Number.isFinite(Number(item.unitPrice)) || Number(item.unitPrice) < 0 || Number(item.unitPrice) > 1_000_000_000_000 ||
      !Number.isFinite(Number(item.taxRate)) || Number(item.taxRate) < 0 || Number(item.taxRate) > 100 ||
      typeof item.unit !== 'string' || !item.unit.trim() || item.unit.length > 30
    )) return res.status(400).json({ error: 'invoice_items_invalid' });
    const calculation = calculateInvoiceV1(items, currency);
    if (!calculation) return res.status(400).json({ error: 'invoice_calculation_invalid' });
    if (taxTreatment === 'REVERSE_CHARGE_13B') {
      if (reverseChargeConfirmation !== 'CONFIRM_REVERSE_CHARGE_13B') {
        return res.status(400).json({ error: 'reverse_charge_confirmation_required' });
      }
      if (typeof taxEvidence !== 'string' || taxEvidence.trim().length < 3 || taxEvidence.trim().length > 500) {
        return res.status(400).json({ error: 'reverse_charge_evidence_required' });
      }
      if (items.some((item: any) => Number(item.taxRate) !== 0)) {
        return res.status(400).json({ error: 'reverse_charge_tax_must_be_zero' });
      }
    } else if (items.some((item: any) => Number(item.taxRate) === 0) &&
      (typeof taxNote !== 'string' || taxNote.trim().length < 3 || taxNote.trim().length > 500)) {
      return res.status(400).json({ error: 'zero_tax_explanation_required' });
    }

    const project = await db.project.findFirst({ where: { id: projectId, organizationId, customerId } });
    if (!project) {
      return res.status(404).json({ error: 'Project not found' });
    }
    const customer = await db.businessPartner.findFirst({
      where: { id: customerId, organizationId, roles: { has: 'CUSTOMER' }, status: 'ACTIVE' },
      select: {
        id: true, number: true, legalName: true, displayName: true, vatId: true,
        taxNumber: true, email: true, phone: true, legacyAddress: true,
        addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] },
      },
    });
    if (!customer) return res.status(409).json({ error: 'customer_not_active' });

    const issuer = await db.organization.findUnique({
      where: { id: organizationId },
      select: {
        name: true, legalName: true, street: true, postalCode: true, city: true,
        countryCode: true, taxNumber: true, vatId: true, iban: true, bic: true,
        email: true, phone: true, website: true, logoUrl: true, primaryColor: true, documentFooter: true,
      },
    });
    if (!issuer) return res.status(409).json({ error: 'invoice_issuer_missing' });
    const issuerMissing = [
      !String(issuer.legalName || issuer.name).trim() && 'name',
      !issuer.street?.trim() && 'street',
      !issuer.postalCode?.trim() && 'postalCode',
      !issuer.city?.trim() && 'city',
      !issuer.countryCode?.trim() && 'countryCode',
      !issuer.taxNumber?.trim() && !issuer.vatId?.trim() && 'taxNumberOrVatId',
    ].filter(Boolean);
    if (issuerMissing.length) {
      return res.status(409).json({ error: 'invoice_issuer_incomplete', missingFields: issuerMissing });
    }
    const customerAddress = selectBillingAddress(customer.addresses);
    if (!customerAddress && !customer.legacyAddress?.trim()) {
      return res.status(409).json({ error: 'invoice_customer_address_missing' });
    }
    const issuerSnapshot = {
      name: issuer.legalName?.trim() || issuer.name.trim(), street: issuer.street,
      postalCode: issuer.postalCode, city: issuer.city, countryCode: issuer.countryCode,
      taxNumber: issuer.taxNumber, vatId: issuer.vatId, iban: issuer.iban, bic: issuer.bic,
      email: issuer.email, phone: issuer.phone, website: issuer.website, logoUrl: issuer.logoUrl, primaryColor: issuer.primaryColor, documentFooter: issuer.documentFooter,
    };
    const customerSnapshot = {
      number: customer.number, name: customer.legalName, displayName: customer.displayName,
      vatId: customer.vatId, taxNumber: customer.taxNumber, email: customer.email, phone: customer.phone,
      address: customerAddress ? {
        street: customerAddress.street, additionalLine: customerAddress.additionalLine,
        postalCode: customerAddress.postalCode, city: customerAddress.city,
        region: customerAddress.region, countryCode: customerAddress.countryCode,
      } : { legacyAddress: customer.legacyAddress },
    };

    const invoiceItems = items.map((item: { description: string; quantity: number; unit: string; unitPrice: number; taxRate: number }) => {
      return {
        id: randomUUID(),
        description: item.description,
        quantity: new Prisma.Decimal(item.quantity),
        unit: item.unit,
        unitPrice: new Prisma.Decimal(item.unitPrice),
        taxRate: new Prisma.Decimal(item.taxRate)
      };
    });

    const calculationSnapshot = freezeInvoiceCalculation(calculation, invoiceItems.map((item: { id: string }) => item.id));

    const result = await db.$transaction(async (transaction) => {
      await transaction.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext('invoice-number-global'))::text AS "lock"`);
      const replay = await transaction.invoice.findFirst({ where: creationWhere, include: creationInclude });
      if (replay) {
        assertInvoiceCreationReplay(replay, attempt.requestHash);
        return { invoice: replay, replayed: true };
      }
      const orderConfirmation = await transaction.customerOrderConfirmation.findFirst({ where: { organizationId,
        OR: [{ projectId }, ...(project.quoteId ? [{ quoteId: project.quoteId }] : [])] }, select: { id: true } });
      if (orderConfirmation) throw new Error('use_customer_order_confirmation_billing');
      if (project.quoteId) {
        const source = await transaction.quote.findFirst({ where: { id: project.quoteId, organizationId }, select: { items: { select: { metadata: true } } } });
        if (source && storedDocumentAdjustment(source.items)) throw new Error('use_customer_order_confirmation_billing');
      }
      const invoice = await transaction.invoice.create({
        data: {
          creationIdempotencyKey: attempt.idempotencyKey,
          creationRequestHash: attempt.requestHash,
          number: await generateInvoiceNumber(transaction, parsedIssueDate.getUTCFullYear()),
          projectId, customerId, issueDate: parsedIssueDate, dueDate: parsedDueDate,
          currency, subtotalAmount: calculation.subtotalAmount, taxAmount: calculation.taxAmount, totalAmount: calculation.totalAmount,
          calculationSnapshot: calculationSnapshot as unknown as Prisma.InputJsonValue,
          taxTreatment,
          taxNote: taxTreatment === 'REVERSE_CHARGE_13B' ? REVERSE_CHARGE_INVOICE_NOTE : taxNote?.trim() || null,
          taxEvidence: taxTreatment === 'REVERSE_CHARGE_13B' ? taxEvidence.trim() : null,
          taxConfirmedAt: taxTreatment === 'REVERSE_CHARGE_13B' ? new Date() : null,
          taxConfirmedBy: taxTreatment === 'REVERSE_CHARGE_13B' ? req.actorId : null,
          issuerSnapshot: issuerSnapshot as Prisma.InputJsonValue,
          documentTemplate: await freezeDocumentTemplate(transaction, organizationId, 'invoice', customerId, req.body.documentTemplate) as unknown as Prisma.InputJsonValue,
          customerSnapshot: customerSnapshot as Prisma.InputJsonValue,
          items: { create: invoiceItems }, organizationId,
        },
        include: {
          items: true,
          project: { select: { id: true, name: true, number: true } },
          customer: { select: { legalName: true, displayName: true, email: true } },
        },
      });
      return { invoice, replayed: false };
    });

    res.status(result.replayed ? 200 : 201).set('Cache-Control', 'private, no-store').json({ data: presentInvoice(result.invoice), replayed: result.replayed });
  } catch (error) {
    if (error instanceof InvoiceCreationConflict) return res.status(409).json({ error: error.message });
    if (error instanceof Error && error.message === 'use_customer_order_confirmation_billing') return res.status(409).json({ error: 'use_customer_order_confirmation_billing' });
    console.error('Failed to create invoice', error);
    res.status(500).json({ error: 'Failed to create invoice' });
  }
});

router.get('/:id/e-invoice-preflight', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  res.set('Cache-Control','private, no-store');
  if (Object.keys(req.query).length) return res.status(400).json({ error:'invoice_einvoice_preflight_input_invalid' });
  try {
    const invoice=await db.invoice.findFirst({ where:{ id:req.params.id,organizationId:req.tenantId! },include:{ items:true,eInvoiceDetails:latestEInvoiceDetails,customerOrderConfirmations:xmlOrderConfirmationInclude } });
    if(!invoice) return res.status(404).json({ error:'invoice_not_found' });
    return res.json({ data:invoiceEInvoicePreflight(invoice) });
  } catch { return res.status(500).json({ error:'invoice_einvoice_preflight_failed' }); }
});

const releaseInclude = {
  items:true, eInvoiceDetails:latestEInvoiceDetails, customerOrderConfirmations:xmlOrderConfirmationInclude,
  project:{select:{name:true}}, dispatches:{select:{id:true},take:1}, payments:{select:{id:true},take:1},
  release:{select:{releasedAt:true,artifactVersion:true,pdfSha256:true,xmlSha256:true,idempotencyKey:true,requestHash:true}},
} as const;
type ReleaseInvoice = Prisma.InvoiceGetPayload<{include:typeof releaseInclude}>;
const releaseEnabled = () => process.env.INVOICE_RELEASE_PILOT_ENABLED === 'true';
const releaseView = (invoice:ReleaseInvoice, release:NonNullable<ReleaseInvoice['release']>) => ({
  state:'RELEASED', invoiceId:invoice.id, invoiceNumber:invoice.number, releasedAt:release.releasedAt.toISOString(),
  artifactVersion:release.artifactVersion, pdfSha256:release.pdfSha256, xmlSha256:release.xmlSha256,
});
async function prepareRelease(tx:Prisma.TransactionClient, invoice:ReleaseInvoice, orientation:'portrait'|'landscape', lock = false) {
  const source=await currentInvoiceXmlPreview(tx,invoice,lock);
  if (!source.ready || !source.fingerprint) return null;
  const artifact=await tx.invoiceXmlArtifact.findFirst({
    where:{organizationId:invoice.organizationId,invoiceId:invoice.id,sourceFingerprint:source.fingerprint},
    orderBy:{version:'desc'},
  });
  if (!artifact) return null;
  const evidence=verifyCurrentXmlArtifact(artifact,source,invoice);
  if (!evidence) return null;
  const verified=invoiceXmlCalculation(invoice);
  const snapshot=buildInvoiceDispatchSnapshot(invoice,orientation,verified);
  if (!snapshot || !verified.calculation || !source.xml) return null;
  const approvalHash=eInvoiceDetailsHash({
    policy:'XML_AND_DIGITAL_PDF_V1', fingerprint:source.fingerprint, artifactId:artifact.id,
    artifactManifestHash:artifact.manifestHash, snapshot:{...snapshot,capturedAt:invoice.issueDate.toISOString()},
  });
  return {
    approvalHash, snapshot, artifactVersion:evidence.version, warnings:evidence.warnings,
    xmlSha256:xmlArtifactBytesHash(Buffer.from(source.xml,'utf8')),
    amount:verified.calculation.totalAmount,
  };
}

router.get('/:id/release', requireInvoiceRole('ADMIN','MANAGER'), async (req:OrganizationRequest,res) => {
  res.set('Cache-Control','private, no-store');
  const orientation=req.query.orientation??'portrait';
  if (Object.keys(req.query).some(key=>key!=='orientation') || (orientation!=='portrait'&&orientation!=='landscape')) {
    return res.status(400).json({error:'invoice_release_input_invalid'});
  }
  try {
    const data=await db.$transaction(async tx => {
      const invoice=await tx.invoice.findFirst({where:{id:req.params.id,organizationId:req.tenantId!},include:releaseInclude});
      if (!invoice) return null;
      if (invoice.release) return releaseView(invoice,invoice.release);
      const base={invoiceId:invoice.id,invoiceNumber:invoice.number};
      if (!releaseEnabled() || req.actorRole!=='ADMIN') return {...base,state:'UNAVAILABLE'};
      const ready=await prepareRelease(tx,invoice,orientation);
      if (!ready) return {...base,state:'BLOCKED'};
      return {
        ...base,state:'READY',approvalHash:ready.approvalHash,artifactVersion:ready.artifactVersion,
        warnings:ready.warnings,amount:ready.amount,customer:ready.snapshot.customer.name,
        taxTreatment:ready.snapshot.invoice.taxTreatment, orientation,
      };
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
    return data ? res.json({data}) : res.status(404).json({error:'invoice_not_found'});
  } catch { return res.status(503).json({error:'invoice_release_unavailable'}); }
});

router.post('/:id/release', requireInvoiceRole('ADMIN'), async (req:OrganizationRequest,res) => {
  res.set('Cache-Control','private, no-store');
  const body=req.body;
  if (Object.keys(req.query).length || !record(body) || Object.keys(body).some(key=>!['approvalHash','idempotencyKey','confirmation','orientation'].includes(key))
    || (body.orientation!=='portrait'&&body.orientation!=='landscape')
    || body.confirmation!=='RELEASE_CHECKED_INVOICE' || typeof body.approvalHash!=='string' || !/^[a-f0-9]{64}$/.test(body.approvalHash)
    || typeof body.idempotencyKey!=='string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(body.idempotencyKey)) {
    return res.status(400).json({error:'invoice_release_input_invalid'});
  }
  const organizationId=req.tenantId!, invoiceId=req.params.id, releasedBy=req.actorId!;
  const {approvalHash,idempotencyKey,orientation}=body as {approvalHash:string;idempotencyKey:string;orientation:'portrait'|'landscape'};
  const requestHash=eInvoiceDetailsHash({invoiceId,releasedBy,approvalHash,orientation});
  try {
    const result=await db.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${invoiceId} AND "organizationId"=${organizationId} FOR UPDATE`);
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "CustomerOrderConfirmation" WHERE "invoiceId"=${invoiceId} AND "organizationId"=${organizationId} ORDER BY "id" FOR UPDATE`);
      const invoice=await tx.invoice.findFirst({where:{id:invoiceId,organizationId},include:releaseInclude});
      if (!invoice) throw new EInvoiceDetailsError('invoice_not_found',404);
      if (invoice.release) {
        if (invoice.release.idempotencyKey!==idempotencyKey || invoice.release.requestHash!==requestHash) throw new EInvoiceDetailsError('invoice_release_already_exists');
        return {data:releaseView(invoice,invoice.release),replayed:true};
      }
      if (!releaseEnabled()) throw new EInvoiceDetailsError('invoice_release_disabled',403);
      const ready=await prepareRelease(tx,invoice,orientation,true);
      if (!ready || ready.approvalHash!==approvalHash) throw new EInvoiceDetailsError('invoice_release_stale');
      const pdf=await renderInvoicePdf(ready.snapshot);
      const release=await tx.invoiceRelease.create({data:{
        organizationId,invoiceId,artifactVersion:ready.artifactVersion,approvalHash,idempotencyKey,requestHash,
        xmlSha256:ready.xmlSha256,pdfSha256:xmlArtifactBytesHash(pdf),pdf,releasedBy,
      }});
      await tx.invoice.update({where:{id:invoiceId,organizationId},data:{status:'RELEASED'}});
      return {data:releaseView(invoice,release),replayed:false};
    },{timeout:15000});
    return res.status(result.replayed?200:201).json(result);
  } catch (error) {
    if (error instanceof EInvoiceDetailsError) return res.status(error.status).json({error:error.message});
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002') return res.status(409).json({error:'invoice_release_key_conflict'});
    return res.status(503).json({error:'invoice_release_unavailable'});
  }
});

router.get('/:id/release/:format', requireInvoiceRole('ADMIN','MANAGER'), async (req:OrganizationRequest,res) => {
  res.set('Cache-Control','private, no-store').set('X-Content-Type-Options','nosniff');
  const pdf=req.params.format==='pdf';
  if ((!pdf && req.params.format!=='xml') || Object.keys(req.query).length) return res.status(400).json({error:'invoice_release_input_invalid'});
  try {
    const release=await db.invoiceRelease.findUnique({
      where:{organizationId_invoiceId:{organizationId:req.tenantId!,invoiceId:req.params.id}},
      select:{invoice:{select:{number:true}},pdfSha256:true,xmlSha256:true,
        pdf,artifact:pdf?false:{select:{document:true}}},
    });
    if (!release) return res.status(404).json({error:'invoice_release_not_found'});
    const bytes=pdf?release.pdf:release.artifact?.document;
    if (!bytes || xmlArtifactBytesHash(bytes)!==(pdf?release.pdfSha256:release.xmlSha256)) {
      return res.status(409).json({error:'invoice_release_file_corrupt'});
    }
    return res.type(pdf?'application/pdf':'application/xml')
      .set('Content-Disposition',`attachment; filename="${releasedInvoiceFilename(release.invoice.number, pdf ? 'pdf' : 'xml')}"`).send(bytes);
  } catch { return res.status(503).json({error:'invoice_release_unavailable'}); }
});

router.get('/:id/pdf', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  if (!['portrait', 'landscape'].includes(String(req.query.orientation)) || (req.query.paper !== undefined && !['digital', 'letterhead'].includes(String(req.query.paper)))) return res.status(400).json({ error: 'invoice_pdf_input_invalid' });
  try {
    const invoice = await db.invoice.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, include: { ...finalInvoicePaymentInclude, project: true, release:{select:{invoiceId:true}} } });
    if (!invoice) return res.status(404).json({ error: 'invoice_not_found' });
    if (invoice.release) return res.status(409).json({ error: 'invoice_use_released_document' });
    const { verified, issue } = await checkedFinalInvoicePdf(db, invoice);
    if (issue) throw new EInvoiceDetailsError(issue.code);
    const snapshot = buildInvoiceDispatchSnapshot(invoice, req.query.orientation as 'portrait' | 'landscape', verified);
    if (!snapshot) return res.status(409).json({ error: 'invoice_snapshot_incomplete' });
    const pdf = await renderInvoicePdf(snapshot, req.query.paper === 'letterhead' ? 'letterhead' : 'digital');
    return res.type('application/pdf').set('Cache-Control', 'private, no-store').set('Content-Disposition', `attachment; filename="${invoicePdfFilename(snapshot)}"`).send(pdf);
  } catch(error) {
    if(error instanceof EInvoiceDetailsError)return res.status(error.status).json({error:error.message});
    return res.status(500).json({ error: 'invoice_pdf_failed' });
  }
});

router.get('/:id/release-email', requireInvoiceRole('ADMIN','MANAGER'), async (req:OrganizationRequest,res) => {
  res.set('Cache-Control','private, no-store');
  if (Object.keys(req.query).length) return res.status(400).json({error:'invoice_email_dispatch_input_invalid'});
  try {
    const release=await db.invoiceRelease.findUnique({
      where:{organizationId_invoiceId:{organizationId:req.tenantId!,invoiceId:req.params.id}},
      select:{invoiceId:true,dispatch:{select:releasedDispatchSelect}},
    });
    if (!release) return res.status(404).json({error:'invoice_release_not_found'});
    return res.json({data:{...release,available:releasedInvoiceEmailEnabled()&&Boolean(readInvoiceSmtpConfiguration())}});
  } catch { return res.status(503).json({error:'invoice_released_email_unavailable'}); }
});

router.post('/:id/email-dispatches', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  res.set('Cache-Control','private, no-store');
  try {
    const organizationId = req.tenantId!; const input = parseInvoiceDispatchInput(req.body);
    if (!input || Object.keys(req.query).length) return res.status(400).json({ error: 'invoice_email_dispatch_input_invalid' });
    if (input.released) {
      const invoiceId=req.params.id;
      const result=await db.$transaction(async tx=>{
        await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${invoiceId} AND "organizationId"=${organizationId} FOR UPDATE`);
        const invoice=await tx.invoice.findFirst({where:{id:invoiceId,organizationId},include:finalInvoicePaymentInclude});
        if (!invoice) throw new EInvoiceDetailsError('invoice_not_found',404);
        const existing=await tx.invoiceDispatch.findUnique({
          where:{organizationId_releaseInvoiceId:{organizationId,releaseInvoiceId:invoiceId}},
          select:{...releasedDispatchSelect,idempotencyKey:true,subject:true,note:true},
        });
        if (existing) {
          if (existing.idempotencyKey!==input.idempotencyKey || existing.recipient!==input.recipient
            || existing.subject!==(input.subject??null) || existing.note!==(input.note??null)) {
            throw new EInvoiceDetailsError('invoice_released_email_already_exists');
          }
          const {idempotencyKey:_key,subject:_subject,note:_note,...data}=existing;
          return {data,replayed:true};
        }
        if (invoice.status!=='RELEASED') throw new EInvoiceDetailsError('invoice_release_required');
        if (!releasedInvoiceEmailEnabled() || !readInvoiceSmtpConfiguration()) throw new EInvoiceDetailsError('invoice_released_email_unavailable',503);
        const { issue } = await checkedFinalInvoicePdf(tx, invoice, true);
        if (issue) throw new EInvoiceDetailsError(issue.code);
        const release=await tx.invoiceRelease.findUnique({
          where:{organizationId_invoiceId:{organizationId,invoiceId}},
          select:{pdfSha256:true,xmlSha256:true,pdf:true,artifact:{select:{document:true}}},
        });
        if (!release) throw new EInvoiceDetailsError('invoice_release_required');
        let snapshot;
        try { snapshot=releasedDispatchSnapshot(invoice,release,input); }
        catch { throw new EInvoiceDetailsError('invoice_release_file_corrupt'); }
        const data=await tx.invoiceDispatch.create({
          data:{organizationId,invoiceId,releaseInvoiceId:invoiceId,recipient:input.recipient,subject:input.subject??null,note:input.note??null,
            snapshot,snapshotHash:hashInvoiceDispatchSnapshot(snapshot),idempotencyKey:input.idempotencyKey,sentBy:req.actorId!},
          select:releasedDispatchSelect,
        });
        return {data,replayed:false};
      });
      return res.status(result.replayed?200:202).json(result);
    }
    const replay = await db.invoiceDispatch.findFirst({ where: { organizationId, idempotencyKey: input.idempotencyKey } });
    if (replay) return replay.invoiceId === req.params.id && !replay.releaseInvoiceId && !replay.cancellationInvoiceId && !replay.partialCancellationInvoiceId ? res.status(200).json({ data: replay, replayed: true }) : res.status(409).json({ error: 'invoice_email_idempotency_conflict' });
    if (!readInvoiceSmtpConfiguration()) return res.status(503).json({ error: 'invoice_email_delivery_not_configured' });
    try {
      const dispatch = await db.$transaction(async tx => {
        await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${req.params.id} AND "organizationId"=${organizationId} FOR UPDATE`);
        const invoice = await tx.invoice.findFirst({ where: { id:req.params.id,organizationId },include:{ ...finalInvoicePaymentInclude,project:{select:{name:true}},organization:{select:{defaultDocumentOrientation:true}},release:{select:{invoiceId:true}} } });
        if (!invoice) throw new EInvoiceDetailsError('invoice_not_found',404);
        if (invoice.status === 'CANCELLED' || invoice.release) throw new EInvoiceDetailsError('invoice_not_dispatchable');
        const { verified, issue } = await checkedFinalInvoicePdf(tx, invoice, true);
        if (issue) throw new EInvoiceDetailsError(issue.code);
        const snapshot = buildInvoiceDispatchSnapshot(invoice,input.orientation,verified);
        if (!snapshot) throw new EInvoiceDetailsError('invoice_snapshot_incomplete');
        return tx.invoiceDispatch.create({ data: { organizationId, invoiceId:invoice.id,recipient:input.recipient,subject:input.subject??null,note:input.note??null,snapshot:snapshot as unknown as Prisma.InputJsonValue,snapshotHash:hashInvoiceDispatchSnapshot(snapshot),idempotencyKey:input.idempotencyKey,status:'QUEUED',sentBy:req.actorId! } });
      });
      return res.status(202).json({ data: dispatch, replayed: false });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
      const dispatch = await db.invoiceDispatch.findFirst({ where: { organizationId, idempotencyKey: input.idempotencyKey } });
      if (!dispatch || dispatch.invoiceId !== req.params.id || dispatch.releaseInvoiceId || dispatch.cancellationInvoiceId || dispatch.partialCancellationInvoiceId) return res.status(409).json({ error: 'invoice_email_idempotency_conflict' });
      return res.status(200).json({ data: dispatch, replayed: true });
    }
  } catch (error) {
    if (error instanceof EInvoiceDetailsError) return res.status(error.status).json({error:error.message});
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code==='P2002') return res.status(409).json({error:'invoice_email_idempotency_conflict'});
    console.error('Failed to queue invoice email', error);
    return res.status(500).json({ error: 'Failed to queue invoice email' });
  }
});

router.get('/:id/email-dispatches', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  const invoice = await db.invoice.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, select: { id: true } });
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });
  const dispatches = await db.invoiceDispatch.findMany({ where: { invoiceId: invoice.id, organizationId: req.tenantId!, cancellationInvoiceId:null, partialCancellationInvoiceId:null }, orderBy: { createdAt: 'desc' }, take: 50, select: { id: true, invoiceId: true, recipient: true, status: true, attempts: true, maxAttempts: true, sentAt: true, lastError: true, providerMessageId: true, createdAt: true, updatedAt: true } });
  return res.json({ data: dispatches });
});

router.get('/:id/email-dispatches/:dispatchId', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  const dispatch = await db.invoiceDispatch.findFirst({ where: { id: req.params.dispatchId, invoiceId: req.params.id, organizationId: req.tenantId!, cancellationInvoiceId:null, partialCancellationInvoiceId:null }, select: { id: true, invoiceId: true, recipient: true, status: true, attempts: true, maxAttempts: true, sentAt: true, lastError: true, providerMessageId: true, createdAt: true, updatedAt: true } });
  return dispatch ? res.json({ data: dispatch }) : res.status(404).json({ error: 'invoice_dispatch_not_found' });
});

router.post('/:id/email-dispatches/:dispatchId/retry', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const organizationId = req.tenantId!; const idempotencyKey = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    if (req.body?.confirmation !== 'RETRY_INVOICE_EMAIL' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(idempotencyKey) || Object.keys(req.body ?? {}).some((key) => !['confirmation', 'idempotencyKey'].includes(key))) return res.status(400).json({ error: 'invoice_email_retry_input_invalid' });
    const replay = await db.invoiceDispatch.findFirst({ where: { organizationId, idempotencyKey } });
    if (replay) return replay.invoiceId === req.params.id && !replay.releaseInvoiceId && !replay.cancellationInvoiceId && !replay.partialCancellationInvoiceId ? res.status(200).json({ data: replay, replayed: true }) : res.status(409).json({ error: 'invoice_email_idempotency_conflict' });
    if (!readInvoiceSmtpConfiguration()) return res.status(503).json({ error: 'invoice_email_delivery_not_configured' });
    const original = await db.invoiceDispatch.findFirst({ where: { id: req.params.dispatchId, invoiceId: req.params.id, organizationId } });
    if (!original) return res.status(404).json({ error: 'invoice_dispatch_not_found' });
    if (original.releaseInvoiceId || original.cancellationInvoiceId || original.partialCancellationInvoiceId || !canRetryInvoiceDispatch(original.status, original.attempts, original.maxAttempts)) return res.status(409).json({ error: 'invoice_dispatch_not_retryable' });
    const dispatch = await db.invoiceDispatch.create({ data: { organizationId, invoiceId: original.invoiceId, recipient: original.recipient, subject: original.subject, note: original.note, snapshot: original.snapshot as Prisma.InputJsonValue, snapshotHash: original.snapshotHash, idempotencyKey, status: 'QUEUED', sentBy: req.actorId! } });
    return res.status(202).json({ data: dispatch, replayed: false, restartedFrom: original.id });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({ error: 'invoice_dispatch_retry_conflict' });
    console.error('Failed to retry invoice email', error); return res.status(500).json({ error: 'Failed to retry invoice email' });
  }
});

router.post('/:id/send', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => res.status(410).json({ error: 'unsafe_send_endpoint_removed', replacement: `/invoices/${req.params.id}/email-dispatches` }));

// Update invoice status
router.patch('/:id/status', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const { id } = req.params;
    const organizationId = req.tenantId!;
    const { status } = req.body;

    if (!Object.values(InvoiceStatus).includes(status as any) || status === InvoiceStatus.SENT || status === InvoiceStatus.RELEASED) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const invoice = await db.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id" = ${id} AND "organizationId" = ${organizationId} FOR UPDATE`);
      const current = await tx.invoice.findFirst({ where: { id, organizationId }, include: { payments: { take: paymentLimit + 1 },release:{select:{invoiceId:true}},partialCancellationBooking:{select:partialBookingSelect} } });
      if (!current) throw new PaymentError('invoice_not_found', 404);
      if (current.release && (current.status==='RELEASED' || current.status==='CANCELLED' || ['DRAFT','CANCELLED'].includes(status))) throw new PaymentError('invoice_release_status_locked');
      const balance = outstandingAmount(current);
      // A status toggle must not invent a payment or hide a recorded receipt.
      if (status === 'PAID' && current.status !== 'PAID') throw new PaymentError('invoice_payment_required');
      if (current.payments.length && (['DRAFT', 'CANCELLED'].includes(status) || (balance.eq(0) && status !== 'PAID'))) throw new PaymentError('invoice_payment_status_locked');
      if (current.status === 'PAID' && !current.payments.length && status !== 'PAID') throw new PaymentError('invoice_legacy_paid_status_locked');
      return tx.invoice.update({ where: { id, organizationId }, data: { status: status as InvoiceStatus }, include: { items: true } });
    });

    res.json({ data: presentInvoice(invoice) });
  } catch (error) {
    const err = error as { code?: string };
    if (error instanceof PaymentError) return res.status(error.status).json({ error: error.code });
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    console.error('Failed to update invoice', error);
    res.status(500).json({ error: 'Failed to update invoice' });
  }
});

// Get invoice summary
router.get('/:id/summary', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const { id } = req.params;
    const organizationId = req.tenantId!;
    const invoice = await db.invoice.findUnique({
      where: { id, organizationId },
      include: { items: true }
    });

    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }

    res.json({
      data: {
        invoiceNumber: invoice.number,
        projectId: invoice.projectId,
        customerId: invoice.customerId,
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        status: invoice.status,
        itemCount: invoice.items.length,
        subtotal: invoice.subtotalAmount,
        tax: invoice.taxAmount,
        total: invoice.totalAmount,
        currency: invoice.currency
      }
    });
  } catch (error) {
    console.error('Failed to fetch invoice summary', error);
    res.status(500).json({ error: 'Failed to fetch invoice summary' });
  }
});

export default router;
