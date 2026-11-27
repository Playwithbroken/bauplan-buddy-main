export type QuoteRevisionPdfReference = { sourceNumber: string; createdAt: string };
export type QuoteRevisionPdfNote = { title: string; text: string };
export class QuoteRevisionReferenceError extends Error {
  constructor() { super('quote_revision_reference_invalid'); }
}
const numberText = (value: unknown): string => {
  if (typeof value !== 'string' || !value || value.trim() !== value || value.length > 128 || /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(value)) throw new QuoteRevisionReferenceError();
  return value;
};

/** Whitelists customer-safe receipt fields. Internal reasons, actors and IDs never leave here. */
export function quoteRevisionPdfReference(value: unknown, ownNumber?: string): QuoteRevisionPdfReference | undefined {
  if (value == null) return undefined;
  if (typeof value !== 'object' || Array.isArray(value)) throw new QuoteRevisionReferenceError();
  const receipt = value as Record<string, unknown>;
  const sourceNumber = numberText(receipt.sourceNumber);
  if (sourceNumber === ownNumber) throw new QuoteRevisionReferenceError();
  if (receipt.createdAt instanceof Date && !Number.isFinite(receipt.createdAt.getTime())) throw new QuoteRevisionReferenceError();
  const createdAt = receipt.createdAt instanceof Date ? receipt.createdAt.toISOString() : receipt.createdAt;
  if (typeof createdAt !== 'string' || !Number.isFinite(Date.parse(createdAt)) || new Date(createdAt).toISOString() !== createdAt) throw new QuoteRevisionReferenceError();
  return { sourceNumber, createdAt };
}

export function quoteRevisionPdfNotes(number: string, previous?: unknown, next?: unknown): QuoteRevisionPdfNote[] {
  const notes: QuoteRevisionPdfNote[] = [];
  if (next != null) {
    if (typeof next !== 'object' || Array.isArray(next)) throw new QuoteRevisionReferenceError();
    const targetNumber = numberText((next as Record<string, unknown>).targetNumber);
    if (targetNumber === number) throw new QuoteRevisionReferenceError();
    notes.push({ title: 'ERSETZTES ORIGINAL - Nur zur Dokumentation', text: `Dieses Angebot wurde durch Angebot ${targetNumber} ersetzt. Bitte verwenden Sie für eine Beauftragung den aktuellen Angebotsstand.` });
  }
  const reference = quoteRevisionPdfReference(previous, number);
  if (reference) {
    const date = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin' }).format(new Date(reference.createdAt));
    notes.push({ title: 'Überarbeitetes Angebot', text: `Dieses Angebot ersetzt Angebot ${reference.sourceNumber}. Revision angelegt am ${date}.` });
  }
  return notes;
}
