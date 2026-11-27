import {Prisma} from '@bauplan/database';
import {positionTitleFields,parseDocumentAdjustment,GROUPED_VAT_V1,REVERSE_CHARGE_REQUIRED_TEXT,REVERSE_CHARGE_INVOICE_NOTE,type DocumentAdjustmentSummary} from '@bauplan/common';
import {savedInvoiceCalculation,type InvoiceCalculationSnapshot} from './invoiceCalculation';
import {chainHash,confirmationTotals} from './customerOrderConfirmation';
import {confirmationCustomerForInvoice} from './customerDocumentReferences';
import {orderedInvoiceItems} from './orderPosition';
import {finalAdvanceTotals,readFinalAdvancePaymentBasis,type FinalAdvancePaymentBasis} from './orderAdvancePayments';

export const xmlOrderConfirmationInclude={take:2,select:{id:true,organizationId:true,invoiceId:true,customerId:true,projectId:true,quoteId:true,number:true,status:true,version:true,snapshot:true,snapshotHash:true,invoiceRequestHash:true}} as const;
type XmlCalculation=Omit<InvoiceCalculationSnapshot,'policy'>&{policy:InvoiceCalculationSnapshot['policy']|'ORDER_CONFIRMATION_LINE_VAT_V1'|'ORDER_CONFIRMATION_GROUPED_VAT_V1'|'ORDER_CONFIRMATION_DOCUMENT_ADJUSTMENT_V1'|'ORDER_CONFIRMATION_ADVANCE_V1';positionSubtotalAmount?:string;documentAdjustment?:DocumentAdjustmentSummary;prepaidAmount?:string;payableAmount?:string;advancePaymentBasis?:FinalAdvancePaymentBasis};
export type XmlCalculationRead={source:'GENERIC_V1'|'ORDER_CONFIRMATION_V1'|null;items:any[];calculation:XmlCalculation|null;basis:Record<string,unknown>|null};
export class InvoiceXmlCalculationError extends Error{
  constructor(public code:string,message:string){super(message);}
}
const fail=():never=>{throw new InvoiceXmlCalculationError('order_calculation','Die gespeicherte Rechnung passt nicht eindeutig zur unveränderten bestätigten Auftragsbestätigung. Keine Rechenversion ersetzen.');};
const hash=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const object=(value:unknown):value is Record<string,any>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const equal=(a:unknown,b:unknown)=>new Prisma.Decimal(String(a)).equals(String(b));

/** Output-only projection of an immutable AB format-1 source. It never writes
 * a calculation snapshot or switches the invoice to the generic VAT policy. */
export function invoiceXmlCalculation(invoice:any):XmlCalculationRead{
  const records=invoice.customerOrderConfirmations??[];
  if(!Array.isArray(records))return fail();
  if(invoice.calculationSnapshot!=null){
    if(records.length)return fail();
    const generic=savedInvoiceCalculation<any>(invoice);
    return{...generic,source:'GENERIC_V1',basis:null};
  }
  if(!records.length){
    const rawItems=orderedInvoiceItems(invoice.items);
    if(rawItems.length===1&&(rawItems[0] as any)?.metadata?.orderBillingType==='ADVANCE'){
      const item=rawItems[0] as any,meta=item.metadata;
      if(invoice.currency!=='EUR'||typeof item.id!=='string'||!item.id||typeof meta.customerOrderConfirmationId!=='string'||!meta.customerOrderConfirmationId)return fail();
      const qty=new Prisma.Decimal(String(item.quantity)),price=new Prisma.Decimal(String(item.unitPrice)),rate=new Prisma.Decimal(String(item.taxRate));
      if(!qty.equals(1)||price.lte(0)||rate.lt(0))return fail();
      const net=price.toDecimalPlaces(2,Prisma.Decimal.ROUND_HALF_UP);
      const tax=invoice.taxTreatment==='REVERSE_CHARGE_13B'?new Prisma.Decimal(0):net.mul(rate).div(100).toDecimalPlaces(2,Prisma.Decimal.ROUND_HALF_UP);
      const total=net.plus(tax);
      if(!equal(invoice.subtotalAmount,net.toFixed(2))||!equal(invoice.taxAmount,tax.toFixed(2))||!equal(invoice.totalAmount,total.toFixed(2)))return fail();
      const calculation:XmlCalculation={
        policy:'ORDER_CONFIRMATION_ADVANCE_V1',currency:'EUR',
        lines:[{itemId:item.id,quantity:qty.toFixed(8),unitPrice:price.toFixed(4),taxRate:rate.toFixed(2),netAmount:net.toFixed(2)}],
        taxBreakdown:[{rate:rate.toFixed(2),taxableAmount:net.toFixed(2),taxAmount:tax.toFixed(2)}],
        subtotalAmount:net.toFixed(2),taxAmount:tax.toFixed(2),totalAmount:total.toFixed(2),
      };
      return{source:'ORDER_CONFIRMATION_V1',items:[item],calculation,basis:{billingType:'ADVANCE',orderConfirmationId:meta.customerOrderConfirmationId,sequenceNumber:meta.orderBillingSequence??null}};
    }
    return{source:null,items:rawItems,calculation:null,basis:null};
  }
  if(records.length!==1)return fail();
  const record=records[0];if(!object(record))return fail();const saved=record.snapshot;
  if([record.id,record.number,record.quoteId,invoice.id,invoice.organizationId,invoice.customerId,invoice.projectId].some(value=>typeof value!=='string'||!value.trim()||value.length>128))return fail();
  if(record.status!=='INVOICED'||!Number.isSafeInteger(record.version)||record.version<3||record.organizationId!==invoice.organizationId||record.invoiceId!==invoice.id||record.customerId!==invoice.customerId||record.projectId!==invoice.projectId||!hash(record.snapshotHash)||!hash(record.invoiceRequestHash)||!object(saved)||saved.schemaVersion!==1||saved.currency!=='EUR'||invoice.currency!=='EUR'||chainHash(saved)!==record.snapshotHash)return fail();
  try{
    if(saved.vatCalculation!==undefined&&saved.vatCalculation!==GROUPED_VAT_V1)return fail();
    let adjustment:ReturnType<typeof parseDocumentAdjustment>=null;
    if(saved.documentAdjustment!=null){
      if(!object(saved.documentAdjustment)||Object.keys(saved.documentAdjustment).some(key=>!['type','mode','value','reason','baseAmount','amount'].includes(key)))return fail();
      const {type,mode,value,reason}=saved.documentAdjustment;
      adjustment=parseDocumentAdjustment({type,mode,value,reason});if(!adjustment)return fail();
    }
    const taxNoteMatches = saved.taxNote === invoice.taxNote
      || (saved.taxTreatment === 'REVERSE_CHARGE_13B'
        && saved.taxNote === REVERSE_CHARGE_REQUIRED_TEXT && invoice.taxNote === REVERSE_CHARGE_INVOICE_NOTE);
    if(!object(saved.quote)||saved.quote.id!==record.quoteId||saved.taxTreatment!==invoice.taxTreatment||!taxNoteMatches||chainHash(saved.issuer)!==chainHash(invoice.issuerSnapshot)||chainHash(confirmationCustomerForInvoice(saved as any))!==chainHash(invoice.customerSnapshot))return fail();
    if(!Array.isArray(saved.lines)||!saved.lines.length||saved.lines.length>500||!Array.isArray(invoice.items))return fail();
    const positions=new Map<number,any>(),ids=new Set<string>();
    let deductionItem:any=null;
    for(const item of invoice.items){
      if(typeof item.id!=='string'||!item.id||ids.has(item.id))return fail();
      ids.add(item.id);
      if(item.metadata?.isAdvanceDeduction===true){if(deductionItem)return fail();deductionItem=item;continue;}
      const position=item.metadata?.customerOrderPosition;
      if(!Number.isSafeInteger(position)||position<1||positions.has(position))return fail();
      positions.set(position,item);
    }
    if(positions.size!==saved.lines.length)return fail();
    const items:any[]=[];let previous=0;
    for(const line of saved.lines){
      if(!object(line)||!Number.isSafeInteger(line.position)||line.position<=previous)return fail();previous=line.position;
      const item=positions.get(line.position);if(!item||!object(item.metadata))return fail();const metadata=item.metadata;
      if(metadata.customerOrderConfirmationId!==record.id||metadata.customerOrderConfirmationNumber!==record.number||metadata.projectName!==saved.quote.projectName||chainHash(metadata.documentAdjustment??null)!==chainHash(adjustment)||Object.keys(metadata).some(key=>!['positionTitle','documentAdjustment','customerOrderConfirmationId','customerOrderConfirmationNumber','customerOrderPosition','projectName','orderBillingType'].includes(key)))return fail();
      if(item.description!==line.description||item.unit!==line.unit||positionTitleFields(metadata).title!==(line.title||undefined)||!equal(item.quantity,line.quantity)||!equal(item.unitPrice,line.unitPrice)||!equal(item.taxRate,line.taxRate)||!equal(line.taxRate,saved.taxRate))return fail();items.push(item);
    }
    const totals=confirmationTotals(saved.lines,Number(saved.taxRate),adjustment,saved.vatCalculation);
    const adjusted='documentAdjustment'in totals&&totals.documentAdjustment?totals:null;
    if(adjustment&&(!adjusted||chainHash(adjusted.documentAdjustment)!==chainHash(saved.documentAdjustment)))return fail();
    if(totals.netAmounts.some((net,index)=>net!==saved.lines[index].netAmount)||['subtotalAmount','taxAmount','totalAmount'].some(field=>totals[field as keyof typeof totals]!==saved[field]))return fail();
    let prepaidAmount:string|undefined;let payableAmount:string|undefined;let advancePaymentBasis:FinalAdvancePaymentBasis|null=null;
    if(deductionItem){
      const meta=deductionItem.metadata;
      if(!object(meta)||meta.orderBillingType!=='FINAL'||meta.customerOrderConfirmationId!==record.id||meta.customerOrderConfirmationNumber!==record.number)return fail();
      const dedSub=new Prisma.Decimal(String(meta.deductedAdvanceSubtotalAmount)),dedTax=new Prisma.Decimal(String(meta.deductedAdvanceTaxAmount)),dedTotal=new Prisma.Decimal(String(meta.deductedAdvanceTotalAmount));
      if(dedSub.lt(0)||dedTax.lt(0)||!dedSub.plus(dedTax).equals(dedTotal))return fail();
      if(meta.advancePaymentBasis!==undefined){
        advancePaymentBasis=readFinalAdvancePaymentBasis(meta.advancePaymentBasis);
        if(!advancePaymentBasis||advancePaymentBasis.advances.length!==meta.deductedAdvanceCount)return fail();
        const advanceTotals=finalAdvanceTotals(advancePaymentBasis);
        const issueDate=invoice.issueDate instanceof Date?invoice.issueDate.toISOString().slice(0,10):invoice.issueDate;
        if(typeof issueDate!=='string'||advancePaymentBasis.serviceCompletedOn>issueDate||advancePaymentBasis.advances.some(row=>row.lastPaidOn>issueDate)||!dedSub.eq(advanceTotals.netAmount)||!dedTax.eq(advanceTotals.taxAmount))return fail();
      }
      if(dedSub.eq(0)&&(!advancePaymentBasis?.unpaidAdvances?.length||!dedTotal.eq(0)||!equal(deductionItem.quantity,'1')||!equal(deductionItem.unitPrice,'0')||!equal(deductionItem.taxRate,saved.taxRate)))return fail();
      const remSub=new Prisma.Decimal(saved.subtotalAmount).minus(dedSub),remTax=new Prisma.Decimal(saved.taxAmount).minus(dedTax),remTotal=new Prisma.Decimal(saved.totalAmount).minus(dedTotal);
      if(remSub.lt(0)||remTax.lt(0)||remTotal.lt(0)||!equal(invoice.subtotalAmount,remSub.toFixed(2))||!equal(invoice.taxAmount,remTax.toFixed(2))||!equal(invoice.totalAmount,remTotal.toFixed(2)))return fail();
      prepaidAmount=dedTotal.toFixed(2);payableAmount=remTotal.toFixed(2);
    }else if(['subtotalAmount','taxAmount','totalAmount'].some(field=>!equal(invoice[field],saved[field])))return fail();
    let policy: XmlCalculation['policy'] = 'ORDER_CONFIRMATION_LINE_VAT_V1';
    if(adjusted)policy='ORDER_CONFIRMATION_DOCUMENT_ADJUSTMENT_V1';
    else if(saved.vatCalculation===GROUPED_VAT_V1)policy='ORDER_CONFIRMATION_GROUPED_VAT_V1';
    const calculation:XmlCalculation={policy,currency:'EUR',lines:saved.lines.map((line:any,index:number)=>({itemId:items[index].id,quantity:new Prisma.Decimal(line.quantity).toFixed(8),unitPrice:new Prisma.Decimal(line.unitPrice).toFixed(4),taxRate:new Prisma.Decimal(line.taxRate).toFixed(2),netAmount:line.netAmount})),taxBreakdown:[{rate:new Prisma.Decimal(saved.taxRate).toFixed(2),taxableAmount:saved.subtotalAmount,taxAmount:saved.taxAmount}],subtotalAmount:saved.subtotalAmount,taxAmount:saved.taxAmount,totalAmount:saved.totalAmount,...(adjusted?{positionSubtotalAmount:adjusted.positionSubtotalAmount,documentAdjustment:adjusted.documentAdjustment!}:{}),...(prepaidAmount?{prepaidAmount,payableAmount}:{}) ,...(advancePaymentBasis?{advancePaymentBasis}:{})};
    return{source:'ORDER_CONFIRMATION_V1',items,calculation,basis:{id:record.id,version:record.version,snapshotHash:record.snapshotHash,invoiceRequestHash:record.invoiceRequestHash,...(advancePaymentBasis?{advancePaymentHash:chainHash(advancePaymentBasis)}:{})}};
  }catch(error){if(error instanceof InvoiceXmlCalculationError)throw error;return fail();}
}
