import type { CommercialServiceRecipeRecord } from "@/services/api/calculationCatalogApi";
import type { CalculationAssistantPosition } from "./calculationAssistantDraft";
import { createCalculationAssistantPosition } from "./calculationAssistantDraft";
import { calculationPositionFromServiceRecipe } from "@/components/quote/companyTemplateQuoteItem";
import { parseTenderLvPages, parseTenderLvText, type TenderDocument, type TenderLineItem, type TenderPdfTextPage } from "./tenderLv";
import type { TenderPdfExtractionResult } from './tenderPdfImport';
import { parseCalculationInputNumber } from './tenderAutomaticCalculation';
import { normalizeCalculationUnit } from "./tenderTechnicalMatch";
import { readQuoteTenderOrigin, sanitizeTenderOriginText, tenderFileName, tenderPositionQuoteTitle, type QuoteTenderOrigin } from '../../backend/common/src/quoteTenderOrigin';
export { tenderPositionQuoteTitle };

export type TenderImportTypeFilter = "all" | "normal" | "optional";

export interface ParsedTenderReviewResult {
  sourceLabel: string;
  extractionMethod: "text" | "gaeb" | "pdf" | "tabular";
  document: TenderDocument;
  warnings: string[];
  requiresOcrOrManualCheck: boolean;
  originalFileUnavailable?: boolean;
  pdf?: { pages: TenderPdfTextPage[]; pageCount: number; suggestedPages: number[] };
}

export type TenderReviewState = ParsedTenderReviewResult | "loading" | "error" | null;

export function tenderPositionOrigin(review: Pick<ParsedTenderReviewResult, 'sourceLabel' | 'extractionMethod'>,
  item: TenderLineItem, method: QuoteTenderOrigin['method']) {
  const safeLine = (text: string) => sanitizeTenderOriginText(text).replace(/[\r\n\t\u0085\u2028\u2029]/g, ' ').trim();
  const sourceLabel = tenderFileName(review.sourceLabel);
  return readQuoteTenderOrigin({ schemaVersion: 1, sourceLabel: review.extractionMethod === 'text' && review.sourceLabel === 'Direkteingabe / Text' ? 'Eingefügter LV-Text' : sourceLabel,
    format: review.extractionMethod, method, ordinal: item.ordinal, title: safeLine(item.title).slice(0, 200),
    description: sanitizeTenderOriginText(item.description || item.title).slice(0, 4000),
    quantity: item.quantity !== null && item.quantity >= 0 && item.quantity <= 1000000 ? item.quantity : null,
    unit: item.unit ? safeLine(item.unit).slice(0, 24) || null : null, type: item.type,
    ...(review.extractionMethod === 'pdf' && item.pdfPages ? { pdfPages: item.pdfPages, ...(item.pdfOcr ? { pdfOcr: true } : {}) } : {}) });
}

function sparseTenderPages(pages: TenderPdfTextPage[], document: TenderDocument) {
  const knownPages = new Set(document.items.filter(item => item.quantity !== null && item.pdfPages?.start === item.pdfPages?.end)
    .map(item => item.pdfPages?.start));
  return pages.filter(page => !page.ocrChecked && !knownPages.has(page.pageNumber) &&
    page.text.split('\n').filter(line => !/^\s*(?:(?:Seite|Blatt|Ordnungszahl)\b|Projekt(?:nummer|bezeichnung)?\s*:|LV\s*:|Druckdatum\s*:)/i.test(line))
      .join('').replace(/[^\p{L}\p{N}]/gu, '').length < 40).map(page => page.pageNumber);
}

export function formatTenderOcrPages(pages: number[]) {
  const ranges: { start: number; end: number }[] = [];
  for (const page of pages) {
    const last = ranges.at(-1);
    if (last && last.end + 1 === page) last.end = page;
    else ranges.push({ start: page, end: page });
  }
  return ranges.map(({ start, end }) => start === end ? String(start) : `${start}-${end}`).join(', ');
}

export function parseTenderOcrPages(value: string, pageCount: number) {
  const pages = new Set<number>();
  for (const entry of value.trim().split(',')) {
    const match = entry.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!match) return [];
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || start > end || end > pageCount) return [];
    for (let page = start; page <= end; page += 1) pages.add(page);
  }
  return [...pages].sort((a, b) => a - b);
}

export function applyTenderPdfOcr(review: ParsedTenderReviewResult, recognized: { pageNumber: number; text: string }[]): ParsedTenderReviewResult {
  if (!review.pdf) return review;
  const reading = new Map(recognized.map(page => [page.pageNumber, page.text.trim()]));
  const pages = review.pdf.pages.map((page): TenderPdfTextPage => {
    if (!reading.has(page.pageNumber)) return page;
    const text = reading.get(page.pageNumber);
    return text ? { pageNumber: page.pageNumber, text, ocr: true, ocrChecked: true } : { ...page, ocrChecked: true };
  });
  const parsed = parseTenderLvPages(pages);
  const empty = recognized.filter(page => !page.text.trim()).map(page => page.pageNumber);
  return { ...review, document: parsed.document,
    warnings: [...parsed.warnings, ...(empty.length ? [`Auf PDF-Seiten ${formatTenderOcrPages(empty)} wurde kein Scantext erkannt.`] : [])],
    requiresOcrOrManualCheck: parsed.document.items.some(item => item.confidence === 'low'),
    pdf: { ...review.pdf, pages, suggestedPages: sparseTenderPages(pages, parsed.document) } };
}

export interface RecipeSuggestionMatch {
  recipe: CommercialServiceRecipeRecord;
  score: number;
  unitMismatch: boolean;
  differenceHints: string[];
}

const STOP_WORDS = new Set([
  "und",
  "oder",
  "fuer",
  "für",
  "mit",
  "von",
  "nach",
  "aus",
  "der",
  "die",
  "das",
  "den",
  "dem",
  "des",
  "ein",
  "eine",
  "inkl",
  "inklusive",
  "stück",
  "stk",
  "pausch",
]);

function tokenize(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9äöüß]+/gi, " ")
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 3 && !STOP_WORDS.has(t)),
    ),
  );
}

/**
 * Parses a customer LV from pasted text or a local file (GAEB X83/X84/D83/XML, PDF, Excel/CSV, TXT).
 */
export async function parseCustomerTenderInput(input: {
  text?: string;
  file?: File | null;
}): Promise<ParsedTenderReviewResult> {
  const file = input.file ?? null;
  let rawText = (input.text ?? "").trim();
  let sourceLabel = "Direkteingabe / Text";
  let extractionMethod: ParsedTenderReviewResult["extractionMethod"] = "text";
  const extractionWarnings: string[] = [];
  let pdfSource: TenderPdfExtractionResult | undefined;
  let requiresOcrOrManualCheck = false;

  if (file) {
    sourceLabel = file.name;
    const lower = file.name.toLowerCase();
    if (/\.(x8[0-9]|d8[0-9]|p8[0-9]|xml)$/i.test(lower)) {
      extractionMethod = "gaeb";
      const { extractTenderTextFromGaebFile } = await import("./tenderGaebImport");
      const gaeb = await extractTenderTextFromGaebFile(file);
      rawText = gaeb.text;
      extractionWarnings.push(...gaeb.warnings);
    } else if (/\.pdf$/i.test(lower)) {
      extractionMethod = "pdf";
      const { extractTenderTextFromPdfFile } = await import("./tenderPdfImport");
      const pdf = await extractTenderTextFromPdfFile(file);
      rawText = pdf.text;
      pdfSource = pdf;
      extractionWarnings.push(...pdf.warnings);
      if (pdf.warnings.length > 0 || !rawText.trim()) {
        requiresOcrOrManualCheck = true;
      }
    } else if (/\.(xlsx|xls|csv)$/i.test(lower)) {
      extractionMethod = "tabular";
      const { extractTenderTextFromTabularFile } = await import("./tenderTabularImport");
      const tabular = await extractTenderTextFromTabularFile(file);
      rawText = tabular.text;
      extractionWarnings.push(...tabular.warnings);
    } else {
      extractionMethod = "text";
      rawText = await file.text();
    }
  }

  const parsed = pdfSource ? parseTenderLvPages(pdfSource.pages) : parseTenderLvText(rawText);
  const warnings = Array.from(new Set([...extractionWarnings, ...parsed.warnings]));
  if (parsed.document.items.some((item) => item.confidence === "low")) {
    requiresOcrOrManualCheck = true;
  }

  return {
    sourceLabel,
    extractionMethod,
    document: parsed.document,
    warnings,
    requiresOcrOrManualCheck,
    ...(pdfSource ? { pdf: { pages: pdfSource.pages, pageCount: pdfSource.pageCount, suggestedPages: sparseTenderPages(pdfSource.pages, parsed.document) } } : {}),
  };
}

/**
 * Filters parsed LV items by OZ/text/unit query and position type.
 */
export function filterCustomerTenderItems(
  items: TenderLineItem[],
  query: string,
  typeFilter: TenderImportTypeFilter,
): TenderLineItem[] {
  const needle = query.trim().toLowerCase();
  return items.filter((item) => {
    if (typeFilter === "normal" && item.type !== "normal") return false;
    if (typeFilter === "optional" && item.type !== "optional") return false;
    if (!needle) return true;
    const haystack = `${item.ordinal} ${item.title} ${item.description} ${item.unit ?? ""}`.toLowerCase();
    return haystack.includes(needle);
  });
}

/**
 * Ranks company service recipes against an LV item and highlights unit/scope differences.
 */
export function matchTenderItemToServiceRecipes(
  item: TenderLineItem,
  recipes: CommercialServiceRecipeRecord[],
  limit = 3,
): RecipeSuggestionMatch[] {
  const itemTokens = tokenize(`${item.title} ${item.description}`);
  const itemUnit = normalizeCalculationUnit(item.unit ?? "");
  const matches: RecipeSuggestionMatch[] = [];

  for (const recipe of recipes) {
    if (!recipe.active) continue;
    const recipeTokens = tokenize(`${recipe.code} ${recipe.name} ${recipe.description ?? ""}`);
    const shared = itemTokens.filter((token) => recipeTokens.includes(token));
    const recipeUnit = normalizeCalculationUnit(recipe.unit);
    const unitMismatch = Boolean(itemUnit && recipeUnit && itemUnit !== recipeUnit);

    if (shared.length === 0 && (!itemUnit || itemUnit !== recipeUnit)) continue;

    const score = shared.length * 10 + (unitMismatch ? 0 : 4);
    const differenceHints: string[] = [];
    if (unitMismatch) {
      differenceHints.push(`Einheit abweichend: LV „${item.unit ?? "–"}“ vs. Rezept „${recipe.unit}“`);
    }
    if (item.type === "optional") {
      differenceHints.push("Bedarfs-/Alternativposition: nicht automatisch als ausgeführte Leistung abrechnen");
    }

    matches.push({
      recipe,
      score,
      unitMismatch,
      differenceHints,
    });
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Converts an LV item (optionally backed by a confirmed company service recipe) into a CalculationAssistantPosition.
 * Returns null if the item is a pure note or an unconfirmed optional/alternative position.
 */
export function calculationPositionFromTenderItem(
  item: TenderLineItem,
  id: string,
  options?: {
    recipe?: CommercialServiceRecipeRecord | null;
    confirmOptional?: boolean;
    scanReview?: { quantity: string; unit: string };
  },
): CalculationAssistantPosition | null {
  if (item.type === "note") return null;
  if (item.type === "optional" && !options?.confirmOptional) return null;

  const scan = options?.scanReview;
  const scanQuantity = scan ? parseCalculationInputNumber(scan.quantity) : null;
  if (item.pdfOcr && (!scan || scanQuantity === null || scanQuantity <= 0 || scanQuantity > 1000000 || !scan.unit.trim() || scan.unit.trim().length > 20)) return null;

  const quantityStr = item.pdfOcr && scanQuantity !== null ? String(scanQuantity).replace('.', ',') :
    typeof item.quantity === "number" && Number.isFinite(item.quantity) && item.quantity > 0
      ? String(item.quantity).replace('.', ',')
      : "1";
  const unitStr = (item.pdfOcr && scan?.unit.trim()) || item.unit?.trim() || options?.recipe?.unit || "Stk";
  if (item.pdfOcr && options?.recipe && normalizeCalculationUnit(options.recipe.unit) !== normalizeCalculationUnit(unitStr)) return null;
  const fullTitle = tenderPositionQuoteTitle(item);
  const fullDescription = (item.description || item.title).slice(0, 4000);

  if (options?.recipe) {
    const fromRecipe = calculationPositionFromServiceRecipe(options.recipe, id);
    if (!fromRecipe) return null;
    return {
      ...fromRecipe,
      title: fullTitle,
      description: fullDescription,
      quantity: quantityStr,
      unit: unitStr,
    };
  }

  return {
    ...createCalculationAssistantPosition(id),
    title: fullTitle,
    description: fullDescription,
    quantity: quantityStr,
    unit: unitStr,
  };
}
