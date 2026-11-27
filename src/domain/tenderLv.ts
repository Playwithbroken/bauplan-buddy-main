import type { TenderPdfPages } from '../../backend/common/src/quoteTenderOrigin';

export type TenderLineItemType = "normal" | "optional" | "note";

export interface TenderSection {
  ordinal: string;
  title: string;
}

export interface TenderLineItem {
  ordinal: string;
  title: string;
  description: string;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  totalPrice: number | null;
  type: TenderLineItemType;
  confidence: "high" | "medium" | "low";
  warnings: string[];
  pdfPages?: TenderPdfPages;
  pdfOcr?: true;
}

export type TenderPdfTextPage = { pageNumber: number; text: string; ocr?: true; ocrChecked?: true };

export interface TenderDocument {
  projectNumber?: string;
  projectName?: string;
  lvNumber?: string;
  lvName?: string;
  sections: TenderSection[];
  items: TenderLineItem[];
}

export interface TenderParseResult {
  document: TenderDocument;
  warnings: string[];
}

type MutableTenderLineItem = Omit<TenderLineItem, "description" | "confidence"> & {
  descriptionLines: string[];
};

const quantityLinePattern =
  /(^|\s)(\d{1,3}(?:\.\d{3})*,\d{3}|\d+,\d{3}|\d+(?:[,.]\d+)?)\s*(m\s*2|m\s*3|m²|m³|psch|pausch|st|stk|to|t|kg|m)\b/i;

const moneyPattern = /\b\d{1,3}(?:\.\d{3})*,\d{2}\b|\b\d+,\d{2}\b/g;

function cleanTenderText(value: string) {
  return value
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\r\n?/g, "\n")
    .trim();
}

function normalizeOrdinal(value: string) {
  return value.replace(/\s+/g, "").replace(/\.+$/, "");
}

function normalizeTitle(value: string) {
  return value.replace(/\s+/g, " ").replace(/^[-.: ]+/, "").trim();
}

function normalizeUnit(value: string) {
  const compact = value.toLocaleLowerCase("de-DE").replace(/\s+/g, "");
  if (compact === "m²") return "m2";
  if (compact === "m³") return "m3";
  if (compact === "pausch") return "psch";
  return compact;
}

function parseTenderNumber(value: string) {
  const normalized = value.trim().replace(/\./g, "").replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? Math.round(parsed * 1000) / 1000 : null;
}

function parseTenderMoney(value: string) {
  const parsed = parseTenderNumber(value);
  return parsed === null ? null : Math.round(parsed * 100) / 100;
}

function getOrdinalDepth(ordinal: string) {
  return ordinal.split(".").filter(Boolean).length;
}

function isOptionalText(value: string) {
  return /bedarfsposition|alternativposition|eventualposition|nur\s*einh/i.test(
    value,
  );
}

function extractProjectMetadata(lines: string[]) {
  const joined = lines.join("\n");
  const projectNumber =
    joined.match(/Projektnummer\s*:\s*([^\n]+)/i)?.[1]?.trim() ??
    joined.match(/Projekt\s*:\s*(\d+)/i)?.[1]?.trim();
  const projectName =
    joined.match(/^(?:Projektbezeichnung|Bauvorhaben)[ \t]*:[ \t]*([^\n]+)/im)?.[1]?.trim() ??
    joined.match(/^Projekt[ \t]*:[ \t]*\d+[ \t]+([^\n]+)/im)?.[1]?.trim() ??
    joined.match(/^Projekt[ \t]*:[ \t]*([^\n]*\p{L}[^\n]*)/imu)?.[1]?.trim();
  const lvMatch = joined.match(/LV\s*:?\s*(\d+)\s+([^\n]+)/i);
  const lvName = joined.match(/LV\s*-?\s*B\s*ezeichnung\s*:\s*([^\n]+)/i)?.[1]?.trim();

  return {
    projectNumber,
    projectName,
    lvNumber: lvMatch?.[1]?.trim(),
    lvName: lvName ?? lvMatch?.[2]?.trim(),
  };
}

function findTenderHeader(line: string, fromOcr?: true) {
  const columns = fromOcr && line.match(/^(\d+(?:\s*\.\s*\d+){2,})\s+([*\p{L}].*)$/u);
  const match = columns || line.match(/^(\d+(?:\s*\.\s*\d+)*)\s*\.\s*(.+)$/);
  if (!match) return null;
  return {
    ordinal: normalizeOrdinal(match[1]),
    title: normalizeTitle(match[2] ?? ""),
  };
}

function findQuantity(line: string, fromOcr?: true) {
  const ocrQuantity = fromOcr && line.match(/^(\d+(?:[.,]\d+)*)\s+(m\s*[23]|m[²³]|m|psch|pausch|stk|st|kg|to|t|std|h)\.?$/i);
  if (ocrQuantity) {
    const quantity = parseTenderNumber(ocrQuantity[1]);
    return quantity === null ? null : { quantity, unit: normalizeUnit(ocrQuantity[2]), unitPrice: null, totalPrice: null, isOptional: false };
  }
  if (
    !line.includes("................") &&
    !/nur\s*einh|gesamtbetrag|einheitspreis/i.test(line) &&
    !line.match(moneyPattern)
  ) {
    return null;
  }

  const match = line.match(quantityLinePattern);
  if (!match) return null;
  const quantity = parseTenderNumber(match[2]);
  if (quantity === null) return null;
  const pricePart = line.slice((match.index ?? 0) + match[0].length);
  const priceMatches = pricePart.match(moneyPattern) ?? [];

  return {
    quantity,
    unit: normalizeUnit(match[3]),
    unitPrice: priceMatches[0] ? parseTenderMoney(priceMatches[0]) : null,
    totalPrice: priceMatches[1] ? parseTenderMoney(priceMatches[1]) : null,
    isOptional: isOptionalText(line),
  };
}

function finalizeItem(item: MutableTenderLineItem): TenderLineItem {
  const description = item.descriptionLines.join("\n").trim();
  const warnings = [...item.warnings];
  if (item.quantity === null && item.type !== "note") {
    warnings.push("Menge wurde nicht sicher erkannt.");
  }
  if (!item.title) {
    warnings.push("Kurztext wurde nicht sicher erkannt.");
  }

  return {
    ordinal: item.ordinal,
    title: item.title,
    description,
    quantity: item.quantity,
    unit: item.unit,
    unitPrice: item.unitPrice,
    totalPrice: item.totalPrice,
    type: item.type,
    confidence:
      warnings.length === 0 ? "high" : item.quantity === null ? "low" : "medium",
    warnings,
    ...(item.pdfPages ? { pdfPages: item.pdfPages } : {}),
    ...(item.pdfOcr ? { pdfOcr: true } : {}),
  };
}

function tenderTextLines(source: string) {
  return cleanTenderText(source)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .filter(
      (line) =>
        !/^Druckdatum\s*:/i.test(line) &&
        !/^Ordnungszahl\s+Leistungsbeschreibung/i.test(line) &&
        !/^in EUR\s+in EUR$/i.test(line),
    );
}

export function parseTenderLvText(source: string): TenderParseResult {
  return parseTenderLines(tenderTextLines(source).map(text => ({ text })));
}

export function parseTenderLvPages(pages: TenderPdfTextPage[]): TenderParseResult {
  return parseTenderLines(pages.flatMap(({ pageNumber, text, ocr }) => tenderTextLines(text).map(line => ({ text: line, pageNumber, ocr }))));
}

function parseTenderLines(lines: { text: string; pageNumber?: number; ocr?: true }[]): TenderParseResult {
  const metadata = extractProjectMetadata(lines.map(line => line.text));
  const sections: TenderSection[] = [];
  const items: TenderLineItem[] = [];
  const warnings: string[] = [];
  let currentItem: MutableTenderLineItem | null = null;

  const pushCurrentItem = () => {
    if (!currentItem) return;
    items.push(finalizeItem(currentItem));
    currentItem = null;
  };

  for (const { text: line, pageNumber, ocr } of lines) {
    const header = findTenderHeader(line, ocr);
    if (header && getOrdinalDepth(header.ordinal) <= 2) {
      pushCurrentItem();
      sections.push(header);
      continue;
    }

    if (header && getOrdinalDepth(header.ordinal) >= 3) {
      pushCurrentItem();
      currentItem = {
        ordinal: header.ordinal,
        title: header.title,
        descriptionLines: [],
        quantity: null,
        unit: null,
        unitPrice: null,
        totalPrice: null,
        type: isOptionalText(line) ? "optional" : "normal",
        warnings: [],
        ...(pageNumber ? { pdfPages: { start: pageNumber, end: pageNumber } } : {}),
        ...(ocr ? { pdfOcr: true } : {}),
      };
      continue;
    }

    if (/^Summe\s+\d+(?:\.\d+)*/i.test(line)) {
      pushCurrentItem();
      continue;
    }

    if (!currentItem) continue;
    if (pageNumber && (/^(?:Seite|Blatt)\s*:?\s*\d+(?:\s*(?:von|\/)\s*\d+)?\s*$/i.test(line) ||
      /^(?:Projekt(?:nummer|bezeichnung)?|LV(?:-?Bezeichnung)?)\s*:/i.test(line))) continue;

    if (pageNumber && currentItem.pdfPages) currentItem.pdfPages.end = pageNumber;
    if (ocr) currentItem.pdfOcr = true;

    const quantity = findQuantity(line, ocr);
    if (quantity) {
      currentItem.quantity = quantity.quantity;
      currentItem.unit = quantity.unit;
      currentItem.unitPrice = quantity.unitPrice;
      currentItem.totalPrice = quantity.totalPrice;
      if (quantity.isOptional) currentItem.type = "optional";
      continue;
    }

    currentItem.descriptionLines.push(line);
    if (isOptionalText(line)) currentItem.type = "optional";
  }

  pushCurrentItem();

  if (!items.length) {
    warnings.push("Keine LV-Positionen erkannt.");
  }

  return {
    document: {
      ...metadata,
      sections,
      items,
    },
    warnings,
  };
}

export function getTenderCalculationItems(document: TenderDocument) {
  return document.items.filter(
    (item) => item.type === "normal" && typeof item.quantity === "number",
  );
}
