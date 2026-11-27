import {Router,type Response} from 'express';
import {getPrismaClient,Prisma} from '@bauplan/database';
import {type OrganizationRequest,requireInvoiceRole} from '../middleware/organization';
import {INVOICE_PRESENCE_TTL_MS,INVOICE_PRESENCE_POLL_MS,InvoicePresenceError,invoicePresenceMode,invoicePresencePeers,parseInvoicePresenceInput,presenceSessionId,fieldForPresenceMode} from '../domain/invoicePresence';
const router:Router=Router(),db=getPrismaClient();
type PresenceRequest=OrganizationRequest&{dbActorId?:string};
const fail=(res:Response,error:unknown)=>error instanceof InvoicePresenceError?res.status(error.status).json({error:error.message}):res.status(503).json({error:'invoice_presence_unavailable'});
async function databaseNow(tx:Prisma.TransactionClient){const [clock]=await tx.$queryRaw<Array<{now:Date}>>(Prisma.sql`SELECT clock_timestamp() AS "now"`);return clock.now;}
async function context(tx:Prisma.TransactionClient,req:PresenceRequest){
  // The gateway supplies the verified provider subject, not the internal User id.
  const mirror=await tx.user.findUnique({where:{supabaseId:req.actorId!},select:{id:true,organizationId:true}});
  if(!mirror||mirror.organizationId!==req.tenantId)throw new InvoicePresenceError('invoice_presence_permission',403);
  // Serialize this actor's leases and re-check membership after acquiring the lock.
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "User" WHERE "id"=${mirror.id} AND "organizationId"=${req.tenantId!} FOR UPDATE`);
  const actor=await tx.user.findFirst({where:{id:mirror.id,organizationId:req.tenantId!,status:'ACTIVE',role:{in:['ADMIN','MANAGER']}},select:{role:true}});
  if(!actor||actor.role!==req.actorRole)throw new InvoicePresenceError('invoice_presence_permission',403);
  req.dbActorId=mirror.id;
  const invoice=await tx.invoice.findFirst({where:{id:req.params.id,organizationId:req.tenantId!},select:{id:true,number:true,status:true,currency:true,dispatches:{take:1,select:{id:true}}}});
  if(!invoice)throw new InvoicePresenceError('invoice_not_found',404);
  const [clock]=await tx.$queryRaw<Array<{now:Date}>>(Prisma.sql`SELECT clock_timestamp() AS "now"`);
  await tx.invoicePresenceLease.deleteMany({where:{organizationId:req.tenantId!,expiresAt:{lt:new Date(clock.now.getTime()-86400000)}}});
  return{invoice,now:clock.now};
}
async function locked(tx:Prisma.TransactionClient,id:string){
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "InvoicePresenceLease" WHERE "id"=${id} FOR UPDATE`);
  return tx.invoicePresenceLease.findUnique({where:{id}});
}
function assertOwned(row:any,req:PresenceRequest){if(!row||row.organizationId!==req.tenantId||row.invoiceId!==req.params.id||row.actorId!==req.dbActorId)throw new InvoicePresenceError('invoice_presence_session_missing',404);}
async function response(tx:Prisma.TransactionClient,req:PresenceRequest,invoice:{id:string;number:string;status:string;currency:string;dispatches:unknown[]},now:Date,lease:any){
  now=await databaseNow(tx);
  if(lease.expiresAt<=now)throw new InvoicePresenceError('invoice_presence_expired');
  const rows=await tx.invoicePresenceLease.findMany({where:{organizationId:req.tenantId!,invoiceId:invoice.id,actorId:{not:req.dbActorId!},closedAt:null,expiresAt:{gt:now},actor:{status:'ACTIVE',role:{in:['ADMIN','MANAGER']}}},include:{actor:{select:{firstName:true,lastName:true,status:true,role:true}}},orderBy:[{mode:'asc'},{lastSeenAt:'desc'}],take:81});
  return{schemaVersion:1,invoiceId:invoice.id,invoiceNumber:invoice.number,advisoryOnly:true,serverTime:now.toISOString(),pollMs:INVOICE_PRESENCE_POLL_MS,ttlMs:INVOICE_PRESENCE_TTL_MS,lease:{sessionId:lease.id,sequence:lease.sequence,mode:invoicePresenceMode(invoice,lease.mode),activeField:fieldForPresenceMode(invoicePresenceMode(invoice,lease.mode),lease.activeField),expiresAt:lease.expiresAt.toISOString()},...invoicePresencePeers(rows.map(row=>({...row,mode:invoicePresenceMode(invoice,row.mode as 'viewing'|'editing')})),req.dbActorId!,now)};
}
router.post('/presence-overview', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.set('Cache-Control', 'private, no-store');
  const invoiceIds: unknown = req.body?.invoiceIds;
  if (Object.keys(req.query).length || !Array.isArray(invoiceIds) || !invoiceIds.length || invoiceIds.length > 50
    || !invoiceIds.every(id => typeof id === 'string' && id.length <= 120 && id.trim().length > 0)
    || new Set(invoiceIds).size !== invoiceIds.length || Object.keys(req.body).length !== 1) {
    return res.status(400).json({ error: 'invoice_presence_overview_invalid' });
  }
  try {
    const organizationId = req.tenantId!;
    const actor = await db.user.findFirst({
      where: { supabaseId: req.actorId!, organizationId, status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER'] } },
      select: { id: true, role: true },
    });
    if (!actor || actor.role !== req.actorRole) throw new InvoicePresenceError('invoice_presence_permission', 403);

    const now = await databaseNow(db);
    const invoices = await db.invoice.findMany({
      where: { organizationId, id: { in: invoiceIds }, status: 'DRAFT', currency: 'EUR', dispatches: { none: {} } },
      select: {
        id: true,
        presenceLeases: {
          where: {
            organizationId, actorId: { not: actor.id }, mode: 'editing', closedAt: null, expiresAt: { gt: now },
            actor: { status: 'ACTIVE', role: { in: ['ADMIN', 'MANAGER'] } },
          },
          select: {
            actorId: true, mode: true, expiresAt: true,
            actor: { select: { firstName: true, lastName: true, status: true, role: true } },
          },
          orderBy: [{ expiresAt: 'desc' }, { actorId: 'asc' }],
          // Four leases per colleague, with room to find three different colleagues.
          take: 12,
        },
      },
    });
    const serverTime = await databaseNow(db);
    const activeInvoices = invoices.flatMap(invoice => {
      const { peers } = invoicePresencePeers(invoice.presenceLeases, actor.id, serverTime);
      const editors = peers.slice(0, 3).map(({ userId, name, expiresAt }) => ({ userId, name, expiresAt }));
      return editors.length ? [{ invoiceId: invoice.id, editors }] : [];
    });
    return res.json({ data: { schemaVersion: 1, serverTime: serverTime.toISOString(), invoices: activeInvoices } });
  } catch (error) {
    return fail(res, error);
  }
});
router.post('/:id/presence',requireInvoiceRole('ADMIN','MANAGER'),async(req:PresenceRequest,res)=>{
  res.set('Cache-Control','private, no-store');const input=parseInvoicePresenceInput(req.body,true);
  if(Object.keys(req.query).length||!input)return res.status(400).json({error:'invoice_presence_input_invalid'});
  try{const data=await db.$transaction(async tx=>{
    const {invoice,now}=await context(tx,req);
    const existing=await tx.invoicePresenceLease.findUnique({where:{id:input.sessionId!}});
    if(!existing&&await tx.invoicePresenceLease.count({where:{organizationId:req.tenantId!,actorId:req.dbActorId!,invoiceId:invoice.id,closedAt:null,expiresAt:{gt:now}}})>=4)throw new InvoicePresenceError('invoice_presence_limit',429);
    const mode=invoicePresenceMode(invoice,input.mode);
    await tx.invoicePresenceLease.createMany({data:[{id:input.sessionId!,organizationId:req.tenantId!,invoiceId:invoice.id,actorId:req.dbActorId!,mode,activeField:fieldForPresenceMode(mode,input.activeField),lastSeenAt:now,expiresAt:new Date(now.getTime()+INVOICE_PRESENCE_TTL_MS)}],skipDuplicates:true});
    const lease=await locked(tx,input.sessionId!);assertOwned(lease,req);
    if(lease!.closedAt||lease!.expiresAt<=await databaseNow(tx))throw new InvoicePresenceError('invoice_presence_expired');
    return response(tx,req,invoice,now,lease);
  });return res.json({data});}catch(error){return fail(res,error);}
});
router.patch('/:id/presence/:sessionId',requireInvoiceRole('ADMIN','MANAGER'),async(req:PresenceRequest,res)=>{
  res.set('Cache-Control','private, no-store');const input=parseInvoicePresenceInput(req.body,false);
  if(Object.keys(req.query).length||!input||!presenceSessionId(req.params.sessionId))return res.status(400).json({error:'invoice_presence_input_invalid'});
  try{const data=await db.$transaction(async tx=>{
    const {invoice}=await context(tx,req),row=await locked(tx,req.params.sessionId);assertOwned(row,req);const now=await databaseNow(tx);
    if(row!.closedAt||row!.expiresAt<=now)throw new InvoicePresenceError('invoice_presence_expired');
    const mode=invoicePresenceMode(invoice,input.mode);
    const lease=input.sequence>row!.sequence?await tx.invoicePresenceLease.update({where:{id:row!.id},data:{sequence:input.sequence,mode,activeField:fieldForPresenceMode(mode,input.activeField),lastSeenAt:now,expiresAt:new Date(now.getTime()+INVOICE_PRESENCE_TTL_MS)}}):row!;
    return response(tx,req,invoice,now,lease);
  });return res.json({data});}catch(error){return fail(res,error);}
});
router.delete('/:id/presence/:sessionId',requireInvoiceRole('ADMIN','MANAGER'),async(req:PresenceRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  if(Object.keys(req.query).length||req.body&&(typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).length)||!presenceSessionId(req.params.sessionId))return res.status(400).json({error:'invoice_presence_input_invalid'});
  try{await db.$transaction(async tx=>{
    const {invoice,now}=await context(tx,req);
    await tx.invoicePresenceLease.createMany({data:[{id:req.params.sessionId,organizationId:req.tenantId!,invoiceId:invoice.id,actorId:req.dbActorId!,mode:'viewing',lastSeenAt:now,expiresAt:now,closedAt:now}],skipDuplicates:true});
    const lease=await locked(tx,req.params.sessionId);assertOwned(lease,req);
    await tx.invoicePresenceLease.update({where:{id:lease!.id},data:{closedAt:lease!.closedAt??now,expiresAt:now}});
  });return res.status(204).end();}catch(error){return fail(res,error);}
});
export default router;
