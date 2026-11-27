// Legacy invoices have no explicit position metadata; retain their original order.
// New AB-derived lines carry an exact saved position so DB query order is irrelevant.
export function orderedInvoiceItems<T extends { metadata?: any }>(items: T[]): T[] {
  if (!items.length || !items.every(item => Number.isSafeInteger(item.metadata?.customerOrderPosition) && item.metadata.customerOrderPosition > 0)) return items;
  return [...items].sort((a, b) => a.metadata.customerOrderPosition - b.metadata.customerOrderPosition);
}
