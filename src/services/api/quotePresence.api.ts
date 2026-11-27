import {ApiError,apiClient} from '@/services/apiClient';
import { readDocumentPresenceOverview } from './documentPresenceOverview';
export type QuotePresenceMode='viewing'|'editing';
export const QUOTE_PRESENCE_FIELD_LABELS={reference:'Angebotsbezug',positions:'Positionen',conditions:'Konditionen'} as const;
export type QuotePresenceField=keyof typeof QUOTE_PRESENCE_FIELD_LABELS;
type PositionTarget = `position:${string}`;
export const quotePositionFieldLabels = {
  title: 'Überschrift', description: 'Leistungsbeschreibung', quantity: 'Menge',
  unit: 'Einheit', price: 'Basispreis', adjustment: 'Preisanpassung', percent: 'Prozent',
} as const;
export type QuotePositionField = keyof typeof quotePositionFieldLabels;
type PositionFieldTarget = `position-field:${QuotePositionField}:${string}`;
export type QuotePresenceTarget = QuotePresenceField | PositionTarget | PositionFieldTarget;
export type QuotePresenceData={schemaVersion:1;quoteId:string;quoteNumber:string;advisoryOnly:true;serverTime:string;pollMs:5000;ttlMs:30000;lease:{sessionId:string;sequence:number;mode:QuotePresenceMode;expiresAt:string;activeField?:QuotePresenceTarget|null};peers:Array<{userId:string;name:string;mode:QuotePresenceMode;expiresAt:string;activeFields?:Array<{field:QuotePresenceTarget;expiresAt:string}>}>;truncated:boolean};
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
const text=(value:unknown,max:number):value is string=>typeof value==='string'&&Boolean(value.trim())&&value.length<=max;
const mode=(value:unknown):value is QuotePresenceMode=>value==='viewing'||value==='editing';
const field=(value:unknown):value is QuotePresenceField=>typeof value==='string'&&Object.prototype.hasOwnProperty.call(QUOTE_PRESENCE_FIELD_LABELS,value);
const time=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const invalid=()=>new ApiError('Die Mitarbeiteranzeige konnte nicht bestätigt werden.',502,'quote_presence_response_invalid');
const positionField = (value: unknown): value is QuotePositionField =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(quotePositionFieldLabels, value);

export function quotePositionTarget(id: unknown, detail?: QuotePositionField): PositionTarget | PositionFieldTarget | undefined {
  // eslint-disable-next-line no-control-regex -- Control characters are explicitly invalid in position identifiers.
  if (typeof id !== 'string' || !id.trim() || id.length > 100 || /[\u0000-\u001f\u007f]/.test(id)) return undefined;
  return detail === undefined ? `position:${id}` : `position-field:${detail}:${id}`;
}

function readPositionTarget(target: string): { id: string; detail?: QuotePositionField } | undefined {
  if (target.startsWith('position:')) {
    const id = target.slice('position:'.length);
    return quotePositionTarget(id) ? { id } : undefined;
  }
  if (target.startsWith('position-field:')) {
    const key = target.slice('position-field:'.length);
    const separator = key.indexOf(':');
    if (separator < 1) return undefined;
    const detail = key.slice(0, separator);
    const id = key.slice(separator + 1);
    if (positionField(detail) && quotePositionTarget(id)) return { id, detail };
  }
  return undefined;
}

export function quotePositionTargetLabel(target: string) {
  const position = readPositionTarget(target);
  if (!position) return undefined;
  return position.detail ? quotePositionFieldLabels[position.detail] : 'Angebotsposition';
}

function focusBody(target: QuotePresenceTarget | null, state: QuotePresenceMode) {
  if (target === null) return {};
  if (state !== 'editing') throw invalid();
  if (field(target)) return { activeField: target };
  const position = typeof target === 'string' ? readPositionTarget(target) : undefined;
  if (!position) throw invalid();
  return {
    activeField: 'positions', activePositionId: position.id,
    ...(position.detail ? { activePositionField: position.detail } : {}),
  };
}
function read(raw:unknown,id:string,sessionId:string):QuotePresenceData{
  const row=object(raw)&&'data'in raw?raw.data:raw;
  if(!object(row)||row.schemaVersion!==1||row.quoteId!==id||!text(row.quoteNumber,100)||row.advisoryOnly!==true||row.pollMs!==5000||row.ttlMs!==30000||!time(row.serverTime)||typeof row.truncated!=='boolean'||!object(row.lease)||row.lease.sessionId!==sessionId||!Number.isSafeInteger(row.lease.sequence)||Number(row.lease.sequence)<0||Number(row.lease.sequence)>1000000||!mode(row.lease.mode)||!Array.isArray(row.peers)||row.peers.length>20)throw invalid();
  const fresh=(value:unknown)=>time(value)&&Date.parse(value)>Date.parse(row.serverTime as string)&&Date.parse(value)<=Date.parse(row.serverTime as string)+30000;
  if(!fresh(row.lease.expiresAt)||row.peers.some(peer=>!object(peer)||!text(peer.userId,128)||!text(peer.name,80)||!mode(peer.mode)||!fresh(peer.expiresAt))||new Set(row.peers.map(peer=>peer.userId)).size!==row.peers.length)throw invalid();
  if(row.lease.activeField!=null&&(!field(row.lease.activeField)||row.lease.mode!=='editing'))throw invalid();
  for(const peer of row.peers)if(peer.activeFields!==undefined){
    if(!Array.isArray(peer.activeFields)||peer.activeFields.length>3||peer.activeFields.length&&peer.mode!=='editing'||peer.activeFields.some((active:unknown)=>!object(active)||!field(active.field)||!fresh(active.expiresAt)||Date.parse(active.expiresAt as string)>Date.parse(peer.expiresAt))||new Set(peer.activeFields.map((active:{field:unknown})=>active.field)).size!==peer.activeFields.length)throw invalid();
  }
  const data = row as QuotePresenceData;
  const ownPosition = row.lease.activePositionId;
  const ownDetail = row.lease.activePositionField;
  let lease = data.lease;
  if (ownDetail !== undefined && (ownPosition === undefined || !positionField(ownDetail))) throw invalid();
  if (ownPosition !== undefined) {
    const target = quotePositionTarget(ownPosition, positionField(ownDetail) ? ownDetail : undefined);
    if (!target || data.lease.mode !== 'editing' || data.lease.activeField !== 'positions') throw invalid();
    lease = { ...data.lease, activeField: target };
  }
  const peers = row.peers.map((peer, index) => {
    const current = data.peers[index];
    if (peer.activePositions === undefined && peer.positionAreaExpiresAt === undefined) return current;
    const area = current.activeFields?.find(active => active.field === 'positions');
    if (current.mode !== 'editing' || !area || !Array.isArray(peer.activePositions)
      || peer.activePositions.length === 0 || peer.activePositions.length > 4) throw invalid();
    const targets = new Set<string>();
    const markers = peer.activePositions.flatMap((item: unknown) => {
      if (!object(item) || !time(item.expiresAt) || !fresh(item.expiresAt)
        || Date.parse(item.expiresAt) > Date.parse(area.expiresAt)) throw invalid();
      const target = quotePositionTarget(item.positionId);
      if (!target || targets.has(target)) throw invalid();
      targets.add(target);
      if (item.fields === undefined) {
        if (item.rowExpiresAt !== undefined) throw invalid();
        return [{ field: target, expiresAt: item.expiresAt }];
      }
      if (!Array.isArray(item.fields) || item.fields.length === 0 || item.fields.length > 4) throw invalid();
      const positionExpiry = Date.parse(item.expiresAt);
      const seen = new Set<QuotePositionField>();
      const precise = item.fields.map((cell: unknown) => {
        if (!object(cell) || !positionField(cell.field) || seen.has(cell.field) || !time(cell.expiresAt)
          || !fresh(cell.expiresAt) || Date.parse(cell.expiresAt) > positionExpiry) throw invalid();
        seen.add(cell.field);
        return { field: quotePositionTarget(item.positionId, cell.field)!, expiresAt: cell.expiresAt };
      });
      if (item.rowExpiresAt !== undefined) {
        const expiry = item.rowExpiresAt;
        if (!time(expiry) || !fresh(expiry) || Date.parse(expiry) > positionExpiry) throw invalid();
        precise.push({ field: target, expiresAt: expiry });
      }
      return precise;
    });
    if (markers.length > 4) throw invalid();
    const activeFields = (current.activeFields ?? []).filter(active => active.field !== 'positions');
    if (peer.positionAreaExpiresAt !== undefined) {
      const expiry = peer.positionAreaExpiresAt;
      if (!time(expiry) || !fresh(expiry) || Date.parse(expiry) > Date.parse(area.expiresAt)) throw invalid();
      activeFields.push({ field: 'positions', expiresAt: expiry });
    }
    return { userId: current.userId, name: current.name, mode: current.mode, expiresAt: current.expiresAt,
      activeFields: [...activeFields, ...markers] };
  });
  return { ...data, lease, peers };
}
export const quotePresenceApi={
  captureIdentity:()=>apiClient.captureIdentity(),
  overview: (ids: readonly string[], signal?: AbortSignal) => readDocumentPresenceOverview(apiClient, 'quote', ids, signal, invalid),
  join:async(id:string,sessionId:string,state:QuotePresenceMode,signal?:AbortSignal,activeField:QuotePresenceTarget|null=null)=>{
    if(!uuid(sessionId)||!mode(state))throw invalid();const current=apiClient.captureIdentity();
    const response=await apiClient.post(`/quotes/${encodeURIComponent(id)}/presence`,{sessionId,mode:state,...focusBody(activeField,state)},{signal,retries:0,timeout:8000});if(!current())throw invalid();return read(response,id,sessionId);
  },
  heartbeat:async(id:string,sessionId:string,sequence:number,state:QuotePresenceMode,signal?:AbortSignal,activeField:QuotePresenceTarget|null=null)=>{
    if(!uuid(sessionId)||!Number.isSafeInteger(sequence)||sequence<1||sequence>1000000||!mode(state))throw invalid();const current=apiClient.captureIdentity();
    const response=await apiClient.patch(`/quotes/${encodeURIComponent(id)}/presence/${sessionId}`,{sequence,mode:state,...focusBody(activeField,state)},{signal,retries:0,timeout:8000});if(!current())throw invalid();return read(response,id,sessionId);
  },
  leave:async(id:string,sessionId:string,originalIdentity:()=>boolean)=>{
    if(!uuid(sessionId)||!originalIdentity())return;
    await apiClient.delete(`/quotes/${encodeURIComponent(id)}/presence/${sessionId}`,{retries:0,timeout:8000,keepalive:true});
  },
};
export function presenceNeedsNewSession(error:unknown){return error instanceof ApiError&&[404,409].includes(error.statusCode);}
