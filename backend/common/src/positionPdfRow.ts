// PDFKit-compatible row renderer without a runtime PDFKit dependency in common.
// A long description is continued explicitly: never let PDFKit create a page through the footer.
export function positionPdfRow(pdf: any, options: {
  cells: string[]; widths: number[]; title?: string; left: number; bottom: number;
  freshTop: number; nextPage: () => void; fontSize: number; padding?: number;
  minimumHeight?: number; color?: string; stripe?: string; border?: boolean;
  alignments?: Array<'left' | 'right'>;
  descriptionIndex?: number;
}) {
  const { cells, widths, title, left, bottom, nextPage, fontSize } = options;
  const padding = options.padding ?? 6;
  const descriptionIndex = options.descriptionIndex ?? 1;
  const descriptionWidth = widths[descriptionIndex] - padding * 2;
  const descriptionX = left + widths.slice(0, descriptionIndex).reduce((sum, width) => sum + width, 0) + padding;
  if (!Number.isInteger(descriptionIndex) || descriptionIndex < 0 || descriptionIndex >= cells.length || cells.length !== widths.length || descriptionWidth <= 0) throw new Error('Invalid PDF description column');
  type Line = { text: string; bold: boolean; height: number };
  const wrap = (text: string, bold: boolean): Line[] => {
    pdf.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(fontSize);
    const height = pdf.currentLineHeight(true) + 1;
    const lines: Line[] = [];
    for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
      let line = '';
      for (const character of paragraph) {
        if (line && pdf.widthOfString(line + character) > descriptionWidth) {
          const space = line.lastIndexOf(' ');
          if (space > 0) { lines.push({ text: line.slice(0, space), bold, height }); line = line.slice(space + 1); }
          else { lines.push({ text: line, bold, height }); line = ''; }
        }
        line += character;
      }
      lines.push({ text: line, bold, height });
    }
    return lines;
  };
  const heading = title ? wrap(title, true) : [];
  if (heading.length) heading[heading.length - 1].height += 3;
  const lines = [...heading, ...wrap(cells[descriptionIndex], false)];
  pdf.font('Helvetica').fontSize(fontSize);
  const otherHeight = Math.max(...cells.map((cell, index) => index === descriptionIndex ? 0 : pdf.heightOfString(cell, { width: widths[index] - padding * 2, lineGap: 1 })));
  const minimum = options.minimumHeight ?? 23;
  const heightFor = (entries: Line[], first: boolean) => Math.max(minimum, entries.reduce((sum, line) => sum + line.height, 0) + padding * 2, (first ? otherHeight : 0) + padding * 2);
  const wholeHeight = heightFor(lines, true);
  if (pdf.y + wholeHeight > bottom && wholeHeight <= bottom - options.freshTop) nextPage();
  let offset = 0;
  while (offset < lines.length) {
    const first = offset === 0;
    const required = first ? Math.max(otherHeight, lines.slice(0, heading.length + 1).reduce((sum, line) => sum + line.height, 0)) + padding * 2 : lines[offset].height + padding * 2;
    if (pdf.y + Math.max(minimum, required) > bottom) nextPage();
    if (pdf.y + Math.max(minimum, required) > bottom) throw new Error('Position does not fit the configured PDF body');
    const fragment: Line[] = [];
    while (offset + fragment.length < lines.length && heightFor([...fragment, lines[offset + fragment.length]], first) <= bottom - pdf.y) fragment.push(lines[offset + fragment.length]);
    if (!fragment.length) throw new Error('Position text cannot fit the configured PDF body');
    const height = heightFor(fragment, first); const y = pdf.y;
    if (options.stripe) pdf.rect(left, y, widths.reduce((sum, width) => sum + width, 0), height).fill(options.stripe);
    pdf.font('Helvetica').fontSize(fontSize).fillColor(options.color ?? '#111827');
    let x = left;
    cells.forEach((cell, index) => {
      if (index !== descriptionIndex && (first || index === 0)) pdf.text(cell, x + padding, y + padding, { width: widths[index] - padding * 2, lineGap: 1, align: options.alignments?.[index] ?? (index >= 2 && index !== 3 ? 'right' : 'left') });
      x += widths[index];
    });
    let textY = y + padding;
    for (const line of fragment) {
      pdf.font(line.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(fontSize).fillColor(options.color ?? '#111827')
        .text(line.text || ' ', descriptionX, textY, { width: descriptionWidth, lineBreak: false });
      textY += line.height;
    }
    const rowWidth = widths.reduce((sum, width) => sum + width, 0);
    pdf.strokeColor('#d9e0e4').lineWidth(0.4);
    if (options.border) pdf.rect(left, y, rowWidth, height).stroke();
    else pdf.moveTo(left, y + height).lineTo(left + rowWidth, y + height).stroke();
    pdf.y = y + height; offset += fragment.length;
    if (offset < lines.length) nextPage();
  }
}
