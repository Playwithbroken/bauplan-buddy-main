import PDFDocument from 'pdfkit';
import { defaultDocumentTemplate, pdfTemplateLayout, pdfTemplateText, pdfEmbeddedLogo, positionPdfRow,
  pdfDocumentContinuation, pdfDocumentFooterLayout, pdfDocumentFooters } from '@bauplan/common';
import type { WorkSheetPdfSnapshot } from './workSheetPdf';

const number = (value: unknown) => Number(value).toLocaleString('de-DE', { minimumFractionDigits: 0, maximumFractionDigits: 3 });
const date = (value: Date | null) => value ? new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(value) : '-';
const typeLabel: Record<string, string> = { LABOR: 'Arbeitszeit', MATERIAL: 'Material', TRAVEL: 'Fahrt', FLAT_RATE: 'Pauschale', REPAIR: 'Reparatur', OTHER: 'Sonstiges' };
const statusLabel: Record<string, string> = { DRAFT: 'ENTWURF', CONFIRMED: 'BESTÄTIGT', INVOICED: 'ABGERECHNET', CANCELLED: 'STORNIERT' };
const addressLines = (party: WorkSheetPdfSnapshot['issuer']) => {
  const address = party.address;
  if (address && 'legacyAddress' in address) return (address.legacyAddress || '').split(/\r?\n|[,;]/).map(line => line.trim()).filter(Boolean);
  const fields = address && 'street' in address ? address : party;
  return [fields.street, 'additionalLine' in fields ? fields.additionalLine : null,
    [fields.postalCode, fields.city].filter(Boolean).join(' '), fields.countryCode && fields.countryCode !== 'DE' ? fields.countryCode : null].filter(Boolean) as string[];
};

export const renderWorkSheetPrintLayout = (snapshot: WorkSheetPdfSnapshot) => new Promise<Buffer>((resolve, reject) => {
  const orientation = snapshot.orientation ?? 'portrait';
  const pdf = new PDFDocument({ size: 'A4', layout: orientation, margin: 42, bufferPages: true,
    info: { Title: `Arbeitszettel ${snapshot.workSheet.number}`, Author: snapshot.issuer.name || 'Bauplan Buddy' } });
  const chunks: Buffer[] = [];
  pdf.on('data', (chunk: Buffer) => chunks.push(chunk)); pdf.on('error', reject); pdf.on('end', () => resolve(Buffer.concat(chunks)));
  // Share A4/letterhead spacing, not commercial terms or prices.
  const template = snapshot.documentTemplate ?? defaultDocumentTemplate('orderConfirmation');
  const geometry = pdfTemplateLayout(pdf, template, snapshot.paper);
  const footerText = snapshot.issuer.documentFooter?.trim() || [
    [snapshot.issuer.name || 'Unternehmen', ...addressLines(snapshot.issuer)].join(' | '),
    [snapshot.issuer.phone, snapshot.issuer.email, snapshot.issuer.website].filter(Boolean).join(' | '),
  ].filter(Boolean).join('\n');
  const footer = pdfDocumentFooterLayout(pdf, geometry, template, footerText);
  const { left, right, width, top, followTop, bottom, digital } = geometry;
  const ink = '#17212b'; const gray = '#556270';
  const color = /^#[a-f0-9]{6}$/i.test(snapshot.issuer.primaryColor || '') ? snapshot.issuer.primaryColor! : '#0F766E';
  const nextPage = () => {
    pdf.addPage({ size: 'A4', layout: orientation, margins: { top: followTop, left, right: pdf.page.width - right, bottom: pdf.page.height - bottom } });
    pdfDocumentContinuation(pdf, geometry, snapshot.workSheet.number, color);
  };
  const space = (height: number) => { if (pdf.y + height > bottom) nextPage(); };
  const paragraph = (value: string, keep = 0) => pdfTemplateText(pdf, value, geometry, nextPage, keep);
  const heading = (value: string, keep = 30) => {
    space(keep); pdf.fillColor(ink).font('Helvetica-Bold').fontSize(11).text(value, left, pdf.y, { width }); pdf.y += 7;
  };

  let partyY = top;
  if (digital) {
    const logo = pdfEmbeddedLogo(pdf, snapshot.issuer.logoUrl, left, top);
    pdf.fillColor(color).font('Helvetica-Bold').fontSize(21).text(snapshot.issuer.name || 'Unternehmen', logo ? left + 72 : left, top,
      { width: width - (logo ? 72 : 0), lineGap: 3 });
    const headerBottom = Math.max(pdf.y, top + (logo ? 42 : 0)) + 13;
    pdf.strokeColor(color).lineWidth(1).moveTo(left, headerBottom).lineTo(right, headerBottom).stroke();
    partyY = headerBottom + 18;
  }
  const recipientWidth = width * 0.60; const contactX = left + recipientWidth + 22; const contactWidth = width - recipientWidth - 22;
  pdf.y = partyY;
  if (digital) pdf.fillColor(gray).font('Helvetica').fontSize(7).text([snapshot.issuer.name, ...addressLines(snapshot.issuer)].filter(Boolean).join(' - '), left, partyY, { width: recipientWidth });
  pdf.fillColor(ink).font('Helvetica-Bold').fontSize(10).text(snapshot.customer.name || snapshot.customer.displayName || 'Kunde', left, pdf.y + 12, { width: recipientWidth });
  pdf.font('Helvetica').fontSize(9.5).text(addressLines(snapshot.customer).join('\n'), left, pdf.y + 3, { width: recipientWidth, lineGap: 2 });
  const recipientBottom = pdf.y;
  if (digital) pdf.fillColor(gray).font('Helvetica').fontSize(9).text([
    ...addressLines(snapshot.issuer), snapshot.issuer.phone ? `Tel.: ${snapshot.issuer.phone}` : null,
    snapshot.issuer.email, snapshot.issuer.website,
  ].filter(Boolean).join('\n'), contactX, partyY, { width: contactWidth, lineGap: 2 });
  pdf.y = Math.max(pdf.y, recipientBottom) + 15;
  space(70);
  pdf.fillColor(ink).font('Helvetica-Bold').fontSize(23).text('Arbeitszettel', left, pdf.y, { width });
  pdf.fillColor(gray).font('Helvetica').fontSize(9).text(`${snapshot.workSheet.number} | Revision ${snapshot.workSheet.version} | ${statusLabel[snapshot.workSheet.status] || snapshot.workSheet.status}${snapshot.customer.number ? ` | Kundennr. ${snapshot.customer.number}` : ''}`, left, pdf.y + 8, { width });
  pdf.y += 6;

  // Dynamic, unboxed metadata: no truncation of customer/project names.
  const columnWidth = (width - 22) / 2;
  pdf.font('Helvetica').fontSize(9.5);
  const technicianHeight = pdf.heightOfString(snapshot.workSheet.technicianName, { width: columnWidth, lineGap: 1 });
  const metadataHeight = Math.max(12, technicianHeight) + 22;
  space(metadataHeight + 8);
  const metadataY = pdf.y;
  for (const [index, label, value] of [[0, 'Leistungsdatum', date(snapshot.workSheet.workDate)], [1, 'Mitarbeiter / Monteur', snapshot.workSheet.technicianName]] as const) {
    const x = left + index * (columnWidth + 22);
    pdf.fillColor(gray).font('Helvetica').fontSize(8).text(label, x, metadataY, { width: columnWidth });
    pdf.fillColor(ink).font('Helvetica').fontSize(9.5).text(value, x, metadataY + 14, { width: columnWidth, lineGap: 1 });
  }
  pdf.y = metadataY + metadataHeight;
  paragraph(`Projekt: ${snapshot.project.number} - ${snapshot.project.name}`);
  if (snapshot.workSheet.serviceLocation) paragraph(`Einsatzort: ${snapshot.workSheet.serviceLocation}`);
  if (snapshot.workSheet.customerContact) paragraph(`Ansprechpartner: ${snapshot.workSheet.customerContact}`);
  pdf.y += 8;
  if (snapshot.workSheet.workDescription) {
    heading('Ausgeführte Arbeiten', 55); paragraph(snapshot.workSheet.workDescription); pdf.y += 8;
  }

  const widths = [0.06, 0.15, 0.56, 0.13, 0.10].map(part => part * width);
  const tableHeader = () => {
    const y = pdf.y;
    pdf.rect(left, y, width, 25).fill(color); pdf.fillColor('#fff').font('Helvetica-Bold').fontSize(8);
    ['Pos.', 'Art', 'Bezeichnung / Leistung', 'Menge', 'Einheit'].forEach((value, index) => pdf.text(value,
      left + 5 + widths.slice(0, index).reduce((a, b) => a + b, 0), y + 8,
      { width: widths[index] - 10, align: index === 3 ? 'right' : 'left' }));
    pdf.y = y + 25;
  };
  space(60); tableHeader();
  snapshot.lines.forEach(line => positionPdfRow(pdf, {
    cells: [String(line.position), typeLabel[line.type] || line.type, line.description, number(line.quantity), line.unit], widths,
    title: line.title, descriptionIndex: 2, left, bottom, freshTop: followTop + 55, fontSize: 9, padding: 4, minimumHeight: 26,
    color: ink, alignments: ['left', 'left', 'left', 'right', 'left'], stripe: line.position % 2 === 0 ? '#f3f6f7' : undefined,
    nextPage: () => { nextPage(); tableHeader(); },
  }));
  pdf.y += 12;
  paragraph('Dieser Arbeitszettel ist ein Leistungsnachweis und enthält bewusst keine Preise.', 32);
  pdf.y += 8;

  // Short confirmation stays together. Long reservations paginate explicitly;
  // never overlap the signature or silently omit a reservation.
  const confirmationNote = snapshot.workSheet.confirmationNote;
  pdf.font('Helvetica').fontSize(9);
  const noteHeight = confirmationNote ? pdf.heightOfString(confirmationNote, { width, lineGap: 2 }) + 28 : 58;
  const confirmationHeight = 162 + noteHeight;
  if (confirmationHeight <= bottom - followTop - 30) space(confirmationHeight);
  heading('Leistungsbestätigung', 55);
  paragraph('Bitte prüfen Sie die aufgeführten Leistungen und Mengen. Abweichungen oder Restarbeiten bitte im Vermerk festhalten.');
  pdf.y += 10;
  heading('Vermerk / Vorbehalt', 55);
  if (confirmationNote) paragraph(confirmationNote, 95);
  else {
    space(40); const y = pdf.y;
    pdf.strokeColor('#aeb8bf').lineWidth(0.5);
    for (const offset of [12, 34]) pdf.moveTo(left, y + offset).lineTo(right, y + offset).stroke();
    pdf.y = y + 44;
  }
  pdf.y += 12;
  pdf.font('Helvetica').fontSize(9.5);
  const nameHeight = snapshot.workSheet.customerConfirmedName ? pdf.heightOfString(snapshot.workSheet.customerConfirmedName, { width: columnWidth, lineGap: 1 }) : 18;
  const signatureHeight = Math.max(90, nameHeight + 66);
  space(signatureHeight);
  const signatureY = pdf.y; const signatureX = left + columnWidth + 22;
  pdf.fillColor(gray).font('Helvetica').fontSize(8).text('Name Auftraggeber / Bauleitung', left, signatureY, { width: columnWidth });
  if (snapshot.workSheet.customerConfirmedName) pdf.fillColor(ink).font('Helvetica').fontSize(9.5)
    .text(snapshot.workSheet.customerConfirmedName, left, signatureY + 14, { width: columnWidth, lineGap: 1 });
  else pdf.strokeColor('#aeb8bf').lineWidth(0.5).moveTo(left, signatureY + 32).lineTo(left + columnWidth, signatureY + 32).stroke();
  const dateY = signatureY + nameHeight + 26;
  pdf.fillColor(gray).font('Helvetica').fontSize(8).text('Datum / Uhrzeit', left, dateY, { width: columnWidth });
  if (snapshot.workSheet.confirmedAt) pdf.fillColor(ink).fontSize(9).text(new Intl.DateTimeFormat('de-DE', {
    timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short',
  }).format(snapshot.workSheet.confirmedAt) + ' (Berlin)', left, dateY + 14, { width: columnWidth });
  else pdf.strokeColor('#aeb8bf').lineWidth(0.5).moveTo(left, dateY + 30).lineTo(left + columnWidth, dateY + 30).stroke();
  if (snapshot.workSheet.customerSignature) {
    try { pdf.image(snapshot.workSheet.customerSignature, signatureX + 8, signatureY, { fit: [columnWidth - 16, 65], align: 'center', valign: 'center' }); }
    catch { pdf.fillColor(gray).font('Helvetica').fontSize(8).text('Unterschrift nicht darstellbar - Original digital gespeichert.', signatureX + 8, signatureY + 12, { width: columnWidth - 16 }); }
  }
  pdf.strokeColor('#aeb8bf').lineWidth(0.5).moveTo(signatureX, signatureY + 72).lineTo(right, signatureY + 72).stroke();
  pdf.fillColor(gray).font('Helvetica').fontSize(8).text('Unterschrift Auftraggeber / Bauleitung', signatureX, signatureY + 79, { width: columnWidth });
  pdf.y = signatureY + signatureHeight;

  pdfDocumentFooters(pdf, geometry, footer, `${snapshot.workSheet.number} | Revision ${snapshot.workSheet.version}`);
  pdf.end();
});
