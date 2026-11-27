import { Router, type Response } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { parseInvoiceEInvoiceDetails, normalizedIban } from '@bauplan/common';
import { type OrganizationRequest, requireInvoiceRole } from '../middleware/organization';
import { EInvoiceDetailsError, eInvoiceDetailsHash, eInvoiceDetailsView, latestEInvoiceDetails, assertEInvoiceDetailsTransition } from '../domain/invoiceEInvoiceDetails';
const router: Router = Router(), db = getPrismaClient();
const include = { eInvoiceDetails: latestEInvoiceDetails, dispatches: { select: { id:true }, take:1 }, items: { select: { metadata: true } } };
const fail = (res: Response, error: unknown) => error instanceof EInvoiceDetailsError ? res.status(error.status).json({error:error.message}) : res.status(500).json({error:'invoice_einvoice_details_failed'});
router.get('/:id/e-invoice-details', requireInvoiceRole('ADMIN','MANAGER'), async (req: OrganizationRequest,res) => {
  res.set('Cache-Control','private, no-store');
  if (Object.keys(req.query).length) return res.status(400).json({error:'invoice_einvoice_details_input_invalid'});
  try {
    const invoice = await db.invoice.findFirst({where:{id:req.params.id,organizationId:req.tenantId!},include});
    return invoice ? res.json({data:eInvoiceDetailsView(invoice,invoice.eInvoiceDetails[0],Boolean(invoice.dispatches.length))}) : res.status(404).json({error:'invoice_not_found'});
  } catch(error) { return fail(res,error); }
});
router.post('/:id/e-invoice-details', requireInvoiceRole('ADMIN','MANAGER'), async (req: OrganizationRequest,res) => {
  res.set('Cache-Control','private, no-store'); const body = req.body;
  const details = parseInvoiceEInvoiceDetails(body?.details);
  if (!body || Array.isArray(body) || Object.keys(body).some(key=>!['details','expectedVersion','idempotencyKey','confirmation'].includes(key)) || !details || !Number.isSafeInteger(body.expectedVersion) || body.expectedVersion < 0 || body.expectedVersion >= 1000000
    || typeof body.idempotencyKey !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(body.idempotencyKey) || body.confirmation !== 'SAVE_INVOICE_EINVOICE_DETAILS') return res.status(400).json({error:'invoice_einvoice_details_input_invalid'});
  const requestHash = eInvoiceDetailsHash({ invoiceId:req.params.id,actorId:req.actorId,expectedVersion:body.expectedVersion,details });
  try {
    const result = await db.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${req.params.id} AND "organizationId"=${req.tenantId!} FOR UPDATE`);
      const invoice = await tx.invoice.findFirst({where:{id:req.params.id,organizationId:req.tenantId!},include});
      if (!invoice) throw new EInvoiceDetailsError('invoice_not_found',404);
      const replay = await tx.invoiceEInvoiceDetails.findUnique({where:{organizationId_idempotencyKey:{organizationId:req.tenantId!,idempotencyKey:body.idempotencyKey}}});
      if (replay) {
        if (replay.invoiceId !== invoice.id || replay.requestHash !== requestHash) throw new EInvoiceDetailsError('invoice_einvoice_idempotency_conflict');
        return {data:eInvoiceDetailsView(invoice,invoice.eInvoiceDetails[0],Boolean(invoice.dispatches.length)),replayed:true};
      }
      const current = eInvoiceDetailsView(invoice,invoice.eInvoiceDetails[0],Boolean(invoice.dispatches.length));
      if (!current.editable) throw new EInvoiceDetailsError('invoice_einvoice_details_locked');
      if (current.version !== body.expectedVersion) throw new EInvoiceDetailsError('invoice_einvoice_version_conflict');
      if (current.serviceCompletedOn && (details.service.kind === 'date' ? details.service.date : details.service.to) !== current.serviceCompletedOn) throw new EInvoiceDetailsError('final_service_date_mismatch');
      assertEInvoiceDetailsTransition(current.details,details);
      if (details.payment.meansCode !== '10' && details.payment.iban !== normalizedIban(invoice.issuerSnapshot && (invoice.issuerSnapshot as any).iban)) throw new EInvoiceDetailsError('invoice_einvoice_account_mismatch');
      const row = await tx.invoiceEInvoiceDetails.create({data:{organizationId:req.tenantId!,invoiceId:invoice.id,version:current.version+1,details:details as unknown as Prisma.InputJsonValue,detailsHash:eInvoiceDetailsHash(details),idempotencyKey:body.idempotencyKey,requestHash,createdBy:req.actorId!}});
      return {data:eInvoiceDetailsView(invoice,row,false),replayed:false};
    });
    return res.status(result.replayed?200:201).json(result);
  } catch(error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return res.status(409).json({error:'invoice_einvoice_idempotency_conflict'});
    return fail(res,error);
  }
});
export default router;
