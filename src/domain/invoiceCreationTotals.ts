import { calculateInvoiceV1 } from '../../backend/common/src/invoiceCalculation';
export { calculateInvoiceV1, INVOICE_CALCULATION_POLICY } from '../../backend/common/src/invoiceCalculation';

/** Legacy preview only: quantity × price, tax per raw
 * line, sum first and round only the displayed result. Never reuse a line's
 * already rounded `total`, and never persist the preview as server authority.
 * Nonnegative project invoices only; not credits or a new tax policy.
 */
type Decimal = { coefficient: bigint; scale: number };
type Input = { quantity: number; unitPrice: number; taxRate: number };
const zero = (): Decimal => ({ coefficient: 0n, scale: 0 });
// Avoid exponentiation downleveling to Math.pow(BigInt, BigInt) in older TS targets.
const power = (places: number) => BigInt(`1${'0'.repeat(places)}`);
function decimal(value: number): Decimal {
  const [mantissa, exponent = '0'] = String(value).toLowerCase().split('e');
  const [whole, fraction = ''] = mantissa.split('.'); const scale = fraction.length - Number(exponent);
  const coefficient = BigInt(whole + fraction);
  return scale < 0 ? { coefficient: coefficient * power(-scale), scale: 0 } : { coefficient, scale };
}
function add(left: Decimal, right: Decimal): Decimal {
  const scale = Math.max(left.scale, right.scale);
  return { coefficient: left.coefficient * power(scale - left.scale) + right.coefficient * power(scale - right.scale), scale };
}
const multiply = (left: Decimal, right: Decimal): Decimal => ({ coefficient: left.coefficient * right.coefficient, scale: left.scale + right.scale });
function displayed(value: Decimal): number {
  const cents = value.scale <= 2 ? value.coefficient * power(2 - value.scale) : (value.coefficient + 5n * power(value.scale - 3)) / power(value.scale - 2);
  const digits = cents.toString().padStart(3, '0'); return Number(`${digits.slice(0, -2)}.${digits.slice(-2)}`);
}
export function legacyInvoiceCreationTotals(positions: readonly Input[]) {
  if (positions.length > 500 || positions.some(position => !position || ![position.quantity, position.unitPrice, position.taxRate].every(value => typeof value === 'number' && Number.isFinite(value))
    || position.quantity <= 0 || position.quantity > 1_000_000_000 || position.unitPrice < 0 || position.unitPrice > 1_000_000_000_000 || position.taxRate < 0 || position.taxRate > 100)) return null;
  let subtotal = zero(), taxAmount = zero(); const rates = new Map<number, Decimal>();
  for (const position of positions) {
    const line = multiply(decimal(position.quantity), decimal(position.unitPrice));
    const tax = multiply(line, decimal(position.taxRate)); tax.scale += 2;
    subtotal = add(subtotal, line); taxAmount = add(taxAmount, tax);
    rates.set(position.taxRate, add(rates.get(position.taxRate) || zero(), tax));
  }
  return { subtotal: displayed(subtotal), taxAmount: displayed(taxAmount), total: displayed(add(subtotal, taxAmount)),
    taxBreakdown: [...rates.entries()].sort(([left], [right]) => left - right).map(([rate, amount]) => ({ rate, amount: displayed(amount) })) };
}

/** Preview for NEW direct central EUR invoices. Saved server amounts are authoritative. */
export function invoiceCreationTotals(positions: readonly Input[]) {
  if (!positions.length) return { subtotal: 0, taxAmount: 0, total: 0, taxBreakdown: [] };
  const calculation = calculateInvoiceV1(positions);
  return calculation ? { subtotal: Number(calculation.subtotalAmount), taxAmount: Number(calculation.taxAmount), total: Number(calculation.totalAmount),
    taxBreakdown: calculation.taxBreakdown.map(group => ({ rate: Number(group.rate), amount: Number(group.taxAmount) })) } : null;
}
