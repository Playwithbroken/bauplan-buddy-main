export const INVOICE_PRESENCE_TTL_MS=30000;
export const INVOICE_PRESENCE_POLL_MS=5000;
export type InvoicePresenceMode='viewing'|'editing';
export const INVOICE_PRESENCE_FIELDS=['service','buyer_reference','payment','electronic_addresses','seller_contact'] as const;
export type InvoicePresenceField=typeof INVOICE_PRESENCE_FIELDS[number];
export const invoicePresenceField=(value:unknown):value is InvoicePresenceField=>typeof value==='string'&&(INVOICE_PRESENCE_FIELDS as readonly string[]).includes(value);
export const fieldForPresenceMode=(mode:InvoicePresenceMode,field:InvoicePresenceField|null)=>mode==='editing'?field:null;
export class InvoicePresenceError extends Error{constructor(message:string,public status=409){super(message);}}
export const presenceSessionId=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
export function parseInvoicePresenceInput(value:unknown,join:boolean){
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const row=value as Record<string,unknown>;
  if(Object.keys(row).some(key=>!(join?['sessionId','mode','activeField']:['sequence','mode','activeField']).includes(key))||typeof row.mode!=='string'||!['viewing','editing'].includes(row.mode))return null;
  const activeField=row.activeField??null;if(activeField!==null&&(!invoicePresenceField(activeField)||row.mode!=='editing'))return null;
  if(join?!presenceSessionId(row.sessionId):!Number.isSafeInteger(row.sequence)||Number(row.sequence)<1||Number(row.sequence)>1000000)return null;
  return{sessionId:join?row.sessionId as string:undefined,sequence:join?0:row.sequence as number,mode:row.mode as InvoicePresenceMode,activeField:activeField as InvoicePresenceField|null};
}
export function invoicePresenceMode(invoice:{status:string;currency:string;dispatches:unknown[]},requested:InvoicePresenceMode):InvoicePresenceMode{
  return requested==='editing'&&invoice.status==='DRAFT'&&invoice.currency==='EUR'&&!invoice.dispatches.length?'editing':'viewing';
}
export function invoicePresencePeers(rows:any[],self:string,now:Date){
  const grouped=new Map<string,{userId:string;name:string;mode:InvoicePresenceMode;expiresAt:string}>();
  const fields=new Map<string,Map<InvoicePresenceField,string>>();
  for(const row of rows){
    if(row.actorId===self||row.closedAt||row.expiresAt<=now||row.actor?.status!=='ACTIVE'||!['ADMIN','MANAGER'].includes(row.actor?.role)||!['viewing','editing'].includes(row.mode))continue;
    const name=[row.actor.firstName,row.actor.lastName].filter(value=>typeof value==='string').join(' ').replace(/[\u0000-\u001f\u007f]/g,'').replace(/\s+/g,' ').trim().slice(0,80)||'Mitarbeiter';
    const previous=grouped.get(row.actorId),next={userId:row.actorId,name,mode:row.mode as InvoicePresenceMode,expiresAt:row.expiresAt.toISOString()};
    if(!previous||previous.mode==='viewing'&&next.mode==='editing'||previous.mode===next.mode&&next.expiresAt>previous.expiresAt)grouped.set(row.actorId,next);
    if(row.mode==='editing'&&invoicePresenceField(row.activeField)){
      const active=fields.get(row.actorId)??new Map<InvoicePresenceField,string>(),previousExpiry=active.get(row.activeField);
      if(!previousExpiry||next.expiresAt>previousExpiry)active.set(row.activeField,next.expiresAt);fields.set(row.actorId,active);
    }
  }
  const values=[...grouped.values()].sort((a,b)=>a.mode===b.mode?a.name.localeCompare(b.name,'de'):a.mode==='editing'?-1:1);
  return{peers:values.slice(0,20).map(peer=>{
    const active=fields.get(peer.userId),activeFields=INVOICE_PRESENCE_FIELDS.filter(field=>active?.has(field)).map(field=>({field,expiresAt:active!.get(field)!}));
    return{...peer,...(activeFields.length?{activeFields}:{})};
  }),truncated:rows.length>80||values.length>20};
}
