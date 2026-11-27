import PDFDocument from 'pdfkit';
import { defaultDocumentTemplate, pdfTemplateLayout, pdfTemplateText, positionPdfRow, pdfDocumentFooterLayout, pdfDocumentFooters, pdfDocumentContinuation, type DocumentTemplate, type DocumentPaper } from '@bauplan/common';

export interface DeliveryNotePdfSnapshot {
  documentTemplate?: DocumentTemplate;
  paper?: DocumentPaper;
  orientation?: 'portrait' | 'landscape';
  organizationName: string;
  organization?: {
    legalName?: string | null; street?: string | null; postalCode?: string | null; city?: string | null;
    phone?: string | null; email?: string | null; website?: string | null; taxNumber?: string | null;
    vatId?: string | null; iban?: string | null; bic?: string | null; logoUrl?: string | null; primaryColor?: string | null;
  };
  customer?: { number: string; legalName: string; displayName?: string | null };
  includePrices?: boolean;
  note: {
    number: string; version: number; status: string; issuedAt: Date; deliveryDate: Date | null;
    recipientName: string | null; deliveryAddress: string | null; orderReference: string | null; notes: string | null;
    issuedBy: string; deliveredAt: Date | null; deliveredBy: string | null; acceptedAt: Date | null; acceptedBy: string | null;
    acceptanceRecipient: string | null; acceptanceOutcome: string | null; acceptanceNote: string | null;
    acceptanceSignature: Buffer | null; acceptanceSignatureSha256: string | null;
    reservationResolvedAt: Date | null; reservationResolvedBy: string | null; reservationResolutionNote: string | null;
  };
  project: { number: string; name: string };
  items: Array<{
    articleNumber?: string | null; title?: string; description: string; quantity: unknown; deliveredQuantity: unknown;
    acceptedQuantity: unknown | null; acceptanceNote: string | null; unit: string;
    unitPriceSnapshot?: unknown | null; currencySnapshot?: string;
  }>;
}

const dateOnly = (value: Date | null) => value ? new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC' }).format(value) : '–';
const quantity = (value: unknown) => Number(value).toLocaleString('de-DE', { maximumFractionDigits: 3 });
const money = (value: number, currency = 'EUR') => value.toLocaleString('de-DE', { style: 'currency', currency });
const statusLabel = (status: string) => ({ DRAFT: 'Entwurf', SENT: 'Freigegeben', DELIVERED: 'Geliefert', ACCEPTED: 'Angenommen', CANCELLED: 'Storniert' }[status.toUpperCase()] ?? status);

export const formatPostalAddressBlock = (value: string | null | undefined, entityName?: string | null): string => {
  const lines = (value ?? '').split(/\r?\n|[,;]/).map((line) => line.trim()).filter(Boolean);
  if (entityName && lines[0]?.localeCompare(entityName.trim(), 'de', { sensitivity: 'base' }) === 0) lines.shift();
  return lines.join('\n');
};

export const parseOrganizationLogoDataUrl = (value: string | null | undefined): Buffer | null => {
  if (!value) return null;
  const match = /^data:image\/(png|jpeg);base64,([a-zA-Z0-9+/=]+)$/.exec(value);
  if (!match || match[2].length > 1_400_000) return null;
  const buffer = Buffer.from(match[2], 'base64');
  if (!buffer.length || buffer.length > 1_048_576) return null;
  const isPng = buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  const isJpeg = buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9;
  return match[1] === 'png' ? (isPng ? buffer : null) : (isJpeg ? buffer : null);
};

export const deliveryNotePdfFilename = (number: string, version: number) => `Lieferschein-${number.replace(/[^a-zA-Z0-9._-]/g, '-')}-R${version}.pdf`;

export const renderDeliveryNotePdf = (snapshot: DeliveryNotePdfSnapshot) => new Promise<Buffer>((resolve, reject) => {
  const includePrices = Boolean(snapshot.includePrices);
  const document = new PDFDocument({ size: 'A4', layout: snapshot.orientation ?? 'portrait', margin: 42, bufferPages: true, info: { Title: `Lieferschein ${snapshot.note.number}` } });
  const chunks: Buffer[] = [];
  document.on('data', (chunk: Buffer) => chunks.push(chunk));
  document.on('error', reject);
  document.on('end', () => resolve(Buffer.concat(chunks)));

  const pageWidth = document.page.width;
  const pageHeight = document.page.height;
  const template = snapshot.documentTemplate ?? defaultDocumentTemplate('deliveryNote');
  const geometry = pdfTemplateLayout(document, template, snapshot.paper);
  const footerName = snapshot.organization?.legalName?.trim() || snapshot.organizationName;
  const footerText = [[footerName, snapshot.organization?.street, [snapshot.organization?.postalCode, snapshot.organization?.city].filter(Boolean).join(' '), snapshot.organization?.phone, snapshot.organization?.email],
    [snapshot.organization?.iban ? `IBAN: ${snapshot.organization.iban}` : null, snapshot.organization?.bic ? `BIC: ${snapshot.organization.bic}` : null,
      snapshot.organization?.taxNumber ? `Steuer-Nr.: ${snapshot.organization.taxNumber}` : null, snapshot.organization?.vatId ? `USt-IdNr.: ${snapshot.organization.vatId}` : null, snapshot.organization?.website]]
    .map(group => group.filter(Boolean).join(' | ')).filter(Boolean).join('\n');
  const footerLayout = pdfDocumentFooterLayout(document, geometry, template, footerText);
  const { left, width: contentWidth, top, followTop, bottom, digital } = geometry;
  const brandColor = /^#[0-9a-f]{6}$/i.test(snapshot.organization?.primaryColor ?? '') ? snapshot.organization!.primaryColor! : '#0f766e';
  const nextContentPage = () => { document.addPage({ size: 'A4', layout: snapshot.orientation ?? 'portrait', margins: { top: followTop, left, right: pageWidth - geometry.right, bottom: pageHeight - bottom } }); pdfDocumentContinuation(document, geometry, snapshot.note.number, brandColor); };
  const inlinePrices = includePrices && (snapshot.orientation ?? 'portrait') === 'portrait';
  const columns = includePrices && !inlinePrices
    ? [
      { key: 'pos', label: 'Pos.', width: 30, align: 'left' as const }, { key: 'article', label: 'Art.-Nr.', width: 65, align: 'left' as const },
      { key: 'description', label: 'Bezeichnung', width: contentWidth - 444, align: 'left' as const },
      { key: 'ordered', label: 'Bestellt', width: 58, align: 'right' as const }, { key: 'delivered', label: 'Geliefert', width: 58, align: 'right' as const },
      { key: 'remaining', label: 'Rest', width: 52, align: 'right' as const }, { key: 'accepted', label: 'Angekommen', width: 65, align: 'right' as const },
      { key: 'unitPrice', label: 'E-Preis', width: 58, align: 'right' as const }, { key: 'total', label: 'Gesamt', width: 58, align: 'right' as const },
    ]
    : [
      { key: 'pos', label: 'Pos.', width: 28, align: 'left' as const }, { key: 'article', label: 'Art.-Nr.', width: 62, align: 'left' as const },
      { key: 'description', label: inlinePrices ? 'Bezeichnung / Preise' : 'Bezeichnung', width: contentWidth - 318, align: 'left' as const },
      { key: 'ordered', label: 'Bestellt', width: 55, align: 'right' as const }, { key: 'delivered', label: 'Geliefert', width: 55, align: 'right' as const },
      { key: 'remaining', label: 'Rest', width: 48, align: 'right' as const }, { key: 'accepted', label: 'Angekommen', width: 70, align: 'right' as const },
    ];

  const drawTableHeader = () => {
    const y = document.y;
    document.rect(left, y, contentWidth, 22).fill(brandColor);
    let x = left;
    document.font('Helvetica-Bold').fontSize(8).fillColor('#ffffff');
    for (const column of columns) { document.text(column.label, x + 3, y + 7, { width: column.width - 6, align: column.align, lineBreak: false }); x += column.width; }
    document.y = y + 22;
  };
  const newTablePage = () => { nextContentPage(); drawTableHeader(); };

  const companyName = snapshot.organization?.legalName?.trim() || snapshot.organizationName;
  const companyCity = [snapshot.organization?.postalCode, snapshot.organization?.city].filter(Boolean).join(' ');
  const companyAddress = [snapshot.organization?.street, companyCity].filter(Boolean).join(', ');
  const senderLine = [companyName, companyAddress].filter(Boolean).join(' - ');
  const customerName = snapshot.customer?.displayName?.trim() || snapshot.customer?.legalName || snapshot.note.recipientName || 'Empfänger';
  const deliveryAddressBlock = formatPostalAddressBlock(snapshot.note.deliveryAddress, customerName);
  const logo = parseOrganizationLogoDataUrl(snapshot.organization?.logoUrl);

  if (digital && logo) {
    try { document.image(logo, left, top, { fit: [92, 48] }); } catch { /* Invalid image dimensions must not block the document. */ }
  }
  if (digital) document.font('Helvetica-Bold').fontSize(22).fillColor('#111827').text(companyName, logo ? left + 105 : left, top, { width: logo ? contentWidth - 105 : contentWidth, align: logo ? 'right' : 'center' });
  const addressTop = digital ? top + 50 : top;
  const leftBlockWidth = contentWidth * 0.57;
  const rightBlockX = left + contentWidth * 0.66;
  const rightBlockWidth = contentWidth * 0.34;
  if (digital) document.font('Helvetica').fontSize(7.5).fillColor('#4b5563').text(senderLine, left, addressTop, { width: leftBlockWidth, underline: true });
  document.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text(customerName, left, addressTop + 17, { width: leftBlockWidth });
  document.font('Helvetica').fontSize(9).text(deliveryAddressBlock || 'Lieferadresse nicht hinterlegt', left, document.y + 2, { width: leftBlockWidth });
  if (snapshot.note.recipientName && snapshot.note.recipientName !== customerName) {
    document.text(`z. Hd. ${snapshot.note.recipientName}`, left, document.y + 2, { width: leftBlockWidth });
  }
  const recipientBottom = document.y;

  const companyLines = [
    companyName,
    snapshot.organization?.street,
    companyCity,
    snapshot.organization?.phone ? `Tel.: ${snapshot.organization.phone}` : null,
    snapshot.organization?.email ? `E-Mail: ${snapshot.organization.email}` : null,
    snapshot.organization?.website ? `Internet: ${snapshot.organization.website}` : null,
  ].filter((value): value is string => Boolean(value));
  if (digital) document.font('Helvetica').fontSize(9).fillColor('#111827').text(companyLines.join('\n'), rightBlockX, addressTop, { width: rightBlockWidth });
  const companyBottom = document.y;

  const titleY = Math.max(recipientBottom, companyBottom, addressTop + (digital ? 62 : 35)) + 23;
  document.font('Helvetica-Bold').fontSize(23).fillColor('#111827').text('Lieferschein', left, titleY, { width: contentWidth });
  const metaTop = titleY + 38;
  const meta = [
    { label: 'Lieferschein-Nr.', value: snapshot.note.number },
    { label: 'Bestell-Nr.', value: snapshot.note.orderReference || '–' },
    { label: 'Kunden-Nr.', value: snapshot.customer?.number || '–' },
    { label: 'Datum', value: dateOnly(snapshot.note.issuedAt) },
  ];
  const metaWidth = contentWidth / meta.length;
  document.rect(left, metaTop - 8, contentWidth, 37).fill('#f8fafc');
  meta.forEach((entry, index) => {
    const x = left + index * metaWidth;
    document.font('Helvetica').fontSize(7.5).fillColor('#6b7280').text(entry.label, x + 5, metaTop, { width: metaWidth - 10 });
    document.font('Helvetica-Bold').fontSize(9).fillColor('#111827').text(entry.value, x + 5, metaTop + 12, { width: metaWidth - 10, height: 15, ellipsis: true });
  });
  document.moveTo(left, metaTop + 30).lineTo(left + contentWidth, metaTop + 30).lineWidth(1.2).strokeColor(brandColor).stroke();
  document.font('Helvetica').fontSize(9).fillColor('#374151').text(`Projekt: ${snapshot.project.number} - ${snapshot.project.name} · Status: ${statusLabel(snapshot.note.status)} · Lieferdatum: ${dateOnly(snapshot.note.deliveryDate)}`, left, metaTop + 42, { width: contentWidth });
  document.y += 9; pdfTemplateText(document, template.beforeText, geometry, nextContentPage);
  document.y += template.layout.beforeTableMm * 72 / 25.4;
  if (document.y + 44 > bottom) nextContentPage();
  drawTableHeader();

  snapshot.items.forEach((item, index) => {
    const ordered = Number(item.quantity); const delivered = Number(item.deliveredQuantity); const accepted = item.acceptedQuantity === null ? null : Number(item.acceptedQuantity);
    const price = item.unitPriceSnapshot === null || item.unitPriceSnapshot === undefined ? null : Number(item.unitPriceSnapshot); const currency = item.currencySnapshot ?? 'EUR';
    const unitPrice = price === null ? '–' : money(price, currency);
    const total = price === null ? '–' : money(price * delivered, currency);
    const description = inlinePrices ? `${item.description}\nE-Preis: ${unitPrice}  ·  Gesamt: ${total}` : item.description;
    const values: Record<string, string> = { pos: String(index + 1), article: item.articleNumber ?? '–', description, ordered: `${quantity(ordered)} ${item.unit}`, delivered: `${quantity(delivered)} ${item.unit}`, remaining: `${quantity(Math.max(0, ordered - delivered))} ${item.unit}`, accepted: accepted === null ? '–' : `${quantity(accepted)} ${item.unit}`, unitPrice, total };
    positionPdfRow(document, { cells: columns.map(column => values[column.key]), widths: columns.map(column => column.width), title: item.title,
      descriptionIndex: 2, left, bottom, freshTop: followTop + 50, nextPage: newTablePage, fontSize: 8, padding: 3, minimumHeight: 22,
      alignments: columns.map(column => column.align), stripe: index % 2 === 1 ? '#f8fafc' : undefined, border: true });
  });

  document.x = left;
  document.y += template.layout.afterTableMm * 72 / 25.4;
  if (template.afterText) pdfTemplateText(document, template.afterText, geometry, nextContentPage);
  document.y += 12;
  const ensureSpace = (height: number) => { if (document.y + height > bottom) { nextContentPage(); } };
  if (snapshot.note.notes) pdfTemplateText(document, `Hinweis: ${snapshot.note.notes}`, geometry, nextContentPage);
  if (snapshot.note.acceptedAt) {
    ensureSpace(snapshot.note.acceptanceSignature ? 145 : 70);
    document.y += 8;
    document.font('Helvetica-Bold').fontSize(10).fillColor('#111827').text('Empfangsbestätigung', left, document.y, { width: contentWidth });
    document.font('Helvetica').fontSize(9).text(`Tatsächlicher Empfänger: ${snapshot.note.acceptanceRecipient ?? 'nicht angegeben'} · ${dateOnly(snapshot.note.acceptedAt)}`, left, document.y, { width: contentWidth });
    document.text(`Annahme: ${snapshot.note.acceptanceOutcome === 'ACCEPTED_WITH_RESERVATION' ? 'mit Vorbehalt' : 'ohne Vorbehalt'}${snapshot.note.acceptanceNote ? ` · ${snapshot.note.acceptanceNote}` : ''}`, left, document.y, { width: contentWidth });
    if (snapshot.note.acceptanceSignature) {
      const signatureY = document.y + 8;
      try { document.image(snapshot.note.acceptanceSignature, left, signatureY, { fit: [190, 65] }); } catch { document.text('Unterschrift digital gespeichert'); }
      document.y = signatureY + 69;
      document.fontSize(7.5).fillColor('#6b7280').text(`Unterschrift · SHA-256 ${snapshot.note.acceptanceSignatureSha256 ?? 'nicht verfügbar'}`, left, document.y, { width: contentWidth });
    }
  }

  pdfDocumentFooters(document, geometry, footerLayout, `${snapshot.note.number} | Revision ${snapshot.note.version} | ${includePrices ? 'mit Preisen' : 'ohne Preise'}`);
  document.end();
});
