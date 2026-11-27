import { documentCommercialTotals, storedDocumentAdjustment } from '@bauplan/common';
import { Prisma } from '@bauplan/database';
export function invoiceDocumentAdjustment(invoice: { items: Array<{ quantity: unknown; unitPrice: unknown; taxRate: unknown; metadata?: unknown }>; subtotalAmount: unknown; taxAmount: unknown; totalAmount: unknown; taxTreatment: string }) {
  const adjustment = storedDocumentAdjustment(invoice.items);
  if (!adjustment) return null;
  const rate = Number(invoice.items[0]?.taxRate);
  if (invoice.items.some(line => Number(line.taxRate) !== rate) || (invoice.taxTreatment === 'REVERSE_CHARGE_13B' && rate !== 0)) throw new Error('invoice_adjustment_needs_review');
  const totals = documentCommercialTotals(invoice.items, rate, adjustment);
  for (const field of ['subtotalAmount', 'taxAmount', 'totalAmount'] as const) {
    if (!new Prisma.Decimal(String(invoice[field])).eq(totals[field])) throw new Error('invoice_adjustment_needs_review');
  }
  return totals.documentAdjustment;
}
