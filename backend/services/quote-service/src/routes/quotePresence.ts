import {Router,type Response} from 'express';
import {getPrismaClient,Prisma,type QuotePresenceLease} from '@bauplan/database';
import type {OrganizationRequest} from '../middleware/organization';
import {requireQuotePipelinePermission} from '../middleware/quotePipelineAccess';
import {QUOTE_PRESENCE_TTL_MS,QUOTE_PRESENCE_POLL_MS,QuotePresenceError,quotePresenceMode,quotePresencePeers,parseQuotePresenceInput,presenceSessionId,fieldForPresenceMode,positionIdFromTarget,quotePresenceField,quotePositionField,type QuotePresenceMode} from '../domain/quotePresence';
export function createQuotePresenceRouter(db:ReturnType<typeof getPrismaClient>,isConverting:(id:string,tenant:string)=>boolean){
const router:Router=Router();
type PresenceRequest=OrganizationRequest&{dbActorId?:string};
const fail=(res:Response,error:unknown)=>error instanceof QuotePresenceError?res.status(error.status).json({error:error.message}):res.status(503).json({error:'quote_presence_unavailable'});
async function databaseNow(tx:Prisma.TransactionClient){const [clock]=await tx.$queryRaw<Array<{now:Date}>>(Prisma.sql`SELECT clock_timestamp() AS "now"`);return clock.now;}
const editingRoles = ['ADMIN', 'MANAGER', 'USER'] as const;
async function context(tx:Prisma.TransactionClient,req:PresenceRequest){
  // The gateway supplies the verified provider subject, not the internal User id.
  const mirror=await tx.user.findUnique({where:{supabaseId:req.header('x-user-id')??''},select:{id:true,organizationId:true}});
  if(!mirror||mirror.organizationId!==req.tenantId)throw new QuotePresenceError('quote_presence_permission',403);
  // Serialize this actor's leases and re-check membership after acquiring the lock.
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "User" WHERE "id"=${mirror.id} AND "organizationId"=${req.tenantId!} FOR UPDATE`);
  const actor=await tx.user.findFirst({where:{id:mirror.id,organizationId:req.tenantId!,status:'ACTIVE',role:{in:['ADMIN','MANAGER','USER']}},select:{role:true}});
  if(!actor||actor.role!==req.header('x-role'))throw new QuotePresenceError('quote_presence_permission',403);
  req.dbActorId=mirror.id;
  const quote=await tx.quote.findFirst({where:{id:req.params.id,organizationId:req.tenantId!},select:{id:true,number:true,status:true,dispatches:{take:1,select:{id:true}},projects:{take:1,select:{id:true}},nextRevision:{select:{id:true}},customerOrderConfirmation:{select:{id:true}}}});
  if(!quote)throw new QuotePresenceError('quote_not_found',404);
  const [clock]=await tx.$queryRaw<Array<{now:Date}>>(Prisma.sql`SELECT clock_timestamp() AS "now"`);
  await tx.quotePresenceLease.deleteMany({where:{organizationId:req.tenantId!,expiresAt:{lt:new Date(clock.now.getTime()-86400000)}}});
  return{quote,now:clock.now};
}
async function locked(tx:Prisma.TransactionClient,id:string){
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "QuotePresenceLease" WHERE "id"=${id} FOR UPDATE`);
  return tx.quotePresenceLease.findUnique({where:{id}});
}
function assertOwned(row:any,req:PresenceRequest){if(!row||row.organizationId!==req.tenantId||row.quoteId!==req.params.id||row.actorId!==req.dbActorId)throw new QuotePresenceError('quote_presence_session_missing',404);}
async function quoteTarget(tx: Prisma.TransactionClient, quoteId: string, mode: QuotePresenceMode, target: Parameters<typeof fieldForPresenceMode>[1]) {
  const field = fieldForPresenceMode(mode, target);
  const positionId = positionIdFromTarget(field);
  if (positionId === undefined) return field;
  const item = await tx.quoteItem.findFirst({ where: { quoteId, id: positionId }, select: { id: true } });
  return item ? field : null;
}
async function response(tx:Prisma.TransactionClient,req:PresenceRequest,quote:{id:string;number:string;status:string;dispatches:unknown[];projects:unknown[];nextRevision:unknown;customerOrderConfirmation:unknown},lease:QuotePresenceLease){
  const now=await databaseNow(tx);
  if(lease.expiresAt<=now)throw new QuotePresenceError('quote_presence_expired');
  const rows=await tx.quotePresenceLease.findMany({where:{organizationId:req.tenantId!,quoteId:quote.id,actorId:{not:req.dbActorId!},closedAt:null,expiresAt:{gt:now},actor:{status:'ACTIVE',role:{in:['ADMIN','MANAGER','USER']}}},include:{actor:{select:{firstName:true,lastName:true,status:true,role:true}}},orderBy:[{mode:'asc'},{lastSeenAt:'desc'}],take:81});
  const converting = isConverting(quote.id, req.tenantId!);
  const editable = quotePresenceMode(quote, 'editing', converting) === 'editing';
  const positions = new Set<string>();
  if (editable) {
    for (const field of [lease.activeField, ...rows.map(row => row.activeField)]) {
      const positionId = positionIdFromTarget(field);
      if (positionId !== undefined) positions.add(positionId);
    }
  }
  const items = positions.size ? await tx.quoteItem.findMany({
    where: { quoteId: quote.id, id: { in: [...positions] } }, select: { id: true },
  }) : [];
  const visiblePositions = new Set(items.map(item => item.id));
  const mode = quotePresenceMode(quote, lease.mode as QuotePresenceMode, converting);
  const ownPosition = positionIdFromTarget(lease.activeField);
  const activePositionId = mode === 'editing' && ownPosition !== undefined && visiblePositions.has(ownPosition) ? ownPosition : undefined;
  const activeField = activePositionId !== undefined ? 'positions'
    : mode === 'editing' && quotePresenceField(lease.activeField) ? lease.activeField : null;
  const activePositionField = activePositionId !== undefined && quotePositionField(lease.activePositionField)
    ? lease.activePositionField : undefined;
  return {
    schemaVersion: 1, quoteId: quote.id, quoteNumber: quote.number, advisoryOnly: true,
    serverTime: now.toISOString(), pollMs: QUOTE_PRESENCE_POLL_MS, ttlMs: QUOTE_PRESENCE_TTL_MS,
    lease: { sessionId: lease.id, sequence: lease.sequence, mode, activeField, activePositionId, activePositionField, expiresAt: lease.expiresAt.toISOString() },
    ...quotePresencePeers(rows.map(row => ({ ...row, mode: editable ? row.mode : 'viewing' })), req.dbActorId!, now, visiblePositions),
  };
}
router.post('/presence-overview', requireQuotePipelinePermission('QUOTE_DRAFT_UPDATE'), async (req: OrganizationRequest, res) => {
  res.set('Cache-Control', 'private, no-store');
  const quoteIds: unknown = req.body?.quoteIds;
  if (!Array.isArray(quoteIds) || !quoteIds.length || quoteIds.length > 50
    || !quoteIds.every(id => typeof id === 'string' && id.length <= 120 && id.trim().length > 0)
    || new Set(quoteIds).size !== quoteIds.length
    || Object.keys(req.body).length !== 1) {
    return res.status(400).json({ error: 'quote_presence_overview_invalid' });
  }

  try {
    const organizationId = req.tenantId!;
    const actor = await db.user.findFirst({
      where: {
        supabaseId: req.header('x-user-id') ?? '', organizationId, status: 'ACTIVE',
        role: { in: [...editingRoles] },
      },
      select: { id: true, role: true },
    });
    if (!actor || actor.role !== req.header('x-role')) {
      throw new QuotePresenceError('quote_presence_permission', 403);
    }

    const now = await databaseNow(db);
    const quotes = await db.quote.findMany({
      where: {
        organizationId, id: { in: quoteIds }, status: 'DRAFT', dispatches: { none: {} },
        projects: { none: {} }, nextRevision: null, customerOrderConfirmation: null,
      },
      select: {
        id: true,
        presenceLeases: {
          where: {
            organizationId, mode: 'editing', actorId: { not: actor.id }, closedAt: null,
            expiresAt: { gt: now }, actor: { status: 'ACTIVE', role: { in: [...editingRoles] } },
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
    const activeQuotes = quotes.flatMap(quote => {
      if (!quote.presenceLeases.length || isConverting(quote.id, organizationId)) return [];
      const { peers } = quotePresencePeers(quote.presenceLeases, actor.id, serverTime);
      const editors = peers.slice(0, 3).map(({ userId, name, expiresAt }) => ({ userId, name, expiresAt }));
      return editors.length ? [{ quoteId: quote.id, editors }] : [];
    });
    return res.json({ success: true, data: { schemaVersion: 1, serverTime: serverTime.toISOString(), quotes: activeQuotes } });
  } catch (error) {
    return fail(res, error);
  }
});
router.post('/:id/presence',requireQuotePipelinePermission('QUOTE_DRAFT_UPDATE'),async(req:PresenceRequest,res)=>{
  res.set('Cache-Control','private, no-store');const input=parseQuotePresenceInput(req.body,true);
  if(Object.keys(req.query).length||!input)return res.status(400).json({error:'quote_presence_input_invalid'});
  try{const data=await db.$transaction(async tx=>{
    const {quote,now}=await context(tx,req);
    const existing=await tx.quotePresenceLease.findUnique({where:{id:input.sessionId!}});
    if(!existing&&await tx.quotePresenceLease.count({where:{organizationId:req.tenantId!,actorId:req.dbActorId!,quoteId:quote.id,closedAt:null,expiresAt:{gt:now}}})>=4)throw new QuotePresenceError('quote_presence_limit',429);
    const mode=quotePresenceMode(quote,input.mode,isConverting(quote.id,req.tenantId!));
    const activeField = await quoteTarget(tx, quote.id, mode, input.activeField);
    const activePositionField = positionIdFromTarget(activeField) ? input.activePositionField ?? null : null;
    await tx.quotePresenceLease.createMany({data:[{id:input.sessionId!,organizationId:req.tenantId!,quoteId:quote.id,actorId:req.dbActorId!,mode,activeField,activePositionField,lastSeenAt:now,expiresAt:new Date(now.getTime()+QUOTE_PRESENCE_TTL_MS)}],skipDuplicates:true});
    const lease=await locked(tx,input.sessionId!);assertOwned(lease,req);
    if(lease!.closedAt||lease!.expiresAt<=await databaseNow(tx))throw new QuotePresenceError('quote_presence_expired');
    return response(tx,req,quote,lease!);
  });return res.json({data});}catch(error){return fail(res,error);}
});
router.patch('/:id/presence/:sessionId',requireQuotePipelinePermission('QUOTE_DRAFT_UPDATE'),async(req:PresenceRequest,res)=>{
  res.set('Cache-Control','private, no-store');const input=parseQuotePresenceInput(req.body,false);
  if(Object.keys(req.query).length||!input||!presenceSessionId(req.params.sessionId))return res.status(400).json({error:'quote_presence_input_invalid'});
  try{const data=await db.$transaction(async tx=>{
    const {quote}=await context(tx,req),row=await locked(tx,req.params.sessionId);assertOwned(row,req);const now=await databaseNow(tx);
    if(row!.closedAt||row!.expiresAt<=now)throw new QuotePresenceError('quote_presence_expired');
    const mode=quotePresenceMode(quote,input.mode,isConverting(quote.id,req.tenantId!));
    let lease = row!;
    if (input.sequence > lease.sequence) {
      const activeField = await quoteTarget(tx, quote.id, mode, input.activeField);
      const activePositionField = positionIdFromTarget(activeField) ? input.activePositionField ?? null : null;
      lease = await tx.quotePresenceLease.update({
        where: { id: lease.id },
        data: { sequence: input.sequence, mode, activeField, activePositionField, lastSeenAt: now, expiresAt: new Date(now.getTime() + QUOTE_PRESENCE_TTL_MS) },
      });
    }
    return response(tx,req,quote,lease);
  });return res.json({data});}catch(error){return fail(res,error);}
});
router.delete('/:id/presence/:sessionId',requireQuotePipelinePermission('QUOTE_DRAFT_UPDATE'),async(req:PresenceRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  if(Object.keys(req.query).length||req.body&&(typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).length)||!presenceSessionId(req.params.sessionId))return res.status(400).json({error:'quote_presence_input_invalid'});
  try{await db.$transaction(async tx=>{
    const {quote,now}=await context(tx,req);
    await tx.quotePresenceLease.createMany({data:[{id:req.params.sessionId,organizationId:req.tenantId!,quoteId:quote.id,actorId:req.dbActorId!,mode:'viewing',lastSeenAt:now,expiresAt:now,closedAt:now}],skipDuplicates:true});
    const lease=await locked(tx,req.params.sessionId);assertOwned(lease,req);
    await tx.quotePresenceLease.update({where:{id:lease!.id},data:{closedAt:lease!.closedAt??now,expiresAt:now,activeField:null,activePositionField:null}});
  });return res.status(204).end();}catch(error){return fail(res,error);}
});
return router;
}
