export type WageGroupCategory =
  | 'HELPER'
  | 'JOURNEYMAN'
  | 'MASTER'
  | 'WORKSHOP'
  | 'MONTAGE'
  | 'OTHER';

export type RecipeComponentKind =
  | 'LABOR'
  | 'MATERIAL'
  | 'EQUIPMENT'
  | 'SUBCONTRACTOR'
  | 'SETUP_FREIGHT';

export type CalculationRecipeErrorCode =
  | 'calculation_invalid_decimal'
  | 'calculation_invalid_validity_window'
  | 'calculation_invalid_tax_rate'
  | 'calculation_empty_components'
  | 'calculation_invalid_quantity'
  | 'calculation_negative_rate';

export type CalculationRecipeResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: CalculationRecipeErrorCode };

export interface WageGroupRateInput {
  hourlyCostRate: string | number;
  overheadPercent?: string | number | null;
  hourlySellRate: string | number;
}

export interface WageGroupRateSummary {
  hourlyCostRate: string;
  overheadPercent: string;
  effectiveHourlyCostRate: string;
  hourlySellRate: string;
  marginPerHour: string;
  marginPercent: string | null;
}

export interface ServiceRecipeComponentInput {
  position: number;
  kind: RecipeComponentKind;
  description: string;
  unit: string;
  quantity: string | number;
  costUnitPrice: string | number;
  sellUnitPrice: string | number;
  isOneTimeSetup?: boolean;
  wageGroupId?: string | null;
  wageGroupVersion?: number | null;
  positionTemplateId?: string | null;
  positionTemplateVersion?: number | null;
  sourceNote?: string | null;
}

export interface ServiceRecipeComponentLine {
  position: number;
  kind: RecipeComponentKind;
  description: string;
  unit: string;
  quantity: string;
  costUnitPrice: string;
  sellUnitPrice: string;
  costAmount: string;
  sellAmount: string;
  isOneTimeSetup: boolean;
  wageGroupId: string | null;
  wageGroupVersion: number | null;
  positionTemplateId: string | null;
  positionTemplateVersion: number | null;
  sourceNote: string | null;
}

export interface ServiceRecipeCalculation {
  targetQuantity: string;
  taxRate: string;
  unitCostTotal: string;
  unitSellTotal: string;
  setupCostTotal: string;
  setupSellTotal: string;
  totalCostAmount: string;
  totalSellAmount: string;
  marginAmount: string;
  marginPercent: string | null;
  taxAmount: string;
  grossAmount: string;
  lines: ServiceRecipeComponentLine[];
}

const pow10 = (scale: number): bigint => BigInt(`1${'0'.repeat(scale)}`);

const parseScaledBigInt = (value: string | number, maxScale: number): bigint | null => {
  const raw = typeof value === 'number'
    ? (Number.isFinite(value) ? String(value) : '')
    : typeof value === 'string'
      ? value.trim()
      : '';
  if (!raw || !/^[+-]?\d+(?:\.\d+)?$/.test(raw)) return null;
  const negative = raw.startsWith('-');
  const unsigned = negative || raw.startsWith('+') ? raw.slice(1) : raw;
  const [intPart, fracPart = ''] = unsigned.split('.');
  if (fracPart.length > maxScale) return null;
  const scaled = BigInt(intPart + fracPart.padEnd(maxScale, '0'));
  return negative ? -scaled : scaled;
};

const divRoundHalfUp = (numerator: bigint, denominator: bigint): bigint => {
  if (denominator <= 0n) throw new Error('Invalid denominator');
  const sign = numerator < 0n ? -1n : 1n;
  const abs = numerator < 0n ? -numerator : numerator;
  const quotient = abs / denominator;
  const remainder = abs % denominator;
  const rounded = remainder * 2n >= denominator ? quotient + 1n : quotient;
  return sign * rounded;
};

const formatFixed = (scaled: bigint, scale: number): string => {
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const base = pow10(scale);
  const whole = abs / base;
  const frac = (abs % base).toString().padStart(scale, '0');
  return `${negative ? '-' : ''}${whole.toString()}.${frac}`;
};

const formatCents = (cents: bigint): string => formatFixed(cents, 2);

export const quoteCalculationInputScale = {
  materialCost: 4, laborHours: 3, laborRate: 2, equipmentCost: 4, subcontractorCost: 4,
  overheadPercent: 2, riskPercent: 2, marginPercent: 2, explicitUnitPrice: 4,
} as const;
type QuoteCalculationField = keyof typeof quoteCalculationInputScale;
export type QuoteCalculationInputs = Record<QuoteCalculationField, string>;

/** Cent arithmetic shared by the central assistant and the server's frozen quote position. */
export function calculateQuotePosition(quantity: string, inputs: unknown) {
  if (!/^\d{1,7}(?:\.\d{1,8})?$/.test(quantity) || !inputs || typeof inputs !== 'object' ||
    Array.isArray(inputs) || Object.keys(inputs).length !== Object.keys(quoteCalculationInputScale).length) return null;
  const qty = parseScaledBigInt(quantity, 8);
  if (!qty || qty > 100000000000000n) return null;
  const submitted = inputs as Partial<QuoteCalculationInputs>;
  const amounts = {} as Record<QuoteCalculationField, bigint>;
  const normalized = {} as QuoteCalculationInputs;
  for (const key of Object.keys(quoteCalculationInputScale) as QuoteCalculationField[]) {
    const raw = submitted[key];
    const scale = quoteCalculationInputScale[key];
    if (typeof raw !== 'string' || !/^\d{1,7}(?:\.\d{1,4})?$/.test(raw)) return null;
    const value = parseScaledBigInt(raw, scale);
    if (value === null || value > (key.endsWith('Percent') ? 500n : 1000000n) * pow10(scale)) return null;
    amounts[key] = value;
    normalized[key] = formatFixed(value, scale);
  }
  const { materialCost, laborHours, laborRate, equipmentCost, subcontractorCost, overheadPercent, riskPercent, marginPercent, explicitUnitPrice } = amounts;
  if (laborHours > 0n && laborRate === 0n) return null;
  const direct = divRoundHalfUp((materialCost + equipmentCost + subcontractorCost) * 10n + laborHours * laborRate, 1000n);
  const overhead = divRoundHalfUp(direct * overheadPercent, 10000n);
  const risk = divRoundHalfUp((direct + overhead) * riskPercent, 10000n);
  const planned = direct + overhead + risk;
  const markup = divRoundHalfUp(planned * marginPercent, 10000n);
  const unitSale = explicitUnitPrice > 0n ? explicitUnitPrice : (planned + markup) * 100n;
  const net = divRoundHalfUp(unitSale * qty, 10000000000n);
  const plannedNet = divRoundHalfUp(planned * qty, 100000000n);
  if (net > 10000000000n || plannedNet > 10000000000n) return null;
  return {
    schemaVersion: 1 as const, quantity: formatFixed(qty, 8), inputs: normalized,
    directPerUnit: formatCents(direct), overheadPerUnit: formatCents(overhead), riskPerUnit: formatCents(risk),
    markupPerUnit: explicitUnitPrice > 0n ? null : formatCents(markup),
    salesMode: explicitUnitPrice > 0n ? 'direct' as const : 'cost' as const,
    salesPerUnit: formatFixed(unitSale, 4), salesNet: formatCents(net),
    plannedNet: direct > 0n ? formatCents(plannedNet) : null,
    plannedResult: direct > 0n ? formatCents(net - plannedNet) : null,
  };
}

export type QuotePositionCalculation = NonNullable<ReturnType<typeof calculateQuotePosition>>;

export function readQuotePositionCalculation(value: unknown): QuotePositionCalculation | null {
  if (!value || typeof value !== 'object') return null;
  const stored = value as Partial<QuotePositionCalculation>;
  if (stored.schemaVersion !== 1 || typeof stored.quantity !== 'string') return null;
  const checked = calculateQuotePosition(stored.quantity, stored.inputs);
  if (!checked || checked.salesNet !== stored.salesNet || checked.salesPerUnit !== stored.salesPerUnit ||
    checked.directPerUnit !== stored.directPerUnit || checked.overheadPerUnit !== stored.overheadPerUnit ||
    checked.riskPerUnit !== stored.riskPerUnit || checked.markupPerUnit !== stored.markupPerUnit ||
    checked.salesMode !== stored.salesMode || checked.plannedNet !== stored.plannedNet || checked.plannedResult !== stored.plannedResult) return null;
  return checked;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateValidityWindow(
  validFrom?: string | null,
  validTo?: string | null,
): CalculationRecipeResult<{ validFrom: string | null; validTo: string | null }> {
  const from = validFrom?.trim() || null;
  const to = validTo?.trim() || null;
  if (from && !ISO_DATE_RE.test(from)) {
    return { ok: false, code: 'calculation_invalid_validity_window' };
  }
  if (to && !ISO_DATE_RE.test(to)) {
    return { ok: false, code: 'calculation_invalid_validity_window' };
  }
  if (from && to && to < from) {
    return { ok: false, code: 'calculation_invalid_validity_window' };
  }
  return { ok: true, value: { validFrom: from, validTo: to } };
}

export function calculateWageGroupRates(
  input: WageGroupRateInput,
): CalculationRecipeResult<WageGroupRateSummary> {
  const costCents = parseScaledBigInt(input.hourlyCostRate, 2);
  const sellCents = parseScaledBigInt(input.hourlySellRate, 2);
  const overheadBp = parseScaledBigInt(input.overheadPercent ?? '0', 2);

  if (costCents === null || sellCents === null || overheadBp === null) {
    return { ok: false, code: 'calculation_invalid_decimal' };
  }
  if (costCents <= 0n || sellCents < 0n || overheadBp < 0n || overheadBp > 20000n) {
    return { ok: false, code: 'calculation_negative_rate' };
  }

  // effectiveHourlyCostRate = hourlyCostRate * (1 + overheadPercent / 100)
  const effectiveCostCents = divRoundHalfUp(costCents * (10000n + overheadBp), 10000n);
  const marginCents = sellCents - effectiveCostCents;
  const marginPercent = sellCents > 0n
    ? formatFixed(divRoundHalfUp(marginCents * 10000n, sellCents), 2)
    : null;

  return {
    ok: true,
    value: {
      hourlyCostRate: formatCents(costCents),
      overheadPercent: formatFixed(overheadBp, 2),
      effectiveHourlyCostRate: formatCents(effectiveCostCents),
      hourlySellRate: formatCents(sellCents),
      marginPerHour: formatCents(marginCents),
      marginPercent,
    },
  };
}

export function calculateServiceRecipe(params: {
  components: ServiceRecipeComponentInput[];
  targetQuantity: string | number;
  taxRate: string | number;
}): CalculationRecipeResult<ServiceRecipeCalculation> {
  if (!Array.isArray(params.components) || params.components.length === 0 || params.components.length > 200) {
    return { ok: false, code: 'calculation_empty_components' };
  }

  const targetQty = parseScaledBigInt(params.targetQuantity, 4);
  if (targetQty === null || targetQty <= 0n) {
    return { ok: false, code: 'calculation_invalid_quantity' };
  }

  const taxBp = parseScaledBigInt(params.taxRate, 2);
  if (taxBp === null || taxBp < 0n || taxBp > 10000n) {
    return { ok: false, code: 'calculation_invalid_tax_rate' };
  }

  let unitCostCents = 0n;
  let unitSellCents = 0n;
  let setupCostCents = 0n;
  let setupSellCents = 0n;
  const lines: ServiceRecipeComponentLine[] = [];

  for (const comp of params.components) {
    const qty = parseScaledBigInt(comp.quantity, 4);
    const costPrice = parseScaledBigInt(comp.costUnitPrice, 4);
    const sellPrice = parseScaledBigInt(comp.sellUnitPrice, 4);
    if (qty === null || costPrice === null || sellPrice === null) {
      return { ok: false, code: 'calculation_invalid_decimal' };
    }
    if (qty <= 0n) {
      return { ok: false, code: 'calculation_invalid_quantity' };
    }
    if (costPrice < 0n || sellPrice < 0n) {
      return { ok: false, code: 'calculation_negative_rate' };
    }

    // qty (scale 4) * price (scale 4) = scale 8 -> cents (scale 2) via / 1_000_000
    const lineCostCents = divRoundHalfUp(qty * costPrice, 1_000_000n);
    const lineSellCents = divRoundHalfUp(qty * sellPrice, 1_000_000n);
    const isOneTimeSetup = Boolean(comp.isOneTimeSetup || comp.kind === 'SETUP_FREIGHT');

    if (isOneTimeSetup) {
      setupCostCents += lineCostCents;
      setupSellCents += lineSellCents;
    } else {
      unitCostCents += lineCostCents;
      unitSellCents += lineSellCents;
    }

    lines.push({
      position: comp.position,
      kind: comp.kind,
      description: comp.description,
      unit: comp.unit,
      quantity: formatFixed(qty, 4),
      costUnitPrice: formatFixed(costPrice, 4),
      sellUnitPrice: formatFixed(sellPrice, 4),
      costAmount: formatCents(lineCostCents),
      sellAmount: formatCents(lineSellCents),
      isOneTimeSetup,
      wageGroupId: comp.wageGroupId ?? null,
      wageGroupVersion: comp.wageGroupVersion ?? null,
      positionTemplateId: comp.positionTemplateId ?? null,
      positionTemplateVersion: comp.positionTemplateVersion ?? null,
      sourceNote: comp.sourceNote ?? null,
    });
  }

  // Scale unit totals by targetQuantity (scale 4) -> divide by 10_000
  const scaledUnitCostCents = divRoundHalfUp(unitCostCents * targetQty, 10_000n);
  const scaledUnitSellCents = divRoundHalfUp(unitSellCents * targetQty, 10_000n);

  const totalCostCents = scaledUnitCostCents + setupCostCents;
  const totalSellCents = scaledUnitSellCents + setupSellCents;
  const marginCents = totalSellCents - totalCostCents;
  const marginPercent = totalSellCents > 0n
    ? formatFixed(divRoundHalfUp(marginCents * 10000n, totalSellCents), 2)
    : null;
  const taxCents = divRoundHalfUp(totalSellCents * taxBp, 10000n);
  const grossCents = totalSellCents + taxCents;

  return {
    ok: true,
    value: {
      targetQuantity: formatFixed(targetQty, 4),
      taxRate: formatFixed(taxBp, 2),
      unitCostTotal: formatCents(unitCostCents),
      unitSellTotal: formatCents(unitSellCents),
      setupCostTotal: formatCents(setupCostCents),
      setupSellTotal: formatCents(setupSellCents),
      totalCostAmount: formatCents(totalCostCents),
      totalSellAmount: formatCents(totalSellCents),
      marginAmount: formatCents(marginCents),
      marginPercent,
      taxAmount: formatCents(taxCents),
      grossAmount: formatCents(grossCents),
      lines,
    },
  };
}
