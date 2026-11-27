import { documentGeometry, documentLetterheadPlacement, type DocumentTemplate, type DocumentPaper } from './documentTemplates';
const pt = 72 / 25.4;
export function pdfEmbeddedLogo(pdf: any, value: unknown, left: number, top: number) {
  if (typeof value !== 'string' || value.length > 1400000 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value)) return false;
  try { pdf.image(value, left, top, { fit: [60, 42] }); return true; } catch { return false; }
}
// No runtime PDFKit dependency: the pure settings module can also be imported by the browser.
export function pdfTemplateLayout(pdf: any, template: DocumentTemplate, paper: DocumentPaper = 'digital') {
  const mm = documentGeometry(template, pdf.page.width / pt, pdf.page.height / pt, paper);
  // Keep page numbering inside the usable body, never in the preprinted footer reservation.
  const result = { left: mm.left * pt, width: mm.width * pt, right: mm.right * pt, top: mm.top * pt, followTop: mm.followTop * pt, bottom: mm.bottom * pt - (mm.digital ? 0 : 18), digital: mm.digital };
  pdf.page.margins = { top: result.followTop, left: result.left, right: pdf.page.width - result.right, bottom: pdf.page.height - result.bottom };
  if (paper === 'digital' && template.letterhead) {
    const letterhead = template.letterhead;
    const firstPage = pdf.page;
    const paint = () => {
      const previousX = pdf.x; const previousY = pdf.y;
      const placement = documentLetterheadPlacement(letterhead, pdf.page.width / pt, pdf.page.height / pt,
        pdf.page === firstPage ? mm.top : mm.followTop, mm.bottom);
      for (const region of [placement.header, placement.footer]) {
        pdf.save().rect(0, region.clipY * pt, pdf.page.width, region.clipHeight * pt).clip();
        pdf.image(letterhead.dataUrl, region.x * pt, region.y * pt, { width: region.width * pt, height: region.height * pt });
        pdf.restore();
      }
      pdf.x = previousX; pdf.y = previousY;
    };
    paint();
    pdf.on('pageAdded', paint);
  }
  return result;
}
export function pdfTemplateText(pdf: any, text: string, geometry: ReturnType<typeof pdfTemplateLayout>, nextPage: () => void, keepWithNextHeight = 0) {
  pdf.font('Helvetica').fontSize(9).fillColor('#374151');
  const lines: string[] = [];
  const draw = (line: string) => {
    if (pdf.y + 13 > geometry.bottom) nextPage();
    const y = pdf.y;
    pdf.font('Helvetica').fontSize(9).fillColor('#374151').text(line || ' ', geometry.left, y, { width: geometry.width, lineBreak: false });
    pdf.y = y + 13;
  };
  // Explicit line wrapping also splits long unbroken words; no automatic page creation outside the reserved area.
  for (const paragraph of text.split('\n')) {
    if (!paragraph) { lines.push(''); continue; }
    let line = '';
    for (const character of paragraph) {
      if (line && pdf.widthOfString(line + character) > geometry.width) { lines.push(line); line = ''; }
      line += character;
    }
    if (line) lines.push(line);
  }
  // Keep short introductions/closing paragraphs together; long passages still paginate safely.
  const blockHeight = lines.length * 13;
  const keepHeight = blockHeight + keepWithNextHeight;
  if (blockHeight <= 120 && keepHeight <= geometry.bottom - geometry.followTop && pdf.y + keepHeight > geometry.bottom) nextPage();
  lines.forEach(draw);
}

// Shared page furniture follows the quiet order-confirmation layout. Reserve the
// actual footer height before drawing body text, including on continuation pages.
export function pdfDocumentFooterLayout(pdf: any, geometry: ReturnType<typeof pdfTemplateLayout>, template: DocumentTemplate, text: string) {
  pdf.font('Helvetica').fontSize(7);
  const footerHeight = text ? pdf.heightOfString(text, { width: geometry.width, lineGap: 1 }) : 0;
  const numberY = pdf.page.height - template.layout.bottomMm * pt - 8;
  const footerTop = numberY - footerHeight - 14;
  if (geometry.digital) geometry.bottom = Math.min(geometry.bottom, footerTop - 12);
  pdf.page.margins.bottom = pdf.page.height - geometry.bottom;
  return { footerTop, numberY: geometry.digital ? numberY : geometry.bottom + 8, text };
}

export function pdfDocumentContinuation(pdf: any, geometry: ReturnType<typeof pdfTemplateLayout>, number: string, color: string) {
  pdf.fillColor(color).font('Helvetica-Bold').fontSize(10)
    .text(`${number} - Fortsetzung`, geometry.left, geometry.followTop, { width: geometry.width });
  pdf.y += 14;
}

export function pdfDocumentFooters(pdf: any, geometry: ReturnType<typeof pdfTemplateLayout>, footer: ReturnType<typeof pdfDocumentFooterLayout>, identity: string) {
  const range = pdf.bufferedPageRange();
  for (let page = range.start; page < range.start + range.count; page += 1) {
    pdf.switchToPage(page);
    pdf.page.margins.bottom = 0;
    if (geometry.digital) {
      pdf.strokeColor('#aeb8bf').lineWidth(0.5).moveTo(geometry.left, footer.footerTop).lineTo(geometry.right, footer.footerTop).stroke();
      if (footer.text) pdf.fillColor('#556270').font('Helvetica').fontSize(7)
        .text(footer.text, geometry.left, footer.footerTop + 9, { width: geometry.width, lineGap: 1 });
    }
    pdf.fillColor('#556270').font('Helvetica').fontSize(7)
      .text(`${identity} | Seite ${page - range.start + 1} von ${range.count}`, geometry.left, footer.numberY,
        { width: geometry.width, align: 'right', lineBreak: false });
  }
}

const totalsFontSize = (total: boolean, compact: boolean) => (total ? 12 : 10) - (compact ? 1 : 0);
const pdfTotalRowHeight = (pdf: any, geometry: ReturnType<typeof pdfTemplateLayout>, row: [string, string], total: boolean, compact: boolean) => {
  pdf.font(total ? 'Helvetica-Bold' : 'Helvetica').fontSize(totalsFontSize(total, compact));
  const padding = compact ? 4 : 7;
  return Math.max(compact ? 16 : 23, pdf.heightOfString(row[0], { width: geometry.width * 0.27 }) + padding,
    pdf.heightOfString(row[1], { width: geometry.width * 0.2 }) + padding);
};

export function pdfDocumentTotalsHeight(pdf: any, geometry: ReturnType<typeof pdfTemplateLayout>, rows: Array<[string, string]>, compact = false) {
  return rows.reduce((height, row, index) => height + pdfTotalRowHeight(pdf, geometry, row, index === rows.length - 1, compact), 0);
}

export function pdfDocumentTotals(pdf: any, geometry: ReturnType<typeof pdfTemplateLayout>, rows: Array<[string, string]>, color: string, pagination?: { nextPage: () => void; reserveAfter: number }, compact = false) {
  rows.forEach(([label, value], index) => {
    const total = index === rows.length - 1;
    const height = pdfTotalRowHeight(pdf, geometry, [label, value], total, compact);
    if (pagination && pdf.y + height + (total ? pagination.reserveAfter : 0) > geometry.bottom) pagination.nextPage();
    const y = pdf.y;
    pdf.font(total ? 'Helvetica-Bold' : 'Helvetica').fontSize(totalsFontSize(total, compact)).fillColor(total ? color : '#17212b');
    pdf.text(label, geometry.left + geometry.width * 0.53, y, { width: geometry.width * 0.27 });
    pdf.text(value, geometry.left + geometry.width * 0.8, y, { width: geometry.width * 0.2, align: 'right' });
    pdf.y = y + height;
  });
}
