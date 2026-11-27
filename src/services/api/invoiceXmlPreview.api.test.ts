import {invoiceXmlPreviewApi as api,type CancellationDraftView,type XmlArtifact} from './invoiceXmlPreview.api';
import {apiClient} from '@/services/apiClient';
import {createHash} from 'node:crypto';
import {TextEncoder as NodeTextEncoder} from 'node:util';
let mockCurrent=true;
jest.mock('@/services/apiClient',()=>({ApiError:class extends Error{},apiClient:{get:jest.fn(),post:jest.fn(),captureIdentity:()=>()=>mockCurrent}}));
const fingerprint='a'.repeat(64),state={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',dataSource:'SAVED_INVOICE',disposition:'DRAFT_PREVIEW_ONLY',exportAvailable:false,ready:true,fingerprint,detailsVersion:3,issues:[]};
const result={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',fingerprint,detailsVersion:3,disposition:'DRAFT_PREVIEW_ONLY',exportAvailable:false,persisted:false,validatedAt:'2026-10-29T10:00:00.000Z',accepted:true,documentSha256:'b'.repeat(64),reportXmlSha256:'c'.repeat(64),reportHtmlSha256:'d'.repeat(64),policy:{standard:'EN16931',xrechnungVersion:'3.0.2',validatorEngineVersion:'1.6.3',validatorConfigurationRelease:'2026-08-31',cenRulesVersion:'1.3.16',javaRuntimeVersion:'21.0.12+8'},errors:0,warnings:0,diagnostics:[]};
beforeEach(()=>{jest.clearAllMocks();mockCurrent=true;});
it('keeps an advance-transfer cancellation visibly blocked without offering approval or posting',async()=>{
  const blocked:CancellationDraftView={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',originalIssueDate:'2026-10-22',exportAvailable:false,
    blocked:'ADVANCE_TRANSFER',totals:null,draft:null,approval:null,approvalAvailable:false,booking:null,bookingAvailable:false,output:null};
  jest.mocked(apiClient.get).mockResolvedValue({data:blocked});
  await expect(api.cancellationDraft('i1')).resolves.toEqual(blocked);
  jest.mocked(apiClient.get).mockResolvedValue({data:{...blocked,approvalAvailable:true}});
  await expect(api.cancellationDraft('i1')).rejects.toThrow();
});
it('reads only the selected positions from the same original and rejects inconsistent cents',async()=>{
  const signal=new AbortController().signal;
  const base={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',source:fingerprint,currency:'EUR',originalGross:'178.50',positions:[
    {position:1,label:'Material',quantity:'1',unit:'Stk.',net:'100.00'},
    {position:2,label:'Montage',quantity:'1',unit:'Std.',net:'50.00'},
  ]};
  jest.mocked(apiClient.get).mockResolvedValue({data:{...base,preview:null,reviewHash:null}});
  expect((await api.partialCancellation('i1',signal)).positions).toEqual(base.positions);
  const request={source:fingerprint,selected:[1]};
  const preview={selected:[1],net:'100.00',tax:'19.00',gross:'119.00',remainingGross:'59.50'};
  jest.mocked(apiClient.get).mockResolvedValue({data:{...base,preview,reviewHash:fingerprint}});
  expect((await api.partialCancellation('i1',signal,request)).preview).toEqual(preview);
  expect(apiClient.get).toHaveBeenLastCalledWith('/invoices/i1/cancellation-draft/partial-preview',expect.objectContaining({params:{source:fingerprint,positions:'1'}}));
  for(const patch of [{source:'b'.repeat(64)},{preview:{...preview,selected:[2]}},{preview:{...preview,remainingGross:'59.49'}}]){
    jest.mocked(apiClient.get).mockResolvedValue({data:{...base,preview,reviewHash:fingerprint,...patch}});
    await expect(api.partialCancellation('i1',signal,request)).rejects.toThrow();
  }
  mockCurrent=false;
  await expect(api.partialCancellation('i1',signal)).rejects.toThrow();
  expect(apiClient.post).not.toHaveBeenCalled();
});
it('saves and reopens exactly the reviewed subset and its unchanged reason',async()=>{
  const signal=new AbortController().signal,reason='Montage aus dem Auftrag genommen';
  const input={reason,reviewHash:fingerprint,selected:[2]};
  const response={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',source:fingerprint,currency:'EUR',originalGross:'178.50',
    reviewHash:fingerprint,positions:[{position:2,label:'Montage',quantity:'1',unit:'Std.',net:'50.00'}],
    preview:{selected:[2],net:'50.00',tax:'9.50',gross:'59.50',remainingGross:'119.00'},
    draft:{id:'saved-partial-id',reason,createdAt:'2026-11-09T12:00:00.000Z'}};
  jest.mocked(apiClient.post).mockResolvedValue({data:response});
  jest.mocked(apiClient.get).mockResolvedValue({data:response});
  expect(await api.savePartialCancellationDraft('i1',input,signal)).toEqual(response);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/i1/cancellation-draft/partial-draft',
    {...input,confirmation:'SAVE_PARTIAL_CANCELLATION_DRAFT'},expect.objectContaining({signal,retries:0}));
  expect(await api.partialCancellationDraft('i1',signal)).toEqual(response);
  await expect(api.savePartialCancellationDraft('i1',{...input,selected:[1]},signal)).rejects.toThrow();
  await expect(api.savePartialCancellationDraft('i1',{...input,reason:'Fremder Grund'},signal)).rejects.toThrow();
});
it('returns only the byte-verified XML draft and shows diagnostics without a file on rejection',async()=>{
  const signal=new AbortController().signal;
  const draft={invoiceId:'i1',invoiceNumber:'RE-1',source:fingerprint,reviewHash:fingerprint,originalGross:'178.50',
    positions:[{position:2,label:'Montage',quantity:'1',unit:'Std.',net:'50.00'}],
    preview:{selected:[2],net:'50.00',tax:'9.50',gross:'59.50',remainingGross:'119.00'},
    draft:{id:'saved-partial-id',reason:'Montage aus dem Auftrag genommen',createdAt:'2026-11-09T12:00:00.000Z'}};
  const xml='<?xml version="1.0" encoding="UTF-8"?><CreditNote>Prüfentwurf</CreditNote>';
  const response={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',draftId:draft.draft.id,reviewHash:fingerprint,
    documentSha256:createHash('sha256').update(xml).digest('hex'),approvalFingerprint:fingerprint,accepted:true,errors:0,warnings:0,diagnostics:[],xml};
  const oldDigest=Object.getOwnPropertyDescriptor(crypto,'subtle'),oldEncoder=Object.getOwnPropertyDescriptor(globalThis,'TextEncoder');
  Object.defineProperty(globalThis,'TextEncoder',{configurable:true,value:NodeTextEncoder});
  Object.defineProperty(crypto,'subtle',{configurable:true,value:{digest:async(_:string,bytes:ArrayBuffer)=>
    Uint8Array.from(createHash('sha256').update(new Uint8Array(bytes)).digest()).buffer}});
  try{
    jest.mocked(apiClient.post).mockResolvedValue({data:response});
    const checked=await api.checkPartialCancellationXml(draft,signal);
    expect(checked.document?.size).toBe(Buffer.byteLength(xml,'utf8'));
    expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/i1/cancellation-draft/partial-draft/check',
      {draftId:draft.draft.id,reviewHash:fingerprint,confirmation:'CHECK_PARTIAL_CANCELLATION_XML_DRAFT'},expect.objectContaining({signal,retries:0}));
    for(const change of [{draftId:'another-draft'},{reviewHash:'b'.repeat(64)},{xml:xml+'changed'},{accepted:false,errors:1}]){
      jest.mocked(apiClient.post).mockResolvedValue({data:{...response,...change}});
      await expect(api.checkPartialCancellationXml(draft,signal)).rejects.toThrow();
    }
    jest.mocked(apiClient.post).mockResolvedValue({data:{...response,accepted:false,errors:1,approvalFingerprint:null,xml:null}});
    expect(await api.checkPartialCancellationXml(draft,signal)).toEqual({accepted:false,errors:1,warnings:0,diagnostics:[],document:null,approvalFingerprint:null});
    const approved={...draft,schemaVersion:1,currency:'EUR',approvalAvailable:false,
      approval:{number:`ST-TEIL-${draft.draft.id}`,approvedAt:'2026-11-09T12:01:00.000Z',xmlSha256:response.documentSha256}};
    jest.mocked(apiClient.post).mockResolvedValue({data:approved});
    expect(await api.approvePartialCancellation(draft,fingerprint,signal)).toEqual(approved);
    expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/i1/cancellation-draft/partial-draft/approve',
      {draftId:draft.draft.id,reviewHash:draft.reviewHash,fingerprint,confirmation:'APPROVE_PARTIAL_CANCELLATION'},expect.objectContaining({signal,retries:0}));
    for(const change of [{approval:null},{source:'b'.repeat(64)},{approval:{...approved.approval,number:'ST-other'}},{approvalAvailable:true}]){
      jest.mocked(apiClient.post).mockResolvedValue({data:{...approved,...change}});
      await expect(api.approvePartialCancellation(draft,fingerprint,signal)).rejects.toThrow();
    }
    const ready={...approved,bookingAvailable:true,booking:null};
    const booked={...ready,bookingAvailable:false,exportAvailable:true,booking:{date:'2026-11-09',bookedAt:'2026-11-09T12:02:00.000Z'}};
    jest.mocked(apiClient.post).mockResolvedValue({data:booked});
    expect(await api.bookPartialCancellation(ready,signal)).toEqual(booked);
    expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/i1/cancellation-draft/partial-draft/book',
      {draftId:draft.draft.id,number:approved.approval.number,reviewHash:draft.reviewHash,remainingGross:'119.00',confirmation:'BOOK_PARTIAL_CANCELLATION'},expect.objectContaining({signal,retries:0}));
    for(const change of [{booking:null},{booking:{...booked.booking,date:'2026-11-08'}},{approval:{...approved.approval,xmlSha256:fingerprint}}]){
      jest.mocked(apiClient.post).mockResolvedValue({data:{...booked,...change}});
      await expect(api.bookPartialCancellation(ready,signal)).rejects.toThrow();
    }
    const xmlBytes=Uint8Array.from(new NodeTextEncoder().encode(xml)).buffer;
    jest.mocked(apiClient.get).mockResolvedValue(xmlBytes);
    expect((await api.downloadPartialCancellation(booked,signal)).size).toBe(Buffer.byteLength(xml,'utf8'));
    expect(apiClient.get).toHaveBeenLastCalledWith('/invoices/i1/cancellation-draft/partial-draft/document',
      expect.objectContaining({params:{number:approved.approval.number,sha256:approved.approval.xmlSha256},retries:0}));
    jest.mocked(apiClient.get).mockResolvedValue(Uint8Array.from(new NodeTextEncoder().encode(xml+'x')).buffer);
    await expect(api.downloadPartialCancellation(booked,signal)).rejects.toThrow();
    await expect(api.downloadPartialCancellation(ready,signal)).rejects.toThrow();
  }finally{
    if(oldDigest)Object.defineProperty(crypto,'subtle',oldDigest);else Reflect.deleteProperty(crypto,'subtle');
    if(oldEncoder)Object.defineProperty(globalThis,'TextEncoder',oldEncoder);else Reflect.deleteProperty(globalThis,'TextEncoder');
  }
});
it('binds internal cancellation approval to the checked draft and keeps external export unavailable',async()=>{
  const id='e4c9001c-21b6-4319-952a-c9cf73dbdb11',approvedAt='2026-11-06T12:00:00.000Z';
  const approved={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',originalIssueDate:'2026-11-05',blocked:null,
    totals:{currency:'EUR',net:'-100.00',tax:'-19.00',gross:'-119.00'},exportAvailable:false,
    draft:{id,reason:'Doppelt angekündigt',createdAt:approvedAt},approval:{number:`ST-${id}`,approvedAt},approvalAvailable:false,
    booking:null,bookingAvailable:false,output:null};
  jest.mocked(apiClient.post).mockResolvedValue({data:approved});
  expect(await api.approveCancellationDraft('i1',id,fingerprint)).toEqual(approved);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/i1/cancellation-draft/approve',
    {draftId:id,fingerprint,confirmation:'APPROVE_FULL_CANCELLATION'},expect.objectContaining({retries:0}));
  for(const patch of [{refundDueAmount:'120.00'},{refundDueAmount:'-1.00'},{exportAvailable:true,output:{xmlSha256:fingerprint}},{output:{xmlSha256:fingerprint}},{approval:null},{approvalAvailable:true},{approval:{number:'ST-other',approvedAt}}]){
    jest.mocked(apiClient.post).mockResolvedValue({data:{...approved,...patch}});
    await expect(api.approveCancellationDraft('i1',id,fingerprint)).rejects.toThrow();
  }
  const booked={...approved,booking:{bookingDate:'2026-11-06',bookedAt:approvedAt}};
  jest.mocked(apiClient.post).mockResolvedValue({data:booked});
  expect(await api.bookCancellation('i1',approved.approval.number)).toEqual(booked);
  jest.mocked(apiClient.post).mockResolvedValue({data:{...booked,refundDueAmount:'119.00'}});
  await expect(api.bookCancellation('i1',approved.approval.number)).rejects.toThrow();
  expect((await api.bookCancellation('i1',approved.approval.number,undefined,'119.00')).refundDueAmount).toBe('119.00');
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/i1/cancellation-draft/book',
    {number:approved.approval.number,confirmation:'BOOK_FULL_CANCELLATION',expectedRefundDueAmount:'119.00'},expect.objectContaining({retries:0}));
  jest.mocked(apiClient.post).mockResolvedValue({data:{...booked,bookingAvailable:true}});
  await expect(api.bookCancellation('i1',approved.approval.number)).rejects.toThrow();
  const downloadable={...booked,exportAvailable:true,output:{xmlSha256:fingerprint}};
  jest.mocked(apiClient.get).mockResolvedValue({data:downloadable});
  expect(await api.cancellationDraft('i1')).toEqual(downloadable);
  jest.mocked(apiClient.get).mockResolvedValue({data:{...downloadable,output:{xmlSha256:'invalid'}}});
  await expect(api.cancellationDraft('i1')).rejects.toThrow();
});
it('binds explicit invoice approval to a single source, print orientation and write key',async()=>{
  const approved={state:'RELEASED',invoiceId:'i1',invoiceNumber:'RE-1',releasedAt:result.validatedAt,
    artifactVersion:1,pdfSha256:'b'.repeat(64),xmlSha256:'c'.repeat(64)};
  jest.mocked(apiClient.post).mockResolvedValue({data:approved});
  expect(await api.approve('i1',fingerprint,'landscape','attempt-key')).toEqual(approved);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/i1/release',{
    approvalHash:fingerprint,orientation:'landscape',idempotencyKey:'attempt-key',confirmation:'RELEASE_CHECKED_INVOICE',
  },expect.objectContaining({retries:0}));
  for(const patch of [{invoiceId:'other'},{state:'READY'},{xmlSha256:null}]){
    jest.mocked(apiClient.post).mockResolvedValue({data:{...approved,...patch}});
    await expect(api.approve('i1',fingerprint,'landscape','attempt-key')).rejects.toThrow();
  }
});
it('loads only draft release evidence for the requested invoice and current account',async()=>{
  const response={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',releaseAvailable:false,
    checkedAt:result.validatedAt,issues:[],state:'TECHNICAL_EVIDENCE_PRESENT',
    evidence:{artifactId:'artifact-1',version:1,detailsVersion:3,validatedAt:result.validatedAt,warnings:1}};
  jest.mocked(apiClient.get).mockResolvedValue({data:response});
  const {signal}=new AbortController();
  expect(await api.releaseReadiness('i1',signal)).toEqual(response);
  expect(apiClient.get).toHaveBeenCalledWith('/invoices/i1/xml-release-readiness',expect.objectContaining({signal,retries:0}));
  expect(apiClient.post).not.toHaveBeenCalled();
  for(const patch of [
    {invoiceId:'other'},{releaseAvailable:true},{checkedAt:'yesterday'},{state:'CHECKPOINT_STALE'},
    {evidence:null},{evidence:{...response.evidence,validatedAt:'2026-10-29T10:01:00.000Z'}},
    {state:'SOURCE_BLOCKED',evidence:null},{state:'FINAL',evidence:null},
  ]){
    jest.mocked(apiClient.get).mockResolvedValue({data:{...response,...patch}});
    await expect(api.releaseReadiness('i1')).rejects.toThrow();
  }
  const blocked={...response,state:'SOURCE_BLOCKED',evidence:null,issues:[{code:'missing_details',message:'Grunddaten speichern.'}]};
  jest.mocked(apiClient.get).mockResolvedValue({data:blocked});
  expect(await api.releaseReadiness('i1')).toEqual(blocked);
  jest.mocked(apiClient.get).mockImplementationOnce(async()=>{mockCurrent=false;return{data:response};});
  await expect(api.releaseReadiness('i1')).rejects.toThrow();
});
it('prepares without checking and runs only the explicit fingerprint-bound non-retrying check',async()=>{
  jest.mocked(apiClient.get).mockResolvedValue({data:state});expect(await api.prepare('i1')).toEqual(state);expect(apiClient.post).not.toHaveBeenCalled();
  jest.mocked(apiClient.post).mockResolvedValue({data:result});expect(await api.check('i1',fingerprint)).toEqual(result);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/i1/xml-preview-check',{expectedFingerprint:fingerprint,confirmation:'CHECK_INVOICE_XML_DRAFT'},expect.objectContaining({retries:0,timeout:75000}));
});
it.each([{invoiceId:'other'},{exportAvailable:true},{persisted:true},{fingerprint:'f'.repeat(64)},{accepted:true,errors:1},{policy:{...result.policy,validatorConfigurationRelease:'old'}},{diagnostics:[{code:'BR-1',severity:'error',message:'Error'}]}])('rejects contradictory or unbound result %j',async patch=>{
  jest.mocked(apiClient.post).mockResolvedValue({data:{...result,...patch}});await expect(api.check('i1',fingerprint)).rejects.toThrow();
});
it.each([{ready:false},{fingerprint:null},{detailsVersion:0}])('rejects unsafe preparation %j',async patch=>{
  jest.mocked(apiClient.get).mockResolvedValue({data:{...state,...patch}});await expect(api.prepare('i1')).rejects.toThrow();
});
it('accepts a rejected diagnostic, never sends invalid input, and discards old-session results',async()=>{
  jest.mocked(apiClient.post).mockResolvedValue({data:{...result,accepted:false,errors:1,diagnostics:[{code:'BR-10',severity:'error',message:'Buyer reference missing'}]}});expect((await api.check('i1',fingerprint)).accepted).toBe(false);
  jest.clearAllMocks();await expect(api.check('i1','bad')).rejects.toThrow();expect(apiClient.post).not.toHaveBeenCalled();
  jest.mocked(apiClient.get).mockImplementationOnce(async()=>{mockCurrent=false;return{data:state};});await expect(api.prepare('i1')).rejects.toThrow();
});
const saved:XmlArtifact={id:'artifact-1',invoiceId:'i1',invoiceNumber:'RE-1',version:1,sourceFingerprint:fingerprint,detailsVersion:3,idempotencyKey:'artifact-key-1',createdAt:result.validatedAt,manifestHash:'e'.repeat(64),validation:result,disposition:'VALIDATED_XML_DRAFT',finalized:false,current:true};
it('stores only a fingerprint and stable key with no retries or supplied XML',async()=>{
  jest.mocked(apiClient.post).mockResolvedValue({data:saved});expect(await api.saveArtifact('i1',fingerprint,saved.idempotencyKey)).toEqual(saved);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/i1/xml-artifacts',{expectedFingerprint:fingerprint,idempotencyKey:saved.idempotencyKey,confirmation:'SAVE_INVOICE_XML_CHECKPOINT'},expect.objectContaining({retries:0,timeout:75000}));
});
it.each([{finalized:true},{disposition:'FINAL'},{invoiceId:'foreign'},{sourceFingerprint:'0'.repeat(64)},{idempotencyKey:'other-key'},{validation:{...result,accepted:false,errors:1}},{createdAt:'old'}])('rejects mismatched checkpoint %j',async patch=>{
  jest.mocked(apiClient.post).mockResolvedValue({data:{...saved,...patch}});await expect(api.saveArtifact('i1',fingerprint,saved.idempotencyKey)).rejects.toThrow();
});
it('reads only own descending versions and uses a dedicated key lookup for lost writes',async()=>{
  const list={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',records:[saved]};jest.mocked(apiClient.get).mockResolvedValue({data:list});expect((await api.artifacts('i1',undefined,saved.idempotencyKey)).records).toEqual([saved]);expect(apiClient.get).toHaveBeenCalledWith('/invoices/i1/xml-artifacts',expect.objectContaining({params:{idempotencyKey:saved.idempotencyKey},retries:0}));
  for(const records of [[saved,saved],[saved,{...saved,id:'artifact-2',version:2}],[{...saved,invoiceId:'foreign'}]]){jest.mocked(apiClient.get).mockResolvedValue({data:{...list,records}});await expect(api.artifacts('i1')).rejects.toThrow();}
});
it('binds download to artifact hash, verifies exact bytes, and discards a changed account',async()=>{
  const bytes=new Uint8Array([60,120,47,62]).buffer,expected='2a31f44da4bd7dec2b479c3489f98ed5ed8f490f2c274b51e3e3ab27f0c1072d';
  const old=Object.getOwnPropertyDescriptor(crypto,'subtle');Object.defineProperty(crypto,'subtle',{configurable:true,value:{digest:jest.fn().mockResolvedValue(new Uint8Array(expected.match(/../g)!.map(value=>parseInt(value,16))).buffer)}});
  try{
    const source={...saved,validation:{...saved.validation,documentSha256:expected}};jest.mocked(apiClient.get).mockResolvedValue(bytes);expect(await api.downloadArtifact('i1',source)).toBeInstanceOf(Blob);
    expect(apiClient.get).toHaveBeenCalledWith('/invoices/i1/xml-artifacts/artifact-1/document',expect.objectContaining({params:{manifestHash:saved.manifestHash},retries:0}));
    await expect(api.downloadArtifact('i1',saved)).rejects.toThrow();jest.mocked(apiClient.get).mockResolvedValue({xml:'wrong'});await expect(api.downloadArtifact('i1',source)).rejects.toThrow();
    jest.mocked(apiClient.get).mockImplementationOnce(async()=>{mockCurrent=false;return bytes;});await expect(api.downloadArtifact('i1',source)).rejects.toThrow();
  }finally{if(old)Object.defineProperty(crypto,'subtle',old);else Reflect.deleteProperty(crypto,'subtle');}
});
it('rejects changed cancellation bytes and an account switch during download verification',async()=>{
  const bytes=new Uint8Array([60,120,47,62]).buffer;
  const id='e4c9001c-21b6-4319-952a-c9cf73dbdb11',approvedAt='2026-11-06T12:00:00.000Z';
  const view:CancellationDraftView={schemaVersion:1,invoiceId:'i1',invoiceNumber:'RE-1',originalIssueDate:'2026-11-05',
    blocked:null,totals:{currency:'EUR',net:'-100.00',tax:'-19.00',gross:'-119.00'},
    exportAvailable:true,output:{xmlSha256:fingerprint},draft:{id,reason:'Doppelt angekündigt',createdAt:approvedAt},
    approval:{number:`ST-${id}`,approvedAt},approvalAvailable:false,
    booking:{bookingDate:'2026-11-06',bookedAt:approvedAt},bookingAvailable:false};
  const old=Object.getOwnPropertyDescriptor(crypto,'subtle');
  const expectedDigest=new Uint8Array(32).fill(0xaa).buffer;
  const digest=jest.fn().mockResolvedValue(expectedDigest);
  Object.defineProperty(crypto,'subtle',{configurable:true,value:{digest}});
  try{
    jest.mocked(apiClient.get).mockResolvedValue(bytes);
    expect((await api.downloadCancellation(view)).type).toBe('application/xml');
    expect(apiClient.get).toHaveBeenCalledWith('/invoices/i1/cancellation-draft/document',expect.objectContaining({
      params:{number:`ST-${id}`,sha256:fingerprint},retries:0,
    }));
    digest.mockResolvedValueOnce(new ArrayBuffer(32));
    await expect(api.downloadCancellation(view)).rejects.toThrow();
    digest.mockImplementationOnce(async()=>{mockCurrent=false;return expectedDigest;});
    await expect(api.downloadCancellation(view)).rejects.toThrow();
  }finally{if(old)Object.defineProperty(crypto,'subtle',old);else Reflect.deleteProperty(crypto,'subtle');}
});
