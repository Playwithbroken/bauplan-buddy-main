import PDFDocument from 'pdfkit';
import { pdfTemplateLayout, pdfDocumentFooterLayout, pdfDocumentFooters, pdfDocumentContinuation } from '@bauplan/common';
import type { PurchaseOrderDispatchSnapshot } from './purchaseOrderDispatch';

const money = (value: string, currency: string) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return `${value} ${currency}`;
  try { return new Intl.NumberFormat('de-DE', { style: 'currency', currency }).format(amount); }
  catch { return `${amount.toFixed(2)} ${currency}`; }
};

const postalBlock = (value: string | null | undefined, entityName?: string) => {
  const lines = (value ?? '').split(/\r?\n|[,;]/).map((line) => line.trim()).filter(Boolean);
  if (entityName && lines[0]?.localeCompare(entityName.trim(), 'de', { sensitivity: 'base' }) === 0) lines.shift();
  return lines.join('\n');
};

const embeddedLogo = (value: string | null | undefined) => {
  const match = value ? /^data:image\/(png|jpeg);base64,([a-zA-Z0-9+/=]+)$/.exec(value) : null;
  if (!match || match[2].length > 1_400_000) return null;
  const buffer = Buffer.from(match[2], 'base64');
  const png = buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const jpeg = buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9;
  if (!buffer.length || buffer.length > 1_048_576 || (match[1] === 'png' ? !png : !jpeg)) return null;
  return buffer;
};

const displayDate = (value: string | null) => value
  ? new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(new Date(value))
  : '-';

const orderStatus = (value: string) => ({
  DRAFT: 'Entwurf', PENDING_APPROVAL: 'Zur Freigabe', APPROVED: 'Freigegeben', REJECTED: 'Abgelehnt',
  ORDERED: 'Bestellt', PARTIALLY_RECEIVED: 'Teilweise geliefert', RECEIVED: 'Vollständig geliefert', CANCELLED: 'Storniert',
}[value] ?? value);

export const buildPurchaseOrderEmailSubject = (snapshot: PurchaseOrderDispatchSnapshot) =>
  `Bestellung ${snapshot.order.number} – Revision ${snapshot.order.version}`;

export const buildPurchaseOrderEmailText = (snapshot: PurchaseOrderDispatchSnapshot, note?: string) => [
  `Guten Tag${snapshot.supplier.contactPerson ? ` ${snapshot.supplier.contactPerson}` : ''},`,
  '',
  `anbei erhalten Sie unsere Bestellung ${snapshot.order.number} (Revision ${snapshot.order.version}).`,
  `Bestellwert: ${money(snapshot.order.totalAmount, snapshot.order.currency)}`,
  snapshot.order.expectedDate ? `Gewünschter Liefertermin: ${snapshot.order.expectedDate.slice(0, 10)}` : null,
  note || null,
  '',
  'Bitte bestätigen Sie Bestellung, Liefertermin und Preis.',
  '',
  `Freundliche Grüße${snapshot.issuer?.name ? `\n${snapshot.issuer.name}` : ''}`,
].filter((line): line is string => line !== null).join('\n');

export const renderPurchaseOrderPdf = (snapshot: PurchaseOrderDispatchSnapshot) => new Promise<Buffer>((resolve, reject) => {
  const document = new PDFDocument({ size: 'A4', layout: snapshot.order.orientation ?? 'portrait', margin: 42, bufferPages: true, info: { Title: `Bestellung ${snapshot.order.number}` } });
  const chunks: Buffer[] = [];
  document.on('data', (chunk: Buffer) => chunks.push(chunk));
  document.on('error', reject);
  document.on('end', () => resolve(Buffer.concat(chunks)));
  const stationery = snapshot.documentTemplate?.letterhead ? snapshot.documentTemplate : undefined;
  const geometry = stationery ? pdfTemplateLayout(document, stationery) : undefined;
  const stationeryFooter = geometry ? pdfDocumentFooterLayout(document, geometry, stationery!, '') : undefined;
  const left = geometry?.left ?? 42; const pageWidth = document.page.width; const pageHeight = document.page.height;
  const contentWidth = geometry?.width ?? pageWidth - 84; const bottom = geometry?.bottom ?? pageHeight - 65;
  const brandColor = /^#[0-9a-f]{6}$/i.test(snapshot.issuer?.primaryColor ?? '') ? snapshot.issuer!.primaryColor! : '#0f766e';
  const companyName = snapshot.issuer?.legalName?.trim() || snapshot.issuer?.name || 'Bestellendes Unternehmen';
  const companyCity = [snapshot.issuer?.postalCode, snapshot.issuer?.city].filter(Boolean).join(' ');
  const companyAddress = [snapshot.issuer?.street, companyCity].filter(Boolean).join(', ');
  const logo = !stationery && embeddedLogo(snapshot.issuer?.logoUrl);
  if (logo) { try { document.image(logo, left, 36, { fit: [92, 48] }); } catch { /* Invalid dimensions do not block the order. */ } }
  if (!stationery) document.font('Helvetica-Bold').fontSize(22).fillColor('#111827').text(companyName, logo ? left + 105 : left, 42, { width: logo ? contentWidth - 105 : contentWidth, align: logo ? 'right' : 'center' });

  const addressTop = geometry?.top ?? 92; const recipientWidth = contentWidth * 0.57;
  const companyX = left + contentWidth * 0.66; const companyWidth = contentWidth * 0.34;
  if (!stationery) document.font('Helvetica').fontSize(7.5).fillColor('#4b5563').text([companyName, companyAddress].filter(Boolean).join(' - '), left, addressTop, { width: recipientWidth, underline: true });
  document.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text(snapshot.supplier.name, left, addressTop + 17, { width: recipientWidth });
  document.font('Helvetica').fontSize(9).text(postalBlock(snapshot.supplier.address, snapshot.supplier.name) || 'Lieferantenanschrift nicht hinterlegt', left, document.y + 2, { width: recipientWidth });
  if (snapshot.supplier.contactPerson) document.text(`z. Hd. ${snapshot.supplier.contactPerson}`, left, document.y + 2, { width: recipientWidth });
  const recipientBottom = document.y;
  const companyLines = [companyName, snapshot.issuer?.street, companyCity, snapshot.issuer?.phone ? `Tel.: ${snapshot.issuer.phone}` : null, snapshot.issuer?.email ? `E-Mail: ${snapshot.issuer.email}` : null, snapshot.issuer?.website ? `Internet: ${snapshot.issuer.website}` : null].filter((value): value is string => Boolean(value));
  if (!stationery) document.font('Helvetica').fontSize(9).text(companyLines.join('\n'), companyX, addressTop, { width: companyWidth });
  const titleY = Math.max(recipientBottom, document.y, addressTop + 62) + 23;
  document.font('Helvetica-Bold').fontSize(23).text('Bestellung', left, titleY, { width: contentWidth });
  const metaTop = titleY + 38;
  const meta = [
    { label: 'Bestell-Nr.', value: snapshot.order.number }, { label: 'Lieferanten-Nr.', value: snapshot.supplier.code || '-' },
    { label: 'Datum', value: displayDate(snapshot.order.orderDate) }, { label: 'Liefertermin', value: displayDate(snapshot.order.expectedDate) },
  ];
  const metaWidth = contentWidth / 4;
  document.rect(left, metaTop - 8, contentWidth, 37).fill('#f8fafc');
  meta.forEach((entry, index) => { const x = left + index * metaWidth; document.font('Helvetica').fontSize(7.5).fillColor('#6b7280').text(entry.label, x + 5, metaTop, { width: metaWidth - 10 }); document.font('Helvetica-Bold').fontSize(9).fillColor('#111827').text(entry.value, x + 5, metaTop + 12, { width: metaWidth - 10, height: 15, ellipsis: true }); });
  document.moveTo(left, metaTop + 30).lineTo(left + contentWidth, metaTop + 30).lineWidth(1.2).strokeColor(brandColor).stroke();
  document.font('Helvetica').fontSize(9).fillColor('#374151').text(`${snapshot.order.projectId ? `Projekt: ${snapshot.order.projectId}` : 'Allgemeine Firmenbestellung'} · Revision ${snapshot.order.version} · Status: ${orderStatus(snapshot.order.status)}`, left, metaTop + 42, { width: contentWidth });
  if (snapshot.order.deliveryAddress) {
    const deliveryY = document.y + 5;
    document.font('Helvetica-Bold').text('Lieferadresse:', left, deliveryY, { width: 72 });
    document.font('Helvetica').text(postalBlock(snapshot.order.deliveryAddress), left + 76, deliveryY, { width: contentWidth - 76 });
  }
  document.text('Hiermit bestellen wir zu den vereinbarten Bedingungen folgende Waren und Leistungen:', left, document.y + 9, { width: contentWidth });
  document.y += 14;

  const columns = [
    { key: 'pos', label: 'Pos.', width: 28, align: 'left' as const }, { key: 'sku', label: 'Art.-Nr.', width: 62, align: 'left' as const },
    { key: 'name', label: 'Bezeichnung', width: contentWidth - 291, align: 'left' as const }, { key: 'quantity', label: 'Menge', width: 55, align: 'right' as const },
    { key: 'unitPrice', label: 'E-Preis', width: 68, align: 'right' as const }, { key: 'total', label: 'Gesamt', width: 78, align: 'right' as const },
  ];
  const drawHeader = () => { const y = document.y; document.rect(left, y, contentWidth, 22).fill(brandColor); let x = left; document.font('Helvetica-Bold').fontSize(8).fillColor('#fff'); columns.forEach((column) => { document.text(column.label, x + 3, y + 7, { width: column.width - 6, align: column.align, lineBreak: false }); x += column.width; }); document.y = y + 22; };
  const nextPage = () => {
    document.addPage({ size: 'A4', layout: snapshot.order.orientation ?? 'portrait', margin: 42 });
    if (geometry) pdfDocumentContinuation(document, geometry, snapshot.order.number, brandColor);
    else { document.font('Helvetica-Bold').fontSize(10).fillColor('#374151').text(`Bestellung ${snapshot.order.number} - Fortsetzung`, left, 42); document.y = 66; }
    drawHeader();
  };
  if (document.y + 45 > bottom) nextPage();
  else drawHeader();
  snapshot.lines.forEach((line, index) => {
    const values: Record<string, string> = { pos: String(index + 1), sku: line.sku, name: line.name, quantity: `${line.quantity} ${line.unit}`, unitPrice: money(line.unitPrice, snapshot.order.currency), total: money(line.totalPrice, snapshot.order.currency) };
    const rowHeight = Math.max(22, document.heightOfString(line.name, { width: columns[2].width - 6 }) + 10);
    if (document.y + rowHeight > bottom) nextPage();
    const y = document.y; if (index % 2 === 1) document.rect(left, y, contentWidth, rowHeight).fill('#f8fafc');
    document.rect(left, y, contentWidth, rowHeight).strokeColor('#d1d5db').stroke(); let x = left;
    document.font('Helvetica').fontSize(8).fillColor('#111827'); columns.forEach((column) => { document.text(values[column.key], x + 3, y + 6, { width: column.width - 6, align: column.align }); x += column.width; }); document.y = y + rowHeight;
  });
  document.x = left; document.y += 12;
  if (document.y + 100 > bottom) {
    document.addPage({ size: 'A4', layout: snapshot.order.orientation ?? 'portrait', margin: 42 });
    if (geometry) pdfDocumentContinuation(document, geometry, snapshot.order.number, brandColor);
  }
  document.font('Helvetica-Bold').fontSize(11).fillColor('#111827').text(`Gesamt netto: ${money(snapshot.order.totalAmount, snapshot.order.currency)}`, left, document.y, { width: contentWidth, align: 'right' });
  if (snapshot.order.notes) document.font('Helvetica').fontSize(9).fillColor('#374151').text(`Hinweis: ${snapshot.order.notes}`, left, document.y + 10, { width: contentWidth });
  document.font('Helvetica').fontSize(7.5).fillColor('#6b7280').text(`Revisionssicherer Bestellsnapshot ${snapshot.order.number}/${snapshot.order.version}`, left, document.y + 12, { width: contentWidth });

  if (geometry && stationeryFooter) pdfDocumentFooters(document, geometry, stationeryFooter, `${snapshot.order.number}/R${snapshot.order.version}`);
  else {
  const range = document.bufferedPageRange();
  const footerColumns = [
    [companyName, snapshot.issuer?.street, companyCity, snapshot.issuer?.phone, snapshot.issuer?.email].filter(Boolean),
    [snapshot.issuer?.iban ? `IBAN: ${snapshot.issuer.iban}` : null, snapshot.issuer?.bic ? `BIC: ${snapshot.issuer.bic}` : null].filter(Boolean),
    [snapshot.issuer?.taxNumber ? `Steuer-Nr.: ${snapshot.issuer.taxNumber}` : null, snapshot.issuer?.vatId ? `USt-IdNr.: ${snapshot.issuer.vatId}` : null, snapshot.issuer?.website].filter(Boolean),
  ];
  for (let page = range.start; page < range.start + range.count; page += 1) {
    document.switchToPage(page); document.page.margins.bottom = 0;
    document.moveTo(left, pageHeight - 51).lineTo(left + contentWidth, pageHeight - 51).lineWidth(0.6).strokeColor('#9ca3af').stroke();
    const footerWidth = contentWidth / 3; footerColumns.forEach((lines, index) => { if (lines.length) document.font('Helvetica').fontSize(6.5).fillColor('#4b5563').text(lines.join('\n'), left + index * footerWidth, pageHeight - 45, { width: footerWidth - 8, lineGap: 0.5 }); });
    document.font('Helvetica').fontSize(7).fillColor('#6b7280').text(`${snapshot.order.number}/R${snapshot.order.version} · Seite ${page + 1}/${range.count}`, left, pageHeight - 17, { width: contentWidth, align: 'right', lineBreak: false });
  }
  }
  document.end();
});

export const purchaseOrderPdfFilename = (snapshot: PurchaseOrderDispatchSnapshot) =>
  `Bestellung-${snapshot.order.number.replace(/[^a-zA-Z0-9._-]/g, '-')}-R${snapshot.order.version}.pdf`;
