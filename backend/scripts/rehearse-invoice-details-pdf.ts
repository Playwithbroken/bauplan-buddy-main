// Synthetic PDF corpus only. No database, provider or mail connection.
import assert from 'node:assert/strict';
import {mkdir,writeFile,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {defaultDocumentTemplate,parseInvoiceEInvoiceDetails,parseDocumentTemplate} from '../common/src';
import {renderInvoicePdf} from '../services/invoice-service/src/domain/invoiceEmail';
import {eInvoiceDetailsHash} from '../services/invoice-service/src/domain/invoiceEInvoiceDetails';
import type {InvoiceDispatchSnapshot} from '../services/invoice-service/src/domain/invoiceDispatch';

async function main(){
  const root=resolve('..'),directory=resolve(root,'tmp/pdfs/invoice-details-pdf-2026-10-29'),output=resolve(root,'output/pdf');
  await mkdir(directory,{recursive:true});await mkdir(output,{recursive:true});
  const template={...defaultDocumentTemplate('invoice'),beforeText:'Musterbeleg zur Layoutpruefung - nicht versenden.\nWir berechnen die vereinbarten Leistungen fuer die Werkhalle Nord.',afterText:'Vielen Dank fuer die Zusammenarbeit. Bitte geben Sie bei der Zahlung die Rechnungsnummer an.'};
  const base:InvoiceDispatchSnapshot={schemaVersion:1,capturedAt:'2026-10-29T10:00:00.000Z',presentation:{orientation:'portrait'},documentTemplate:template,
    invoice:{id:'layout-i1',number:'RE-MUSTER-2026-0042',status:'DRAFT',issueDate:'2026-10-29T00:00:00.000Z',dueDate:'2026-11-12T00:00:00.000Z',currency:'EUR',subtotalAmount:'634.89',taxTreatment:'STANDARD',taxNote:null,taxAmount:'120.63',totalAmount:'755.52',projectName:'Werkhalle Nord'},
    issuer:{name:'Metallbau Muster GmbH',street:'Werkstrasse 7',postalCode:'34117',city:'Kassel',countryCode:'DE',taxNumber:'Muster-Steuernummer',vatId:null,iban:'DE89370400440532013000',bic:'COBADEFFXXX',email:'buero@muster.example',phone:'+49 561 123456',website:'www.muster.example',primaryColor:'#0f766e'},
    customer:{id:'layout-c1',number:'K-1008',name:'Muster Bau GmbH',email:'allgemein@kunde.example',customerOrderNumber:'BEST-2026-0042',customerReference:'Frau Muster / Bauleitung',address:{street:'Baustellenweg 12',additionalLine:'Werkhalle Nord',postalCode:'34225',city:'Baunatal',countryCode:'DE'}},
    lines:[
      {position:1,title:'Werkstattfertigung',description:'Stahlbaugruppe einschliesslich Zuschnitt und Bohrungen nach freigegebener Zeichnung.',quantity:'2',unit:'Stk.',unitPrice:'185.5678',taxRate:'19',total:'371.14'},
      {position:2,title:'Montageleistung',description:'Facharbeiterstunden fuer Montage und Anpassung auf der Baustelle.',quantity:'2.5',unit:'Std.',unitPrice:'72.50',taxRate:'19',total:'181.25'},
      {position:3,title:'Anfahrt und Transport',description:'Anlieferung der Baugruppe zur vereinbarten Lieferstelle.',quantity:'1',unit:'Psch.',unitPrice:'82.50',taxRate:'19',total:'82.50'},
    ]};
  const basic={schemaVersion:1,service:{kind:'date',date:'2026-10-20'},buyerReference:'KUNDEN-REFERENZ-BAU-0042',payment:{meansCode:'10',iban:null}};
  const electronic={sellerEndpoint:{scheme:'EM',value:'rechnung@muster.example'},buyerEndpoint:{scheme:'EM',value:'rechnungseingang@kunde.example'},sellerContact:{name:'Buchhaltung / Projektabrechnung',phone:'+49 561 123456',email:'abrechnung@muster.example'}};
  const v1=parseInvoiceEInvoiceDetails(basic)!,v2=parseInvoiceEInvoiceDetails({...basic,schemaVersion:2,service:{kind:'period',from:'2026-10-01',to:'2026-10-20'},payment:{meansCode:'58',iban:base.issuer.iban},electronic})!;
  const longEmail=(prefix:string)=>prefix+'a'.repeat(63)+'@'+'b'.repeat(63)+'.'+'c'.repeat(63)+'.'+'d'.repeat(56)+'.test';
  assert.equal(longEmail('s').length,254);
  const longest=parseInvoiceEInvoiceDetails({...v2,buyerReference:('KUNDEN-REFERENZ-'+ 'A'.repeat(200)).slice(0,200),electronic:{sellerEndpoint:{scheme:'EM',value:longEmail('s')},buyerEndpoint:{scheme:'EM',value:longEmail('b')},sellerContact:{name:'Abteilung Auftragsabrechnung und Projektkoordination '.repeat(5).slice(0,200),phone:'+49 561 123456',email:longEmail('c')}}})!;
  assert(v1&&v2&&longest);
  const manifest:any[]=[];
  for(const kind of ['v1-cash','v2-contact','legacy-audit','legacy-none','long'] as const)for(const orientation of ['portrait','landscape'] as const)for(const paper of ['digital','letterhead'] as const){
    const details=kind==='v1-cash'?v1:kind==='long'?longest:v2;
    const snapshot:InvoiceDispatchSnapshot={...base,presentation:{orientation,...(kind.startsWith('legacy')?{}:{invoiceDetailsVersion:1 as const})},...(kind==='legacy-none'?{}:{eInvoiceDetails:{version:3,details,hash:eInvoiceDetailsHash(details)}})};
    if(kind==='long'){
      snapshot.lines=Array.from({length:12},(_,index)=>({position:index+1,title:`Baugruppe ${index+1}`,description:'Synthetischer Mehrseitenfall mit ausfuehrlicher Leistungsbeschreibung. '.repeat(4),quantity:'1',unit:'Stk.',unitPrice:'10.00',taxRate:'19',total:'10.00'}));
      snapshot.invoice={...snapshot.invoice,subtotalAmount:'120.00',taxAmount:'22.80',totalAmount:'142.80'};
      snapshot.documentTemplate={...template,layout:{...template.layout,topMm:28,letterheadFollowMm:24,bottomMm:25}};
    }
    assert(parseDocumentTemplate(snapshot.documentTemplate));
    const before=JSON.stringify(snapshot),filename=`${kind}-${orientation}-${paper}.pdf`,target=resolve(directory,filename),bytes=await renderInvoicePdf(snapshot,paper);
    assert.equal(JSON.stringify(snapshot),before);assert.equal(bytes.subarray(0,5).toString(),'%PDF-');await writeFile(target,bytes);
    manifest.push({file:target,kind,orientation,paper,details:kind.startsWith('legacy')?null:details,invoice:snapshot.invoice,lines:snapshot.lines});
    if(kind==='v2-contact'&&paper==='digital')await copyFile(target,resolve(output,orientation==='portrait'?'Rechnung-Leistungsdaten-Muster-hochformat.pdf':'Rechnung-Leistungsdaten-Muster-querformat.pdf'));
  }
  await writeFile(resolve(directory,'manifest.json'),JSON.stringify({cases:manifest},null,2)+'\n');
  console.log(`PASS: ${manifest.length} synthetic PDF variants and two sample outputs; input snapshots unchanged.`);
}
void main().catch(error=>{console.error(error);process.exitCode=1;});
