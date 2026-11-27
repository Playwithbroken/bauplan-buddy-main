import PDFDocument from 'pdfkit';
import type { QuoteDispatchSnapshot } from './quoteDispatch';
import { defaultDocumentTemplate, pdfTemplateLayout, pdfTemplateText, pdfEmbeddedLogo, pdfDocumentFooterLayout, pdfDocumentFooters, pdfDocumentContinuation, pdfDocumentTotals, pdfDocumentTotalsHeight } from '@bauplan/common';
import { positionPdfRow } from '@bauplan/common';
import { documentAdjustmentLabel } from '@bauplan/common';
import { quoteRevisionPdfNotes } from '@bauplan/common';

const money = (value: string, currency: string) => new Intl.NumberFormat('de-DE', { style: 'currency', currency }).format(Number(value));
const date = (value: string | null) => value ? new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(new Date(value)) : '-';
const postal = (value: string | null) => (value ?? '').split(/\r?\n|[,;]/).map((line) => line.trim()).filter(Boolean).join('\n');

export const quotePdfFilename = (snapshot: QuoteDispatchSnapshot) => `Angebot-${snapshot.quote.number.replace(/[^a-zA-Z0-9._-]/g, '-')}.pdf`;
export const buildQuoteEmailSubject = (snapshot: QuoteDispatchSnapshot) => `Angebot ${snapshot.quote.number} - ${snapshot.quote.projectName}`;
export const buildQuoteEmailText = (snapshot: QuoteDispatchSnapshot, note?: string) => [
  `Guten Tag${snapshot.customer.contact ? ` ${snapshot.customer.contact}` : ''},`, '',
  `anbei erhalten Sie unser Angebot ${snapshot.quote.number} für das Projekt "${snapshot.quote.projectName}".`,
  ...quoteRevisionPdfNotes(snapshot.quote.number, snapshot.revisionReference).map(reference => reference.text),
  `Angebotssumme: ${money(snapshot.quote.grossAmount, snapshot.quote.currency)}`,
  snapshot.quote.validUntil ? `Gültig bis: ${date(snapshot.quote.validUntil)}` : null,
  note || null, '', 'Bei Fragen stehen wir Ihnen gerne zur Verfügung.', '',
  `Freundliche Grüße\n${snapshot.issuer.legalName || snapshot.issuer.name}`,
].filter((line): line is string => line !== null).join('\n');

export const renderQuotePdf = (snapshot: QuoteDispatchSnapshot) => new Promise<Buffer>((resolve, reject) => {
  const references = quoteRevisionPdfNotes(snapshot.quote.number, snapshot.revisionReference);
  const orientation = snapshot.quote.orientation ?? 'portrait';
  const pdf = new PDFDocument({ size: orientation === 'landscape' ? [841.89, 595.28] : 'A4', margin: 42, bufferPages: true, info: { Title: `Angebot ${snapshot.quote.number}` } });
  const chunks: Buffer[] = []; pdf.on('data', (chunk: Buffer) => chunks.push(chunk)); pdf.on('error', reject); pdf.on('end', () => resolve(Buffer.concat(chunks)));
  const template = snapshot.documentTemplate ?? defaultDocumentTemplate('quote');
  // Mail attachments are always complete digital documents, irrespective of the selected print paper.
  const geometry = pdfTemplateLayout(pdf, template, 'digital');
  const company = snapshot.issuer.legalName || snapshot.issuer.name;
  const footer = [[company, snapshot.issuer.street, [snapshot.issuer.postalCode, snapshot.issuer.city].filter(Boolean).join(' ')],
    [snapshot.issuer.iban ? `IBAN: ${snapshot.issuer.iban}` : null, snapshot.issuer.bic ? `BIC: ${snapshot.issuer.bic}` : null,
      snapshot.issuer.taxNumber ? `Steuer-Nr.: ${snapshot.issuer.taxNumber}` : null, snapshot.issuer.vatId ? `USt-IdNr.: ${snapshot.issuer.vatId}` : null, snapshot.issuer.email]]
    .map(group => group.filter(Boolean).join(' | ')).filter(Boolean).join('\n');
  const footerLayout = pdfDocumentFooterLayout(pdf, geometry, template, footer);
  const { left, width, top, followTop, bottom, digital } = geometry;
  const brandColor = /^#[0-9a-f]{6}$/i.test(snapshot.issuer.primaryColor ?? '') ? snapshot.issuer.primaryColor! : '#0f766e';
  const nextContentPage = () => { pdf.addPage({ size: 'A4', layout: orientation, margins: { top: followTop, left, right: pdf.page.width - geometry.right, bottom: pdf.page.height - bottom } }); pdfDocumentContinuation(pdf, geometry, snapshot.quote.number, brandColor); if (references.length) { pdf.font('Helvetica').fontSize(8).fillColor('#4b5563').text('Überarbeitetes Angebot', left, pdf.y, { width }); pdf.y += 8; } };
  const hasLogo = digital && pdfEmbeddedLogo(pdf, snapshot.issuer.logoUrl, left, top);
  if (digital) pdf.font('Helvetica-Bold').fontSize(22).fillColor('#111827').text(company, hasLogo ? left + 72 : left, top, { width: width - (hasLogo ? 72 : 0), align: hasLogo ? 'right' : 'center' });
  const addressTop = digital ? top + 50 : top; const recipientWidth = width * 0.57; const companyX = left + width * 0.66;
  const companyAddress = [snapshot.issuer.street, [snapshot.issuer.postalCode, snapshot.issuer.city].filter(Boolean).join(' ')].filter(Boolean).join(' - ');
  if (digital) pdf.font('Helvetica').fontSize(7.5).fillColor('#4b5563').text([company, companyAddress].filter(Boolean).join(' - '), left, addressTop, { width: recipientWidth, underline: true });
  pdf.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text(snapshot.customer.name, left, addressTop + 17, { width: recipientWidth });
  pdf.font('Helvetica').fontSize(9).text(postal(snapshot.customer.address) || 'Kundenanschrift nicht hinterlegt', left, pdf.y + 2, { width: recipientWidth });
  if (snapshot.customer.contact) pdf.text(`z. Hd. ${snapshot.customer.contact}`, left, pdf.y + 2, { width: recipientWidth });
  const recipientBottom = pdf.y;
  if (digital) pdf.text([company, snapshot.issuer.street, [snapshot.issuer.postalCode, snapshot.issuer.city].filter(Boolean).join(' '), snapshot.issuer.phone ? `Tel.: ${snapshot.issuer.phone}` : null, snapshot.issuer.email ? `E-Mail: ${snapshot.issuer.email}` : null].filter(Boolean).join('\n'), companyX, addressTop, { width: width * 0.34 });
  const titleY = Math.max(recipientBottom, pdf.y, addressTop + 62) + 23; pdf.font('Helvetica-Bold').fontSize(23).text('Angebot', left, titleY, { width });
  const metaTop = titleY + 38; const metadata = [{ label: 'Angebots-Nr.', value: snapshot.quote.number }, { label: 'Kunden-Nr.', value: snapshot.customer.number }, { label: 'Angebotsdatum', value: date(snapshot.quote.issueDate) }, { label: 'Gültig bis', value: date(snapshot.quote.validUntil) }];
  pdf.rect(left, metaTop - 8, width, 37).fill('#f8fafc'); const metaWidth = width / 4;
  metadata.forEach((entry, index) => { const x = left + index * metaWidth; pdf.font('Helvetica').fontSize(7.5).fillColor('#6b7280').text(entry.label, x + 5, metaTop, { width: metaWidth - 10 }); pdf.font('Helvetica-Bold').fontSize(9).fillColor('#111827').text(entry.value, x + 5, metaTop + 12, { width: metaWidth - 10 }); });
  pdf.moveTo(left, metaTop + 30).lineTo(left + width, metaTop + 30).lineWidth(1.2).strokeColor(brandColor).stroke();
  pdf.font('Helvetica').fontSize(9).fillColor('#374151').text(`Projekt: ${snapshot.quote.projectName}`, left, metaTop + 42, { width });
  for (const reference of references) {
    pdf.y += 12; pdf.font('Helvetica').fontSize(9);
    const height = pdf.heightOfString(reference.text, { width: width - 16 }) + 36;
    if (pdf.y + height > bottom) nextContentPage();
    const y = pdf.y;
    pdf.rect(left, y, width, height).fill('#f8fafc');
    pdf.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text(reference.title, left + 8, y + 8, { width: width - 16 });
    pdf.font('Helvetica').fontSize(9).text(reference.text, left + 8, y + 24, { width: width - 16 });
    pdf.y = y + height;
  }
  pdf.y += 9; pdfTemplateText(pdf, template.beforeText, geometry, nextContentPage); pdf.y += template.layout.beforeTableMm * 72 / 25.4;
  const columns = [{ key: 'pos', label: 'Pos.', width: 30, align: 'left' }, { key: 'description', label: 'Bezeichnung', width: width - 241, align: 'left' }, { key: 'quantity', label: 'Menge', width: 61, align: 'right' }, { key: 'unitPrice', label: 'E-Preis', width: 70, align: 'right' }, { key: 'total', label: 'Gesamt', width: 80, align: 'right' }] as const;
  const drawHeader = () => { const y = pdf.y; pdf.rect(left, y, width, 22).fill(brandColor); let x = left; pdf.font('Helvetica-Bold').fontSize(8).fillColor('#fff'); columns.forEach((column) => { pdf.text(column.label, x + 3, y + 7, { width: column.width - 6, align: column.align }); x += column.width; }); pdf.y = y + 22; };
  const nextPage = () => { nextContentPage(); drawHeader(); };
  if (pdf.y + 44 > bottom) nextContentPage(); drawHeader();
  snapshot.lines.forEach((line, index) => positionPdfRow(pdf, {
    cells: [String(line.position), line.description, `${line.quantity} ${line.unit}`, money(line.unitPrice, snapshot.quote.currency), money(line.total, snapshot.quote.currency)], widths: columns.map(column => column.width), title: line.title,
    left, bottom, freshTop: followTop + (references.length ? 70 : 48), nextPage, fontSize: 8, padding: 3, minimumHeight: 22, stripe: index % 2 ? '#f8fafc' : undefined, border: true, alignments: ['left', 'left', 'right', 'right', 'right'],
  }));
  pdf.y += template.layout.afterTableMm * 72 / 25.4;
  const adjustment = snapshot.documentAdjustment;
  const summary: Array<[string, string]> = [...(adjustment ? [
    ['Positionssumme', money(adjustment.baseAmount, snapshot.quote.currency)],
    [documentAdjustmentLabel(adjustment), `${adjustment.type === 'discount' ? '-' : '+'}${money(adjustment.amount, snapshot.quote.currency)}`],
  ] as Array<[string, string]> : []), ['Netto', money(snapshot.quote.netAmount, snapshot.quote.currency)],
    [snapshot.quote.taxTreatment === 'REVERSE_CHARGE_13B' ? 'Umsatzsteuer' : `Umsatzsteuer ${snapshot.quote.taxRate} %`, snapshot.quote.taxTreatment === 'REVERSE_CHARGE_13B' ? 'nicht ausgewiesen' : money(snapshot.quote.taxAmount, snapshot.quote.currency)],
    ['Gesamtbetrag', money(snapshot.quote.grossAmount, snapshot.quote.currency)]];
  const summaryHeight = pdfDocumentTotalsHeight(pdf, geometry, summary) + (snapshot.quote.taxTreatment === 'REVERSE_CHARGE_13B' ? 44 : 12);
  if (template.afterText) pdfTemplateText(pdf, template.afterText, geometry, nextContentPage, summaryHeight);
  if (pdf.y + summaryHeight > bottom) nextContentPage();
  pdf.x = left; pdf.y += 12;
  pdfDocumentTotals(pdf, geometry, summary, brandColor);
  if (snapshot.quote.taxTreatment === 'REVERSE_CHARGE_13B') pdf.font('Helvetica-Bold').fontSize(9).text('Steuerschuldnerschaft des Leistungsempfängers', left, pdf.y + 14, { width });
  pdfDocumentFooters(pdf, geometry, footerLayout, snapshot.quote.number);
  pdf.end();
});
