import {ApiError,apiClient} from '@/services/apiClient';
import type {DocumentPaper} from '@/domain/documentTemplates';
type XmlPreviewIssue={code:string;message:string};
export type XmlPreviewState={schemaVersion:1;invoiceId:string;invoiceNumber:string;dataSource:'SAVED_INVOICE';disposition:'DRAFT_PREVIEW_ONLY';exportAvailable:false;ready:boolean;fingerprint:string|null;detailsVersion:number|null;issues:XmlPreviewIssue[]};
export type XmlDraftResult={schemaVersion:1;invoiceId:string;invoiceNumber:string;fingerprint:string;detailsVersion:number;disposition:'DRAFT_PREVIEW_ONLY';exportAvailable:false;persisted:false;validatedAt:string;accepted:boolean;documentSha256:string;reportXmlSha256:string;reportHtmlSha256:string;policy:{standard:string;xrechnungVersion:string;validatorEngineVersion:string;validatorConfigurationRelease:string;cenRulesVersion:string;javaRuntimeVersion:string};errors:number;warnings:number;diagnostics:Array<{code:string;severity:'error'|'warning';message:string}>};
export type XmlArtifact={id:string;invoiceId:string;invoiceNumber:string;version:number;sourceFingerprint:string;detailsVersion:number;idempotencyKey:string;createdAt:string;manifestHash:string;validation:Omit<XmlDraftResult,'schemaVersion'|'invoiceId'|'invoiceNumber'|'fingerprint'|'detailsVersion'|'disposition'|'exportAvailable'|'persisted'>;disposition:'VALIDATED_XML_DRAFT';finalized:false;current:boolean};
export type XmlArtifactList={schemaVersion:1;invoiceId:string;invoiceNumber:string;records:XmlArtifact[]};
type XmlReleaseEvidence={artifactId:string;version:number;detailsVersion:number;validatedAt:string;warnings:number};
export type XmlReleaseReadiness={
  schemaVersion:1;invoiceId:string;invoiceNumber:string;checkedAt:string;releaseAvailable:false;issues:XmlPreviewIssue[];
} & (
  | {state:'SOURCE_BLOCKED'|'CHECKPOINT_MISSING'|'CHECKPOINT_STALE'|'CHECKPOINT_UNVERIFIED';evidence:null}
  | {state:'TECHNICAL_EVIDENCE_PRESENT';evidence:XmlReleaseEvidence}
);
export type ReleaseOrientation='portrait'|'landscape';
type ReleaseIdentity={invoiceId:string;invoiceNumber:string};
export type InvoiceReleased=ReleaseIdentity & {
  state:'RELEASED';releasedAt:string;artifactVersion:number;pdfSha256:string;xmlSha256:string;
};
export type InvoiceReleaseState=InvoiceReleased | (ReleaseIdentity & (
  | {state:'BLOCKED'|'UNAVAILABLE'}
  | {state:'READY';approvalHash:string;artifactVersion:number;warnings:number;amount:string;
     customer:string;taxTreatment:'STANDARD'|'REVERSE_CHARGE_13B';orientation:ReleaseOrientation}
));
export type CancellationDraftView=ReleaseIdentity & {
  schemaVersion:1;originalIssueDate:string;exportAvailable:boolean;
  partialDraftExists?:true;
  paymentHistoryEntries?:number;
  refundDueAmount?:string;
  output:{xmlSha256:string}|null;
  blocked:'UNAVAILABLE'|'PAYMENT_EXISTS'|'NOT_SENT'|'SOURCE_UNVERIFIED'|'ADVANCE_TRANSFER'|null;
  totals:{currency:'EUR';net:string;tax:string;gross:string}|null;
  draft:{id:string;reason:string;createdAt:string}|null;
  approval:{number:string;approvedAt:string}|null;
  approvalAvailable:boolean;
  booking:{bookingDate:string;bookedAt:string}|null;
  bookingAvailable:boolean;
};
export type CancellationDraftCheck=Pick<XmlDraftResult,'accepted'|'errors'|'warnings'|'diagnostics'|'exportAvailable'|'fingerprint'>&{draftId:string};
export type PartialCancellationView=ReleaseIdentity & {
  source:string;originalGross:string;reviewHash:string|null;
  positions:Array<{position:number;label:string;description?:string;quantity:string;unit:string;net:string}>;
  preview:{selected:number[];net:string;tax:string;gross:string;remainingGross:string}|null;
};
export type PartialCancellationDraftView=PartialCancellationView & {
  reviewHash:string;preview:NonNullable<PartialCancellationView['preview']>;
  draft:{id:string;reason:string;createdAt:string};
  approvalAvailable?:boolean;
  approval?:{number:string;approvedAt:string;xmlSha256:string}|null;
  bookingAvailable?:boolean;
  booking?:{date:string;bookedAt:string}|null;
  exportAvailable?:boolean;
};
export type PartialCancellationXmlCheck=Pick<XmlDraftResult,'accepted'|'errors'|'warnings'|'diagnostics'> & {
  document:Blob|null;approvalFingerprint:string|null;
};
export type SavePartialCancellationInput={reviewHash:string;selected:number[];reason:string};
const object=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const unwrap=(value:unknown)=>object(value)&&'data'in value?value.data:value;
const invalid=()=>new ApiError('Der XML-Prüfstand konnte nicht sicher gelesen werden.',502,'invoice_xml_preview_response_invalid');
const hash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const integer=(value:unknown,min=0):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=min&&value<=1000000;
const isoTime=(value:unknown):value is string=>typeof value==='string'&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const invoiceIdentity=(row:Record<string,unknown>,id:string)=>row.schemaVersion===1&&row.invoiceId===id&&typeof row.invoiceNumber==='string'&&Boolean(row.invoiceNumber.trim())&&row.invoiceNumber.length<=100;
const base=(row:Record<string,unknown>,id:string)=>invoiceIdentity(row,id)&&row.disposition==='DRAFT_PREVIEW_ONLY'&&row.exportAvailable===false;
function validIssues(value:unknown):value is XmlPreviewIssue[] {
  return Array.isArray(value)&&value.length<=30
    &&value.every(issue=>object(issue)&&typeof issue.code==='string'&&/^[a-z][a-z0-9_]{0,63}$/.test(issue.code)
      &&typeof issue.message==='string'&&Boolean(issue.message.trim())&&issue.message.length<=2000)
    &&new Set(value.map(issue=>issue.code)).size===value.length;
}
function preparation(raw:unknown,id:string):XmlPreviewState{
  const row=unwrap(raw);
  if(!object(row)||!base(row,id)||row.dataSource!=='SAVED_INVOICE'||typeof row.ready!=='boolean'||!validIssues(row.issues)
    ||row.detailsVersion!==null&&!integer(row.detailsVersion,1)
    ||(row.ready?!hash(row.fingerprint)||row.detailsVersion===null||row.issues.length!==0:row.fingerprint!==null||row.issues.length===0))throw invalid();
  return row as XmlPreviewState;
}
function result(raw:unknown,id:string,fingerprint:string):XmlDraftResult{
  const row=unwrap(raw);if(!object(row)||!base(row,id)||row.fingerprint!==fingerprint||!integer(row.detailsVersion,1)||row.persisted!==false||typeof row.accepted!=='boolean'||!hash(row.documentSha256)||!hash(row.reportXmlSha256)||!hash(row.reportHtmlSha256)||typeof row.validatedAt!=='string'||!Number.isFinite(Date.parse(row.validatedAt))||new Date(row.validatedAt).toISOString()!==row.validatedAt||!integer(row.errors)||!integer(row.warnings)||row.accepted&&row.errors!==0||!row.accepted&&row.errors===0||!Array.isArray(row.diagnostics)||row.diagnostics.length>50)throw invalid();
  const policy={standard:'EN16931',xrechnungVersion:'3.0.2',validatorEngineVersion:'1.6.3',validatorConfigurationRelease:'2026-08-31',cenRulesVersion:'1.3.16',javaRuntimeVersion:'21.0.12+8'};
  if(!object(row.policy)||Object.entries(policy).some(([key,value])=>(row.policy as Record<string,unknown>)[key]!==value)||row.diagnostics.some(value=>!object(value)||typeof value.code!=='string'||!/^[A-Za-z0-9_.:-]{1,100}$/.test(value.code)||!['error','warning'].includes(String(value.severity))||typeof value.message!=='string'||!value.message.trim()||value.message.length>1000))throw invalid();
  if(row.diagnostics.filter(value=>value.severity==='error').length>row.errors||row.diagnostics.filter(value=>value.severity==='warning').length>row.warnings)throw invalid();
  return row as XmlDraftResult;
}
const requestKey=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(value);
const positiveMoney=(value:unknown):value is string=>typeof value==='string'&&/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(value);
const cents=(value:string)=>BigInt(value.replace('.',''));
function readPartialCancellation(raw:unknown,id:string,request?:{source:string;selected:number[]},saved=false):PartialCancellationView{
  const row=unwrap(raw);
  if(!object(row)||!invoiceIdentity(row,id)||row.currency!=='EUR'||!hash(row.source)||!positiveMoney(row.originalGross)||row.originalGross==='0.00'
    ||!Array.isArray(row.positions)||row.positions.length<(saved?1:2)||row.positions.length>(saved?499:500))throw invalid();
  const draft=row.draft;
  if(saved?(!object(draft)||!requestKey(draft.id)||typeof draft.reason!=='string'||draft.reason.trim().length<8
    ||draft.reason.length>500||!isoTime(draft.createdAt)):draft!==undefined)throw invalid();
  const approval=row.approval;
  if(row.approvalAvailable!==undefined&&(!saved||typeof row.approvalAvailable!=='boolean')
    ||approval!==undefined&&(!saved||approval!==null&&(!object(draft)||!object(approval)
      ||approval.number!==`ST-TEIL-${draft.id}`||!isoTime(approval.approvedAt)||approval.approvedAt<String(draft.createdAt)
      ||!hash(approval.xmlSha256)||row.approvalAvailable!==false)))throw invalid();
  const booking=row.booking;
  if(row.bookingAvailable!==undefined&&(!saved||typeof row.bookingAvailable!=='boolean'
    ||row.bookingAvailable===true&&(!object(approval)||booking!==null))
    ||booking!==undefined&&(!saved||booking!==null&&(!object(approval)||!object(booking)
      ||!isoTime(booking.bookedAt)||booking.bookedAt<String(approval.approvedAt)||row.bookingAvailable!==false
      ||booking.date!==new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(booking.bookedAt)))))throw invalid();
  if(row.exportAvailable!==undefined&&(!saved||typeof row.exportAvailable!=='boolean'||row.exportAvailable&&!booking))throw invalid();
  const amounts=new Map<number,bigint>();
  for(const line of row.positions){
    if(!object(line)||!integer(line.position,1)||line.position>500||amounts.has(line.position)||!positiveMoney(line.net)||line.net==='0.00'
      ||typeof line.label!=='string'||!line.label.trim()||line.label.length>4000
      ||line.description!==undefined&&(typeof line.description!=='string'||!line.description.trim()||line.description.length>4000)
      ||typeof line.quantity!=='string'||!/^\d{1,10}(?:\.\d{1,8})?$/.test(line.quantity)||Number(line.quantity)<=0
      ||typeof line.unit!=='string'||!line.unit.trim()||line.unit.length>100)throw invalid();
    amounts.set(line.position,cents(line.net));
  }
  if(Array.from(amounts.values()).reduce((sum,value)=>sum+value,0n)>cents(row.originalGross))throw invalid();
  const preview=row.preview;
  if(request||saved){
    if(!hash(row.reviewHash)||!object(preview)||!Array.isArray(preview.selected)||!preview.selected.length
      ||preview.selected.some((position,index)=>!amounts.has(position)||index>0&&position<=preview.selected[index-1])
      ||(saved?preview.selected.length!==amounts.size:
        row.source!==request!.source||preview.selected.length>=amounts.size
        ||preview.selected.length!==request!.selected.length||preview.selected.some((position,index)=>position!==request!.selected[index]))
      ||!positiveMoney(preview.net)||!positiveMoney(preview.tax)||!positiveMoney(preview.gross)||!positiveMoney(preview.remainingGross)
      ||preview.gross==='0.00'||preview.remainingGross==='0.00'
      ||preview.selected.reduce((sum,position)=>sum+(amounts.get(position)??0n),0n)!==cents(preview.net)
      ||cents(preview.net)+cents(preview.tax)!==cents(preview.gross)
      ||cents(preview.gross)+cents(preview.remainingGross)!==cents(row.originalGross))throw invalid();
  }else if(preview!==null||row.reviewHash!==null)throw invalid();
  return row as PartialCancellationView;
}
function readCancellationDraft(raw:unknown,id:string):CancellationDraftView{
  const row=unwrap(raw);
  if(!object(row)||!invoiceIdentity(row,id)||typeof row.exportAvailable!=='boolean'
    ||typeof row.originalIssueDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(row.originalIssueDate)
    ||![null,'UNAVAILABLE','PAYMENT_EXISTS','NOT_SENT','SOURCE_UNVERIFIED','ADVANCE_TRANSFER'].includes(row.blocked as string|null))throw invalid();
  if(row.paymentHistoryEntries!==undefined&&(!integer(row.paymentHistoryEntries)||row.paymentHistoryEntries>1000))throw invalid();
  if(row.refundDueAmount!==undefined&&(typeof row.refundDueAmount!=='string'||!/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(row.refundDueAmount)))throw invalid();
  const draft=row.draft;
  if(draft!==null&&(!object(draft)||!requestKey(draft.id)||typeof draft.reason!=='string'||draft.reason.trim().length<8||draft.reason.length>500||!isoTime(draft.createdAt)))throw invalid();
  if(row.partialDraftExists!==undefined&&(row.partialDraftExists!==true||draft!==null))throw invalid();
  const approval=row.approval;
  if(typeof row.approvalAvailable!=='boolean'
    ||(row.approvalAvailable&&(row.blocked!==null||draft===null||approval!==null))
    ||(approval!==null&&(!object(draft)||!object(approval)||approval.number!==`ST-${draft.id}`||!isoTime(approval.approvedAt))))throw invalid();
  const booking=row.booking;
  if(typeof row.bookingAvailable!=='boolean'
    ||(row.bookingAvailable&&(approval===null||booking!==null||row.blocked!==null))
    ||(booking!==null&&(approval===null||row.blocked!==null||!object(booking)||typeof booking.bookingDate!=='string'
      ||!/^\d{4}-\d{2}-\d{2}$/.test(booking.bookingDate)||!isoTime(booking.bookedAt))))throw invalid();
  const output=row.output;
  if(row.exportAvailable?(!booking||!approval||!object(output)||!hash(output.xmlSha256)):output!==null)throw invalid();
  const totals=row.totals;
  if(row.blocked===null||draft!==null){
    if(!object(totals)||totals.currency!=='EUR'||[totals.net,totals.tax,totals.gross].some(value=>typeof value!=='string'||! /^(?:-\d{1,16}\.\d{2}|0\.00)$/.test(value))
      ||typeof totals.gross!=='string'||Number(totals.gross)>=0)throw invalid();
  }else if(totals!==null)throw invalid();
  if(object(totals)&&typeof row.refundDueAmount==='string'&&BigInt(row.refundDueAmount.replace('.',''))>-BigInt(String(totals.gross).replace('.','')))throw invalid();
  return row as CancellationDraftView;
}
function releaseReadiness(raw:unknown,id:string):XmlReleaseReadiness {
  const row=unwrap(raw);
  if(!object(row)||!invoiceIdentity(row,id)||row.releaseAvailable!==false||!isoTime(row.checkedAt)||!validIssues(row.issues))throw invalid();
  if(row.state==='TECHNICAL_EVIDENCE_PRESENT'){
    const evidence=row.evidence;
    if(row.issues.length||!object(evidence)||!requestKey(evidence.artifactId)||!integer(evidence.version,1)
      ||!integer(evidence.detailsVersion,1)||!isoTime(evidence.validatedAt)||evidence.validatedAt>row.checkedAt
      ||!integer(evidence.warnings))throw invalid();
  }else if(row.evidence!==null
    ||(row.state==='SOURCE_BLOCKED'?!row.issues.length:
      !['CHECKPOINT_MISSING','CHECKPOINT_STALE','CHECKPOINT_UNVERIFIED'].some(state=>state===row.state)||row.issues.length))throw invalid();
  return row as XmlReleaseReadiness;
}
function artifact(raw:unknown,id:string):XmlArtifact{
  if(!object(raw)||!requestKey(raw.id)||raw.invoiceId!==id||typeof raw.invoiceNumber!=='string'||!raw.invoiceNumber.trim()||raw.invoiceNumber.length>100||!integer(raw.version,1)||!integer(raw.detailsVersion,1)||!hash(raw.sourceFingerprint)||!hash(raw.manifestHash)||!requestKey(raw.idempotencyKey)||raw.disposition!=='VALIDATED_XML_DRAFT'||raw.finalized!==false||typeof raw.current!=='boolean'||!object(raw.validation)||raw.validation.accepted!==true||raw.createdAt!==raw.validation.validatedAt)throw invalid();
  result({...raw.validation,schemaVersion:1,invoiceId:id,invoiceNumber:raw.invoiceNumber,fingerprint:raw.sourceFingerprint,detailsVersion:raw.detailsVersion,disposition:'DRAFT_PREVIEW_ONLY',exportAvailable:false,persisted:false},id,raw.sourceFingerprint);
  return raw as XmlArtifact;
}
function readRelease(raw:unknown,id:string,orientation:ReleaseOrientation):InvoiceReleaseState {
  const row=unwrap(raw);
  if(!object(row)||!invoiceIdentity({...row,schemaVersion:1},id))throw invalid();
  if(row.state==='READY'){
    if(row.orientation!==orientation||!hash(row.approvalHash)||!integer(row.artifactVersion,1)||!integer(row.warnings)
      ||typeof row.amount!=='string'||!/^\d{1,16}\.\d{2}$/.test(row.amount)
      ||typeof row.customer!=='string'||!row.customer.trim()||row.customer.length>4000
      ||(row.taxTreatment!=='STANDARD'&&row.taxTreatment!=='REVERSE_CHARGE_13B'))throw invalid();
  }else if(row.state==='RELEASED'){
    if(!isoTime(row.releasedAt)||!integer(row.artifactVersion,1)||!hash(row.pdfSha256)||!hash(row.xmlSha256))throw invalid();
  }else if(row.state!=='BLOCKED'&&row.state!=='UNAVAILABLE')throw invalid();
  return row as InvoiceReleaseState;
}
const digestBytes=async(bytes:ArrayBuffer)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),value=>value.toString(16).padStart(2,'0')).join('');
async function verifyCancellationDownload(bytes:ArrayBuffer|Blob,xmlSha256:string,print:boolean,current:()=>boolean,signal?:AbortSignal){
  if(!current()||signal?.aborted)throw invalid();
  if(print){
    if(!(bytes instanceof Blob)||bytes.type!=='application/pdf'||bytes.size<5||bytes.size>20*1024*1024
      ||await bytes.slice(0,5).text()!=='%PDF-'||!current()||signal?.aborted)throw invalid();
    return bytes;
  }
  if(!(bytes instanceof ArrayBuffer)||!bytes.byteLength||bytes.byteLength>5*1024*1024
    ||await digestBytes(bytes)!==xmlSha256||!current()||signal?.aborted)throw invalid();
  return new Blob([bytes],{type:'application/xml'});
}
export const invoiceXmlPreviewApi={
  partialCancellation:async(id:string,signal:AbortSignal,request?:{source:string;selected:number[]})=>{
    const current=apiClient.captureIdentity();
    const response=await apiClient.get(`/invoices/${encodeURIComponent(id)}/cancellation-draft/partial-preview`,{
      signal,retries:0,timeout:10000,...(request?{params:{source:request.source,positions:request.selected.join(',')}}:{}),
    });
    if(!current())throw invalid();
    return readPartialCancellation(response,id,request);
  },
  partialCancellationDraft:async(id:string,signal:AbortSignal)=>{
    const current=apiClient.captureIdentity();
    const response=await apiClient.get(`/invoices/${encodeURIComponent(id)}/cancellation-draft/partial-draft`,{signal,retries:0,timeout:10000});
    if(!current())throw invalid();
    return readPartialCancellation(response,id,undefined,true) as PartialCancellationDraftView;
  },
  savePartialCancellationDraft:async(id:string,input:SavePartialCancellationInput,signal:AbortSignal)=>{
    const current=apiClient.captureIdentity();
    const response=await apiClient.post(`/invoices/${encodeURIComponent(id)}/cancellation-draft/partial-draft`,{
      ...input,confirmation:'SAVE_PARTIAL_CANCELLATION_DRAFT',
    },{signal,retries:0,timeout:15000});
    if(!current())throw invalid();
    const saved=readPartialCancellation(response,id,undefined,true) as PartialCancellationDraftView;
    if(saved.reviewHash!==input.reviewHash||saved.draft.reason!==input.reason
      ||saved.preview.selected.length!==input.selected.length||saved.preview.selected.some((position,index)=>position!==input.selected[index]))throw invalid();
    return saved;
  },
  checkPartialCancellationXml:async(draft:PartialCancellationDraftView,signal:AbortSignal):Promise<PartialCancellationXmlCheck>=>{
    const current=apiClient.captureIdentity();
    const row=unwrap(await apiClient.post(`/invoices/${encodeURIComponent(draft.invoiceId)}/cancellation-draft/partial-draft/check`,{
      draftId:draft.draft.id,reviewHash:draft.reviewHash,confirmation:'CHECK_PARTIAL_CANCELLATION_XML_DRAFT',
    },{signal,retries:0,timeout:75000}));
    if(!current()||!object(row)||!invoiceIdentity(row,draft.invoiceId)||row.invoiceNumber!==draft.invoiceNumber
      ||row.draftId!==draft.draft.id||row.reviewHash!==draft.reviewHash||!hash(row.documentSha256)
      ||typeof row.accepted!=='boolean'||!integer(row.errors)||!integer(row.warnings)||row.accepted!==(row.errors===0)
      ||(row.accepted?!hash(row.approvalFingerprint):row.approvalFingerprint!==null)
      ||!Array.isArray(row.diagnostics)||row.diagnostics.length>50||row.diagnostics.some(issue=>!object(issue)||typeof issue.code!=='string'
        ||!/^[A-Za-z0-9_.:-]{1,100}$/.test(issue.code)||!['error','warning'].includes(String(issue.severity))
        ||typeof issue.message!=='string'||!issue.message.trim()||issue.message.length>1000)
      ||row.diagnostics.filter(issue=>issue.severity==='error').length>row.errors
      ||row.diagnostics.filter(issue=>issue.severity==='warning').length>row.warnings)throw invalid();
    let document:Blob|null=null;
    if(row.accepted){
      if(typeof row.xml!=='string'||!row.xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')||row.xml.length>5*1024*1024)throw invalid();
      const bytes=new TextEncoder().encode(row.xml);
      if(bytes.byteLength>5*1024*1024||await digestBytes(bytes.buffer)!==row.documentSha256||!current()||signal.aborted)throw invalid();
      document=new Blob([bytes],{type:'application/xml'});
    }else if(row.xml!==null)throw invalid();
    return {accepted:row.accepted,errors:row.errors,warnings:row.warnings,diagnostics:row.diagnostics,document,
      approvalFingerprint:row.approvalFingerprint as string|null};
  },
  approvePartialCancellation:async(draft:PartialCancellationDraftView,fingerprint:string,signal:AbortSignal)=>{
    if(!hash(fingerprint))throw invalid();
    const current=apiClient.captureIdentity();
    const response=await apiClient.post(`/invoices/${encodeURIComponent(draft.invoiceId)}/cancellation-draft/partial-draft/approve`,{
      draftId:draft.draft.id,reviewHash:draft.reviewHash,fingerprint,confirmation:'APPROVE_PARTIAL_CANCELLATION',
    },{signal,retries:0,timeout:75000});
    if(!current()||signal.aborted)throw invalid();
    const approved=readPartialCancellation(response,draft.invoiceId,undefined,true) as PartialCancellationDraftView;
    if(!approved.approval||approved.draft.id!==draft.draft.id||approved.reviewHash!==draft.reviewHash
      ||approved.source!==draft.source||approved.invoiceNumber!==draft.invoiceNumber||approved.draft.reason!==draft.draft.reason)throw invalid();
    return approved;
  },
  bookPartialCancellation:async(draft:PartialCancellationDraftView,signal:AbortSignal)=>{
    if(!draft.approval||!draft.bookingAvailable)throw invalid();
    const current=apiClient.captureIdentity();
    const response=await apiClient.post(`/invoices/${encodeURIComponent(draft.invoiceId)}/cancellation-draft/partial-draft/book`,{
      draftId:draft.draft.id,number:draft.approval.number,reviewHash:draft.reviewHash,
      remainingGross:draft.preview.remainingGross,confirmation:'BOOK_PARTIAL_CANCELLATION',
    },{signal,retries:0,timeout:15000});
    if(!current()||signal.aborted)throw invalid();
    const booked=readPartialCancellation(response,draft.invoiceId,undefined,true) as PartialCancellationDraftView;
    if(!booked.booking||booked.approval?.number!==draft.approval.number||booked.approval.xmlSha256!==draft.approval.xmlSha256
      ||booked.draft.id!==draft.draft.id||booked.reviewHash!==draft.reviewHash||booked.source!==draft.source
      ||booked.invoiceNumber!==draft.invoiceNumber||booked.preview.remainingGross!==draft.preview.remainingGross)throw invalid();
    return booked;
  },
  downloadPartialCancellation:async(draft:PartialCancellationDraftView,signal:AbortSignal,print?:{orientation:ReleaseOrientation;paper:DocumentPaper})=>{
    const {approval}=draft;
    if(!draft.exportAvailable||!draft.booking||!approval||approval.number!==`ST-TEIL-${draft.draft.id}`||!hash(approval.xmlSha256))throw invalid();
    const current=apiClient.captureIdentity();
    const bytes=await apiClient.get<ArrayBuffer|Blob>(`/invoices/${encodeURIComponent(draft.invoiceId)}/cancellation-draft/partial-draft/document`,{
      params:{number:approval.number,sha256:approval.xmlSha256,...(print?{format:'pdf',...print}:{})},signal,retries:0,timeout:15000,
    });
    return verifyCancellationDownload(bytes,approval.xmlSha256,Boolean(print),current,signal);
  },
  cancellationDraft:async(id:string,signal?:AbortSignal)=>{
    const current=apiClient.captureIdentity();
    const response=await apiClient.get(`/invoices/${encodeURIComponent(id)}/cancellation-draft`,{signal,retries:0,timeout:10000});
    if(!current())throw invalid();
    return readCancellationDraft(response,id);
  },
  createCancellationDraft:async(id:string,reason:string,signal?:AbortSignal)=>{
    const current=apiClient.captureIdentity();
    const response=await apiClient.post(`/invoices/${encodeURIComponent(id)}/cancellation-draft`,{reason,confirmation:'CREATE_FULL_CANCELLATION_DRAFT'},{signal,retries:0,timeout:15000});
    if(!current())throw invalid();
    const view=readCancellationDraft(response,id);
    if(view.draft?.reason!==reason)throw invalid();
    return view;
  },
  checkCancellationDraft:async(id:string,draftId:string,signal?:AbortSignal)=>{
    if(!requestKey(draftId))throw invalid();
    const current=apiClient.captureIdentity();
    const response=await apiClient.post(`/invoices/${encodeURIComponent(id)}/cancellation-draft/check`,{draftId,confirmation:'CHECK_CANCELLATION_XML_DRAFT'},{signal,retries:0,timeout:75000});
    const row=unwrap(response);
    if(!current()||!object(row)||row.draftId!==draftId||!hash(row.fingerprint)||row.exportAvailable!==false||typeof row.accepted!=='boolean'
      ||!integer(row.errors)||!integer(row.warnings)||row.accepted!==(row.errors===0)||!Array.isArray(row.diagnostics)||row.diagnostics.length>50
      ||row.diagnostics.some(value=>!object(value)||typeof value.code!=='string'||!/^[A-Za-z0-9_.:-]{1,100}$/.test(value.code)||!['error','warning'].includes(String(value.severity))||typeof value.message!=='string'||!value.message.trim()||value.message.length>1000))throw invalid();
    return row as CancellationDraftCheck;
  },
  approveCancellationDraft:async(id:string,draftId:string,fingerprint:string,signal?:AbortSignal)=>{
    if(!requestKey(draftId)||!hash(fingerprint))throw invalid();
    const current=apiClient.captureIdentity();
    const response=await apiClient.post(`/invoices/${encodeURIComponent(id)}/cancellation-draft/approve`,{draftId,fingerprint,confirmation:'APPROVE_FULL_CANCELLATION'},{signal,retries:0,timeout:75000});
    if(!current())throw invalid();
    const view=readCancellationDraft(response,id);
    if(view.draft?.id!==draftId||!view.approval)throw invalid();
    return view;
  },
  bookCancellation:async(id:string,number:string,signal?:AbortSignal,expectedRefundDueAmount='0.00')=>{
    if(!/^ST-[0-9a-f-]{36}$/.test(number))throw invalid();
    if(!/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(expectedRefundDueAmount))throw invalid();
    const current=apiClient.captureIdentity();
    const response=await apiClient.post(`/invoices/${encodeURIComponent(id)}/cancellation-draft/book`,{number,confirmation:'BOOK_FULL_CANCELLATION',...(expectedRefundDueAmount!=='0.00'?{expectedRefundDueAmount}:{})},{signal,retries:0,timeout:15000});
    if(!current())throw invalid();
    const view=readCancellationDraft(response,id);
    if(!view.booking||view.approval?.number!==number||(view.refundDueAmount??'0.00')!==expectedRefundDueAmount)throw invalid();
    return view;
  },
  downloadCancellation:async(view:CancellationDraftView,signal?:AbortSignal,printOrientation?:ReleaseOrientation)=>{
    const {approval,booking,output}=view;
    if(!view.exportAvailable||!booking||!approval||!/^ST-[0-9a-f-]{36}$/.test(approval.number)||!hash(output?.xmlSha256))throw invalid();
    const current=apiClient.captureIdentity();
    const bytes=await apiClient.get<ArrayBuffer|Blob>(`/invoices/${encodeURIComponent(view.invoiceId)}/cancellation-draft/document`,{
      params:{number:approval.number,sha256:output.xmlSha256,...(printOrientation?{format:'pdf',orientation:printOrientation}:{})},
      signal,retries:0,timeout:15000,
    });
    return verifyCancellationDownload(bytes,output.xmlSha256,Boolean(printOrientation),current,signal);
  },
  release:async(id:string,orientation:ReleaseOrientation,signal?:AbortSignal)=>{
    const current=apiClient.captureIdentity();
    const raw=await apiClient.get(`/invoices/${encodeURIComponent(id)}/release`,{params:{orientation},signal,retries:0,timeout:10000});
    if(!current())throw invalid();
    return readRelease(raw,id,orientation);
  },
  approve:async(id:string,approvalHash:string,orientation:ReleaseOrientation,idempotencyKey:string,signal?:AbortSignal)=>{
    if(!hash(approvalHash)||!requestKey(idempotencyKey))throw invalid();
    const current=apiClient.captureIdentity();
    const raw=await apiClient.post(`/invoices/${encodeURIComponent(id)}/release`,{approvalHash,orientation,idempotencyKey,confirmation:'RELEASE_CHECKED_INVOICE'},{signal,retries:0,timeout:25000});
    if(!current())throw invalid();
    const view=readRelease(raw,id,orientation);
    if(view.state!=='RELEASED')throw invalid();
    return view;
  },
  downloadReleased:async(release:InvoiceReleased,format:'pdf'|'xml',signal?:AbortSignal)=>{
    const current=apiClient.captureIdentity();
    const bytes=await apiClient.get<ArrayBuffer>(`/invoices/${encodeURIComponent(release.invoiceId)}/release/${format}`,{signal,retries:0,timeout:15000});
    const digest=format==='pdf'?release.pdfSha256:release.xmlSha256;
    if(!current()||!(bytes instanceof ArrayBuffer)||!bytes.byteLength||bytes.byteLength>(format==='pdf'?20:5)*1024*1024
      ||await digestBytes(bytes)!==digest||!current())throw invalid();
    return new Blob([bytes],{type:format==='pdf'?'application/pdf':'application/xml'});
  },
  releaseReadiness:async(id:string,signal?:AbortSignal)=>{
    const current=apiClient.captureIdentity();
    const response=await apiClient.get(`/invoices/${encodeURIComponent(id)}/xml-release-readiness`,{signal,retries:0,timeout:10000});
    if(!current())throw invalid();
    return releaseReadiness(response,id);
  },
  prepare:async(id:string,signal?:AbortSignal)=>{const current=apiClient.captureIdentity();const response=await apiClient.get(`/invoices/${encodeURIComponent(id)}/xml-preview`,{signal,retries:0,timeout:10000});if(!current())throw invalid();return preparation(response,id);},
  check:async(id:string,fingerprint:string,signal?:AbortSignal)=>{if(!hash(fingerprint))throw invalid();const current=apiClient.captureIdentity();const response=await apiClient.post(`/invoices/${encodeURIComponent(id)}/xml-preview-check`,{expectedFingerprint:fingerprint,confirmation:'CHECK_INVOICE_XML_DRAFT'},{signal,retries:0,timeout:75000});if(!current())throw invalid();return result(response,id,fingerprint);},
  artifacts:async(id:string,signal?:AbortSignal,idempotencyKey?:string)=>{
    if(idempotencyKey!==undefined&&!requestKey(idempotencyKey))throw invalid();const current=apiClient.captureIdentity();
    const raw=unwrap(await apiClient.get(`/invoices/${encodeURIComponent(id)}/xml-artifacts`,{signal,retries:0,timeout:10000,...(idempotencyKey?{params:{idempotencyKey}}:{})}));if(!current())throw invalid();
    if(!object(raw)||raw.schemaVersion!==1||raw.invoiceId!==id||typeof raw.invoiceNumber!=='string'||!raw.invoiceNumber.trim()||!Array.isArray(raw.records)||raw.records.length>20)throw invalid();
    const records=raw.records.map(row=>artifact(row,id));
    if(records.some((row,index)=>row.invoiceNumber!==raw.invoiceNumber||idempotencyKey&&row.idempotencyKey!==idempotencyKey||index>0&&row.version>=records[index-1].version)||new Set(records.map(row=>row.id)).size!==records.length)throw invalid();
    return{schemaVersion:1,invoiceId:id,invoiceNumber:raw.invoiceNumber,records} as XmlArtifactList;
  },
  saveArtifact:async(id:string,fingerprint:string,idempotencyKey:string,signal?:AbortSignal)=>{
    if(!hash(fingerprint)||!requestKey(idempotencyKey))throw invalid();const current=apiClient.captureIdentity();
    const raw=unwrap(await apiClient.post(`/invoices/${encodeURIComponent(id)}/xml-artifacts`,{expectedFingerprint:fingerprint,idempotencyKey,confirmation:'SAVE_INVOICE_XML_CHECKPOINT'},{signal,retries:0,timeout:75000}));if(!current())throw invalid();const saved=artifact(raw,id);
    if(saved.sourceFingerprint!==fingerprint||saved.idempotencyKey!==idempotencyKey)throw invalid();return saved;
  },
  downloadArtifact:async(id:string,saved:XmlArtifact,signal?:AbortSignal)=>{
    artifact(saved,id);const current=apiClient.captureIdentity();
    const bytes=await apiClient.get<ArrayBuffer>(`/invoices/${encodeURIComponent(id)}/xml-artifacts/${encodeURIComponent(saved.id)}/document`,{params:{manifestHash:saved.manifestHash},signal,retries:0,timeout:15000});if(!current())throw invalid();
    if(!(bytes instanceof ArrayBuffer)||!bytes.byteLength||bytes.byteLength>5*1024*1024)throw invalid();
    const digest=await digestBytes(bytes);
    if(!current()||digest!==saved.validation.documentSha256)throw invalid();return new Blob([bytes],{type:'application/xml'});
  },
};
export function xmlPreviewError(error:unknown){const message=error instanceof Error?error.message:'';
  if(message.includes('stale'))return 'Der Belegstand hat sich geändert. Bitte die Datengrundlage neu laden und erneut prüfen.';
  if(message.includes('busy'))return 'Die externe Prüfung ist gerade belegt. Bitte später erneut starten.';
  if(message.includes('unavailable'))return 'Die externe Prüfung ist derzeit nicht verfügbar. Es liegt kein bestätigtes Prüfergebnis vor.';
  return 'Der Prüflauf wurde nicht bestätigt. Bitte die Datengrundlage neu laden und erneut prüfen.';
}
