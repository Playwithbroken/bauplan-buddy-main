import { act, renderHook } from '@testing-library/react';
import { useQuotesPageState } from './useQuotesPageState';
import type { QuoteFormData } from '@/components/forms/EnhancedQuoteCreation';
const create = jest.fn();
const query: { data: import('@/services/api/quotes.api').Quote[]; error: null; refetch: jest.Mock } = { data: [], error: null, refetch: jest.fn() };
jest.mock('@/hooks/api/useQuotes', () => ({ useQuotes: () => query, useCreateQuote: () => ({ mutateAsync: create }) }));
jest.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: jest.fn() }) }));
jest.mock('@/hooks/useWorkflowDocumentUpload', () => ({ useWorkflowDocumentUpload: () => ({ inputProps: {}, startUpload: jest.fn(), uploadedDocuments: [], isUploadingForKey: () => false }) }));
jest.mock('react-router-dom', () => ({ useLocation: () => ({ pathname: '/quotes' }), useNavigate: () => jest.fn() }));
jest.mock('@/utils/env', () => ({ isDevelopment: () => false, getEnvVar: () => undefined }));
const input: QuoteFormData & { id: string; number: string } = { id: 'local-draft', number: 'local-number', customer: { id: 'customer-1', name: 'Kunde', company: 'Kunde GmbH', email: '', phone: '', address: '' }, projectName: 'Halle', projectAddress: '', validUntil: '2026-10-31', positions: [{ id: 'local-position', position: 1, title: 'Montage', description: 'Befestigung', quantity: 2, unit: 'm', unitPrice: 100, total: 180, category: 'Stahl', discount: 10 }], notes: '', terms: '', taxRate: 19, discountType: 'none', discountValue: 0 };
beforeEach(() => { create.mockReset(); query.data = []; });
it('the central creation path saves the reduced EP instead of losing the form discount', async () => {
  create.mockResolvedValue({}); const { result } = renderHook(useQuotesPageState);
  await act(() => result.current.handleQuoteCreated(input));
  expect(create).toHaveBeenCalledTimes(1); expect(create.mock.calls[0][0].positions[0]).toMatchObject({ unitPrice: 90, total: 180, priceAdjustment: { type: 'discount', baseUnitPrice: 100, percent: 10 } });
  expect(create.mock.calls[0][0].positions[0]).not.toHaveProperty('id');
});
it('carries the whole-document discount separately from reduced position prices', async () => {
  create.mockResolvedValue({});
  const { result } = renderHook(useQuotesPageState);
  await act(() => result.current.handleQuoteCreated({ ...input, discountType: 'percentage', discountValue: 5 }));
  expect(create.mock.calls[0][0]).toMatchObject({ documentAdjustment: { type: 'discount', mode: 'percent', value: 5, reason: 'Gesamtbeleg-Nachlass' }, positions: [{ unitPrice: 90, total: 180 }] });
});
it('rejects a fixed document discount above the rounded position sum', async () => {
  const { result } = renderHook(useQuotesPageState);
  await expect(result.current.handleQuoteCreated({ ...input, discountType: 'fixed', discountValue: 180.01 })).rejects.toThrow('Gesamtbeleg'); expect(create).not.toHaveBeenCalled();
});
it('retains original/revision links in the list but counts only current alternatives in analytics', () => {
  const source: import('@/services/api/quotes.api').Quote = { id: 'source-a', number: 'ANG-001', customerId: 'customer-a', customerName: 'Kunde', projectName: 'Halle', amount: 200, status: 'sent', date: '2026-10-08', validUntil: '', createdAt: '2026-10-08T10:00:00.000Z', updatedAt: '2026-10-08T10:00:00.000Z', positions: [], superseded: true, nextRevision: { targetQuoteId: 'revision-a', targetNumber: 'ANG-002' } };
  query.data = [source, { ...source, id: 'revision-a', number: 'ANG-002', status: 'draft', amount: 190, superseded: false, nextRevision: null, previousRevision: { sourceQuoteId: source.id, sourceNumber: source.number, sourceVersion: source.updatedAt, reason: 'Kundenwunsch', createdAt: source.createdAt } }];
  const { result } = renderHook(useQuotesPageState); expect(result.current.quotes).toHaveLength(2); expect(result.current.quotes[0].nextRevision?.targetQuoteId).toBe('revision-a'); expect(result.current.analytics.totalQuotes).toBe(1); expect(result.current.analytics.totalValue).toBe(190); expect(result.current.analytics.sentValue).toBe(0);
});
