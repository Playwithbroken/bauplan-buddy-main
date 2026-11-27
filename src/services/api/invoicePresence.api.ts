import {ApiError,apiClient} from '@/services/apiClient';
import { readDocumentPresenceOverview } from './documentPresenceOverview';
export type InvoicePresenceMode='viewing'|'editing';
export const INVOICE_PRESENCE_FIELD_LABELS={service:'Leistung',buyer_reference:'Käuferreferenz',payment:'Zahlung',electronic_addresses:'Elektronische Adressen',seller_contact:'Kontaktstelle'} as const;
export type InvoicePresenceField=keyof typeof INVOICE_PRESENCE_FIELD_LABELS;
export type InvoicePresenceData={schemaVersion:1;invoiceId:string;invoiceNumber:string;advisoryOnly:true;serverTime:string;pollMs:5000;ttlMs:30000;lease:{sessionId:string;sequence:number;mode:InvoicePresenceMode;expiresAt:string;activeField?:InvoicePresenceField|null};peers:Array<{userId:string;name:string;mode:InvoicePresenceMode;expiresAt:string;activeFields?:Array<{field:InvoicePresenceField;expiresAt:string}>}>;truncated:boolean};
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(value);
const text=(value:unknown,max:number):value is string=>typeof value==='string'&&Boolean(value.trim())&&value.length<=max;
const mode=(value:unknown):value is InvoicePresenceMode=>value==='viewing'||value==='editing';
const field=(value:unknown):value is InvoicePresenceField=>typeof value==='string'&&Object.prototype.hasOwnProperty.call(INVOICE_PRESENCE_FIELD_LABELS,value);
const time=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const invalid=()=>new ApiError('Die Mitarbeiteranzeige konnte nicht bestätigt werden.',502,'invoice_presence_response_invalid');
function read(raw:unknown,id:string,sessionId:string):InvoicePresenceData{
  const row=object(raw)&&'data'in raw?raw.data:raw;
  if(!object(row)||row.schemaVersion!==1||row.invoiceId!==id||!text(row.invoiceNumber,100)||row.advisoryOnly!==true||row.pollMs!==5000||row.ttlMs!==30000||!time(row.serverTime)||typeof row.truncated!=='boolean'||!object(row.lease)||row.lease.sessionId!==sessionId||!Number.isSafeInteger(row.lease.sequence)||Number(row.lease.sequence)<0||Number(row.lease.sequence)>1000000||!mode(row.lease.mode)||!Array.isArray(row.peers)||row.peers.length>20)throw invalid();
  const fresh=(value:unknown)=>time(value)&&Date.parse(value)>Date.parse(row.serverTime as string)&&Date.parse(value)<=Date.parse(row.serverTime as string)+30000;
  if(!fresh(row.lease.expiresAt)||row.peers.some(peer=>!object(peer)||!text(peer.userId,128)||!text(peer.name,80)||!mode(peer.mode)||!fresh(peer.expiresAt))||new Set(row.peers.map(peer=>peer.userId)).size!==row.peers.length)throw invalid();
  if(row.lease.activeField!=null&&(!field(row.lease.activeField)||row.lease.mode!=='editing'))throw invalid();
  for(const peer of row.peers)if(peer.activeFields!==undefined){
    if(!Array.isArray(peer.activeFields)||peer.activeFields.length>5||peer.activeFields.length&&peer.mode!=='editing'||peer.activeFields.some((active:unknown)=>!object(active)||!field(active.field)||!fresh(active.expiresAt)||Date.parse(active.expiresAt as string)>Date.parse(peer.expiresAt))||new Set(peer.activeFields.map((active:{field:unknown})=>active.field)).size!==peer.activeFields.length)throw invalid();
  }
  return row as InvoicePresenceData;
}
export const invoicePresenceApi={
  captureIdentity:()=>apiClient.captureIdentity(),
  overview: (ids: readonly string[], signal?: AbortSignal) => readDocumentPresenceOverview(apiClient, 'invoice', ids, signal, invalid),
  join:async(id:string,sessionId:string,state:InvoicePresenceMode,signal?:AbortSignal,activeField:InvoicePresenceField|null=null)=>{
    if(!uuid(sessionId)||!mode(state)||activeField!==null&&(!field(activeField)||state!=='editing'))throw invalid();const current=apiClient.captureIdentity();
    const response=await apiClient.post(`/invoices/${encodeURIComponent(id)}/presence`,{sessionId,mode:state,...(activeField?{activeField}:{})},{signal,retries:0,timeout:8000});if(!current())throw invalid();return read(response,id,sessionId);
  },
  heartbeat:async(id:string,sessionId:string,sequence:number,state:InvoicePresenceMode,signal?:AbortSignal,activeField:InvoicePresenceField|null=null)=>{
    if(!uuid(sessionId)||!Number.isSafeInteger(sequence)||sequence<1||sequence>1000000||!mode(state)||activeField!==null&&(!field(activeField)||state!=='editing'))throw invalid();const current=apiClient.captureIdentity();
    const response=await apiClient.patch(`/invoices/${encodeURIComponent(id)}/presence/${sessionId}`,{sequence,mode:state,...(activeField?{activeField}:{})},{signal,retries:0,timeout:8000});if(!current())throw invalid();return read(response,id,sessionId);
  },
  leave:async(id:string,sessionId:string,originalIdentity:()=>boolean)=>{
    if(!uuid(sessionId)||!originalIdentity())return;
    await apiClient.delete(`/invoices/${encodeURIComponent(id)}/presence/${sessionId}`,{retries:0,timeout:8000,keepalive:true});
  },
};
export function presenceNeedsNewSession(error:unknown){return error instanceof ApiError&&[404,409].includes(error.statusCode);}
