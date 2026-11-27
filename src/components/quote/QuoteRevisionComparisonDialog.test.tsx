import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QuoteRevisionComparisonDialog } from './QuoteRevisionComparisonDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { quotesApi, type Quote } from '@/services/api/quotes.api';

let account = { id: 'user-a', organizationId: 'company-a' }; let role = 'USER';
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: account, hasRole: (roles: string[]) => roles.includes(role) }) }));
jest.mock('@/services/api/quotes.api', () => ({ quotesApi: { getById: jest.fn(), update: jest.fn(), createRevision: jest.fn() } }));
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
let original: Quote; let revision: Quote;
const props = () => ({ quoteId: 'revision-a', open: true, onOpenChange: jest.fn() });
const show = (value = props()) => render(<DialogManagerProvider><QuoteRevisionComparisonDialog {...value} /></DialogManagerProvider>);
beforeEach(() => {
  jest.clearAllMocks(); account = { id: 'user-a', organizationId: 'company-a' }; role = 'USER';
  original = { id: 'original-a', number: 'ANG-001', customerId: 'customer-a', customerName: 'Muster GmbH', projectName: 'Halle A', currency: 'EUR', amount: 250, status: 'sent', date: '2026-10-08', validUntil: '', createdAt: '2026-10-08T10:00:00.000Z', updatedAt: '2026-10-08T11:00:00.000Z', nextRevision: { targetQuoteId: 'revision-a', targetNumber: 'ANG-002' }, positions: [{ id: 'source-a', title: 'Geländer', description: 'Fertigung', quantity: 2, unit: 'm', unitPrice: 100, total: 200 }, { id: 'source-b', description: 'Montage', quantity: 1, unit: 'Std.', unitPrice: 50, total: 50 }] };
  revision = { ...original, id: 'revision-a', number: 'ANG-002', amount: 270, status: 'draft', editable: true, nextRevision: null, updatedAt: '2026-10-09T10:00:00.000Z', positions: [{ ...original.positions[0], id: 'target-a', unitPrice: 110, total: 220 }, { ...original.positions[1], id: 'target-b' }], previousRevision: { sourceQuoteId: original.id, sourceNumber: original.number, sourceVersion: original.updatedAt, reason: 'Kundenrücksprache', createdAt: '2026-10-09T09:00:00.000Z', positionLinks: [{ sourceItemId: 'source-a', targetItemId: 'target-a' }, { sourceItemId: 'source-b', targetItemId: 'target-b' }] } };
  jest.mocked(quotesApi.getById).mockImplementation(async id => id === revision.id ? revision : original);
});
it('loads linked central records and shows net delta and changes without a write or approval action', async () => {
  show(); await screen.findByText('+20,00 €'); expect(quotesApi.getById).toHaveBeenNthCalledWith(1, 'revision-a'); expect(quotesApi.getById).toHaveBeenNthCalledWith(2, 'original-a');
  expect(screen.getByText('Geändert: Abrechnungs-EP netto (€)')).toBeInTheDocument(); expect(screen.getByText('Geändert: 1')).toBeInTheDocument();
  expect(screen.getByText(/Ungespeicherte Änderungen/)).toBeInTheDocument(); expect(quotesApi.update).not.toHaveBeenCalled(); expect(quotesApi.createRevision).not.toHaveBeenCalled(); expect(screen.queryByRole('button', { name: /freigeben|genehmigen|speichern/i })).not.toBeInTheDocument();
});
it('only changed positions are shown initially and unchanged ones are explicitly expandable', async () => {
  show(); await screen.findByText('+20,00 €'); const section = screen.getByRole('region', { name: 'Positionsvergleich' });
  expect(within(section).queryByText('Montage')).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('checkbox', { name: 'Nur geänderte Positionen' })); expect(within(section).getAllByText('Montage')).toHaveLength(3);
});
it('missing legacy mapping shows an honest limitation, not a guessed comparison', async () => {
  revision.previousRevision!.positionLinks = null; show(); expect(await screen.findByRole('alert')).toHaveTextContent('Positionszuordnung'); expect(screen.queryByText('Differenz netto')).not.toBeInTheDocument(); expect(quotesApi.update).not.toHaveBeenCalled();
});
it('a wrong customer or inconsistent money is not presented as reliable figures', async () => {
  revision.customerId = 'foreign'; const first = show(); expect(await screen.findByRole('alert')).toHaveTextContent('verknüpft'); first.unmount(); revision.customerId = original.customerId; revision.amount = 999;
  show(); expect(await screen.findByRole('alert')).toHaveTextContent('nicht eindeutig geprüft'); expect(screen.queryByText('Differenz netto')).not.toBeInTheDocument();
});
it('network failure is retryable and refreshing loads a new saved version without writing', async () => {
  jest.mocked(quotesApi.getById).mockRejectedValueOnce(new Error('network')); show(); await screen.findByRole('alert'); fireEvent.click(screen.getByRole('button', { name: 'Erneut laden' })); await screen.findByText('+20,00 €');
  revision = { ...revision, amount: 280, updatedAt: '2026-10-09T11:00:00.000Z', positions: [{ ...revision.positions[0], unitPrice: 115, total: 230 }, revision.positions[1]] };
  fireEvent.click(screen.getByRole('button', { name: 'Stand aktualisieren' })); await screen.findByText('+30,00 €'); expect(quotesApi.update).not.toHaveBeenCalled(); expect(quotesApi.createRevision).not.toHaveBeenCalled();
});
it('guests make no request and late loads cannot cross an account change', async () => {
  role = 'GUEST'; const denied = show(); expect(screen.getByRole('alert')).toHaveTextContent('Keine Berechtigung'); expect(quotesApi.getById).not.toHaveBeenCalled(); denied.unmount(); role = 'USER';
  let resolve!: (value: Quote) => void; jest.mocked(quotesApi.getById).mockReturnValueOnce(new Promise(done => { resolve = done; })).mockRejectedValueOnce(new Error('new firm unavailable'));
  const callbacks = props(); const view = show(callbacks); account = { id: 'user-b', organizationId: 'company-b' }; view.rerender(<DialogManagerProvider><QuoteRevisionComparisonDialog {...callbacks} /></DialogManagerProvider>);
  await screen.findByRole('alert'); await act(async () => resolve(revision)); expect(screen.queryByText('+20,00 €')).not.toBeInTheDocument(); expect(quotesApi.getById).toHaveBeenCalledTimes(2);
});
it('invalid linked IDs are refused before a second request and closing a load drops its late response', async () => {
  revision.previousRevision!.sourceQuoteId = '../invoices'; const first = show(); await screen.findByRole('alert'); expect(quotesApi.getById).toHaveBeenCalledTimes(1); first.unmount();
  jest.clearAllMocks(); let resolve!: (value: Quote) => void; jest.mocked(quotesApi.getById).mockReturnValueOnce(new Promise(done => { resolve = done; })); const view = show(); view.unmount(); await act(async () => resolve(revision)); expect(quotesApi.getById).toHaveBeenCalledTimes(1);
});
it('unchanged content has a clear empty state and the reader can close normally', async () => {
  revision.amount = original.amount; revision.positions[0] = { ...revision.positions[0], unitPrice: 100, total: 200 };
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  try {
    const callbacks = props(); show(callbacks); await screen.findByText(/Der gespeicherte Angebotsinhalt ist unverändert/); expect(screen.getByText(/Keine Positionsänderungen/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Nur geänderte Positionen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    await waitFor(() => expect(callbacks.onOpenChange).toHaveBeenCalledWith(false)); expect(confirm).not.toHaveBeenCalled();
  } finally { confirm.mockRestore(); }
});
