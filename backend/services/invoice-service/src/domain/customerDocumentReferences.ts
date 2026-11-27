export type CustomerDocumentReferences = { customerOrderNumber?: string; customerReference?: string };

// Order-specific references, never defaults taken from mutable customer master data.
// Omit empty fields so historical request/snapshot hashes remain compatible.
export function parseCustomerDocumentReferences(value: CustomerDocumentReferences | Record<string, unknown>): CustomerDocumentReferences | null {
  const result: CustomerDocumentReferences = {};
  for (const [field, maximum] of [['customerOrderNumber', 100], ['customerReference', 150]] as const) {
    const entry = value[field];
    if (entry == null) continue;
    if (typeof entry !== 'string' || /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(entry) || entry.trim().length > maximum) return null;
    if (entry.trim()) result[field] = entry.trim();
  }
  return result;
}

export function confirmationCustomerForInvoice(snapshot: CustomerDocumentReferences & { customer: Record<string, unknown> }) {
  const references = parseCustomerDocumentReferences(snapshot);
  if (!references) throw new Error('Invalid saved customer document references');
  return { ...snapshot.customer, ...references };
}
