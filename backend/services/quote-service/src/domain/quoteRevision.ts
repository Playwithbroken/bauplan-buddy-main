import { QuoteEditError } from './quoteDraft';

export type QuoteRevisionInput = { expectedUpdatedAt: string; idempotencyKey: string; reason: string };

export function parseQuoteRevisionInput(input: unknown): QuoteRevisionInput {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new QuoteEditError('quote_revision_input_invalid');
  const value = input as Record<string, unknown>;
  if (Object.keys(value).some(key => !['expectedUpdatedAt', 'idempotencyKey', 'reason', 'confirmation'].includes(key)) || value.confirmation !== 'CREATE_QUOTE_REVISION') throw new QuoteEditError('quote_revision_input_invalid');
  if (typeof value.expectedUpdatedAt !== 'string' || !Number.isFinite(Date.parse(value.expectedUpdatedAt)) || new Date(value.expectedUpdatedAt).toISOString() !== value.expectedUpdatedAt) throw new QuoteEditError('quote_revision_input_invalid');
  if (typeof value.idempotencyKey !== 'string' || !/^[A-Za-z0-9_-]{8,120}$/.test(value.idempotencyKey)) throw new QuoteEditError('quote_revision_input_invalid');
  if (typeof value.reason !== 'string' || !value.reason.trim() || value.reason.trim().length > 500 || /[\u0000-\u001f\u007f\u0085\u2028\u2029]/.test(value.reason)) throw new QuoteEditError('quote_revision_input_invalid');
  return { expectedUpdatedAt: value.expectedUpdatedAt, idempotencyKey: value.idempotencyKey, reason: value.reason.trim() };
}

export function isQuoteRevisable(quote: { status: string; projects?: unknown[]; dispatches?: unknown[]; customerOrderConfirmation?: unknown; nextRevision?: unknown }): boolean {
  return !quote.projects?.length && !quote.customerOrderConfirmation && !quote.nextRevision &&
    (quote.status === 'SENT' || quote.status === 'REJECTED' || (quote.status === 'DRAFT' && Boolean(quote.dispatches?.length)));
}

export function assertQuoteRevisable(quote: Parameters<typeof isQuoteRevisable>[0] & { updatedAt: Date }, expectedUpdatedAt: string) {
  if (quote.nextRevision) throw new QuoteEditError('quote_revision_already_exists', 409);
  if (!isQuoteRevisable(quote)) throw new QuoteEditError('quote_revision_not_allowed', 409);
  if (quote.updatedAt.toISOString() !== expectedUpdatedAt) throw new QuoteEditError('quote_revision_conflict', 409);
}
