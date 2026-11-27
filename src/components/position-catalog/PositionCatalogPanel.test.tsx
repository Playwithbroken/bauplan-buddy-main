import { act, fireEvent, render as renderUi, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { PositionCatalogPanel } from './PositionCatalogPanel';
import { fieldServiceApi, type PositionTemplateRecord } from '@/services/api/fieldServiceApi';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/services/apiClient';

jest.mock('@/utils/env', () => ({ getEnvVar: jest.fn() }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/services/api/fieldServiceApi', () => ({ fieldServiceApi: { getTemplates: jest.fn(), createTemplate: jest.fn(), updateTemplate: jest.fn() } }));
// Callback/gating double only. Real Radix geometry/keyboard/focus are checked in the UI lab.
jest.mock('@/components/ui/dropdown-menu', () => {
  const React = jest.requireActual('react'); const Menu = React.createContext({ open: false, toggle: () => {}, close: () => {} });
  return {
    DropdownMenu: ({ children }: { children: React.ReactNode }) => { const [open, setOpen] = React.useState(false); return <Menu.Provider value={{ open, toggle: () => setOpen((value: boolean) => !value), close: () => setOpen(false) }}>{children}</Menu.Provider>; },
    DropdownMenuTrigger: ({ children }: { children: React.ReactElement }) => { const menu = React.useContext(Menu); return React.cloneElement(children, { onClick: menu.toggle }); },
    DropdownMenuContent: ({ children }: { children: React.ReactNode }) => React.useContext(Menu).open ? <div role="menu">{children}</div> : null,
    DropdownMenuItem: ({ children, onSelect }: { children: React.ReactNode; onSelect: () => void }) => { const menu = React.useContext(Menu); return <button role="menuitem" onClick={() => { menu.close(); onSelect(); }}>{children}</button>; },
  };
});
const render = (element: ReactElement) => renderUi(element, { wrapper: DialogManagerProvider });
const expandText = () => fireEvent.click(screen.getByText('Belegtext ansehen'));
const activeAction = () => { fireEvent.click(screen.getByRole('button', { name: /Weitere Aktionen/ })); return screen.getByRole('menuitem', { name: 'Deaktivieren' }); };
const entry: PositionTemplateRecord = { id: 'material-1', code: 'MAT-1', name: 'Stahl', description: 'Stahlprofil', type: 'material', unit: 'kg', unitPrice: 45, costPrice: 30, costNote: 'Internal purchasing basis', taxRate: 19, active: true, version: 7, canManagePricing: true };
const auth = (organizationId = 'company-a', commercial = true) => jest.mocked(useAuth).mockReturnValue({ user: { id: 'actor', organizationId, role: commercial ? 'MANAGER' : 'USER' }, hasRole: () => commercial } as unknown as ReturnType<typeof useAuth>);
const change = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fill = () => { change('Artikel-/Leistungsnummer', ' TRA-1 '); change('Bezeichnung', ' Transport '); change('Art der Firmenposition', 'travel'); change('Positionstext für Belege', ' Lieferung '); change(/^Einheit /, 'km'); change('Verkaufspreis netto je Einheit', '1,50'); change(/^Interne Selbstkosten netto/, '0,95'); };
beforeEach(() => {
  jest.resetAllMocks(); auth(); jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([entry]);
  jest.mocked(fieldServiceApi.createTemplate).mockResolvedValue(entry); jest.mocked(fieldServiceApi.updateTemplate).mockResolvedValue(entry);
});
afterEach(() => jest.restoreAllMocks());
it('loads central records, shows separate costs, filters and hides inactive entries', async () => {
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([entry, { ...entry, id: 'inactive', code: 'ALT-1', name: 'Alt', active: false }]);
  render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl'); expect(fieldServiceApi.getTemplates).toHaveBeenCalledWith(true);
  expect(screen.queryByText('ALT-1 · Alt')).not.toBeInTheDocument(); expect(screen.getByText('Selbstkosten netto / kg')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText('Inaktive anzeigen')); expect(screen.getByText('ALT-1 · Alt')).toBeInTheDocument();
  change('Firmenpositionen suchen', 'alt'); expect(screen.queryByText('MAT-1 · Stahl')).not.toBeInTheDocument();
});
it('field users see position texts but not price columns, notes or write controls', async () => {
  auth('company-a', false); render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl');
  expandText(); expect(screen.getByText('Stahlprofil')).toBeVisible(); expect(screen.queryByText('Selbstkosten netto / kg')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Neue Firmenposition' })).not.toBeInTheDocument();
  expect(screen.queryByText('Internal purchasing basis')).not.toBeInTheDocument();
});
it('creates a central transport position once while a write is pending', async () => {
  let finish!: (data: PositionTemplateRecord) => void;
  jest.mocked(fieldServiceApi.createTemplate).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const changed = jest.fn(); render(<PositionCatalogPanel onChanged={changed} />); await screen.findByText('MAT-1 · Stahl');
  fireEvent.click(screen.getByRole('button', { name: 'Neue Firmenposition' })); fill();
  fireEvent.submit(screen.getByRole('form', { name: 'Firmenposition bearbeiten' })); fireEvent.submit(screen.getByRole('form', { name: 'Firmenposition bearbeiten' }));
  expect(fieldServiceApi.createTemplate).toHaveBeenCalledTimes(1);
  expect(fieldServiceApi.createTemplate).toHaveBeenCalledWith(expect.objectContaining({ code: 'TRA-1', name: 'Transport', description: 'Lieferung', type: 'travel', unit: 'km', unitPrice: 1.5, costPrice: 0.95 }));
  await act(async () => { finish(entry); }); expect(changed).toHaveBeenCalledTimes(1);
});
it('creates separate heading and long text fields, retaining the internal catalog name', async () => {
  render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl');
  fireEvent.click(screen.getByRole('button', { name: 'Neue Firmenposition' })); fill();
  change('Positionsüberschrift (optional)', ' Anfahrt zur Baustelle ');
  const text = 'Anlieferung und Abladen.\n'.repeat(30); change('Positionstext für Belege', text);
  expect(screen.getByLabelText('Positionstext für Belege')).toHaveAttribute('maxLength', '4000');
  fireEvent.submit(screen.getByRole('form', { name: 'Firmenposition bearbeiten' }));
  await waitFor(() => expect(fieldServiceApi.createTemplate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Transport', title: 'Anfahrt zur Baustelle', description: text.trim() })));
});
it('searches and edits headings independently and sends null to remove an optional heading', async () => {
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([{ ...entry, title: 'Montagearbeiten', description: 'Zeile eins.\nZeile zwei.' }]);
  render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl'); expandText(); expect(screen.getByText('Montagearbeiten')).toBeVisible(); change('Firmenpositionen suchen', 'montagearbeiten');
  expect(screen.getByText('MAT-1 · Stahl')).toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
  expect(screen.getByLabelText('Positionsüberschrift (optional)')).toHaveValue('Montagearbeiten');
  expect(screen.getByLabelText('Positionstext für Belege')).toHaveValue('Zeile eins.\nZeile zwei.');
  change('Positionsüberschrift (optional)', ''); fireEvent.submit(screen.getByRole('form', { name: 'Firmenposition bearbeiten' }));
  await waitFor(() => expect(fieldServiceApi.updateTemplate).toHaveBeenCalledWith(entry.id, expect.objectContaining({ title: null, expectedVersion: 7 })));
});
it('edits with captured version and deactivates without deleting existing positions', async () => {
  render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl'); fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
  expect(screen.getByLabelText('Artikel-/Leistungsnummer')).toBeDisabled(); change(/^Interne Selbstkosten netto/, '31,25');
  fireEvent.submit(screen.getByRole('form', { name: 'Firmenposition bearbeiten' }));
  await waitFor(() => expect(fieldServiceApi.updateTemplate).toHaveBeenCalledWith('material-1', expect.objectContaining({ costPrice: 31.25, expectedVersion: 7 })));
  await screen.findByText(/Firmenposition gespeichert/); await waitFor(() => expect(screen.getByRole('button', { name: /Weitere Aktionen/ })).not.toBeDisabled());
  fireEvent.click(activeAction());
  await waitFor(() => expect(fieldServiceApi.updateTemplate).toHaveBeenCalledWith('material-1', { active: false, expectedVersion: 7 }));
});
it('keeps a conflicting draft and blocks retry until an explicit successful reload', async () => {
  jest.mocked(fieldServiceApi.updateTemplate).mockRejectedValue(new ApiError('changed', 409, 'VERSION_CONFLICT'));
  render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl'); fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' })); change(/^Interne Selbstkosten netto/, '32');
  fireEvent.submit(screen.getByRole('form', { name: 'Firmenposition bearbeiten' })); await screen.findByRole('alert');
  expect(screen.getByLabelText(/^Interne Selbstkosten netto/)).toHaveValue('32'); expect(screen.getByRole('button', { name: 'Firmenposition speichern' })).toBeDisabled();
  fireEvent.submit(screen.getByRole('form', { name: 'Firmenposition bearbeiten' })); expect(fieldServiceApi.updateTemplate).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Katalog neu laden' })); await waitFor(() => expect(screen.getByRole('button', { name: 'Firmenposition speichern' })).not.toBeDisabled());
});
it('does not rebase a conflicting draft silently after loading a newer catalog revision', async () => {
  const view = render(<PositionCatalogPanel refreshToken={0} />); await screen.findByText('MAT-1 · Stahl'); fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' })); change(/^Interne Selbstkosten netto/, '32');
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([{ ...entry, version: 8, costPrice: 31 }]); view.rerender(<PositionCatalogPanel refreshToken={1} />);
  await screen.findByText(/Der Katalogstand dieser Position/); expect(screen.getByLabelText(/^Interne Selbstkosten netto/)).toHaveValue('32');
  expect(screen.getByRole('button', { name: 'Firmenposition speichern' })).toBeDisabled(); fireEvent.submit(screen.getByRole('form', { name: 'Firmenposition bearbeiten' })); expect(fieldServiceApi.updateTemplate).not.toHaveBeenCalled();
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Abbrechen', exact: true })); expect(confirm).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' })); expect(screen.getByLabelText(/^Interne Selbstkosten netto/)).toHaveValue('31');
  change(/^Interne Selbstkosten netto/, '32'); fireEvent.submit(screen.getByRole('form', { name: 'Firmenposition bearbeiten' }));
  await waitFor(() => expect(fieldServiceApi.updateTemplate).toHaveBeenCalledWith(entry.id, expect.objectContaining({ costPrice: 32, expectedVersion: 8 })));
});
it('does not display old organization records while the next organization is loading', async () => {
  const view = render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl');
  jest.mocked(fieldServiceApi.getTemplates).mockImplementation(() => new Promise(() => undefined)); auth('company-b');
  view.rerender(<PositionCatalogPanel />); expect(screen.queryByText('MAT-1 · Stahl')).not.toBeInTheDocument();
});

it.each(['mat-1', 'stahl', 'kundenüberschrift', 'sonderlangtext', 'metallbau'])('searches loaded customer-facing catalog fields: %s', async query => {
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([{ ...entry, title: 'Kundenüberschrift', description: 'Vollständiger Sonderlangtext', category: 'Metallbau' }]);
  render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl'); change('Firmenpositionen suchen', `  ${query.toUpperCase()}  `);
  expect(screen.getByRole('article', { name: 'Firmenposition MAT-1' })).toBeInTheDocument();
  expect(fieldServiceApi.getTemplates).toHaveBeenCalledTimes(1); expect(fieldServiceApi.updateTemplate).not.toHaveBeenCalled(); expect(fieldServiceApi.createTemplate).not.toHaveBeenCalled();
});
it('combines type, inactive and search, excludes private cost notes and resets all filters', async () => {
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([entry, { ...entry, id: 'travel', code: 'TRA-2', type: 'travel', active: false }]);
  render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl'); change('Firmenpositionen suchen', 'Internal purchasing basis');
  expect(screen.getByText('Keine Firmenpositionen passen zu diesen Filtern.')).toBeInTheDocument();
  change('Firmenpositionen suchen', 'tra-2'); change('Positionsart filtern', 'travel'); fireEvent.click(screen.getByLabelText('Inaktive anzeigen'));
  expect(screen.getByText('1 von 2 geladenen Firmenpositionen')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Katalogfilter zurücksetzen' })); expect(screen.getByLabelText('Firmenpositionen suchen')).toHaveValue('');
  expect(screen.getByLabelText('Positionsart filtern')).toHaveValue('all'); expect(screen.getByLabelText('Inaktive anzeigen')).not.toBeChecked();
  expect(screen.queryByText('TRA-2 · Stahl')).not.toBeInTheDocument(); expect(fieldServiceApi.getTemplates).toHaveBeenCalledTimes(1);
});
it('keeps full heading/text collapsed and exposes only edit plus a deliberate more action', async () => {
  const text = 'Langtext ohne Kürzung.\n'.repeat(100); jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([{ ...entry, title: 'Kundenüberschrift', description: text }]);
  render(<PositionCatalogPanel />); const card = await screen.findByRole('article', { name: 'Firmenposition MAT-1' });
  expect(within(card).getAllByRole('button')).toHaveLength(2); expect(screen.queryByRole('menuitem')).not.toBeInTheDocument();
  const body = within(card).getByText('Kundenüberschrift').closest('details'); expect(body).not.toHaveAttribute('open'); expandText(); expect(body).toHaveAttribute('open');
  expect(body?.querySelector('div > p:last-child')?.textContent).toBe(text); expect(fieldServiceApi.updateTemplate).not.toHaveBeenCalled();
});
it.each([[null, 'Nicht hinterlegt'], [0, '0,00'], [0.4567, '0,4567']])('preserves unknown, zero and four-decimal unit costs: %s', async (costPrice, label) => {
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([{ ...entry, costPrice: costPrice as number | null, unitPrice: 0.5678 }]);
  render(<PositionCatalogPanel />); const card = await screen.findByRole('article', { name: 'Firmenposition MAT-1' });
  expect(within(card).getByText(new RegExp(String(label)))).toBeInTheDocument(); expect(within(card).getByText(/0,5678/)).toBeInTheDocument();
});
it('requires the server pricing flag even for a manager and never substitutes a price', async () => {
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([{ ...entry, canManagePricing: false }]);
  render(<PositionCatalogPanel />); const card = await screen.findByRole('article', { name: 'Firmenposition MAT-1' });
  expect(card).not.toHaveTextContent('€'); for (const button of within(card).getAllByRole('button')) expect(button).toBeDisabled();
});
it('does not replace a typed form through other cards, new-entry or background refresh', async () => {
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([entry, { ...entry, id: 'second', code: 'MAT-2' }]);
  render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl');
  const editButtons = screen.getAllByRole('button', { name: 'Bearbeiten' }); const create = screen.getByRole('button', { name: 'Neue Firmenposition' }); const reload = screen.getByRole('button', { name: 'Katalog neu laden' });
  fireEvent.click(editButtons[0]); change('Bezeichnung', 'Unfertiger Entwurf');
  expect(editButtons[1]).toBeDisabled(); expect(create).toBeDisabled(); expect(reload).toBeDisabled(); fireEvent.click(editButtons[1]);
  expect(screen.getByLabelText('Bezeichnung')).toHaveValue('Unfertiger Entwurf'); expect(fieldServiceApi.updateTemplate).not.toHaveBeenCalled();
});
it('closes an unchanged form without warning and rejects/accepts dirty footer cancellation', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
  render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl'); fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' }));
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen', exact: true })); expect(confirm).not.toHaveBeenCalled(); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' })); change('Bezeichnung', 'Noch nicht gespeichert');
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen', exact: true })); expect(confirm).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Bezeichnung')).toHaveValue('Noch nicht gespeichert');
  confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Abbrechen', exact: true })); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(fieldServiceApi.updateTemplate).not.toHaveBeenCalled();
});
it('prevents closing while a save is pending', async () => {
  let finish!: (value: PositionTemplateRecord) => void; jest.mocked(fieldServiceApi.createTemplate).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true); render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl');
  fireEvent.click(screen.getByRole('button', { name: 'Neue Firmenposition' })); fill(); fireEvent.submit(screen.getByRole('form'));
  const cancel = screen.getByRole('button', { name: 'Abbrechen', exact: true }); expect(cancel).toBeDisabled(); fireEvent.click(cancel); expect(screen.getByRole('dialog')).toBeInTheDocument(); expect(confirm).not.toHaveBeenCalled();
  await act(async () => { finish(entry); }); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('distinguishes no records, no match and a failed load with an explicit retry', async () => {
  jest.mocked(fieldServiceApi.getTemplates).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([]);
  render(<PositionCatalogPanel />); await screen.findByRole('alert'); expect(screen.queryByText(/Noch keine Firmenpositionen/)).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Neue Firmenposition' })).toBeDisabled(); fireEvent.click(screen.getByRole('button', { name: 'Katalog neu laden' }));
  await screen.findByText('Noch keine Firmenpositionen angelegt. Es werden keine Beispielpreise verwendet.'); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('keeps entered values after a failed background load and blocks saving until reloaded', async () => {
  const view = render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl'); fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' })); change('Bezeichnung', 'Entwurf bleibt');
  jest.mocked(fieldServiceApi.getTemplates).mockRejectedValueOnce(new Error('offline')); view.rerender(<PositionCatalogPanel refreshToken={1} />);
  await screen.findByText(/Firmenkatalog nicht geladen/); expect(screen.getByLabelText('Bezeichnung')).toHaveValue('Entwurf bleibt'); expect(screen.getByRole('button', { name: 'Firmenposition speichern' })).toBeDisabled();
  fireEvent.submit(screen.getByRole('form')); expect(fieldServiceApi.updateTemplate).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole('button', { name: 'Katalog neu laden' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Firmenposition speichern' })).not.toBeDisabled()); expect(screen.getByLabelText('Bezeichnung')).toHaveValue('Entwurf bleibt');
});
it('clears filters and the commercial editor on account/permission change', async () => {
  const view = render(<PositionCatalogPanel />); await screen.findByText('MAT-1 · Stahl'); change('Firmenpositionen suchen', 'stahl'); change('Positionsart filtern', 'material');
  fireEvent.click(screen.getByRole('button', { name: 'Bearbeiten' })); change('Bezeichnung', 'Privater Entwurf'); auth('company-a', false); view.rerender(<PositionCatalogPanel />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); await screen.findByText('MAT-1 · Stahl'); expect(screen.getByLabelText('Firmenpositionen suchen')).toHaveValue('');
  expect(screen.getByLabelText('Positionsart filtern')).toHaveValue('all'); expect(screen.queryByText(/Selbstkosten netto/)).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Bearbeiten' })).not.toBeInTheDocument();
});
it('ignores a delayed old-company list and a save result after unmount', async () => {
  let finishList!: (value: PositionTemplateRecord[]) => void; jest.mocked(fieldServiceApi.getTemplates).mockImplementationOnce(() => new Promise(resolve => { finishList = resolve; }));
  const changed = jest.fn(); const view = render(<PositionCatalogPanel onChanged={changed} />); auth('company-b'); view.rerender(<PositionCatalogPanel onChanged={changed} />);
  await screen.findByText('MAT-1 · Stahl'); await act(async () => { finishList([{ ...entry, name: 'Fremder Altbestand' }]); }); expect(screen.queryByText(/Fremder Altbestand/)).not.toBeInTheDocument();
  let finishWrite!: (value: PositionTemplateRecord) => void; jest.mocked(fieldServiceApi.createTemplate).mockImplementation(() => new Promise(resolve => { finishWrite = resolve; }));
  fireEvent.click(screen.getByRole('button', { name: 'Neue Firmenposition' })); fill(); fireEvent.submit(screen.getByRole('form')); view.unmount();
  await act(async () => { finishWrite(entry); }); expect(changed).not.toHaveBeenCalled(); expect(fieldServiceApi.getTemplates).toHaveBeenCalledTimes(2);
});
