import PDFDocument from 'pdfkit';
import type { ConfirmationSnapshot } from './customerOrderConfirmation';
import { defaultDocumentTemplate, pdfTemplateLayout, pdfTemplateText, pdfDocumentFooterLayout, pdfDocumentFooters, pdfDocumentContinuation, pdfDocumentTotals, pdfDocumentTotalsHeight, type DocumentPaper } from '@bauplan/common';
import { customerReferencesPdf } from './customerDocumentReferencesPdf';
import { positionPdfRow } from '@bauplan/common';
import { documentAdjustmentLabel } from '@bauplan/common';

const addressLines = (value: Record<string, any> | null) => !value ? [] : value.legacyAddress ? [String(value.legacyAddress)] :
  [value.street, value.additionalLine, [value.postalCode, value.city].filter(Boolean).join(' '), value.countryCode && value.countryCode !== 'DE' ? value.countryCode : null].filter(Boolean).map(String);
export const confirmationDecimalText = (value: string, minimumPlaces = 2) => {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value); if (!match) throw new Error('Invalid document decimal');
  const whole = match[1].replace(/\B(?=(\d{3})+(?!\d))/g, '.'); const fraction = (match[2] || '').replace(/0+$/, '').padEnd(minimumPlaces, '0');
  return `${whole}${fraction ? `,${fraction}` : ''}`;
};
export const confirmationMoneyText = (value: string) => {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(value); if (!match) throw new Error('Invalid document decimal');
  const fraction = match[2] || '';
  // Round the display only, without converting saved decimal prices to floating-point numbers.
  const cents = BigInt(match[1]) * 100n + BigInt(fraction.slice(0, 2).padEnd(2, '0')) + ((fraction[2] || '0') >= '5' ? 1n : 0n);
  return confirmationDecimalText(`${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`);
};
const amount = (value: string, currency: string) => `${confirmationMoneyText(value)} ${currency === 'EUR' ? '€' : currency}`;
const date = (value: string | null) => value ? new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(new Date(value)) : '-';

export const renderCustomerOrderConfirmationPdf = (snapshot: ConfirmationSnapshot, document: { number: string; version: number; status: string; orientation: 'portrait' | 'landscape'; paper?: DocumentPaper }) => new Promise<Buffer>((resolve, reject) => {
  const pdf = new PDFDocument({ size: 'A4', layout: document.orientation, margin: 42, bufferPages: true, info: { Title: `Auftragsbestätigung ${document.number}`, Author: snapshot.issuer.name } });
  const chunks: Buffer[] = []; pdf.on('data', chunk => chunks.push(chunk)); pdf.on('end', () => resolve(Buffer.concat(chunks))); pdf.on('error', reject);
  const template = snapshot.documentTemplate ?? { ...defaultDocumentTemplate('orderConfirmation'), beforeText: '' };
  const geometry = pdfTemplateLayout(pdf, template, document.paper);
  const { left, width, right, top, followTop, digital } = geometry;
  const ink = '#17212b'; const gray = '#556270'; const color = /^#[a-f0-9]{6}$/i.test(snapshot.issuer.primaryColor || '') ? snapshot.issuer.primaryColor : '#0F766E';
  const footer = snapshot.issuer.documentFooter?.trim() || [snapshot.issuer.name, `Steuernr. ${snapshot.issuer.taxNumber || '-'}`, `USt-IdNr. ${snapshot.issuer.vatId || '-'}`, snapshot.issuer.iban ? `IBAN ${snapshot.issuer.iban}` : null].filter(Boolean).join(' | ');
  const footerLayout = pdfDocumentFooterLayout(pdf, geometry, template, footer);
  const bottom = geometry.bottom;
  const nextPage = () => { pdf.addPage({ size: 'A4', layout: document.orientation, margins: { top: followTop, left, right: pdf.page.width - right, bottom: pdf.page.height - bottom } }); pdfDocumentContinuation(pdf, geometry, document.number, color); };
  const space = (height: number) => { if (pdf.y + height > bottom) nextPage(); };
  let hasLogo = false;
  if (digital && typeof snapshot.issuer.logoUrl === 'string' && snapshot.issuer.logoUrl.length <= 1400000) {
    const logo = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/=]+)$/.exec(snapshot.issuer.logoUrl);
    if (logo) { try { pdf.image(Buffer.from(logo[2], 'base64'), left, top, { fit: [58, 45] }); hasLogo = true; } catch { /* No remote image fetch. */ } }
  }
  let partyY = top;
  if (digital) {
    pdf.fillColor(color).font('Helvetica-Bold').fontSize(21).text(snapshot.issuer.name, hasLogo ? left + 70 : left, top, { width: width - (hasLogo ? 70 : 0), lineGap: 3 });
    const headerBottom = Math.max(pdf.y, top + 46) + 13;
    pdf.strokeColor(color).lineWidth(1).moveTo(left, headerBottom).lineTo(right, headerBottom).stroke();
    partyY = headerBottom + 26;
  }
  const leftWidth = width * 0.60; const contactX = left + leftWidth + 22; const contactWidth = width - leftWidth - 22;
  pdf.y = partyY;
  if (digital) pdf.fillColor(gray).font('Helvetica').fontSize(7).text([snapshot.issuer.name, ...addressLines(snapshot.issuer)].join(' - '), left, partyY, { width: leftWidth });
  pdf.fillColor(ink).font('Helvetica-Bold').fontSize(10).text(snapshot.customer.name, left, pdf.y + 12, { width: leftWidth });
  pdf.font('Helvetica').fontSize(9.5).text(addressLines(snapshot.customer.address).join('\n'), left, pdf.y + 3, { width: leftWidth, lineGap: 2 });
  const recipientBottom = pdf.y;
  if (digital) pdf.fillColor(gray).font('Helvetica').fontSize(9).text([...addressLines(snapshot.issuer), snapshot.issuer.phone, snapshot.issuer.email, snapshot.issuer.website].filter(Boolean).join('\n'), contactX, partyY, { width: contactWidth, lineGap: 2 });
  const hasReferences = Boolean(snapshot.customerOrderNumber || snapshot.customerReference);
  const partyBottom = Math.max(recipientBottom, pdf.y);
  const referenceBottom = hasReferences ? customerReferencesPdf(pdf, snapshot, contactX, digital ? partyBottom + 14 : partyY, contactWidth) : partyBottom;
  pdf.y = partyBottom + 27; space(70);
  const headingWidth = hasReferences ? leftWidth : width;
  pdf.fillColor(ink).font('Helvetica-Bold').fontSize(23).text('Auftragsbestätigung', left, pdf.y, { width: headingWidth });
  pdf.fillColor(gray).font('Helvetica').fontSize(9).text(`${document.number} | Angebot ${snapshot.quote.number} | Datum ${date(snapshot.issueDate)}`, left, pdf.y + 8, { width: headingWidth });
  if (document.status === 'DRAFT') pdf.fillColor('#a65b00').font('Helvetica-Bold').text('ENTWURF - noch nicht freigegeben', left, pdf.y + 5, { width: headingWidth });
  pdf.y = Math.max(pdf.y, referenceBottom);
  pdf.fillColor(ink).font('Helvetica').fontSize(10).text(snapshot.quote.projectName, left, pdf.y + 12, { width });
  pdf.fontSize(9).fillColor(gray).text(`Kundennr. ${snapshot.customer.number} | Liefer-/Leistungstermin: ${date(snapshot.deliveryDate)}`, left, pdf.y + 5, { width });
  if (snapshot.deliveryAddress) { space(70); pdf.fillColor(ink).font('Helvetica-Bold').fontSize(9).text('Abweichende Lieferadresse', left, pdf.y + 10, { width }); pdf.font('Helvetica').text(addressLines(snapshot.deliveryAddress).join('\n'), left, pdf.y + 3, { width, lineGap: 1 }); }
  pdf.y += 10;
  if (template.beforeText) pdfTemplateText(pdf, template.beforeText, geometry, nextPage);
  pdf.y += template.layout.beforeTableMm * 72 / 25.4;
  const widths = [0.05, 0.43, 0.11, 0.09, 0.16, 0.16].map(part => part * width);
  const tableHeader = () => {
    const y = pdf.y; pdf.rect(left, y, width, 25).fill(color); pdf.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff');
    ['Pos.', 'Bezeichnung / Leistung', 'Menge', 'Einheit', 'Preis netto', 'Gesamt netto'].forEach((value, index) => pdf.text(value, left + 4 + widths.slice(0, index).reduce((a, b) => a + b, 0), y + 8, { width: widths[index] - 8, align: index >= 2 && index !== 3 ? 'right' : 'left' }));
    pdf.y = y + 25;
  };
  space(55); tableHeader();
  snapshot.lines.forEach(line => {
    const cells = [String(line.position), line.description, confirmationDecimalText(line.quantity, 0), line.unit, amount(line.unitPrice, snapshot.currency), amount(line.netAmount, snapshot.currency)];
    positionPdfRow(pdf, { cells, widths, title: line.title, left, bottom, freshTop: followTop + 55, nextPage: () => { nextPage(); tableHeader(); }, fontSize: 9, padding: 4, minimumHeight: 29, color: ink, stripe: line.position % 2 === 0 ? '#f3f6f7' : undefined });
  });
  pdf.y += template.layout.afterTableMm * 72 / 25.4;
  const adjustment = snapshot.documentAdjustment;
  const summary: Array<[string, string]> = [...(adjustment ? [
    ['Positionssumme', amount(adjustment.baseAmount, snapshot.currency)],
    [documentAdjustmentLabel(adjustment), `${adjustment.type === 'discount' ? '-' : '+'}${amount(adjustment.amount, snapshot.currency)}`],
  ] as Array<[string, string]> : []), ['Netto', amount(snapshot.subtotalAmount, snapshot.currency)],
    [`Umsatzsteuer ${snapshot.taxRate.replace('.', ',')} %`, amount(snapshot.taxAmount, snapshot.currency)],
    ['Gesamtbetrag', amount(snapshot.totalAmount, snapshot.currency)]];
  const summaryHeight = pdfDocumentTotalsHeight(pdf, geometry, summary) + 15;
  if (template.afterText) pdfTemplateText(pdf, template.afterText, geometry, nextPage, summaryHeight);
  space(summaryHeight); pdf.y += 15;
  pdfDocumentTotals(pdf, geometry, summary, color);
  for (const [label, value] of [['Steuerhinweis', snapshot.taxNote], ['Zahlungsbedingungen', snapshot.paymentTerms], ['Lieferbedingungen', snapshot.deliveryTerms]]) {
    if (!value) continue; pdf.font('Helvetica').fontSize(9); space(pdf.heightOfString(value, { width }) + 34);
    pdf.fillColor(ink).font('Helvetica-Bold').text(label, left, pdf.y + 12, { width }); pdf.font('Helvetica').text(value, left, pdf.y + 4, { width, lineGap: 2 });
  }
  pdfDocumentFooters(pdf, geometry, footerLayout, `${document.number} | Revision ${document.version}`);
  pdf.end();
});
