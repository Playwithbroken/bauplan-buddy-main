import { isDeepStrictEqual } from 'node:util';
import { calculateInvoiceV1, type InvoiceCalculation } from '@bauplan/common';
import { Prisma } from '@bauplan/database';
import { orderedInvoiceItems } from './orderPosition';

export type InvoiceCalculationSnapshot = Omit<InvoiceCalculation, 'lines'> & { lines: Array<InvoiceCalculation['lines'][number] & { itemId: string }> };
export function freezeInvoiceCalculation(calculation: InvoiceCalculation, itemIds: readonly string[]): InvoiceCalculationSnapshot {
  if (itemIds.length !== calculation.lines.length || new Set(itemIds).size !== itemIds.length || itemIds.some(id => !id)) throw new Error('invoice_calculation_invalid');
  return { ...calculation, lines: calculation.lines.map((line, index) => ({ ...line, itemId: itemIds[index] })) };
}

/** NULL means legacy, not an invitation to guess/backfill a policy. A versioned
 * snapshot must match its saved rows and headers exactly before any presentation.
 */
export function savedInvoiceCalculation<T extends { id: string; quantity: unknown; unitPrice: unknown; taxRate: unknown; metadata?: unknown }>(invoice: {
  calculationSnapshot?: unknown; currency: string; subtotalAmount: unknown; taxAmount: unknown; totalAmount: unknown; items: T[];
}): { items: T[]; calculation: InvoiceCalculationSnapshot | null } {
  if (invoice.calculationSnapshot == null) return { items: orderedInvoiceItems(invoice.items), calculation: null };
  const snapshot = invoice.calculationSnapshot as InvoiceCalculationSnapshot;
  const invalid = (): never => { throw new Error('invoice_calculation_snapshot_invalid'); };
  if (!Array.isArray(snapshot?.lines) || snapshot.lines.length !== invoice.items.length) return invalid();
  const byId = new Map(invoice.items.map(item => [item.id, item]));
  const ids = snapshot.lines.map(line => line?.itemId);
  if (byId.size !== ids.length || new Set(ids).size !== ids.length || ids.some(id => !byId.has(id))) return invalid();
  const items = ids.map(id => byId.get(id)!);
  const actual = calculateInvoiceV1(items.map(item => ({ quantity: String(item.quantity), unitPrice: String(item.unitPrice), taxRate: String(item.taxRate) })), invoice.currency);
  if (!actual || !isDeepStrictEqual(snapshot, freezeInvoiceCalculation(actual, ids))) return invalid();
  for (const key of ['subtotalAmount', 'taxAmount', 'totalAmount'] as const) {
    try { if (!new Prisma.Decimal(String(invoice[key])).equals(snapshot[key])) return invalid(); } catch { return invalid(); }
  }
  return { items, calculation: snapshot };
}
