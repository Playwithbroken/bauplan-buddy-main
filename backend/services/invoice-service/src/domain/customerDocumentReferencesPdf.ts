import type { CustomerDocumentReferences } from './customerDocumentReferences';

export function customerReferencesPdf(pdf: PDFKit.PDFDocument, references: CustomerDocumentReferences, x: number, y: number, width: number): number {
  for (const [label, value] of [['Ihre Bestellnummer', references.customerOrderNumber], ['Ihr Zeichen / Ansprechpartner', references.customerReference]]) {
    if (!value) continue;
    pdf.font('Helvetica').fontSize(7.5).fillColor('#556270').text(label!, x, y, { width, lineGap: 1 });
    pdf.font('Helvetica-Bold').fontSize(9).fillColor('#17212b').text(value, x, pdf.y + 3, { width, lineGap: 1 });
    y = pdf.y + 10;
  }
  return y;
}
