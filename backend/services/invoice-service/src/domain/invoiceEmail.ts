import PDFDocument from 'pdfkit';
import type { InvoiceDispatchSnapshot } from './invoiceDispatch';
import { defaultDocumentTemplate, pdfTemplateLayout, pdfTemplateText, pdfEmbeddedLogo, pdfDocumentFooterLayout, pdfDocumentFooters, pdfDocumentContinuation, pdfDocumentTotals, pdfDocumentTotalsHeight, type DocumentPaper } from '@bauplan/common';
import { customerReferencesPdf } from './customerDocumentReferencesPdf';
import { positionPdfRow } from '@bauplan/common';
import { documentAdjustmentLabel } from '@bauplan/common';
import { EInvoiceDetailsError, readInvoiceEInvoiceDetails } from './invoiceEInvoiceDetails';

const money = (value: string, currency: string) => new Intl.NumberFormat('de-DE', { style: 'currency', currency }).format(Number(value));
const date = (value: string) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(new Date(value));

// Explicit print policy keeps previously captured dispatches on their old output.
const printedDetails = (snapshot:InvoiceDispatchSnapshot) => {
  const policy=snapshot.presentation.invoiceDetailsVersion,stored=snapshot.eInvoiceDetails;
  if(policy!==undefined&&policy!==1)throw new EInvoiceDetailsError('invoice_pdf_details_version_unsupported');
  if(stored===undefined){if(policy===1)throw new EInvoiceDetailsError('invoice_pdf_details_missing');return null;}
  if(!stored||typeof stored!=='object')throw new EInvoiceDetailsError('invoice_einvoice_details_corrupt');
  const saved=readInvoiceEInvoiceDetails({issuerSnapshot:snapshot.issuer},{version:stored.version,details:stored.details,detailsHash:stored.hash});
  return policy===1?saved?.details??null:null;
};

const wrapInvoiceInfo=(pdf:PDFKit.PDFDocument,value:string,width:number,font='Helvetica') => {
    pdf.font(font).fontSize(9);const lines:string[]=[];let line='';
    for(const word of value.split(/\s+/)){
      if(line&&pdf.widthOfString(line+' '+word)<=width){line+=' '+word;continue;}
      if(line){lines.push(line);line='';}
      for(const char of word){if(line&&pdf.widthOfString(line+char)>width){lines.push(line);line='';}line+=char;}
    }
    if(line)lines.push(line);return lines.length?lines:[''];
};
/** Bounded single-line facts wrap without PDFKit creating pages outside the body. */
function invoiceInfoSection(pdf:PDFKit.PDFDocument,geometry:ReturnType<typeof pdfTemplateLayout>,nextPage:()=>void,title:string,fields:Array<[string,string]>) {
  const labelWidth=Math.min(132,geometry.width*0.3),valueWidth=geometry.width-labelWidth-12,lineHeight=13;
  if(valueWidth<40||geometry.bottom-geometry.followTop<70)throw new EInvoiceDetailsError('invoice_pdf_details_layout_too_small');
  const heading=(continued=false) => {
    if(pdf.y+42>geometry.bottom)nextPage();
    const y=pdf.y;pdf.strokeColor('#dbe2e8').lineWidth(0.5).moveTo(geometry.left,y).lineTo(geometry.right,y).stroke();
    pdf.font('Helvetica-Bold').fontSize(9.5).fillColor('#17212b').text(title+(continued?' - Fortsetzung':''),geometry.left,y+8,{width:geometry.width,lineBreak:false});pdf.y=y+26;
  };
  const rows=fields.map(([label,value])=>({label:wrapInvoiceInfo(pdf,label,labelWidth),value:wrapInvoiceInfo(pdf,value,valueWidth)}));
  pdf.y+=10;heading();
  for(const row of rows){
    const count=Math.max(row.label.length,row.value.length),height=count*lineHeight+6;
    if(pdf.y+height>geometry.bottom&&height+42<geometry.bottom-geometry.followTop){nextPage();heading(true);}
    for(let index=0;index<count;index++){
      let continued=false;if(pdf.y+lineHeight>geometry.bottom){nextPage();heading(true);continued=true;}
      const y=pdf.y,label=row.label[index]??(continued?row.label[0]:'');
      if(label)pdf.font('Helvetica').fontSize(9).fillColor('#64748b').text(label,geometry.left,y,{width:labelWidth,lineBreak:false});
      if(row.value[index])pdf.font('Helvetica').fontSize(9).fillColor('#17212b').text(row.value[index],geometry.left+labelWidth+12,y,{width:valueWidth,lineBreak:false});
      pdf.y=y+lineHeight;
    }
    pdf.y+=6;
  }
}

function invoiceInfoColumns(pdf:PDFKit.PDFDocument,geometry:ReturnType<typeof pdfTemplateLayout>,nextPage:()=>void,columns:Array<{title:string;lines:string[]}>) {
  const gap=24,columnWidth=(geometry.width-gap*(columns.length-1))/columns.length;
  pdf.font('Helvetica-Bold').fontSize(9.5);const titleWidth=Math.max(...columns.map(column=>pdf.widthOfString(column.title)));
  const wrapped=columns.map(column=>({...column,wrapped:column.lines.flatMap(line=>wrapInvoiceInfo(pdf,line,columnWidth))}));
  const height=32+Math.max(...wrapped.map(column=>column.wrapped.length))*12;
  if(columnWidth<Math.max(80,titleWidth)||height>geometry.bottom-geometry.followTop-30){
    columns.forEach(column=>invoiceInfoSection(pdf,geometry,nextPage,column.title,column.lines.map(line=>['',line])));return;
  }
  if(pdf.y+height>geometry.bottom)nextPage();
  const top=pdf.y+8;pdf.strokeColor('#dbe2e8').lineWidth(0.5).moveTo(geometry.left,top).lineTo(geometry.right,top).stroke();
  wrapped.forEach((column,index)=>{
    const x=geometry.left+index*(columnWidth+gap);
    pdf.font('Helvetica-Bold').fontSize(9.5).fillColor('#17212b').text(column.title,x,top+6,{width:columnWidth,lineBreak:false});
    column.wrapped.forEach((line,row)=>pdf.font('Helvetica').fontSize(9).fillColor('#374151').text(line,x,top+21+row*12,{width:columnWidth,lineBreak:false}));
  });
  pdf.y=top+21+Math.max(...wrapped.map(column=>column.wrapped.length))*12+3;
}
const customerAddress = (snapshot: InvoiceDispatchSnapshot) => {
  const address = snapshot.customer.address;
  if (address.legacyAddress) return address.legacyAddress;
  return [address.street, address.additionalLine, [address.postalCode, address.city].filter(Boolean).join(' ')].filter(Boolean).join('\n');
};

export const invoicePdfFilename = (snapshot: InvoiceDispatchSnapshot) => `Rechnung-${snapshot.invoice.number.replace(/[^a-zA-Z0-9._-]/g, '-')}.pdf`;
export const buildInvoiceEmailSubject = (snapshot: InvoiceDispatchSnapshot) => `Rechnung ${snapshot.invoice.number} - ${snapshot.invoice.projectName}`;
export const buildInvoiceEmailText = (snapshot: InvoiceDispatchSnapshot, note?: string) => [
  'Guten Tag,', '', `anbei erhalten Sie unsere Rechnung ${snapshot.invoice.number} für das Projekt „${snapshot.invoice.projectName}“.`,
  `Rechnungsbetrag: ${money(snapshot.invoice.totalAmount, snapshot.invoice.currency)}`, `Fällig am: ${date(snapshot.invoice.dueDate)}`,
  snapshot.customer.customerOrderNumber ? `Ihre Bestellnummer: ${snapshot.customer.customerOrderNumber}` : null,
  snapshot.customer.customerReference ? `Ihr Zeichen / Ansprechpartner: ${snapshot.customer.customerReference}` : null,
  note || null, '', 'Bei Fragen stehen wir Ihnen gerne zur Verfügung.', '', `Freundliche Grüße\n${snapshot.issuer.name}`,
].filter((line): line is string => line !== null).join('\n');

type CancellationPrint = {number:string;issueDate:string;bookingDate:string;reason:string;refundDueAmount?:string;
  partial?:{originalGross:string;remainingGross:string}};
const oppositeSign=(value:string)=>/^0(?:\.0+)?$/.test(value)?value:value.startsWith('-')?value.slice(1):`-${value}`;
export const renderInvoicePdf = (snapshot: InvoiceDispatchSnapshot, paper: DocumentPaper = 'digital', cancellation?:CancellationPrint) => new Promise<Buffer>((resolve, reject) => {
  const details=printedDetails(snapshot);
  const number=cancellation?.number??snapshot.invoice.number;
  const title=cancellation?.partial?'Teilstornorechnung':cancellation?'Stornorechnung':snapshot.prepaidBilling?.transferNotes?.length||snapshot.prepaidBilling?.afterService?'Schlussrechnung':'Rechnung';
  const compactPartial=Boolean(cancellation?.partial&&snapshot.presentation.orientation==='landscape');
  const pdf = new PDFDocument({ size: 'A4', layout: snapshot.presentation.orientation, margin: 42, bufferPages: true, info: {
    Title: `${title} ${number}`, ...(cancellation?{CreationDate:new Date(cancellation.issueDate)}:{}),
  } });
  const totalMoney=(value:string,opposite=false)=>{
    if(!cancellation)return money(value,snapshot.invoice.currency);
    const signed=opposite?oppositeSign(value):value;
    const [integer,fraction='']=signed.replace(/^-/,'').split('.');
    return `${signed.startsWith('-')?'-':''}${BigInt(integer).toLocaleString('de-DE')},${fraction.padEnd(2,'0')} €`;
  };
  const chunks: Buffer[] = [];
  pdf.on('data', (chunk: Buffer) => chunks.push(chunk)); pdf.on('error', reject); pdf.on('end', () => resolve(Buffer.concat(chunks)));
  const template = snapshot.documentTemplate ?? { ...defaultDocumentTemplate('invoice'), beforeText: '' };
  // Never suppress the issuer on e-mail PDFs when a user prints on preprinted paper.
  const geometry = pdfTemplateLayout(pdf, template, paper);
  const footer = snapshot.issuer.documentFooter?.trim() || [
    [snapshot.issuer.name, snapshot.issuer.street, `${snapshot.issuer.postalCode} ${snapshot.issuer.city}`].filter(Boolean).join(' | '),
    [snapshot.issuer.iban ? `IBAN: ${snapshot.issuer.iban}` : null, snapshot.issuer.bic ? `BIC: ${snapshot.issuer.bic}` : null,
      snapshot.issuer.taxNumber ? `Steuer-Nr.: ${snapshot.issuer.taxNumber}` : null, snapshot.issuer.vatId ? `USt-IdNr.: ${snapshot.issuer.vatId}` : null].filter(Boolean).join(' | '),
  ].filter(Boolean).join('\n');
  const footerLayout = pdfDocumentFooterLayout(pdf, geometry, template, footer);
  const { left, width, top, followTop, bottom, digital } = geometry;
  const hasLogo = digital && pdfEmbeddedLogo(pdf, snapshot.issuer.logoUrl, left, top);
  const brandColor = /^#[0-9a-f]{6}$/i.test(snapshot.issuer.primaryColor ?? '') ? snapshot.issuer.primaryColor! : '#0f766e';
  const nextContentPage = () => { pdf.addPage({ size: 'A4', layout: snapshot.presentation.orientation, margins: { top: followTop, left, right: pdf.page.width - geometry.right, bottom: pdf.page.height - bottom } }); pdfDocumentContinuation(pdf, geometry, number, brandColor); };
  if (digital) pdf.font('Helvetica-Bold').fontSize(22).fillColor('#111827').text(snapshot.issuer.name, hasLogo ? left + 72 : left, top, { width: width - (hasLogo ? 72 : 0), align: hasLogo ? 'right' : 'center' });
  if (digital) pdf.font('Helvetica').fontSize(8).fillColor('#4b5563').text([snapshot.issuer.name, snapshot.issuer.street, `${snapshot.issuer.postalCode} ${snapshot.issuer.city}`].join(' · '), left, top + 50, { width: width * 0.6, underline: true });
  pdf.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text(snapshot.customer.name, left, digital ? top + 68 : top, { width: width * 0.58 });
  pdf.font('Helvetica').fontSize(9).text(customerAddress(snapshot), left, pdf.y + 2, { width: width * 0.58 });
  const recipientBottom = pdf.y;
  if (digital) pdf.text([snapshot.issuer.name, snapshot.issuer.street, `${snapshot.issuer.postalCode} ${snapshot.issuer.city}`, snapshot.issuer.phone ? `Tel.: ${snapshot.issuer.phone}` : null, snapshot.issuer.email ? `E-Mail: ${snapshot.issuer.email}` : null].filter(Boolean).join('\n'), left + width * 0.66, top + 50, { width: width * 0.34 });
  const hasReferences = Boolean(snapshot.customer.customerOrderNumber || snapshot.customer.customerReference);
  const rightBottom = hasReferences ? customerReferencesPdf(pdf, snapshot.customer, left + width * 0.66, digital ? pdf.y + 14 : top, width * 0.34) : pdf.y;
  const headingOffset=digital?(cancellation&&snapshot.presentation.orientation==='landscape'?114:138):60;
  const titleY = Math.max(recipientBottom, rightBottom + (hasReferences ? 12 : 0), top + headingOffset); pdf.font('Helvetica-Bold').fontSize(23).text(title, left, titleY, { width });
  if(cancellation&&compactPartial){
    invoiceInfoColumns(pdf,geometry,nextContentPage,[
      {title:'Teilstorno',lines:[`Storno-Nr. ${number}`,`Belegdatum ${date(cancellation.issueDate)} · Buchungsdatum ${date(cancellation.bookingDate)}`]},
      {title:'Originalrechnung',lines:[`${snapshot.invoice.number} vom ${date(snapshot.invoice.issueDate)}`,`Grund ${cancellation.reason}`]},
    ]);
  }else if(cancellation){
    const landscape=snapshot.presentation.orientation==='landscape';
    const facts:Array<[string,string]>=[
      ['Storno-Nr.',number],
      landscape ? ['Belegdatum / Buchungsdatum',`${date(cancellation.issueDate)} / ${date(cancellation.bookingDate)}`] : ['Belegdatum',date(cancellation.issueDate)],
      ['Originalrechnung',`${snapshot.invoice.number} vom ${date(snapshot.invoice.issueDate)}`],
    ];
    if(!landscape)facts.push(['Buchungsdatum',date(cancellation.bookingDate)]);
    facts.push(['Grund',cancellation.reason]);
    invoiceInfoSection(pdf,geometry,nextContentPage,cancellation.partial?'Teilstorno':'Vollstorno',facts);
  }else{
    const metaY = titleY + 40; const metadata = [['Rechnungs-Nr.', snapshot.invoice.number], ['Rechnungsdatum', date(snapshot.invoice.issueDate)], ['Fällig am', date(snapshot.invoice.dueDate)], ['Projekt', snapshot.invoice.projectName]];
    const metaWidth = width / 4; pdf.rect(left, metaY - 7, width, 38).fill('#f1f5f9'); metadata.forEach(([label, value], index) => { const x = left + index * metaWidth; pdf.font('Helvetica').fontSize(7).fillColor('#64748b').text(label, x + 4, metaY, { width: metaWidth - 8 }); pdf.font('Helvetica-Bold').fontSize(8.5).fillColor('#111827').text(value, x + 4, metaY + 12, { width: metaWidth - 8 }); });
    pdf.y = metaY + 48;
    if (template.beforeText) pdfTemplateText(pdf, template.beforeText, geometry, nextContentPage);
  }
  if(details&&!cancellation)invoiceInfoColumns(pdf,geometry,nextContentPage,[
    {title:details.service.kind==='date'?'Leistungsdatum':'Leistungszeitraum',lines:[details.service.kind==='date'?date(details.service.date):`${date(details.service.from)} - ${date(details.service.to)}`]},
    {title:'Ihre Käuferreferenz',lines:[details.buyerReference]},
  ]);
  if(!details&&!cancellation&&snapshot.prepaidBilling?.paid)invoiceInfoColumns(pdf,geometry,nextContentPage,[
    {title:'Leistungsdatum',lines:[date(snapshot.prepaidBilling.paid.serviceCompletedOn)]},
  ]);
  pdf.y += template.layout.beforeTableMm * 72 / 25.4;
  const columns = [{ key: 'position', label: 'Pos.', width: 30 }, { key: 'description', label: 'Bezeichnung', width: width - 250 }, { key: 'quantity', label: 'Menge', width: 60 }, { key: 'unitPrice', label: 'E-Preis', width: 75 }, { key: 'total', label: 'Gesamt', width: 85 }] as const;
  const header = () => { const y = pdf.y; pdf.rect(left, y, width, 22).fill(brandColor); let x = left; columns.forEach((column) => { pdf.font('Helvetica-Bold').fontSize(8).fillColor('#fff').text(column.label, x + 3, y + 7, { width: column.width - 6, align: column.key === 'description' || column.key === 'position' ? 'left' : 'right' }); x += column.width; }); pdf.y = y + 22; };
  if (pdf.y + 45 > bottom) nextContentPage(); header();
  snapshot.lines.forEach((line, index) => positionPdfRow(pdf, {
    cells: [String(line.position), line.description, `${cancellation?oppositeSign(line.quantity).replace('.',','):line.quantity} ${line.unit}`, money(line.unitPrice, snapshot.invoice.currency), totalMoney(line.total,true)], widths: columns.map(column => column.width), title: line.title,
    left, bottom, freshTop: followTop + 50, nextPage: () => { nextContentPage(); header(); }, fontSize: 8, padding: 3, minimumHeight: 23, stripe: index % 2 ? '#f8fafc' : undefined, alignments: ['left', 'left', 'right', 'right', 'right'],
  }));
  pdf.y += template.layout.afterTableMm * 72 / 25.4;
  pdf.font('Helvetica-Bold').fontSize(8.5);
  const adjustment = snapshot.documentAdjustment;
  const prepaid = !cancellation ? snapshot.prepaidBilling : undefined;
  const beforeGross = prepaid?.afterService?.beforeGross ?? prepaid?.prepaidAmount;
  const summary: Array<[string, string]> = [...(adjustment ? [
    ['Positionssumme', totalMoney(adjustment.baseAmount,true)],
    [documentAdjustmentLabel(adjustment), cancellation
      ? `${adjustment.type==='discount'?'+':''}${totalMoney(adjustment.amount,adjustment.type==='surcharge')}`
      : `${adjustment.type === 'discount' ? '-' : '+'}${money(adjustment.amount, snapshot.invoice.currency)}`],
  ] as Array<[string, string]> : []), ['Netto', totalMoney(prepaid?.orderSubtotalAmount ?? snapshot.invoice.subtotalAmount,true)],
    ...(snapshot.calculationPolicy && snapshot.taxBreakdown && snapshot.invoice.taxTreatment !== 'REVERSE_CHARGE_13B'
      ? snapshot.taxBreakdown.map(group => [`Umsatzsteuer ${Number(group.rate).toLocaleString('de-DE')} %`, totalMoney(group.taxAmount,true)] as [string, string])
      : [['Umsatzsteuer', snapshot.invoice.taxTreatment === 'REVERSE_CHARGE_13B' ? 'nicht ausgewiesen' : totalMoney(snapshot.invoice.taxAmount,true)] as [string, string]]),
    ...(prepaid ? [
      [prepaid.transferNotes?.length?'Auftrag gesamt':'Gesamtbetrag Auftrag', totalMoney(prepaid.orderTotalAmount, true)],
      ...(prepaid.paid && beforeGross !== '0.00' ? [
        ['Erhaltene Abschläge netto', money(prepaid.paid.netAmount, snapshot.invoice.currency)],
        ['Umsatzsteuer in den Abschlägen', money(prepaid.paid.taxAmount, snapshot.invoice.currency)],
      ] : []),
      ...(beforeGross && beforeGross !== '0.00' ? [['Abzüglich geleistete Abschläge', `-${money(beforeGross, snapshot.invoice.currency)}`]] : []),
      ...(prepaid.afterService ? [['Zahlung nach Leistung', `-${money(prepaid.afterService.gross, snapshot.invoice.currency)}`]] : []),
      ['Zahlbetrag', totalMoney(snapshot.invoice.totalAmount, true)],
    ] as Array<[string, string]> : [[cancellation?'Stornobetrag':'Gesamtbetrag', totalMoney(snapshot.invoice.totalAmount,true)] as [string, string]]),
    ...(cancellation?.partial?[
      ['Originalbetrag brutto',totalMoney(cancellation.partial.originalGross)],
      ['Korrigierte Forderung',totalMoney(cancellation.partial.remainingGross)],
    ] as Array<[string,string]>:[])];
  const totalsHeight = pdfDocumentTotalsHeight(pdf, geometry, summary, compactPartial);
  const settlement=cancellation?.partial?'Die korrigierte Forderung ist vor Zahlungseingängen ausgewiesen.':
    cancellation?.refundDueAmount&&cancellation.refundDueAmount!=='0.00'
    ?`Zur Erstattung vorgemerktes Kundenguthaben ${totalMoney(cancellation.refundDueAmount)}. Die Rückzahlung ist gesondert nachzuweisen.`
    :'Verrechnung mit der offenen Originalrechnung.';
  const closingLines=cancellation?(compactPartial?[settlement+' Druckansicht zur Storno-XRechnung.']:
    [settlement,'Dieses PDF ist die Druckansicht zur Storno-XRechnung.']).flatMap(text=>wrapInvoiceInfo(pdf,text,width)):[];
  pdf.font('Helvetica-Bold').fontSize(8.5);
  const summaryHeight = totalsHeight + (cancellation?12+closingLines.length*13:60) + (snapshot.invoice.taxNote ? 12 + pdf.heightOfString(snapshot.invoice.taxNote, { width }) : 0);
  if (template.afterText&&!cancellation) pdfTemplateText(pdf, template.afterText, geometry, nextContentPage, snapshot.calculationPolicy ? Math.min(summaryHeight, bottom - followTop - 60) : summaryHeight);
  if (pdf.y + summaryHeight > bottom) nextContentPage();
  pdf.y += 12;
  pdfDocumentTotals(pdf, geometry, summary, brandColor, snapshot.calculationPolicy ? { nextPage: nextContentPage, reserveAfter: summaryHeight - totalsHeight - (cancellation ? 12 : 0) } : undefined, compactPartial);
  if (snapshot.invoice.taxNote) pdf.font('Helvetica-Bold').fontSize(8.5).text(snapshot.invoice.taxNote, left, pdf.y + 12, { width });
  const paymentNotes = [
    ...(prepaid?.afterService?.sources.map(row => `Zahlung nach Leistungsausführung auf ${row.number}: ${money(row.gross, snapshot.invoice.currency)}.`) ?? []),
    ...(prepaid?.transferNotes?.length ? [prepaid.transferNotes.join('\n\n')] : []),
  ];
  if(paymentNotes.length)pdfTemplateText(pdf,paymentNotes.join('\n'),geometry,nextContentPage);
  if(cancellation){
    pdfTemplateText(pdf,closingLines.join('\n'),geometry,nextContentPage);
  }else if(details){
    const method={10:'Barzahlung',30:'Überweisung',58:'SEPA-Überweisung'}[details.payment.meansCode];
    const payment={title:'Zahlung',lines:[`Zahlungsart: ${method}`,`Fällig am ${date(snapshot.invoice.dueDate)}`,...(details.payment.iban?[`IBAN: ${details.payment.iban}`]:[])]};
    if(details.schemaVersion===2){const {sellerEndpoint,buyerEndpoint,sellerContact}=details.electronic;
      invoiceInfoColumns(pdf,geometry,nextContentPage,[
        {...payment,lines:[...payment.lines,'Elektronische Absenderadresse:',sellerEndpoint.value]},
        {title:'Kontakt für Rückfragen',lines:[sellerContact.name,`Telefon: ${sellerContact.phone}`,`E-Mail: ${sellerContact.email}`,'Elektronische Empfängeradresse:',buyerEndpoint.value]},
      ]);
    }else invoiceInfoColumns(pdf,geometry,nextContentPage,[payment]);
  }else{
    pdf.font('Helvetica-Bold').fontSize(9).fillColor('#17212b').text('Zahlungsziel', left, pdf.y + 12, { width });
    pdf.font('Helvetica').text(`Fällig am ${date(snapshot.invoice.dueDate)}.`, left, pdf.y + 4, { width });
  }
  pdfDocumentFooters(pdf, geometry, footerLayout, number);
  pdf.end();
});
