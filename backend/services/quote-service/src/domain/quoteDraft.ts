import { Prisma } from '@bauplan/database';
import { parsePositionTitle, POSITION_DESCRIPTION_MAX, documentCommercialTotals, parseDocumentAdjustment, DocumentAdjustmentError, GROUPED_VAT_V1 } from '@bauplan/common';

export type PriceAdjustment = { type: 'discount' | 'surcharge'; baseUnitPrice: number; percent: number };
export class QuoteEditError extends Error {
  constructor(public code: string, public status = 400) { super(code); }
}
const fail = (code: string): never => { throw new QuoteEditError(code); };
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : fail('quote_edit_input_invalid');
const decimal = (value: unknown, max: number, places: number, positive = false) => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fail('quote_position_number_invalid');
  const result = new Prisma.Decimal(value);
  if (result.lt(0) || (positive && result.eq(0)) || result.gt(max) || result.decimalPlaces() > places) return fail('quote_position_number_invalid');
  return result;
};

/** Effective EP is rounded once to four decimals. All downstream documents use that EP. */
export function adjustedUnitPrice(value: unknown): { adjustment: PriceAdjustment; unitPrice: Prisma.Decimal } {
  const data = record(value);
  if (Object.keys(data).some(key => !['type', 'baseUnitPrice', 'percent'].includes(key)) || !['discount', 'surcharge'].includes(String(data.type))) return fail('quote_price_adjustment_invalid');
  const base = decimal(data.baseUnitPrice, 1e12, 4);
  const percent = decimal(data.percent, data.type === 'discount' ? 100 : 1000, 2);
  const factor = data.type === 'discount' ? new Prisma.Decimal(1).minus(percent.div(100)) : new Prisma.Decimal(1).plus(percent.div(100));
  const unitPrice = base.times(factor).toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP);
  if (unitPrice.gt(1e12)) return fail('quote_position_number_invalid');
  return { adjustment: { type: data.type as PriceAdjustment['type'], baseUnitPrice: base.toNumber(), percent: percent.toNumber() }, unitPrice };
}

export function storedPriceAdjustment(metadata: unknown, unitPrice: unknown): PriceAdjustment | undefined {
  try {
    const raw = record(metadata).priceAdjustment;
    if (raw == null) return undefined;
    const parsed = adjustedUnitPrice(raw);
    return parsed.unitPrice.eq(new Prisma.Decimal(String(unitPrice))) ? parsed.adjustment : undefined;
  } catch { return undefined; }
}

export function prepareQuotePositions(value: unknown) {
  if (!Array.isArray(value) || !value.length || value.length > 500) return fail('quote_positions_invalid');
  const seen = new Set<string>();
  let totalAmount = new Prisma.Decimal(0);
  const positions = value.map(raw => {
    const row = record(raw);
    const title = parsePositionTitle(row.title);
    if (title === null || typeof row.description !== 'string' || !row.description.trim() || row.description.length > POSITION_DESCRIPTION_MAX) return fail('quote_position_text_invalid');
    if (typeof row.unit !== 'string' || !row.unit.trim() || row.unit.length > 24 || (row.category !== undefined && (typeof row.category !== 'string' || row.category.length > 64))) return fail('quote_position_unit_invalid');
    const id = row.id === undefined ? undefined : typeof row.id === 'string' && row.id.length > 0 && row.id.length <= 100 ? row.id : fail('quote_position_id_invalid');
    if (id && seen.has(id)) return fail('quote_position_id_invalid');
    if (id) seen.add(id);
    const quantity = decimal(row.quantity, 1e9, 8, true);
    let unitPrice = decimal(row.unitPrice, 1e12, 4);
    let priceAdjustment: PriceAdjustment | undefined;
    if (row.priceAdjustment != null) {
      const adjusted = adjustedUnitPrice(row.priceAdjustment);
      // Never trust a client-supplied total or silently overwrite an inconsistent EP.
      if (!adjusted.unitPrice.eq(unitPrice)) return fail('quote_price_adjustment_mismatch');
      unitPrice = adjusted.unitPrice; priceAdjustment = adjusted.adjustment;
    }
    const total = quantity.times(unitPrice).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    totalAmount = totalAmount.plus(total);
    if (totalAmount.gt(1e12)) return fail('quote_total_too_large');
    return { id, title: title ?? undefined, description: row.description.trim(), quantity, unit: row.unit.trim(), unitPrice, category: row.category as string | undefined, priceAdjustment, total };
  });
  return { positions, totalAmount };
}

export function parseDraftEdit(value: unknown) {
  const data = record(value);
  if (Object.keys(data).some(key => !['expectedUpdatedAt', 'projectName', 'validUntil', 'positions', 'documentAdjustment'].includes(key))) return fail('quote_edit_input_invalid');
  if (typeof data.expectedUpdatedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(data.expectedUpdatedAt) || !Number.isFinite(Date.parse(data.expectedUpdatedAt)) || new Date(data.expectedUpdatedAt).toISOString() !== data.expectedUpdatedAt) return fail('quote_revision_required');
  if (typeof data.projectName !== 'string' || !data.projectName.trim() || data.projectName.length > 250) return fail('quote_project_name_invalid');
  const day = data.validUntil;
  if (day !== null && (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day)) return fail('quote_valid_until_invalid');
  let documentAdjustment;
  try { documentAdjustment = data.documentAdjustment === undefined ? undefined : parseDocumentAdjustment(data.documentAdjustment); }
  catch { return fail('document_adjustment_invalid'); }
  return { expectedUpdatedAt: new Date(data.expectedUpdatedAt), projectName: data.projectName.trim(), validUntil: day === null ? null : new Date(day as string), documentAdjustment, ...prepareQuotePositions(data.positions) };
}

export function assertDraftEditable(quote: { status: string; updatedAt: Date; projects?: unknown[]; dispatches?: unknown[]; customerOrderConfirmation?: unknown }, expectedUpdatedAt: Date) {
  if (quote.status !== 'DRAFT' || quote.projects?.length || quote.dispatches?.length || quote.customerOrderConfirmation) throw new QuoteEditError('quote_document_locked', 409);
  if (quote.updatedAt.getTime() !== expectedUpdatedAt.getTime()) throw new QuoteEditError('quote_revision_conflict', 409);
}

export function quoteCommercialTotals(lines: Array<{ quantity: unknown; unitPrice: unknown }>, taxRate: number, adjustment?: unknown, vatCalculation?: typeof GROUPED_VAT_V1) {
  if (adjustment != null || vatCalculation === GROUPED_VAT_V1) {
    try { return documentCommercialTotals(lines, taxRate, adjustment, vatCalculation); }
    catch (error) { if (error instanceof DocumentAdjustmentError) throw new QuoteEditError('document_adjustment_invalid'); throw error; }
  }
  decimal(taxRate, 100, 2);
  const netAmounts = lines.map(line => new Prisma.Decimal(String(line.quantity)).times(String(line.unitPrice)).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP));
  const subtotal = netAmounts.reduce((sum, value) => sum.plus(value), new Prisma.Decimal(0));
  const tax = netAmounts.reduce((sum, value) => sum.plus(value.times(taxRate).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP)), new Prisma.Decimal(0));
  return { netAmounts: netAmounts.map(value => value.toFixed(2)), subtotalAmount: subtotal.toFixed(2), taxAmount: tax.toFixed(2), totalAmount: subtotal.plus(tax).toFixed(2) };
}
