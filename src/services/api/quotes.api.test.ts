import { quotesApi } from './quotes.api';
const patch = jest.fn();
const post = jest.fn();
jest.mock('@/services/apiClient', () => ({ apiClient: { patch: (...args: unknown[]) => patch(...args), post: (...args: unknown[]) => post(...args) } }));
beforeEach(() => { patch.mockReset(); post.mockReset(); });
it('draft editing unwraps server data and disables ambiguous write retries', async () => {
  const data = { expectedUpdatedAt: '2026-10-08T12:00:00.000Z', projectName: 'Halle', validUntil: null, positions: [{ id: 'position-1', description: 'Montage', quantity: 2, unit: 'm', unitPrice: 90, total: 180, priceAdjustment: { type: 'discount' as const, baseUnitPrice: 100, percent: 10 } }] };
  patch.mockResolvedValue({ data: { id: 'quote-1', amount: 180 } });
  expect(await quotesApi.update('quote-1', data)).toEqual({ id: 'quote-1', amount: 180 });
  expect(patch).toHaveBeenCalledWith('/quotes/quote-1', data, { retries: 0 });
});
it('propagates a failed update without automatic resubmission', async () => {
  const error = new Error('quote_revision_conflict'); patch.mockRejectedValue(error);
  await expect(quotesApi.update('quote-1', { status: 'accepted', expectedUpdatedAt: '2026-10-08T12:00:00.000Z' })).rejects.toBe(error);
  expect(patch).toHaveBeenCalledTimes(1);
});
it('creates a central revision with explicit confirmation and no implicit retries', async () => {
  const payload = { expectedUpdatedAt: '2026-10-09T10:00:00.000Z', idempotencyKey: 'safe-request-key', reason: 'Kundenwunsch', confirmation: 'CREATE_QUOTE_REVISION' as const };
  post.mockResolvedValue({ data: { id: 'revision-a' }, replayed: false }); expect(await quotesApi.createRevision('quote-a', payload)).toEqual({ id: 'revision-a' });
  expect(post).toHaveBeenCalledWith('/quotes/quote-a/revisions', payload, { retries: 0 });
});
