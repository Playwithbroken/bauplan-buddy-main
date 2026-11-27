import type {
  CommercialServiceRecipeRecord,
  CommercialWageGroupRecord,
} from "@/services/api/calculationCatalogApi";
import {
  createCalculationAssistantPosition,
  type CalculationAssistantPosition,
} from "./calculationAssistantDraft";
import { calculationPositionFromTenderItem, tenderPositionOrigin, type ParsedTenderReviewResult, type TenderReviewState } from "./calculationTenderImport";
import type { TenderLineItem } from "./tenderLv";
import { normalizeCalculationUnit } from "./tenderTechnicalMatch";

export interface ParsedCalculationDictation {
  transcript: string;
  projectHint: string | null;
  ordinalHint: string | null;
  ordinalAmbiguous: boolean;
  quantityAmbiguous: boolean;
  laborAmbiguous: boolean;
  title: string;
  quantity: string | null;
  unit: string | null;
  laborHours: string | null;
  matchedWageGroup: CommercialWageGroupRecord | null;
  matchedRecipe: CommercialServiceRecipeRecord | null;
  openQuestions: string[];
  readyToAdopt: boolean;
}

const GERMAN_NUMBER_WORDS: Record<string, number> = {
  ein: 1,
  eine: 1,
  einen: 1,
  eins: 1,
  zwei: 2,
  zwo: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  fuenf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
  zehn: 10,
  elf: 11,
  zwölf: 12,
  zwoelf: 12,
  dreizehn: 13,
  vierzehn: 14,
  fünfzehn: 15,
  fuenfzehn: 15,
  zwanzig: 20,
  dreißig: 30,
  dreissig: 30,
  vierzig: 40,
  fünfzig: 50,
  fuenfzig: 50,
  hundert: 100,
};

const UNIT_ALIASES: Array<[RegExp, string]> = [
  [/(?:quadratmeter|qm|m2|m²)/i, "m2"],
  [/(?:kubikmeter|cbm|m3|m³)/i, "m3"],
  [/(?:laufmeter|lfm|meter|m)/i, "m"],
  [/(?:stück|stueck|stk|st)/i, "Stk"],
  [/(?:pauschal|psch|pausch)/i, "pausch"],
  [/(?:kilogramm|kg)/i, "kg"],
  [/(?:tonnen|tonne|to|t)/i, "to"],
];

function parseSpokenNumber(token: string): number | null {
  const lower = token.trim().toLowerCase();
  if (lower in GERMAN_NUMBER_WORDS) return GERMAN_NUMBER_WORDS[lower];
  const normalized = lower.replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

const NUM_TOKEN = "(?:\\d+(?:[.,]\\d+)?|eins|einen|eine|ein|zwei|zwo|drei|vier|fünf|fuenf|sechs|sieben|acht|neun|zehn|elf|zwölf|zwoelf|dreizehn|vierzehn|fünfzehn|fuenfzehn|zwanzig|dreißig|dreissig|vierzig|fünfzig|fuenfzig|hundert)";
const ordinalDigits = String.raw`\d+(?:(?:\s*\.\s*|\s+punkt\s+)\d+)+(?![\p{L}\p{N}])`;
const ordinalReference = new RegExp(String.raw`\b(?:lv[-\s]*position(?:en)?|position(?:en)?|pos\.?|oz)\s+(${ordinalDigits}(?:\s*(?:,|und|oder|sowie)\s+${ordinalDigits})*)`, "giu");
const measureNumber = String.raw`(?<![\p{L}\p{N}.,-])((?:minus\s+|[-−]\s*)?${NUM_TOKEN})`;
const ordinalKey = (value: string) => value.split(".")
  .map(part => part.replace(/^0+(?=\d)/, "")).join(".")
  // The GAEB importer pads a two-part position to three parts with a leading 0.
  .replace(/^0\.(?=\d+\.\d+$)/, "");

/**
 * Parses a German dictation transcript into a transparent, reviewable calculation preview.
 * Never invents prices from free speech; flags missing or ambiguous fields as open questions.
 */
export function parseCalculationDictation(
  rawTranscript: string,
  context?: {
    wageGroups?: CommercialWageGroupRecord[];
    serviceRecipes?: CommercialServiceRecipeRecord[];
  },
): ParsedCalculationDictation {
  const transcript = rawTranscript.trim();
  const openQuestions: string[] = [];

  if (!transcript) {
    return {
      transcript: "",
      projectHint: null,
      ordinalHint: null,
      ordinalAmbiguous: false,
      quantityAmbiguous: false,
      laborAmbiguous: false,
      title: "",
      quantity: null,
      unit: null,
      laborHours: null,
      matchedWageGroup: null,
      matchedRecipe: null,
      openQuestions: ["Kein Transkript vorhanden."],
      readyToAdopt: false,
    };
  }

  const projectMatch = transcript.match(/\bprojekt\s+([a-zäöüß0-9_-]{2,40})/i);
  const projectHint = projectMatch ? projectMatch[1].replace(/[.,;!?]+$/, "") : null;

  const ordinals = Array.from(transcript.matchAll(ordinalReference), match => match[1]).flatMap(reference =>
    reference.split(/\s*(?:,|\bund\b|\boder\b|\bsowie\b)\s*/i).map(value => value.replace(/\s+punkt\s+|\s*\.\s*/gi, ".")),
  );
  const ordinalHint = ordinals[0] ?? null;
  const ordinalAmbiguous = new Set(ordinals.map(ordinalKey)).size > 1;
  if (ordinalAmbiguous) openQuestions.push("Mehrere LV-Positionsnummern erkannt. Je Position ein Diktat eingeben.");
  // A number in an LV reference must not become a quantity or a total of hours.
  const measureText = transcript.replace(ordinalReference, " ");

  const laborMatches = Array.from(measureText.matchAll(
    new RegExp(`${measureNumber}\\s+(?:monteur|facharbeiter|helfer|meister|arbeits)?stunden?\\b`, "giu"),
  ));
  const laborNum = laborMatches.length === 1 ? parseSpokenNumber(laborMatches[0][1]) : null;
  const laborAmbiguous = laborMatches.length > 0 && laborNum === null;
  if (laborAmbiguous) openQuestions.push("Bitte eine eindeutige Stundenzahl größer als null angeben.");
  const laborHours = laborNum !== null ? String(laborNum) : null;

  const quantities = new Map<string, { quantity: string; unit: string }>();
  let invalidQuantity = false;
  for (const [unitRegex, canonical] of UNIT_ALIASES) {
    const qtyUnitRegex = new RegExp(`${measureNumber}\\s+${unitRegex.source}(?![\\p{L}\\p{N}])`, "giu");
    for (const match of measureText.matchAll(qtyUnitRegex)) {
      const qtyNum = parseSpokenNumber(match[1]);
      if (qtyNum !== null) {
        quantities.set(`${qtyNum}:${canonical}`, { quantity: String(qtyNum), unit: canonical });
      } else invalidQuantity = true;
    }
  }
  const quantityAmbiguous = invalidQuantity || quantities.size > 1 || /\bkomma\s+\S/i.test(measureText);
  const [{ quantity = null, unit = null } = {}] = quantities.size === 1 ? quantities.values() : [];
  if (quantityAmbiguous) openQuestions.push("Bitte eine eindeutige Menge mit Einheit in Ziffern eingeben, etwa 2,5 m.");

  if (!quantity) {
    openQuestions.push("Menge und Einheit im Entwurf prüfen oder ergänzen.");
  }
  if (!unit) {
    openQuestions.push("Einheit konnte nicht eindeutig erkannt werden.");
  }

  const lower = transcript.toLowerCase();
  const matchedWageGroup =
    (context?.wageGroups ?? []).find(
      (group) =>
        group.active &&
        (lower.includes(group.name.toLowerCase()) ||
          lower.includes(group.code.toLowerCase()) ||
          (group.category === "MONTAGE" && lower.includes("monteur")) ||
          (group.category === "MASTER" && lower.includes("meister")) ||
          (group.category === "HELPER" && lower.includes("helfer"))),
    ) ?? null;

  const matchedRecipe =
    (context?.serviceRecipes ?? []).find(
      (recipe) =>
        recipe.active &&
        (lower.includes(recipe.name.toLowerCase()) || lower.includes(recipe.code.toLowerCase())),
    ) ?? null;

  const titleParts: string[] = [];
  if (ordinalHint) titleParts.push(`OZ ${ordinalHint}`);
  if (matchedRecipe) {
    titleParts.push(matchedRecipe.name);
  } else {
    const cleanSummary = transcript.slice(0, 90).trim();
    titleParts.push(cleanSummary);
  }
  const title = titleParts.join(" · ").slice(0, 200);

  if (laborHours && !matchedWageGroup) {
    openQuestions.push("Erkannte Arbeitsstunden nutzen den Firmensatz, sofern keine Lohngruppe gewählt wird.");
  }

  const readyToAdopt = !ordinalAmbiguous && !quantityAmbiguous && !laborAmbiguous && Boolean(title && (quantity !== null || laborHours !== null));

  return {
    transcript,
    projectHint,
    ordinalHint,
    ordinalAmbiguous,
    quantityAmbiguous,
    laborAmbiguous,
    title,
    quantity,
    unit,
    laborHours,
    matchedWageGroup,
    matchedRecipe,
    openQuestions,
    readyToAdopt,
  };
}

type TenderDictationMatch = {
  item: TenderLineItem & { quantity: number; unit: string };
  quantity: string;
  sourceLabel: string;
  extractionMethod: ParsedTenderReviewResult['extractionMethod'];
};

export function matchDictationToTender(parsed: ParsedCalculationDictation, review: TenderReviewState):
  { match: TenderDictationMatch } | { message: string; blocked: boolean } | null {
  if (parsed.ordinalAmbiguous || parsed.quantityAmbiguous || parsed.laborAmbiguous || !parsed.ordinalHint) return null;
  if (review === null) return { message: "Kunden-LV importieren, um den Originaltext der Position zu übernehmen.", blocked: false };
  if (review === "loading") return { message: "Das Kunden-LV wird noch gelesen.", blocked: true };
  if (review === "error") return { message: "Das letzte Kunden-LV konnte nicht gelesen werden. Bitte erneut importieren.", blocked: true };

  const ordinal = ordinalKey(parsed.ordinalHint);
  const candidates = review.document.items.filter(item => ordinalKey(item.ordinal) === ordinal);
  if (candidates.length === 0) return { message: "Diese Positionsnummer wurde im geladenen LV nicht gefunden.", blocked: true };
  if (candidates.length > 1) return { message: "Diese Positionsnummer kommt im geladenen LV mehrfach vor. Bitte direkt im LV auswählen.", blocked: true };
  const item = candidates[0];
  if (item.pdfOcr) return { message: 'Diese Position wurde aus einem Scan gelesen. Bitte im Kunden-LV am Original prüfen und übernehmen.', blocked: true };
  if (review.requiresOcrOrManualCheck || item.type === "note" || !item.title.trim() || !item.unit ||
      item.quantity === null || !Number.isFinite(item.quantity) || item.quantity <= 0) {
    return { message: "Die LV-Position muss im Import geprüft werden. Der Diktatabgleich ist für diese Position gesperrt.", blocked: true };
  }
  if (parsed.unit && normalizeCalculationUnit(parsed.unit) !== normalizeCalculationUnit(item.unit)) {
    return { message: `Die diktierte Einheit (${parsed.unit}) weicht vom LV (${item.unit}) ab. Bitte im Diktat korrigieren.`, blocked: true };
  }
  return { match: { item: item as TenderDictationMatch['item'],
    quantity: parsed.quantity ?? String(item.quantity), sourceLabel: review.sourceLabel, extractionMethod: review.extractionMethod } };
}

export function calculationPositionFromTenderDictation(
  parsed: ParsedCalculationDictation, match: TenderDictationMatch, id: string, confirmOptional: boolean,
): CalculationAssistantPosition | null {
  const official = calculationPositionFromTenderItem(match.item, id, { confirmOptional });
  if (!official) return null;
  const dictated = calculationPositionFromDictation({ ...parsed, title: official.title, quantity: match.quantity,
    unit: official.unit, readyToAdopt: true }, id);
  if (!dictated) return null;
  const tenderOrigin = tenderPositionOrigin(match, match.item, 'dictation');
  return { ...official, quantity: dictated.quantity, laborRate: dictated.laborRate, costs: dictated.costs,
    ...(tenderOrigin ? { tenderOrigin } : {}) };
}

/**
 * Converts a reviewed dictation preview into a CalculationAssistantPosition.
 * Never sets invented prices; only transfers recognized quantity, unit, labor hours and optional wage rate.
 */
export function calculationPositionFromDictation(
  parsed: ParsedCalculationDictation,
  id: string,
): CalculationAssistantPosition | null {
  if (!parsed.readyToAdopt || !parsed.title.trim()) return null;
  const base = createCalculationAssistantPosition(id);
  const qty = parsed.quantity ?? "1";
  const unit = parsed.unit ?? (parsed.laborHours && !parsed.quantity ? "Std" : "Stk");

  let laborHoursPerUnit = "";
  if (parsed.laborHours) {
    const totalHours = Number(parsed.laborHours);
    const qtyNum = Number(qty);
    if (Number.isFinite(totalHours) && Number.isFinite(qtyNum) && qtyNum > 0) {
      laborHoursPerUnit = String(Math.round((totalHours / qtyNum) * 1000) / 1000).replace('.', ',');
    }
  }

  return {
    ...base,
    title: parsed.title,
    description: `Diktat-Vorschau: ${parsed.transcript}`.slice(0, 4000),
    quantity: qty.replace('.', ','),
    unit,
    laborRate: parsed.matchedWageGroup?.effectiveHourlyCostRate ?? parsed.matchedWageGroup?.hourlyCostRate ?? "",
    costs: {
      ...base.costs,
      laborHours: laborHoursPerUnit,
    },
  };
}
