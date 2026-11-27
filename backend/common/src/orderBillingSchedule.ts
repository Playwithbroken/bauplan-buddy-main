/**
 * Pure BigInt cent-exact calculation and validation core for partial/advance
 * (Abschlagsrechnung) and final (Schlussrechnung) billing against a confirmed
 * EUR customer order confirmation.
 *
 * Reconciles the confirmed order with the exact net, tax and gross amounts
 * of the prior advances. Whether an advance is eligible for deduction must
 * be established separately from the arithmetic.
 */

export type OrderBillingType = 'FULL' | 'ADVANCE' | 'FINAL';

export type OrderBillingTaxTreatment = 'STANDARD' | 'REVERSE_CHARGE_13B';

export interface OrderBillingBase {
  currency: string;
  taxTreatment: OrderBillingTaxTreatment;
  taxRate: string | number;
  subtotalAmount: string | number;
  taxAmount: string | number;
  totalAmount: string | number;
}

export interface ExistingOrderBillingInvoice {
  id: string;
  number: string;
  status: string;
  billingType: OrderBillingType;
  currency: string;
  taxTreatment: OrderBillingTaxTreatment;
  taxRate: string | number;
  subtotalAmount: string | number;
  taxAmount: string | number;
  totalAmount: string | number;
}

export type AdvanceBillingInput =
  | { mode: 'PERCENTAGE'; percentage: string | number }
  | { mode: 'FIXED_NET'; netAmount: string | number };

export interface OrderBillingProgress {
  currency: 'EUR';
  taxTreatment: OrderBillingTaxTreatment;
  taxRate: string;
  orderSubtotalAmount: string;
  orderTaxAmount: string;
  orderTotalAmount: string;
  billedAdvanceCount: number;
  billedAdvanceSubtotalAmount: string;
  billedAdvanceTaxAmount: string;
  billedAdvanceTotalAmount: string;
  remainingBillableNetAmount: string;
  hasFullOrFinalInvoice: boolean;
  canCreateFull: boolean;
  canCreateAdvance: boolean;
  canCreateFinal: boolean;
}

export interface AdvanceBillingCalculation {
  billingType: 'ADVANCE';
  currency: 'EUR';
  taxTreatment: OrderBillingTaxTreatment;
  taxRate: string;
  mode: AdvanceBillingInput['mode'];
  percentage: string | null;
  subtotalAmount: string;
  taxAmount: string;
  totalAmount: string;
  cumulativeAdvanceSubtotalAmount: string;
  remainingBillableNetAmount: string;
}

export interface FinalBillingCalculation {
  billingType: 'FINAL';
  currency: 'EUR';
  taxTreatment: OrderBillingTaxTreatment;
  taxRate: string;
  orderSubtotalAmount: string;
  orderTaxAmount: string;
  orderTotalAmount: string;
  deductedAdvanceCount: number;
  deductedAdvanceSubtotalAmount: string;
  deductedAdvanceTaxAmount: string;
  deductedAdvanceTotalAmount: string;
  payableSubtotalAmount: string;
  payableTaxAmount: string;
  payableTotalAmount: string;
}

export type OrderBillingResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: OrderBillingErrorCode };

export type OrderBillingErrorCode =
  | 'order_billing_currency_unsupported'
  | 'order_billing_amount_invalid'
  | 'order_billing_tax_context_invalid'
  | 'order_billing_already_finalized'
  | 'order_billing_advance_already_exists'
  | 'order_billing_advance_exceeds_order'
  | 'order_billing_advance_tax_exceeds_order'
  | 'order_billing_final_negative_remainder';

const MAX_CENTS = 100000000000000n;
const power = (places: number) => BigInt(`1${'0'.repeat(places)}`);
const halfUp = (value: bigint, divisor: bigint) => (value + divisor / 2n) / divisor;

function parseScaled(value: unknown, places: number, maximum: bigint): bigint | null {
  if ((typeof value !== 'number' && typeof value !== 'string') || (typeof value === 'number' && !Number.isFinite(value))) {
    return null;
  }
  const text = String(value).trim();
  if (!text || text.length > 64) return null;
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(text);
  if (!match) return null;
  const exponent = Number(match[3] ?? 0);
  if (Math.abs(exponent) > 20) return null;
  let digits = (match[1] + (match[2] ?? '')).replace(/^0+/, '') || '0';
  let scale = (match[2]?.length ?? 0) - exponent;
  while (digits.endsWith('0') && scale > 0) {
    digits = digits.slice(0, -1);
    scale--;
  }
  if (digits === '0') return 0n;
  if (scale > places) return null;
  const result = BigInt(digits) * power(places - scale);
  return result <= maximum ? result : null;
}

function formatFixed(value: bigint, places: number): string {
  const digits = value.toString().padStart(places + 1, '0');
  return `${digits.slice(0, -places)}.${digits.slice(-places)}`;
}

interface ParsedOrderBase {
  taxTreatment: OrderBillingTaxTreatment;
  rateBp: bigint;
  subtotalCents: bigint;
  taxCents: bigint;
  totalCents: bigint;
}

function parseOrderBase(order: OrderBillingBase): OrderBillingResult<ParsedOrderBase> {
  if (order.currency !== 'EUR') {
    return { ok: false, code: 'order_billing_currency_unsupported' };
  }
  if (order.taxTreatment !== 'STANDARD' && order.taxTreatment !== 'REVERSE_CHARGE_13B') {
    return { ok: false, code: 'order_billing_tax_context_invalid' };
  }
  const rateBp = parseScaled(order.taxRate, 2, 10000n);
  if (rateBp === null) {
    return { ok: false, code: 'order_billing_tax_context_invalid' };
  }
  if (order.taxTreatment === 'REVERSE_CHARGE_13B' && rateBp !== 0n) {
    return { ok: false, code: 'order_billing_tax_context_invalid' };
  }
  const subtotalCents = parseScaled(order.subtotalAmount, 2, MAX_CENTS);
  const taxCents = parseScaled(order.taxAmount, 2, MAX_CENTS);
  const totalCents = parseScaled(order.totalAmount, 2, MAX_CENTS);
  if (
    subtotalCents === null ||
    taxCents === null ||
    totalCents === null ||
    subtotalCents <= 0n ||
    subtotalCents + taxCents !== totalCents
  ) {
    return { ok: false, code: 'order_billing_amount_invalid' };
  }
  return {
    ok: true,
    value: { taxTreatment: order.taxTreatment, rateBp, subtotalCents, taxCents, totalCents },
  };
}

interface AdvanceLedger {
  activeAdvances: ExistingOrderBillingInvoice[];
  billedAdvanceSubtotalCents: bigint;
  billedAdvanceTaxCents: bigint;
  billedAdvanceTotalCents: bigint;
  hasFullOrFinalInvoice: boolean;
}

function collectAdvanceLedger(
  base: ParsedOrderBase,
  existingInvoices: readonly ExistingOrderBillingInvoice[],
): OrderBillingResult<AdvanceLedger> {
  let billedAdvanceSubtotalCents = 0n;
  let billedAdvanceTaxCents = 0n;
  let billedAdvanceTotalCents = 0n;
  let hasFullOrFinalInvoice = false;
  const activeAdvances: ExistingOrderBillingInvoice[] = [];

  for (const invoice of existingInvoices) {
    if (invoice.status === 'CANCELLED') continue;
    if (invoice.billingType === 'FULL' || invoice.billingType === 'FINAL') {
      hasFullOrFinalInvoice = true;
      continue;
    }
    if (invoice.currency !== 'EUR') {
      return { ok: false, code: 'order_billing_currency_unsupported' };
    }
    const invRateBp = parseScaled(invoice.taxRate, 2, 10000n);
    if (invoice.taxTreatment !== base.taxTreatment || invRateBp !== base.rateBp) {
      return { ok: false, code: 'order_billing_tax_context_invalid' };
    }
    const sub = parseScaled(invoice.subtotalAmount, 2, MAX_CENTS);
    const tax = parseScaled(invoice.taxAmount, 2, MAX_CENTS);
    const total = parseScaled(invoice.totalAmount, 2, MAX_CENTS);
    if (sub === null || tax === null || total === null || sub <= 0n || sub + tax !== total) {
      return { ok: false, code: 'order_billing_amount_invalid' };
    }
    activeAdvances.push(invoice);
    billedAdvanceSubtotalCents += sub;
    billedAdvanceTaxCents += tax;
    billedAdvanceTotalCents += total;
  }

  return {
    ok: true,
    value: {
      activeAdvances,
      billedAdvanceSubtotalCents,
      billedAdvanceTaxCents,
      billedAdvanceTotalCents,
      hasFullOrFinalInvoice,
    },
  };
}

export function summarizeOrderBillingProgress(
  order: OrderBillingBase,
  existingInvoices: readonly ExistingOrderBillingInvoice[],
): OrderBillingResult<OrderBillingProgress> {
  const parsed = parseOrderBase(order);
  if (!parsed.ok) return { ok: false, code: (parsed as { code: OrderBillingErrorCode }).code };
  const base = (parsed as { ok: true; value: ParsedOrderBase }).value;
  const ledgerResult = collectAdvanceLedger(base, existingInvoices);
  if (!ledgerResult.ok) return { ok: false, code: (ledgerResult as { code: OrderBillingErrorCode }).code };
  const ledger = (ledgerResult as { ok: true; value: AdvanceLedger }).value;

  const remainingNetCents =
    base.subtotalCents > ledger.billedAdvanceSubtotalCents
      ? base.subtotalCents - ledger.billedAdvanceSubtotalCents
      : 0n;

  return {
    ok: true,
    value: {
      currency: 'EUR',
      taxTreatment: base.taxTreatment,
      taxRate: formatFixed(base.rateBp, 2),
      orderSubtotalAmount: formatFixed(base.subtotalCents, 2),
      orderTaxAmount: formatFixed(base.taxCents, 2),
      orderTotalAmount: formatFixed(base.totalCents, 2),
      billedAdvanceCount: ledger.activeAdvances.length,
      billedAdvanceSubtotalAmount: formatFixed(ledger.billedAdvanceSubtotalCents, 2),
      billedAdvanceTaxAmount: formatFixed(ledger.billedAdvanceTaxCents, 2),
      billedAdvanceTotalAmount: formatFixed(ledger.billedAdvanceTotalCents, 2),
      remainingBillableNetAmount: formatFixed(remainingNetCents, 2),
      hasFullOrFinalInvoice: ledger.hasFullOrFinalInvoice,
      canCreateFull: !ledger.hasFullOrFinalInvoice && ledger.activeAdvances.length === 0,
      canCreateAdvance: !ledger.hasFullOrFinalInvoice && remainingNetCents > 0n,
      canCreateFinal: !ledger.hasFullOrFinalInvoice,
    },
  };
}

export function calculateAdvanceOrderInvoice(
  order: OrderBillingBase,
  existingInvoices: readonly ExistingOrderBillingInvoice[],
  input: AdvanceBillingInput,
): OrderBillingResult<AdvanceBillingCalculation> {
  const parsed = parseOrderBase(order);
  if (!parsed.ok) return { ok: false, code: (parsed as { code: OrderBillingErrorCode }).code };
  const base = (parsed as { ok: true; value: ParsedOrderBase }).value;
  const ledgerResult = collectAdvanceLedger(base, existingInvoices);
  if (!ledgerResult.ok) return { ok: false, code: (ledgerResult as { code: OrderBillingErrorCode }).code };
  const ledger = (ledgerResult as { ok: true; value: AdvanceLedger }).value;

  if (ledger.hasFullOrFinalInvoice) {
    return { ok: false, code: 'order_billing_already_finalized' };
  }

  let advanceNetCents: bigint;
  let formattedPercentage: string | null = null;

  if (input.mode === 'PERCENTAGE') {
    const pctBp = parseScaled(input.percentage, 2, 10000n);
    if (pctBp === null || pctBp <= 0n || pctBp > 10000n) {
      return { ok: false, code: 'order_billing_amount_invalid' };
    }
    formattedPercentage = formatFixed(pctBp, 2);
    advanceNetCents = halfUp(base.subtotalCents * pctBp, 10000n);
  } else {
    const netCents = parseScaled(input.netAmount, 2, MAX_CENTS);
    if (netCents === null || netCents <= 0n) {
      return { ok: false, code: 'order_billing_amount_invalid' };
    }
    advanceNetCents = netCents;
  }

  if (advanceNetCents <= 0n) {
    return { ok: false, code: 'order_billing_amount_invalid' };
  }

  const cumulativeNetCents = ledger.billedAdvanceSubtotalCents + advanceNetCents;
  if (cumulativeNetCents > base.subtotalCents) {
    return { ok: false, code: 'order_billing_advance_exceeds_order' };
  }

  const advanceTaxCents = halfUp(advanceNetCents * base.rateBp, 10000n);
  if (ledger.billedAdvanceTaxCents + advanceTaxCents > base.taxCents) {
    return { ok: false, code: 'order_billing_advance_tax_exceeds_order' };
  }
  const advanceTotalCents = advanceNetCents + advanceTaxCents;
  const remainingNetCents = base.subtotalCents - cumulativeNetCents;

  return {
    ok: true,
    value: {
      billingType: 'ADVANCE',
      currency: 'EUR',
      taxTreatment: base.taxTreatment,
      taxRate: formatFixed(base.rateBp, 2),
      mode: input.mode,
      percentage: formattedPercentage,
      subtotalAmount: formatFixed(advanceNetCents, 2),
      taxAmount: formatFixed(advanceTaxCents, 2),
      totalAmount: formatFixed(advanceTotalCents, 2),
      cumulativeAdvanceSubtotalAmount: formatFixed(cumulativeNetCents, 2),
      remainingBillableNetAmount: formatFixed(remainingNetCents, 2),
    },
  };
}

export function calculateFinalOrderInvoice(
  order: OrderBillingBase,
  existingInvoices: readonly ExistingOrderBillingInvoice[],
): OrderBillingResult<FinalBillingCalculation> {
  const parsed = parseOrderBase(order);
  if (!parsed.ok) return { ok: false, code: (parsed as { code: OrderBillingErrorCode }).code };
  const base = (parsed as { ok: true; value: ParsedOrderBase }).value;
  const ledgerResult = collectAdvanceLedger(base, existingInvoices);
  if (!ledgerResult.ok) return { ok: false, code: (ledgerResult as { code: OrderBillingErrorCode }).code };
  const ledger = (ledgerResult as { ok: true; value: AdvanceLedger }).value;

  if (ledger.hasFullOrFinalInvoice) {
    return { ok: false, code: 'order_billing_already_finalized' };
  }

  const payableSubtotalCents = base.subtotalCents - ledger.billedAdvanceSubtotalCents;
  const payableTaxCents = base.taxCents - ledger.billedAdvanceTaxCents;
  const payableTotalCents = base.totalCents - ledger.billedAdvanceTotalCents;

  if (payableSubtotalCents < 0n) {
    return { ok: false, code: 'order_billing_advance_exceeds_order' };
  }
  if (payableTaxCents < 0n || payableTotalCents < 0n || payableSubtotalCents + payableTaxCents !== payableTotalCents) {
    return { ok: false, code: 'order_billing_final_negative_remainder' };
  }

  return {
    ok: true,
    value: {
      billingType: 'FINAL',
      currency: 'EUR',
      taxTreatment: base.taxTreatment,
      taxRate: formatFixed(base.rateBp, 2),
      orderSubtotalAmount: formatFixed(base.subtotalCents, 2),
      orderTaxAmount: formatFixed(base.taxCents, 2),
      orderTotalAmount: formatFixed(base.totalCents, 2),
      deductedAdvanceCount: ledger.activeAdvances.length,
      deductedAdvanceSubtotalAmount: formatFixed(ledger.billedAdvanceSubtotalCents, 2),
      deductedAdvanceTaxAmount: formatFixed(ledger.billedAdvanceTaxCents, 2),
      deductedAdvanceTotalAmount: formatFixed(ledger.billedAdvanceTotalCents, 2),
      payableSubtotalAmount: formatFixed(payableSubtotalCents, 2),
      payableTaxAmount: formatFixed(payableTaxCents, 2),
      payableTotalAmount: formatFixed(payableTotalCents, 2),
    },
  };
}
