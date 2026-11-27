import { Router } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { requireInvoiceRole, type OrganizationRequest } from '../middleware/organization';
import { berlinToday, parseReceipt, parseReversal, invoicePaymentBalance, partialBookingSelect, PaymentError, paymentLimit, receiptLimit, paymentRequestHash, presentPayments } from '../domain/invoicePayments';
import {parseRefund,refundBalance,refundBookingSelect,refundPilotEnabled} from '../domain/invoicePayments';
import { advanceTransferSelect } from '../domain/orderAdvanceTransfer';

const router: Router = Router(); const db = getPrismaClient();
const include = {
  finalTransfer: { select: advanceTransferSelect },
  partialCancellationBooking:{select:partialBookingSelect},
  payments: { orderBy: [{ createdAt: 'asc' as const }, { id: 'asc' as const }], take: paymentLimit + 1, include: { allocation: { select: {
    id: true, reversalOfId: true, entry: { select: { id: true, bookingId: true } },
  } } } },
  cancellationBooking: { select: {
    ...refundBookingSelect,
    refunds: {
      ...refundBookingSelect.refunds,
      include: { allocation: { select: {
        id: true, reversalOfId: true, entry: { select: { id: true, bookingId: true } },
      } } },
    },
  } },
};
const validId = (value: string) => /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
async function lateReceiptLocked(tx: Prisma.TransactionClient, invoice: {id:string;organizationId:string;status:string}) {
  if (invoice.status !== 'PAID') return false;
  const [result] = await tx.$queryRaw<{ locked: boolean }[]>`
    SELECT issued_final_using_late_advance(${invoice.organizationId}, ${invoice.id}) AS locked`;
  return Boolean(result?.locked);
}
const failure = (error: unknown, res: import('express').Response) => {
  if (error instanceof PaymentError) return res.status(error.status).json({ error: error.code });
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) return res.status(409).json({ error: 'invoice_payment_conflict' });
  // Diagnostic codes only: never log financial inputs, tokens or provider responses.
  console.warn('invoice_payments_unavailable', error instanceof Prisma.PrismaClientKnownRequestError ? { code: error.code, constraint: error.meta?.field_name, model: error.meta?.modelName } : { category: error instanceof Error ? error.name : 'unknown' });
  return res.status(503).json({ error: 'invoice_payments_unavailable' });
};
router.get('/:id/payments', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!validId(req.params.id) || Object.keys(req.query).length) return res.status(400).json({ error: 'invoice_payment_input_invalid' });
  try {
    const data = await db.$transaction(async tx => {
      const invoice = await tx.invoice.findFirst({ where: { id: req.params.id, organizationId: req.tenantId!, project: { organizationId: req.tenantId! } }, include });
      if (!invoice) return null;
      return { ...presentPayments(invoice,refundPilotEnabled()), ...(await lateReceiptLocked(tx,invoice) ? { receiptReversalLocked:true } : {}) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return data ? res.json({ data }) : res.status(404).json({ error: 'invoice_not_found' });
  } catch (error) { return failure(error, res); }
});
const write = (reversal: boolean) => async (req: OrganizationRequest, res: import('express').Response) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const input = reversal ? parseReversal(req.body) : parseReceipt(req.body);
  if (!input || !validId(req.params.id) || (reversal && !validId(req.params.paymentId)) || Object.keys(req.query).length) return res.status(400).json({ error: 'invoice_payment_input_invalid' });
  const organizationId = req.tenantId!; const invoiceId = req.params.id;
  const requestHash = paymentRequestHash(invoiceId, reversal ? `reverse:${req.params.paymentId}` : 'receipt', input);
  try {
    const result = await db.$transaction(async tx => {
      // Serialize payments AND status changes on the invoice, not on an untrusted client balance.
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "organizationId" = ${organizationId} AND "id" = ${invoiceId} FOR UPDATE`);
      const invoice = await tx.invoice.findFirst({ where: { organizationId, id: invoiceId, project: { organizationId } }, include });
      if (!invoice) throw new PaymentError('invoice_not_found', 404);
      const replay = await tx.invoicePayment.findUnique({ where: { organizationId_idempotencyKey: { organizationId, idempotencyKey: input.idempotencyKey } } });
      if (replay) {
        if (replay.invoiceId !== invoiceId || replay.requestHash !== requestHash) throw new PaymentError('invoice_payment_idempotency_conflict');
        return { data: { ...presentPayments(invoice), ...(await lateReceiptLocked(tx,invoice) ? { receiptReversalLocked:true } : {}) }, entryId: replay.id, replayed: true };
      }
      const summary = presentPayments(invoice);
      if(summary.transferToFinal)throw new PaymentError('order_advance_payment_transferred');
      if (reversal && await lateReceiptLocked(tx,invoice)) throw new PaymentError('order_advance_late_receipt_locked');
      if(invoice.cancellationBooking)throw new PaymentError('invoice_payment_not_recordable');
      if (invoice.payments.length >= paymentLimit) throw new PaymentError('invoice_payment_limit');
      if (!reversal && invoice.payments.filter(row => row.kind === 'RECEIPT').length >= receiptLimit) throw new PaymentError('invoice_payment_limit');
      let values: { kind: 'RECEIPT' | 'REVERSAL'; amount: string; paymentDate: Date; method: string; reference: string; note: string | null; reversalOfId: string | null };
      if (reversal && 'reason' in input) {
        const original = invoice.payments.find(row => row.id === req.params.paymentId && row.kind === 'RECEIPT');
        if (!original) throw new PaymentError('invoice_payment_not_found', 404);
        if (original.allocationId) throw new PaymentError('invoice_payment_reverse_allocation_together');
        if (summary.entries.find(row => row.id === original.id)?.reversed) throw new PaymentError('invoice_payment_already_reversed');
        if (await tx.bankPaymentMatchEvent.findFirst({ where: { organizationId, paymentId: original.id, kind: 'LINK', reversals: { none: {} } }, select: { id: true } })) throw new PaymentError('invoice_payment_unlink_bank_match_first');
        values = { kind: 'REVERSAL', amount: original.amount.toFixed(2), paymentDate: original.paymentDate, method: original.method, reference: original.reference, note: input.reason, reversalOfId: original.id };
      } else if ('amount' in input) {
        if (!summary.canRecord) throw new PaymentError('invoice_payment_not_recordable');
        if (input.paymentDate < invoice.issueDate.toISOString().slice(0, 10)) throw new PaymentError('invoice_payment_date_before_invoice', 400);
        if (new Prisma.Decimal(input.amount).gt(summary.balanceAmount)) throw new PaymentError('invoice_payment_exceeds_balance');
        if (summary.entries.some(row => row.kind === 'RECEIPT' && !row.reversed && row.amount === input.amount && row.paymentDate === input.paymentDate && row.method === input.method && row.reference.toLowerCase() === input.reference.toLowerCase())) throw new PaymentError('invoice_payment_duplicate');
        if (input.method === 'BANK_TRANSFER' && invoice.payments.some(row => row.kind === 'RECEIPT' && (row.sourceBankEntryId || row.allocationId || row.camtDetailLinkId) && !summary.entries.find(entry => entry.id === row.id)?.reversed && row.amount.toFixed(2) === input.amount && row.paymentDate.toISOString().slice(0, 10) === input.paymentDate)) throw new PaymentError('invoice_payment_bank_duplicate_review');
        values = { kind: 'RECEIPT', amount: input.amount, paymentDate: new Date(input.paymentDate + 'T00:00:00Z'), method: input.method, reference: input.reference, note: input.note, reversalOfId: null };
      } else throw new PaymentError('invoice_payment_input_invalid', 400);
      // The gateway supplies the provider identity, not the database User primary key.
      const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId!, status: 'ACTIVE', role: req.actorRole }, select: { id: true } });
      if (!actor) throw new PaymentError('invoice_payment_actor_unavailable', 403);
      const entry = await tx.invoicePayment.create({ data: { organizationId, invoiceId, ...values, recordedBy: actor.id, idempotencyKey: input.idempotencyKey, requestHash } });
      const payments = [...invoice.payments, entry]; const { balance } = invoicePaymentBalance(invoice, payments);
      const status = balance.eq(0) ? 'PAID' : invoice.dueDate.toISOString().slice(0, 10) < berlinToday() ? 'OVERDUE' : 'SENT';
      await tx.invoice.update({ where: { id: invoiceId }, data: { status } });
      return { data: presentPayments({ ...invoice, status, payments }), entryId: entry.id, replayed: false };
    }, { timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json(result);
  } catch (error) { return failure(error, res); }
};
router.post('/:id/payments', requireInvoiceRole('ADMIN', 'MANAGER'), write(false));
router.post('/:id/payments/:paymentId/reversals', requireInvoiceRole('ADMIN', 'MANAGER'), write(true));
const writeRefund=(reversal:boolean)=>async(req:OrganizationRequest,res:import('express').Response)=>{
  res.setHeader('Cache-Control','private, no-store');
  const input=parseRefund(req.body,reversal);
  if(!input||!validId(req.params.id)||(reversal&&!validId(req.params.refundId))||Object.keys(req.query).length)return res.status(400).json({error:'invoice_refund_input_invalid'});
  const organizationId=req.tenantId!,invoiceId=req.params.id;
  const requestHash=paymentRequestHash(invoiceId,reversal?`refund-reversal:${req.params.refundId}`:'refund',input);
  try{
    const result=await db.$transaction(async tx=>{
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "organizationId"=${organizationId} AND "id"=${invoiceId} FOR UPDATE`);
      const invoice=await tx.invoice.findFirst({where:{organizationId,id:invoiceId,project:{organizationId}},include});
      if(!invoice)throw new PaymentError('invoice_not_found',404);
      const replay=await tx.invoiceRefund.findUnique({where:{organizationId_idempotencyKey:{organizationId,idempotencyKey:input.idempotencyKey}}});
      if(replay){
        if(replay.invoiceId!==invoiceId||replay.requestHash!==requestHash)throw new PaymentError('invoice_refund_idempotency_conflict');
        return {data:presentPayments(invoice,refundPilotEnabled()),entryId:replay.id,replayed:true};
      }
      if(!refundPilotEnabled())throw new PaymentError('invoice_refund_pilot_disabled',403);
      const summary=presentPayments(invoice,true);
      const booking=invoice.cancellationBooking;
      if(!booking||!summary.refunds||invoice.status!=='CANCELLED'||booking.refundDueAmount.lte(0))throw new PaymentError('invoice_refund_not_recordable');
      const ledger=refundBalance(booking);
      if(input.expectedOutstandingAmount!==ledger.outstandingAmount)throw new PaymentError('invoice_refund_stale');
      if(booking.refunds.length>=paymentLimit)throw new PaymentError('invoice_refund_limit');
      let values:{kind:string;amount:string;paymentDate:Date;method:string;reference:string;note:string|null;reversalOfId:string|null};
      if(reversal&&'reason' in input){
        const original=booking.refunds.find(row=>row.id===req.params.refundId&&row.kind==='REFUND');
        if(!original)throw new PaymentError('invoice_refund_not_found',404);
        if(ledger.entries.find(row=>row.id===original.id)?.reversed)throw new PaymentError('invoice_refund_already_reversed');
        if(original.allocationId)throw new PaymentError('invoice_refund_reverse_allocation_together');
        if(await tx.bankRefundMatchEvent.findFirst({where:{organizationId,refundId:original.id,kind:'LINK',reversals:{none:{}}},select:{id:true}}))throw new PaymentError('invoice_refund_unlink_bank_match_first');
        values={kind:'REVERSAL',amount:original.amount.toFixed(2),paymentDate:original.paymentDate,method:original.method,reference:original.reference,note:input.reason,reversalOfId:original.id};
      }else if('amount' in input){
        if(!summary.refunds.canRecord)throw new PaymentError('invoice_refund_not_recordable');
        if(input.paymentDate<booking.bookingDate.toISOString().slice(0,10))throw new PaymentError('invoice_refund_date_before_booking',400);
        if(new Prisma.Decimal(input.amount).gt(ledger.outstandingAmount))throw new PaymentError('invoice_refund_exceeds_credit');
        if(ledger.entries.some(row=>row.kind==='REFUND'&&!row.reversed&&row.amount===input.amount&&row.paymentDate===input.paymentDate&&row.method===input.method&&row.reference.toLowerCase()===input.reference.toLowerCase()))throw new PaymentError('invoice_refund_duplicate');
        if(input.method==='BANK_TRANSFER'&&booking.refunds.some(row=>row.kind==='REFUND'&&(row.sourceBankEntryId||row.allocationId)&&!ledger.entries.find(entry=>entry.id===row.id)?.reversed&&row.amount.toFixed(2)===input.amount&&row.paymentDate.toISOString().slice(0,10)===input.paymentDate))throw new PaymentError('invoice_refund_bank_duplicate_review');
        values={kind:'REFUND',amount:input.amount,paymentDate:new Date(input.paymentDate+'T00:00:00Z'),method:input.method,reference:input.reference,note:input.note,reversalOfId:null};
      }else throw new PaymentError('invoice_refund_input_invalid',400);
      const actor=await tx.user.findFirst({where:{organizationId,supabaseId:req.actorId!,status:'ACTIVE',role:req.actorRole},select:{id:true}});
      if(!actor)throw new PaymentError('invoice_payment_actor_unavailable',403);
      const entry=await tx.invoiceRefund.create({data:{organizationId,invoiceId,...values,recordedBy:actor.id,idempotencyKey:input.idempotencyKey,requestHash}});
      return {data:presentPayments({...invoice,cancellationBooking:{...booking,refunds:[...booking.refunds,entry]}},true),entryId:entry.id,replayed:false};
    },{timeout:15000});
    return res.status(result.replayed?200:201).json(result);
  }catch(error){return failure(error,res);}
};
router.post('/:id/refunds',requireInvoiceRole('ADMIN','MANAGER'),writeRefund(false));
router.post('/:id/refunds/:refundId/reversals',requireInvoiceRole('ADMIN','MANAGER'),writeRefund(true));
export default router;
