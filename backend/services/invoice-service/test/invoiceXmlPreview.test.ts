import assert from 'node:assert/strict';
import test from 'node:test';
import {createInvoiceXmlFixture,createOrderInvoiceXmlFixture} from '../../../scripts/rehearse-invoice-xml-preview';
import {buildInvoiceXmlPreview,cancellationReason} from '../src/domain/invoiceXmlPreview';
import {invoiceXmlDiagnostics} from '../src/security/invoiceXmlValidator';
import {eInvoiceDetailsHash} from '../src/domain/invoiceEInvoiceDetails';
import {invoiceXmlCalculation} from '../src/domain/invoiceXmlCalculation';
import {invoiceEInvoicePreflight} from '../src/domain/invoiceEInvoicePreflight';
import {chainHash} from '../src/domain/customerOrderConfirmation';
import type {DocumentAdjustment} from '../../../common/src/documentAdjustment';

const adjustedCases:Array<{name:string;kind?:'reverse'|'half-cent';adjustment:DocumentAdjustment;expected:string[]}>=[
  {name:'fixed discount',adjustment:{type:'discount',mode:'fixed',value:10,reason:'Vereinbarter Nachlass & Treue'},expected:['414.35','10.00','404.35','76.83','481.18']},
  {name:'percentage discount',adjustment:{type:'discount',mode:'percent',value:5,reason:'Nachlass'},expected:['414.35','20.72','393.63','74.79','468.42']},
  {name:'fixed surcharge',adjustment:{type:'surcharge',mode:'fixed',value:15.25,reason:'Fracht'},expected:['414.35','15.25','429.60','81.62','511.22']},
  {name:'percentage surcharge',adjustment:{type:'surcharge',mode:'percent',value:2.5,reason:'Materialzuschlag'},expected:['414.35','10.36','424.71','80.69','505.40']},
  {name:'reverse-charge discount',kind:'reverse',adjustment:{type:'discount',mode:'fixed',value:10,reason:'Nachlass'},expected:['414.35','10.00','404.35','0.00','404.35']},
  {name:'reverse-charge surcharge',kind:'reverse',adjustment:{type:'surcharge',mode:'fixed',value:7.5,reason:'Fracht'},expected:['414.35','7.50','421.85','0.00','421.85']},
  {name:'complete discount',adjustment:{type:'discount',mode:'percent',value:100,reason:'Vollständiger Nachlass'},expected:['414.35','414.35','0.00','0.00','0.00']},
  {name:'rounded-zero discount preserves explicit grouped VAT policy',kind:'half-cent',adjustment:{type:'discount',mode:'percent',value:5,reason:'Kleiner Nachlass'},expected:['0.06','0.00','0.06','0.01','0.07']},
];
for(const row of adjustedCases)test(`saved AB document adjustment: ${row.name}`,()=>{
  const invoice=createOrderInvoiceXmlFixture(row.kind??'standard',row.adjustment),before=JSON.stringify(invoice),draft=buildInvoiceXmlPreview(invoice);
  assert(draft.ready&&draft.xml,JSON.stringify(draft.issues));
  const projection=invoiceXmlCalculation(invoice),calculation=projection.calculation!;
  assert.equal(calculation.policy,'ORDER_CONFIRMATION_DOCUMENT_ADJUSTMENT_V1');
  const xml=draft.xml,charge=row.adjustment.type==='surcharge';
  assert.match(xml,new RegExp(`<cbc:ChargeIndicator>${charge}</cbc:ChargeIndicator>`));
  assert(xml.includes(`<cbc:LineExtensionAmount currencyID="EUR">${row.expected[0]}</cbc:LineExtensionAmount><cbc:TaxExclusiveAmount currencyID="EUR">${row.expected[2]}</cbc:TaxExclusiveAmount>`));
  assert(xml.includes(`<cbc:${charge?'Charge':'Allowance'}TotalAmount currencyID="EUR">${row.expected[1]}</cbc:${charge?'Charge':'Allowance'}TotalAmount>`));
  assert(xml.includes(`<cbc:PayableAmount currencyID="EUR">${row.expected[4]}</cbc:PayableAmount>`));
  assert(xml.includes(`<cbc:TaxableAmount currencyID="EUR">${row.expected[2]}</cbc:TaxableAmount>`));
  assert(xml.includes(`<cbc:TaxAmount currencyID="EUR">${row.expected[3]}</cbc:TaxAmount>`));
  assert.equal(xml.includes('<cbc:MultiplierFactorNumeric>'),row.adjustment.mode==='percent');
  if(row.adjustment.mode==='percent')assert(xml.includes(`<cbc:MultiplierFactorNumeric>${row.adjustment.value}</cbc:MultiplierFactorNumeric>`));
  assert.equal(calculation.lines[0].netAmount,invoice.customerOrderConfirmations[0].snapshot.lines[0].netAmount);
  if(!row.kind)assert(xml.includes('<cbc:PriceAmount currencyID="EUR">185.5678</cbc:PriceAmount>'));
  assert.equal(invoice.calculationSnapshot,null);assert.equal(JSON.stringify(invoice),before);
  assert.equal(buildInvoiceXmlPreview({...invoice,items:[...invoice.items].reverse()}).xml,xml);
});

test('draft XML copies exact saved V1 totals, high precision prices, endpoints and service facts without mutation',()=>{
  const invoice=createInvoiceXmlFixture(true),before=JSON.stringify(invoice),draft=buildInvoiceXmlPreview(invoice);assert(draft.ready&&draft.xml);assert.match(draft.xml,/>185\.5678<\/cbc:PriceAmount>/);assert.match(draft.xml,/<cbc:Percent>7\.00<\/cbc:Percent>/);assert.match(draft.xml,/Werkstattfertigung &amp; Montage &lt;nach Zeichnung&gt;/);assert.match(draft.xml,/<cbc:StartDate>2026-10-01/);assert.equal(JSON.stringify(invoice),before);
  const reordered=buildInvoiceXmlPreview({...invoice,items:[...invoice.items].reverse()});assert.equal(reordered.xml,draft.xml);assert.equal(reordered.fingerprint,draft.fingerprint);
});
test('full cancellation uses a separate draft ID and original reference without changing source XML',()=>{
  const invoice=createInvoiceXmlFixture(true,false,true);
  const original=buildInvoiceXmlPreview(invoice);
  const credit=buildInvoiceXmlPreview(invoice,{id:'credit-fixture',reason:'Erneut & doppelt erstellt',issuedOn:'2026-11-06'});
  assert(credit.ready&&credit.xml&&original.xml);
  assert.match(credit.xml,/<CreditNote xmlns=/);
  assert.match(credit.xml,/<cbc:ID>ST-ENTW-credit-fixture<\/cbc:ID>/);
  assert.match(credit.xml,/<cbc:CreditNoteTypeCode>381<\/cbc:CreditNoteTypeCode>/);
  assert.match(credit.xml,/<cac:BillingReference><cac:InvoiceDocumentReference><cbc:ID>[^<]+<\/cbc:ID><cbc:IssueDate>2026-/);
  assert(credit.xml.includes(`<cbc:ID>${invoice.number}</cbc:ID>`));
  assert.match(credit.xml,/<cbc:CreditedQuantity unitCode=/);
  assert.match(credit.xml,/<cbc:TaxAmount currencyID="EUR">0.00<\/cbc:TaxAmount>/);
  assert.match(credit.xml,/Erneut &amp; doppelt erstellt/);
  assert.doesNotMatch(credit.xml,/<cac:PayeeFinancialAccount>/);
  assert.equal(buildInvoiceXmlPreview(invoice).xml,original.xml);
  assert.notEqual(credit.fingerprint,original.fingerprint);
  for(const reason of ['kurz','x'.repeat(501),'Text\u0000mit Steuerzeichen'])assert.equal(cancellationReason(reason),null);
});
test('unsupported, incomplete and corrupt saved sources remain blocked without a substitute calculation or live data',()=>{
  const invoice=createInvoiceXmlFixture(),v1={...invoice.eInvoiceDetails[0].details,schemaVersion:1};delete (v1 as any).electronic;
  for(const patch of [{status:'SENT'},{currency:'JPY'},{taxTreatment:'REVERSE_CHARGE_13B'},{calculationSnapshot:null},{totalAmount:'441.65'},{issuerSnapshot:{...invoice.issuerSnapshot,vatId:null}},{issuerSnapshot:{...invoice.issuerSnapshot,countryCode:'AT'}},{eInvoiceDetails:[]},{eInvoiceDetails:[{...invoice.eInvoiceDetails[0],detailsHash:'changed'}]},{eInvoiceDetails:[{version:1,details:v1,detailsHash:eInvoiceDetailsHash(v1)}]},{dispatches:[{id:'d'}]},{payments:[{id:'p'}]},{items:[{...invoice.items[0],unit:'constructor'}]},{items:[{...invoice.items[0],metadata:{documentAdjustment:{value:10}}}]}]){const result=buildInvoiceXmlPreview({...invoice,...patch,organization:{vatId:'LIVE'},customer:{name:'LIVE'}});assert.equal(result.ready,false);assert(result.issues.length);assert.equal(result.xml,undefined);assert.equal(result.fingerprint,null);}
});
test('XML controls are rejected, escaping preserves meaning, and fingerprints bind the saved revision',()=>{
  const invoice=createInvoiceXmlFixture(),initial=buildInvoiceXmlPreview(invoice);
  assert.equal(buildInvoiceXmlPreview({...invoice,items:[{...invoice.items[0],description:'Unsafe\u0000text'}]}).ready,false);
  assert.notEqual(buildInvoiceXmlPreview({...invoice,eInvoiceDetails:[{...invoice.eInvoiceDetails[0],version:4}]}).fingerprint,initial.fingerprint);
  assert.equal(buildInvoiceXmlPreview({...invoice,organization:{name:'LIVE-CHANGED'}}).fingerprint,initial.fingerprint);
});
test('confirmed reverse charge copies zero tax, saved buyer identity and one AE breakdown without changing source values',()=>{
  const invoice=createInvoiceXmlFixture(true,false,true),before=JSON.stringify(invoice),draft=buildInvoiceXmlPreview(invoice);assert(draft.ready&&draft.xml,JSON.stringify(draft.issues));
  assert.equal((draft.xml.match(/<cac:TaxSubtotal>/g)||[]).length,1);assert.equal((draft.xml.match(/<cac:ClassifiedTaxCategory><cbc:ID>AE<\/cbc:ID>/g)||[]).length,2);
  assert.match(draft.xml,/<cbc:TaxExemptionReasonCode>VATEX-EU-AE<\/cbc:TaxExemptionReasonCode>/);assert.match(draft.xml,/<cbc:TaxExemptionReason>Steuerschuldnerschaft des Leistungsempfängers<\/cbc:TaxExemptionReason>/);
  assert.match(draft.xml,/<cac:AccountingCustomerParty>[\s\S]*?<cac:PartyTaxScheme><cbc:CompanyID>DE987654321<\/cbc:CompanyID>/);assert.match(draft.xml,/<cbc:TaxAmount currencyID="EUR">0.00<\/cbc:TaxAmount>/);
  assert.match(draft.xml,/>185\.5678<\/cbc:PriceAmount>/);assert.equal(JSON.stringify(invoice),before);assert(!draft.xml.includes(invoice.taxEvidence!));
  const withParagraph = buildInvoiceXmlPreview({ ...invoice, taxNote: `${invoice.taxNote} (§ 13b UStG)` });
  assert.equal(withParagraph.ready,true);
  assert.match(withParagraph.xml ?? '',/<cbc:TaxExemptionReason>Steuerschuldnerschaft des Leistungsempfängers \(§ 13b UStG\)<\/cbc:TaxExemptionReason>/);
  assert.match(withParagraph.xml ?? '',/<cbc:Note>Steuerschuldnerschaft des Leistungsempfängers \(§ 13b UStG\)/);
  assert.notEqual(withParagraph.fingerprint,draft.fingerprint);
});
test('reverse charge requires complete saved confirmation and German buyer identity; ordinary zero tax and mixed treatment remain blocked',()=>{
  const invoice=createInvoiceXmlFixture(false,false,true);
  for(const patch of [{taxEvidence:null},{taxEvidence:'x'},{taxConfirmedBy:null},{taxConfirmedBy:''},{taxConfirmedAt:null},{taxConfirmedAt:'not-a-date'},{taxConfirmedAt:'2026-02-30T10:00:00.000Z'},{taxConfirmedAt:new Date(NaN)},{taxNote:null},{taxNote:'Steuerfrei'},{customerSnapshot:{...invoice.customerSnapshot,vatId:null}},{customerSnapshot:{...invoice.customerSnapshot,vatId:'ATU12345678'}},{customerSnapshot:{...invoice.customerSnapshot,vatId:'DE123'}},{taxTreatment:'STANDARD',taxNote:'0 % / steuerfrei / Reverse Charge / § 13b'},{taxTreatment:'UNSUPPORTED_ZERO_CATEGORY'}]){
    const result=buildInvoiceXmlPreview({...invoice,...patch,customer:{vatId:'DE987654321'}});assert.equal(result.ready,false);assert.equal(result.xml,undefined);assert.equal(result.fingerprint,null);assert(result.issues.length);
  }
  const mixed=buildInvoiceXmlPreview({...createInvoiceXmlFixture(true),taxTreatment:'REVERSE_CHARGE_13B',taxEvidence:invoice.taxEvidence,taxConfirmedAt:invoice.taxConfirmedAt,taxConfirmedBy:invoice.taxConfirmedBy,taxNote:invoice.taxNote});assert.equal(mixed.ready,false);assert(mixed.issues.some(issue=>issue.code==='tax_scope'));
});
test('reverse-charge fingerprints bind evidence, actor and timestamp even if output XML is identical; no live master data is borrowed',()=>{
  const invoice=createInvoiceXmlFixture(false,false,true),initial=buildInvoiceXmlPreview(invoice);assert(initial.ready);
  for(const patch of [{taxEvidence:'Anderer gespeicherter Nachweis'},{taxConfirmedBy:'another-manager'},{taxConfirmedAt:new Date('2026-10-29T11:00:00.000Z')}]){const next=buildInvoiceXmlPreview({...invoice,...patch});assert(next.ready);assert.equal(next.xml,initial.xml);assert.notEqual(next.fingerprint,initial.fingerprint);}
  assert.equal(buildInvoiceXmlPreview({...invoice,taxConfirmedAt:invoice.taxConfirmedAt!.toISOString()}).fingerprint,initial.fingerprint);
  assert.equal(buildInvoiceXmlPreview({...invoice,customer:{vatId:'DE111111111'},organization:{vatId:'DE222222222'}}).fingerprint,initial.fingerprint);
});
test('KoSIT VARL messages are bounded plain diagnostics and processing failures never become accepted',()=>{
  const result=invoiceXmlDiagnostics('<rep:report><rep:message code="BR-CO-26" level="error">Supplier &amp; identifier &lt;script&gt;</rep:message><rep:message code="W-1" level="warning">Hint</rep:message><rep:message code="I-1" level="information">Info</rep:message></rep:report>',false);
  assert.deepEqual([result.errors,result.warnings],[1,1]);assert.equal(result.diagnostics[0].message,'Supplier & identifier <script>');assert.equal(result.diagnostics[0].code,'BR-CO-26');
  assert.equal(invoiceXmlDiagnostics('<report/>',false).errors,1);assert.throws(()=>invoiceXmlDiagnostics('<rep:message code="FAIL" level="error">Error</rep:message>',true),/conflict/);
});
test('diagnostic display is capped while full error counts remain visible',()=>{
  const result=invoiceXmlDiagnostics('<rep:message code="R-1" level="error">Rule</rep:message>'.repeat(80),false);assert.equal(result.errors,80);assert.equal(result.diagnostics.length,50);
  assert.deepEqual(invoiceXmlDiagnostics('<report/>',true),{errors:0,warnings:0,diagnostics:[]});
});
test('AB projection validates frozen rows and source, preserves original line VAT and never creates a generic snapshot',()=>{
  for(const kind of ['standard','reverse','half-cent','large-rounding'] as const){const invoice=createOrderInvoiceXmlFixture(kind),before=JSON.stringify(invoice),projection=invoiceXmlCalculation(invoice),draft=buildInvoiceXmlPreview(invoice);assert.equal(projection.source,'ORDER_CONFIRMATION_V1');assert.equal(projection.calculation!.policy,'ORDER_CONFIRMATION_LINE_VAT_V1');assert(draft.ready&&draft.xml,JSON.stringify(draft.issues));assert.equal(invoice.calculationSnapshot,null);assert.equal(JSON.stringify(invoice),before);assert.equal(buildInvoiceXmlPreview({...invoice,items:[...invoice.items].reverse()}).xml,draft.xml);assert.equal(invoiceEInvoicePreflight(invoice).checks.find(row=>row.code==='saved_calculation')!.state,'present');}
  const half=buildInvoiceXmlPreview(createOrderInvoiceXmlFixture('half-cent'));assert.match(half.xml!,/<cbc:TaxAmount currencyID="EUR">0.02<\/cbc:TaxAmount>/);assert.match(half.xml!,/<cbc:PayableAmount currencyID="EUR">0.08<\/cbc:PayableAmount>/);
});
test('new AB projection uses group VAT and rejects a changed calculation version or substituted legacy totals',()=>{
  const invoice=createOrderInvoiceXmlFixture('large-rounding',undefined,'GROUPED_VAT_V1');
  const record=invoice.customerOrderConfirmations[0];
  const calculation=invoiceXmlCalculation(invoice).calculation!;
  assert.equal(calculation.policy,'ORDER_CONFIRMATION_GROUPED_VAT_V1');
  assert.deepEqual(calculation.taxBreakdown,[{rate:'19.00',taxableAmount:'9.00',taxAmount:'1.71'}]);
  const draft=buildInvoiceXmlPreview(invoice);
  assert.equal(draft.ready,true);
  assert.match(draft.xml!,/<cbc:PayableAmount currencyID="EUR">10.71<\/cbc:PayableAmount>/);

  const unknown={...record.snapshot,vatCalculation:'UNKNOWN_FUTURE_POLICY'};
  const wrongTotals={...record.snapshot,taxAmount:'3.00',totalAmount:'12.00'};
  for(const snapshot of [unknown,wrongTotals]){
    const changed={...invoice,taxAmount:snapshot.taxAmount,totalAmount:snapshot.totalAmount,customerOrderConfirmations:[{...record,snapshot,snapshotHash:chainHash(snapshot)}]};
    assert.equal(buildInvoiceXmlPreview(changed).ready,false);
  }
});
test('AB links are mandatory: metadata alone, ambiguous sources, wrong hashes, identities and changed amounts never enable XML',()=>{
  const invoice=createOrderInvoiceXmlFixture(),record=invoice.customerOrderConfirmations[0],generic=createInvoiceXmlFixture();
  const patches=[{customerOrderConfirmations:[]},{customerOrderConfirmations:[record,record]},{calculationSnapshot:generic.calculationSnapshot},{customerOrderConfirmations:[{...record,status:'CONFIRMED'}]},{customerOrderConfirmations:[{...record,organizationId:'foreign'}]},{customerOrderConfirmations:[{...record,invoiceId:'other'}]},{customerOrderConfirmations:[{...record,projectId:'other'}]},{customerOrderConfirmations:[{...record,customerId:'other'}]},{customerOrderConfirmations:[{...record,snapshotHash:'0'.repeat(64)}]},{totalAmount:'1.00'},{issuerSnapshot:{...invoice.issuerSnapshot,name:'LIVE-CHANGED'}},{customerSnapshot:{...invoice.customerSnapshot,customerReference:'LATE-OVERRIDE'}},{items:[{...invoice.items[0],description:'Changed'},invoice.items[1]]},{items:[{...invoice.items[0],metadata:{...invoice.items[0].metadata,customerOrderPosition:2}},invoice.items[1]]}];
  for(const patch of patches){const draft=buildInvoiceXmlPreview({...invoice,...patch});assert.equal(draft.ready,false);assert.equal(draft.xml,undefined);assert.equal(draft.fingerprint,null);}
});
test('malformed AB terms and corrupt row prices cannot be hidden behind a rehashed snapshot',()=>{
  const invoice=createOrderInvoiceXmlFixture(),record=invoice.customerOrderConfirmations[0];
  for(const snapshot of [{...record.snapshot,documentAdjustment:{type:'discount',mode:'fixed',value:'1.00',reason:'Labor'}},{...record.snapshot,lines:record.snapshot.lines.map((line:any,index:number)=>index?line:{...line,unitPrice:'186.5678'})}]){const draft=buildInvoiceXmlPreview({...invoice,customerOrderConfirmations:[{...record,snapshot,snapshotHash:chainHash(snapshot)}]});assert.equal(draft.ready,false);assert(draft.issues.length);}
});
test('adjusted AB sources reject rehashed summaries, inconsistent rows and hidden alternate totals',()=>{
  const mutations:Array<(invoice:any)=>void>=[
    invoice=>{invoice.customerOrderConfirmations[0].snapshot.documentAdjustment.amount='9.99';},
    invoice=>{invoice.customerOrderConfirmations[0].snapshot.documentAdjustment.baseAmount='414.34';},
    invoice=>{invoice.customerOrderConfirmations[0].snapshot.documentAdjustment.extra='unsupported';},
    invoice=>{invoice.customerOrderConfirmations[0].snapshot.documentAdjustment.value='10';},
    invoice=>{invoice.customerOrderConfirmations[0].snapshot.documentAdjustment.value=0;},
    invoice=>{delete invoice.items[1].metadata.documentAdjustment;},
    invoice=>{invoice.items[1].metadata.documentAdjustment={...invoice.items[1].metadata.documentAdjustment,reason:'Andere Bedingung'};},
    invoice=>{invoice.items[0].metadata.documentAdjustment.extra='unsupported';},
    invoice=>{invoice.items[0].metadata.discountPercent=5;},
    invoice=>{delete invoice.customerOrderConfirmations[0].snapshot.documentAdjustment;},
    invoice=>{invoice.items[0].taxRate='7';invoice.customerOrderConfirmations[0].snapshot.lines[0].taxRate='7.00';},
    invoice=>{const saved=invoice.customerOrderConfirmations[0].snapshot;saved.taxAmount=invoice.taxAmount='76.82';saved.totalAmount=invoice.totalAmount='481.17';},
  ];
  for(const mutate of mutations){
    const invoice=createOrderInvoiceXmlFixture('standard',adjustedCases[0].adjustment);mutate(invoice);
    const record=invoice.customerOrderConfirmations[0];record.snapshotHash=chainHash(record.snapshot);
    const before=JSON.stringify(invoice),draft=buildInvoiceXmlPreview(invoice);
    assert.equal(draft.ready,false);assert.equal(draft.xml,undefined);assert.equal(draft.fingerprint,null);assert.equal(JSON.stringify(invoice),before);
  }
});
test('adjusted fingerprints bind source revisions and neither missing links nor generic metadata can enable terms',()=>{
  const invoice=createOrderInvoiceXmlFixture('standard',adjustedCases[0].adjustment),initial=buildInvoiceXmlPreview(invoice),record=invoice.customerOrderConfirmations[0];assert(initial.ready);
  const next=buildInvoiceXmlPreview({...invoice,customerOrderConfirmations:[{...record,version:4}]});assert(next.ready);assert.equal(next.xml,initial.xml);assert.notEqual(next.fingerprint,initial.fingerprint);
  assert.equal(buildInvoiceXmlPreview({...invoice,items:[...invoice.items].reverse()}).fingerprint,initial.fingerprint);
  assert.equal(buildInvoiceXmlPreview({...invoice,customerOrderConfirmations:[]}).ready,false);
  const generic=createInvoiceXmlFixture();generic.items.forEach((item:any)=>{item.metadata={...item.metadata,documentAdjustment:adjustedCases[0].adjustment};});
  assert.equal(buildInvoiceXmlPreview(generic).ready,false);
  const preflight=invoiceEInvoicePreflight(invoice);assert.match(preflight.checks.find(row=>row.code==='saved_calculation')!.message,/Nachlass oder Zuschlag/);assert.equal(preflight.validation,'NOT_RUN');assert.equal(preflight.exportAvailable,false);
});
test('AB fingerprints bind the immutable source revision and ignore mutable quote/master-data replacements',()=>{
  const invoice=createOrderInvoiceXmlFixture(),initial=buildInvoiceXmlPreview(invoice),record=invoice.customerOrderConfirmations[0];assert(initial.ready);
  const next=buildInvoiceXmlPreview({...invoice,customerOrderConfirmations:[{...record,version:4}]});assert(next.ready);assert.equal(next.xml,initial.xml);assert.notEqual(next.fingerprint,initial.fingerprint);
  assert.equal(buildInvoiceXmlPreview({...invoice,quote:{totalAmount:'1.00'},customer:{name:'LIVE'},organization:{name:'LIVE'}}).fingerprint,initial.fingerprint);
});
