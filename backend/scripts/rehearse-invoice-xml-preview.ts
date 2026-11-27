import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {calculateInvoiceV1} from '../common/src/invoiceCalculation';
import {parseInvoiceEInvoiceDetails} from '../common/src/invoiceEInvoiceDetails';
import {freezeInvoiceCalculation} from '../services/invoice-service/src/domain/invoiceCalculation';
import {eInvoiceDetailsHash} from '../services/invoice-service/src/domain/invoiceEInvoiceDetails';
import {buildInvoiceXmlPreview} from '../services/invoice-service/src/domain/invoiceXmlPreview';
import {validateInvoiceXmlDraft} from '../services/invoice-service/src/security/invoiceXmlValidator';
import {chainHash,confirmationTotals} from '../services/invoice-service/src/domain/customerOrderConfirmation';
import {GROUPED_VAT_V1,type DocumentAdjustment} from '../common/src/documentAdjustment';

export function createInvoiceXmlFixture(mixed=false,cash=false,reverse=false){
  const items=[{id:'line-1',quantity:'2',unitPrice:'185.5678',taxRate:reverse?'0':'19',unit:'Stk.',description:'Werkstattfertigung & Montage <nach Zeichnung>'},...(mixed?[{id:'line-2',quantity:'3.5',unitPrice:'12.3456',taxRate:reverse?'0':'7',unit:'m2',description:'Synthetische zweite Position'}]:[])];
  const calculation=calculateInvoiceV1(items)!;
  const details=parseInvoiceEInvoiceDetails({schemaVersion:2,service:cash?{kind:'date',date:'2026-10-20'}:{kind:'period',from:'2026-10-01',to:'2026-10-20'},buyerReference:'EXPLICIT-BUYER-REF',payment:{meansCode:cash?'10':'58',iban:cash?null:'DE89370400440532013000'},electronic:{sellerEndpoint:{scheme:'EM',value:'seller@example.test'},buyerEndpoint:{scheme:'EM',value:'buyer@example.test'},sellerContact:{name:'Buchhaltung',phone:'+49 561 123456',email:'contact@example.test'}}})!;
  return{id:'xml-fixture',organizationId:'company-a',number:'XML-MUSTER-2026-0042',status:'DRAFT',currency:'EUR',issueDate:new Date('2026-10-29T00:00:00Z'),dueDate:new Date('2026-11-12T00:00:00Z'),taxTreatment:reverse?'REVERSE_CHARGE_13B':'STANDARD',taxEvidence:reverse?'Synthetischer Labor-Nachweis, keine steuerliche Freigabe':null,taxConfirmedBy:reverse?'labor-manager':null,taxConfirmedAt:reverse?new Date('2026-10-29T10:00:00.000Z'):null,taxNote:reverse?'Steuerschuldnerschaft des Leistungsempfängers':null,subtotalAmount:calculation.subtotalAmount,taxAmount:calculation.taxAmount,totalAmount:calculation.totalAmount,calculationSnapshot:freezeInvoiceCalculation(calculation,items.map(item=>item.id)),items,dispatches:[],payments:[],issuerSnapshot:{name:'Metallbau Muster GmbH',street:'Werkstrasse 7',postalCode:'34117',city:'Kassel',countryCode:'DE',taxNumber:'01234567890',vatId:'DE123456789',iban:'DE89370400440532013000'},customerSnapshot:{name:'Muster Bau GmbH',vatId:reverse?'DE987654321':null,address:{street:'Baustellenweg 12',additionalLine:'Werkhalle Nord',postalCode:'34225',city:'Baunatal',countryCode:'DE'},customerOrderNumber:'PO-42',customerReference:'Bauleitung'},eInvoiceDetails:[{version:3,details,detailsHash:eInvoiceDetailsHash(details)}]};
}
export function createOrderInvoiceXmlFixture(kind:'standard'|'reverse'|'half-cent'|'large-rounding'='standard',adjustment?:DocumentAdjustment,vatCalculation?:typeof GROUPED_VAT_V1):any{
  const reverse=kind==='reverse',base=createInvoiceXmlFixture(false,vatCalculation===GROUPED_VAT_V1,reverse),small=kind==='half-cent'||kind==='large-rounding';
  const items=Array.from({length:kind==='large-rounding'?300:2},(_,index)=>({id:`order-line-${index+1}`,description:small?'Synthetische Centposition':`Baugruppe ${index+1} & Montage`,quantity:small?'1':index?'3.5':'2',unit:'Stk.',unitPrice:small?'0.03':index?'12.3456':'185.5678',taxRate:reverse?'0':'19',metadata:{documentAdjustment:adjustment?{...adjustment}:null,customerOrderConfirmationId:'order-confirmation',customerOrderConfirmationNumber:'AB-XML-0042',customerOrderPosition:index+1,projectName:'XML AB-Projekt'}}));
  const rate=reverse?0:19,totals=confirmationTotals(items,rate,adjustment,vatCalculation);
  const {customerOrderNumber,customerReference,...customer}=base.customerSnapshot;
  const snapshot={schemaVersion:1,quote:{id:'order-quote',number:'ANG-XML-0042',updatedAt:'2026-10-29T10:00:00.000Z',projectName:'XML AB-Projekt'},issuer:base.issuerSnapshot,customer,customerOrderNumber,customerReference,deliveryAddress:null,issueDate:'2026-10-29',deliveryDate:null,paymentTerms:'14 Tage netto',deliveryTerms:'',currency:'EUR',taxTreatment:base.taxTreatment,taxRate:rate.toFixed(2),taxNote:base.taxNote,subtotalAmount:totals.subtotalAmount,taxAmount:totals.taxAmount,totalAmount:totals.totalAmount,...('documentAdjustment'in totals&&totals.documentAdjustment?{documentAdjustment:totals.documentAdjustment}:{}),lines:items.map((item,index)=>({position:index+1,description:item.description,quantity:item.quantity,unit:item.unit,unitPrice:item.unitPrice,taxRate:rate.toFixed(2),netAmount:totals.netAmounts[index]}))};
  if(vatCalculation)Object.assign(snapshot,{vatCalculation});
  return{...base,calculationSnapshot:null,projectId:'order-project',customerId:'order-customer',items,subtotalAmount:totals.subtotalAmount,taxAmount:totals.taxAmount,totalAmount:totals.totalAmount,customerOrderConfirmations:[{id:'order-confirmation',organizationId:base.organizationId,invoiceId:base.id,projectId:'order-project',customerId:'order-customer',quoteId:'order-quote',number:'AB-XML-0042',status:'INVOICED',version:3,snapshot,snapshotHash:chainHash(snapshot),invoiceRequestHash:'f'.repeat(64)}]};
}
function paidFinalInvoiceXmlFixture(reverse = false) {
  const invoice = createOrderInvoiceXmlFixture(reverse ? 'reverse' : 'standard', undefined, GROUPED_VAT_V1);
  const tax = reverse ? '0.00' : '19.00', gross = reverse ? '100.00' : '119.00';
  const first = invoice.items[0];
  invoice.issuerSnapshot.iban = null;
  invoice.items = invoice.items.map((item: any) => ({ ...item, metadata: { ...item.metadata, orderBillingType: 'FINAL' } }));
  invoice.items.push({ ...first, id: 'final-deduction', quantity: '1', unit: 'Pausch.', unitPrice: '-100.00', description: 'Vereinnahmte Abschläge', metadata: {
    customerOrderConfirmationId: first.metadata.customerOrderConfirmationId, customerOrderConfirmationNumber: first.metadata.customerOrderConfirmationNumber,
    isAdvanceDeduction: true, orderBillingType: 'FINAL', deductedAdvanceCount: 2,
    deductedAdvanceSubtotalAmount: '100.00', deductedAdvanceTaxAmount: tax, deductedAdvanceTotalAmount: gross,
    advancePaymentBasis: { serviceCompletedOn: '2026-10-20', advances: ['00004', '00005'].map((suffix, index) => ({
      invoiceId: `fictional-advance-${suffix}`, number: `INV-2026-${suffix}`, issuedOn: '2026-10-01', lastPaidOn: `2026-10-0${6+index}`,
      netAmount: '50.00', taxAmount: reverse ? '0.00' : '9.50', grossAmount: reverse ? '50.00' : '59.50', receiptIds: [`fictional-payment-${suffix}`],
    })) },
  } });
  Object.assign(invoice, { subtotalAmount: '314.35', taxAmount: reverse ? '0.00' : '59.73', totalAmount: reverse ? '314.35' : '374.08' });
  const record = invoice.customerOrderConfirmations[0];
  record.snapshotHash = chainHash(record.snapshot);
  return invoice;
}
export const ORDER_ADJUSTMENT_XML_CASES:Array<{name:string;kind:'standard'|'reverse'|'half-cent';adjustment:DocumentAdjustment;expected:string[]}>= [
  {name:'fixed-discount',kind:'standard',adjustment:{type:'discount',mode:'fixed',value:10,reason:'Vereinbarter Nachlass & Treue'},expected:['414.35','10.00','404.35','76.83','481.18']},
  {name:'percentage-discount',kind:'standard',adjustment:{type:'discount',mode:'percent',value:5,reason:'Nachlass'},expected:['414.35','20.72','393.63','74.79','468.42']},
  {name:'fixed-surcharge',kind:'standard',adjustment:{type:'surcharge',mode:'fixed',value:15.25,reason:'Fracht'},expected:['414.35','15.25','429.60','81.62','511.22']},
  {name:'percentage-surcharge',kind:'standard',adjustment:{type:'surcharge',mode:'percent',value:2.5,reason:'Materialzuschlag'},expected:['414.35','10.36','424.71','80.69','505.40']},
  {name:'reverse-discount',kind:'reverse',adjustment:{type:'discount',mode:'fixed',value:10,reason:'Nachlass'},expected:['414.35','10.00','404.35','0.00','404.35']},
  {name:'reverse-surcharge',kind:'reverse',adjustment:{type:'surcharge',mode:'fixed',value:7.5,reason:'Fracht'},expected:['414.35','7.50','421.85','0.00','421.85']},
  {name:'complete-discount',kind:'standard',adjustment:{type:'discount',mode:'percent',value:100,reason:'Vollständiger Nachlass'},expected:['414.35','414.35','0.00','0.00','0.00']},
  {name:'rounded-zero-discount',kind:'half-cent',adjustment:{type:'discount',mode:'percent',value:5,reason:'Kleiner Nachlass'},expected:['0.06','0.00','0.06','0.01','0.07']},
];
async function standalone(){
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin'}).format(new Date());
  const adjustedMode=process.argv.includes('--standalone-invoice-adjustment-xml');
  const orderMode=process.argv.includes('--standalone-invoice-order-xml')||adjustedMode;
  const directory=resolve(`../tmp/${adjustedMode?'invoice-adjustment-xml':orderMode?'invoice-order-xml':'invoice-xml-preview'}-${day}`);await mkdir(directory,{recursive:true});const cases=[];
  for(const [name,mixed,cash,reverse]of [['standard',false,false,false],['mixed',true,false,false],['cash',false,true,false],['reverse-bank',true,false,true],['reverse-cash',false,true,true]] as const){
    const invoice=createInvoiceXmlFixture(mixed,cash,reverse),before=JSON.stringify(invoice),draft=buildInvoiceXmlPreview(invoice);assert(draft.ready&&draft.xml,JSON.stringify(draft.issues));
    const result=await validateInvoiceXmlDraft(draft.xml);await writeFile(resolve(directory,name+'.xml'),draft.xml);await writeFile(resolve(directory,name+'-report.xml'),result.evidence.reportXml);await writeFile(resolve(directory,name+'-report.html'),result.evidence.reportHtml);
    await writeFile(resolve(directory,name+'-summary.json'),JSON.stringify(result.summary,null,2)+'\n');assert.equal(result.summary.accepted,true,name);assert.equal(JSON.stringify(invoice),before);cases.push({name,...result.summary});
  }
  const draft=buildInvoiceXmlPreview(createInvoiceXmlFixture());assert(draft.xml);
  for(const [name,xml]of [['missing-reference',draft.xml.replace(/<cbc:BuyerReference>[^<]*<\/cbc:BuyerReference>/,'')],['wrong-total',draft.xml.replace('<cbc:PayableAmount currencyID="EUR">441.66</cbc:PayableAmount>','<cbc:PayableAmount currencyID="EUR">441.65</cbc:PayableAmount>')]]){
    const result=await validateInvoiceXmlDraft(xml);assert.equal(result.summary.accepted,false,name);assert(result.summary.errors>0);await writeFile(resolve(directory,name+'-report.xml'),result.evidence.reportXml);await writeFile(resolve(directory,name+'-summary.json'),JSON.stringify(result.summary,null,2)+'\n');cases.push({name,...result.summary});
  }
  const reverse=buildInvoiceXmlPreview(createInvoiceXmlFixture(true,false,true));assert(reverse.xml);
  const withoutBuyer=reverse.xml.replace(/<cac:AccountingCustomerParty>[\s\S]*?<\/cac:AccountingCustomerParty>/,party=>party.replace(/<cac:PartyTaxScheme>[\s\S]*?<\/cac:PartyTaxScheme>/,''));
  const withoutReason=reverse.xml.replace(/<cbc:TaxExemptionReasonCode>[^<]*<\/cbc:TaxExemptionReasonCode>/,'').replace(/<cbc:TaxExemptionReason>[^<]*<\/cbc:TaxExemptionReason>/,'');
  for(const [name,xml,rule]of [
    ['reverse-missing-buyer-id',withoutBuyer,'BR-AE-02'],
    ['reverse-missing-reason',withoutReason,'BR-AE-10'],
    ['reverse-wrong-line-category',reverse.xml.replace('<cac:ClassifiedTaxCategory><cbc:ID>AE</cbc:ID>','<cac:ClassifiedTaxCategory><cbc:ID>S</cbc:ID>'),'BR-S-05'],
    ['reverse-nonzero-tax',reverse.xml.replace(/(<cac:TaxSubtotal><cbc:TaxableAmount[^>]*>[^<]*<\/cbc:TaxableAmount><cbc:TaxAmount[^>]*>)0.00/, '$11.00'),'BR-AE-09'],
  ]){
    assert.notEqual(xml,reverse.xml,name);const result=await validateInvoiceXmlDraft(xml);assert.equal(result.summary.accepted,false,name);assert(result.summary.diagnostics.some(item=>item.code===rule),`${name}: expected ${rule}`);
    await writeFile(resolve(directory,name+'-report.xml'),result.evidence.reportXml);await writeFile(resolve(directory,name+'-summary.json'),JSON.stringify(result.summary,null,2)+'\n');cases.push({name,...result.summary});
  }
  if(orderMode)for(const kind of ['standard','reverse','half-cent','large-rounding'] as const){
    const invoice=createOrderInvoiceXmlFixture(kind),before=JSON.stringify(invoice),draft=buildInvoiceXmlPreview(invoice);assert(draft.ready&&draft.xml,JSON.stringify(draft.issues));
    const result=await validateInvoiceXmlDraft(draft.xml),accepted=kind!=='large-rounding';assert.equal(result.summary.accepted,accepted,kind);if(!accepted)assert(result.summary.diagnostics.some(item=>item.code==='BR-S-09'));
    assert.equal(JSON.stringify(invoice),before);await writeFile(resolve(directory,`order-${kind}.xml`),draft.xml);await writeFile(resolve(directory,`order-${kind}-report.xml`),result.evidence.reportXml);await writeFile(resolve(directory,`order-${kind}-summary.json`),JSON.stringify(result.summary,null,2)+'\n');cases.push({name:`order-${kind}`,...result.summary});
  }
  if(orderMode){
    const name='order-large-rounding-grouped',invoice=createOrderInvoiceXmlFixture('large-rounding',undefined,GROUPED_VAT_V1),before=JSON.stringify(invoice);
    const draft=buildInvoiceXmlPreview(invoice);assert(draft.ready&&draft.xml,JSON.stringify(draft.issues));
    assert.deepEqual([invoice.subtotalAmount,invoice.taxAmount,invoice.totalAmount],['9.00','1.71','10.71']);
    const result=await validateInvoiceXmlDraft(draft.xml);assert.equal(result.summary.accepted,true,name);
    assert.equal(JSON.stringify(invoice),before);await writeFile(resolve(directory,name+'.xml'),draft.xml);await writeFile(resolve(directory,name+'-report.xml'),result.evidence.reportXml);await writeFile(resolve(directory,name+'-summary.json'),JSON.stringify(result.summary,null,2)+'\n');cases.push({name,...result.summary});
  }
  if(orderMode)for(const reverse of [false,true]){
    const name=reverse?'order-final-paid-13b':'order-final-paid-standard',invoice=paidFinalInvoiceXmlFixture(reverse);
    const draft=buildInvoiceXmlPreview(invoice);assert(draft.ready&&draft.xml,JSON.stringify(draft.issues));
    assert.equal((draft.xml.match(/<cac:BillingReference>/g)??[]).length,2);
    assert.match(draft.xml,/<cbc:PrepaidAmount currencyID="EUR">(?:100|119)\.00<\/cbc:PrepaidAmount>/);
    const result=await validateInvoiceXmlDraft(draft.xml);assert.equal(result.summary.accepted,true,JSON.stringify(result.summary.diagnostics));
    await writeFile(resolve(directory,name+'.xml'),draft.xml);await writeFile(resolve(directory,name+'-summary.json'),JSON.stringify(result.summary,null,2)+'\n');cases.push({name,...result.summary});
  }
  if(adjustedMode){
    for(const row of ORDER_ADJUSTMENT_XML_CASES){
      const invoice=createOrderInvoiceXmlFixture(row.kind,row.adjustment),before=JSON.stringify(invoice),draft=buildInvoiceXmlPreview(invoice);assert(draft.ready&&draft.xml,JSON.stringify(draft.issues));
      assert.deepEqual([invoice.customerOrderConfirmations[0].snapshot.documentAdjustment.baseAmount,invoice.customerOrderConfirmations[0].snapshot.documentAdjustment.amount,invoice.subtotalAmount,invoice.taxAmount,invoice.totalAmount],row.expected);
      const result=await validateInvoiceXmlDraft(draft.xml);assert.equal(result.summary.accepted,true,row.name);assert.equal(JSON.stringify(invoice),before);
      await writeFile(resolve(directory,`adjusted-${row.name}.xml`),draft.xml);await writeFile(resolve(directory,`adjusted-${row.name}-report.xml`),result.evidence.reportXml);await writeFile(resolve(directory,`adjusted-${row.name}-summary.json`),JSON.stringify(result.summary,null,2)+'\n');cases.push({name:`adjusted-${row.name}`,...result.summary});
    }
    const original=buildInvoiceXmlPreview(createOrderInvoiceXmlFixture('standard',ORDER_ADJUSTMENT_XML_CASES[0].adjustment)).xml!;
    const reverse=buildInvoiceXmlPreview(createOrderInvoiceXmlFixture('reverse',ORDER_ADJUSTMENT_XML_CASES[4].adjustment)).xml!;
    const block=reverse.match(/<cac:AllowanceCharge>[\s\S]*?<\/cac:AllowanceCharge>/)![0];
    for(const [name,xml]of [
      ['adjusted-wrong-allowance-total',original.replace('<cbc:AllowanceTotalAmount currencyID="EUR">10.00</cbc:AllowanceTotalAmount>','<cbc:AllowanceTotalAmount currencyID="EUR">11.00</cbc:AllowanceTotalAmount>')],
      ['adjusted-missing-reason',original.replace(/<cbc:AllowanceChargeReason>[\s\S]*?<\/cbc:AllowanceChargeReason>/,'')],
      ['adjusted-wrong-reverse-category',reverse.replace(block,block.replace('<cbc:ID>AE</cbc:ID>','<cbc:ID>S</cbc:ID>'))],
    ]){assert.notEqual(xml,name==='adjusted-wrong-reverse-category'?reverse:original);const result=await validateInvoiceXmlDraft(xml);assert.equal(result.summary.accepted,false,name);assert(result.summary.errors>0);await writeFile(resolve(directory,name+'-report.xml'),result.evidence.reportXml);await writeFile(resolve(directory,name+'-summary.json'),JSON.stringify(result.summary,null,2)+'\n');cases.push({name,...result.summary});}
  }
  await writeFile(resolve(directory,'result.json'),JSON.stringify({cases,sourceUnchanged:true,exportAvailable:false,persisted:false},null,2)+'\n');console.log(`PASS: ${cases.filter(row=>row.accepted).length} real KoSIT-accepted draft cases and ${cases.filter(row=>!row.accepted).length} rejected cases; no invoice changes or final export.`);
}
if(process.argv.includes('--standalone-invoice-xml-preview')||process.argv.includes('--standalone-invoice-order-xml')||process.argv.includes('--standalone-invoice-adjustment-xml'))void standalone().catch(error=>{console.error(error);process.exitCode=1;});

