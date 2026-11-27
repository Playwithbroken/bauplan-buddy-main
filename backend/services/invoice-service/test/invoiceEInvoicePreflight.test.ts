import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateInvoiceV1 } from '@bauplan/common';
import { freezeInvoiceCalculation } from '../src/domain/invoiceCalculation';
import { invoiceEInvoicePreflight } from '../src/domain/invoiceEInvoicePreflight';
import { eInvoiceDetailsHash } from '../src/domain/invoiceEInvoiceDetails';
const fixture=()=>{
  const calculation=calculateInvoiceV1([{ quantity:2,unitPrice:185.5678,taxRate:19 }])!;
  return { ...calculation,id:'invoice-a',number:'RE-A',issueDate:new Date('2026-10-19'),dueDate:new Date('2026-11-19'),status:'DRAFT',taxTreatment:'STANDARD',items:[{ id:'item-a',quantity:2,unitPrice:185.5678,taxRate:19,unit:'Std.' }],calculationSnapshot:freezeInvoiceCalculation(calculation,['item-a']),
    issuerSnapshot:{ name:'Frozen firm',street:'Street 1',postalCode:'12345',city:'Town',countryCode:'DE',taxNumber:'123',iban:'DE89370400440532013000' },customerSnapshot:{ name:'Frozen buyer',address:{ street:'Street 2',postalCode:'12345',city:'Town',countryCode:'DE' },customerOrderNumber:'NOT-A-BUYER-REFERENCE',customerReference:'Person' } };
};
test('V1 inspection uses exact saved amounts and is never a generated/validated invoice',()=>{
  const invoice=fixture(),before=JSON.stringify(invoice),result=invoiceEInvoicePreflight(invoice);
  assert.deepEqual(result.totals,{ currency:'EUR',net:'371.14',tax:'70.52',gross:'441.66' });
  for(const code of ['saved_calculation','seller_address','buyer_address','payment_account','unit_codes','tax_category']) assert.equal(result.checks.find(c=>c.code===code)!.state,'present');
  assert.equal(result.exportAvailable,false); assert.equal(result.validation,'NOT_RUN'); assert.equal(JSON.stringify(invoice),before);
});
test('legacy and damaged snapshots are blocked, not recomputed or replaced by live data',()=>{
  for(const snapshot of [null,{}, { ...fixture().calculationSnapshot,totalAmount:'441.65' }]){
    const result=invoiceEInvoicePreflight({ ...fixture(),calculationSnapshot:snapshot,organization:{ name:'LIVE' },customer:{ legalName:'LIVE' } });
    assert.equal(result.totals,null); assert.equal(result.checks.find(c=>c.code==='saved_calculation')!.state,'blocked'); assert(!JSON.stringify(result).includes('LIVE'));
  }
});
test('paid status, contact email, PO and arbitrary undeclared snapshot keys never guess missing export facts',()=>{
  const invoice=fixture(); const result=invoiceEInvoicePreflight({ ...invoice,status:'PAID',issueDate:new Date(),serviceDate:new Date(),customerSnapshot:{ ...invoice.customerSnapshot,email:'buyer@example.test',buyerReference:'UNSUPPORTED' },issuerSnapshot:{ ...invoice.issuerSnapshot,email:'seller@example.test' } });
  for(const code of ['service_date','buyer_reference','electronic_addresses','seller_contact','payment_method']) assert.equal(result.checks.find(c=>c.code===code)!.state,'missing');
  assert.equal(result.exportAvailable,false); assert.equal(result.validation,'NOT_RUN');
});
test('free-form addresses, invalid IBAN and unknown unit remain actionable gaps without echoing private metadata',()=>{
  const invoice=fixture(); invoice.items[0].unit='Unbekannt';
  const result=invoiceEInvoicePreflight({ ...invoice,issuerSnapshot:{ ...invoice.issuerSnapshot,iban:'DE00370400440532013000' },customerSnapshot:{ name:'Buyer',address:{ legacyAddress:'Street 2, Town' } } });
  for(const code of ['buyer_address','payment_account','unit_codes']) assert.equal(result.checks.find(c=>c.code===code)!.state,'missing');
  assert.match(result.checks.find(c=>c.code==='unit_codes')!.message,/Position 1/);
});
test('zero standard VAT is not automatically exempt or reverse charge; reverse charge requires frozen proof and buyer ID',()=>{
  const invoice=fixture(); const rows=[{ ...invoice.items[0],taxRate:0 }];
  const ordinary=invoiceEInvoicePreflight({ ...invoice,items:rows }); assert.equal(ordinary.checks.find(c=>c.code==='tax_category')!.state,'missing');
  const reverse=invoiceEInvoicePreflight({ ...invoice,items:rows,taxTreatment:'REVERSE_CHARGE_13B',taxNote:'Steuerschuldnerschaft des Leistungsempfängers',taxEvidence:'Proof',taxConfirmedAt:new Date(),taxConfirmedBy:'manager' });
  assert.equal(reverse.checks.find(c=>c.code==='tax_category')!.state,'present'); assert.equal(reverse.checks.find(c=>c.code==='reverse_charge_buyer_id')!.state,'missing');
  assert.equal(reverse.checks.find(c=>c.code==='saved_calculation')!.state,'blocked'); // Changed lines cannot reuse a 19% calculation.
});
test('prototype properties are not unit codes and invalid calendar dates are not present data',()=>{
  const invoice=fixture();for(const unit of ['constructor','toString','__proto__']) assert.equal(invoiceEInvoicePreflight({ ...invoice,items:[{ ...invoice.items[0],unit }] }).checks.find(c=>c.code==='unit_codes')!.state,'missing');
  assert.equal(invoiceEInvoicePreflight({ ...invoice,issueDate:new Date('2026-10-19T15:20:00.000Z') }).checks.find(c=>c.code==='invoice_header')!.state,'present');
  for(const patch of [{ issueDate:'2026-02-30' },{ dueDate:'2026-01-01' },{ currency:'JPY' }]) assert.equal(invoiceEInvoicePreflight({ ...invoice,...patch }).checks.find(c=>c.code==='invoice_header')!.state,'missing');
});
test('explicit versioned facts fill only their own gaps; XML and undeclared endpoints stay blocked',()=>{
  const details={schemaVersion:1,service:{kind:'period',from:'2026-10-01',to:'2026-10-20'},buyerReference:'BUYER-REF',payment:{meansCode:'58',iban:'DE89370400440532013000'}};
  const invoice={...fixture(),eInvoiceDetails:[{version:2,details,detailsHash:eInvoiceDetailsHash(details)}]};
  const result=invoiceEInvoicePreflight(invoice);
  for(const code of ['service_date','buyer_reference','payment_method'])assert.equal(result.checks.find(row=>row.code===code)?.state,'present');
  for(const code of ['electronic_addresses','seller_contact'])assert.equal(result.checks.find(row=>row.code===code)?.state,'missing');
  assert.equal(result.exportAvailable,false);assert.equal(result.validation,'NOT_RUN');
  const invalid=invoiceEInvoicePreflight({...invoice,eInvoiceDetails:[{...invoice.eInvoiceDetails[0],detailsHash:'changed'}]});
  assert.equal(invalid.checks.find(row=>row.code==='e_invoice_details')?.state,'blocked');assert.equal(invalid.checks.find(row=>row.code==='service_date')?.state,'missing');
});
test('explicit cash preparation does not invent a bank account or a received payment',()=>{
  const details={schemaVersion:1,service:{kind:'date',date:'2026-10-20'},buyerReference:'BUYER-REF',payment:{meansCode:'10',iban:null}};
  const original=fixture(), invoice={...original,issuerSnapshot:{...original.issuerSnapshot,iban:null},eInvoiceDetails:[{version:1,details,detailsHash:eInvoiceDetailsHash(details)}]};
  const result=invoiceEInvoicePreflight(invoice);assert.equal(result.checks.find(row=>row.code==='payment_account')?.state,'present');assert.equal(invoice.status,'DRAFT');assert.equal(result.exportAvailable,false);
});

test('only explicit intact V2 facts satisfy electronic endpoints and the designated contact, without XML approval',()=>{
  const details={schemaVersion:2,service:{kind:'date',date:'2026-10-20'},buyerReference:'BUYER-REF',payment:{meansCode:'10',iban:null},electronic:{sellerEndpoint:{scheme:'EM',value:'seller@example.test'},buyerEndpoint:{scheme:'EM',value:'buyer@example.test'},sellerContact:{name:'Buchhaltung',phone:'+49 561 123456',email:'contact@example.test'}}};
  const invoice={...fixture(),eInvoiceDetails:[{version:3,details,detailsHash:eInvoiceDetailsHash(details)}]},before=JSON.stringify(invoice);
  const result=invoiceEInvoicePreflight(invoice);for(const code of ['service_date','buyer_reference','payment_method','electronic_addresses','seller_contact'])assert.equal(result.checks.find(row=>row.code===code)?.state,'present');
  assert.equal(result.exportAvailable,false);assert.equal(result.validation,'NOT_RUN');assert.equal(JSON.stringify(invoice),before);
  const bad=invoiceEInvoicePreflight({...invoice,eInvoiceDetails:[{...invoice.eInvoiceDetails[0],detailsHash:'corrupt'}]});
  for(const code of ['electronic_addresses','seller_contact'])assert.equal(bad.checks.find(row=>row.code===code)?.state,'missing');
  assert.equal(bad.checks.find(row=>row.code==='e_invoice_details')?.state,'blocked');
});
