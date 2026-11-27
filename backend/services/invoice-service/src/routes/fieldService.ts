import { Router, Response } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { OrganizationRequest, requireInvoiceRole } from '../middleware/organization';
import { createHash } from 'node:crypto';
import { freezeDocumentTemplate, readCompanyLetterhead, parsePositionTitle, positionTitleFields, POSITION_DESCRIPTION_MAX, REVERSE_CHARGE_INVOICE_NOTE } from '@bauplan/common';
import { renderWorkSheetPdf, workSheetPdfFilename } from '../domain/workSheetPdf';
import { selectBillingAddress } from '../domain/businessPartnerAddress';
import { validCatalogAmount, validCatalogCosts } from '../domain/positionTemplateCosts';

const router: Router = Router();
const db = getPrismaClient();
const TYPES = new Set(['LABOR', 'MATERIAL', 'TRAVEL', 'FLAT_RATE', 'REPAIR', 'OTHER']);

const parseDateOnly = (value: unknown): Date | null => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
};

const validText = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;
const optionalText = (value: unknown, max: number) => value == null || (typeof value === 'string' && value.trim().length <= max);
const validNumber = (value: unknown, min: number, max: number) => Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max;
export const presentTemplate = (template: any, includePrices = false) => {
  const { unitPrice, taxRate, costPrice, costNote, positionTitle, ...safeTemplate } = template;
  return {
    ...safeTemplate,
    ...positionTitleFields({ positionTitle }),
    type: String(template.type).toLowerCase(),
    canManagePricing: includePrices,
    ...(includePrices ? { unitPrice: Number(unitPrice), taxRate: Number(taxRate), costPrice: costPrice == null ? null : Number(costPrice), costNote: costNote ?? null } : {}),
  };
};

export const presentWorkSheet = (workSheet: any, includePrices = false) => {
  const { customerSignature, ...safeWorkSheet } = workSheet;
  const lines = (workSheet.lines ?? []).map((line: any) => ({
    ...Object.fromEntries(Object.entries(line).filter(([key]) => includePrices || !['unitPrice', 'taxRate'].includes(key))),
    ...positionTitleFields(line.metadata),
    type: String(line.type).toLowerCase(),
    quantity: Number(line.quantity),
    ...(includePrices ? { unitPrice: Number(line.unitPrice), taxRate: Number(line.taxRate), netAmount: Number(line.quantity) * Number(line.unitPrice) } : {}),
  }));
  return {
    ...safeWorkSheet,
    hasCustomerSignature: Boolean(customerSignature),
    status: String(workSheet.status).toLowerCase(),
    customerName: workSheet.customer?.displayName ?? workSheet.customer?.legalName ?? workSheet.customerId,
    projectName: workSheet.project?.name ?? workSheet.projectId,
    canManagePricing: includePrices,
    lines,
    ...(includePrices ? { netAmount: lines.reduce((sum: number, line: any) => sum + line.netAmount, 0) } : {}),
  };
};

const parseSignature = (value: unknown) => {
  if (typeof value !== 'string') return null;
  const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) return null;
  const content = Buffer.from(match[1], 'base64');
  if (content.length < 100 || content.length > 512_000 || content.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null;
  return { content, sha256: createHash('sha256').update(content).digest('hex') };
};

const workSheetInclude = {
  lines: { orderBy: { position: 'asc' as const } },
  customer: { select: { legalName: true, displayName: true } },
  project: { select: { id: true, name: true, number: true } },
  invoice: { select: { id: true, number: true } },
};

router.get('/position-templates', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const templates = await db.commercialPositionTemplate.findMany({
      where: { organizationId: req.tenantId!, ...(req.query.includeInactive === 'true' ? {} : { active: true }) },
      orderBy: [{ type: 'asc' }, { code: 'asc' }],
    });
    return res.json({ data: templates.map((template) => presentTemplate(template, req.actorRole !== 'USER')) });
  } catch (error) {
    console.error('Failed to list position templates', error);
    return res.status(500).json({ error: 'position_template_list_failed' });
  }
});

router.post('/position-templates', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const { code, name, title, description, type, category, unit, unitPrice, taxRate = 19, costPrice, costNote } = req.body;
    const positionTitle = parsePositionTitle(title);
    const normalizedType = String(type ?? '').toUpperCase();
    if (!validText(code, 40) || !validText(name, 120) || positionTitle === null || !validText(description, POSITION_DESCRIPTION_MAX) || !TYPES.has(normalizedType) ||
      !optionalText(category, 80) || !validText(unit, 30) || !validCatalogAmount(unitPrice) || !validCatalogAmount(taxRate, 100, 2) || !validCatalogCosts(costPrice, costNote)) {
      return res.status(400).json({ error: 'position_template_invalid' });
    }
    const template = await db.commercialPositionTemplate.create({ data: {
      organizationId: req.tenantId!, code: code.trim().toUpperCase(), name: name.trim(), description: description.trim(),
      positionTitle: positionTitle ?? null,
      type: normalizedType as any, category: category?.trim() || null, unit: unit.trim(),
      unitPrice: new Prisma.Decimal(unitPrice), taxRate: new Prisma.Decimal(taxRate), createdBy: req.actorId, updatedBy: req.actorId,
      costPrice: costPrice == null ? null : new Prisma.Decimal(costPrice), costNote: costNote?.trim() || null,
    }});
    return res.status(201).json({ data: presentTemplate(template, true) });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2002') return res.status(409).json({ error: 'position_template_code_exists' });
    console.error('Failed to create position template', error);
    return res.status(500).json({ error: 'position_template_create_failed' });
  }
});

router.patch('/position-templates/:id', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const current = await db.commercialPositionTemplate.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! } });
    if (!current) return res.status(404).json({ error: 'position_template_not_found' });
    const { name, title, description, type, category, unit, unitPrice, taxRate, active, expectedVersion, costPrice, costNote } = req.body;
    const positionTitle = parsePositionTitle(title);
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) return res.status(400).json({ error: 'position_template_invalid' });
    if (Number(expectedVersion) !== current.version) return res.status(409).json({ error: 'position_template_version_conflict', currentVersion: current.version });
    const normalizedType = type == null ? current.type : String(type).toUpperCase();
    if ((name != null && !validText(name, 120)) || positionTitle === null || (description !== undefined && !validText(description, POSITION_DESCRIPTION_MAX)) || !TYPES.has(normalizedType) ||
      !optionalText(category, 80) || (unit != null && !validText(unit, 30)) || (unitPrice !== undefined && !validCatalogAmount(unitPrice)) ||
      (taxRate !== undefined && !validCatalogAmount(taxRate, 100, 2)) || !validCatalogCosts(costPrice, costNote) || (active !== undefined && typeof active !== 'boolean')) return res.status(400).json({ error: 'position_template_invalid' });
    const result = await db.commercialPositionTemplate.updateMany({
      where: { id: current.id, organizationId: req.tenantId!, version: current.version },
      data: { name: name?.trim(), description: description?.trim(), type: normalizedType as any, category: category === undefined ? undefined : category?.trim() || null,
        positionTitle: title === undefined ? undefined : positionTitle ?? null,
        unit: unit?.trim(), unitPrice: unitPrice == null ? undefined : new Prisma.Decimal(unitPrice), taxRate: taxRate == null ? undefined : new Prisma.Decimal(taxRate),
        costPrice: costPrice === undefined ? undefined : costPrice === null ? null : new Prisma.Decimal(costPrice),
        costNote: costNote === undefined ? undefined : costNote?.trim() || null,
        active, version: { increment: 1 }, updatedBy: req.actorId },
    });
    if (result.count !== 1) return res.status(409).json({ error: 'position_template_version_conflict' });
    const updated = await db.commercialPositionTemplate.findUnique({ where: { id: current.id } });
    return res.json({ data: presentTemplate(updated, true) });
  } catch (error) {
    console.error('Failed to update position template', error);
    return res.status(500).json({ error: 'position_template_update_failed' });
  }
});

router.get('/work-sheets', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const where: any = { organizationId: req.tenantId! };
    if (typeof req.query.projectId === 'string') where.projectId = req.query.projectId;
    if (typeof req.query.status === 'string') where.status = req.query.status.toUpperCase();
    const workSheets = await db.workSheet.findMany({ where, include: workSheetInclude, orderBy: [{ workDate: 'desc' }, { createdAt: 'desc' }] });
    return res.json({ data: workSheets.map((workSheet) => presentWorkSheet(workSheet, req.actorRole !== 'USER')) });
  } catch (error) {
    console.error('Failed to list work sheets', error);
    return res.status(500).json({ error: 'work_sheet_list_failed' });
  }
});

router.post('/work-sheets', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const { projectId, workDate, technicianName, serviceLocation, customerContact, workDescription, notes, lines } = req.body;
    const parsedWorkDate = parseDateOnly(workDate);
    if (!validText(projectId, 128) || !parsedWorkDate || !validText(technicianName, 120) || !optionalText(serviceLocation, 250) ||
      !optionalText(customerContact, 120) || !optionalText(workDescription, 1000) || !optionalText(notes, 1000) || !Array.isArray(lines) || !lines.length || lines.length > 200 ||
      lines.some((line: any) => !line || !TYPES.has(String(line.type ?? '').toUpperCase()) || !validText(line.description, POSITION_DESCRIPTION_MAX) || parsePositionTitle(line.title) === null ||
        !validNumber(line.quantity, 0.001, 1_000_000_000) || !validText(line.unit, 30))) {
      return res.status(400).json({ error: 'work_sheet_invalid' });
    }
    const project = await db.project.findFirst({ where: { id: projectId, organizationId: req.tenantId! }, select: { id: true, customerId: true } });
    if (!project) return res.status(404).json({ error: 'project_not_found' });
    const referencedTemplateIds = [...new Set(lines.map((line: any) => line.positionTemplateId).filter(Boolean))] as string[];
    const referencedTemplates = referencedTemplateIds.length ? await db.commercialPositionTemplate.findMany({
        where: { id: { in: referencedTemplateIds }, organizationId: req.tenantId!, active: true },
      }) : [];
    if (referencedTemplates.length !== referencedTemplateIds.length) return res.status(409).json({ error: 'position_template_not_available' });
    const templateById = new Map(referencedTemplates.map((template) => [template.id, template]));
    const workSheet = await db.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`work-sheet-${req.tenantId!}-${parsedWorkDate.getUTCFullYear()}`}))::text AS "lock"`);
      const prefix = `AZ-${parsedWorkDate.getUTCFullYear()}-`;
      const existing = await tx.workSheet.findMany({ where: { organizationId: req.tenantId!, number: { startsWith: prefix } }, select: { number: true } });
      const highest = existing.reduce((max, row) => Math.max(max, Number(row.number.slice(prefix.length)) || 0), 0);
      return tx.workSheet.create({
        data: { organizationId: req.tenantId!, number: `${prefix}${String(highest + 1).padStart(5, '0')}`, projectId, customerId: project.customerId,
          workDate: parsedWorkDate, technicianName: technicianName.trim(), serviceLocation: serviceLocation?.trim() || null,
          customerContact: customerContact?.trim() || null, workDescription: workDescription?.trim() || null, notes: notes?.trim() || null,
          createdBy: req.actorId, updatedBy: req.actorId,
          lines: { create: lines.map((line: any, index: number) => ({ position: index + 1, positionTemplateId: line.positionTemplateId || null,
            type: String(line.type).toUpperCase() as any, description: line.description.trim(), quantity: new Prisma.Decimal(line.quantity), unit: line.unit.trim(),
            metadata: parsePositionTitle(line.title) ? { positionTitle: parsePositionTitle(line.title)! } : undefined,
            unitPrice: templateById.get(line.positionTemplateId)?.unitPrice ?? new Prisma.Decimal(0),
            taxRate: templateById.get(line.positionTemplateId)?.taxRate ?? new Prisma.Decimal(19) })) } }, include: workSheetInclude,
      });
    });
    return res.status(201).json({ data: presentWorkSheet(workSheet, req.actorRole !== 'USER') });
  } catch (error) {
    if ((error as { code?: string }).code === 'P2003') return res.status(409).json({ error: 'position_template_not_available' });
    console.error('Failed to create work sheet', error);
    return res.status(500).json({ error: 'work_sheet_create_failed' });
  }
});

router.post('/work-sheets/:id/confirm', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const { customerConfirmedName, confirmationNote, expectedVersion, signatureDataUrl } = req.body;
    const signature = parseSignature(signatureDataUrl);
    if (!validText(customerConfirmedName, 120) || !optionalText(confirmationNote, 500) || !Number.isSafeInteger(Number(expectedVersion)) || !signature) return res.status(400).json({ error: 'work_sheet_confirmation_invalid' });
    const current = await db.workSheet.findFirst({
      where: { id: req.params.id, organizationId: req.tenantId!, status: 'DRAFT', version: Number(expectedVersion) },
      include: { customer: { include: { addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] } } }, organization: true },
    });
    if (!current) return res.status(409).json({ error: 'work_sheet_state_conflict' });
    const address = selectBillingAddress(current.customer.addresses);
    const issuerSnapshot = { name: current.organization.legalName?.trim() || current.organization.name, street: current.organization.street,
      postalCode: current.organization.postalCode, city: current.organization.city, countryCode: current.organization.countryCode,
      phone: current.organization.phone, email: current.organization.email, taxNumber: current.organization.taxNumber, vatId: current.organization.vatId,
      website: current.organization.website, logoUrl: current.organization.logoUrl, primaryColor: current.organization.primaryColor, documentFooter: current.organization.documentFooter };
    const customerSnapshot = { number: current.customer.number, name: current.customer.legalName, displayName: current.customer.displayName,
      phone: current.customer.phone, email: current.customer.email, address: address ? { street: address.street, additionalLine: address.additionalLine,
        postalCode: address.postalCode, city: address.city, countryCode: address.countryCode } : { legacyAddress: current.customer.legacyAddress } };
    const result = await db.workSheet.updateMany({ where: { id: req.params.id, organizationId: req.tenantId!, status: 'DRAFT', version: Number(expectedVersion) },
      data: { status: 'CONFIRMED', confirmedAt: new Date(), confirmedBy: req.actorId, customerConfirmedName: customerConfirmedName.trim(),
        confirmationNote: confirmationNote?.trim() || null, customerSignature: signature.content, customerSignatureMimeType: 'image/png',
        customerSignatureSha256: signature.sha256, issuerSnapshot: issuerSnapshot as Prisma.InputJsonValue, customerSnapshot: customerSnapshot as Prisma.InputJsonValue,
        version: { increment: 1 }, updatedBy: req.actorId } });
    if (result.count !== 1) return res.status(409).json({ error: 'work_sheet_state_conflict' });
    const workSheet = await db.workSheet.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, include: workSheetInclude });
    return res.json({ data: presentWorkSheet(workSheet, req.actorRole !== 'USER') });
  } catch (error) {
    console.error('Failed to confirm work sheet', error);
    return res.status(500).json({ error: 'work_sheet_confirmation_failed' });
  }
});

router.patch('/work-sheets/:id/pricing', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const { expectedVersion, lines } = req.body;
    if (!Number.isSafeInteger(Number(expectedVersion)) || !Array.isArray(lines) || !lines.length || lines.length > 200 ||
      lines.some((line: any) => !line || !validText(line.id, 128) || !validNumber(line.unitPrice, 0, 1_000_000_000_000) || !validNumber(line.taxRate, 0, 100))) {
      return res.status(400).json({ error: 'work_sheet_pricing_invalid' });
    }
    const current = await db.workSheet.findFirst({
      where: { id: req.params.id, organizationId: req.tenantId!, status: { in: ['DRAFT', 'CONFIRMED'] }, version: Number(expectedVersion) },
      include: { lines: { orderBy: { position: 'asc' } } },
    });
    if (!current) return res.status(409).json({ error: 'work_sheet_state_conflict' });
    const submittedIds = lines.map((line: any) => line.id);
    if (new Set(submittedIds).size !== current.lines.length || current.lines.some((line) => !submittedIds.includes(line.id))) {
      return res.status(400).json({ error: 'work_sheet_pricing_lines_mismatch' });
    }
    const workSheet = await db.$transaction(async (tx) => {
      for (const line of lines) {
        await tx.workSheetLine.update({ where: { id: line.id }, data: { unitPrice: new Prisma.Decimal(line.unitPrice), taxRate: new Prisma.Decimal(line.taxRate) } });
      }
      const updated = await tx.workSheet.updateMany({
        where: { id: current.id, organizationId: req.tenantId!, status: current.status, version: current.version },
        data: { pricedAt: new Date(), pricedBy: req.actorId, version: { increment: 1 }, updatedBy: req.actorId },
      });
      if (updated.count !== 1) throw new Error('work_sheet_state_conflict');
      return tx.workSheet.findFirst({ where: { id: current.id, organizationId: req.tenantId! }, include: workSheetInclude });
    });
    return res.json({ data: presentWorkSheet(workSheet, true) });
  } catch (error) {
    if ((error as Error).message === 'work_sheet_state_conflict') return res.status(409).json({ error: 'work_sheet_state_conflict' });
    console.error('Failed to price work sheet', error);
    return res.status(500).json({ error: 'work_sheet_pricing_failed' });
  }
});

router.get('/work-sheets/:id/pdf', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const orientation = req.query.orientation === 'landscape' ? 'landscape' : req.query.orientation === 'portrait' ? 'portrait' : null;
    if (!orientation) return res.status(400).json({ error: 'document_orientation_invalid' });
    const paper = req.query.paper === undefined || req.query.paper === 'digital' ? 'digital' : req.query.paper === 'letterhead' ? 'letterhead' : null;
    if (!paper) return res.status(400).json({ error: 'document_paper_invalid' });
    const workSheet = await db.workSheet.findFirst({
      where: { id: req.params.id, organizationId: req.tenantId! },
      include: { lines: { orderBy: { position: 'asc' } }, project: { select: { number: true, name: true } },
        organization: true, customer: { include: { addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] } } } },
    });
    if (!workSheet) return res.status(404).json({ error: 'work_sheet_not_found' });
    const liveAddress = selectBillingAddress(workSheet.customer.addresses);
    const issuer = (workSheet.issuerSnapshot as any) || { name: workSheet.organization.legalName || workSheet.organization.name,
      street: workSheet.organization.street, postalCode: workSheet.organization.postalCode, city: workSheet.organization.city,
      countryCode: workSheet.organization.countryCode, phone: workSheet.organization.phone, email: workSheet.organization.email,
      website: workSheet.organization.website, logoUrl: workSheet.organization.logoUrl, primaryColor: workSheet.organization.primaryColor, documentFooter: workSheet.organization.documentFooter };
    const customer = (workSheet.customerSnapshot as any) || { number: workSheet.customer.number, name: workSheet.customer.legalName,
      displayName: workSheet.customer.displayName, phone: workSheet.customer.phone, email: workSheet.customer.email,
      address: liveAddress ? { street: liveAddress.street, additionalLine: liveAddress.additionalLine, postalCode: liveAddress.postalCode,
        city: liveAddress.city, countryCode: liveAddress.countryCode } : { legacyAddress: workSheet.customer.legacyAddress } };
    const documentTemplate = await readCompanyLetterhead(db, req.tenantId!);
    const pdf = await renderWorkSheetPdf({ documentTemplate, orientation, paper, issuer, customer, workSheet, project: workSheet.project, lines: workSheet.lines.map(line => ({ ...line, ...positionTitleFields(line.metadata) })) });
    res.type('application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${workSheetPdfFilename(workSheet.number, workSheet.version)}"`);
    return res.send(pdf);
  } catch (error) {
    console.error('Failed to render work sheet PDF', error);
    return res.status(500).json({ error: 'work_sheet_pdf_failed' });
  }
});

router.post('/work-sheets/:id/create-invoice', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res: Response) => {
  try {
    const { issueDate, dueDate, expectedVersion, taxTreatment = 'STANDARD', taxEvidence, reverseChargeConfirmation } = req.body;
    const parsedIssueDate = parseDateOnly(issueDate);
    const parsedDueDate = parseDateOnly(dueDate);
    if (!parsedIssueDate || !parsedDueDate || parsedDueDate < parsedIssueDate || !['STANDARD', 'REVERSE_CHARGE_13B'].includes(taxTreatment)) return res.status(400).json({ error: 'invoice_parameters_invalid' });
    if (taxTreatment === 'REVERSE_CHARGE_13B' && (reverseChargeConfirmation !== 'CONFIRM_REVERSE_CHARGE_13B' || !validText(taxEvidence, 500))) return res.status(400).json({ error: 'reverse_charge_confirmation_required' });
    const workSheet = await db.workSheet.findFirst({ where: { id: req.params.id, organizationId: req.tenantId! }, include: { lines: { orderBy: { position: 'asc' } } } });
    if (!workSheet || workSheet.status !== 'CONFIRMED' || !workSheet.pricedAt || workSheet.invoiceId || workSheet.version !== Number(expectedVersion)) return res.status(409).json({ error: 'work_sheet_state_conflict' });
    if (taxTreatment === 'STANDARD' && workSheet.lines.some((line) => Number(line.taxRate) === 0)) return res.status(400).json({ error: 'zero_tax_explanation_required' });
    const customer = await db.businessPartner.findFirst({ where: { id: workSheet.customerId, organizationId: req.tenantId!, roles: { has: 'CUSTOMER' }, status: 'ACTIVE' },
      select: { number: true, legalName: true, displayName: true, vatId: true, taxNumber: true, email: true, phone: true, legacyAddress: true, addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }] } } });
    const issuer = await db.organization.findUnique({ where: { id: req.tenantId! }, select: { name: true, legalName: true, street: true, postalCode: true, city: true, countryCode: true, taxNumber: true, vatId: true, iban: true, bic: true, email: true, phone: true, website: true } });
    const invoiceAddress = customer ? selectBillingAddress(customer.addresses) : null;
    if (!customer || (!invoiceAddress && !customer.legacyAddress?.trim())) return res.status(409).json({ error: 'invoice_customer_incomplete' });
    if (!issuer || !String(issuer.legalName || issuer.name).trim() || !issuer.street?.trim() || !issuer.postalCode?.trim() || !issuer.city?.trim() || !issuer.countryCode?.trim() || (!issuer.taxNumber?.trim() && !issuer.vatId?.trim())) return res.status(409).json({ error: 'invoice_issuer_incomplete' });
    const items = workSheet.lines.map((line) => ({ description: line.description, quantity: line.quantity, unit: line.unit, unitPrice: line.unitPrice,
      taxRate: new Prisma.Decimal(taxTreatment === 'REVERSE_CHARGE_13B' ? 0 : line.taxRate), metadata: { source: 'work_sheet', workSheetId: workSheet.id, workSheetNumber: workSheet.number, workSheetLineId: line.id,
        ...(positionTitleFields(line.metadata).title ? { positionTitle: positionTitleFields(line.metadata).title } : {}) } as Prisma.InputJsonValue }));
    let subtotal = new Prisma.Decimal(0); let taxAmount = new Prisma.Decimal(0);
    items.forEach((item) => { const net = item.quantity.times(item.unitPrice); subtotal = subtotal.plus(net); taxAmount = taxAmount.plus(net.times(item.taxRate.dividedBy(100))); });
    const result = await db.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext('invoice-number-global'))::text AS "lock"`);
      const prefix = `INV-${parsedIssueDate.getUTCFullYear()}-`;
      const existing = await tx.invoice.findMany({ where: { number: { startsWith: prefix } }, select: { number: true } });
      const highest = existing.reduce((max, row) => Math.max(max, Number(row.number.slice(prefix.length)) || 0), 0);
      const address = invoiceAddress;
      const documentTemplate = await freezeDocumentTemplate(tx, req.tenantId!, 'invoice', workSheet.customerId);
      const invoice = await tx.invoice.create({ data: { documentTemplate: documentTemplate as unknown as Prisma.InputJsonValue, number: `${prefix}${String(highest + 1).padStart(5, '0')}`, projectId: workSheet.projectId, customerId: workSheet.customerId,
        issueDate: parsedIssueDate, dueDate: parsedDueDate, subtotalAmount: subtotal, taxAmount, totalAmount: subtotal.plus(taxAmount), currency: 'EUR', taxTreatment,
        taxNote: taxTreatment === 'REVERSE_CHARGE_13B' ? REVERSE_CHARGE_INVOICE_NOTE : null, taxEvidence: taxTreatment === 'REVERSE_CHARGE_13B' ? taxEvidence.trim() : null,
        taxConfirmedAt: taxTreatment === 'REVERSE_CHARGE_13B' ? new Date() : null, taxConfirmedBy: taxTreatment === 'REVERSE_CHARGE_13B' ? req.actorId : null,
        issuerSnapshot: { name: issuer.legalName?.trim() || issuer.name.trim(), street: issuer.street, postalCode: issuer.postalCode, city: issuer.city, countryCode: issuer.countryCode, taxNumber: issuer.taxNumber, vatId: issuer.vatId, iban: issuer.iban, bic: issuer.bic, email: issuer.email, phone: issuer.phone, website: issuer.website },
        customerSnapshot: { number: customer.number, name: customer.legalName, displayName: customer.displayName, vatId: customer.vatId, taxNumber: customer.taxNumber, email: customer.email, phone: customer.phone,
          address: address ? { street: address.street, additionalLine: address.additionalLine, postalCode: address.postalCode, city: address.city, region: address.region, countryCode: address.countryCode } : { legacyAddress: customer.legacyAddress } },
        organizationId: req.tenantId!, items: { create: items } }, include: { items: true } });
      const reserved = await tx.workSheet.updateMany({ where: { id: workSheet.id, organizationId: req.tenantId!, status: 'CONFIRMED', invoiceId: null, version: workSheet.version },
        data: { status: 'INVOICED', invoiceId: invoice.id, invoicedAt: new Date(), invoicedBy: req.actorId, version: { increment: 1 }, updatedBy: req.actorId } });
      if (reserved.count !== 1) throw new Error('work_sheet_state_conflict');
      return invoice;
    });
    return res.status(201).json({ data: { ...result, subtotalAmount: Number(result.subtotalAmount), taxAmount: Number(result.taxAmount), totalAmount: Number(result.totalAmount), items: result.items.map((item) => ({ ...item, ...positionTitleFields(item.metadata), quantity: Number(item.quantity), unitPrice: Number(item.unitPrice), taxRate: Number(item.taxRate) })) } });
  } catch (error) {
    if ((error as Error).message === 'work_sheet_state_conflict') return res.status(409).json({ error: 'work_sheet_state_conflict' });
    console.error('Failed to invoice work sheet', error);
    return res.status(500).json({ error: 'work_sheet_invoice_failed' });
  }
});

export default router;
