import {positionTitleFields,REVERSE_CHARGE_REQUIRED_TEXT} from '@bauplan/common';
import {invoiceXmlCalculation,InvoiceXmlCalculationError} from './invoiceXmlCalculation';
import {eInvoiceDetailsHash,readInvoiceEInvoiceDetails} from './invoiceEInvoiceDetails';
import {invoiceEInvoicePreflight,invoiceUnitCode} from './invoiceEInvoicePreflight';
import {partialCancellationNumber,partialCancellationPreview} from './invoicePartialCancellation';
import {finalAdvanceTotals,lateAdvanceTotals} from './orderAdvancePayments';
import {Prisma} from '@bauplan/database';
import {advanceTransferNotes} from './orderAdvanceTransfer';

export type XmlPreviewIssue={code:string;message:string};
export type XmlPreviewSource={ready:boolean;fingerprint:string|null;detailsVersion:number|null;issues:XmlPreviewIssue[];xml?:string};
export const XML_PREVIEW_PROFILE='urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0';
const validText=(value:unknown):value is string=>typeof value==='string'&&value.length<=4000&&Array.from(value).every(char=>{const n=char.codePointAt(0)!;return n===9||n===10||n===13||n>=32&&n<=0xd7ff||n>=0xe000&&n<=0xfffd||n>=0x10000&&n<=0x10ffff;});
export function cancellationReason(value:unknown):string|null {
  if(!validText(value))return null;
  const reason=value.trim();
  return reason.length>=8&&reason.length<=500?reason:null;
}
const x=(value:string)=>{if(!validText(value))throw new Error('invoice_xml_text_invalid');return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');};
const tag=(name:string,value:string)=>`<${name}>${x(value)}</${name}>`;
const amount=(name:string,value:string)=>`<cbc:${name} currencyID="EUR">${x(value)}</cbc:${name}>`;
const germanVatId=(value:unknown):string|null=>typeof value==='string'&&/^DE\d{9}$/.test(value.replace(/\s/g,''))?value.replace(/\s/g,''):null;
const confirmationTime=(value:unknown):string|null=>{
  if(value instanceof Date)return Number.isFinite(value.getTime())?value.toISOString():null;
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value))return null;
  const date=new Date(value);return Number.isFinite(date.getTime())&&date.toISOString()===value?value:null;
};
const category=(rate:string,reverse:boolean,exemption?:string)=>`<cbc:ID>${reverse?'AE':'S'}</cbc:ID>${tag('cbc:Percent',rate)}${exemption?`<cbc:TaxExemptionReasonCode>VATEX-EU-AE</cbc:TaxExemptionReasonCode>${tag('cbc:TaxExemptionReason',exemption)}`:''}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>`;

/** Temporary draft diagnostic only. Saved V1/AB amounts are verified and copied,
 * never replaced by the legacy browser generator or a different calculation. */
type Cancellation = {id:string;reason:string;issuedOn:string} & (
  {partialPositions?:never;approvedNumber?:string;customerBalance?:boolean}
  | {partialPositions:number[];approvedNumber?:string;customerBalance?:never}
);
export function buildInvoiceXmlPreview(invoice:any,cancellation?:Cancellation):XmlPreviewSource {
  const issues:XmlPreviewIssue[]=[];const add=(code:string,message:string)=>{if(!issues.some(issue=>issue.code===code))issues.push({code,message});};
  if(invoice.status!=='DRAFT')add('draft_only','Der Prüflauf unterstützt derzeit ausschließlich Rechnungsentwürfe.');
  if(invoice.currency!=='EUR')add('currency','Der Prüflauf unterstützt derzeit EUR.');
  if(invoice.dispatches?.length||invoice.payments?.length)add('already_used','Für diesen Entwurf existiert bereits ein Versandauftrag oder Zahlungseingang.');
  const check=invoiceEInvoicePreflight(invoice);
  for(const row of check.checks)if(!['invoice_status','xml_validation'].includes(row.code)&&row.state!=='present')add(row.code,row.message);
  let saved:ReturnType<typeof readInvoiceEInvoiceDetails>=null;
  try{saved=readInvoiceEInvoiceDetails(invoice);}catch{add('details_invalid','Die gespeicherte Grunddatenrevision ist widersprüchlich.');}
  if(saved?.details.schemaVersion!==2)add('contact_format','Bitte vollständige elektronische Rechnungsadressen und Kontaktstelle speichern.');
  let calculation:ReturnType<typeof invoiceXmlCalculation>|null=null;
  try{calculation=invoiceXmlCalculation(invoice);}catch(error){add(error instanceof InvoiceXmlCalculationError?error.code:'saved_calculation',error instanceof InvoiceXmlCalculationError?error.message:'Die gespeicherte Rechenversion passt nicht zum Beleg.');}
  if(!calculation?.calculation)add('saved_calculation','Dieser Beleg besitzt keine unterstützte gespeicherte V1-Rechenversion. Altbelege werden nicht nachberechnet.');
  const advanceBasis=calculation?.calculation?.advancePaymentBasis;
  if(!cancellation&&calculation?.calculation?.prepaidAmount){
    const service=saved?.details.service;
    if(!advanceBasis)add('final_advance_evidence_missing','Dieser Schlussrechnungsentwurf braucht einen nachvollziehbaren Abgleich der Zahlungseingänge.');
    else if(service&&(service.kind==='date'?service.date:service.to)!==advanceBasis.serviceCompletedOn)add('final_service_date_mismatch','Das Leistungsdatum oder das Ende des Leistungszeitraums muss dem Datum entsprechen, das beim Abzug der Abschläge geprüft wurde.');
  }
  const reverse=invoice.taxTreatment==='REVERSE_CHARGE_13B',confirmedAt=confirmationTime(invoice.taxConfirmedAt);
  if(reverse){
    if(!confirmedAt||!validText(invoice.taxEvidence)||invoice.taxEvidence.trim().length<3||invoice.taxEvidence.length>500||!validText(invoice.taxConfirmedBy)||!invoice.taxConfirmedBy.trim()||invoice.taxConfirmedBy.length>128||!validText(invoice.taxNote)||!invoice.taxNote.includes(REVERSE_CHARGE_REQUIRED_TEXT))add('reverse_charge_confirmation','Für § 13b müssen Nachweis, Bestätigung mit gültigem Zeitpunkt und der Hinweis zur Steuerschuldnerschaft im Beleg gespeichert sein.');
    if(!calculation?.calculation||calculation.calculation.lines.some(line=>Number(line.taxRate)!==0)||calculation.calculation.taxAmount!=='0.00')add('tax_scope','Ein bestätigter §-13b-Entwurf muss in allen Positionen einen Steuersatz und Steuerbetrag von 0 enthalten.');
  }else if(invoice.taxTreatment!=='STANDARD'||calculation?.calculation?.lines.some(line=>Number(line.taxRate)<=0))add('tax_scope','Standardsteuer wird mit positiven Steuersätzen unterstützt. Für andere 0-%-Fälle fehlt eine eindeutige Steuerkategorie; aus einem Freitext wird kein § 13b abgeleitet.');
  const seller=invoice.issuerSnapshot,buyer=invoice.customerSnapshot;
  if(!germanVatId(seller?.vatId))add('seller_identifier','Dieser erste Prüflauf benötigt eine gespeicherte deutsche USt-ID des Ausstellers. Eine Steuernummer ersetzt die Unternehmenskennung nicht.');
  if(reverse&&!germanVatId(buyer?.vatId))add('reverse_charge_buyer_identifier','Dieser §-13b-Prüflauf benötigt eine im Beleg gespeicherte deutsche USt-ID des Kunden. Aktuelle Stammdaten oder eine Steuernummer werden nicht als Ersatz verwendet.');
  if(seller?.countryCode!=='DE'||buyer?.address?.countryCode!=='DE')add('country_scope','Der erste Prüflauf unterstützt strukturierte Firmen- und Kundenanschriften in Deutschland.');
  if(invoice.items?.some((item:any)=>item.metadata&&Object.keys(item.metadata).some(key=>/adjustment|discount|surcharge/i.test(key)&&!(calculation?.source==='ORDER_CONFIRMATION_V1'&&key==='documentAdjustment'))))add('adjustment_scope','Dieser Nachlass- oder Zuschlagskontext besitzt keine unterstützte gespeicherte AB-Rechenbasis.');
  const partial=cancellation?.partialPositions;
  const correction=partial&&calculation&&!issues.length?partialCancellationPreview(calculation,partial).correction:null;
  if(partial&&(!correction||cancellation.customerBalance
    ||cancellation.approvedNumber!==undefined&&cancellation.approvedNumber!==partialCancellationNumber(cancellation.id))){
    add('partial_scope','Die Positionen können nicht als Teilstorno ausgegeben werden.');
  }
  if(issues.length)return{ready:false,fingerprint:null,detailsVersion:saved?.version??null,issues};
  try{
    const details=saved!.details;if(details.schemaVersion!==2)throw new Error('format');
    const {electronic}=details,{calculation:c,items}=correction??{calculation:calculation!.calculation!,items:calculation!.items};
    const postal=(party:any)=>`<cac:PostalAddress>${tag('cbc:StreetName',party.street)}${party.additionalLine?tag('cbc:AdditionalStreetName',party.additionalLine):''}${tag('cbc:CityName',party.city)}${tag('cbc:PostalZone',party.postalCode)}<cac:Country><cbc:IdentificationCode>DE</cbc:IdentificationCode></cac:Country></cac:PostalAddress>`;
    const party=(kind:string,data:any,endpoint:string,isSeller:boolean)=>`<cac:${kind}><cac:Party><cbc:EndpointID schemeID="EM">${x(endpoint)}</cbc:EndpointID>${postal(isSeller?data:data.address)}${isSeller||reverse?`<cac:PartyTaxScheme>${tag('cbc:CompanyID',germanVatId(data.vatId)!)}<cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme>`:''}<cac:PartyLegalEntity>${tag('cbc:RegistrationName',data.name)}</cac:PartyLegalEntity>${isSeller?`<cac:Contact>${tag('cbc:Name',electronic.sellerContact.name)}${tag('cbc:Telephone',electronic.sellerContact.phone)}${tag('cbc:ElectronicMail',electronic.sellerContact.email)}</cac:Contact>`:''}</cac:Party></cac:${kind}>`;
    const issued=invoice.issueDate instanceof Date?invoice.issueDate.toISOString().slice(0,10):invoice.issueDate;
    const due=invoice.dueDate instanceof Date?invoice.dueDate.toISOString().slice(0,10):invoice.dueDate;
    const service=details.service.kind==='date'?tag('cbc:ActualDeliveryDate',details.service.date):'';
    const period=details.service.kind==='period'?`<cac:InvoicePeriod>${tag('cbc:StartDate',details.service.from)}${tag('cbc:EndDate',details.service.to)}</cac:InvoicePeriod>`:'';
    const order=buyer.customerOrderNumber?`<cac:OrderReference>${tag('cbc:ID',buyer.customerOrderNumber)}</cac:OrderReference>`:'';
    const advances=!cancellation&&advanceBasis?.advances.length?finalAdvanceTotals(advanceBasis):null;
    const late=!cancellation&&advanceBasis?lateAdvanceTotals(advanceBasis):null;
    const earlyGross = new Prisma.Decimal(c.prepaidAmount ?? 0).minus(late?.gross ?? 0);
    const earlyNet = new Prisma.Decimal(advances?.netAmount ?? 0).minus(late?.net ?? 0).toFixed(2);
    const earlyTax = new Prisma.Decimal(advances?.taxAmount ?? 0).minus(late?.tax ?? 0).toFixed(2);
    const advanceNote=advances&&earlyGross.gt(0)?`Vor Leistungsausführung vereinnahmte Abschläge: ${earlyNet} EUR netto, ${earlyTax} EUR Umsatzsteuer, ${earlyGross.toFixed(2)} EUR brutto. Verbleibend: ${late?.gross !== '0.00' ? new Prisma.Decimal(c.subtotalAmount).minus(earlyNet).toFixed(2) : invoice.subtotalAmount} EUR netto und ${late?.gross !== '0.00' ? new Prisma.Decimal(c.taxAmount).minus(earlyTax).toFixed(2) : invoice.taxAmount} EUR Umsatzsteuer.`:null;
    const lateNotes = !cancellation ? (advanceBasis?.advances ?? []).flatMap(row => row.afterService
      ? [`Nach Leistungsausführung erhalten und auf ${row.number} gebucht: ${row.afterService.grossAmount} EUR. Der Betrag mindert den offenen Zahlbetrag dieser Schlussrechnung.`] : []) : [];
    const note=[cancellation?(partial?`${cancellation.approvedNumber?'Teilstorno.':'Teilstornoentwurf zur internen Prüfung.'} ${cancellation.reason}`:`Vollstorno: ${cancellation.reason}`):null,invoice.taxNote,buyer.customerReference?`Ihr Zeichen / Ansprechpartner: ${buyer.customerReference}`:null,advanceNote,...lateNotes,...(!cancellation?advanceTransferNotes(advanceBasis):[])].filter(Boolean).join('\n');
    const kind=cancellation?'CreditNote':'Invoice';
    const lineKind=cancellation?'CreditNoteLine':'InvoiceLine';
    const quantityKind=cancellation?'CreditedQuantity':'InvoicedQuantity';
    const header=cancellation
      ?tag('cbc:ID',cancellation.approvedNumber??`ST-ENTW-${cancellation.id}`)+tag('cbc:IssueDate',cancellation.issuedOn)+tag('cbc:CreditNoteTypeCode','381')
      :tag('cbc:ID',invoice.number)+tag('cbc:IssueDate',issued)+tag('cbc:DueDate',due)+tag('cbc:InvoiceTypeCode','380');
    const preceding=cancellation?[{number:invoice.number,issuedOn:issued}]:[...(advanceBasis?.advances??[]),...(advanceBasis?.unpaidAdvances??[])];
    const billingReference=preceding.map(row=>`<cac:BillingReference><cac:InvoiceDocumentReference>${tag('cbc:ID',row.number)}${tag('cbc:IssueDate',row.issuedOn)}</cac:InvoiceDocumentReference></cac:BillingReference>`).join('');
    const payment=cancellation
      ?`<cac:PaymentMeans><cbc:PaymentMeansCode>97</cbc:PaymentMeansCode></cac:PaymentMeans><cac:PaymentTerms>${tag('cbc:Note',partial?'Vorgesehene Verrechnung mit der offenen Originalrechnung.':cancellation.customerBalance?'Verrechnung mit der Originalrechnung. Ein verbleibendes Kundenguthaben ist gesondert auszugleichen.':'Verrechnung mit der offenen Originalrechnung.')}</cac:PaymentTerms>`
      :`<cac:PaymentMeans>${tag('cbc:PaymentMeansCode',details.payment.meansCode)}${details.payment.iban?`<cac:PayeeFinancialAccount>${tag('cbc:ID',details.payment.iban)}</cac:PayeeFinancialAccount>`:''}</cac:PaymentMeans>`;
    const adjustment=c.documentAdjustment;
    const documentTerms=adjustment?`<cac:AllowanceCharge><cbc:ChargeIndicator>${adjustment.type==='surcharge'}</cbc:ChargeIndicator>${tag('cbc:AllowanceChargeReason',adjustment.reason)}${adjustment.mode==='percent'?tag('cbc:MultiplierFactorNumeric',String(adjustment.value)):''}${amount('Amount',adjustment.amount)}${adjustment.mode==='percent'?amount('BaseAmount',adjustment.baseAmount):''}<cac:TaxCategory>${category(c.taxBreakdown[0].rate,reverse)}</cac:TaxCategory></cac:AllowanceCharge>`:'';
    const monetaryTotals=amount('LineExtensionAmount',c.positionSubtotalAmount??c.subtotalAmount)+amount('TaxExclusiveAmount',c.subtotalAmount)+amount('TaxInclusiveAmount',c.totalAmount)+(adjustment?amount(adjustment.type==='discount'?'AllowanceTotalAmount':'ChargeTotalAmount',adjustment.amount):'')+(c.prepaidAmount?amount('PrepaidAmount',c.prepaidAmount):'')+amount('PayableAmount',c.payableAmount??c.totalAmount);
    const lines=items.map((item:any,index:number)=>{
      const line=c.lines[index],unit=invoiceUnitCode(item.unit)!,title=positionTitleFields(item.metadata).title;
      if(!validText(item.description)||!item.description.trim())throw new Error('description');
      return`<cac:${lineKind}>${tag('cbc:ID',String(partial?.[index]??index+1))}<cbc:${quantityKind} unitCode="${unit}">${x(line.quantity)}</cbc:${quantityKind}>${amount('LineExtensionAmount',line.netAmount)}<cac:Item>${title?tag('cbc:Description',item.description):''}${tag('cbc:Name',title||item.description)}<cac:ClassifiedTaxCategory>${category(line.taxRate,reverse)}</cac:ClassifiedTaxCategory></cac:Item><cac:Price>${amount('PriceAmount',line.unitPrice)}<cbc:BaseQuantity unitCode="${unit}">1</cbc:BaseQuantity></cac:Price></cac:${lineKind}>`;
    }).join('');
    const xml=`<?xml version="1.0" encoding="UTF-8"?>\n<${kind} xmlns="urn:oasis:names:specification:ubl:schema:xsd:${kind}-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">${tag('cbc:CustomizationID',XML_PREVIEW_PROFILE)}<cbc:ProfileID>urn:fdc:peppol.eu:2017:poacc:billing:01:1.0</cbc:ProfileID>${header}${note?tag('cbc:Note',note):''}<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>${tag('cbc:BuyerReference',details.buyerReference)}${period}${order}${billingReference}${party('AccountingSupplierParty',seller,electronic.sellerEndpoint.value,true)}${party('AccountingCustomerParty',buyer,electronic.buyerEndpoint.value,false)}${service?`<cac:Delivery>${service}</cac:Delivery>`:''}${payment}${documentTerms}<cac:TaxTotal>${amount('TaxAmount',c.taxAmount)}${c.taxBreakdown.map(group=>`<cac:TaxSubtotal>${amount('TaxableAmount',group.taxableAmount)}${amount('TaxAmount',group.taxAmount)}<cac:TaxCategory>${category(group.rate,reverse,reverse?invoice.taxNote:undefined)}</cac:TaxCategory></cac:TaxSubtotal>`).join('')}</cac:TaxTotal><cac:LegalMonetaryTotal>${monetaryTotals}</cac:LegalMonetaryTotal>${lines}</${kind}>`;
    const taxBasis=reverse?{treatment:invoice.taxTreatment,evidence:invoice.taxEvidence,confirmedBy:invoice.taxConfirmedBy,confirmedAt}:null;
    const fingerprint=eInvoiceDetailsHash({invoiceId:invoice.id,organizationId:invoice.organizationId,status:invoice.status,detailsVersion:saved!.version,detailsHash:saved!.hash,calculation:invoice.calculationSnapshot,...(calculation!.basis?{orderBasis:calculation!.basis}:{}),xml,...(taxBasis?{taxBasis}:{})});
    return{ready:true,fingerprint,detailsVersion:saved!.version,issues:[],xml};
  }catch{return{ready:false,fingerprint:null,detailsVersion:saved?.version??null,issues:[{code:'xml_text',message:'Belegtexte oder strukturierte Angaben können nicht sicher in XML übernommen werden.'}]};}
}
