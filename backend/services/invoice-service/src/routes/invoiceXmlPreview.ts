import {Router} from 'express';
import {getPrismaClient,Prisma} from '@bauplan/database';
import {parseSameDayAdvanceEvidence} from '@bauplan/common';
import {type OrganizationRequest,requireInvoiceRole} from '../middleware/organization';
import {EInvoiceDetailsError,eInvoiceDetailsHash,latestEInvoiceDetails} from '../domain/invoiceEInvoiceDetails';
import {buildInvoiceXmlPreview,cancellationReason} from '../domain/invoiceXmlPreview';
import {currentInvoiceXmlPreview} from '../domain/invoiceFinalPaymentOutput';
import {saveOrderAdvanceTransfers} from '../domain/orderAdvanceTransfer';
import {finalAdvanceBasisFromItems} from '../domain/orderAdvancePayments';
import {ChainError,chainHash} from '../domain/customerOrderConfirmation';
import {calculateFinalAdvanceRevision,finalAdvanceReconciliationView,readFinalAdvanceReconciliation,reconcileFinalAdvanceBasis,reconciliationHash} from '../domain/finalAdvanceReconciliation';
import {berlinToday,paymentBalance,paymentLimit} from '../domain/invoicePayments';
import {invoiceXmlCalculation,xmlOrderConfirmationInclude} from '../domain/invoiceXmlCalculation';
import {partialCancellationNumber,partialCancellationNumberPattern,partialCancellationPreview,partialCancellationSelection} from '../domain/invoicePartialCancellation';
import {buildInvoiceDispatchSnapshot,cancellationDispatchSnapshot,cancellationInvoiceEmailEnabled,partialCancellationEmailEnabled,hashInvoiceDispatchSnapshot,parseCancellationDispatchInput,releasedDispatchSelect} from '../domain/invoiceDispatch';
import {renderInvoicePdf} from '../domain/invoiceEmail';
import {readInvoiceSmtpConfiguration} from '../messaging/invoiceEmailWorker';
import {validateInvoiceXmlDraft} from '../security/invoiceXmlValidator';
import {InvoiceXmlArtifactError,createXmlArtifactData,parseXmlArtifactInput,readXmlArtifact,verifyCurrentXmlArtifact,xmlArtifactBytesHash,xmlArtifactFilename,xmlArtifactRequestHash,xmlArtifactSelect} from '../domain/invoiceXmlArtifact';
const router:Router=Router();const db=getPrismaClient();let active=false;
const include={items:true,eInvoiceDetails:latestEInvoiceDetails,customerOrderConfirmations:xmlOrderConfirmationInclude,dispatches:{select:{id:true},take:1},payments:{select:{id:true},take:1}};
const read=(req:OrganizationRequest)=>db.invoice.findFirst({where:{id:req.params.id,organizationId:req.tenantId!},include});
const bookingSelect={bookingDate:true,bookedAt:true,refundDueAmount:true} as const;
const approvalSelect={draftId:true,number:true,approvedAt:true,fingerprint:true,validation:true,booking:{select:bookingSelect}} as const;
const partialBookingSelect={bookingDate:true,bookedAt:true} as const;
const partialApprovalSelect={number:true,approvedAt:true,fingerprint:true,validation:true,booking:{select:partialBookingSelect}} as const;
const partialDraftInclude={approval:{select:partialApprovalSelect}} as const;
const cancellationPayments={orderBy:[{createdAt:'asc' as const},{id:'asc' as const}],take:paymentLimit+1};
const cancellationInclude={...include,payments:cancellationPayments,finalTransfer:true,transferredAdvances:{select:{sourceInvoiceId:true},take:1},
  release:{include:{artifact:true,cancellationDraft:{include:{approval:{select:approvalSelect}}},
    partialCancellationDraft:{include:partialDraftInclude},dispatch:{select:{status:true,sentAt:true}}}}} as const;
type CancellationInvoice=Prisma.InvoiceGetPayload<{include:typeof cancellationInclude}>;
type CancellationDraft=NonNullable<NonNullable<CancellationInvoice['release']>['cancellationDraft']>;
type PartialDraft=NonNullable<NonNullable<CancellationInvoice['release']>['partialCancellationDraft']>;
const sha256Pattern=/^[a-f0-9]{64}$/;
const approvalEnabled=()=>process.env.INVOICE_CANCELLATION_RELEASE_PILOT_ENABLED==='true';
const partialBookingEnabled=()=>process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED==='true'&&process.env.INVOICE_CANCELLATION_PILOT_ENABLED==='true';
const exportEnabled=()=>process.env.INVOICE_CANCELLATION_EXPORT_PILOT_ENABLED==='true';
function approvedCancellationProof(validation:Prisma.JsonValue){
  if(!validation||typeof validation!=='object'||Array.isArray(validation)||validation.accepted!==true||validation.errors!==0)return null;
  const {documentSha256,reportXmlSha256,reportHtmlSha256}=validation;
  if(typeof documentSha256!=='string'||typeof reportXmlSha256!=='string'||typeof reportHtmlSha256!=='string'
    ||![documentSha256,reportXmlSha256,reportHtmlSha256].every(value=>/^[a-f0-9]{64}$/.test(value)))return null;
  return {documentSha256,reportXmlSha256,reportHtmlSha256};
}
function archivedPartialProof(archive:{validation:Prisma.JsonValue;document:Buffer;reportXml:Buffer;reportHtml:Buffer}){
  const proof=approvedCancellationProof(archive.validation);
  if(!proof||xmlArtifactBytesHash(archive.document)!==proof.documentSha256
    ||xmlArtifactBytesHash(archive.reportXml)!==proof.reportXmlSha256
    ||xmlArtifactBytesHash(archive.reportHtml)!==proof.reportHtmlSha256){
    throw new InvoiceXmlArtifactError('invoice_partial_approval_corrupt',503);
  }
  return proof;
}
const readCancellation=(client:Prisma.TransactionClient,req:OrganizationRequest)=>client.invoice.findFirst({
  where:{id:req.params.id,organizationId:req.tenantId!},include:cancellationInclude,
});
function originalReleaseVerified(invoice:CancellationInvoice){
  const release=invoice.release;
  if(!release||release.dispatch?.status!=='SENT'||!release.dispatch.sentAt||!invoice.totalAmount.gt(0)
    ||invoice.issueDate.toISOString().slice(0,10)>berlinToday())return false;
  const original=buildInvoiceXmlPreview({...invoice,status:'DRAFT',dispatches:[],payments:[]});
  return Boolean(original.xml&&verifyCurrentXmlArtifact(release.artifact,original,invoice)
    &&xmlArtifactBytesHash(release.artifact.document)===release.xmlSha256
    &&xmlArtifactBytesHash(release.pdf)===release.pdfSha256);
}
function cancellationBlock(invoice:CancellationInvoice) {
  if(process.env.INVOICE_CANCELLATION_PILOT_ENABLED!=='true')return 'UNAVAILABLE';
  if(invoice.transferredAdvances?.length||invoice.finalTransfer||finalAdvanceBasisFromItems(invoice.items)?.advances.some(row=>row.afterService))return 'ADVANCE_TRANSFER';
  const payments=paymentBalance(invoice.totalAmount,invoice.payments);
  const paidPilot=process.env.INVOICE_CANCELLATION_PAID_PILOT_ENABLED==='true';
  if(invoice.status==='PAID'&&!invoice.payments.length||payments.received.gt(0)&&!paidPilot)return 'PAYMENT_EXISTS';
  if(payments.received.gt(0)&&invoice.release?.cancellationDraft?.settlementPolicy==='ORIGINAL_OPEN_ITEM_V1')return 'PAYMENT_EXISTS';
  if(invoice.payments.length&&['SENT','OVERDUE','PAID'].includes(invoice.status)
    &&(invoice.status==='PAID')!==payments.balance.eq(0))return 'SOURCE_UNVERIFIED';
  const release=invoice.release;
  if(!release||!(paidPilot?['SENT','OVERDUE','PAID']:['SENT','OVERDUE']).includes(invoice.status)||release.dispatch?.status!=='SENT'||!release.dispatch.sentAt)return 'NOT_SENT';
  if(!originalReleaseVerified(invoice))return 'SOURCE_UNVERIFIED';
  return null;
}
function cancellationView(invoice:CancellationInvoice,draft:CancellationDraft|null,blocked:ReturnType<typeof cancellationBlock>,approval=draft?.approval??null){
  const booking=approval?.booking;
  const proof=approval&&booking&&exportEnabled()?approvedCancellationProof(approval.validation):null;
  const received=paymentBalance(invoice.totalAmount,invoice.payments).received;
  return {
    schemaVersion:1,invoiceId:invoice.id,invoiceNumber:invoice.number,originalIssueDate:invoice.issueDate.toISOString().slice(0,10),
    ...(invoice.release?.partialCancellationDraft?{partialDraftExists:true}:{}),
    paymentHistoryEntries:invoice.payments.length,
    blocked:booking?null:blocked,exportAvailable:Boolean(proof),
    totals:!blocked||draft?{currency:'EUR',net:invoice.subtotalAmount.negated().toFixed(2),tax:invoice.taxAmount.negated().toFixed(2),gross:invoice.totalAmount.negated().toFixed(2)}:null,
    draft:draft?{id:draft.id,reason:draft.reason,createdAt:draft.createdAt.toISOString()}:null,
    approval:approval?{number:approval.number,approvedAt:approval.approvedAt.toISOString()}:null,
    approvalAvailable:Boolean(draft&&!approval&&!blocked&&approvalEnabled()),
    booking:booking?{bookingDate:booking.bookingDate.toISOString().slice(0,10),bookedAt:booking.bookedAt.toISOString()}:null,
    refundDueAmount:(booking?.refundDueAmount??received).toFixed(2),
    bookingAvailable:Boolean(approval&&!booking&&!blocked&&process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED==='true'),
    output:proof?{xmlSha256:proof.documentSha256}:null,
  };
}
function cancellationSource(invoice:CancellationInvoice,draft:CancellationDraft,approvedAt?:Date){
  return buildInvoiceXmlPreview({...invoice,status:'DRAFT',payments:[],dispatches:[]},{
    id:draft.id,reason:draft.reason,issuedOn:berlinToday(approvedAt??draft.createdAt),
    customerBalance:draft.settlementPolicy==='CUSTOMER_BALANCE_V1',
    ...(approvedAt?{approvedNumber:`ST-${draft.id}`}:{}),
  });
}
async function lockCancellationSource(tx:Prisma.TransactionClient,req:OrganizationRequest){
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${req.params.id} AND "organizationId"=${req.tenantId!} FOR UPDATE`);
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "CustomerOrderConfirmation" WHERE "invoiceId"=${req.params.id} AND "organizationId"=${req.tenantId!} ORDER BY "id" FOR UPDATE`);
  return readCancellation(tx,req);
}
function partialSourceAvailable(invoice:CancellationInvoice){
  return !cancellationBlock(invoice)&&!invoice.release?.cancellationDraft
    &&['SENT','OVERDUE'].includes(invoice.status)&&paymentBalance(invoice.totalAmount,invoice.payments).received.eq(0);
}
function partialDraftHash(invoice:CancellationInvoice,source:string,snapshot:unknown){
  return eInvoiceDetailsHash({organizationId:invoice.organizationId,invoiceId:invoice.id,invoiceNumber:invoice.number,source,snapshot});
}
function partialReview(invoice:CancellationInvoice,source:string,selected:number[]){
  const {error,positions,preview}=partialCancellationPreview(invoiceXmlCalculation(invoice),selected);
  if(error)throw new InvoiceXmlArtifactError(error,error==='invoice_partial_selection'?400:409);
  const snapshot=preview?{schemaVersion:1,originalGross:invoice.totalAmount.toFixed(2),
    positions:positions.filter(line=>selected.includes(line.position)),preview}:null;
  return {positions,preview,snapshot,reviewHash:snapshot?partialDraftHash(invoice,source,snapshot):null};
}
function savedPartialDraft(invoice:CancellationInvoice,draft:PartialDraft,approval=draft.approval){
  if(draft.sourceSha256!==invoice.release?.xmlSha256||partialDraftHash(invoice,draft.sourceSha256,draft.snapshot)!==draft.reviewHash
    ||!draft.snapshot||typeof draft.snapshot!=='object'||Array.isArray(draft.snapshot)||draft.snapshot.schemaVersion!==1)throw new InvoiceXmlArtifactError('invoice_partial_draft_unavailable',503);
  const snapshot=draft.snapshot as NonNullable<ReturnType<typeof partialReview>['snapshot']>;
  const proof=approval?approvedCancellationProof(approval.validation):null;
  if(approval&&(!proof||approval.number!==partialCancellationNumber(draft.id))){
    throw new InvoiceXmlArtifactError('invoice_partial_approval_corrupt',503);
  }
  return {...snapshot,schemaVersion:1,invoiceId:invoice.id,invoiceNumber:invoice.number,currency:'EUR',source:draft.sourceSha256,
    reviewHash:draft.reviewHash,draft:{id:draft.id,reason:draft.reason,createdAt:draft.createdAt.toISOString()},
    approvalAvailable:!approval&&approvalEnabled()&&process.env.INVOICE_CANCELLATION_PILOT_ENABLED==='true',
    approval:approval&&proof?{number:approval.number,approvedAt:approval.approvedAt.toISOString(),xmlSha256:proof.documentSha256}:null,
    bookingAvailable:Boolean(approval&&!approval.booking&&partialBookingEnabled()),
    booking:approval?.booking?{date:approval.booking.bookingDate.toISOString().slice(0,10),bookedAt:approval.booking.bookedAt.toISOString()}:null,
    exportAvailable:Boolean(approval?.booking&&proof&&exportEnabled())};
}
function partialXmlSource(invoice:CancellationInvoice,draft:PartialDraft,approvedAt?:Date){
  if(!partialSourceAvailable(invoice))throw new InvoiceXmlArtifactError('invoice_partial_review_stale');
  return verifiedPartialXmlSource(invoice,draft,approvedAt);
}
function verifiedPartialXmlSource(invoice:CancellationInvoice,draft:PartialDraft,approvedAt?:Date){
  const {preview}=savedPartialDraft(invoice,draft);
  if(partialReview(invoice,draft.sourceSha256,preview.selected).reviewHash!==draft.reviewHash){
    throw new InvoiceXmlArtifactError('invoice_partial_review_stale');
  }
  const source=buildInvoiceXmlPreview({...invoice,status:'DRAFT',dispatches:[],payments:[]},{
    id:draft.id,reason:draft.reason,issuedOn:berlinToday(approvedAt??draft.createdAt),partialPositions:preview.selected,
    ...(approvedAt?{approvedNumber:partialCancellationNumber(draft.id)}:{}),
  });
  if(!source.ready||!source.fingerprint||!source.xml)throw new InvoiceXmlArtifactError('invoice_partial_source');
  return {fingerprint:source.fingerprint,xml:source.xml};
}
function reviewedPartialDraft(invoice:CancellationInvoice|null,draftId:string,reviewHash:string){
  const draft=invoice?.release?.partialCancellationDraft;
  if(!invoice||!draft)throw new InvoiceXmlArtifactError('invoice_partial_draft_not_found',404);
  if(draft.id!==draftId||draft.reviewHash!==reviewHash)throw new InvoiceXmlArtifactError('invoice_partial_review_stale');
  return {invoice,draft};
}
const partialError=(error:unknown)=>error instanceof InvoiceXmlArtifactError
  ?{status:error.status,code:error.message}:{status:503,code:'invoice_partial_unavailable'};
router.get('/:id/cancellation-draft',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  if(Object.keys(req.query).length)return res.status(400).json({error:'invoice_cancellation_input_invalid'});
  try{
    const invoice=await db.$transaction(tx=>readCancellation(tx,req),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
    if(!invoice)return res.status(404).json({error:'invoice_not_found'});
    return res.json({data:cancellationView(invoice,invoice.release?.cancellationDraft??null,cancellationBlock(invoice))});
  }catch{return res.status(503).json({error:'invoice_cancellation_unavailable'});}
});
router.get('/:id/cancellation-draft/partial-preview',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const fail=(status:number,code:string)=>res.status(status).json({error:{code}});
  const {positions,source}=req.query;
  if(Object.keys(req.query).some(key=>key!=='positions'&&key!=='source')
    ||(positions===undefined?source!==undefined:typeof positions!=='string'||!/^[1-9]\d{0,2}(?:,[1-9]\d{0,2}){0,498}$/.test(positions)
      ||typeof source!=='string'||!/^[a-f0-9]{64}$/.test(source)))return fail(400,'invoice_partial_selection');
  const selected=typeof positions==='string'?positions.split(',').map(Number):[];
  if(selected.length&&!partialCancellationSelection(selected))return fail(400,'invoice_partial_selection');
  try{
    const invoice=await db.$transaction(tx=>readCancellation(tx,req),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
    if(!invoice)return fail(404,'invoice_not_found');
    if(invoice.release?.partialCancellationDraft)return fail(409,'invoice_partial_draft_exists');
    if(!invoice.release||!partialSourceAvailable(invoice))return fail(409,'invoice_partial_source');
    const sourceHash=invoice.release.xmlSha256;
    if(source!==undefined&&source!==sourceHash)return fail(409,'invoice_partial_source');
    const {positions,preview,reviewHash}=partialReview(invoice,sourceHash,selected);
    return res.json({data:{schemaVersion:1,invoiceId:invoice.id,invoiceNumber:invoice.number,source:sourceHash,
      currency:'EUR',originalGross:invoice.totalAmount.toFixed(2),reviewHash,positions,preview}});
  }catch(error){const {status,code}=partialError(error);return fail(status,code);}
});
router.get('/:id/cancellation-draft/partial-draft',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  if(Object.keys(req.query).length)return res.status(400).json({error:{code:'invoice_partial_selection'}});
  try{
    const invoice=await db.$transaction(tx=>readCancellation(tx,req),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
    const draft=invoice?.release?.partialCancellationDraft;
    if(!invoice||!draft)return res.status(404).json({error:{code:'invoice_partial_draft_not_found'}});
    return res.json({data:savedPartialDraft(invoice,draft)});
  }catch(error){const {status,code}=partialError(error);return res.status(status).json({error:{code}});}
});
router.post('/:id/cancellation-draft/partial-draft',requireInvoiceRole('ADMIN'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const body=req.body,reason=cancellationReason(body?.reason);
  if(Object.keys(req.query).length||!reason||body.confirmation!=='SAVE_PARTIAL_CANCELLATION_DRAFT'
    ||!partialCancellationSelection(body.selected)||typeof body.reviewHash!=='string'||!/^[a-f0-9]{64}$/.test(body.reviewHash)
    ||Object.keys(body).some(key=>!['confirmation','reason','selected','reviewHash'].includes(key))) {
    return res.status(400).json({error:{code:'invoice_partial_selection'}});
  }
  try{
    const result=await db.$transaction(async tx=>{
      const invoice=await lockCancellationSource(tx,req);
      if(!invoice)return null;
      const existing=invoice.release?.partialCancellationDraft;
      if(existing){
        const data=savedPartialDraft(invoice,existing);
        if(existing.reason!==reason||existing.reviewHash!==body.reviewHash||JSON.stringify(data.preview?.selected)!==JSON.stringify(body.selected)){
          throw new InvoiceXmlArtifactError('invoice_partial_draft_exists');
        }
        return {data,replayed:true};
      }
      if(!invoice.release||!partialSourceAvailable(invoice))throw new InvoiceXmlArtifactError('invoice_partial_source');
      const sourceSha256=invoice.release.xmlSha256;
      const {snapshot,reviewHash}=partialReview(invoice,sourceSha256,body.selected);
      if(!snapshot||reviewHash!==body.reviewHash)throw new InvoiceXmlArtifactError('invoice_partial_review_stale');
      const draft=await tx.invoicePartialCancellationDraft.create({data:{
        organizationId:invoice.organizationId,invoiceId:invoice.id,sourceSha256,reviewHash,snapshot,reason,createdBy:req.actorId!,
      },include:partialDraftInclude});
      return {data:savedPartialDraft(invoice,draft),replayed:false};
    });
    if(!result)return res.status(404).json({error:{code:'invoice_not_found'}});
    return res.status(result.replayed?200:201).json(result);
  }catch(error){const {status,code}=partialError(error);return res.status(status).json({error:{code}});}
});
router.post('/:id/cancellation-draft/partial-draft/check',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const body=req.body;
  if(Object.keys(req.query).length||body?.confirmation!=='CHECK_PARTIAL_CANCELLATION_XML_DRAFT'
    ||typeof body.draftId!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(body.draftId)
    ||typeof body.reviewHash!=='string'||!/^[a-f0-9]{64}$/.test(body.reviewHash)
    ||Object.keys(body).some(key=>!['confirmation','draftId','reviewHash'].includes(key))) {
    return res.status(400).json({error:{code:'invoice_partial_selection'}});
  }
  const prepare=async()=>{
    const {invoice,draft}=reviewedPartialDraft(
      await db.$transaction(tx=>readCancellation(tx,req),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead}),
      body.draftId,body.reviewHash,
    );
    if(draft.approval)throw new InvoiceXmlArtifactError('invoice_partial_approval_exists');
    return {invoiceNumber:invoice.number,...partialXmlSource(invoice,draft)};
  };
  let acquired=false;
  try{
    const source=await prepare();
    if(active)return res.status(429).json({error:{code:'invoice_xml_preview_busy'}});
    active=true;acquired=true;
    const {summary}=await validateInvoiceXmlDraft(source.xml);
    if((await prepare()).fingerprint!==source.fingerprint)throw new InvoiceXmlArtifactError('invoice_partial_review_stale');
    const {accepted,errors,warnings,diagnostics,documentSha256}=summary;
    return res.json({data:{schemaVersion:1,invoiceId:req.params.id,invoiceNumber:source.invoiceNumber,draftId:body.draftId,
      reviewHash:body.reviewHash,accepted,errors,warnings,diagnostics,documentSha256,
      approvalFingerprint:accepted?source.fingerprint:null,xml:accepted?source.xml:null}});
  }catch(error){
    const {status,code}=partialError(error);return res.status(status).json({error:{code}});
  }finally{if(acquired)active=false;}
});
router.post('/:id/cancellation-draft/partial-draft/approve',requireInvoiceRole('ADMIN'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const body=req.body;
  if(Object.keys(req.query).length||body?.confirmation!=='APPROVE_PARTIAL_CANCELLATION'
    ||typeof body.draftId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(body.draftId)
    ||typeof body.reviewHash!=='string'||!sha256Pattern.test(body.reviewHash)
    ||typeof body.fingerprint!=='string'||!sha256Pattern.test(body.fingerprint)
    ||Object.keys(body).some(key=>!['confirmation','draftId','reviewHash','fingerprint'].includes(key))){
    return res.status(400).json({error:{code:'invoice_partial_selection'}});
  }
  const replay=(invoice:CancellationInvoice,draft:PartialDraft)=>{
    if(draft.approval?.fingerprint!==body.fingerprint)throw new InvoiceXmlArtifactError('invoice_partial_approval_conflict');
    return {data:savedPartialDraft(invoice,draft),replayed:true};
  };
  const prepare=(invoice:CancellationInvoice,draft:PartialDraft,approvedAt:Date)=>{
    if(!approvalEnabled()||approvedAt<draft.createdAt||partialXmlSource(invoice,draft).fingerprint!==body.fingerprint){
      throw new InvoiceXmlArtifactError('invoice_partial_review_stale');
    }
    return partialXmlSource(invoice,draft,approvedAt);
  };
  let acquired=false;
  try{
    const {invoice,draft}=reviewedPartialDraft(
      await db.$transaction(tx=>readCancellation(tx,req),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead}),
      body.draftId,body.reviewHash,
    );
    if(draft.approval)return res.json(replay(invoice,draft));
    if(active)return res.status(429).json({error:{code:'invoice_xml_preview_busy'}});
    const approvedAt=new Date(),source=prepare(invoice,draft,approvedAt);
    active=true;acquired=true;
    const {evidence,summary}=await validateInvoiceXmlDraft(source.xml);
    if(!summary.accepted)return res.status(422).json({error:{code:'invoice_partial_approval_xml_rejected'}});
    const result=await db.$transaction(async tx=>{
      const current=reviewedPartialDraft(await lockCancellationSource(tx,req),body.draftId,body.reviewHash);
      if(current.draft.approval)return replay(current.invoice,current.draft);
      if(berlinToday()!==berlinToday(approvedAt)||prepare(current.invoice,current.draft,approvedAt).fingerprint!==source.fingerprint){
        throw new InvoiceXmlArtifactError('invoice_partial_review_stale');
      }
      const approval=await tx.invoicePartialCancellationApproval.create({data:{
        organizationId:current.invoice.organizationId,invoiceId:current.invoice.id,draftId:current.draft.id,
        number:partialCancellationNumber(current.draft.id),fingerprint:body.fingerprint,document:Buffer.from(source.xml,'utf8'),
        reportXml:Buffer.from(evidence.reportXml),reportHtml:Buffer.from(evidence.reportHtml),validation:summary,approvedBy:req.actorId!,approvedAt,
      },select:partialApprovalSelect});
      return {data:savedPartialDraft(current.invoice,current.draft,approval),replayed:false};
    });
    return res.status(result.replayed?200:201).json(result);
  }catch(error){
    const {status,code}=partialError(error);return res.status(status).json({error:{code}});
  }finally{if(acquired)active=false;}
});
router.post('/:id/cancellation-draft/partial-draft/book',requireInvoiceRole('ADMIN'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const body=req.body;
  if(Object.keys(req.query).length||body?.confirmation!=='BOOK_PARTIAL_CANCELLATION'
    ||typeof body.draftId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(body.draftId)
    ||body.number!==partialCancellationNumber(body.draftId)
    ||typeof body.reviewHash!=='string'||!sha256Pattern.test(body.reviewHash)
    ||typeof body.remainingGross!=='string'||!/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(body.remainingGross)
    ||Object.keys(body).some(key=>!['confirmation','draftId','number','reviewHash','remainingGross'].includes(key))){
    return res.status(400).json({error:{code:'invoice_partial_selection'}});
  }
  try{
    const result=await db.$transaction(async tx=>{
      const {invoice,draft}=reviewedPartialDraft(await lockCancellationSource(tx,req),body.draftId,body.reviewHash);
      const approval=draft.approval;
      const view=savedPartialDraft(invoice,draft);
      if(!approval||approval.number!==body.number||view.preview.remainingGross!==body.remainingGross){
        throw new InvoiceXmlArtifactError('invoice_partial_booking_stale');
      }
      if(approval.booking)return {data:view,replayed:true};
      if(!partialBookingEnabled())throw new InvoiceXmlArtifactError('invoice_partial_booking_unavailable');
      const source=partialXmlSource(invoice,draft,approval.approvedAt);
      const scope={organizationId:invoice.organizationId,invoiceId:invoice.id};
      const archived=await tx.invoicePartialCancellationApproval.findUniqueOrThrow({where:{organizationId_invoiceId:scope}});
      if(archivedPartialProof(archived).documentSha256!==xmlArtifactBytesHash(Buffer.from(source.xml,'utf8'))){
        throw new InvoiceXmlArtifactError('invoice_partial_approval_corrupt',503);
      }
      const bookedAt=new Date();
      const booking=await tx.invoicePartialCancellationBooking.create({data:{
        ...scope,bookedAt,bookingDate:new Date(`${berlinToday(bookedAt)}T00:00:00.000Z`),bookedBy:req.actorId!,
        netAmount:new Prisma.Decimal(view.preview.net).negated(),taxAmount:new Prisma.Decimal(view.preview.tax).negated(),
        grossAmount:new Prisma.Decimal(view.preview.gross).negated(),
      },select:partialBookingSelect});
      return {data:savedPartialDraft(invoice,draft,{...approval,booking}),replayed:false};
    });
    return res.status(result.replayed?200:201).json(result);
  }catch(error){
    const {status,code}=partialError(error);return res.status(status).json({error:{code}});
  }
});
const partialArchiveSelect={
  number:true,approvedAt:true,draftId:true,document:true,reportXml:true,reportHtml:true,validation:true,
  booking:{select:{bookingDate:true,netAmount:true,taxAmount:true,grossAmount:true}},
} as const;
const partialPrintInclude={...cancellationInclude,project:{select:{name:true}}} as const;
async function readBookedPartialArchive(tx:Prisma.TransactionClient,scope:{organizationId:string;invoiceId:string},number:string){
  const archive=await tx.invoicePartialCancellationApproval.findUnique({where:{organizationId_invoiceId:scope},select:partialArchiveSelect});
  if(!archive||archive.number!==number)throw new InvoiceXmlArtifactError('invoice_partial_draft_not_found',404);
  if(!archive.booking)throw new InvoiceXmlArtifactError('invoice_partial_export_requires_booking');
  return {...archive,booking:archive.booking,xmlSha256:archivedPartialProof(archive).documentSha256};
}
async function renderBookedPartialPdf(invoice:Prisma.InvoiceGetPayload<{include:typeof partialPrintInclude}>|null,
  archive:Awaited<ReturnType<typeof readBookedPartialArchive>>,orientation:'portrait'|'landscape',paper:'digital'|'letterhead'){
  const draft=invoice?.release?.partialCancellationDraft;
  if(!invoice||!draft||draft.id!==archive.draftId||!originalReleaseVerified(invoice)){
    throw new InvoiceXmlArtifactError('invoice_partial_export_changed');
  }
  const view=savedPartialDraft(invoice,draft);
  const {preview}=view;
  const source=verifiedPartialXmlSource(invoice,draft,archive.approvedAt);
  if(xmlArtifactBytesHash(Buffer.from(source.xml,'utf8'))!==archive.xmlSha256
    ||!archive.booking.netAmount.negated().eq(preview.net)||!archive.booking.taxAmount.negated().eq(preview.tax)
    ||!archive.booking.grossAmount.negated().eq(preview.gross)){
    throw new InvoiceXmlArtifactError('invoice_partial_export_changed');
  }
  const original=invoiceXmlCalculation(invoice);
  const {correction}=partialCancellationPreview(original,preview.selected);
  if(!correction)throw new InvoiceXmlArtifactError('invoice_partial_export_changed');
  const snapshot=buildInvoiceDispatchSnapshot(invoice,orientation,{...original,...correction});
  if(!snapshot)throw new InvoiceXmlArtifactError('invoice_partial_export_changed');
  return renderInvoicePdf({
    ...snapshot,
    invoice:{...snapshot.invoice,subtotalAmount:preview.net,taxAmount:preview.tax,totalAmount:preview.gross},
    lines:snapshot.lines.map((line,index)=>({...line,position:preview.selected[index]})),
  },paper,{
    number:archive.number,issueDate:berlinToday(archive.approvedAt),bookingDate:archive.booking.bookingDate.toISOString().slice(0,10),
    reason:draft.reason,partial:{originalGross:view.originalGross,remainingGross:preview.remainingGross},
  });
}
router.get('/:id/cancellation-draft/partial-draft/document',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store').set('X-Content-Type-Options','nosniff');
  const {number,sha256,format,orientation,paper}=req.query;
  const print=format==='pdf';
  if(Object.keys(req.query).some(key=>!['number','sha256','format','orientation','paper'].includes(key))
    ||typeof number!=='string'||!partialCancellationNumberPattern.test(number)
    ||typeof sha256!=='string'||!sha256Pattern.test(sha256)
    ||(print?(orientation!=='portrait'&&orientation!=='landscape'||paper!=='digital'&&paper!=='letterhead'):
      format!==undefined||orientation!==undefined||paper!==undefined)){
    return res.status(400).json({error:{code:'invoice_partial_export_input_invalid'}});
  }
  if(!exportEnabled())return res.status(403).json({error:{code:'invoice_partial_export_disabled'}});
  try{
    const scope={organizationId:req.tenantId!,invoiceId:req.params.id};
    const {archive,invoice}=await db.$transaction(async tx=>{
      const archive=await readBookedPartialArchive(tx,scope,number);
      if(archive.xmlSha256!==sha256)throw new InvoiceXmlArtifactError('invoice_partial_export_changed');
      const invoice=print?await tx.invoice.findFirst({where:{id:scope.invoiceId,organizationId:scope.organizationId},
        include:partialPrintInclude}):null;
      return {archive,invoice};
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
    if(!print){
      return res.type('application/xml').set('Content-Disposition',`attachment; filename="Teilstorno-${number}.xml"`).send(archive.document);
    }
    const pdf=await renderBookedPartialPdf(invoice,archive,orientation as 'portrait'|'landscape',paper as 'digital'|'letterhead');
    return res.type('application/pdf').set('Content-Disposition',`attachment; filename="Teilstorno-${number}.pdf"`).send(pdf);
  }catch(error){
    const {status,code}=partialError(error);return res.status(status).json({error:{code}});
  }
});
router.get('/:id/cancellation-draft/partial-draft/email',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const {number}=req.query;
  if(Object.keys(req.query).length!==1||typeof number!=='string'||!partialCancellationNumberPattern.test(number)){
    return res.status(400).json({error:{code:'invoice_partial_email_input_invalid'}});
  }
  try{
    const booking=await db.invoicePartialCancellationBooking.findUnique({
      where:{organizationId_invoiceId:{organizationId:req.tenantId!,invoiceId:req.params.id}},
      select:{invoiceId:true,approval:{select:{number:true}},dispatch:{select:releasedDispatchSelect}},
    });
    if(!booking||booking.approval.number!==number)return res.status(404).json({error:{code:'invoice_partial_draft_not_found'}});
    return res.json({data:{invoiceId:booking.invoiceId,number,available:partialCancellationEmailEnabled()&&Boolean(readInvoiceSmtpConfiguration()),dispatch:booking.dispatch}});
  }catch{return res.status(503).json({error:{code:'invoice_partial_email_unavailable'}});}
});
router.post('/:id/cancellation-draft/partial-draft/email',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const input=parseCancellationDispatchInput(req.body,true);
  if(!input||Object.keys(req.query).length)return res.status(400).json({error:{code:'invoice_partial_email_input_invalid'}});
  try{
    const scope={organizationId:req.tenantId!,invoiceId:req.params.id};
    const result=await db.$transaction(async tx=>{
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${scope.invoiceId} AND "organizationId"=${scope.organizationId} FOR UPDATE`);
      const archive=await readBookedPartialArchive(tx,scope,input.number);
      const existing=await tx.invoiceDispatch.findUnique({
        where:{organizationId_partialCancellationInvoiceId:{organizationId:scope.organizationId,partialCancellationInvoiceId:scope.invoiceId}},
        select:{...releasedDispatchSelect,idempotencyKey:true,subject:true,note:true,snapshot:true},
      });
      if(existing){
        const {idempotencyKey,subject,note,snapshot,...data}=existing;
        if(idempotencyKey!==input.idempotencyKey||data.recipient!==input.recipient||subject!==(input.subject??null)
          ||note!==(input.note??null)||(snapshot as {orientation?:string})?.orientation!==input.orientation){
          throw new InvoiceXmlArtifactError('invoice_partial_email_already_exists');
        }
        return {data,replayed:true};
      }
      if(!partialCancellationEmailEnabled()||!readInvoiceSmtpConfiguration())throw new InvoiceXmlArtifactError('invoice_partial_email_unavailable',503);
      const invoice=await tx.invoice.findFirst({where:{id:scope.invoiceId,organizationId:scope.organizationId},include:partialPrintInclude});
      if(!invoice||!['SENT','OVERDUE','PAID'].includes(invoice.status))throw new InvoiceXmlArtifactError('invoice_partial_export_changed');
      const pdf=await renderBookedPartialPdf(invoice,archive,input.orientation,'digital');
      const snapshot=cancellationDispatchSnapshot(invoice,input.number,input.orientation,pdf,archive.xmlSha256,input,true);
      const data=await tx.invoiceDispatch.create({data:{
        ...scope,partialCancellationInvoiceId:scope.invoiceId,cancellationPdf:pdf,recipient:snapshot.recipient,subject:snapshot.subject,note:snapshot.note,
        snapshot,snapshotHash:hashInvoiceDispatchSnapshot(snapshot),idempotencyKey:input.idempotencyKey,sentBy:req.actorId!,
      },select:releasedDispatchSelect});
      return {data,replayed:false};
    },{timeout:15000});
    return res.status(result.replayed?200:202).json(result);
  }catch(error){
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==='P2002')return res.status(409).json({error:{code:'invoice_email_idempotency_conflict'}});
    const {status,code}=partialError(error);return res.status(status).json({error:{code}});
  }
});
router.post('/:id/cancellation-draft',requireInvoiceRole('ADMIN'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const body=req.body,reason=cancellationReason(body?.reason);
  if(Object.keys(req.query).length||!reason||body.confirmation!=='CREATE_FULL_CANCELLATION_DRAFT'
    ||Object.keys(body).some(key=>!['confirmation','reason'].includes(key)))return res.status(400).json({error:'invoice_cancellation_input_invalid'});
  try{
    const result=await db.$transaction(async tx=>{
      const invoice=await lockCancellationSource(tx,req);
      if(!invoice)throw new InvoiceXmlArtifactError('invoice_not_found',404);
      if(invoice.release?.partialCancellationDraft)throw new InvoiceXmlArtifactError('invoice_partial_draft_exists');
      const existing=invoice.release?.cancellationDraft;
      const blocked=cancellationBlock(invoice);
      if(existing){
        if(existing.reason!==reason)throw new InvoiceXmlArtifactError('invoice_cancellation_already_exists');
        return {data:cancellationView(invoice,existing,blocked),replayed:true};
      }
      if(blocked)throw new InvoiceXmlArtifactError('invoice_cancellation_source_blocked');
      const draft=await tx.invoiceCancellationDraft.create({data:{organizationId:invoice.organizationId,invoiceId:invoice.id,reason,createdBy:req.actorId!,settlementPolicy:'CUSTOMER_BALANCE_V1'},include:{approval:{select:approvalSelect}}});
      return {data:cancellationView(invoice,draft,null),replayed:false};
    });
    return res.status(result.replayed?200:201).json(result);
  }catch(error){
    if(error instanceof InvoiceXmlArtifactError)return res.status(error.status).json({error:error.message});
    return res.status(503).json({error:'invoice_cancellation_unavailable'});
  }
});
router.post('/:id/cancellation-draft/check',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const body=req.body;
  if(Object.keys(req.query).length||body?.confirmation!=='CHECK_CANCELLATION_XML_DRAFT'||typeof body.draftId!=='string'
    ||Object.keys(body).some(key=>!['confirmation','draftId'].includes(key)))return res.status(400).json({error:'invoice_cancellation_input_invalid'});
  let acquired=false;
  try{
    const prepare=async()=>{
      const invoice=await db.$transaction(tx=>readCancellation(tx,req),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
      if(!invoice)throw new InvoiceXmlArtifactError('invoice_not_found',404);
      const draft=invoice.release?.cancellationDraft;
      if(!draft||draft.id!==body.draftId||draft.approval||cancellationBlock(invoice))throw new InvoiceXmlArtifactError('invoice_cancellation_source_blocked');
      return cancellationSource(invoice,draft);
    };
    const source=await prepare();
    if(!source.ready||!source.xml)throw new InvoiceXmlArtifactError('invoice_cancellation_source_blocked');
    if(active)return res.status(429).json({error:'invoice_xml_preview_busy'});
    active=true;acquired=true;
    const validated=await validateInvoiceXmlDraft(source.xml);
    if((await prepare()).fingerprint!==source.fingerprint)throw new InvoiceXmlArtifactError('invoice_cancellation_source_blocked');
    const {accepted,errors,warnings,diagnostics}=validated.summary;
    return res.json({data:{draftId:body.draftId,fingerprint:source.fingerprint,exportAvailable:false,accepted,errors,warnings,diagnostics}});
  }catch(error){
    if(error instanceof InvoiceXmlArtifactError)return res.status(error.status).json({error:error.message});
    return res.status(503).json({error:'invoice_cancellation_validator_unavailable'});
  }finally{if(acquired)active=false;}
});
router.post('/:id/cancellation-draft/approve',requireInvoiceRole('ADMIN'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const body=req.body;
  if(Object.keys(req.query).length||body?.confirmation!=='APPROVE_FULL_CANCELLATION'
    ||typeof body.draftId!=='string'||!/^[0-9a-f-]{36}$/.test(body.draftId)
    ||typeof body.fingerprint!=='string'||!/^[0-9a-f]{64}$/.test(body.fingerprint)
    ||Object.keys(body).some(key=>!['confirmation','draftId','fingerprint'].includes(key)))return res.status(400).json({error:'invoice_cancellation_input_invalid'});
  let acquired=false;
  const reviewed=(invoice:CancellationInvoice|null)=>{
    if(!invoice)throw new InvoiceXmlArtifactError('invoice_not_found',404);
    const draft=invoice.release?.cancellationDraft;
    if(!draft||draft.id!==body.draftId)throw new InvoiceXmlArtifactError('invoice_cancellation_source_blocked');
    return {invoice,draft};
  };
  const replay=(invoice:CancellationInvoice,draft:CancellationDraft)=>{
    if(draft.approval?.fingerprint!==body.fingerprint)throw new InvoiceXmlArtifactError('invoice_cancellation_approval_conflict');
    return {data:cancellationView(invoice,draft,cancellationBlock(invoice)),replayed:true};
  };
  const assertEligible=(invoice:CancellationInvoice,draft:CancellationDraft)=>{
    if(!approvalEnabled()||cancellationBlock(invoice)||cancellationSource(invoice,draft).fingerprint!==body.fingerprint){
      throw new InvoiceXmlArtifactError('invoice_cancellation_approval_stale');
    }
  };
  try{
    const {invoice,draft}=reviewed(await db.$transaction(tx=>readCancellation(tx,req),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead}));
    if(draft.approval)return res.json(replay(invoice,draft));
    assertEligible(invoice,draft);
    if(active)return res.status(429).json({error:'invoice_xml_preview_busy'});
    active=true;acquired=true;
    const approvedAt=new Date(),source=cancellationSource(invoice,draft,approvedAt);
    if(!source.ready||!source.xml)throw new InvoiceXmlArtifactError('invoice_cancellation_source_blocked');
    const {evidence,summary}=await validateInvoiceXmlDraft(source.xml);
    if(!summary.accepted)return res.status(422).json({error:'invoice_cancellation_xml_rejected'});
    const result=await db.$transaction(async tx=>{
      const current=reviewed(await lockCancellationSource(tx,req));
      if(current.draft.approval)return replay(current.invoice,current.draft);
      assertEligible(current.invoice,current.draft);
      if(berlinToday()!==berlinToday(approvedAt)||cancellationSource(current.invoice,current.draft,approvedAt).fingerprint!==source.fingerprint){
        throw new InvoiceXmlArtifactError('invoice_cancellation_approval_stale');
      }
      const approval=await tx.invoiceCancellationApproval.create({data:{
        organizationId:invoice.organizationId,invoiceId:invoice.id,draftId:draft.id,number:`ST-${draft.id}`,
        fingerprint:body.fingerprint,document:Buffer.from(source.xml!,'utf8'),reportXml:Buffer.from(evidence.reportXml),
        reportHtml:Buffer.from(evidence.reportHtml),validation:summary,approvedBy:req.actorId!,approvedAt,
      },select:approvalSelect});
      return {data:cancellationView(current.invoice,current.draft,null,approval),replayed:false};
    });
    return res.status(result.replayed?200:201).json(result);
  }catch(error){
    if(error instanceof InvoiceXmlArtifactError)return res.status(error.status).json({error:error.message});
    return res.status(503).json({error:'invoice_cancellation_approval_unavailable'});
  }finally{if(acquired)active=false;}
});
router.post('/:id/cancellation-draft/book',requireInvoiceRole('ADMIN'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const body=req.body;
  if(Object.keys(req.query).length||body?.confirmation!=='BOOK_FULL_CANCELLATION'
    ||typeof body.number!=='string'||!/^ST-[0-9a-f-]{36}$/.test(body.number)
    ||body.expectedRefundDueAmount!==undefined&&(typeof body.expectedRefundDueAmount!=='string'||!/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(body.expectedRefundDueAmount))
    ||Object.keys(body).some(key=>!['confirmation','number','expectedRefundDueAmount'].includes(key)))return res.status(400).json({error:'invoice_cancellation_input_invalid'});
  try{
    const result=await db.$transaction(async tx=>{
      const invoice=await lockCancellationSource(tx,req);
      if(!invoice)throw new InvoiceXmlArtifactError('invoice_not_found',404);
      const draft=invoice.release?.cancellationDraft;
      const approval=draft?.approval;
      if(!draft||!approval||approval.number!==body.number)throw new InvoiceXmlArtifactError('invoice_cancellation_booking_stale');
      const paymentTotals=paymentBalance(invoice.totalAmount,invoice.payments);
      const refundDue=paymentTotals.received;
      const expectedRefund=body.expectedRefundDueAmount??'0.00';
      if((approval.booking?.refundDueAmount??refundDue).toFixed(2)!==expectedRefund)throw new InvoiceXmlArtifactError('invoice_cancellation_settlement_stale');
      if(approval.booking)return {data:cancellationView(invoice,draft,null),replayed:true};
      if(invoice.payments.some(row=>row.kind==='RECEIPT'&&row.allocationId&&!paymentTotals.reversed.has(row.id)))throw new InvoiceXmlArtifactError('invoice_payment_reverse_allocation_together');
      if(process.env.INVOICE_CANCELLATION_BOOKING_PILOT_ENABLED!=='true'||cancellationBlock(invoice)){
        throw new InvoiceXmlArtifactError('invoice_cancellation_booking_blocked');
      }
      const scope={organizationId:invoice.organizationId,invoiceId:invoice.id};
      const archive=await tx.invoiceCancellationApproval.findUniqueOrThrow({where:{organizationId_invoiceId:scope}});
      const proof=approvedCancellationProof(archive.validation);
      if(!proof
        ||xmlArtifactBytesHash(archive.document)!==proof.documentSha256
        ||xmlArtifactBytesHash(archive.reportXml)!==proof.reportXmlSha256
        ||xmlArtifactBytesHash(archive.reportHtml)!==proof.reportHtmlSha256){
        throw new InvoiceXmlArtifactError('invoice_cancellation_approval_corrupt');
      }
      const bookedAt=new Date();
      const booking=await tx.invoiceCancellationBooking.create({data:{
        ...scope,bookedAt,bookingDate:new Date(`${berlinToday(bookedAt)}T00:00:00.000Z`),bookedBy:req.actorId!,
        netAmount:invoice.subtotalAmount.negated(),taxAmount:invoice.taxAmount.negated(),grossAmount:invoice.totalAmount.negated(),refundDueAmount:refundDue,
      },select:bookingSelect});
      return {data:cancellationView(invoice,draft,null,{...approval,booking}),replayed:false};
    });
    return res.status(result.replayed?200:201).json(result);
  }catch(error){
    if(error instanceof InvoiceXmlArtifactError)return res.status(error.status).json({error:error.message});
    return res.status(503).json({error:'invoice_cancellation_booking_unavailable'});
  }
});
const cancellationArchiveSelect={number:true,approvedAt:true,validation:true,document:true,booking:{select:{
  bookingDate:true,netAmount:true,taxAmount:true,grossAmount:true,refundDueAmount:true,invoice:{select:{status:true}},
}}} as const;
type CancellationArchive=Prisma.InvoiceCancellationApprovalGetPayload<{select:typeof cancellationArchiveSelect}>;
async function bookedCancellationPdf(client:Prisma.TransactionClient,scope:{organizationId:string;invoiceId:string},archive:CancellationArchive,
  sha256:string,orientation:'portrait'|'landscape'){
  const invoice=await client.invoice.findFirst({where:{id:scope.invoiceId,organizationId:scope.organizationId},
    include:{...cancellationInclude,project:{select:{name:true}}}});
  const draft=invoice?.release?.cancellationDraft;
  const booking=archive.booking;
  if(!invoice||!draft||booking?.invoice.status!=='CANCELLED')throw new InvoiceXmlArtifactError('invoice_cancellation_export_requires_booking');
  const source=cancellationSource(invoice,draft,archive.approvedAt);
  if(!source.xml||xmlArtifactBytesHash(Buffer.from(source.xml,'utf8'))!==sha256
    ||!booking.netAmount.eq(invoice.subtotalAmount.negated())||!booking.taxAmount.eq(invoice.taxAmount.negated())
    ||!booking.grossAmount.eq(invoice.totalAmount.negated())||!booking.refundDueAmount.eq(paymentBalance(invoice.totalAmount,invoice.payments).received))throw new InvoiceXmlArtifactError('invoice_cancellation_export_not_confirmed');
  const snapshot=buildInvoiceDispatchSnapshot(invoice,orientation,invoiceXmlCalculation(invoice));
  if(!snapshot)throw new InvoiceXmlArtifactError('invoice_cancellation_export_not_confirmed');
  const pdf=await renderInvoicePdf(snapshot,'digital',{
    number:archive.number,issueDate:berlinToday(archive.approvedAt),bookingDate:booking.bookingDate.toISOString().slice(0,10),reason:draft.reason,refundDueAmount:booking.refundDueAmount.toFixed(2),
  });
  return {invoice,pdf};
}

router.get('/:id/cancellation-draft/email',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const {number}=req.query;
  if(Object.keys(req.query).length!==1||typeof number!=='string'||!/^ST-[0-9a-f-]{36}$/.test(number)){
    return res.status(400).json({error:'invoice_cancellation_email_input_invalid'});
  }
  try{
    const booking=await db.invoiceCancellationBooking.findUnique({
      where:{organizationId_invoiceId:{organizationId:req.tenantId!,invoiceId:req.params.id}},
      select:{invoiceId:true,approval:{select:{number:true}},dispatch:{select:releasedDispatchSelect}},
    });
    if(!booking||booking.approval.number!==number)return res.status(404).json({error:'invoice_cancellation_not_found'});
    return res.json({data:{invoiceId:booking.invoiceId,number,available:cancellationInvoiceEmailEnabled()&&Boolean(readInvoiceSmtpConfiguration()),dispatch:booking.dispatch}});
  }catch{return res.status(503).json({error:'invoice_cancellation_email_unavailable'});}
});

router.post('/:id/cancellation-draft/email',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const input=parseCancellationDispatchInput(req.body);
  if(!input||Object.keys(req.query).length)return res.status(400).json({error:'invoice_cancellation_email_input_invalid'});
  try{
    const scope={organizationId:req.tenantId!,invoiceId:req.params.id};
    const result=await db.$transaction(async tx=>{
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${scope.invoiceId} AND "organizationId"=${scope.organizationId} FOR UPDATE`);
      const archive=await tx.invoiceCancellationApproval.findUnique({where:{organizationId_invoiceId:scope},select:cancellationArchiveSelect});
      if(!archive||archive.number!==input.number)throw new InvoiceXmlArtifactError('invoice_cancellation_not_found',404);
      if(archive.booking?.invoice.status!=='CANCELLED')throw new InvoiceXmlArtifactError('invoice_cancellation_export_requires_booking');
      const existing=await tx.invoiceDispatch.findUnique({
        where:{organizationId_cancellationInvoiceId:{organizationId:scope.organizationId,cancellationInvoiceId:scope.invoiceId}},
        select:{...releasedDispatchSelect,idempotencyKey:true,subject:true,note:true,snapshot:true},
      });
      if(existing){
        const {idempotencyKey,subject,note,snapshot,...data}=existing;
        if(idempotencyKey!==input.idempotencyKey||data.recipient!==input.recipient||subject!==(input.subject??null)
          ||note!==(input.note??null)||(snapshot as {orientation?:string})?.orientation!==input.orientation){
          throw new InvoiceXmlArtifactError('invoice_cancellation_email_already_exists');
        }
        return {data,replayed:true};
      }
      if(!cancellationInvoiceEmailEnabled()||!readInvoiceSmtpConfiguration())throw new InvoiceXmlArtifactError('invoice_cancellation_email_unavailable',503);
      const proof=approvedCancellationProof(archive.validation);
      if(!proof||xmlArtifactBytesHash(archive.document)!==proof.documentSha256)throw new InvoiceXmlArtifactError('invoice_cancellation_export_not_confirmed');
      const {invoice,pdf}=await bookedCancellationPdf(tx,scope,archive,proof.documentSha256,input.orientation);
      const snapshot=cancellationDispatchSnapshot(invoice,input.number,input.orientation,pdf,proof.documentSha256,input);
      const data=await tx.invoiceDispatch.create({data:{
        ...scope,cancellationInvoiceId:scope.invoiceId,cancellationPdf:pdf,recipient:snapshot.recipient,subject:snapshot.subject,note:snapshot.note,
        snapshot,snapshotHash:hashInvoiceDispatchSnapshot(snapshot),idempotencyKey:input.idempotencyKey,sentBy:req.actorId!,
      },select:releasedDispatchSelect});
      return {data,replayed:false};
    },{timeout:15000});
    return res.status(result.replayed?200:202).json(result);
  }catch(error){
    if(error instanceof InvoiceXmlArtifactError)return res.status(error.status).json({error:error.message});
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==='P2002')return res.status(409).json({error:'invoice_email_idempotency_conflict'});
    return res.status(503).json({error:'invoice_cancellation_email_unavailable'});
  }
});

router.get('/:id/cancellation-draft/document',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store').set('X-Content-Type-Options','nosniff');
  const {number,sha256,format,orientation}=req.query;
  const print=format==='pdf';
  if(Object.keys(req.query).some(key=>!['number','sha256','format','orientation'].includes(key))
    ||typeof number!=='string'||!/^ST-[0-9a-f-]{36}$/.test(number)
    ||typeof sha256!=='string'||!/^[a-f0-9]{64}$/.test(sha256)
    ||(print?(orientation!=='portrait'&&orientation!=='landscape'):(format!==undefined||orientation!==undefined)))return res.status(400).json({error:'invoice_cancellation_export_input_invalid'});
  if(!exportEnabled())return res.status(403).json({error:'invoice_cancellation_export_disabled'});
  try{
    const scope={organizationId:req.tenantId!,invoiceId:req.params.id};
    const archive=await db.invoiceCancellationApproval.findUnique({
      where:{organizationId_invoiceId:scope},
      select:cancellationArchiveSelect,
    });
    if(!archive)return res.status(404).json({error:'invoice_cancellation_not_found'});
    if(archive.booking?.invoice.status!=='CANCELLED')return res.status(409).json({error:'invoice_cancellation_export_requires_booking'});
    const proof=approvedCancellationProof(archive.validation);
    if(!proof||archive.number!==number||proof.documentSha256!==sha256||xmlArtifactBytesHash(archive.document)!==sha256){
      return res.status(409).json({error:'invoice_cancellation_export_not_confirmed'});
    }
    if(print&&(orientation==='portrait'||orientation==='landscape')){
      const {pdf}=await bookedCancellationPdf(db,scope,archive,sha256,orientation);
      return res.type('application/pdf').set('Content-Disposition',`attachment; filename="Stornobeleg-${number}.pdf"`).send(pdf);
    }
    return res.type('application/xml').set('Content-Disposition',`attachment; filename="Stornobeleg-${number}.xml"`).send(archive.document);
  }catch(error){
    if(error instanceof InvoiceXmlArtifactError)return res.status(error.status).json({error:error.message});
    return res.status(503).json({error:'invoice_cancellation_export_unavailable'});
  }
});
router.get('/:id/final-advance-reconciliation',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const queryDate=req.query.serviceCompletedOn;
  if(Object.keys(req.query).some(key=>key!=='serviceCompletedOn')||(queryDate!==undefined&&typeof queryDate!=='string'))return res.status(400).json({error:'final_advance_reconciliation_input_invalid'});
  const date=typeof queryDate==='string'?queryDate:undefined;
  try{
    const data=await db.$transaction(async tx=>finalAdvanceReconciliationView(await readFinalAdvanceReconciliation(tx,req.tenantId!,req.params.id,false),date),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
    return res.json({data});
  }catch(error){
    if(error instanceof ChainError||error instanceof EInvoiceDetailsError)return res.status(error.status).json({error:error.message});
    return res.status(503).json({error:'final_advance_reconciliation_failed'});
  }
});
router.post('/:id/final-advance-reconciliation',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const body=req.body;
  const recalculate=body?.confirmation==='RECALCULATE_FINAL_ADVANCES';
  const evidence=parseSameDayAdvanceEvidence(body?.sameDayEvidence);
  if(Object.keys(req.query).length||!body||typeof body!=='object'||Array.isArray(body)
    ||Object.keys(body).some(key=>!['reviewHash','serviceCompletedOn','sameDayEvidence','confirmation'].includes(key))
    ||(body.sameDayEvidence!==undefined&&!evidence)
    ||!reconciliationHash(body.reviewHash)||!(typeof body.serviceCompletedOn==='string'||recalculate&&body.serviceCompletedOn===null)
    ||(!recalculate&&body.confirmation!=='RECONCILE_FINAL_ADVANCES')){
    return res.status(400).json({error:'final_advance_reconciliation_input_invalid'});
  }
  try{
    const organizationId=req.tenantId!;
    const data=await db.$transaction(async tx=>{
      const serviceCompletedOn=body.serviceCompletedOn??undefined;
      const invoiceId=req.params.id;
      const requestHash=chainHash({invoiceId,actorId:req.actorId,reviewHash:body.reviewHash,serviceCompletedOn:body.serviceCompletedOn,...(evidence?{sameDayEvidence:evidence}:{})});
      if(recalculate){
        await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${invoiceId} AND "organizationId"=${organizationId} FOR UPDATE`);
        const replay=await tx.auditLog.findFirst({where:{organizationId,resource:'Invoice',resourceId:invoiceId,action:'FINAL_DRAFT_AMOUNTS_RECALCULATED',changes:{path:['requestHash'],equals:requestHash}},select:{id:true}});
        if(replay){
          const invoice=await tx.invoice.findFirstOrThrow({where:{organizationId,id:invoiceId},select:{number:true}});
          return {invoiceId,invoiceNumber:invoice.number,changed:false};
        }
      }
      const draft=await readFinalAdvanceReconciliation(tx,organizationId,req.params.id,true);
      const result={invoiceId:draft.invoice.id,invoiceNumber:draft.invoice.number};
      if(recalculate){
        const revision=calculateFinalAdvanceRevision(draft,serviceCompletedOn,evidence??undefined);
        if(!revision||revision.reviewHash!==body.reviewHash)throw new ChainError('final_advance_reconciliation_stale');
        const actor=await tx.user.findFirst({where:{organizationId,supabaseId:req.actorId!,status:'ACTIVE',role:req.actorRole},select:{id:true}});
        if(!actor)throw new ChainError('final_advance_reconciliation_actor_unavailable',403);
        const { deduction, payable }=revision;
        await tx.invoice.update({where:{id:draft.invoice.id,organizationId},data:{subtotalAmount:payable.net,taxAmount:payable.tax,totalAmount:payable.gross}});
        await tx.customerOrderBillingInvoice.update({where:{id:draft.billing.id,organizationId},data:{deductedAdvanceNet:deduction.net,deductedAdvanceTax:deduction.tax,deductedAdvanceTotal:deduction.gross}});
        if(revision.basis){
          await tx.invoiceItem.update({where:{id:draft.deduction.id},data:{unitPrice:new Prisma.Decimal(deduction.net).negated(),
            description:revision.afterServiceGross==='0.00'?'Abzüglich vor Leistungsausführung vereinnahmter Abschläge':'Abzüglich bereits erfasster Zahlungen',
            metadata:{...draft.metadata,advancePaymentBasis:revision.basis,
            deductedAdvanceCount:revision.count,deductedAdvanceSubtotalAmount:deduction.net,deductedAdvanceTaxAmount:deduction.tax,deductedAdvanceTotalAmount:deduction.gross} as Prisma.InputJsonValue}});
        }else{
          await tx.invoiceItem.delete({where:{id:draft.deduction.id}});
        }
        if(draft.previousBasis?.transfers||revision.basis?.transfers)await saveOrderAdvanceTransfers(tx,organizationId,invoiceId,revision.basis,true);
        await tx.auditLog.create({data:{organizationId,userId:actor.id,action:'FINAL_DRAFT_AMOUNTS_RECALCULATED',resource:'Invoice',resourceId:draft.invoice.id,changes:{
          requestHash,previousBasis:draft.previousBasis,previousPayable:{net:draft.invoice.subtotalAmount.toFixed(2),tax:draft.invoice.taxAmount.toFixed(2),gross:draft.invoice.totalAmount.toFixed(2)},
          previousDeduction:{net:draft.billing.deductedAdvanceNet.toFixed(2),tax:draft.billing.deductedAdvanceTax.toFixed(2),gross:draft.billing.deductedAdvanceTotal.toFixed(2)},
          deduction,payable,basisHash:revision.basis?chainHash(revision.basis):null,serviceCompletedOn:revision.serviceCompletedOn,
        } as Prisma.InputJsonValue}});
        return {...result,changed:true};
      }
      const basis=reconcileFinalAdvanceBasis(draft,body.serviceCompletedOn,evidence??undefined);
      const basisHash=chainHash(basis);
      if(draft.previousBasis&&chainHash(draft.previousBasis)===basisHash)return {...result,changed:false};
      if(draft.reviewHash!==body.reviewHash)throw new ChainError('final_advance_reconciliation_stale');
      const actor=await tx.user.findFirst({where:{organizationId,supabaseId:req.actorId!,status:'ACTIVE',role:req.actorRole},select:{id:true}});
      if(!actor)throw new ChainError('final_advance_reconciliation_actor_unavailable',403);
      await tx.invoiceItem.update({where:{id:draft.deduction.id},data:{metadata:{...draft.metadata,advancePaymentBasis:basis} as Prisma.InputJsonValue}});
      if(draft.previousBasis?.transfers||basis.transfers)await saveOrderAdvanceTransfers(tx,organizationId,invoiceId,basis,true);
      await tx.auditLog.create({data:{organizationId,userId:actor.id,action:'FINAL_ADVANCE_PAYMENT_RECONCILED',resource:'Invoice',resourceId:draft.invoice.id,
        changes:{previousBasis:draft.previousBasis,basisHash,serviceCompletedOn:basis.serviceCompletedOn} as Prisma.InputJsonValue}});
      return {...result,changed:true};
    },{timeout:15000});
    return res.json({data});
  }catch(error){
    if(error instanceof ChainError||error instanceof EInvoiceDetailsError)return res.status(error.status).json({error:error.message});
    return res.status(503).json({error:'final_advance_reconciliation_failed'});
  }
});
router.get('/:id/xml-preview',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');if(Object.keys(req.query).length)return res.status(400).json({error:'invoice_xml_preview_input_invalid'});
  try{const invoice=await read(req);if(!invoice)return res.status(404).json({error:'invoice_not_found'});
    const {xml:_,...prepared}=await currentInvoiceXmlPreview(db,invoice);
    return res.json({data:{schemaVersion:1,invoiceId:invoice.id,invoiceNumber:invoice.number,dataSource:'SAVED_INVOICE',disposition:'DRAFT_PREVIEW_ONLY',exportAvailable:false,...prepared}});
  }catch{return res.status(500).json({error:'invoice_xml_preview_failed'});}
});
router.post('/:id/xml-preview-check',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');const body=req.body;
  if(Object.keys(req.query).length||!body||Array.isArray(body)||Object.keys(body).some(key=>!['expectedFingerprint','confirmation'].includes(key))||body.confirmation!=='CHECK_INVOICE_XML_DRAFT'||typeof body.expectedFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(body.expectedFingerprint))return res.status(400).json({error:'invoice_xml_preview_input_invalid'});
  let acquired=false;
  try{
    const invoice=await read(req);if(!invoice)return res.status(404).json({error:'invoice_not_found'});
    const prepared=await currentInvoiceXmlPreview(db,invoice);
    if(!prepared.ready||!prepared.xml||prepared.fingerprint!==body.expectedFingerprint)return res.status(409).json({error:'invoice_xml_preview_stale'});
    if(active)return res.status(429).json({error:'invoice_xml_preview_busy'});active=true;acquired=true;
    const result=await validateInvoiceXmlDraft(prepared.xml);
    const latest=await read(req);const current=latest?await currentInvoiceXmlPreview(db,latest):null;
    if(!current?.ready||current.fingerprint!==prepared.fingerprint)return res.status(409).json({error:'invoice_xml_preview_stale'});
    return res.json({data:{schemaVersion:1,invoiceId:invoice.id,invoiceNumber:invoice.number,fingerprint:prepared.fingerprint,detailsVersion:prepared.detailsVersion,disposition:'DRAFT_PREVIEW_ONLY',exportAvailable:false,persisted:false,validatedAt:new Date().toISOString(),...result.summary}});
  }catch{return res.status(503).json({error:'invoice_xml_preview_validator_unavailable'});}
  finally{if(acquired)active=false;}
});
router.get('/:id/xml-release-readiness', requireInvoiceRole('ADMIN','MANAGER'), async (req:OrganizationRequest, res) => {
  res.set('Cache-Control', 'private, no-store');
  if (Object.keys(req.query).length) return res.status(400).json({error:'invoice_xml_readiness_input_invalid'});
  try {
    const data = await db.$transaction(async tx => {
      const scope = {invoiceId:req.params.id, organizationId:req.tenantId!};
      const invoice = await tx.invoice.findFirst({where:{id:scope.invoiceId, organizationId:scope.organizationId}, include});
      if (!invoice) return null;

      const source = await currentInvoiceXmlPreview(tx,invoice);
      const base = {
        schemaVersion:1, invoiceId:invoice.id, invoiceNumber:invoice.number,
        checkedAt:new Date().toISOString(), releaseAvailable:false, issues:source.issues,
      };
      if (!source.ready || !source.fingerprint) {
        return {...base, state:'SOURCE_BLOCKED', evidence:null};
      }

      const checkpoint = await tx.invoiceXmlArtifact.findFirst({
        where:{...scope, sourceFingerprint:source.fingerprint}, orderBy:{version:'desc'},
      });
      if (!checkpoint) {
        const earlier = await tx.invoiceXmlArtifact.findFirst({where:scope, select:{id:true}});
        return {...base, state:earlier ? 'CHECKPOINT_STALE' : 'CHECKPOINT_MISSING', evidence:null};
      }

      const evidence = verifyCurrentXmlArtifact(checkpoint, source, invoice);
      return {...base, state:evidence ? 'TECHNICAL_EVIDENCE_PRESENT' : 'CHECKPOINT_UNVERIFIED', evidence};
    }, {isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
    if (!data) return res.status(404).json({error:'invoice_not_found'});
    return res.json({data});
  } catch {
    return res.status(503).json({error:'invoice_xml_readiness_unavailable'});
  }
});
router.get('/:id/xml-artifacts',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');
  const key=req.query.idempotencyKey;
  if(Object.keys(req.query).some(name=>name!=='idempotencyKey')||(key!==undefined&&(typeof key!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(key))))return res.status(400).json({error:'invoice_xml_artifact_input_invalid'});
  try{
    const invoice=await read(req);if(!invoice)return res.status(404).json({error:'invoice_not_found'});
    const source=await currentInvoiceXmlPreview(db,invoice);
    const rows=await db.invoiceXmlArtifact.findMany({where:{organizationId:req.tenantId!,invoiceId:invoice.id,...(typeof key==='string'?{idempotencyKey:key}:{})},select:xmlArtifactSelect,orderBy:{version:'desc'},take:20});
    return res.json({data:{schemaVersion:1,invoiceId:invoice.id,invoiceNumber:invoice.number,records:rows.map(row=>({...readXmlArtifact(row,false),current:source.ready&&row.sourceFingerprint===source.fingerprint}))}});
  }catch{return res.status(409).json({error:'invoice_xml_artifact_unavailable'});}
});
router.post('/:id/xml-artifacts',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store');const input=parseXmlArtifactInput(req.body);
  if(Object.keys(req.query).length||!input)return res.status(400).json({error:'invoice_xml_artifact_input_invalid'});
  let acquired=false;
  const requestHash=xmlArtifactRequestHash(req.params.id,req.actorId!,input.expectedFingerprint);
  const replayView=async(row:any,invoice:any,reader:typeof db|Prisma.TransactionClient)=>{
    if(row.invoiceId!==req.params.id||row.requestHash!==requestHash)throw new InvoiceXmlArtifactError('invoice_xml_artifact_idempotency_conflict');
    const artifact=readXmlArtifact(row),source=await currentInvoiceXmlPreview(reader,invoice);
    return{...artifact,current:source.ready&&source.fingerprint===row.sourceFingerprint};
  };
  try{
    const invoice=await read(req);if(!invoice)return res.status(404).json({error:'invoice_not_found'});
    const replay=await db.invoiceXmlArtifact.findUnique({where:{organizationId_idempotencyKey:{organizationId:req.tenantId!,idempotencyKey:input.idempotencyKey}}});
    if(replay)return res.json({data:await replayView(replay,invoice,db),replayed:true});
    const prepared=await currentInvoiceXmlPreview(db,invoice);
    if(!prepared.ready||!prepared.xml||prepared.fingerprint!==input.expectedFingerprint)return res.status(409).json({error:'invoice_xml_preview_stale'});
    if(active)return res.status(429).json({error:'invoice_xml_preview_busy'});active=true;acquired=true;
    const validated=await validateInvoiceXmlDraft(prepared.xml);
    if(!validated.summary.accepted)return res.status(422).json({error:'invoice_xml_artifact_rejected',validation:validated.summary});
    const result=await db.$transaction(async tx=>{
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "id"=${req.params.id} AND "organizationId"=${req.tenantId!} FOR UPDATE`);
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "CustomerOrderConfirmation" WHERE "invoiceId"=${req.params.id} AND "organizationId"=${req.tenantId!} ORDER BY "id" FOR UPDATE`);
      const latest=await tx.invoice.findFirst({where:{id:req.params.id,organizationId:req.tenantId!},include});
      if(!latest)throw new InvoiceXmlArtifactError('invoice_not_found',404);
      const existing=await tx.invoiceXmlArtifact.findUnique({where:{organizationId_idempotencyKey:{organizationId:req.tenantId!,idempotencyKey:input.idempotencyKey}}});
      if(existing)return{data:await replayView(existing,latest,tx),replayed:true};
      const current=await currentInvoiceXmlPreview(tx,latest,true);
      if(!current.ready||current.fingerprint!==prepared.fingerprint)throw new InvoiceXmlArtifactError('invoice_xml_preview_stale');
      const previous=await tx.invoiceXmlArtifact.findFirst({where:{organizationId:req.tenantId!,invoiceId:latest.id},orderBy:{version:'desc'},select:{version:true}});
      const data=createXmlArtifactData(latest,prepared,validated,req.actorId!,input.idempotencyKey,(previous?.version??0)+1);
      const saved=await tx.invoiceXmlArtifact.create({data:{...data,manifest:data.manifest as unknown as Prisma.InputJsonValue}});
      return{data:{...readXmlArtifact(saved),current:true},replayed:false};
    });
    return res.status(result.replayed?200:201).json(result);
  }catch(error){
    if(error instanceof InvoiceXmlArtifactError)return res.status(error.status).json({error:error.message});
    if(error instanceof Prisma.PrismaClientKnownRequestError&&error.code==='P2002')return res.status(409).json({error:'invoice_xml_artifact_idempotency_conflict'});
    return res.status(503).json({error:'invoice_xml_artifact_failed'});
  }finally{if(acquired)active=false;}
});
router.get('/:id/xml-artifacts/:artifactId/document',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.set('Cache-Control','private, no-store').set('X-Content-Type-Options','nosniff');
  if(Object.keys(req.query).some(name=>name!=='manifestHash')||typeof req.query.manifestHash!=='string'||!/^[a-f0-9]{64}$/.test(req.query.manifestHash))return res.status(400).json({error:'invoice_xml_artifact_input_invalid'});
  try{
    const row=await db.invoiceXmlArtifact.findFirst({where:{id:req.params.artifactId,invoiceId:req.params.id,organizationId:req.tenantId!}});
    if(!row)return res.status(404).json({error:'invoice_xml_artifact_not_found'});
    const saved=readXmlArtifact(row);
    if(saved.manifestHash!==req.query.manifestHash)return res.status(409).json({error:'invoice_xml_artifact_changed'});
    return res.type('application/xml').set('Content-Disposition',`attachment; filename="${xmlArtifactFilename(saved.invoiceNumber,saved.version)}"`).send(row.document);
  }catch{return res.status(409).json({error:'invoice_xml_artifact_unavailable'});}
});
export default router;
