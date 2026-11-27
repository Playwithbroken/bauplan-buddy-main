import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { WorkSheetBoard } from './WorkSheetBoard';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { fieldServiceApi } from '@/services/api/fieldServiceApi';
import type { PositionTemplateRecord, WorkSheetRecord } from '@/services/api/fieldServiceApi';
import { DialogAccountProvider } from '@/contexts/DialogAccountContext';
import { dialogDraftKey } from '@/domain/dialogDraftFields';

jest.mock('@/services/api/fieldServiceApi', () => ({ fieldServiceApi: {
  getTemplates: jest.fn(), getWorkSheets: jest.fn(), createWorkSheet: jest.fn(),
  downloadPdf: jest.fn(),
  priceWorkSheet: jest.fn(), confirmWorkSheet: jest.fn(), createInvoice: jest.fn(), createTemplate: jest.fn(),
} }));
jest.mock('@/components/ui/signature-pad', () => ({ SignaturePad: () => null }));

// Callback/permission tests only; real Radix geometry, keyboard and focus are checked by the UI laboratory.
jest.mock('@/components/ui/dropdown-menu', () => {
  const React = jest.requireActual('react');
  const Menu = React.createContext({ open: false, toggle: () => {}, close: () => {} });
  return {
    DropdownMenu: ({ children }: { children: React.ReactNode }) => { const [open, setOpen] = React.useState(false); return <Menu.Provider value={{ open, toggle: () => setOpen((value: boolean) => !value), close: () => setOpen(false) }}>{children}</Menu.Provider>; },
    DropdownMenuTrigger: ({ children }: { children: React.ReactElement }) => { const menu = React.useContext(Menu); return React.cloneElement(children, { onClick: menu.toggle }); },
    DropdownMenuContent: ({ children }: { children: React.ReactNode }) => React.useContext(Menu).open ? <div role="menu">{children}</div> : null,
    DropdownMenuLabel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    DropdownMenuItem: ({ children, onSelect }: { children: React.ReactNode; onSelect: () => void }) => { const menu = React.useContext(Menu); return <button role="menuitem" onClick={() => { menu.close(); onSelect(); }}>{children}</button>; },
  };
});

const template: PositionTemplateRecord = { id: 'titled', code: 'R1', name: 'Internal repair', title: 'Türreparatur', description: 'Ausgeführte Arbeit.\n'.repeat(190), type: 'repair', unit: 'Std.', unitPrice: 80, costPrice: 45, costNote: 'Private cost', taxRate: 19, active: true, version: 1 };
beforeEach(() => {
  jest.clearAllMocks();
  window.sessionStorage.clear();
  jest.mocked(fieldServiceApi.getTemplates).mockResolvedValue([template, { ...template, id: 'legacy', code: 'R2', title: undefined }]);
  jest.mocked(fieldServiceApi.getWorkSheets).mockReset().mockResolvedValue([]);
  jest.mocked(fieldServiceApi.downloadPdf).mockReset();
  jest.mocked(fieldServiceApi.createWorkSheet).mockResolvedValue({ id: 'sheet' } as never);
});

it('downloads the selected A4 orientation and letterhead without recording a confirmation or invoice', async () => {
  jest.mocked(fieldServiceApi.getWorkSheets).mockResolvedValue([{ id: 'sheet', number: 'AZ-12', status: 'draft', projectName: 'Halle', customerName: 'Kunde', workDate: '2026-10-08', technicianName: 'Test', version: 1, lines: [] } as unknown as WorkSheetRecord]);
  jest.mocked(fieldServiceApi.downloadPdf).mockResolvedValue(new Blob(['synthetic-pdf']));
  const originalCreate = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const originalRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
  const createUrl = jest.fn(() => 'blob:worksheet-test'); const revokeUrl = jest.fn();
  Object.defineProperty(URL, 'createObjectURL', { value: createUrl, configurable: true });
  Object.defineProperty(URL, 'revokeObjectURL', { value: revokeUrl, configurable: true });
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  try {
  render(<DialogManagerProvider><WorkSheetBoard projects={[]} onInvoiceCreated={jest.fn()} /></DialogManagerProvider>);
  const card = await screen.findByRole('article', { name: 'Arbeitszettel AZ-12' });
  fireEvent.click(screen.getByText(/Druckoptionen und Vorlagen/));
  fireEvent.change(screen.getByLabelText('PDF-Format für Arbeitszettel'), { target: { value: 'landscape' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mit Briefpapier für Arbeitszettel' }));
  fireEvent.click(within(card).getByRole('button', { name: /PDF/ }));
  await waitFor(() => expect(fieldServiceApi.downloadPdf).toHaveBeenCalledWith('sheet', 'landscape', 'letterhead'));
  expect(click).toHaveBeenCalledTimes(1); expect(revokeUrl).toHaveBeenCalledWith('blob:worksheet-test');
  expect(fieldServiceApi.createWorkSheet).not.toHaveBeenCalled();
  } finally {
    if (originalCreate) Object.defineProperty(URL, 'createObjectURL', originalCreate); else Reflect.deleteProperty(URL, 'createObjectURL');
    if (originalRevoke) Object.defineProperty(URL, 'revokeObjectURL', originalRevoke); else Reflect.deleteProperty(URL, 'revokeObjectURL');
    click.mockRestore();
  }
});

it('recovers full worksheet positions after accidental close/remount only for the same account, without an API write', async () => {
  const close = jest.spyOn(window, 'confirm').mockReturnValue(false);
  const view = (organizationId = 'a', userId = 'u') => <DialogAccountProvider organizationId={organizationId} userId={userId}><DialogManagerProvider><WorkSheetBoard projects={[]} onInvoiceCreated={jest.fn()} /></DialogManagerProvider></DialogAccountProvider>;
  const first = render(view()); await screen.findByText('Noch kein Arbeitszettel vorhanden.'); fireEvent.click(screen.getByRole('button', { name: 'Neuer Arbeitszettel' }));
  fireEvent.change(screen.getByLabelText(/Mitarbeiter \/ Monteur/), { target: { value: 'Mitarbeiter Test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Position hinzufügen' })); fireEvent.change(screen.getByLabelText('Positionsüberschrift 2'), { target: { value: 'Zusatzreparatur' } });
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' })); expect(close).toHaveBeenCalledTimes(1); expect(screen.getByLabelText('Positionsüberschrift 2')).toHaveValue('Zusatzreparatur');
  close.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' })); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); first.unmount();
  const other = render(view('b')); await screen.findByText('Noch kein Arbeitszettel vorhanden.'); fireEvent.click(screen.getByRole('button', { name: 'Neuer Arbeitszettel' })); expect(screen.queryByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).not.toBeInTheDocument(); other.unmount();
  render(view()); await screen.findByText('Noch kein Arbeitszettel vorhanden.'); fireEvent.click(screen.getByRole('button', { name: 'Neuer Arbeitszettel' })); expect(screen.getByLabelText(/Mitarbeiter \/ Monteur/)).toHaveValue('');
  fireEvent.click(screen.getByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); expect(screen.getByLabelText(/Mitarbeiter \/ Monteur/)).toHaveValue('Mitarbeiter Test'); expect(screen.getByLabelText('Positionsüberschrift 2')).toHaveValue('Zusatzreparatur'); expect(fieldServiceApi.createWorkSheet).not.toHaveBeenCalled(); close.mockRestore();
});

it('clears the full structured draft only after a confirmed worksheet API save', async () => {
  render(<DialogAccountProvider organizationId="a" userId="u"><DialogManagerProvider><WorkSheetBoard projects={[{ id: 'p1', name: 'Halle', customerName: 'Kunde' } as never]} onInvoiceCreated={jest.fn()} /></DialogManagerProvider></DialogAccountProvider>);
  await screen.findByText('Noch kein Arbeitszettel vorhanden.'); fireEvent.click(screen.getByRole('button', { name: 'Neuer Arbeitszettel' }));
  fireEvent.change(screen.getByLabelText(/Projekt \/ Kunde/), { target: { value: 'p1' } }); fireEvent.change(screen.getByLabelText(/Mitarbeiter \/ Monteur/), { target: { value: 'Test' } }); fireEvent.change(screen.getByLabelText('Beschreibung'), { target: { value: 'Reparatur' } });
  const key = dialogDraftKey('a', 'u', 'form:worksheet:new')!; expect(window.sessionStorage.getItem(key)).not.toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Arbeitszettel speichern' })); await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument()); expect(fieldServiceApi.createWorkSheet).toHaveBeenCalledTimes(1); expect(window.sessionStorage.getItem(key)).toBeNull();
});

it('copies and adapts the full heading/long text without pricing on the worksheet form', async () => {
  render(<DialogManagerProvider><WorkSheetBoard projects={[]} onInvoiceCreated={jest.fn()} /></DialogManagerProvider>);
  await screen.findByText('Noch kein Arbeitszettel vorhanden.');
  fireEvent.click(screen.getByRole('button', { name: 'Neuer Arbeitszettel' }));
  fireEvent.change(screen.getByRole('combobox', { name: 'Positionsvorlage' }), { target: { value: 'titled' } });
  expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue(template.title);
  expect(screen.getByLabelText('Beschreibung')).toHaveValue(template.description);
  expect(screen.getByLabelText('Beschreibung')).toHaveAttribute('maxlength', '4000');
  expect(screen.queryByText('Preis netto')).not.toBeInTheDocument();
  expect(screen.queryByText('Private cost')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Positionsüberschrift 1'), { target: { value: 'Angepasste Reparatur' } });
  expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('Angepasste Reparatur');
  fireEvent.change(screen.getByRole('combobox', { name: 'Positionsvorlage' }), { target: { value: '' } });
  expect(screen.getByRole('combobox', { name: 'Positionsvorlage' })).toHaveValue('');
  expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue('Angepasste Reparatur');
  expect(screen.getByLabelText('Beschreibung')).toHaveValue(template.description);
  fireEvent.change(screen.getByRole('combobox', { name: 'Positionsvorlage' }), { target: { value: 'legacy' } });
  await waitFor(() => expect(screen.getByLabelText('Positionsüberschrift 1')).toHaveValue(''));
});

it('offers visible labels, no template mutation for a field worker, and keeps added positions editable', async () => {
  render(<DialogManagerProvider><WorkSheetBoard projects={[]} canManageTemplates={false} onInvoiceCreated={jest.fn()} /></DialogManagerProvider>);
  await screen.findByText('Noch kein Arbeitszettel vorhanden.');
  expect(screen.queryByRole('button', { name: 'Vorlage anlegen' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Neuer Arbeitszettel' }));
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByLabelText(/Mitarbeiter */)).toBeInTheDocument();
  expect(within(dialog).getByLabelText(/Leistungsdatum */)).toBeInTheDocument();
  expect(within(dialog).getByLabelText(/Liefer-/)).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Position hinzufügen' }));
  fireEvent.change(within(dialog).getByLabelText('Positionsüberschrift 2'), { target: { value: 'Material' } });
  expect(within(dialog).getByLabelText('Positionsüberschrift 2')).toHaveValue('Material');
  fireEvent.click(within(dialog).getByRole('button', { name: 'Position 2 entfernen' }));
  expect(within(dialog).queryByLabelText('Positionsüberschrift 2')).not.toBeInTheDocument();
});

it('counts repair hours, exposes price-free descriptions and does not allow pricing without the server flag', async () => {
  jest.mocked(fieldServiceApi.getWorkSheets).mockResolvedValue([{
    id: 'sheet', number: 'AZ-12', status: 'draft', projectName: 'Halle', customerName: 'Kunde', workDate: '2026-10-02', technicianName: 'Test', version: 1,
    lines: [{ id: 'l1', type: 'repair', title: 'Türreparatur', description: 'Tür neu ausgerichtet.', quantity: 2.5, unit: 'Std.', unitPrice: 88 }],
  } as WorkSheetRecord]);
  render(<DialogManagerProvider><WorkSheetBoard projects={[]} onInvoiceCreated={jest.fn()} /></DialogManagerProvider>);
  const card = await screen.findByRole('article', { name: 'Arbeitszettel AZ-12' });
  expect(within(card).getByText(/2,5 Std\. Arbeits-/)).toBeInTheDocument();
  expect(within(card).getByText('Tür neu ausgerichtet.')).toBeInTheDocument();
  expect(within(card).queryByText(/88/)).not.toBeInTheDocument();
  expect(within(card).queryByRole('button', { name: 'Preise prüfen' })).not.toBeInTheDocument();
  fireEvent.click(within(card).getByRole('button', { name: 'Bestätigen' }));
  expect(within(screen.getByRole('dialog')).getByText('Tür neu ausgerichtet.')).toBeInTheDocument();
});

const savedSheet = (patch: Partial<WorkSheetRecord> = {}): WorkSheetRecord => ({ id: 'sheet-a', number: 'AZ-TEST', projectId: 'project-a', projectName: 'Werkhalle Nord', customerId: 'customer-a', customerName: 'Müller GmbH', workDate: '2026-10-18', technicianName: 'Monteur Schmidt', serviceLocation: 'Baustellenweg 7', customerContact: 'Frau König', notes: 'INTERN-VERTRAULICH', status: 'draft', version: 1, canManagePricing: true,
  lines: [{ id: 'line-a', position: 1, type: 'repair', title: 'Türreparatur', description: 'LANGTEXT-NICHT-SUCHEN', quantity: 2.5, unit: 'Std.', unitPrice: 88, taxRate: 19 }], ...patch });
const showBoard = () => render(<DialogManagerProvider><WorkSheetBoard projects={[]} onInvoiceCreated={jest.fn()} /></DialogManagerProvider>);

it.each([
  ['draft', true, false, 'Bestätigen', 3], ['draft', false, false, 'Bestätigen', 2],
  ['confirmed', true, false, 'Preise prüfen', 2], ['confirmed', true, true, 'Abrechnen', 3],
  ['confirmed', false, true, 'PDF ohne Preise', 1], ['invoiced', true, true, 'PDF ohne Preise', 1], ['cancelled', true, false, 'PDF ohne Preise', 1],
] as const)('offers only the fitting next action for %s, pricing=%s, priced=%s', async (status, canManagePricing, priced, primary, buttons) => {
  jest.mocked(fieldServiceApi.getWorkSheets).mockResolvedValue([savedSheet({ status, canManagePricing, pricedAt: priced ? '2026-10-18T10:00:00Z' : null })]);
  showBoard(); const card = await screen.findByRole('article', { name: 'Arbeitszettel AZ-TEST' });
  const group = within(card).getByRole('group', { name: 'Aktionen für Arbeitszettel AZ-TEST' });
  expect(within(group).getAllByRole('button')).toHaveLength(buttons); expect(within(group).getByRole('button', { name: primary })).toBeVisible();
  expect(within(card).queryByText(/88|Private cost/)).not.toBeInTheDocument();
  expect(fieldServiceApi.confirmWorkSheet).not.toHaveBeenCalled(); expect(fieldServiceApi.priceWorkSheet).not.toHaveBeenCalled(); expect(fieldServiceApi.createInvoice).not.toHaveBeenCalled();
});

it.each(['az-test', 'project-a', 'werkhalle nord', 'customer-a', 'mÜLLER', 'monteur schmidt', 'baustellenweg', 'frau könig', 'inv-previous'])('searches loaded worksheet metadata for %s without a request or mutation', async query => {
  jest.mocked(fieldServiceApi.getWorkSheets).mockResolvedValue([savedSheet({ status: 'invoiced', invoice: { id: 'invoice-a', number: 'INV-PREVIOUS' } }), savedSheet({ id: 'other', number: 'AZ-OTHER', projectId: 'other', projectName: 'Other', customerId: 'other', customerName: 'Other', technicianName: 'Other', serviceLocation: '', customerContact: '' })]);
  showBoard(); await screen.findByRole('article', { name: 'Arbeitszettel AZ-TEST' });
  fireEvent.change(screen.getByLabelText('Arbeitszettel durchsuchen'), { target: { value: ` ${query} ` } });
  expect(screen.getAllByRole('article')).toHaveLength(1); expect(screen.getByRole('article', { name: 'Arbeitszettel AZ-TEST' })).toBeVisible();
  expect(screen.getByText(/1 von 2 geladenen Arbeitszetteln/)).toBeVisible(); expect(fieldServiceApi.getWorkSheets).toHaveBeenCalledTimes(1);
  expect(fieldServiceApi.confirmWorkSheet).not.toHaveBeenCalled(); expect(fieldServiceApi.createInvoice).not.toHaveBeenCalled();
});

it('excludes internal notes/position texts from metadata search, combines filters and resets them without changing the stored status', async () => {
  jest.mocked(fieldServiceApi.getWorkSheets).mockResolvedValue([savedSheet()]); showBoard(); await screen.findByRole('article');
  for (const value of ['INTERN-VERTRAULICH', 'LANGTEXT-NICHT-SUCHEN']) {
    fireEvent.change(screen.getByLabelText('Arbeitszettel durchsuchen'), { target: { value } });
    expect(screen.getByText('Keine Arbeitszettel passen zu diesen Filtern.')).toBeVisible(); expect(screen.queryByText('Noch kein Arbeitszettel vorhanden.')).not.toBeInTheDocument();
  }
  fireEvent.change(screen.getByLabelText('Arbeitszettel durchsuchen'), { target: { value: 'AZ-TEST' } });
  fireEvent.change(screen.getByLabelText('Arbeitszettelstatus filtern'), { target: { value: 'confirmed' } }); expect(screen.queryByRole('article')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Arbeitszettelfilter zurücksetzen' })); expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.getByLabelText('Arbeitszettel durchsuchen')).toHaveValue(''); expect(screen.getByLabelText('Arbeitszettelstatus filtern')).toHaveValue('all');
});

it('moves internal pricing behind More for a draft, retains full price-free text and only prepares the existing pricing dialog', async () => {
  jest.mocked(fieldServiceApi.getWorkSheets).mockResolvedValue([savedSheet()]); showBoard(); const card = await screen.findByRole('article');
  const confirmButton = within(card).getByRole('button', { name: 'Bestätigen' });
  expect(within(card).queryByRole('button', { name: 'Preise prüfen' })).not.toBeInTheDocument();
  expect(within(card).getByText('LANGTEXT-NICHT-SUCHEN')).not.toBeVisible(); fireEvent.click(within(card).getByText('Leistungen ansehen · ohne Preise'));
  expect(within(card).getByText('LANGTEXT-NICHT-SUCHEN')).toBeVisible(); expect(within(card).queryByText(/88/)).not.toBeInTheDocument();
  fireEvent.click(within(card).getByRole('button', { name: 'Weitere Aktionen für Arbeitszettel AZ-TEST' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Preise prüfen' }));
  const dialog = screen.getByRole('dialog', { name: 'Interne Preise prüfen' }); expect(within(dialog).getByLabelText('Preis netto je Einheit (€)')).toHaveValue(88);
  expect(fieldServiceApi.priceWorkSheet).not.toHaveBeenCalled(); expect(confirmButton).toBeDisabled();
});

it('does not replace an open confirmation or its entered signer from another card', async () => {
  jest.mocked(fieldServiceApi.getWorkSheets).mockResolvedValue([savedSheet(), savedSheet({ id: 'other', number: 'AZ-OTHER' })]); showBoard();
  const card = await screen.findByRole('article', { name: 'Arbeitszettel AZ-TEST' }); const other = screen.getByRole('article', { name: 'Arbeitszettel AZ-OTHER' }); const otherButton = within(other).getByRole('button', { name: 'Bestätigen' }); fireEvent.click(within(card).getByRole('button', { name: 'Bestätigen' }));
  fireEvent.change(screen.getByLabelText('Name des bestätigenden Kunden / Bauleiters'), { target: { value: 'Nicht ersetzen' } });
  expect(otherButton).toBeDisabled(); fireEvent.click(otherButton); expect(screen.getByLabelText('Name des bestätigenden Kunden / Bauleiters')).toHaveValue('Nicht ersetzen');
  expect(fieldServiceApi.confirmWorkSheet).not.toHaveBeenCalled();
});

it.each([undefined, 'invalid', '2026-02-31'])('does not invent a performance date for %s', async workDate => {
  jest.mocked(fieldServiceApi.getWorkSheets).mockResolvedValue([savedSheet({ workDate })]); showBoard(); const card = await screen.findByRole('article'); expect(within(card).getByText('Nicht angegeben')).toBeVisible();
});

it('shows a load failure rather than a false empty state and keeps an open new worksheet mounted', async () => {
  jest.mocked(fieldServiceApi.getWorkSheets).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error('Offline'));
  const view = render(<DialogManagerProvider><WorkSheetBoard projects={[]} onInvoiceCreated={jest.fn()} /></DialogManagerProvider>);
  await screen.findByText('Noch kein Arbeitszettel vorhanden.'); fireEvent.click(screen.getByRole('button', { name: 'Neuer Arbeitszettel' }));
  fireEvent.change(screen.getByLabelText(/Mitarbeiter \/ Monteur/), { target: { value: 'Nicht verlieren' } });
  view.rerender(<DialogManagerProvider><WorkSheetBoard projects={[]} templateRevision={1} onInvoiceCreated={jest.fn()} /></DialogManagerProvider>);
  await screen.findByText('Offline'); expect(screen.queryByText('Noch kein Arbeitszettel vorhanden.')).not.toBeInTheDocument(); expect(screen.getByLabelText(/Mitarbeiter \/ Monteur/)).toHaveValue('Nicht verlieren');
});

it('ignores a late PDF after unmount and prevents repeated download activation', async () => {
  let complete!: (value: Blob) => void; jest.mocked(fieldServiceApi.getWorkSheets).mockResolvedValue([savedSheet()]);
  jest.mocked(fieldServiceApi.downloadPdf).mockImplementation(() => new Promise(resolve => { complete = resolve; }));
  const view = showBoard(); await screen.findByRole('article'); const button = screen.getByRole('button', { name: 'PDF ohne Preise' });
  act(() => { button.click(); button.click(); }); expect(fieldServiceApi.downloadPdf).toHaveBeenCalledTimes(1); expect(button).toBeDisabled(); view.unmount();
  const original = URL.createObjectURL; URL.createObjectURL = jest.fn();
  try { await act(async () => { complete(new Blob(['late'])); }); expect(URL.createObjectURL).not.toHaveBeenCalled(); } finally { URL.createObjectURL = original; }
});
