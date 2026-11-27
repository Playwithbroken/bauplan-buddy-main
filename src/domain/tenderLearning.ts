import type { TenderCalculationRecipe } from "@/domain/tenderCalculation";
import {
  calculateTenderLineItem,
  normalizeTenderCalculationRecipe,
} from "@/domain/tenderCalculation";
import type { TenderLineItem, TenderLineItemType } from "@/domain/tenderLv";
import { assessTenderTechnicalMatch, normalizeCalculationUnit, type TenderTechnicalMatch } from "./tenderTechnicalMatch";

export type TenderExperienceOrigin = "calculation" | "company-archive" | "central-quote";

export interface TenderExperienceRecord {
  id: string;
  kind: "experience" | "template";
  origin: TenderExperienceOrigin;
  templateName?: string;
  trade?: string;
  sourceProjectId?: string;
  sourceProjectName?: string;
  sourceCustomerName?: string;
  comparisonTitle?: string;
  lineItem: Pick<
    TenderLineItem,
    "ordinal" | "title" | "description" | "unit" | "type"
  > & { quantity?: number | null };
  recipe: TenderCalculationRecipe;
  acceptedAt: string;
}

export interface TenderPriceSuggestion {
  source: "experience" | "template";
  sourceRecordId: string;
  origin: TenderExperienceOrigin;
  templateName?: string;
  trade?: string;
  sourceProjectName?: string;
  sourceCustomerName?: string;
  sourceQuantity?: number;
  technicalMatch?: TenderTechnicalMatch;
  confidence: "high" | "medium" | "low";
  score: number;
  sourceAcceptedAt: string;
  priceAgeDays: number;
  freshness: "current" | "aging" | "stale" | "unknown";
  suggestedUnitPrice: number;
  comparisonMedianUnitPrice?: number;
  priceDeviationPercent?: number;
  comparisonSourceCount: number;
  priceAssessment: "insufficient-data" | "within-range" | "outlier";
  reason: string;
  recipe: TenderCalculationRecipe;
}

export interface TenderSuggestionAdoption {
  lineItemOrdinal: string;
  sourceRecordId: string;
  origin: TenderExperienceOrigin;
  sourceProjectName?: string;
  sourceCustomerName?: string;
  sourceAcceptedAt: string;
  suggestedUnitPrice: number;
  appliedAt: string;
}

export interface TenderBulkTemplateApplication {
  recipes: TenderCalculationRecipe[];
  skipped: Array<{
    ordinal: string;
    reason: "note" | "unit" | "type";
  }>;
}

const STOP_WORDS = new Set([
  "alle",
  "auch",
  "aus",
  "bei",
  "das",
  "den",
  "der",
  "die",
  "ein",
  "eine",
  "einer",
  "eines",
  "fuer",
  "mit",
  "nach",
  "oder",
  "und",
  "von",
  "zur",
  "zum",
]);

const SCORING_STOP_WORDS = new Set([
  ...STOP_WORDS,
  "einschl",
  "einschliesslich",
  "herstellen",
  "liefern",
  "montieren",
  "vorhanden",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeOptionalString(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function normalizeLineItemType(value: unknown): TenderLineItemType {
  return value === "optional" || value === "note" ? value : "normal";
}

function normalizeRecordKind(value: unknown): TenderExperienceRecord["kind"] {
  return value === "template" ? "template" : "experience";
}

function normalizeExperienceOrigin(
  value: unknown,
  id = "",
): TenderExperienceOrigin {
  if (value === "central-quote") return "central-quote";
  return value === "company-archive" || id.startsWith("archive-experience-")
    ? "company-archive"
    : "calculation";
}

function normalizeSearchText(value: string) {
  return value
    .toLocaleLowerCase("de-DE")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function unique(values: string[]) {
  return Array.from(new Set(values));
}

export function buildTenderSearchTokens(
  item: Pick<TenderLineItem, "title" | "description" | "unit" | "type">,
) {
  const text = normalizeSearchText(
    [item.title, item.description, item.unit, item.type].filter(Boolean).join(" "),
  );

  return unique(
    text
      .split(/\s+/)
      .map((token) => token.trim())
      .filter((token) => token.length >= 3)
      .filter((token) => !STOP_WORDS.has(token)),
  );
}

export function normalizeTenderExperienceRecord(
  value: unknown,
): TenderExperienceRecord | null {
  if (!isRecord(value)) return null;

  const id = normalizeOptionalString(value.id);
  const acceptedAt = normalizeOptionalString(value.acceptedAt);
  if (
    !id ||
    !acceptedAt ||
    !Number.isFinite(Date.parse(acceptedAt)) ||
    !isRecord(value.lineItem) ||
    !isRecord(value.recipe)
  ) {
    return null;
  }

  const title = normalizeOptionalString(value.lineItem.title);
  const ordinal = normalizeOptionalString(value.lineItem.ordinal);
  if (!title || !ordinal) return null;
  const origin = normalizeExperienceOrigin(value.origin, id);
  const comparisonTitle = origin === 'central-quote' ? normalizeOptionalString(value.comparisonTitle) : undefined;

  const recipe = normalizeTenderCalculationRecipe({
    ...value.recipe,
    lineItemOrdinal:
      normalizeOptionalString(value.recipe.lineItemOrdinal) ?? ordinal,
  });
  const sourcePrice = value.recipe.explicitUnitPrice;
  if (origin === 'central-quote' && typeof sourcePrice === 'number' && sourcePrice > 0 && sourcePrice <= 1000000 &&
    Number(sourcePrice.toFixed(4)) === sourcePrice) recipe.explicitUnitPrice = sourcePrice;

  return {
    id,
    kind: normalizeRecordKind(value.kind),
    origin,
    ...(comparisonTitle ? { comparisonTitle } : {}),
    templateName: normalizeOptionalString(value.templateName),
    trade: normalizeOptionalString(value.trade),
    sourceProjectId: normalizeOptionalString(value.sourceProjectId),
    sourceProjectName: normalizeOptionalString(value.sourceProjectName),
    sourceCustomerName: normalizeOptionalString(value.sourceCustomerName),
    lineItem: {
      ordinal,
      title,
      description: normalizeOptionalString(value.lineItem.description) ?? "",
      unit: normalizeOptionalString(value.lineItem.unit) ?? null,
      type: normalizeLineItemType(value.lineItem.type),
      ...(typeof value.lineItem.quantity === "number" && Number.isFinite(value.lineItem.quantity) && value.lineItem.quantity > 0
        ? { quantity: value.lineItem.quantity } : {}),
    },
    recipe,
    acceptedAt,
  };
}

export function createTenderExperienceRecord(input: {
  id: string;
  kind?: TenderExperienceRecord["kind"];
  origin?: TenderExperienceOrigin;
  templateName?: string;
  trade?: string;
  sourceProjectId?: string;
  sourceProjectName?: string;
  sourceCustomerName?: string;
  lineItem: Pick<
    TenderLineItem,
    "ordinal" | "title" | "description" | "unit" | "type"
  > & { quantity?: number | null };
  recipe: Partial<TenderCalculationRecipe>;
  acceptedAt: string;
}): TenderExperienceRecord {
  return {
    id: input.id.trim(),
    kind: input.kind ?? "experience",
    origin: normalizeExperienceOrigin(input.origin, input.id.trim()),
    templateName: input.templateName?.trim() || undefined,
    trade: input.trade?.trim() || undefined,
    sourceProjectId: input.sourceProjectId?.trim() || undefined,
    sourceProjectName: input.sourceProjectName?.trim() || undefined,
    sourceCustomerName: input.sourceCustomerName?.trim() || undefined,
    lineItem: {
      ordinal: input.lineItem.ordinal,
      title: input.lineItem.title,
      description: input.lineItem.description,
      unit: input.lineItem.unit,
      type: input.lineItem.type,
      ...(typeof input.lineItem.quantity === "number" && Number.isFinite(input.lineItem.quantity) && input.lineItem.quantity > 0
        ? { quantity: input.lineItem.quantity } : {}),
    },
    recipe: normalizeTenderCalculationRecipe({
      ...input.recipe,
      lineItemOrdinal: input.lineItem.ordinal,
    }),
    acceptedAt: input.acceptedAt,
  };
}

export function createTenderSuggestionAdoption(
  lineItemOrdinal: string,
  suggestion: TenderPriceSuggestion,
  appliedAt = new Date().toISOString(),
): TenderSuggestionAdoption {
  return {
    lineItemOrdinal: lineItemOrdinal.trim(),
    sourceRecordId: suggestion.sourceRecordId,
    origin: suggestion.origin,
    sourceProjectName: suggestion.sourceProjectName,
    sourceCustomerName: suggestion.sourceCustomerName,
    sourceAcceptedAt: suggestion.sourceAcceptedAt,
    suggestedUnitPrice: suggestion.suggestedUnitPrice,
    appliedAt,
  };
}

export function normalizeTenderSuggestionAdoptions(
  value: unknown,
): TenderSuggestionAdoption[] {
  if (!Array.isArray(value) || value.length > 1000) return [];
  const normalized = value.flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const lineItemOrdinal = normalizeOptionalString(entry.lineItemOrdinal);
    const sourceRecordId = normalizeOptionalString(entry.sourceRecordId);
    const sourceAcceptedAt = normalizeOptionalString(entry.sourceAcceptedAt);
    const appliedAt = normalizeOptionalString(entry.appliedAt);
    const suggestedUnitPrice =
      typeof entry.suggestedUnitPrice === "number" &&
      Number.isFinite(entry.suggestedUnitPrice) &&
      entry.suggestedUnitPrice > 0
        ? Math.round(entry.suggestedUnitPrice * 100) / 100
        : null;
    if (
      !lineItemOrdinal ||
      !sourceRecordId ||
      !sourceAcceptedAt ||
      !appliedAt ||
      !Number.isFinite(Date.parse(sourceAcceptedAt)) ||
      !Number.isFinite(Date.parse(appliedAt)) ||
      suggestedUnitPrice === null
    ) {
      return [];
    }
    return [
      {
        lineItemOrdinal,
        sourceRecordId,
        origin: normalizeExperienceOrigin(entry.origin, sourceRecordId),
        sourceProjectName: normalizeOptionalString(entry.sourceProjectName),
        sourceCustomerName: normalizeOptionalString(entry.sourceCustomerName),
        sourceAcceptedAt,
        suggestedUnitPrice,
        appliedAt,
      } satisfies TenderSuggestionAdoption,
    ];
  });
  return Array.from(
    new Map(normalized.map((entry) => [entry.lineItemOrdinal, entry])).values(),
  );
}

export function listTenderRecipeTemplates(records: unknown[]) {
  return records
    .map(normalizeTenderExperienceRecord)
    .filter(
      (record): record is TenderExperienceRecord =>
        record !== null && record.kind === "template",
    )
    .sort(compareAcceptedAtDescending);
}

export function reconcileCompanyArchiveExperienceRecords(
  records: TenderExperienceRecord[],
  activeExperienceIds: string[],
) {
  const activeIds = new Set(activeExperienceIds);
  return records.filter(
    (record) =>
      !record.id.startsWith("archive-experience-") || activeIds.has(record.id),
  );
}

export function buildBulkTenderTemplateApplication(
  items: TenderLineItem[],
  selectedOrdinals: string[],
  value: unknown,
): TenderBulkTemplateApplication | null {
  const template = normalizeTenderExperienceRecord(value);
  if (!template || template.kind !== "template") return null;

  const selected = new Set(selectedOrdinals.map((ordinal) => ordinal.trim()));
  const templateUnit = template.lineItem.unit?.trim().toLocaleLowerCase("de-DE") ?? "";
  const recipes: TenderCalculationRecipe[] = [];
  const skipped: TenderBulkTemplateApplication["skipped"] = [];

  for (const item of items) {
    if (!selected.has(item.ordinal)) continue;
    if (item.type === "note") {
      skipped.push({ ordinal: item.ordinal, reason: "note" });
      continue;
    }
    if (item.type !== template.lineItem.type) {
      skipped.push({ ordinal: item.ordinal, reason: "type" });
      continue;
    }

    const itemUnit = item.unit?.trim().toLocaleLowerCase("de-DE") ?? "";
    if (itemUnit !== templateUnit) {
      skipped.push({ ordinal: item.ordinal, reason: "unit" });
      continue;
    }

    recipes.push(
      normalizeTenderCalculationRecipe({
        ...template.recipe,
        lineItemOrdinal: item.ordinal,
      }),
    );
  }

  return { recipes, skipped };
}

export function updateTenderRecipeTemplate(
  value: unknown,
  updates: {
    templateName: string;
    trade?: string;
    recipe: Partial<TenderCalculationRecipe>;
    updatedAt: string;
  },
) {
  const current = normalizeTenderExperienceRecord(value);
  if (!current || current.kind !== "template") return null;

  const templateName = updates.templateName.trim();
  if (!templateName) return null;

  return createTenderExperienceRecord({
    id: current.id,
    kind: "template",
    templateName,
    trade: updates.trade,
    sourceProjectId: current.sourceProjectId,
    sourceProjectName: current.sourceProjectName,
    sourceCustomerName: current.sourceCustomerName,
    lineItem: current.lineItem,
    recipe: updates.recipe,
    acceptedAt: updates.updatedAt,
  });
}

export function getTenderRecipeTemplateId(
  item: Pick<TenderLineItem, "title" | "description" | "unit" | "type">,
) {
  const unit = item.unit?.trim().toLocaleLowerCase("de-DE") || "ohne-einheit";
  const tokens = buildTenderSearchTokens(item)
    .filter((token) => token !== unit && token !== item.type)
    .slice(0, 8);
  const key = [...tokens, unit, item.type]
    .join("-")
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 96);
  return `template-${key || "kalkulation"}`;
}

export function scoreTenderExperience(
  target: TenderLineItem,
  record: TenderExperienceRecord,
) {
  const source = record.comparisonTitle ? { ...record.lineItem, title: record.comparisonTitle } : record.lineItem;
  if (assessTenderTechnicalMatch(target, source).kind === "conflict") return 0;
  const targetUnit = normalizeCalculationUnit(target.unit);
  const sourceUnit = normalizeCalculationUnit(record.lineItem.unit);
  if (
    !targetUnit ||
    targetUnit !== sourceUnit ||
    target.type !== record.lineItem.type ||
    target.type === "note"
  ) {
    return 0;
  }

  const targetTokens = buildTenderSearchTokens(target).filter(
    (token) =>
      token !== targetUnit &&
      token !== target.type &&
      !SCORING_STOP_WORDS.has(token),
  );
  const sourceTokens = buildTenderSearchTokens(source).filter(
    (token) =>
      token !== sourceUnit &&
      token !== record.lineItem.type &&
      !SCORING_STOP_WORDS.has(token),
  );

  if (!targetTokens.length || !sourceTokens.length) return 0;

  const sourceTokenSet = new Set(sourceTokens);
  const overlapCount = targetTokens.filter((token) => sourceTokenSet.has(token)).length;
  if (!overlapCount) return 0;
  const overlapScore = Math.round(
    (overlapCount / Math.max(targetTokens.length, sourceTokens.length)) * 70,
  );

  return Math.min(100, overlapScore + 30);
}

function confidenceForScore(
  score: number,
  freshness: TenderPriceSuggestion["freshness"],
): TenderPriceSuggestion["confidence"] {
  if (freshness === "stale" || freshness === "unknown") return "low";
  if (freshness === "aging") return score >= 55 ? "medium" : "low";
  if (score >= 80) return "high";
  if (score >= 55) return "medium";
  return "low";
}

function getPriceFreshness(acceptedAt: string, asOf: Date) {
  const millisecondsPerDay = 24 * 60 * 60 * 1000;
  const priceAgeDays = Math.max(
    0,
    Math.floor((asOf.getTime() - Date.parse(acceptedAt)) / millisecondsPerDay),
  );
  const freshness: TenderPriceSuggestion["freshness"] =
    priceAgeDays <= 180
      ? "current"
      : priceAgeDays <= 365
        ? "aging"
        : "stale";
  return { priceAgeDays, freshness };
}

function compareAcceptedAtDescending(
  left: TenderExperienceRecord,
  right: TenderExperienceRecord,
) {
  return Date.parse(right.acceptedAt) - Date.parse(left.acceptedAt);
}

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function suggestTenderCalculationRecipes(
  target: TenderLineItem,
  records: unknown[],
  limit = 3,
  asOf = new Date(),
): TenderPriceSuggestion[] {
  const effectiveAsOf = Number.isFinite(asOf.getTime()) ? asOf : new Date();
  const uniqueRecords = new Map<string, TenderExperienceRecord>();
  for (const value of records) {
    const record = normalizeTenderExperienceRecord(value);
    if (record && Date.parse(record.acceptedAt) <= effectiveAsOf.getTime() && !uniqueRecords.has(record.id)) uniqueRecords.set(record.id, record);
  }
  const matchingRecords = Array.from(uniqueRecords.values())
    .map((record) => ({ record, score: scoreTenderExperience(target, record) }))
    .filter(({ score }) => score >= 30)
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      return compareAcceptedAtDescending(left.record, right.record);
    });
  const baseSuggestions = matchingRecords.map(({ record, score }) => {
      const { priceAgeDays, freshness: dateFreshness } = getPriceFreshness(
        record.acceptedAt,
        effectiveAsOf,
      );
      // Archive approval happened at import/review time. It is not evidence
      // that the original historical selling price was recorded that day.
      const freshness: TenderPriceSuggestion["freshness"] = record.origin === "company-archive" ? "unknown" : dateFreshness;
      const recipe = normalizeTenderCalculationRecipe({
        ...record.recipe,
        lineItemOrdinal: target.ordinal,
      });
      const historicalSalesPrice = record.origin === 'central-quote' ? record.recipe.explicitUnitPrice : 0;
      if (historicalSalesPrice > 0) recipe.explicitUnitPrice = historicalSalesPrice;
      return {
        source: record.kind,
        sourceRecordId: record.id,
        origin: record.origin,
        templateName: record.templateName,
        trade: record.trade,
        sourceProjectName: record.sourceProjectName,
        sourceCustomerName: record.sourceCustomerName,
        sourceQuantity: record.lineItem.quantity ?? undefined,
        technicalMatch: assessTenderTechnicalMatch(target, record.comparisonTitle ? { ...record.lineItem, title: record.comparisonTitle } : record.lineItem),
        comparisonKey: record.sourceProjectId ?? record.sourceProjectName ?? record.id,
        confidence: confidenceForScore(score, freshness),
        score,
        sourceAcceptedAt: record.acceptedAt,
        priceAgeDays,
        freshness,
        suggestedUnitPrice: historicalSalesPrice > 0 ? historicalSalesPrice : calculateTenderLineItem(target, recipe).unitPrice,
        reason: `Aehnliche Position aus ${record.sourceProjectName ?? "lokalen Erfahrungswerten"}: ${record.lineItem.title}. ${freshness === "unknown" ? `Originalpreisdatum unbekannt; fachliche Freigabe vor ${priceAgeDays} Tagen.` : `Preisstand ${priceAgeDays} Tage alt.`}`,
        recipe,
      };
    });
  const priceByProject = new Map<string, number>();
  for (const suggestion of baseSuggestions) {
    if (suggestion.technicalMatch.kind !== "exact" || suggestion.freshness !== "current" || suggestion.suggestedUnitPrice <= 0) continue;
    if (suggestion.sourceQuantity === undefined || suggestion.sourceQuantity !== target.quantity) continue;
    if (!priceByProject.has(suggestion.comparisonKey)) priceByProject.set(suggestion.comparisonKey, suggestion.suggestedUnitPrice);
  }
  const comparablePrices = Array.from(priceByProject.values());
  const comparisonMedianUnitPrice = median(comparablePrices);
  const comparisonSourceCount = comparablePrices.length;

  return baseSuggestions
    .map((suggestion): TenderPriceSuggestion => {
      const { comparisonKey: _comparisonKey, ...publicSuggestion } = suggestion;
      const priceDeviationPercent =
        comparisonSourceCount >= 3 && comparisonMedianUnitPrice
          ? Math.round(
              (Math.abs(
                suggestion.suggestedUnitPrice - comparisonMedianUnitPrice,
              ) /
                comparisonMedianUnitPrice) *
                1000,
            ) / 10
          : undefined;
      const priceAssessment =
        priceDeviationPercent === undefined || suggestion.technicalMatch.kind !== "exact"
          ? "insufficient-data"
          : priceDeviationPercent > 35
            ? "outlier"
            : "within-range";
      return {
        ...publicSuggestion,
        confidence:
          priceAssessment === "outlier" ? "low" : suggestion.technicalMatch.kind !== "exact" && suggestion.confidence === "high" ? "medium" : suggestion.confidence,
        comparisonMedianUnitPrice:
          comparisonSourceCount >= 3
            ? (comparisonMedianUnitPrice ?? undefined)
            : undefined,
        priceDeviationPercent,
        comparisonSourceCount,
        priceAssessment,
        reason:
          priceAssessment === "outlier"
            ? `${suggestion.reason} Preisabweichung ${priceDeviationPercent} Prozent zum Median.`
            : suggestion.reason,
      };
    })
    .slice(0, Math.max(0, limit));
}
