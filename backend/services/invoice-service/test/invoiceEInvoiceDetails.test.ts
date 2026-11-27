import assert from 'node:assert/strict';
import {test} from 'node:test';
import {normalizedIban,normalizedInvoiceEmail,parseInvoiceEInvoiceDetails,validInvoiceServiceDate} from '@bauplan/common';
import {eInvoiceDetailsHash,readEInvoiceDetails,readInvoiceEInvoiceDetails,eInvoiceDetailsView,assertEInvoiceDetailsTransition} from '../src/domain/invoiceEInvoiceDetails';
const details={schemaVersion:1,service:{kind:'date',date:'2026-10-20'},buyerReference:'LAB-BUYER-REF',payment:{meansCode:'58',iban:'DE89370400440532013000'}};
test('explicit service and payment data normalize without inferring PO, issue date or contact',()=>{
  assert.deepEqual(parseInvoiceEInvoiceDetails({...details,buyerReference:' LAB-BUYER-REF ',payment:{meansCode:'58',iban:'de89 3704 0044 0532 0130 00'}}),details);
  assert(parseInvoiceEInvoiceDetails({...details,service:{kind:'period',from:'2026-10-01',to:'2026-10-20'},payment:{meansCode:'10',iban:null}}));
  assert.equal(parseInvoiceEInvoiceDetails({...details,buyerReference:''}),null);
  assert.equal(parseInvoiceEInvoiceDetails({...details,customerOrderNumber:'PO'}),null);
});

const electronic={sellerEndpoint:{scheme:'EM',value:'seller@example.test'},buyerEndpoint:{scheme:'EM',value:'buyer@example.test'},sellerContact:{name:'Buchhaltung',phone:'+49 561 / 12345-6',email:'contact@example.test'}};
test('V2 preserves an explicit complete electronic contact group without upgrading V1 facts',()=>{
  const original=JSON.stringify(details),hash=eInvoiceDetailsHash(details);
  assert.deepEqual(parseInvoiceEInvoiceDetails({...details,schemaVersion:2,electronic}),{...details,schemaVersion:2,electronic});
  assert.deepEqual(parseInvoiceEInvoiceDetails(details),details);assert.equal(JSON.stringify(details),original);assert.equal(eInvoiceDetailsHash(details),hash);
  for(const candidate of [{...details,electronic},{...details,schemaVersion:2},{...details,schemaVersion:3,electronic},{...details,schemaVersion:2,electronic:{...electronic,sellerContact:{name:'Name',email:'contact@example.test'}}}])assert.equal(parseInvoiceEInvoiceDetails(candidate),null);
});
test('V2 bounds mailboxes, contact lines and supported schemes without claiming delivery validation',()=>{
  assert.equal(normalizedInvoiceEmail(' Alice+tag@EXAMPLE.test '),'Alice+tag@example.test');
  for(const email of ['a@b','a..b@example.test','.a@example.test','a.@example.test','a@-example.test','a@example..test','a@x_.test','a@example.test;other@example.test','Name <a@example.test>','a@example.test\n','ü@example.test','a'.repeat(65)+'@example.test','a@'+ 'b'.repeat(64)+'.test'])assert.equal(normalizedInvoiceEmail(email),null,email);
  for(const bad of [{...electronic,sellerEndpoint:{scheme:'0204',value:'12345'}},{...electronic,buyerEndpoint:{scheme:'EM',value:'wrong'}},{...electronic,sellerContact:{...electronic.sellerContact,name:'A\nB'}},{...electronic,sellerContact:{...electronic.sellerContact,phone:'call me'}},{...electronic,sellerContact:{...electronic.sellerContact,phone:'12'}},{...electronic,sellerContact:{...electronic.sellerContact,email:'wrong'}},{...electronic,other:true}])assert.equal(parseInvoiceEInvoiceDetails({...details,schemaVersion:2,electronic:bad}),null);
});
test('V2 cannot silently lose electronic facts and its saved hash covers the entire contact group',()=>{
  const v1=parseInvoiceEInvoiceDetails(details)!,v2=parseInvoiceEInvoiceDetails({...details,schemaVersion:2,electronic})!;
  assert.doesNotThrow(()=>assertEInvoiceDetailsTransition(v1,v2));assert.doesNotThrow(()=>assertEInvoiceDetailsTransition(v2,v2));assert.throws(()=>assertEInvoiceDetailsTransition(v2,v1),/downgrade/);
  const row={version:3,details:v2,detailsHash:eInvoiceDetailsHash(v2)};assert(readEInvoiceDetails(row));
  assert.throws(()=>readEInvoiceDetails({...row,details:{...v2,electronic:{...electronic,sellerContact:{...electronic.sellerContact,email:'changed@example.test'}}}}),/corrupt/);
});
test('invalid, ambiguous and unsupported service/payment values fail closed',()=>{
  for(const service of [{kind:'date',date:'2026-02-30'},{kind:'date',date:'2026-10-20T00:00:00Z'},{kind:'period',from:'2026-10-21',to:'2026-10-20'},{kind:'period',from:'2026-10-01'},{kind:'date',date:'2026-10-20',from:'2026-10-01'},{}])assert.equal(parseInvoiceEInvoiceDetails({...details,service}),null);
  for(const payment of [{meansCode:58,iban:details.payment.iban},{meansCode:'59',iban:details.payment.iban},{meansCode:'58',iban:'DE00370400440532013000'},{meansCode:'10',iban:details.payment.iban},{meansCode:'58',iban:details.payment.iban,mandate:'UNSUPPORTED'}])assert.equal(parseInvoiceEInvoiceDetails({...details,payment}),null);
  for(const buyerReference of ['',' ','x'.repeat(201),'Reference\nOther','Reference\u2028Other'])assert.equal(parseInvoiceEInvoiceDetails({...details,buyerReference}),null);
  assert.equal(normalizedIban('invalid'),null);assert(validInvoiceServiceDate('2024-02-29'));assert(!validInvoiceServiceDate('2025-02-29'));
});
test('saved hashes and bank binding are checked before presenting preparation facts',()=>{
  const row={version:1,details,detailsHash:eInvoiceDetailsHash(details),createdAt:new Date('2026-10-29T10:00:00.000Z')};
  assert(readEInvoiceDetails(row));assert.throws(()=>readEInvoiceDetails({...row,details:{...details,buyerReference:'Changed'}}),/corrupt/);
  const invoice={id:'i1',number:'RE-1',currency:'EUR',status:'DRAFT',issuerSnapshot:{iban:details.payment.iban},eInvoiceDetails:[row]};
  assert(readInvoiceEInvoiceDetails(invoice));assert.throws(()=>readInvoiceEInvoiceDetails({...invoice,issuerSnapshot:{iban:'DE12500105170648489890'}}),/account_mismatch/);
  assert.equal(eInvoiceDetailsView(invoice,row,false).editable,true);
  assert.equal(eInvoiceDetailsView(invoice,row,true).lockedReason,'dispatch_exists');
  assert.equal(eInvoiceDetailsView({...invoice,status:'PAID'},row,false).lockedReason,'not_draft');
  assert.equal(eInvoiceDetailsView({...invoice,currency:'USD'},row,false).lockedReason,'unsupported_currency');
});
