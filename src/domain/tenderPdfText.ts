export type PdfTextItem = {
  str?: string;
  hasEOL?: boolean;
};

export function normalizePdfTextItems(items: PdfTextItem[]): string {
  const lines: string[] = [];
  let currentLine = "";

  items.forEach((item) => {
    const value = item.str?.trim();
    if (value) {
      currentLine = currentLine ? `${currentLine} ${value}` : value;
    }

    if (item.hasEOL && currentLine) {
      lines.push(currentLine);
      currentLine = "";
    }
  });

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines.join("\n");
}
