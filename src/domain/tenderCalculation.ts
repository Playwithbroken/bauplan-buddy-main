import type { TenderLineItem } from "@/domain/tenderLv";

export interface TenderCalculationRecipe {
  lineItemOrdinal: string;
  materialCost: number;
  laborHours: number;
  laborRate: number;
  equipmentCost: number;
  subcontractorCost: number;
  overheadPercent: number;
  riskPercent: number;
  marginPercent: number;
  explicitUnitPrice: number;
}

export interface TenderCalculationResult {
  lineItemOrdinal: string;
  quantity: number;
  unit: string | null;
  directCost: number;
  overheadAmount: number;
  riskAmount: number;
  marginAmount: number;
  explicitPriceApplied: boolean;
  unitPrice: number;
  totalPrice: number;
  warnings: string[];
}

export interface TenderCalculationSummary {
  items: TenderCalculationResult[];
  netTotal: number;
  optionalTotal: number;
  warnings: string[];
}

export interface TenderCalculationSnapshotItem {
  lineItemOrdinal: string;
  title: string;
  quantity: number;
  unit: string | null;
  recipe: TenderCalculationRecipe;
  result: TenderCalculationResult;
}

export interface TenderCalculationSnapshot {
  capturedAt: string;
  expectedPositionCount?: number;
  items: TenderCalculationSnapshotItem[];
  directCostTotal: number;
  plannedCostTotal: number;
  salesTotal: number;
  contributionMargin: number | null;
  contributionMarginPercent: number | null;
  costBasisComplete: boolean;
}

const MAX_PERCENT = 500;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function roundMoney(value: number) {
  return Math.round(value * 100) / 100;
}

function safeNumber(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function clampNonNegative(value: unknown) {
  return Math.max(0, safeNumber(value));
}

function clampPercent(value: unknown) {
  return Math.min(MAX_PERCENT, clampNonNegative(value));
}

export function normalizeTenderCalculationRecipe(
  value: Partial<TenderCalculationRecipe>,
): TenderCalculationRecipe {
  return {
    lineItemOrdinal:
      typeof value.lineItemOrdinal === "string" ? value.lineItemOrdinal.trim() : "",
    materialCost: roundMoney(clampNonNegative(value.materialCost)),
    laborHours: Math.round(clampNonNegative(value.laborHours) * 1000) / 1000,
    laborRate: roundMoney(clampNonNegative(value.laborRate)),
    equipmentCost: roundMoney(clampNonNegative(value.equipmentCost)),
    subcontractorCost: roundMoney(clampNonNegative(value.subcontractorCost)),
    overheadPercent: roundMoney(clampPercent(value.overheadPercent)),
    riskPercent: roundMoney(clampPercent(value.riskPercent)),
    marginPercent: roundMoney(clampPercent(value.marginPercent)),
    explicitUnitPrice: roundMoney(clampNonNegative(value.explicitUnitPrice)),
  };
}

export function calculateTenderLineItem(
  item: TenderLineItem,
  recipe: Partial<TenderCalculationRecipe>,
): TenderCalculationResult {
  const normalized = normalizeTenderCalculationRecipe({
    ...recipe,
    lineItemOrdinal: recipe.lineItemOrdinal || item.ordinal,
  });
  const warnings = [...item.warnings];
  const quantity =
    typeof item.quantity === "number" && Number.isFinite(item.quantity)
      ? item.quantity
      : 0;

  if (quantity <= 0) {
    warnings.push("Menge fehlt oder ist 0.");
  }
  if (item.type === "optional") {
    warnings.push("Bedarfsposition wird nicht in die Hauptsumme gerechnet.");
  }

  const laborCost = normalized.laborHours * normalized.laborRate;
  const directCost = roundMoney(
    normalized.materialCost +
      laborCost +
      normalized.equipmentCost +
      normalized.subcontractorCost,
  );
  if (directCost <= 0 && normalized.explicitUnitPrice <= 0) {
    warnings.push("Kein Kalkulationsansatz erfasst.");
  }

  const overheadAmount = roundMoney(directCost * (normalized.overheadPercent / 100));
  const riskBase = directCost + overheadAmount;
  const riskAmount = roundMoney(riskBase * (normalized.riskPercent / 100));
  const marginBase = riskBase + riskAmount;
  const marginAmount = roundMoney(marginBase * (normalized.marginPercent / 100));
  const calculatedUnitPrice = roundMoney(
    directCost + overheadAmount + riskAmount + marginAmount,
  );
  const explicitPriceApplied = normalized.explicitUnitPrice > 0;
  const unitPrice = explicitPriceApplied
    ? normalized.explicitUnitPrice
    : calculatedUnitPrice;
  const totalPrice = roundMoney(unitPrice * quantity);

  return {
    lineItemOrdinal: item.ordinal,
    quantity,
    unit: item.unit,
    directCost,
    overheadAmount,
    riskAmount,
    marginAmount,
    explicitPriceApplied,
    unitPrice,
    totalPrice,
    warnings,
  };
}

export function calculateTenderSummary(
  items: TenderLineItem[],
  recipes: Partial<TenderCalculationRecipe>[],
): TenderCalculationSummary {
  const recipeByOrdinal = new Map(
    recipes
      .map(normalizeTenderCalculationRecipe)
      .filter((recipe) => recipe.lineItemOrdinal)
      .map((recipe) => [recipe.lineItemOrdinal, recipe]),
  );

  const calculatedItems = items.map((item) =>
    calculateTenderLineItem(item, recipeByOrdinal.get(item.ordinal) ?? {}),
  );
  const netTotal = roundMoney(
    calculatedItems.reduce((sum, result) => {
      const source = items.find((item) => item.ordinal === result.lineItemOrdinal);
      return source?.type === "optional" ? sum : sum + result.totalPrice;
    }, 0),
  );
  const optionalTotal = roundMoney(
    calculatedItems.reduce((sum, result) => {
      const source = items.find((item) => item.ordinal === result.lineItemOrdinal);
      return source?.type === "optional" ? sum + result.totalPrice : sum;
    }, 0),
  );

  return {
    items: calculatedItems,
    netTotal,
    optionalTotal,
    warnings: calculatedItems.flatMap((item) =>
      item.warnings.map((warning) => `${item.lineItemOrdinal}: ${warning}`),
    ),
  };
}

export function buildTenderCalculationSnapshot(
  items: TenderLineItem[],
  recipes: Partial<TenderCalculationRecipe>[],
  capturedAt = new Date().toISOString(),
  expectedPositionCount = items.filter(item => item.type === "normal").length,
): TenderCalculationSnapshot {
  const recipeByOrdinal = new Map(
    recipes
      .map(normalizeTenderCalculationRecipe)
      .filter((recipe) => recipe.lineItemOrdinal)
      .map((recipe) => [recipe.lineItemOrdinal, recipe]),
  );
  const snapshotItems = items.flatMap((item) => {
    if (item.type === "note" || item.type === "optional") return [];
    const recipe = recipeByOrdinal.get(item.ordinal);
    if (!recipe) return [];
    const result = calculateTenderLineItem(item, recipe);
    return [{ lineItemOrdinal: item.ordinal, title: item.title, quantity: result.quantity, unit: result.unit, recipe, result }];
  });
  const directCostTotal = roundMoney(
    snapshotItems.reduce(
      (sum, item) => sum + item.result.directCost * item.quantity,
      0,
    ),
  );
  const plannedCostTotal = roundMoney(
    snapshotItems.reduce(
      (sum, item) =>
        sum +
        (item.result.directCost +
          item.result.overheadAmount +
          item.result.riskAmount) *
          item.quantity,
      0,
    ),
  );
  const salesTotal = roundMoney(
    snapshotItems.reduce((sum, item) => sum + item.result.totalPrice, 0),
  );
  const costBasisComplete = snapshotItems.length > 0 && snapshotItems.length === expectedPositionCount && snapshotItems.every(
    (item) => item.quantity > 0 && item.result.directCost > 0 && !(item.recipe.laborHours > 0 && item.recipe.laborRate <= 0),
  );
  const contributionMargin = costBasisComplete
    ? roundMoney(salesTotal - plannedCostTotal)
    : null;
  const contributionMarginPercent =
    contributionMargin !== null && salesTotal > 0
      ? Math.round((contributionMargin / salesTotal) * 1000) / 10
      : null;

  return {
    capturedAt:
      Number.isFinite(Date.parse(capturedAt))
        ? new Date(capturedAt).toISOString()
        : new Date().toISOString(),
    items: snapshotItems,
    expectedPositionCount,
    directCostTotal,
    plannedCostTotal,
    salesTotal,
    contributionMargin,
    contributionMarginPercent,
    costBasisComplete,
  };
}

export function normalizeTenderCalculationSnapshot(
  value: unknown,
): TenderCalculationSnapshot | null {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length > 5000) {
    return null;
  }
  const normalized = value.items.flatMap((entry) => {
    if (!isRecord(entry) || !isRecord(entry.recipe)) return [];
    const lineItemOrdinal =
      typeof entry.lineItemOrdinal === "string" ? entry.lineItemOrdinal.trim() : "";
    const title = typeof entry.title === "string" ? entry.title.trim() : "";
    const quantity =
      typeof entry.quantity === "number" &&
      Number.isFinite(entry.quantity) &&
      entry.quantity > 0
        ? Math.round(entry.quantity * 1000) / 1000
        : null;
    if (!lineItemOrdinal || !title || quantity === null) return [];
    const unit = typeof entry.unit === "string" && entry.unit.trim() ? entry.unit.trim() : null;
    return [{
      item: {
        ordinal: lineItemOrdinal,
        title,
        description: "",
        quantity,
        unit,
        unitPrice: null,
        totalPrice: null,
        type: "normal" as const,
        confidence: "high" as const,
        warnings: [],
      },
      recipe: normalizeTenderCalculationRecipe({
        ...entry.recipe,
        lineItemOrdinal,
      }),
    }];
  });
  if (!normalized.length || normalized.length !== value.items.length) return null;
  const capturedAt =
    typeof value.capturedAt === "string" && Number.isFinite(Date.parse(value.capturedAt))
      ? value.capturedAt
      : new Date(0).toISOString();
  const snapshot = buildTenderCalculationSnapshot(
    normalized.map((entry) => entry.item),
    normalized.map((entry) => entry.recipe),
    capturedAt,
    typeof value.expectedPositionCount === "number" && Number.isInteger(value.expectedPositionCount) && value.expectedPositionCount >= normalized.length && value.expectedPositionCount <= 5000
      ? value.expectedPositionCount : normalized.length,
  );
  // A legacy incomplete snapshot may not contain all original positions.
  // Recomputing its saved subset must never promote it to a complete basis.
  if (value.costBasisComplete === false) return { ...snapshot, costBasisComplete: false, contributionMargin: null, contributionMarginPercent: null };
  return snapshot;
}
