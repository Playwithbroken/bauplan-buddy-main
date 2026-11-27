jest.mock('./QuotePresence',()=>({QuotePresence:({children}:any)=>children,QuotePresenceField:({children}:any)=>children,QuotePositionPresence:({children}:any)=>children}));
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QuoteDraftEditDialog } from './QuoteDraftEditDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { quotesApi, type Quote } from '@/services/api/quotes.api';
import { ApiError } from '@/services/apiClient';

let account = { id: 'employee-a', organizationId: 'company-a' };
let allowed = true;
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: account, hasRole: () => allowed }) }));
jest.mock('@/services/api/quotes.api', () => ({ quotesApi: { getById: jest.fn(), update: jest.fn() } }));
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
// Callback/permission double only; real Radix keyboard/focus/geometry are verified by the UI laboratory.
jest.mock('@/components/ui/dropdown-menu', () => {
  const React = jest.requireActual('react'); const Menu = React.createContext({ open: false, toggle: () => {}, close: () => {} });
  return {
    DropdownMenu: ({ children }: { children: React.ReactNode }) => { const [open, setOpen] = React.useState(false); return <Menu.Provider value={{ open, toggle: () => setOpen((value: boolean) => !value), close: () => setOpen(false) }}>{children}</Menu.Provider>; },
    DropdownMenuTrigger: ({ children }: { children: React.ReactElement }) => { const menu = React.useContext(Menu); return React.cloneElement(children, { onClick: menu.toggle }); },
    DropdownMenuContent: ({ children }: { children: React.ReactNode }) => React.useContext(Menu).open ? <div role="menu">{children}</div> : null,
    DropdownMenuLabel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    DropdownMenuItem: ({ children, onSelect, ...props }: { children: React.ReactNode; onSelect: () => void }) => { const menu = React.useContext(Menu); return <button type="button" role="menuitem" {...props} onClick={() => { menu.close(); onSelect(); }}>{children}</button>; },
  };
});
const quote: Quote = { id: 'quote-a', number: 'ANG-2026-001', customerId: 'customer-a', customerName: 'Kunde A', projectName: 'Halle A', amount: 200, status: 'draft', date: '2026-10-08', validUntil: '2026-10-31', createdAt: '2026-10-08T10:00:00.000Z', updatedAt: '2026-10-08T12:00:00.000Z', editable: true,
  positions: [{ id: 'position-original', title: 'Geländer', description: 'Montage', quantity: 2, unit: 'm', unitPrice: 100, total: 200, category: 'Stahl', metadata: { calculationReference: {} as never } }] };
const fill = (label: string, value: string) => { const field = screen.getByLabelText(label); const details = field.closest('details'); if (details && !details.open) fireEvent.click(details.querySelector('summary')!); fireEvent.change(field, { target: { value } }); };
const rowAction = (index: number, action: 'nach oben' | 'nach unten' | 'entfernen') => { fireEvent.click(screen.getByRole('button', { name: `Aktionen für Position ${index}` })); return screen.getByRole('menuitem', { name: `Position ${index} ${action}` }); };
const props = () => ({ quoteId: quote.id, open: true, onOpenChange: jest.fn(), onSaved: jest.fn() });
const show = (value = props()) => render(<DialogManagerProvider><QuoteDraftEditDialog {...value} /></DialogManagerProvider>);
beforeAll(() => { let rowKey = 0; Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: () => `synthetic-new-row-${++rowKey}` }); });
beforeEach(() => { jest.clearAllMocks(); sessionStorage.clear(); account = { id: 'employee-a', organizationId: 'company-a' }; allowed = true; jest.mocked(quotesApi.getById).mockResolvedValue(quote); jest.mocked(quotesApi.update).mockResolvedValue({ ...quote, updatedAt: '2026-10-08T12:01:00.000Z' }); });
afterEach(() => jest.restoreAllMocks());

it('reopens the read-only LV source and highlights the difference without submitting source data', async () => {
  const tenderOrigin = { schemaVersion: 1, sourceLabel: 'Ausschreibung.x83', format: 'gaeb', method: 'dictation',
    ordinal: '0.03.02', title: 'Geländer', description: 'Stahl S235, RAL 7016', quantity: 12, unit: 'm', type: 'normal' } as const;
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, positions: [{ ...quote.positions[0], title: '0.03.02 · Geländer',
    description: tenderOrigin.description, quantity: 12, tenderOrigin }] });
  show();
  fireEvent.click(await screen.findByText('LV-Quelle · 0.03.02'));
  expect(screen.getByText('Ausschreibung.x83 · Über Diktat zugeordnet')).toBeVisible();
  expect(screen.getByText('LV-Menge 12 m')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled();
  fill('Menge 1', '10');
  expect(screen.getByText('Abweichend vom LV · Menge')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
  await waitFor(() => expect(quotesApi.update).toHaveBeenCalledTimes(1));
  const saved = jest.mocked(quotesApi.update).mock.calls[0][1].positions[0];
  expect(saved).toMatchObject({ id: 'position-original', quantity: 10 });
  expect(saved).not.toHaveProperty('tenderOrigin');
});

it('previews and explicitly saves one whole-document term without changing position prices', async () => {
  jest.mocked(quotesApi.update).mockResolvedValue({ ...quote, amount: 189.5, documentAdjustment: { type: 'discount', mode: 'percent', value: 5.25, reason: 'Nachlass Bauvorhaben' }, updatedAt: '2026-10-08T12:01:00.000Z' });
  show(); await screen.findByLabelText('Basispreis 1'); fill('Gesamtbeleg Art', 'discount'); fill('Gesamtbeleg Wert', '5,25'); fill('Gesamtbeleg Bezeichnung', 'Nachlass Bauvorhaben');
  expect(screen.getByText('189,50 €', { selector: 'output' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
  await waitFor(() => expect(quotesApi.update).toHaveBeenCalledTimes(1));
  expect(jest.mocked(quotesApi.update).mock.calls[0][1]).toMatchObject({ documentAdjustment: { type: 'discount', mode: 'percent', value: 5.25, reason: 'Nachlass Bauvorhaben' }, positions: [{ unitPrice: 100, total: 200 }] });
});
it('does not clear global draft input if the server acknowledges inconsistent money or a missing term', async () => {
  const callbacks = props(); show(callbacks); await screen.findByLabelText('Basispreis 1'); fill('Gesamtbeleg Art', 'discount'); fill('Gesamtbeleg Wert', '5');
  // Default response has a new revision, but still the old 200 EUR without the term.
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' })); await screen.findByText(/Speichern wurde nicht bestätigt/);
  expect(callbacks.onSaved).not.toHaveBeenCalled(); expect(callbacks.onOpenChange).not.toHaveBeenCalled(); expect(screen.getByLabelText('Gesamtbeleg Wert')).toHaveValue('5'); expect(sessionStorage.length).toBeGreaterThan(0);
});
it('reopens a saved global discount without doubling it and allows explicit removal', async () => {
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, amount: 190, documentAdjustment: { type: 'discount', mode: 'percent', value: 5, reason: 'Nachlass' } });
  show(); await screen.findByLabelText('Gesamtbeleg Wert'); expect(screen.getByText('190,00 €', { selector: 'output' })).toBeInTheDocument();
  fill('Gesamtbeleg Art', 'none'); expect(screen.getByText('200,00 €', { selector: 'output' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' })); await waitFor(() => expect(quotesApi.update).toHaveBeenCalled());
  expect(jest.mocked(quotesApi.update).mock.calls[0][1].documentAdjustment).toBeNull();
});
it('invalid or excessive document terms cannot be saved', async () => {
  show(); await screen.findByLabelText('Basispreis 1'); fill('Gesamtbeleg Art', 'discount'); fill('Gesamtbeleg Berechnung', 'fixed'); fill('Gesamtbeleg Wert', '200,01');
  expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled(); expect(quotesApi.update).not.toHaveBeenCalled();
  fill('Gesamtbeleg Wert', '200'); expect(screen.getByText('0,00 €', { selector: 'output' })).toBeInTheDocument();
  fill('Gesamtbeleg Bezeichnung', ''); expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled();
});

it('loads a fresh central draft and never writes simply by opening it', async () => {
  show(); await screen.findByLabelText('Basispreis 1');
  expect(quotesApi.getById).toHaveBeenCalledWith(quote.id);
  expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled();
  expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('Halle A');
  expect(quotesApi.update).not.toHaveBeenCalled();
});
it('saves effective prices and original IDs once, with a revision and no customer/provenance overwrite', async () => {
  let finish!: (value: Quote) => void;
  jest.mocked(quotesApi.update).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const callbacks = props(); show(callbacks); await screen.findByLabelText('Basispreis 1');
  fill('Preisanpassung 1', 'discount'); fill('Prozent 1', '10');
  expect(screen.getByText('180,00 €', { selector: 'output' })).toBeInTheDocument();
  const save = screen.getByRole('button', { name: 'Änderungen speichern' }); fireEvent.click(save); fireEvent.click(save);
  expect(quotesApi.update).toHaveBeenCalledTimes(1);
  const [id, payload] = jest.mocked(quotesApi.update).mock.calls[0];
  expect(id).toBe(quote.id); expect(payload).toMatchObject({ expectedUpdatedAt: quote.updatedAt, projectName: 'Halle A', validUntil: '2026-10-31', positions: [{ id: 'position-original', unitPrice: 90, total: 180, priceAdjustment: { type: 'discount', baseUnitPrice: 100, percent: 10 } }] });
  expect(payload).not.toHaveProperty('customerId'); expect(payload.positions?.[0]).not.toHaveProperty('metadata');
  expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeDisabled();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape', code: 'Escape' }); expect(callbacks.onOpenChange).not.toHaveBeenCalled();
  await act(async () => finish({ ...quote, amount: 180, updatedAt: '2026-10-08T12:01:00.000Z' }));
  expect(callbacks.onSaved).toHaveBeenCalledTimes(1); expect(callbacks.onOpenChange).toHaveBeenCalledWith(false); expect(sessionStorage.length).toBe(0);
});
it('uses an existing percentage basis without applying the discount a second time', async () => {
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, amount: 180, positions: [{ ...quote.positions[0], unitPrice: 90, total: 180, priceAdjustment: { type: 'discount', baseUnitPrice: 100, percent: 10 } }] });
  show(); await screen.findByLabelText('Basispreis 1');
  expect(screen.getByLabelText('Basispreis 1')).toHaveValue('100'); expect(screen.getByLabelText('Prozent 1')).toHaveValue('10');
  fill('Bauvorhaben', 'Halle B'); fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
  await waitFor(() => expect(quotesApi.update).toHaveBeenCalled()); expect(jest.mocked(quotesApi.update).mock.calls[0][1].positions?.[0].unitPrice).toBe(90);
});
it('keeps input on a conflict and checking the central stand does not replace it', async () => {
  jest.mocked(quotesApi.update).mockRejectedValue(new ApiError('quote_revision_conflict', 409, 'quote_revision_conflict'));
  show(); await screen.findByLabelText('Basispreis 1'); fill('Basispreis 1', '125');
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' })); await screen.findByText(/zwischenzeitlich geändert/);
  expect(screen.getByLabelText('Basispreis 1')).toHaveValue('125');
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, projectName: 'Anderer zentraler Stand', updatedAt: '2026-10-08T12:01:00.000Z' });
  fireEvent.click(screen.getByRole('button', { name: 'Aktuellen Stand prüfen' })); await screen.findByText(/Anderer zentraler Stand/);
  expect(screen.getByLabelText('Basispreis 1')).toHaveValue('125'); expect(quotesApi.update).toHaveBeenCalledTimes(1);
});
it('keeps the draft open if the server does not acknowledge a new revision', async () => {
  jest.mocked(quotesApi.update).mockResolvedValue(quote);
  const callbacks = props(); show(callbacks); await screen.findByLabelText('Basispreis 1'); fill('Bauvorhaben', 'Neue Eingabe');
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' })); await screen.findByText(/Speichern wurde nicht bestätigt/);
  expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('Neue Eingabe'); expect(callbacks.onSaved).not.toHaveBeenCalled(); expect(callbacks.onOpenChange).not.toHaveBeenCalled(); expect(sessionStorage.length).toBeGreaterThan(0);
});
it('guards dirty close, keeps the scoped session draft, and restores only explicitly', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  const callbacks = props(); const view = show(callbacks); await screen.findByLabelText('Basispreis 1');
  fill('Preisanpassung 1', 'surcharge'); fill('Prozent 1', '12,50');
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
  expect(confirm).toHaveBeenCalledWith(expect.stringContaining('ungespeicherte Eingaben')); expect(callbacks.onOpenChange).not.toHaveBeenCalled();
  view.unmount(); confirm.mockRestore();
  show(); await screen.findByLabelText('Basispreis 1'); await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' });
  expect(screen.getByLabelText('Preisanpassung 1')).toHaveValue('none');
  fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
  expect(screen.getByLabelText('Preisanpassung 1')).toHaveValue('surcharge'); expect(screen.getByLabelText('Prozent 1')).toHaveValue('12,50');
  expect(screen.getByText('225,00 €', { selector: 'output' })).toBeInTheDocument(); expect(quotesApi.update).not.toHaveBeenCalled();
});
it('never restores a stale session draft over a newer server revision', async () => {
  const view = show(); await screen.findByLabelText('Basispreis 1'); fill('Bauvorhaben', 'Alter Zwischenentwurf'); view.unmount();
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, projectName: 'Neuer zentraler Stand', updatedAt: '2026-10-08T13:00:00.000Z' });
  show(); await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' }); fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
  expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('Neuer zentraler Stand'); await screen.findByText(/nicht wiederherstellbar/); expect(quotesApi.update).not.toHaveBeenCalled();
});
it('rejects invalid percentages and preserves original IDs when positions move', async () => {
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, positions: [quote.positions[0], { ...quote.positions[0], id: 'second', title: 'Zweite Position' }] });
  show(); await screen.findByLabelText('Basispreis 1'); fill('Preisanpassung 1', 'discount'); fill('Prozent 1', '101');
  expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled(); fill('Prozent 1', '5');
  fireEvent.click(rowAction(1, 'nach unten')); fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
  await waitFor(() => expect(quotesApi.update).toHaveBeenCalled()); expect(jest.mocked(quotesApi.update).mock.calls[0][1].positions?.map(row => row.id)).toEqual(['second', 'position-original']);
});
it('ignores a late response after account changes and clears the old form', async () => {
  let finish!: (value: Quote) => void; jest.mocked(quotesApi.getById).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const value = props(); const view = show(value);
  account = { id: 'employee-b', organizationId: 'company-b' }; jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, projectName: 'Firma B' });
  view.rerender(<DialogManagerProvider><QuoteDraftEditDialog {...value} /></DialogManagerProvider>); await screen.findByLabelText('Bauvorhaben');
  await act(async () => finish(quote)); expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('Firma B'); expect(quotesApi.update).not.toHaveBeenCalled();
});
it('blocks guests without fetching and protects already communicated drafts', async () => {
  allowed = false; const view = show(); expect(screen.getByRole('alert')).toHaveTextContent('Keine Berechtigung'); expect(quotesApi.getById).not.toHaveBeenCalled(); view.unmount();
  allowed = true; jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, editable: false }); show(); await screen.findByText(/Dieser Beleg ist nicht mehr frei bearbeitbar/); expect(screen.queryByLabelText('Basispreis 1')).not.toBeInTheDocument();
});

it('groups the editor into four sections, one row menu and exactly one live footer total', async () => {
  show(); await screen.findByLabelText('Basispreis 1');
  for (const name of ['1. Auftrag und Kunde', '2. Positionen und Einzelpreise', '3. Konditionen des Gesamtbelegs', '4. Prüfen und speichern']) expect(screen.getByRole('heading', { name, exact: true })).toBeVisible();
  const position = screen.getByRole('region', { name: 'Position 1', exact: true }); expect(within(position).getAllByRole('button')).toHaveLength(1);
  expect(within(position).getByRole('heading', { name: 'Position 1', exact: true })).toHaveClass('text-sm');
  expect(screen.getByRole('button', { name: 'Aktionen für Position 1' })).toHaveTextContent('Mehr'); expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  const footer = screen.getByRole('button', { name: 'Änderungen speichern' }).closest('.dialog-footer'); expect(footer?.querySelectorAll('output')).toHaveLength(1); expect(footer?.querySelector('output')).toHaveTextContent('200,00 €');
  expect(screen.getByRole('region', { name: 'Angebotsbezug' })).toHaveTextContent('Kunde A'); expect(screen.queryByLabelText('Kunde')).not.toBeInTheDocument();
  expect(quotesApi.update).not.toHaveBeenCalled();
});
it('keeps optional price controls collapsed and treats native disclosures as reading rather than editing', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const value = props(); show(value); await screen.findByLabelText('Basispreis 1');
  const rowDetails = screen.getByText('Preisanpassung Position 1 · Keine').closest('details'); const globalDetails = screen.getByText(/Nachlass oder Zuschlag auf den Gesamtbeleg ·/).closest('details');
  expect(rowDetails).not.toHaveAttribute('open'); expect(globalDetails).not.toHaveAttribute('open');
  for (const text of ['Preisanpassung Position 1 · Keine', /Nachlass oder Zuschlag auf den Gesamtbeleg ·/, 'Berechnung und Rundung verstehen']) fireEvent.click(screen.getByText(text));
  expect(rowDetails).toHaveAttribute('open'); expect(globalDetails).toHaveAttribute('open'); expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' })); expect(confirm).not.toHaveBeenCalled(); expect(value.onOpenChange).toHaveBeenCalledWith(false); expect(sessionStorage.length).toBe(0);
});
it('reveals inherited active corrections without changing their price basis or applying them twice', async () => {
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, amount: 171, documentAdjustment: { type: 'discount', mode: 'percent', value: 5, reason: 'Projekt-Nachlass' }, positions: [{ ...quote.positions[0], unitPrice: 90, total: 180, priceAdjustment: { type: 'discount', baseUnitPrice: 100, percent: 10 } }] });
  show(); const percent = await screen.findByLabelText('Prozent 1'); expect(percent).toBeVisible(); expect(screen.getByLabelText('Gesamtbeleg Wert')).toBeVisible();
  expect(screen.getByLabelText('Basispreis 1')).toHaveValue('100'); expect(screen.getByText('171,00 €', { selector: 'output' })).toBeVisible(); expect(quotesApi.update).not.toHaveBeenCalled();
});
it('retains full customer text and eight/four-place inputs while separating the calculated row total', async () => {
  const text = 'Montage nach freigegebener Zeichnung.\n'.repeat(90); jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, positions: [{ ...quote.positions[0], title: 'Lange Positionsüberschrift', description: text, quantity: 0.00000001, unitPrice: 0.5678, total: 0 }] });
  show(); await screen.findByLabelText('Basispreis 1'); expect(screen.getByLabelText('Leistungsbeschreibung 1')).toHaveValue(text); expect(screen.getByLabelText('Überschrift 1')).toHaveValue('Lange Positionsüberschrift');
  expect(screen.getByLabelText('Menge 1')).toHaveValue('0.00000001'); expect(screen.getByLabelText('Basispreis 1')).toHaveValue('0.5678'); expect(screen.getByText('0,00 €', { selector: 'output' })).toBeVisible();
  expect(screen.getByLabelText('Berechnete Position 1')).toHaveTextContent('0,5678 €'); expect(screen.getByLabelText('Leistungsbeschreibung 1')).toHaveAttribute('maxLength', '4000');
});
it('adds an explicit empty row, blocks invalid saving and can remove it without changing the original', async () => {
  show(); await screen.findByLabelText('Basispreis 1'); fireEvent.click(screen.getByRole('button', { name: 'Position hinzufügen' }));
  expect(screen.getByLabelText('Leistungsbeschreibung 2')).toHaveValue(''); expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled();
  fireEvent.click(rowAction(2, 'entfernen')); expect(screen.queryByLabelText('Leistungsbeschreibung 2')).not.toBeInTheDocument(); expect(screen.getByLabelText('Leistungsbeschreibung 1')).toHaveValue('Montage');
  expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled(); expect(quotesApi.update).not.toHaveBeenCalled();
});
it('disables impossible row actions and does not remove the last position', async () => {
  show(); await screen.findByLabelText('Basispreis 1'); fireEvent.click(screen.getByRole('button', { name: 'Aktionen für Position 1' }));
  for (const action of ['nach oben', 'nach unten', 'entfernen']) expect(screen.getByRole('menuitem', { name: `Position 1 ${action}` })).toBeDisabled();
  fireEvent.click(screen.getByRole('menuitem', { name: 'Position 1 entfernen' })); expect(screen.getByLabelText('Leistungsbeschreibung 1')).toHaveValue('Montage'); expect(quotesApi.update).not.toHaveBeenCalled();
});
it('moves the original second row upwards and preserves IDs when removing the other row', async () => {
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, positions: [quote.positions[0], { ...quote.positions[0], id: 'second', title: 'Zweite Position' }] });
  show(); await screen.findByLabelText('Basispreis 1'); fireEvent.click(rowAction(2, 'nach oben')); expect(screen.getByLabelText('Überschrift 1')).toHaveValue('Zweite Position');
  fireEvent.click(rowAction(2, 'entfernen')); fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' })); await waitFor(() => expect(quotesApi.update).toHaveBeenCalledTimes(1));
  expect(jest.mocked(quotesApi.update).mock.calls[0][1].positions?.map(row => row.id)).toEqual(['second']);
});
it('blocks repeated central checks, saving and closing while the real version check is pending', async () => {
  jest.mocked(quotesApi.update).mockRejectedValueOnce(new ApiError('quote_revision_conflict', 409)); show(); await screen.findByLabelText('Basispreis 1'); fill('Basispreis 1', '125');
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' })); await screen.findByText(/zwischenzeitlich geändert/);
  let complete!: (next: Quote) => void; jest.mocked(quotesApi.getById).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
  fireEvent.click(screen.getByRole('button', { name: 'Aktuellen Stand prüfen' })); expect(screen.getByLabelText('Basispreis 1')).toBeDisabled(); expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Wird geprüft…' })); expect(quotesApi.getById).toHaveBeenCalledTimes(2);
  await act(async () => { complete(quote); }); expect(screen.getByLabelText('Basispreis 1')).toHaveValue('125'); expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeEnabled();
});
it.each([
  { updatedAt: '2026-10-08T13:00:00.000Z' }, { status: 'sent' as const }, { editable: false }, { linkedProjectId: 'project-linked' },
])('keeps local values but blocks a known unavailable central stand: %s', async patch => {
  jest.mocked(quotesApi.update).mockRejectedValueOnce(new ApiError('quote_revision_conflict', 409)); show(); await screen.findByLabelText('Basispreis 1'); fill('Basispreis 1', '125');
  fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' })); await screen.findByText(/zwischenzeitlich geändert/); jest.mocked(quotesApi.getById).mockResolvedValueOnce({ ...quote, ...patch, projectName: 'Zentral separat' });
  fireEvent.click(screen.getByRole('button', { name: 'Aktuellen Stand prüfen' })); await screen.findByText(/Der zentrale Stand unterscheidet sich/); expect(screen.getByLabelText('Basispreis 1')).toHaveValue('125');
  const save = screen.getByRole('button', { name: 'Änderungen speichern' }); expect(save).toBeDisabled(); fireEvent.click(save); expect(quotesApi.update).toHaveBeenCalledTimes(1); expect(sessionStorage.length).toBeGreaterThan(0);
});
it.each([{ id: 'wrong-quote' }, { updatedAt: 'invalid' }])('rejects malformed initial quote responses and allows a safe retry: %s', async patch => {
  jest.mocked(quotesApi.getById).mockResolvedValueOnce({ ...quote, ...patch }).mockResolvedValueOnce(quote); show(); await screen.findByRole('alert');
  expect(screen.queryByLabelText('Basispreis 1')).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: 'Erneut laden' })); await screen.findByLabelText('Basispreis 1'); expect(quotesApi.update).not.toHaveBeenCalled();
});
it('does not show an unrelated or malformed central check response as the current quote', async () => {
  jest.mocked(quotesApi.update).mockRejectedValueOnce(new ApiError('quote_revision_conflict', 409)); show(); await screen.findByLabelText('Basispreis 1'); fill('Bauvorhaben', 'Meine Eingabe'); fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' })); await screen.findByText(/zwischenzeitlich geändert/);
  jest.mocked(quotesApi.getById).mockResolvedValueOnce({ ...quote, id: 'foreign', projectName: 'Fremder Beleg' }); fireEvent.click(screen.getByRole('button', { name: 'Aktuellen Stand prüfen' })); await screen.findByText(/Der zentrale Stand konnte nicht geprüft/);
  expect(screen.queryByText(/Fremder Beleg/)).not.toBeInTheDocument(); expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('Meine Eingabe');
});
it.each(['unmount', 'permission'])('ignores a save acknowledgement after %s and leaves the scoped recovery data intact', async mode => {
  let complete!: (next: Quote) => void; jest.mocked(quotesApi.update).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; })); const value = props(); const view = show(value); await screen.findByLabelText('Basispreis 1'); fill('Bauvorhaben', 'Nicht verlieren'); fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
  if (mode === 'unmount') view.unmount(); else { allowed = false; view.rerender(<DialogManagerProvider><QuoteDraftEditDialog {...value} /></DialogManagerProvider>); expect(screen.getByRole('alert')).toHaveTextContent('Keine Berechtigung'); }
  await act(async () => { complete({ ...quote, updatedAt: '2026-10-08T12:01:00.000Z' }); }); expect(value.onSaved).not.toHaveBeenCalled(); expect(value.onOpenChange).not.toHaveBeenCalled(); expect(sessionStorage.length).toBeGreaterThan(0);
});
it('does not fetch or open the editor when its parent closes it', () => {
  show({ ...props(), open: false }); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(quotesApi.getById).not.toHaveBeenCalled();
});

describe('explicit recovery choice before editing', () => {
  const reopenWithRecovery = async (changedCentral: Partial<Quote> = {}) => {
    const first = show(); await screen.findByLabelText('Basispreis 1');
    fill('Bauvorhaben', 'Nicht verlieren: Baustelle Nord'); fill('Basispreis 1', '125,5678');
    fill('Preisanpassung 1', 'discount'); fill('Prozent 1', '12,50');
    const saved = Object.fromEntries(Object.keys(sessionStorage).map(key => [key, sessionStorage.getItem(key)]));
    first.unmount(); jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, ...changedCentral });
    const callbacks = props(); const view = show(callbacks);
    await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' });
    return { saved, callbacks, ...view };
  };
  const recoveryStorage = () => Object.fromEntries(Object.keys(sessionStorage).map(key => [key, sessionStorage.getItem(key)]));

  it('locks central input fields and position actions until recovery is explicitly chosen', async () => {
    const { saved } = await reopenWithRecovery();
    for (const label of ['Bauvorhaben', 'Gültig bis (optional)', 'Überschrift 1', 'Leistungsbeschreibung 1', 'Menge 1', 'Einheit 1', 'Basispreis 1', 'Preisanpassung 1', 'Gesamtbeleg Art']) expect(screen.getByLabelText(label)).toBeDisabled();
    for (const name of ['Position hinzufügen', 'Aktionen für Position 1']) expect(screen.getByRole('button', { name })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Änderungen speichern' })).not.toBeInTheDocument(); expect(screen.queryByLabelText('Angebotssumme Vorschau')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Zwischenentwurf verwerfen' })).toBeEnabled();
    for (const name of ['Zwischenentwurf wiederherstellen', 'Zwischenentwurf verwerfen']) expect(screen.getByRole('button', { name })).toHaveClass('h-auto', 'min-h-11', 'max-w-full', 'whitespace-normal');
    expect(screen.getByText(/Bitte zuerst den Zwischenentwurf wiederherstellen oder verwerfen/)).toBeVisible();
    expect(recoveryStorage()).toEqual(saved); expect(quotesApi.update).not.toHaveBeenCalled();
  });

  it('restores precise rows and references before allowing changes or a deliberate save', async () => {
    await reopenWithRecovery(); fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' }));
    expect(screen.getByLabelText('Bauvorhaben')).toBeEnabled(); expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('Nicht verlieren: Baustelle Nord');
    expect(screen.getByLabelText('Basispreis 1')).toHaveValue('125,5678'); expect(screen.getByLabelText('Prozent 1')).toHaveValue('12,50');
    expect(screen.getByRole('button', { name: 'Position hinzufügen' })).toBeEnabled(); expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeEnabled();
    expect(screen.queryByText(/Bitte zuerst den Zwischenentwurf wiederherstellen oder verwerfen/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
    await waitFor(() => expect(quotesApi.update).toHaveBeenCalledTimes(1));
    expect(jest.mocked(quotesApi.update).mock.calls[0][1]).toMatchObject({ expectedUpdatedAt: quote.updatedAt, projectName: 'Nicht verlieren: Baustelle Nord', positions: [{ id: 'position-original', priceAdjustment: { type: 'discount', baseUnitPrice: 125.5678, percent: 12.5 } }] });
  });

  it('discards only the recovery copy, leaves the central form clean and allows a new explicit edit', async () => {
    await reopenWithRecovery(); fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf verwerfen' }));
    expect(sessionStorage.length).toBe(0); expect(screen.getByLabelText('Bauvorhaben')).toBeEnabled(); expect(screen.getByLabelText('Bauvorhaben')).toHaveValue(quote.projectName);
    expect(screen.getByLabelText('Basispreis 1')).toHaveValue('100'); expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeDisabled();
    expect(quotesApi.update).not.toHaveBeenCalled(); fill('Bauvorhaben', 'Bewusst neu bearbeiten');
    expect(screen.getByRole('button', { name: 'Änderungen speichern' })).toBeEnabled(); fireEvent.click(screen.getByRole('button', { name: 'Änderungen speichern' }));
    await waitFor(() => expect(quotesApi.update).toHaveBeenCalledTimes(1));
    expect(jest.mocked(quotesApi.update).mock.calls[0][1]).toMatchObject({ projectName: 'Bewusst neu bearbeiten', positions: [{ id: 'position-original', unitPrice: 100, total: 200 }] });
  });

  it('keeps a stale recovery untouched and locked after a rejected restore until explicitly discarded', async () => {
    const { saved } = await reopenWithRecovery({ updatedAt: '2026-10-08T13:00:00.000Z', projectName: 'Neuer zentraler Stand' });
    fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); await screen.findByText(/nicht wiederherstellbar/);
    expect(screen.getByLabelText('Bauvorhaben')).toBeDisabled(); expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('Neuer zentraler Stand');
    expect(screen.queryByRole('button', { name: 'Änderungen speichern' })).not.toBeInTheDocument(); expect(recoveryStorage()).toEqual(saved);
    fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf verwerfen' }));
    expect(screen.getByLabelText('Bauvorhaben')).toBeEnabled(); expect(screen.getByLabelText('Bauvorhaben')).toHaveValue('Neuer zentraler Stand'); expect(sessionStorage.length).toBe(0); expect(quotesApi.update).not.toHaveBeenCalled();
  });

  it('rejects invalid recovery rows without unlocking or deleting the recoverable payload', async () => {
    const { unmount } = await reopenWithRecovery(); unmount();
    const key = Object.keys(sessionStorage)[0], envelope = JSON.parse(sessionStorage.getItem(key)!);
    // Change only the typed payload, retaining the real draft envelope and scope.
    const tamper = (value: unknown): boolean => {
      if (!value || typeof value !== 'object') return false;
      if ('rows' in value) { (value as { rows: unknown[] }).rows = []; return true; }
      return Object.values(value).some(tamper);
    };
    expect(tamper(envelope)).toBe(true); sessionStorage.setItem(key, JSON.stringify(envelope)); const saved = recoveryStorage();
    show(); await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' });
    fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); await screen.findByText(/nicht wiederherstellbar/);
    expect(screen.getByLabelText('Bauvorhaben')).toBeDisabled(); expect(recoveryStorage()).toEqual(saved); expect(quotesApi.update).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('ausdrücklich verwerfen'); expect(screen.getByRole('alert')).not.toHaveTextContent('regulär speichern');
    fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf verwerfen' })); expect(screen.getByLabelText('Bauvorhaben')).toBeEnabled();
  });

  it.each(['footer', 'header', 'escape'])('allows clean %s closure without consuming the pending recovery', async path => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { saved, callbacks } = await reopenWithRecovery();
    if (path === 'escape') fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    else fireEvent.click(screen.getByRole('button', { name: path === 'header' ? 'Dialog schließen' : 'Schließen', exact: true }));
    expect(confirm).not.toHaveBeenCalled(); expect(callbacks.onOpenChange).toHaveBeenCalledWith(false); expect(recoveryStorage()).toEqual(saved); expect(quotesApi.update).not.toHaveBeenCalled();
  });

  it.each(['employee', 'company'])('does not lock another %s to this account recovery', async scope => {
    const { saved, unmount } = await reopenWithRecovery(); unmount();
    account = scope === 'employee' ? { ...account, id: 'employee-other' } : { ...account, organizationId: 'company-other' };
    show(); await screen.findByLabelText('Basispreis 1');
    expect(screen.getByLabelText('Bauvorhaben')).toBeEnabled(); expect(screen.queryByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).not.toBeInTheDocument(); expect(recoveryStorage()).toEqual(saved); expect(quotesApi.update).not.toHaveBeenCalled();
  });
});
