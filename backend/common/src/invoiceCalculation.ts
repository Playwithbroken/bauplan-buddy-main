/** New, nonnegative EUR invoices only. No database, locale or floating-point math.
 * Never apply this policy retrospectively to a saved/accepted legacy document.
 */
export const INVOICE_CALCULATION_POLICY = 'LINE_NET_VAT_GROUP_HALF_UP_V1' as const;
export type InvoiceCalculationInput = { quantity: unknown; unitPrice: unknown; taxRate: unknown };
export type InvoiceCalculation = {
  policy: typeof INVOICE_CALCULATION_POLICY;
  currency: 'EUR';
  lines: Array<{ quantity: string; unitPrice: string; taxRate: string; netAmount: string }>;
  taxBreakdown: Array<{ rate: string; taxableAmount: string; taxAmount: string }>;
  subtotalAmount: string; taxAmount: string; totalAmount: string;
};
const power = (places: number) => BigInt(`1${'0'.repeat(places)}`);
const MAX_CENTS = 100000000000000n;
function scaled(value: unknown, places: number, maximum: bigint): bigint | null {
  if ((typeof value !== 'number' && typeof value !== 'string') || (typeof value === 'number' && !Number.isFinite(value))) return null;
  const text = String(value);
  if (text.length > 64) return null;
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(text);
  if (!match) return null;
  const exponent = Number(match[3] ?? 0);
  if (Math.abs(exponent) > 20) return null;
  // Trailing zeros do not add precision, including decimals returned by SQL.
  let digits = (match[1] + (match[2] ?? '')).replace(/^0+/, '') || '0';
  let scale = (match[2]?.length ?? 0) - exponent;
  while (digits.endsWith('0') && scale > 0) { digits = digits.slice(0, -1); scale--; }
  if (!digits) return 0n;
  if (scale > places) return null;
  const result = BigInt(digits) * power(places - scale);
  return result <= maximum ? result : null;
}
const fixed = (value: bigint, places: number) => {
  const digits = value.toString().padStart(places + 1, '0');
  return `${digits.slice(0, -places)}.${digits.slice(-places)}`;
};
const normalized = (value: bigint, places: number) => fixed(value, places).replace(/\.?0+$/, '');
const halfUp = (value: bigint, divisor: bigint) => (value + divisor / 2n) / divisor;

/** Net line = round(quantity × unchanged price, 2). VAT = round(sum of net
 * lines in each rate group × rate / 100, 2). Gross = rounded net + rounded VAT.
 * Quantities: 8 places; unit prices: 4; rates: 2. No silent input rounding.
 */
export function calculateInvoiceV1(input: readonly InvoiceCalculationInput[], currency: unknown = 'EUR'): InvoiceCalculation | null {
  if (currency !== 'EUR' || !Array.isArray(input) || !input.length || input.length > 500) return null;
  const lines: InvoiceCalculation['lines'] = []; const groups = new Map<bigint, bigint>();
  let net = 0n;
  for (const line of input) {
    if (!line) return null;
    const quantity = scaled(line.quantity, 8, 100000000000000000n);
    const price = scaled(line.unitPrice, 4, 10000000000000000n);
    const rate = scaled(line.taxRate, 2, 10000n);
    if (quantity === null || quantity === 0n || price === null || rate === null) return null;
    const cents = halfUp(quantity * price, 10000000000n);
    net += cents;
    if (net > MAX_CENTS) return null;
    groups.set(rate, (groups.get(rate) ?? 0n) + cents);
    lines.push({ quantity: normalized(quantity, 8), unitPrice: normalized(price, 4), taxRate: fixed(rate, 2), netAmount: fixed(cents, 2) });
  }
  let tax = 0n;
  const taxBreakdown = [...groups].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([rate, base]) => {
    const cents = halfUp(base * rate, 10000n); tax += cents;
    return { rate: fixed(rate, 2), taxableAmount: fixed(base, 2), taxAmount: fixed(cents, 2) };
  });
  if (net + tax > MAX_CENTS) return null;
  return { policy: INVOICE_CALCULATION_POLICY, currency: 'EUR', lines, taxBreakdown, subtotalAmount: fixed(net, 2), taxAmount: fixed(tax, 2), totalAmount: fixed(net + tax, 2) };
}
