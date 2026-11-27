import type { TenderCalculationRecipe } from "@/domain/tenderCalculation";
import {
  calculateTenderSummary,
  normalizeTenderCalculationRecipe,
} from "@/domain/tenderCalculation";
import type { TenderPriceSuggestion } from "@/domain/tenderLearning";
import { suggestTenderCalculationRecipes } from "@/domain/tenderLearning";
import type {
  TenderLineItem,
  TenderLineItemType,
  TenderParseResult,
} from "@/domain/tenderLv";
import { parseTenderLvText } from "@/domain/tenderLv";
import type { TenderQuoteDraft } from "@/domain/tenderQuoteDraft";
import { createTenderQuoteDraft } from "@/domain/tenderQuoteDraft";
import { buildTenderAutomaticCalculationPlan, hasTenderRecipeInput } from "./tenderAutomaticCalculation";

export interface TenderImportSessionOptions {
  sourceText: string;
  recipes?: Partial<TenderCalculationRecipe>[];
  lineItemCorrections?: Record<string, TenderLineItemCorrection>;
  experienceRecords?: unknown[];
  applySuggestedRecipes?: boolean;
  includeOptionalPositions?: boolean;
  suggestionLimitPerItem?: number;
}

export interface TenderImportSession {
  parseResult: TenderParseResult;
  suggestionsByOrdinal: Record<string, TenderPriceSuggestion[]>;
  appliedRecipes: TenderCalculationRecipe[];
  quoteDraft: TenderQuoteDraft;
  warnings: string[];
  needsReview: boolean;
  correctedOrdinals: string[];
}

export interface TenderLineItemCorrection {
  title?: string;
  quantity?: number | null;
  unit?: string | null;
  type?: TenderLineItemType;
}

function applyLineItemCorrection(
  item: TenderLineItem,
  correction: TenderLineItemCorrection | undefined,
) {
  if (!correction) return item;

  const title = correction.title === undefined ? item.title : correction.title.trim();
  const quantity =
    correction.quantity === undefined
      ? item.quantity
      : typeof correction.quantity === "number" &&
          Number.isFinite(correction.quantity) &&
          correction.quantity >= 0
        ? Math.round(correction.quantity * 1000) / 1000
        : null;
  const unit =
    correction.unit === undefined
      ? item.unit
      : correction.unit?.trim().toLocaleLowerCase("de-DE") || null;
  const type = ["normal", "optional", "note"].includes(correction.type ?? "")
    ? correction.type!
    : item.type;
  const warnings = item.warnings.filter(
    (warning) =>
      warning !== "Menge wurde nicht sicher erkannt." &&
      warning !== "Kurztext wurde nicht sicher erkannt.",
  );
  if (quantity === null && type !== "note") {
    warnings.push("Menge wurde nicht sicher erkannt.");
  }
  if (!title) {
    warnings.push("Kurztext wurde nicht sicher erkannt.");
  }

  return {
    ...item,
    title,
    quantity,
    unit,
    type,
    warnings,
    confidence:
      warnings.length === 0 ? "high" : quantity === null ? "low" : "medium",
  } satisfies TenderLineItem;
}

function applyLineItemCorrections(
  parseResult: TenderParseResult,
  corrections: Record<string, TenderLineItemCorrection>,
): TenderParseResult {
  return {
    ...parseResult,
    document: {
      ...parseResult.document,
      items: parseResult.document.items.map((item) =>
        applyLineItemCorrection(item, corrections[item.ordinal]),
      ),
    },
  };
}

function getRecipeKey(recipe: Partial<TenderCalculationRecipe>) {
  return typeof recipe.lineItemOrdinal === "string"
    ? recipe.lineItemOrdinal.trim()
    : "";
}

function collectExplicitRecipes(recipes: Partial<TenderCalculationRecipe>[]) {
  return new Map(
    recipes
      .map(normalizeTenderCalculationRecipe)
      .filter((recipe) => recipe.lineItemOrdinal)
      .map((recipe) => [recipe.lineItemOrdinal, recipe]),
  );
}

export function buildTenderImportSession(
  options: TenderImportSessionOptions,
): TenderImportSession {
  const rawParseResult = parseTenderLvText(options.sourceText);
  const corrections = options.lineItemCorrections ?? {};
  const parseResult = applyLineItemCorrections(rawParseResult, corrections);
  const correctedItemByOrdinal = new Map(
    parseResult.document.items.map((item) => [item.ordinal, item]),
  );
  const correctedOrdinals = rawParseResult.document.items.flatMap((item) => {
    const corrected = correctedItemByOrdinal.get(item.ordinal);
    if (!corrections[item.ordinal] || !corrected) return [];
    return corrected.title !== item.title ||
      corrected.quantity !== item.quantity ||
      corrected.unit !== item.unit ||
      corrected.type !== item.type
      ? [item.ordinal]
      : [];
  });
  const explicitRecipes = collectExplicitRecipes(options.recipes ?? []);
  const suggestionsByOrdinal: Record<string, TenderPriceSuggestion[]> = {};

  const appliedRecipes = parseResult.document.items.flatMap((item) => {
    const explicitRecipe = explicitRecipes.get(item.ordinal);
    const suggestions = suggestTenderCalculationRecipes(
      item,
      options.experienceRecords ?? [],
      options.suggestionLimitPerItem ?? 3,
    );
    if (suggestions.length) {
      suggestionsByOrdinal[item.ordinal] = suggestions;
    }

    if (explicitRecipe && hasTenderRecipeInput(explicitRecipe)) {
      return [explicitRecipe];
    }

    return [];
  });

  const automaticPlan = options.applySuggestedRecipes
    ? buildTenderAutomaticCalculationPlan(parseResult.document.items, suggestionsByOrdinal, appliedRecipes)
    : null;
  if (automaticPlan) appliedRecipes.push(...automaticPlan.recipes);

  const summary = calculateTenderSummary(parseResult.document.items, appliedRecipes);
  const quoteDraft = createTenderQuoteDraft(parseResult.document, summary, {
    includeOptional: options.includeOptionalPositions,
  });
  const missingRecipeWarnings = parseResult.document.items
    .filter((item) => item.type !== "note")
    .filter((item) => !appliedRecipes.some((recipe) => recipe.lineItemOrdinal === item.ordinal))
    .map((item) => `${item.ordinal}: Kalkulationsansatz fehlt.`);
  const suggestionReviewWarnings =
    options.applySuggestedRecipes || !Object.keys(suggestionsByOrdinal).length
      ? []
      : ["Erfahrungswerte wurden gefunden, aber noch nicht automatisch angewendet."];
  const warnings = [
    ...parseResult.warnings,
    ...summary.warnings,
    ...missingRecipeWarnings,
    ...suggestionReviewWarnings,
    ...(automaticPlan?.readyCount ? ["Automatisch vorbereitete Ansätze müssen vor der Angebotsfreigabe geprüft werden."] : []),
    ...(automaticPlan?.rows.filter(row => row.status === "review").map(row => `${row.ordinal}: ${row.reasons.join(" ")}`) ?? []),
  ];

  return {
    parseResult,
    suggestionsByOrdinal,
    appliedRecipes,
    quoteDraft,
    warnings,
    needsReview: warnings.length > 0,
    correctedOrdinals,
  };
}

export function getExplicitTenderRecipeOrdinals(
  recipes: Partial<TenderCalculationRecipe>[],
) {
  return recipes.map(getRecipeKey).filter(Boolean);
}
