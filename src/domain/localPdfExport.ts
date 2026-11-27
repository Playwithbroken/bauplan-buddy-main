import { documentGeometry, documentLetterheadPlacement, defaultDocumentTemplate, type DocumentTemplate, type DocumentLetterhead } from "@/domain/documentTemplates";

export type LocalPdfLayout = {
  letterheadBackground?: DocumentLetterhead;
  paper?: "digital" | "letterhead";
  logoDataUrl?: string;
  logoName?: string;
  logoSize: "small" | "medium" | "large";
  logoPlacement: "beside" | "above";
  letterhead: string;
  footer: string;
  paperSize: "A4" | "Letter";
  orientation: "portrait" | "landscape";
  marginPreset: "compact" | "normal" | "wide";
};

export type LocalPdfSection = {
  title?: string;
  rows: Array<{ label: string; value: string | undefined | null }>;
};

export type LocalPdfTable = {
  title: string;
  columns: Array<{ key: string; headingKey?: string; label: string; width: number; align?: "left" | "right" }>;
  rows: Array<Record<string, string>>;
};

export type LocalPdfDocument = {
  documentTemplate?: DocumentTemplate;
  type: "Angebot" | "Rechnung" | "Lieferschein" | "Bestellung";
  id: string;
  title: string;
  subtitle?: string;
  continuationLabel?: string;
  layout: LocalPdfLayout;
  sections: LocalPdfSection[];
  tables?: LocalPdfTable[];
  trailingSections?: LocalPdfSection[];
  businessHeader?: {
    companyName: string;
    companyAddress?: string;
    companyContactLines?: string[];
    senderLine: string;
    recipientName: string;
    recipientAddress?: string;
    recipientContact?: string;
    metadata: Array<{ label: string; value: string }>;
    projectLine?: string;
    referenceNotes?: Array<{ title: string; text: string }>;
    intro?: string;
    footerColumns?: string[][];
  };
  images?: Array<{ label: string; dataUrl: string; caption?: string }>;
  notice?: string;
};

const marginByPreset = {
  compact: 12,
  normal: 18,
  wide: 24,
} as const;

export function getLocalPdfColumnAnchor(left: number, width: number, align: "left" | "right" = "left") {
  return align === "right" ? left + width - 2 : left + 2;
}

/** Keep a table title/header with the first complete row, or the start of an oversized row. */
export function getLocalPdfTableStartHeight(lineCounts: number[], headingCounts: number[], freshRowSpace: number) {
  const whole = Math.max(8, Math.max(1, ...lineCounts) * 4 + 3);
  const firstFragment = Math.max(8, Math.max(1, ...headingCounts.map(count => count + 1)) * 4 + 3);
  return 17 + (whole <= freshRowSpace ? whole : firstFragment);
}

function sanitizeFilenamePart(value: string) {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function getLocalPdfFilename(document: Pick<LocalPdfDocument, "type" | "id">) {
  const type = document.type === "Rechnung"
    ? "rechnung"
    : document.type === "Lieferschein"
      ? "lieferschein"
      : document.type === "Bestellung"
        ? "bestellung"
        : "angebot";
  const id = sanitizeFilenamePart(document.id) || type;
  return `bauplan-buddy-${type}-${id}.pdf`;
}

export function getLocalPdfRows(sections: LocalPdfSection[]) {
  return sections.flatMap((section) =>
    section.rows
      .filter((row) => typeof row.value === "string" && row.value.trim().length > 0)
      .map((row) => ({ ...row, value: row.value!.trim(), section: section.title })),
  );
}

function getLogoFormat(dataUrl: string) {
  if (dataUrl.startsWith("data:image/jpeg") || dataUrl.startsWith("data:image/jpg")) {
    return "JPEG";
  }
  if (dataUrl.startsWith("data:image/png")) return "PNG";
  if (dataUrl.startsWith("data:image/webp")) return "WEBP";
  return null;
}

function getLogoSize(layout: LocalPdfLayout) {
  if (layout.logoSize === "small") return { width: 28, height: 15 };
  if (layout.logoSize === "large") return { width: 50, height: 26 };
  return { width: 38, height: 20 };
}

export function getLocalPdfHeaderFlow(
  layout: LocalPdfLayout,
  options: {
    hasLogo: boolean;
    margin: number;
    contentWidth: number;
    cursorY: number;
  },
) {
  const logoSize = getLogoSize(layout);
  const stacked = options.hasLogo && layout.logoPlacement === "above";
  const beside = options.hasLogo && layout.logoPlacement === "beside";

  return {
    logoSize,
    letterheadX: beside ? options.margin + logoSize.width + 8 : options.margin,
    letterheadY: options.cursorY + (stacked ? logoSize.height + 8 : 4),
    letterheadWidth: beside
      ? options.contentWidth - logoSize.width - 8
      : options.contentWidth,
    consumedHeight(letterheadHeight: number) {
      if (stacked) return logoSize.height + 8 + letterheadHeight + 10;
      return Math.max(letterheadHeight, options.hasLogo ? logoSize.height : 0) + 10;
    },
  };
}

async function createLocalPdf(document: LocalPdfDocument) {
  const jsPdfModule = await import("jspdf");
  const JsPdfConstructor = jsPdfModule.jsPDF ?? jsPdfModule.default;
  const presetMargin = marginByPreset[document.layout.marginPreset];
  const pdf = new JsPdfConstructor({
    orientation: document.layout.orientation,
    unit: "mm",
    format: document.layout.paperSize.toLowerCase() as "a4" | "letter",
  });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const baseTemplate = document.documentTemplate ?? (document.layout.paper === "letterhead" || document.layout.letterheadBackground ? defaultDocumentTemplate(document.type === "Angebot" ? "quote" : document.type === "Lieferschein" ? "deliveryNote" : "invoice") : undefined);
  const template = baseTemplate && document.layout.letterheadBackground && !document.documentTemplate
    ? { ...baseTemplate, beforeText: document.businessHeader?.intro ?? '', afterText: '', letterhead: document.layout.letterheadBackground, layout: { ...baseTemplate.layout, letterheadFirstMm: 42, letterheadFollowMm: 42, letterheadBottomMm: 15 } }
    : baseTemplate;
  const geometry = template ? documentGeometry(template, pageWidth, pageHeight, document.layout.paper) : undefined;
  if (geometry && !geometry.digital) geometry.bottom -= 7;
  const margin = geometry?.left ?? presetMargin;
  const contentRight = geometry?.right ?? pageWidth - margin;
  const contentWidth = geometry?.width ?? pageWidth - margin * 2;
  const contentBottom = geometry?.bottom ?? pageHeight - (document.businessHeader ? Math.max(margin, 22) : margin);
  const followTop = geometry?.followTop ?? margin;
  const digital = geometry?.digital ?? document.layout.paper !== "letterhead";
  let cursorY = geometry?.top ?? margin;

  const paintPageBackground = () => {
    pdf.setFillColor(255, 255, 255);
    pdf.rect(0, 0, pageWidth, pageHeight, "F");
    if (template?.letterhead && document.layout.paper !== 'letterhead') {
      const placement = documentLetterheadPlacement(template.letterhead, pageWidth, pageHeight, pdf.getNumberOfPages() === 1 ? geometry!.top : followTop, geometry!.bottom + 7);
      for (const region of [placement.header, placement.footer]) {
        pdf.saveGraphicsState();
        pdf.rect(0, region.clipY, pageWidth, region.clipHeight, null);
        pdf.clip(); pdf.discardPath();
        pdf.addImage(template.letterhead.dataUrl, getLogoFormat(template.letterhead.dataUrl)!, region.x, region.y, region.width, region.height);
        pdf.restoreGraphicsState();
      }
    }
  };

  const drawContinuationHeader = () => {
    pdf.setTextColor(75, 85, 99);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9);
    pdf.text(`${document.continuationLabel ?? document.type} - Fortsetzung`, margin, cursorY + 2);
    pdf.text(document.id, contentRight, cursorY + 2, { align: "right" });
    pdf.setDrawColor(209, 213, 219);
    pdf.line(margin, cursorY + 6, contentRight, cursorY + 6);
    cursorY += 14;
  };

  paintPageBackground();

  const ensureSpace = (height: number) => {
    if (cursorY + height <= contentBottom) return;
    pdf.addPage();
    paintPageBackground();
    cursorY = followTop;
    drawContinuationHeader();
  };

  const writeMultiline = (text: string, x: number, y: number, width: number) => {
    const lines = pdf.splitTextToSize(text, width) as string[];
    pdf.text(lines, x, y);
    return lines.length * 4.8;
  };

  const logoFormat = digital && document.layout.logoDataUrl
    ? getLogoFormat(document.layout.logoDataUrl)
    : null;
  const logoSize = getLogoSize(document.layout);
  let hasLogo = false;
  if (logoFormat && document.layout.logoDataUrl) {
    try {
      pdf.addImage(
        document.layout.logoDataUrl,
        logoFormat,
        margin,
        cursorY,
        logoSize.width,
        logoSize.height,
      );
      hasLogo = true;
    } catch {
      // Unsupported image data must not block document export.
    }
  }

  if (document.businessHeader) {
    const header = document.businessHeader;
    const landscapeHeader = pageWidth > pageHeight;
    const companyNameX = hasLogo ? margin + logoSize.width + 8 : margin;
    const companyNameWidth = contentWidth - (hasLogo ? logoSize.width + 8 : 0);
    pdf.setTextColor(17, 24, 39);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(19);
    if (digital) pdf.text(header.companyName, companyNameX + companyNameWidth / 2, cursorY + 6, { maxWidth: companyNameWidth, align: "center" });
    if (digital) cursorY += Math.max(hasLogo ? logoSize.height : 0, 12) + (landscapeHeader ? 6 : 14);

    const addressTop = cursorY;
    const recipientWidth = contentWidth * 0.57;
    const companyX = margin + contentWidth * 0.66;
    const companyWidth = contentWidth * 0.34;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(6.8);
    pdf.setTextColor(75, 85, 99);
    const senderLines = digital ? pdf.splitTextToSize(header.senderLine, recipientWidth) as string[] : [];
    if (digital) pdf.text(senderLines, margin, addressTop);
    pdf.setDrawColor(107, 114, 128);
    if (digital) pdf.line(margin, addressTop + senderLines.length * 3 + 1, margin + recipientWidth, addressTop + senderLines.length * 3 + 1);

    let recipientY = addressTop + senderLines.length * 3 + 7;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(17, 24, 39);
    pdf.text(header.recipientName, margin, recipientY, { maxWidth: recipientWidth });
    recipientY += 5;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9);
    if (header.recipientAddress) recipientY += writeMultiline(header.recipientAddress, margin, recipientY, recipientWidth);
    if (header.recipientContact) {
      pdf.text(header.recipientContact, margin, recipientY + 1, { maxWidth: recipientWidth });
      recipientY += 5;
    }

    const companyLines = [header.companyName, header.companyAddress, ...(header.companyContactLines ?? [])].filter(Boolean).join("\n");
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(17, 24, 39);
    const companyBlockLines = pdf.splitTextToSize(companyLines, companyWidth) as string[];
    if (digital) pdf.text(companyBlockLines, companyX, addressTop);
    const companyBottom = digital ? addressTop + companyBlockLines.length * 4.2 : addressTop;

    cursorY = Math.max(recipientY, companyBottom, addressTop + (landscapeHeader ? 20 : 28)) + (landscapeHeader ? 6 : 14);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(22);
    pdf.setTextColor(17, 24, 39);
    pdf.text(document.type, margin, cursorY);
    cursorY += 13;

    const metadata = header.metadata.slice(0, 4);
    const metadataWidth = contentWidth / Math.max(1, metadata.length);
    pdf.setFillColor(248, 250, 252);
    pdf.rect(margin, cursorY - 5, contentWidth, 18, "F");
    metadata.forEach((entry, index) => {
      const x = margin + index * metadataWidth + 2;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(6.8);
      pdf.setTextColor(107, 114, 128);
      pdf.text(entry.label, x, cursorY, { maxWidth: metadataWidth - 4 });
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.setTextColor(17, 24, 39);
      pdf.text(entry.value, x, cursorY + 6, { maxWidth: metadataWidth - 4 });
    });
    pdf.setDrawColor(15, 118, 110);
    pdf.setLineWidth(0.5);
    pdf.line(margin, cursorY + 14, contentRight, cursorY + 14);
    cursorY += 23;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(55, 65, 81);
    if (header.projectLine) cursorY += writeMultiline(header.projectLine, margin, cursorY, contentWidth) + 3;
    for (const note of header.referenceNotes ?? []) {
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5);
      const lines = pdf.splitTextToSize(note.text, contentWidth - 8) as string[];
      const height = 12 + lines.length * 4;
      ensureSpace(height + 4);
      pdf.setFillColor(248, 250, 252); pdf.setDrawColor(203, 213, 225);
      pdf.roundedRect(margin, cursorY - 3, contentWidth, height, 1.5, 1.5, 'FD');
      pdf.setTextColor(17, 24, 39); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9);
      pdf.text(note.title, margin + 4, cursorY + 2);
      pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5);
      pdf.text(lines, margin + 4, cursorY + 9);
      cursorY += height + 3;
    }
    if (template) {
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(8.5);
      for (const line of pdf.splitTextToSize(template.beforeText, contentWidth) as string[]) {
        ensureSpace(5); pdf.text(line, margin, cursorY); cursorY += 4.8;
      }
      cursorY += template.layout.beforeTableMm;
    } else if (header.intro) cursorY += writeMultiline(header.intro, margin, cursorY, contentWidth) + 7;
  } else {
  const headerFlow = getLocalPdfHeaderFlow(document.layout, {
    hasLogo,
    margin,
    contentWidth,
    cursorY,
  });
  pdf.setTextColor(31, 41, 55);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  const letterheadHeight = digital ? writeMultiline(
    document.layout.letterhead,
    headerFlow.letterheadX,
    headerFlow.letterheadY,
    headerFlow.letterheadWidth,
  ) : 0;
  if (digital) cursorY += headerFlow.consumedHeight(letterheadHeight);

  pdf.setDrawColor(209, 213, 219);
  pdf.line(margin, cursorY, contentRight, cursorY);
  cursorY += 14;

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(22);
  pdf.text(document.type, margin, cursorY);
  pdf.setFontSize(10);
  pdf.setTextColor(75, 85, 99);
  pdf.text(document.id, contentRight, cursorY, { align: "right" });
  cursorY += 9;

  pdf.setTextColor(17, 24, 39);
  pdf.setFontSize(15);
  pdf.text(document.title, margin, cursorY);
  cursorY += 7;
  if (document.subtitle) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    cursorY += writeMultiline(document.subtitle, margin, cursorY, contentWidth) + 7;
  }

  for (const section of document.sections) {
    const rows = section.rows.filter(
      (row): row is { label: string; value: string } =>
        typeof row.value === "string" && row.value.trim().length > 0,
    );
    if (!rows.length) continue;

    const sectionHeight = rows.reduce((total, row) => {
      const lineCount = pdf.splitTextToSize(row.value, contentWidth - 48).length;
      return total + Math.max(6, lineCount * 4.8) + 2;
    }, section.title ? 16 : 5);
    ensureSpace(Math.min(sectionHeight, pageHeight - margin * 2 - 14));
    if (section.title) {
      pdf.setFillColor(243, 244, 246);
      pdf.rect(margin, cursorY - 4, contentWidth, 8, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(55, 65, 81);
      pdf.text(section.title, margin + 3, cursorY + 1.5);
      cursorY += 11;
    }

    for (const row of rows) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      const valueLines = pdf.splitTextToSize(row.value, contentWidth - 48) as string[];
      const rowHeight = Math.max(6, valueLines.length * 4.8) + 2;
      ensureSpace(rowHeight);
      pdf.setTextColor(107, 114, 128);
      pdf.text(row.label, margin, cursorY);
      pdf.setTextColor(17, 24, 39);
      pdf.setFont("helvetica", "bold");
      pdf.text(valueLines, margin + 48, cursorY);
      cursorY += rowHeight;
    }
    cursorY += 5;
  }
  }

  for (const table of document.tables ?? []) {
    const drawTableHeader = () => {
      pdf.setFillColor(15, 118, 110);
      pdf.rect(margin, cursorY - 4, contentWidth, 9, "F");
      let x = margin;
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(255, 255, 255);
      for (const column of table.columns) {
        const width = contentWidth * column.width;
        pdf.text(column.label, getLocalPdfColumnAnchor(x, width, column.align), cursorY + 1.5, { maxWidth: width - 4, align: column.align ?? "left" });
        x += width;
      }
      cursorY += 9;
    };
    const firstRow = table.rows[0];
    const headingCounts: number[] = []; const lineCounts: number[] = [];
    if (firstRow) table.columns.forEach(column => {
      const width = contentWidth * column.width - 4;
      pdf.setFont('helvetica', 'bold'); pdf.setFontSize(7.5);
      const heading = column.headingKey ? firstRow[column.headingKey] : undefined;
      const headings = heading ? pdf.splitTextToSize(heading, width).length : 0;
      pdf.setFont('helvetica', 'normal');
      headingCounts.push(headings); lineCounts.push(headings + pdf.splitTextToSize(firstRow[column.key] ?? '', width).length);
    });
    ensureSpace(firstRow ? getLocalPdfTableStartHeight(lineCounts, headingCounts, contentBottom - followTop - 31) : 22);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(55, 65, 81);
    pdf.text(table.title, margin, cursorY);
    cursorY += 8;
    drawTableHeader();
    for (const [rowIndex, row] of table.rows.entries()) {
      const hasHeading = table.columns.some(column => column.headingKey && row[column.headingKey]);
      if (hasHeading || table.columns.some(column => pdf.splitTextToSize(row[column.key] ?? "", contentWidth * column.width - 4).length * 4 + 3 > contentBottom - followTop - (rowIndex === 0 ? 31 : 23))) {
        const cellLines = table.columns.map(column => {
          const heading = column.headingKey ? row[column.headingKey] : undefined;
          pdf.setFont("helvetica", "bold"); pdf.setFontSize(7.5);
          const bold = heading ? (pdf.splitTextToSize(heading, contentWidth * column.width - 4) as string[]).map(text => ({ text, bold: true })) : [];
          pdf.setFont("helvetica", "normal");
          const body = (pdf.splitTextToSize(row[column.key] ?? "", contentWidth * column.width - 4) as string[]).map(text => ({ text, bold: false }));
          return [...bold, ...body];
        });
        const lineCount = Math.max(...cellLines.map(lines => lines.length));
        const wholeHeight = Math.max(8, lineCount * 4 + 3);
        const nextTablePage = () => { pdf.addPage(); paintPageBackground(); cursorY = followTop; drawContinuationHeader(); drawTableHeader(); };
        if (cursorY + wholeHeight > contentBottom && wholeHeight <= contentBottom - followTop - (rowIndex === 0 ? 31 : 23)) nextTablePage();
        let offset = 0;
        while (offset < lineCount) {
          const required = offset === 0 ? Math.max(1, ...cellLines.map(lines => lines.filter(line => line.bold).length + 1)) : 1;
          if (cursorY + required * 4 + 3 > contentBottom) nextTablePage();
          const capacity = Math.floor((contentBottom - cursorY - 3) / 4);
          if (capacity < required) throw new Error('Position text does not fit the configured print body');
          const count = Math.min(capacity, lineCount - offset); const height = Math.max(8, count * 4 + 3);
          if (rowIndex % 2 === 1) { pdf.setFillColor(248, 250, 252); pdf.rect(margin, cursorY - 3, contentWidth, height, "F"); }
          pdf.setDrawColor(209, 213, 219); pdf.rect(margin, cursorY - 3, contentWidth, height, "S");
          let x = margin;
          table.columns.forEach((column, index) => {
            const width = contentWidth * column.width;
            cellLines[index].slice(offset, offset + count).forEach((line, lineIndex) => {
              pdf.setFont("helvetica", line.bold ? "bold" : "normal"); pdf.setFontSize(7.5); pdf.setTextColor(17, 24, 39);
              pdf.text(line.text, getLocalPdfColumnAnchor(x, width, column.align), cursorY + 1 + lineIndex * 4, { align: column.align ?? "left" });
            });
            x += width;
          });
          cursorY += height; offset += count;
          if (offset < lineCount) nextTablePage();
        }
        continue;
      }
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      const lineCount = Math.max(...table.columns.map((column) => pdf.splitTextToSize(row[column.key] ?? "", contentWidth * column.width - 4).length));
      const rowHeight = Math.max(8, lineCount * 4 + 3);
      if (cursorY + rowHeight > contentBottom) {
        pdf.addPage();
        paintPageBackground();
        cursorY = followTop;
        drawContinuationHeader();
        drawTableHeader();
      }
      if (rowIndex % 2 === 1) {
        pdf.setFillColor(248, 250, 252);
        pdf.rect(margin, cursorY - 3, contentWidth, rowHeight, "F");
      }
      pdf.setDrawColor(209, 213, 219);
      pdf.rect(margin, cursorY - 3, contentWidth, rowHeight, "S");
      let x = margin;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(17, 24, 39);
      for (const column of table.columns) {
        const width = contentWidth * column.width;
        pdf.text(pdf.splitTextToSize(row[column.key] ?? "", width - 4), getLocalPdfColumnAnchor(x, width, column.align), cursorY + 1, { maxWidth: width - 4, align: column.align ?? "left" });
        x += width;
      }
      cursorY += rowHeight;
    }
    cursorY += 6;
  }

  if (template) {
    cursorY += template.layout.afterTableMm;
    pdf.setFont("helvetica", "normal"); pdf.setFontSize(8.5); pdf.setTextColor(55, 65, 81);
    const closingLines = pdf.splitTextToSize(template.afterText, contentWidth) as string[];
    const firstTrailingRows = document.trailingSections?.[0]?.rows.filter(row => typeof row.value === "string" && row.value.trim());
    const followingHeight = firstTrailingRows?.length ? 17 + firstTrailingRows.length * 8 : 0;
    const closingHeight = closingLines.length * 4.8;
    if (closingHeight <= 40 && closingHeight + followingHeight <= contentBottom - followTop - 14) ensureSpace(closingHeight + followingHeight);
    for (const line of closingLines) {
      ensureSpace(5); pdf.text(line, margin, cursorY); cursorY += 4.8;
    }
    cursorY += 5;
  }
  for (const section of document.trailingSections ?? []) {
    const rows = section.rows.filter((row): row is { label: string; value: string } => typeof row.value === "string" && row.value.trim().length > 0);
    if (!rows.length) continue;
    ensureSpace(12 + rows.length * 8);
    if (section.title) {
      pdf.setFillColor(243, 244, 246);
      pdf.rect(margin, cursorY - 4, contentWidth, 8, "F");
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10);
      pdf.setTextColor(55, 65, 81);
      pdf.text(section.title, margin + 3, cursorY + 1.5);
      cursorY += 11;
    }
    for (const row of rows) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(9);
      pdf.setTextColor(107, 114, 128);
      pdf.text(row.label, margin, cursorY);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(17, 24, 39);
      pdf.text(row.value, margin + 48, cursorY, { maxWidth: contentWidth - 48 });
      cursorY += 8;
    }
    cursorY += 5;
  }
  for (const image of document.images ?? []) {
    const format = getLogoFormat(image.dataUrl);
    if (!format) continue;
    ensureSpace(40);
    pdf.setFillColor(243, 244, 246);
    pdf.rect(margin, cursorY - 4, contentWidth, 8, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10);
    pdf.setTextColor(55, 65, 81);
    pdf.text(image.label, margin + 3, cursorY + 1.5);
    cursorY += 9;
    try {
      pdf.addImage(image.dataUrl, format, margin + 3, cursorY, 65, 20);
      cursorY += 24;
      if (image.caption) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(8);
        pdf.setTextColor(107, 114, 128);
        pdf.text(image.caption, margin + 3, cursorY);
        cursorY += 7;
      }
    } catch {
      // Invalid optional evidence must not block the remaining PDF export.
    }
  }

  if (document.notice) {
    const lines = pdf.splitTextToSize(document.notice, contentWidth - 8) as string[];
    const height = lines.length * 4.8 + 10;
    ensureSpace(height);
    pdf.setFillColor(255, 251, 235);
    pdf.setDrawColor(253, 230, 138);
    pdf.roundedRect(margin, cursorY - 4, contentWidth, height, 1.5, 1.5, "FD");
    pdf.setTextColor(146, 64, 14);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.text(lines, margin + 4, cursorY + 2);
  }

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    if (!digital) {
      pdf.setFont("helvetica", "normal"); pdf.setFontSize(7); pdf.setTextColor(75, 85, 99);
      pdf.text(`${page}/${pageCount}`, contentRight, contentBottom + 4, { align: "right" });
      continue;
    }
    pdf.setDrawColor(209, 213, 219);
    const footerTop = document.businessHeader?.footerColumns?.some((column) => column.length)
      ? (geometry ? contentBottom + 4 : pageHeight - 18)
      : pageHeight - margin + 2;
    pdf.line(margin, footerTop, contentRight, footerTop);
    pdf.setTextColor(75, 85, 99);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    if (document.businessHeader?.footerColumns?.some((column) => column.length)) {
      const footerColumns = document.businessHeader.footerColumns;
      const footerWidth = contentWidth / footerColumns.length;
      pdf.setFontSize(6.2);
      footerColumns.forEach((column, index) => {
        if (!column.length) return;
        pdf.text(column, margin + index * footerWidth, geometry ? contentBottom + 8 : pageHeight - 14, { maxWidth: footerWidth - 3 });
      });
      pdf.setFontSize(7);
      pdf.text(`${page}/${pageCount}`, contentRight, geometry ? contentBottom + 18 : pageHeight - 5, { align: "right" });
    } else {
      const footer = document.layout.footer.replace(/\n/g, " | ");
      pdf.text(footer, margin, pageHeight - margin + 7, { maxWidth: contentWidth - 22 });
      pdf.text(`${page}/${pageCount}`, contentRight, pageHeight - margin + 7, { align: "right" });
    }
  }

  return pdf;
}

export async function generateLocalPdfBlob(document: LocalPdfDocument) {
  const pdf = await createLocalPdf(document);
  return pdf.output("blob") as Blob;
}

export async function downloadLocalPdf(document: LocalPdfDocument, beforeSave?: () => void) {
  const pdf = await createLocalPdf(document);
  beforeSave?.();
  pdf.save(getLocalPdfFilename(document));
}
