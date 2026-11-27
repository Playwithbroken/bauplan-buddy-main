import { Router, type Response } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { isDocumentKind, parseCompanyStationeryUpdate, parseDocumentTemplate, readDocumentTemplate } from '@bauplan/common';
import { type OrganizationRequest, requireInvoiceRole } from '../middleware/organization';
import { applyCompanyStationery } from '../domain/companyStationery';
const router: Router = Router(); const db = getPrismaClient();
const customer = async (req: OrganizationRequest, customerId: unknown) => {
  if (customerId === undefined || customerId === null || customerId === '') return null;
  if (typeof customerId !== 'string' || customerId.length > 128 || !customerId.trim()) throw new Error('document_template_customer_invalid');
  if (!await db.businessPartner.findFirst({ where: { id: customerId, organizationId: req.tenantId!, roles: { has: 'CUSTOMER' } }, select: { id: true } })) throw new Error('document_template_customer_not_found');
  return customerId;
};
const fail = (res: Response, error: unknown) => {
  const code = error instanceof Error ? error.message : '';
  if (code === 'document_template_version_conflict' || code === 'document_template_existing_invalid') return res.status(409).json({ error: code });
  if (code.startsWith('document_template_')) return res.status(code.endsWith('_not_found') ? 404 : 400).json({ error: code });
  return res.status(500).json({ error: 'document_template_operation_failed' });
};
router.get('/document-templates/:kind', requireInvoiceRole('ADMIN', 'MANAGER', 'USER'), async (req: OrganizationRequest, res) => {
  try {
    if (!isDocumentKind(req.params.kind)) throw new Error('document_template_kind_invalid');
    const customerId = await customer(req, req.query.customerId);
    return res.set('Cache-Control', 'private, no-store').json({ data: await readDocumentTemplate(db, req.tenantId!, req.params.kind, customerId) });
  } catch (error) { return fail(res, error); }
});
router.put('/document-templates/company-stationery', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  try {
    const input = parseCompanyStationeryUpdate(req.body);
    if (!input) throw new Error('document_template_input_invalid');
    const data = await db.$transaction(tx => applyCompanyStationery(tx, req.tenantId!, req.actorId!, input));
    return res.set('Cache-Control', 'private, no-store').json({ data });
  } catch (error) { return fail(res, error); }
});
router.put('/document-templates/:kind', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  try {
    const kind = req.params.kind; const body = req.body;
    if (!isDocumentKind(kind) || !body || Object.keys(body).some(key => !['customerId', 'template', 'expectedVersion'].includes(key))) throw new Error('document_template_input_invalid');
    const template = parseDocumentTemplate(body.template);
    if (!template || !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0) throw new Error('document_template_invalid');
    const customerId = await customer(req, body.customerId); const profileKey = customerId ? `customer:${customerId}` : 'company';
    const data = await db.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT pg_advisory_xact_lock(hashtext(${`document-template:${req.tenantId!}:${profileKey}:${kind}`}))::text AS "lock"`);
      const existing = await tx.documentTemplateProfile.findUnique({ where: { organizationId_profileKey_kind: { organizationId: req.tenantId!, profileKey, kind } } });
      if ((existing?.version ?? 0) !== body.expectedVersion) throw new Error('document_template_version_conflict');
      const fields = { template: template as unknown as Prisma.InputJsonValue, updatedBy: req.actorId! };
      if (existing) await tx.documentTemplateProfile.update({ where: { id: existing.id }, data: { ...fields, version: { increment: 1 } } });
      else await tx.documentTemplateProfile.create({ data: { organizationId: req.tenantId!, profileKey, customerId, kind, ...fields } });
      return readDocumentTemplate(tx, req.tenantId!, kind, customerId);
    });
    return res.json({ data });
  } catch (error) { return fail(res, error); }
});
export default router;
