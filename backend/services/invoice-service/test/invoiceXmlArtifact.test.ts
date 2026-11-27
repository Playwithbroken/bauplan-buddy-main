import test from 'node:test';
import assert from 'node:assert/strict';
import {eInvoiceDetailsHash} from '../src/domain/invoiceEInvoiceDetails';
import {createXmlArtifactData,parseXmlArtifactInput,readXmlArtifact,verifyCurrentXmlArtifact,xmlArtifactBytesHash,xmlArtifactFilename} from '../src/domain/invoiceXmlArtifact';
import {INVOICE_XML_PREVIEW_POLICY} from '../src/security/invoiceXmlValidator';
const fingerprint='a'.repeat(64),key='artifact-test-123';
// Unit fixture is an integrity-envelope probe, not evidence of KoSIT acceptance.
const row=()=>{
  const document=Buffer.from('<Invoice/>'),reportXml=Buffer.from('<report/>'),reportHtml=Buffer.from('<html/>');
  const summary={accepted:true,errors:0,warnings:0,diagnostics:[],policy:{...INVOICE_XML_PREVIEW_POLICY},documentSha256:xmlArtifactBytesHash(document),reportXmlSha256:xmlArtifactBytesHash(reportXml),reportHtmlSha256:xmlArtifactBytesHash(reportHtml)};
  return createXmlArtifactData({id:'invoice',number:'RE-2026-1',organizationId:'company'},{xml:document.toString(),fingerprint,detailsVersion:3},{evidence:{accepted:true,exitCode:0,reportXml,reportHtml},summary} as any,'manager',key,1,new Date('2026-11-04T12:00:00.000Z'));
};
test('explicit strict input: no supplied XML, reports, tenant or approval flag',()=>{
  const input={expectedFingerprint:fingerprint,idempotencyKey:key,confirmation:'SAVE_INVOICE_XML_CHECKPOINT'};
  assert.deepEqual(parseXmlArtifactInput(input),{expectedFingerprint:fingerprint,idempotencyKey:key});
  for(const patch of [{xml:'<Invoice/>'},{organizationId:'foreign'},{confirmation:'FINALIZE'},{expectedFingerprint:'bad'},{idempotencyKey:'short'},{expectedFingerprint:null}])assert.equal(parseXmlArtifactInput({...input,...patch}),null);
});
test('complete byte-exact immutable draft envelope and safe download filename',()=>{
  const saved=row(),before=JSON.stringify(saved),view=readXmlArtifact(saved);
  assert.equal(view.version,1);assert.equal(view.detailsVersion,3);assert.equal(view.finalized,false);assert.equal(view.disposition,'VALIDATED_XML_DRAFT');
  assert.equal(view.manifestHash,eInvoiceDetailsHash(saved.manifest));assert.equal(JSON.stringify(saved),before);
  const {document,reportXml,reportHtml,...metadata}=saved;assert.deepEqual(readXmlArtifact(metadata,false),view);
  assert.equal(xmlArtifactFilename('../../RE "123\r\n',1),'.._.._RE__123__-Pruefkopie-v1.xml');
});
test('any changed XML or report bytes prevent download even when metadata is intact',()=>{
  for(const field of ['document','reportXml','reportHtml']){
    const saved=row();(saved as any)[field]=Buffer.from('damaged');assert.throws(()=>readXmlArtifact(saved),/corrupt/);
    (saved as any)[field]=Buffer.alloc(0);assert.throws(()=>readXmlArtifact(saved),/corrupt/);
  }
});
test('release evidence binds accepted XML and reports to the exact saved invoice snapshot',()=>{
  const saved=row();
  const invoice={id:'invoice',organizationId:'company',number:'RE-2026-1'};
  const source={ready:true,fingerprint,detailsVersion:3,xml:'<Invoice/>',issues:[]};
  assert.deepEqual(verifyCurrentXmlArtifact(saved,source,invoice),{
    artifactId:saved.id,version:1,detailsVersion:3,validatedAt:'2026-11-04T12:00:00.000Z',warnings:0,
  });
  for(const changed of [{xml:'<DifferentInvoice/>'},{fingerprint:'b'.repeat(64)},{detailsVersion:4},{ready:false}]){
    assert.equal(verifyCurrentXmlArtifact(saved,{...source,...changed},invoice),null);
  }
  for(const changed of [{number:'RE-2'},{organizationId:'other'},{id:'other'}]){
    assert.equal(verifyCurrentXmlArtifact(saved,source,{...invoice,...changed}),null);
  }
  assert.equal(verifyCurrentXmlArtifact({...saved,reportHtml:Buffer.from('<other/>')},source,invoice),null);
});
test('manifest hash and all row identities/revisions/actor/time/request fields remain bound',()=>{
  for(const patch of [{invoiceId:'foreign'},{organizationId:'other'},{sourceFingerprint:'f'.repeat(64)},{version:2},{id:'different'},{createdBy:'other'},{createdAt:new Date('2026-11-04T12:01:00.000Z')},{idempotencyKey:'different-key'},{requestHash:'0'.repeat(64)}])assert.throws(()=>readXmlArtifact({...row(),...patch}),/corrupt/);
  const saved=row();saved.manifest.invoiceNumber='changed';assert.throws(()=>readXmlArtifact(saved),/corrupt/);
});
test('rehashed semantic corruption never becomes an accepted validated checkpoint',()=>{
  const mutations=[
    (m:any)=>{m.validation.accepted=false;},(m:any)=>{m.validation.errors=1;},
    (m:any)=>{m.validation.policy.validatorConfigurationRelease='other';},
    (m:any)=>{m.validation.documentSha256='0'.repeat(64);},(m:any)=>{m.validation.reportXmlSha256='0'.repeat(64);},
    (m:any)=>{m.validation.validatedAt='2026-11-04T11:00:00.000Z';},
    (m:any)=>{m.validation.diagnostics=[{code:'BR-1',severity:'error',message:'Failure'}];m.validation.warnings=1;},
    (m:any)=>{m.detailsVersion=0;},(m:any)=>{m.disposition='FINAL';},(m:any)=>{m.extra='unsupported';},
    (m:any)=>{m.requestHash='0'.repeat(64);},
  ];
  for(const mutate of mutations){const saved=row();mutate(saved.manifest);saved.manifestHash=eInvoiceDetailsHash(saved.manifest);assert.throws(()=>readXmlArtifact(saved),/corrupt/);}
});
