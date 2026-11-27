import { calculateTenderSummary, normalizeTenderCalculationRecipe, type TenderCalculationRecipe } from "./tenderCalculation";
import type { TenderLineItem } from "./tenderLv";
import type { TenderPriceSuggestion } from "./tenderLearning";
import type { CalculationProfile } from "./calculationProfile";

export interface TenderAutomaticCalculationRow {
  ordinal: string;
  status: "ready" | "review" | "preserved" | "excluded";
  reasons: string[];
  suggestion?: TenderPriceSuggestion;
}

export interface TenderAutomaticCalculationPlan {
  rows: TenderAutomaticCalculationRow[];
  recipes: TenderCalculationRecipe[];
  adoptions: Array<{ ordinal: string; suggestion: TenderPriceSuggestion }>;
  readyCount: number;
  reviewCount: number;
  preservedCount: number;
  netTotal: number;
}

export function hasTenderRecipeInput(value: Partial<TenderCalculationRecipe>) {
  return Object.entries(value).some(([key, entry]) => key !== "lineItemOrdinal" && typeof entry === "number" && entry !== 0);
}

function reviewReasons(item: TenderLineItem, suggestion: TenderPriceSuggestion, asOf: Date, currentProfile?: CalculationProfile) {
  const reasons: string[] = [];
  if (item.confidence !== "high" || item.warnings.length) reasons.push("Erkannte Position zuerst fachlich prüfen.");
  if (!Number.isFinite(item.quantity) || !(item.quantity > 0)) reasons.push("Gültige Menge fehlt.");
  if (suggestion.technicalMatch?.kind !== "exact" || suggestion.confidence !== "high") reasons.push("Leistungsumfang stimmt nicht ausreichend sicher überein.");
  const age = (asOf.getTime() - Date.parse(suggestion.sourceAcceptedAt)) / 86400000;
  if (!Number.isFinite(age) || age < 0 || age > 180 || suggestion.freshness !== "current") reasons.push("Preisstand aktualisieren.");
  if (suggestion.sourceQuantity !== item.quantity) reasons.push("Referenzmenge fehlt oder weicht ab: Rüstkosten, Transport und Mengenstaffeln prüfen.");
  if (suggestion.priceAssessment === "outlier") reasons.push("Preisausreißer fachlich prüfen.");
  if (suggestion.comparisonSourceCount < 3 || suggestion.priceAssessment === "insufficient-data") reasons.push("Weniger als drei vergleichbare, aktuelle Projektquellen.");
  const recipe = normalizeTenderCalculationRecipe(suggestion.recipe);
  if (currentProfile && Object.entries(currentProfile).some(([key, value]) => value > 0 && value !== recipe[key])) {
    reasons.push("Aktuelle Firmenwerte weichen ab: Lohnsatz und Zuschläge neu rechnen.");
  }
  if (recipe.explicitUnitPrice > 0) reasons.push("Historischer Verkaufspreis ist keine vollständige Kostenkalkulation.");
  if (recipe.materialCost + recipe.laborHours * recipe.laborRate + recipe.equipmentCost + recipe.subcontractorCost <= 0) reasons.push("Belegte Kostenbasis fehlt.");
  if (recipe.laborHours > 0 && recipe.laborRate <= 0) reasons.push("Lohnsatz fehlt.");
  return reasons;
}

// Prepares a draft only. It never approves, sends, learns from, or overwrites
// an offer. Existing input takes precedence, including partial cost input.
export function buildTenderAutomaticCalculationPlan(
  items: TenderLineItem[],
  suggestionsByOrdinal: Record<string, TenderPriceSuggestion[]>,
  existingRecipes: Partial<TenderCalculationRecipe>[] = [],
  asOf = new Date(),
  currentProfile?: CalculationProfile,
): TenderAutomaticCalculationPlan {
  const existing = new Map(existingRecipes.filter(hasTenderRecipeInput).map(recipe => [recipe.lineItemOrdinal, recipe]));
  const recipes: TenderCalculationRecipe[] = [];
  const adoptions: TenderAutomaticCalculationPlan["adoptions"] = [];
  const rows = items.map((item): TenderAutomaticCalculationRow => {
    if (item.type !== "normal") return { ordinal: item.ordinal, status: "excluded", reasons: ["Hinweise und Bedarfspositionen bleiben separat."] };
    if (existing.has(item.ordinal)) return { ordinal: item.ordinal, status: "preserved", reasons: ["Vorhandener Ansatz bleibt unverändert."] };
    const candidates = suggestionsByOrdinal[item.ordinal] ?? [];
    const ready = candidates.find(suggestion => !reviewReasons(item, suggestion, asOf, currentProfile).length);
    if (ready) {
      recipes.push(normalizeTenderCalculationRecipe({ ...ready.recipe, lineItemOrdinal: item.ordinal }));
      adoptions.push({ ordinal: item.ordinal, suggestion: ready });
      return { ordinal: item.ordinal, status: "ready", reasons: [], suggestion: ready };
    }
    return {
      ordinal: item.ordinal, status: "review", suggestion: candidates[0],
      reasons: candidates[0] ? reviewReasons(item, candidates[0], asOf, currentProfile) : ["Kein passender Erfahrungswert: Kostenansatz erfassen."],
    };
  });
  return {
    rows, recipes, adoptions,
    readyCount: rows.filter(row => row.status === "ready").length,
    reviewCount: rows.filter(row => row.status === "review").length,
    preservedCount: rows.filter(row => row.status === "preserved").length,
    netTotal: calculateTenderSummary(items, [...existing.values(), ...recipes]).netTotal,
  };
}

export function parseCalculationInputNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(trimmed)
    ? trimmed.replace(/\./g, "").replace(",", ".") : trimmed.replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(normalized)) return null;
  const result = Number(normalized);
  return Number.isFinite(result) ? result : null;
}
