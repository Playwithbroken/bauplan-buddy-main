export const QUOTE_PRESENCE_TTL_MS=30000;
export const QUOTE_PRESENCE_POLL_MS=5000;
export type QuotePresenceMode='viewing'|'editing';
export const QUOTE_PRESENCE_FIELDS=['reference','positions','conditions'] as const;
export type QuotePresenceField=typeof QUOTE_PRESENCE_FIELDS[number];
export const quotePresenceField=(value:unknown):value is QuotePresenceField=>typeof value==='string'&&(QUOTE_PRESENCE_FIELDS as readonly string[]).includes(value);
type PositionTarget = `position:${string}`;
const positionFields = ['title', 'description', 'quantity', 'unit', 'price', 'adjustment', 'percent'] as const;
type PositionField = typeof positionFields[number];
export const quotePositionField = (value: unknown): value is PositionField =>
  positionFields.some(field => field === value);
export const quotePositionId = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 100 && !!value.trim() && !/[\u0000-\u001f\u007f]/.test(value);
export function positionIdFromTarget(target: unknown) {
  if (typeof target !== 'string' || !target.startsWith('position:')) return undefined;
  const id = target.slice('position:'.length);
  return quotePositionId(id) ? id : undefined;
}
export const fieldForPresenceMode = (mode: QuotePresenceMode, field: QuotePresenceField | PositionTarget | null) =>
  mode === 'editing' ? field : null;
export class QuotePresenceError extends Error{constructor(message:string,public status=409){super(message);}}
export const presenceSessionId=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
export function parseQuotePresenceInput(value:unknown,join:boolean){
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const row=value as Record<string,unknown>;
  const keys = [join ? 'sessionId' : 'sequence', 'mode', 'activeField', 'activePositionId', 'activePositionField'];
  if (Object.keys(row).some(key => !keys.includes(key)) || (row.mode !== 'viewing' && row.mode !== 'editing')) return null;
  const activeField=row.activeField??null;if(activeField!==null&&(!quotePresenceField(activeField)||row.mode!=='editing'))return null;
  const positionId = row.activePositionId;
  if (positionId !== undefined && (!quotePositionId(positionId) || activeField !== 'positions')) return null;
  const positionField = row.activePositionField;
  if (positionField !== undefined && (positionId === undefined || !quotePositionField(positionField))) return null;
  if(join?!presenceSessionId(row.sessionId):!Number.isSafeInteger(row.sequence)||Number(row.sequence)<1||Number(row.sequence)>1000000)return null;
  const target = typeof positionId === 'string' ? `position:${positionId}` as const : activeField as QuotePresenceField | null;
  return {
    sessionId: join ? row.sessionId as string : undefined,
    sequence: join ? 0 : row.sequence as number,
    mode: row.mode as QuotePresenceMode,
    activeField: target,
    ...(quotePositionField(positionField) ? { activePositionField: positionField } : {}),
  };
}
export function quotePresenceMode(quote:{status:string;dispatches:unknown[];projects:unknown[];nextRevision:unknown;customerOrderConfirmation:unknown},requested:QuotePresenceMode,converting=false):QuotePresenceMode{
  return requested==='editing'&&quote.status==='DRAFT'&&!quote.dispatches.length&&!quote.projects.length&&!quote.nextRevision&&!quote.customerOrderConfirmation&&!converting?'editing':'viewing';
}
export function quotePresencePeers(rows:any[],self:string,now:Date,allowedPositions: ReadonlySet<string> = new Set()){
  const grouped=new Map<string,{userId:string;name:string;mode:QuotePresenceMode;expiresAt:string}>();
  const fields=new Map<string,Map<QuotePresenceField,string>>();
  type PositionActivity = { expiresAt: string; rowExpiresAt?: string; fields: Map<PositionField, string> };
  const positions = new Map<string, Map<string, PositionActivity>>();
  const positionArea = new Map<string, string>();
  for(const row of rows){
    if(row.actorId===self||row.closedAt||row.expiresAt<=now||row.actor?.status!=='ACTIVE'||!['ADMIN','MANAGER','USER'].includes(row.actor?.role)||!['viewing','editing'].includes(row.mode))continue;
    const name=[row.actor.firstName,row.actor.lastName].filter(value=>typeof value==='string').join(' ').replace(/[\u0000-\u001f\u007f]/g,'').replace(/\s+/g,' ').trim().slice(0,80)||'Mitarbeiter';
    const previous=grouped.get(row.actorId),next={userId:row.actorId,name,mode:row.mode as QuotePresenceMode,expiresAt:row.expiresAt.toISOString()};
    if(!previous||previous.mode==='viewing'&&next.mode==='editing'||previous.mode===next.mode&&next.expiresAt>previous.expiresAt)grouped.set(row.actorId,next);
    if (row.mode !== 'editing') continue;
    const positionId = positionIdFromTarget(row.activeField);
    if (positionId !== undefined && !allowedPositions.has(positionId)) continue;
    const area = positionId === undefined ? row.activeField : 'positions';
    if (!quotePresenceField(area)) continue;
    const active = fields.get(row.actorId) ?? new Map<QuotePresenceField, string>();
    const previousExpiry = active.get(area);
    if (!previousExpiry || next.expiresAt > previousExpiry) active.set(area, next.expiresAt);
    fields.set(row.actorId, active);
    if (positionId !== undefined) {
      const byId = positions.get(row.actorId) ?? new Map<string, PositionActivity>();
      const activity: PositionActivity = byId.get(positionId) ?? { expiresAt: next.expiresAt, fields: new Map() };
      if (next.expiresAt > activity.expiresAt) activity.expiresAt = next.expiresAt;
      if (quotePositionField(row.activePositionField)) {
        const expiry = activity.fields.get(row.activePositionField);
        if (!expiry || next.expiresAt > expiry) activity.fields.set(row.activePositionField, next.expiresAt);
      } else if (!activity.rowExpiresAt || next.expiresAt > activity.rowExpiresAt) {
        activity.rowExpiresAt = next.expiresAt;
      }
      byId.set(positionId, activity);
      positions.set(row.actorId, byId);
    } else if (area === 'positions') {
      const expiry = positionArea.get(row.actorId);
      if (!expiry || next.expiresAt > expiry) positionArea.set(row.actorId, next.expiresAt);
    }
  }
  const values=[...grouped.values()].sort((a,b)=>a.mode===b.mode?a.name.localeCompare(b.name,'de'):a.mode==='editing'?-1:1);
  return{peers:values.slice(0,20).map(peer=>{
    const active=fields.get(peer.userId),activeFields=QUOTE_PRESENCE_FIELDS.filter(field=>active?.has(field)).map(field=>({field,expiresAt:active!.get(field)!}));
    const activePositions = [...(positions.get(peer.userId) ?? [])].map(([positionId, activity]) => ({
      positionId, expiresAt: activity.expiresAt,
      ...(activity.fields.size ? {
        rowExpiresAt: activity.rowExpiresAt,
        fields: [...activity.fields].map(([field, expiresAt]) => ({ field, expiresAt })),
      } : {}),
    }));
    const positionAreaExpiresAt = positionArea.get(peer.userId);
    return {
      ...peer,
      ...(activeFields.length ? { activeFields } : {}),
      ...(activePositions.length ? { activePositions, positionAreaExpiresAt } : {}),
    };
  }),truncated:rows.length>80||values.length>20};
}
