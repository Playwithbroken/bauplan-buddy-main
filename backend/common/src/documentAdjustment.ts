// Shared by the browser and services. No floating-point arithmetic or DB access.
export type DocumentAdjustment = { type: 'discount' | 'surcharge'; mode: 'percent' | 'fixed'; value: number; reason: string };
export type DocumentAdjustmentSummary = DocumentAdjustment & { baseAmount: string; amount: string };
export const GROUPED_VAT_V1 = 'GROUPED_VAT_V1';
export const documentAdjustmentLabel = (value: DocumentAdjustment) => `${value.reason}${value.mode === 'percent' ? ` (${value.value.toLocaleString('de-DE', { maximumFractionDigits: 2 })} %)` : ''}`;
export class DocumentAdjustmentError extends Error { constructor() { super('document_adjustment_invalid'); } }
const invalid = (): never => { throw new DocumentAdjustmentError(); };
const object = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : invalid();
const scales = { 2: 100n, 4: 10000n, 8: 100000000n };
const decimal = (value: unknown, places: 2 | 4 | 8, max: bigint): bigint => {
  let text = String(value);
  if (text.includes('e')) {
    const scientific = /^(\d+)(?:\.(\d+))?e([+-]?\d+)$/.exec(text);
    if (!scientific || Math.abs(Number(scientific[3])) > 20) return invalid();
    const digits = scientific[1] + (scientific[2] || '');
    const point = scientific[1].length + Number(scientific[3]);
    text = point <= 0 ? `0.${'0'.repeat(-point)}${digits}` : point >= digits.length ? digits + '0'.repeat(point - digits.length) : `${digits.slice(0, point)}.${digits.slice(point)}`;
  }
  if (!/^\d+(?:\.\d+)?$/.test(text)) return invalid();
  const [whole, fraction = ''] = text.split('.');
  if (whole.length > 15 || fraction.length > places) return invalid();
  const result = BigInt(whole) * scales[places] + BigInt(fraction.padEnd(places, '0'));
  return result <= max ? result : invalid();
};
const money = (cents: bigint) => `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`;
const halfUp = (value: bigint, divisor: bigint) => (value + divisor / 2n) / divisor;
export function parseDocumentAdjustment(value: unknown): DocumentAdjustment | null {
  if (value == null) return null;
  const row = object(value);
  if (Object.keys(row).some(key => !['type', 'mode', 'value', 'reason'].includes(key)) || typeof row.type !== 'string' || !['discount', 'surcharge'].includes(row.type) || typeof row.mode !== 'string' || !['percent', 'fixed'].includes(row.mode)
    || typeof row.value !== 'number' || !Number.isFinite(row.value) || typeof row.reason !== 'string' || !row.reason.trim() || row.reason.trim().length > 100 || /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(row.reason)) return invalid();
  const max = row.mode === 'fixed' ? 100000000000000n : row.type === 'discount' ? 10000n : 100000n;
  const cents = decimal(row.value, 2, max);
  return cents === 0n ? null : { type: row.type as DocumentAdjustment['type'], mode: row.mode as DocumentAdjustment['mode'], value: row.value, reason: row.reason.trim() };
}
// Until a dedicated DB column is introduced, this reserved, server-written field
// is repeated on EVERY item. Never guess a document term from one arbitrary row.
export function storedDocumentAdjustment(lines: Array<{ metadata?: unknown }>): DocumentAdjustment | null {
  let expected: string | undefined; let result: DocumentAdjustment | null = null;
  for (const line of lines) {
    const metadata = line.metadata && typeof line.metadata === 'object' && !Array.isArray(line.metadata) ? line.metadata as Record<string, unknown> : {};
    const current = parseDocumentAdjustment(metadata.documentAdjustment);
    const key = JSON.stringify(current);
    if (expected !== undefined && expected !== key) return invalid();
    expected = key; result = current;
  }
  return result;
}
export function documentCommercialTotals(lines: Array<{ quantity: unknown; unitPrice: unknown }>, rate: number, input?: unknown, vatCalculation?: typeof GROUPED_VAT_V1) {
  if (!lines.length || lines.length > 500 || typeof rate !== 'number' || !Number.isFinite(rate)) return invalid();
  const taxRate = decimal(rate, 2, 10000n);
  const nets = lines.map(line => {
    const quantity = decimal(line.quantity, 8, 100000000000000000n);
    if (quantity === 0n) return invalid();
    const price = decimal(line.unitPrice, 4, 10000000000000000n);
    return halfUp(quantity * price, 10000000000n);
  });
  const base = nets.reduce((sum, net) => sum + net, 0n);
  if (base > 100000000000000n) return invalid();
  const adjustment = parseDocumentAdjustment(input);
  const adjustmentCents = adjustment ? adjustment.mode === 'fixed' ? decimal(adjustment.value, 2, 100000000000000n) : halfUp(base * decimal(adjustment.value, 2, 100000n), 10000n) : 0n;
  const subtotal = base + (adjustment?.type === 'discount' ? -adjustmentCents : adjustmentCents);
  if (subtotal < 0n || subtotal > 100000000000000n || (base === 0n && adjustmentCents > 0n)) return invalid();
  // Allocate the rounded document amount proportionally for later cost analysis.
  // Largest remainder; ties follow saved position order. Original prices stay intact.
  const allocated = !adjustment || base === 0n ? [...nets] : nets.map(net => net * subtotal / base);
  let remaining = subtotal - allocated.reduce((sum, net) => sum + net, 0n);
  if (remaining > 0n) {
    const order = nets.map((net, index) => ({ index, remainder: net * subtotal % base })).sort((a, b) => a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1);
    for (const entry of order) { if (remaining === 0n) break; allocated[entry.index]++; remaining--; }
  }
  // Older unadjusted snapshots used row rounding. New documents use their entire taxable base.
  const tax = adjustment || vatCalculation === GROUPED_VAT_V1
    ? halfUp(subtotal * taxRate, 10000n)
    : allocated.reduce((sum, net) => sum + halfUp(net * taxRate, 10000n), 0n);
  return { netAmounts: nets.map(money), allocatedNetAmounts: allocated.map(money), positionSubtotalAmount: money(base), subtotalAmount: money(subtotal), taxAmount: money(tax), totalAmount: money(subtotal + tax),
    documentAdjustment: adjustment ? { ...adjustment, baseAmount: money(base), amount: money(adjustmentCents) } as DocumentAdjustmentSummary : null };
}
