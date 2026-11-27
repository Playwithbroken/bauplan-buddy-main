import { act, fireEvent, render as renderUi, screen, waitFor, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { CustomerOrderConfirmationDialog } from './CustomerOrderConfirmationDialog';
import { CustomerOrderConfirmationBoard } from './CustomerOrderConfirmationBoard';
import { customerOrderConfirmationApi as api, type CustomerConfirmation } from '@/services/api/customerOrderConfirmationApi';
import { quotesApi } from '@/services/api/quotes.api';
import { documentAmount } from './documentAmount';
import { defaultDocumentTemplate } from '@/domain/documentTemplates';
import { documentTemplatesApi } from '@/services/api/documentTemplates.api';
let mockRole = 'MANAGER'; let mockOrganization = 'a';
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: { id: 'user', organizationId: mockOrganization, role: mockRole }, hasRole: (roles: string[]) => roles.includes(mockRole) }) }));
jest.mock('@/services/api/quotes.api', () => ({ quotesApi: { getById: jest.fn() } }));
jest.mock('@/utils/env', () => ({ getEnvVar: () => 'true' }));
jest.mock('@/services/api/documentTemplates.api', () => ({ documentTemplatesApi: { get: jest.fn() } }));
jest.mock('@/services/api/customerOrderConfirmationApi', () => ({
  customerOrderConfirmationApi: { list: jest.fn(), search: jest.fn(), create: jest.fn(), confirm: jest.fn(), invoice: jest.fn(), pdf: jest.fn() },
  customerConfirmationError: (cause: unknown) => typeof cause === 'string'
    ? jest.requireActual('@/services/api/customerOrderConfirmationApi').customerConfirmationError(cause)
    : 'Bitte Bestand prüfen.',
}));
// Real dialog/safety components; only API/auth inputs are doubled. Geometry is checked in the real UI lab.
const render = (element: ReactElement) => renderUi(element, { wrapper: DialogManagerProvider });
const quote = { id: 'q1', number: 'AN-1', updatedAt: '2026-10-01T12:00:00.000Z', customerName: 'Customer', projectName: 'Project', status: 'accepted' };
const record = { id: 'ab1', quoteId: 'q1', customerId: 'c1', projectId: 'p1', number: 'AB-2026-00001', status: 'DRAFT', version: 1, invoice: null, snapshot: { quote: { number: 'AN-1', projectName: 'Project' }, issuer: { name: 'Firm', street: 'Firm Street 1', postalCode: '12345', city: 'City' }, customer: { name: 'Customer', address: { street: 'Billing Street 2', postalCode: '23456', city: 'City' } }, deliveryAddress: { street: 'Delivery Street 3', postalCode: '34567', city: 'City' }, lines: [{ position: 1, description: 'Material', quantity: '2', unit: 'kg', unitPrice: '0.5678', netAmount: '1.14' }], taxTreatment: 'STANDARD', taxRate: '19', subtotalAmount: '1.14', taxAmount: '0.22', totalAmount: '1.36', paymentTerms: '14 Tage', deliveryTerms: '' } } as CustomerConfirmation;
const projects = [{ id: 'p1', quoteId: 'q1', customerId: 'c1', status: 'active', name: 'Project' }, { id: 'p2', quoteId: 'q2', customerId: 'c1', status: 'active', name: 'Wrong project' }] as any;
const pageOf = (data: CustomerConfirmation[], nextCursor: string | null = null) => ({ data, nextCursor });
const searchApi = jest.mocked(api.search);
beforeEach(() => { jest.clearAllMocks(); window.sessionStorage.clear(); mockRole = 'MANAGER'; mockOrganization = 'a'; jest.mocked(api.list).mockResolvedValue([]); searchApi.mockReset().mockResolvedValue(pageOf([])); jest.mocked(quotesApi.getById).mockResolvedValue(quote as any); jest.mocked(documentTemplatesApi.get).mockResolvedValue({ template: defaultDocumentTemplate('invoice'), version: 1, inherited: true, source: 'company' }); Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: () => 'synthetic-creation-key' }); });
afterEach(() => jest.restoreAllMocks());
it('shows an inherited global term without sending client-controlled prices or a second adjustment', async () => {
  const term = { type: 'discount', mode: 'percent', value: 5, reason: 'Projekt-Nachlass' };
  jest.mocked(quotesApi.getById).mockResolvedValue({ ...quote, amount: 190, documentAdjustment: term } as any); jest.mocked(api.create).mockResolvedValue(record);
  render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />);
  await screen.findByText(/Belegkondition: Projekt-Nachlass \(5 %\)/);
  expect(screen.getByText(/190,00.*netto/)).toBeInTheDocument(); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen' }));
  await screen.findByText(/ist zentral gespeichert/); expect(jest.mocked(api.create).mock.calls[0][0]).not.toHaveProperty('documentAdjustment');
});
it('review shows the stored position subtotal and global term read-only', async () => {
  const adjusted: CustomerConfirmation = { ...record, snapshot: { ...record.snapshot, documentAdjustment: { type: 'discount', mode: 'fixed', value: 0.14, reason: 'Projekt-Nachlass', baseAmount: '1.14', amount: '0.14' }, subtotalAmount: '1.00', taxAmount: '0.19', totalAmount: '1.19' } };
  searchApi.mockResolvedValue(pageOf([adjusted])); render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' })); const dialog = within(screen.getByRole('dialog'));
  expect(dialog.getByText('Positionssumme netto')).toBeInTheDocument(); expect(dialog.getByText('Projekt-Nachlass')).toBeInTheDocument(); expect(dialog.getByText(/-0,14\s*€/)).toBeInTheDocument();
  expect(dialog.queryByLabelText('Gesamtbeleg Wert')).not.toBeInTheDocument(); expect(api.invoice).not.toHaveBeenCalled();
});
it('formats saved decimals without losing cents or unit-price precision', () => { expect(documentAmount('1000000000000.0001')).toBe('1.000.000.000.000,0001'); expect(documentAmount('0.00000001', 0)).toBe('0,00000001'); });
it('creates after review using authoritative quote version, without client prices or mail', async () => {
  jest.mocked(api.create).mockResolvedValue(record); render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />);
  const button = await screen.findByRole('button', { name: 'Auftragsbestätigung zentral erstellen' }); expect(button).toBeDisabled();
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button);
  await screen.findByText(/AB-2026-00001 ist zentral gespeichert/);
  expect(screen.getByRole('link', { name: 'Auftragsbestätigung prüfen, freigeben und zur Rechnung übernehmen' })).toHaveAttribute('href', '#/invoices?tab=confirmations');
  expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ quoteId: 'q1', expectedQuoteUpdatedAt: quote.updatedAt, confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION', idempotencyKey: 'synthetic-creation-key' }));
  expect(jest.mocked(api.create).mock.calls[0][0]).not.toHaveProperty('positions'); expect(api.invoice).not.toHaveBeenCalled();
});
it('reuses existing confirmation and refuses local-only quotes or noncommercial roles', async () => {
  jest.mocked(api.list).mockResolvedValue([record]); const view = render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />);
  await screen.findByText(/AB-2026-00001 ist zentral gespeichert/); expect(screen.queryByRole('button', { name: 'Auftragsbestätigung zentral erstellen' })).not.toBeInTheDocument();
  view.rerender(<CustomerOrderConfirmationDialog open onClose={jest.fn()} />); await screen.findByText(/echtes zentrales Angebot/); expect(api.create).not.toHaveBeenCalled();
  mockRole = 'USER'; view.rerender(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />); expect(screen.getByText(/kaufmännische Berechtigung erforderlich/)).toBeInTheDocument();
});
it('accepts optional customer references, requires renewed review and omits empty values', async () => {
  jest.mocked(api.create).mockResolvedValue(record); const view = render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />);
  const orderNumber = await screen.findByLabelText('Bestellnummer des Kunden (optional)'); const reference = screen.getByLabelText('Ihr Zeichen / Ansprechpartner (optional)');
  expect(orderNumber).toHaveAttribute('maxLength', '100'); expect(reference).toHaveAttribute('maxLength', '150');
  fireEvent.click(screen.getByRole('checkbox')); fireEvent.change(orderNumber, { target: { value: ' K-BEST-0042 ' } });
  const button = screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen' }); expect(button).toBeDisabled();
  fireEvent.change(reference, { target: { value: ' Max Mustermann / Bauleitung ' } }); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(button);
  await screen.findByText(/ist zentral gespeichert/); expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ customerOrderNumber: 'K-BEST-0042', customerReference: 'Max Mustermann / Bauleitung' }));
  view.unmount(); jest.mocked(api.create).mockClear(); render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />);
  await screen.findByLabelText('Bestellnummer des Kunden (optional)'); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen' }));
  await screen.findByText(/ist zentral gespeichert/); const input = jest.mocked(api.create).mock.calls[0][0]; expect(input).not.toHaveProperty('customerOrderNumber'); expect(input).not.toHaveProperty('customerReference');
});
it('blocks a standard zero-tax confirmation until a note and renewed review are provided, without an API attempt', async () => {
  jest.mocked(api.create).mockResolvedValueOnce(record); render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />);
  const rate = await screen.findByLabelText('Steuersatz (%)'); const check = screen.getByRole('checkbox', { name: /^Angebotsstand, Kundenreferenzen/ });
  fireEvent.change(rate, { target: { value: '0' } }); fireEvent.click(check);
  const create = screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true });
  expect(create).toBeDisabled(); expect(screen.getByText(/Für 0 % ist ein zutreffender Steuerhinweis erforderlich/)).toBeVisible(); fireEvent.click(create); expect(api.create).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Steuerhinweis (bei Standard 0 % erforderlich)'), { target: { value: '  ' } }); fireEvent.click(check); expect(create).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Steuerhinweis (bei Standard 0 % erforderlich)'), { target: { value: 'Geprüfter Laborhinweis' } }); expect(check).not.toBeChecked(); expect(create).toBeDisabled();
  fireEvent.click(check); fireEvent.click(create); await screen.findByText(/ist zentral gespeichert/);
  expect(api.create).toHaveBeenCalledWith(expect.objectContaining({ taxTreatment: 'STANDARD', taxRate: 0, taxNote: 'Geprüfter Laborhinweis' }));
});
it.each(['', '-1', '101', '19.001'])('prevents invalid tax rate %s from reaching the central create endpoint', async value => {
  render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />); fireEvent.change(await screen.findByLabelText('Steuersatz (%)'), { target: { value } });
  fireEvent.click(screen.getByRole('checkbox', { name: /^Angebotsstand, Kundenreferenzen/ })); const create = screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true });
  expect(create).toBeDisabled(); fireEvent.click(create); expect(api.create).not.toHaveBeenCalled();
});
it('clears entered references when changing firm and displays saved references read-only', async () => {
  const view = render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />);
  fireEvent.change(await screen.findByLabelText('Bestellnummer des Kunden (optional)'), { target: { value: 'FIRST-FIRM-PO' } });
  fireEvent.change(screen.getByLabelText('Ihr Zeichen / Ansprechpartner (optional)'), { target: { value: 'First firm contact' } });
  mockOrganization = 'b'; view.rerender(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />);
  expect(await screen.findByLabelText('Bestellnummer des Kunden (optional)')).toHaveValue(''); expect(screen.getByLabelText('Ihr Zeichen / Ansprechpartner (optional)')).toHaveValue('');
  view.unmount(); searchApi.mockResolvedValue(pageOf([{ ...record, snapshot: { ...record.snapshot, customerOrderNumber: 'K-BEST-0042', customerReference: 'Max Mustermann / Bauleitung' } }]));
  render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />); fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' }));
  const dialog = within(screen.getByRole('dialog')); expect(dialog.getByText('Ihre Bestellnummer: K-BEST-0042')).toBeInTheDocument(); expect(dialog.getByText('Ihr Zeichen / Ansprechpartner: Max Mustermann / Bauleitung')).toBeInTheDocument();
  expect(dialog.queryByLabelText('Bestellnummer des Kunden (optional)')).not.toBeInTheDocument();
});
it('failed write is not automatically retried or replaced locally', async () => {
  jest.mocked(api.create).mockRejectedValue(new Error('network')); render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />);
  await screen.findByText(/AN-1/); fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen' }));
  await screen.findByRole('alert'); expect(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen' })).toBeDisabled(); expect(api.create).toHaveBeenCalledTimes(1);
});
it('separates freigabe and billing; allows only source project and creates invoice once', async () => {
  searchApi.mockResolvedValue(pageOf([record])); const confirmed = { ...record, status: 'CONFIRMED' as const, version: 2 }; jest.mocked(api.confirm).mockResolvedValue(confirmed);
  jest.mocked(api.invoice).mockResolvedValue({ ...confirmed, status: 'INVOICED', version: 3, invoice: { id: 'i1', number: 'INV-1', status: 'DRAFT' } }); const changed = jest.fn();
  render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={changed} />); fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' }));
  let dialog = within(screen.getByRole('dialog')); expect(dialog.getByRole('button', { name: 'Auftragsbestätigung freigeben' })).toBeDisabled();
  fireEvent.click(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ })); fireEvent.click(dialog.getByRole('button', { name: 'Auftragsbestätigung freigeben' }));
  await waitFor(() => expect(api.confirm).toHaveBeenCalledWith('ab1', 1)); await screen.findByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' });
  dialog = within(screen.getByRole('dialog')); expect(dialog.queryByRole('option', { name: 'Wrong project' })).not.toBeInTheDocument(); expect(dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' })).toBeDisabled();
  fireEvent.click(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ })); fireEvent.click(dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' }));
  await waitFor(() => expect(changed).toHaveBeenCalledTimes(1)); expect(api.invoice).toHaveBeenCalledWith('ab1', expect.objectContaining({ expectedVersion: 2, projectId: 'p1', confirmation: 'CREATE_FULL_ORDER_INVOICE', taxTreatment: 'STANDARD' }));
  expect(screen.queryByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' })).not.toBeInTheDocument();
});
it('reverse charge requires evidence AND explicit check before billing', async () => {
  searchApi.mockResolvedValue(pageOf([{ ...record, status: 'CONFIRMED', version: 2, snapshot: { ...record.snapshot, taxTreatment: 'REVERSE_CHARGE_13B', taxRate: '0' } }]));
  render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />); fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' })); const dialog = within(screen.getByRole('dialog'));
  const button = dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' }); expect(button).toBeDisabled();
  fireEvent.change(dialog.getByLabelText('Grundlage / Nachweis für § 13b'), { target: { value: 'Synthetic proof' } }); const review = dialog.getByRole('checkbox', { name: /Gesamten bestätigten Auftrag/ }); fireEvent.click(review); expect(button).toBeDisabled(); fireEvent.click(dialog.getByRole('checkbox', { name: /Anwendbarkeit von § 13b/ })); fireEvent.click(review); expect(button).toBeEnabled();
});
it('late previous-firm response cannot expose prices after a firm change', async () => {
  let resolveOld!: (page: ReturnType<typeof pageOf>) => void;
  searchApi.mockImplementationOnce(() => new Promise(done => { resolveOld = done; }));
  const view = render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />);
  await waitFor(() => expect(searchApi).toHaveBeenCalledTimes(1));
  mockOrganization = 'b'; view.rerender(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />);
  await screen.findByText(/Noch keine Auftragsbestätigung/);
  expect(searchApi.mock.calls[0][1].aborted).toBe(true);
  await act(async () => resolveOld(pageOf([record])));
  expect(screen.queryByText(/AB-2026-00001/)).not.toBeInTheDocument();
});

const overviewRecord = (patch: Partial<CustomerConfirmation> = {}): CustomerConfirmation => ({ ...record, snapshot: { ...record.snapshot, issueDate: '2026-10-18', customerOrderNumber: 'BESTELL-789', customerReference: 'Bauleiter König' }, ...patch });

it('shows one clear review action, neutral status and collapsed references without confirmation or invoice writes', async () => {
  searchApi.mockResolvedValue(pageOf([overviewRecord()])); render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />);
  const card = await screen.findByRole('article', { name: 'Auftragsbestätigung AB-2026-00001' });
  expect(within(card).getAllByRole('button')).toHaveLength(1); expect(within(card).getByText('Entwurf')).toBeVisible(); expect(within(card).getByText('18.10.2026')).toBeVisible(); expect(within(card).getByText('1,36 €')).toBeVisible();
  expect(within(card).getByText('BESTELL-789')).not.toBeVisible(); fireEvent.click(within(card).getByText('Kundenreferenzen')); expect(within(card).getByText('BESTELL-789')).toBeVisible();
  expect(api.confirm).not.toHaveBeenCalled(); expect(api.invoice).not.toHaveBeenCalled(); expect(api.pdf).not.toHaveBeenCalled();
});

it('searches the server for older confirmations and loads the next page with the same filters', async () => {
  const recent = { ...record, id: 'new', number: 'AB-NEU' };
  const older = { ...overviewRecord(), id: 'old', number: 'AB-ALT' };
  searchApi.mockResolvedValueOnce(pageOf([recent])).mockResolvedValueOnce(pageOf([older], 'page-two'))
    .mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(pageOf([record]));
  render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />);
  await screen.findByRole('article', { name: 'Auftragsbestätigung AB-NEU' });
  fireEvent.change(screen.getByLabelText('Auftragsbestätigungen durchsuchen'), { target: { value: '  BAULEITER KÖNIG  ' } });
  await screen.findByRole('article', { name: 'Auftragsbestätigung AB-ALT' });
  expect(searchApi).toHaveBeenLastCalledWith({ search: 'BAULEITER KÖNIG', status: undefined, cursor: undefined }, expect.any(AbortSignal));
  expect(screen.queryByRole('article', { name: 'Auftragsbestätigung AB-NEU' })).not.toBeInTheDocument();
  const more = screen.getByRole('button', { name: 'Weitere Auftragsbestätigungen laden' });
  fireEvent.click(more);
  await screen.findByRole('alert');
  expect(screen.getByRole('article', { name: 'Auftragsbestätigung AB-ALT' })).toBeVisible();
  fireEvent.click(more);
  await screen.findByRole('article', { name: 'Auftragsbestätigung AB-2026-00001' });
  expect(screen.getAllByRole('article')).toHaveLength(2);
  expect(searchApi).toHaveBeenLastCalledWith({ search: 'BAULEITER KÖNIG', status: undefined, cursor: 'page-two' }, expect.any(AbortSignal));
  expect(api.list).not.toHaveBeenCalled();
  expect(api.confirm).not.toHaveBeenCalled(); expect(api.invoice).not.toHaveBeenCalled();
});

it('combines metadata and authoritative status, distinguishes no matches and resets both filters', async () => {
  searchApi.mockResolvedValueOnce(pageOf([overviewRecord()])).mockResolvedValueOnce(pageOf([])).mockResolvedValue(pageOf([overviewRecord()]));
  render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />); await screen.findByRole('article');
  fireEvent.change(screen.getByLabelText('Auftragsbestätigungsstatus filtern'), { target: { value: 'CONFIRMED' } });
  expect(await screen.findByText('Keine Auftragsbestätigungen passen zu diesen Filtern.')).toBeVisible(); expect(screen.queryByText(/Noch keine Auftragsbestätigung/)).not.toBeInTheDocument();
  expect(searchApi).toHaveBeenLastCalledWith({ search: undefined, status: 'CONFIRMED', cursor: undefined }, expect.any(AbortSignal));
  fireEvent.change(screen.getByLabelText('Auftragsbestätigungen durchsuchen'), { target: { value: 'Missing' } });
  fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigungsfilter zurücksetzen' })); expect(await screen.findAllByRole('article')).toHaveLength(1);
  expect(screen.getByLabelText('Auftragsbestätigungen durchsuchen')).toHaveValue(''); expect(screen.getByLabelText('Auftragsbestätigungsstatus filtern')).toHaveValue('all');
});

it('keeps a reviewed window and entered invoice evidence from being replaced by background list or refresh actions', async () => {
  searchApi.mockResolvedValue(pageOf([overviewRecord({ status: 'CONFIRMED' }), { ...record, id: 'other', number: 'AB-OTHER' }]));
  render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />); const card = await screen.findByRole('article', { name: 'Auftragsbestätigung AB-2026-00001' });
  const refresh = screen.getByRole('button', { name: 'Auftragsbestätigungen aktualisieren' }); const other = screen.getByRole('article', { name: 'Auftragsbestätigung AB-OTHER' }); const otherOpen = within(other).getByRole('button', { name: 'Prüfen / weiterführen' });
  fireEvent.click(within(card).getByRole('button', { name: 'Prüfen / weiterführen' }));
  fireEvent.change(within(screen.getByRole('dialog')).getByLabelText('Rechnungsdatum'), { target: { value: '2026-10-20' } });
  expect(refresh).toBeDisabled(); expect(otherOpen).toBeDisabled(); fireEvent.click(otherOpen);
  expect(within(screen.getByRole('dialog')).getByLabelText('Rechnungsdatum')).toHaveValue('2026-10-20'); expect(api.search).toHaveBeenCalledTimes(1); expect(api.invoice).not.toHaveBeenCalled();
});

it('resets transient filters and removes an open document immediately when firm or permissions change', async () => {
  searchApi.mockResolvedValue(pageOf([overviewRecord()])); const view = render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />);
  await screen.findByRole('article');
  fireEvent.change(screen.getByLabelText('Auftragsbestätigungen durchsuchen'), { target: { value: 'CUSTOMER' } });
  const card = await screen.findByRole('article'); fireEvent.click(within(card).getByRole('button', { name: 'Prüfen / weiterführen' }));
  mockOrganization = 'b'; searchApi.mockResolvedValue(pageOf([])); view.rerender(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />);
  await screen.findByText(/Noch keine Auftragsbestätigung/); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(screen.getByLabelText('Auftragsbestätigungen durchsuchen')).toHaveValue('');
  mockRole = 'USER'; view.rerender(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />); expect(screen.queryByRole('region', { name: 'Kunden-Auftragsbestätigungen' })).not.toBeInTheDocument();
});

it.each([undefined, 'invalid', '2026-02-31'])('shows no invented issue date for %s', async issueDate => {
  searchApi.mockResolvedValue(pageOf([{ ...record, snapshot: { ...record.snapshot, issueDate } }])); render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />); const card = await screen.findByRole('article'); expect(within(card).getByText('Nicht angegeben')).toBeVisible();
});

it('hides outdated list actions after a failed refresh without claiming an empty database', async () => {
  searchApi.mockResolvedValueOnce(pageOf([record])).mockRejectedValueOnce(new Error('Offline')); render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />); await screen.findByRole('article');
  fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigungen aktualisieren' })); await screen.findByRole('alert'); expect(screen.queryByRole('article')).not.toBeInTheDocument(); expect(screen.queryByText(/Noch keine Auftragsbestätigung/)).not.toBeInTheDocument();
});

it('ignores a late confirmation PDF when its board was unmounted', async () => {
  let complete!: (value: Blob) => void; searchApi.mockResolvedValue(pageOf([record])); jest.mocked(api.pdf).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
  const view = render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />); fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' })); fireEvent.click(screen.getByRole('button', { name: 'PDF herunterladen' })); view.unmount();
  const original = URL.createObjectURL; URL.createObjectURL = jest.fn();
  try { await act(async () => { complete(new Blob(['late'])); }); expect(URL.createObjectURL).not.toHaveBeenCalled(); } finally { URL.createObjectURL = original; }
});

const openDetail = async (next: CustomerConfirmation = record, availableProjects = projects) => {
  searchApi.mockResolvedValue(pageOf([next])); const view = render(<CustomerOrderConfirmationBoard projects={availableProjects} onInvoiceCreated={jest.fn()} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' })); return { ...view, dialog: within(screen.getByRole('dialog')) };
};
it.each(['DRAFT', 'CONFIRMED', 'INVOICED'] as const)('groups the actual %s detail and exposes exactly one fitting primary footer action', async status => {
  const next = { ...record, status, ...(status === 'INVOICED' ? { invoice: { id: 'i1', number: 'RE-LINKED', status: 'SENT' } } : {}) };
  const { dialog } = await openDetail(next);
  for (const name of ['1. Beleg und Kunde', '2. Positionen und Beträge', '3. PDF und Druck']) expect(dialog.getByRole('heading', { name, exact: true })).toBeVisible();
  expect(dialog.getByRole('button', { name: 'PDF herunterladen', exact: true })).toBeVisible(); expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeVisible();
  expect(dialog.queryByRole('button', { name: 'Auftragsbestätigung freigeben', exact: true }) !== null).toBe(status === 'DRAFT');
  expect(dialog.queryByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen', exact: true }) !== null).toBe(status === 'CONFIRMED');
  if (status === 'INVOICED') { expect(dialog.getByRole('status')).toHaveTextContent('RE-LINKED'); expect(dialog.queryByText(/Rechnungsentwurf steht/)).not.toBeInTheDocument(); }
  expect(api.confirm).not.toHaveBeenCalled(); expect(api.invoice).not.toHaveBeenCalled();
});
it('renders full saved heading/text, eight-place quantities and large unit prices without recalculating totals', async () => {
  const text = 'Vollständiger Positionstext.\n'.repeat(100); const { dialog } = await openDetail({ ...record, snapshot: { ...record.snapshot, lines: [{ ...record.snapshot.lines[0], title: 'Stahlgeländer', description: text, quantity: '0.00000001', unitPrice: '1000000000000.0001' }] } });
  const position = dialog.getByRole('listitem', { name: 'Position 1' }); expect(within(position).getByRole('heading', { name: 'Stahlgeländer' })).toBeVisible();
  expect(position.querySelector('p.whitespace-pre-wrap')?.textContent).toBe(text); expect(within(position).getByText('0,00000001')).toBeVisible(); expect(within(position).getByText('1.000.000.000.000,0001 €')).toBeVisible();
  expect(dialog.getByLabelText('Gespeicherte Belegsummen')).toHaveTextContent('1,36 €'); expect(dialog.queryByRole('textbox')).not.toBeInTheDocument();
});
it('keeps billing, delivery and legacy address lines distinct and read-only', async () => {
  const { dialog } = await openDetail({ ...record, snapshot: { ...record.snapshot, issuer: { ...record.snapshot.issuer, legacyAddress: 'Altstraße 7\n12345 Altstadt' } } });
  expect(dialog.getByText('Billing Street 2')).not.toBeVisible(); fireEvent.click(dialog.getByText('Anschriften ansehen'));
  expect(dialog.getByText('Billing Street 2')).toBeVisible(); expect(dialog.getByText('Delivery Street 3')).toBeVisible(); expect(dialog.getByText(/Altstraße 7/)).toHaveClass('whitespace-pre-wrap');
  for (const name of ['Aussteller', 'Rechnungsadresse', 'Abweichende Lieferadresse']) expect(dialog.getByRole('heading', { name })).toBeVisible();
  expect(api.confirm).not.toHaveBeenCalled(); expect(api.invoice).not.toHaveBeenCalled();
});
it('shows frozen conditions and before/after texts without enabling edits to the saved confirmation', async () => {
  const template = { ...defaultDocumentTemplate('orderConfirmation'), beforeText: 'Gespeicherter Vorspann\nZweite Zeile', afterText: 'Gespeicherter Nachspann' };
  const { dialog } = await openDetail({ ...record, snapshot: { ...record.snapshot, documentTemplate: template } });
  fireEvent.click(dialog.getByText('Konditionen und gespeicherte Belegtexte')); expect(dialog.getByText(/Gespeicherter Vorspann/)).toBeVisible(); expect(dialog.getByText('Gespeicherter Nachspann')).toBeVisible(); expect(dialog.getByText('14 Tage')).toBeVisible();
  expect(dialog.queryByLabelText('Text vor den Positionen')).not.toBeInTheDocument(); expect(documentTemplatesApi.get).not.toHaveBeenCalled();
});
it('closes after reading disclosures and changing print preferences without a false dirty warning', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { dialog } = await openDetail();
  for (const text of ['Anschriften ansehen', 'Konditionen und gespeicherte Belegtexte']) fireEvent.click(dialog.getByText(text));
  fireEvent.click(dialog.getByText(/^Druckoptionen ·/)); fireEvent.change(dialog.getByLabelText('PDF-Format'), { target: { value: 'landscape' } }); fireEvent.click(dialog.getByRole('checkbox', { name: 'Mit Briefpapier für Auftragsbestätigung' }));
  fireEvent.click(dialog.getByRole('button', { name: 'Schließen', exact: true })); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(confirm).not.toHaveBeenCalled(); expect(api.pdf).not.toHaveBeenCalled();
});
it.each(['Rechnungsdatum', 'Fälligkeitsdatum'])('protects entered %s when footer close is rejected and only discards after acceptance', async label => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { dialog } = await openDetail({ ...record, status: 'CONFIRMED' });
  fireEvent.change(dialog.getByLabelText(label), { target: { value: '2026-12-10' } }); fireEvent.click(dialog.getByRole('button', { name: 'Schließen', exact: true })); expect(confirm).toHaveBeenCalledTimes(1); expect(dialog.getByLabelText(label)).toHaveValue('2026-12-10');
  confirm.mockReturnValue(true); fireEvent.click(dialog.getByRole('button', { name: 'Schließen', exact: true })); expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(api.invoice).not.toHaveBeenCalled();
});
it('protects an unsaved review checkbox but does not warn again after successful confirmation', async () => {
  let complete!: (value: CustomerConfirmation) => void; jest.mocked(api.confirm).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const { dialog } = await openDetail(); fireEvent.click(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ }));
  fireEvent.click(dialog.getByRole('button', { name: 'Schließen', exact: true })); expect(confirm).toHaveBeenCalledTimes(1);
  fireEvent.click(dialog.getByRole('button', { name: 'Auftragsbestätigung freigeben', exact: true })); expect(dialog.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); expect(dialog.getByRole('button', { name: 'PDF herunterladen' })).toBeDisabled();
  fireEvent.click(dialog.getByRole('button', { name: 'Dialog schließen', exact: true })); expect(screen.getByRole('dialog')).toBeInTheDocument();
  await act(async () => { complete({ ...record, status: 'CONFIRMED', version: 2 }); }); fireEvent.click(dialog.getByRole('button', { name: 'Schließen', exact: true })); expect(confirm).toHaveBeenCalledTimes(1); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('does not warn about already consumed invoice preparation after successful invoice creation', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); jest.mocked(api.invoice).mockResolvedValueOnce({ ...record, status: 'INVOICED', version: 3, invoice: { id: 'i1', number: 'RE-1', status: 'DRAFT' } });
  const { dialog } = await openDetail({ ...record, status: 'CONFIRMED', version: 2 }); fireEvent.change(dialog.getByLabelText('Fälligkeitsdatum'), { target: { value: '2099-12-31' } }); fireEvent.click(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ })); fireEvent.click(dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' }));
  await screen.findByRole('heading', { name: '4. Verknüpfte Rechnung' }); fireEvent.click(dialog.getByRole('button', { name: 'Schließen', exact: true })); expect(confirm).not.toHaveBeenCalled(); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('keeps invoice-template disclosure read-only until explicitly loaded, then reuses validation and resets review', async () => {
  const { dialog } = await openDetail({ ...record, status: 'CONFIRMED' }); fireEvent.click(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ })); expect(dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' })).toBeEnabled();
  fireEvent.click(dialog.getByText('Rechnungstexte und Briefpapier anpassen')); expect(documentTemplatesApi.get).not.toHaveBeenCalled();
  fireEvent.click(dialog.getByRole('button', { name: 'Texte und Abstände für diesen Beleg anpassen' })); await dialog.findByLabelText('Text vor den Positionen'); expect(documentTemplatesApi.get).toHaveBeenCalledWith('invoice', 'c1');
  expect(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ })).not.toBeChecked(); fireEvent.click(dialog.getByText('Abstände und eigenes Briefpapier (Millimeter)')); fireEvent.change(dialog.getByLabelText('Rand links (mm)'), { target: { value: '999' } }); fireEvent.click(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ }));
  expect(dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' })).toBeDisabled(); fireEvent.click(dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' })); expect(api.invoice).not.toHaveBeenCalled();
  fireEvent.change(dialog.getByLabelText('Rand links (mm)'), { target: { value: '20' } }); expect(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ })).not.toBeChecked(); fireEvent.click(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ })); expect(dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' })).toBeEnabled();
});
it('requires a matching noncancelled source project and valid ordered invoice dates', async () => {
  const { dialog } = await openDetail({ ...record, status: 'CONFIRMED' }, [{ ...projects[0], status: 'cancelled' }, projects[1]]); expect(dialog.getByRole('alert')).toHaveTextContent('Fremde Projekte sind nicht zulässig');
  expect(dialog.queryByRole('option', { name: 'Wrong project' })).not.toBeInTheDocument(); fireEvent.click(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ })); expect(dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' })).toBeDisabled();
});
it.each([['', '2026-12-12'], ['2026-12-12', ''], ['2026-12-12', '2026-12-11']])('does not submit invalid invoice dates %s / %s', async (date, due) => {
  const { dialog } = await openDetail({ ...record, status: 'CONFIRMED' }); fireEvent.change(dialog.getByLabelText('Rechnungsdatum'), { target: { value: date } }); fireEvent.change(dialog.getByLabelText('Fälligkeitsdatum'), { target: { value: due } }); fireEvent.click(dialog.getByRole('checkbox', { name: /Belegstand, Kundenreferenzen|Gesamten bestätigten Auftrag/ }));
  const submit = dialog.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' }); expect(submit).toBeDisabled(); fireEvent.click(submit); expect(api.invoice).not.toHaveBeenCalled();
});
it('ignores a late successful commercial write after the board is unmounted', async () => {
  let complete!: (value: CustomerConfirmation) => void; jest.mocked(api.invoice).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; })); const changed = jest.fn(); searchApi.mockResolvedValueOnce(pageOf([{ ...record, status: 'CONFIRMED' }]));
  const view = render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={changed} />); fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' })); fireEvent.click(screen.getByRole('checkbox', { name: /Gesamten bestätigten Auftrag/ })); fireEvent.click(screen.getByRole('button', { name: 'Vollständigen Rechnungsentwurf erstellen' })); view.unmount();
  await act(async () => { complete({ ...record, status: 'INVOICED', version: 3 }); }); expect(changed).not.toHaveBeenCalled();
});

describe('confirmation creation close safety', () => {
  const openCreation = async () => {
    const onClose = jest.fn();
    const view = render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={onClose} />);
    await screen.findByLabelText('Bestellnummer des Kunden (optional)');
    return { ...view, onClose };
  };
  const changeReference = () => fireEvent.change(screen.getByLabelText('Bestellnummer des Kunden (optional)'), { target: { value: 'PO-00123' } });

  it.each([
    ['Belegdatum', '2026-12-01'], ['Liefer-/Leistungstermin (optional)', '2026-12-12'],
    ['Bestellnummer des Kunden (optional)', 'PO-00123'], ['Ihr Zeichen / Ansprechpartner (optional)', 'Bauleitung König'],
    ['Zahlungsbedingungen', '14 Tage netto\nMit Kunden abgestimmt'], ['Lieferbedingungen', 'Lieferung an Tor 3'],
    ['Steuersatz (%)', '7,00'], ['Steuerhinweis (bei Standard 0 % erforderlich)', 'Vereinbarter Hinweis'],
  ])('protects entered %s from the footer close without writing a confirmation', async (label, value) => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose } = await openCreation();
    fireEvent.change(screen.getByLabelText(label, { exact: true }), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(confirm).toHaveBeenCalledTimes(1); expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText(label, { exact: true })).toHaveValue(value);
    expect(api.create).not.toHaveBeenCalled(); expect(api.invoice).not.toHaveBeenCalled();
  });

  it.each(['footer', 'header', 'escape'])('uses the same rejected-then-accepted close guard for %s', async path => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose } = await openCreation(); changeReference();
    const close = () => path === 'escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }) : fireEvent.click(screen.getByRole('button', { name: path === 'header' ? 'Dialog schließen' : 'Schließen', exact: true }));
    close(); expect(confirm).toHaveBeenCalledTimes(1); expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Bestellnummer des Kunden (optional)')).toHaveValue('PO-00123');
    confirm.mockReturnValue(true); close(); expect(confirm).toHaveBeenCalledTimes(2); expect(onClose).toHaveBeenCalledTimes(1);
    expect(api.create).not.toHaveBeenCalled();
  });

  it('does not treat asynchronous initial fields or a review checkbox as edited business data', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose } = await openCreation();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(onClose).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); expect(api.create).not.toHaveBeenCalled();
  });

  it('clears only the close warning when the exact input baseline is restored', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose } = await openCreation(); changeReference();
    fireEvent.change(screen.getByLabelText('Bestellnummer des Kunden (optional)'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(confirm).not.toHaveBeenCalled(); expect(onClose).toHaveBeenCalledTimes(1); expect(api.create).not.toHaveBeenCalled();
  });

  it('protects a changed native tax selection without altering the existing tax contract', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose } = await openCreation();
    fireEvent.change(screen.getByLabelText('Steuerbehandlung der Auftragsbestätigung'), { target: { value: 'REVERSE_CHARGE_13B' } });
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(confirm).toHaveBeenCalledTimes(1); expect(onClose).not.toHaveBeenCalled(); expect(screen.getByLabelText('Steuersatz (%)')).toHaveValue('0'); expect(api.create).not.toHaveBeenCalled();
  });

  it('protects explicitly loaded document text and becomes clean after reverting the override', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose } = await openCreation();
    jest.mocked(documentTemplatesApi.get).mockResolvedValue({ template: defaultDocumentTemplate('orderConfirmation'), version: 1, inherited: true, source: 'company' });
    fireEvent.click(screen.getByRole('button', { name: 'Texte und Abstände für diesen Beleg anpassen' }));
    await screen.findByLabelText('Text vor den Positionen');
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(confirm).toHaveBeenCalledTimes(1); expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Anpassung verwerfen / zentrale Vorlage verwenden' }));
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(confirm).toHaveBeenCalledTimes(1); expect(onClose).toHaveBeenCalledTimes(1); expect(api.create).not.toHaveBeenCalled();
  });

  it('locks footer, header and Escape during an unresolved create and closes cleanly after acknowledgement', async () => {
    let complete!: (value: CustomerConfirmation) => void;
    jest.mocked(api.create).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose } = await openCreation(); changeReference();
    fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen' }));
    expect(screen.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled(); expect(confirm).not.toHaveBeenCalled(); expect(api.create).toHaveBeenCalledTimes(1);
    await act(async () => { complete(record); });
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(confirm).not.toHaveBeenCalled(); expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does not ask to discard a successfully stored confirmation', async () => {
    jest.mocked(api.create).mockResolvedValue(record);
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose } = await openCreation(); changeReference();
    fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen' }));
    await screen.findByText(/ist zentral gespeichert/); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(confirm).not.toHaveBeenCalled(); expect(onClose).toHaveBeenCalledTimes(1); expect(api.invoice).not.toHaveBeenCalled();
  });

  it('keeps edited values protected after an unconfirmed write without retrying', async () => {
    jest.mocked(api.create).mockRejectedValue(new Error('network'));
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose } = await openCreation(); changeReference();
    fireEvent.click(screen.getByRole('checkbox')); fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen' }));
    await screen.findByRole('alert'); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(onClose).not.toHaveBeenCalled(); expect(confirm).toHaveBeenCalledTimes(1); expect(api.create).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('Bestellnummer des Kunden (optional)')).toHaveValue('PO-00123');
  });

  it('starts a clean field baseline after changing company without preserving the previous reference', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose, rerender } = await openCreation(); changeReference();
    mockOrganization = 'b'; rerender(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={onClose} />);
    await screen.findByLabelText('Bestellnummer des Kunden (optional)');
    expect(screen.getByLabelText('Bestellnummer des Kunden (optional)')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(confirm).not.toHaveBeenCalled(); expect(onClose).toHaveBeenCalledTimes(1); expect(api.create).not.toHaveBeenCalled();
  });

  it('opens cleanly after an externally closed dialog is reopened', async () => {
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false), { onClose, rerender } = await openCreation(); changeReference();
    rerender(<CustomerOrderConfirmationDialog open={false} quoteId="q1" onClose={onClose} />);
    rerender(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={onClose} />);
    await screen.findByLabelText('Bestellnummer des Kunden (optional)');
    expect(screen.getByLabelText('Bestellnummer des Kunden (optional)')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(confirm).not.toHaveBeenCalled(); expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('read-only recovery after an unconfirmed commercial write', () => {
  const failedCreation = async () => {
    jest.mocked(api.create).mockRejectedValueOnce(new Error('connection lost'));
    const view = render(<CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} />);
    await screen.findByLabelText('Bestellnummer des Kunden (optional)');
    fireEvent.change(screen.getByLabelText('Bestellnummer des Kunden (optional)'), { target: { value: 'PO-RECOVERY' } });
    fireEvent.click(screen.getByRole('checkbox', { name: /^Angebotsstand, Kundenreferenzen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true }));
    await screen.findByRole('alert'); return view;
  };
  const failedBoard = async (status: 'DRAFT' | 'CONFIRMED') => {
    const source = { ...record, status, version: status === 'DRAFT' ? 1 : 2 };
    searchApi.mockResolvedValue(pageOf([source]));
    jest.mocked(api.list).mockResolvedValue([source]);
    jest.mocked(status === 'DRAFT' ? api.confirm : api.invoice).mockRejectedValueOnce(new Error('connection lost'));
    const changed = jest.fn(); const view = render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={changed} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' }));
    const dialog = within(screen.getByRole('dialog'));
    fireEvent.click(dialog.getByRole('checkbox', { name: status === 'DRAFT' ? /^Belegstand, Kundenreferenzen/ : /^Gesamten bestätigten Auftrag/ }));
    fireEvent.click(dialog.getByRole('button', { name: status === 'DRAFT' ? 'Auftragsbestätigung freigeben' : 'Vollständigen Rechnungsentwurf erstellen', exact: true }));
    await dialog.findByRole('alert'); return { ...view, source, changed, dialog };
  };
  it('locks entered creation fields and adopts the saved AB through a quote-scoped GET without another POST', async () => {
    await failedCreation(); expect(screen.getByLabelText('Bestellnummer des Kunden (optional)')).toBeDisabled();
    expect(screen.getByLabelText('Bestellnummer des Kunden (optional)')).toHaveValue('PO-RECOVERY');
    expect(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true })).toBeDisabled();
    jest.mocked(api.list).mockResolvedValueOnce([record]); fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }));
    await screen.findByText(/AB-2026-00001 ist zentral gespeichert/); expect(api.list).toHaveBeenLastCalledWith('q1'); expect(api.create).toHaveBeenCalledTimes(1); expect(api.confirm).not.toHaveBeenCalled(); expect(api.invoice).not.toHaveBeenCalled();
  });
  it('requires fresh review after a successful empty creation lookup and retains the same retry key', async () => {
    await failedCreation(); jest.mocked(api.list).mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }));
    await screen.findByText(/Noch keine Auftragsbestätigung gefunden/); expect(screen.getByLabelText('Bestellnummer des Kunden (optional)')).toHaveValue('PO-RECOVERY');
    const review = screen.getByRole('checkbox', { name: /^Angebotsstand, Kundenreferenzen/ }); expect(review).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true })).toBeDisabled();
    jest.mocked(api.create).mockResolvedValueOnce(record); fireEvent.click(review); fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true }));
    await screen.findByText(/ist zentral gespeichert/); expect(jest.mocked(api.create).mock.calls[1][0]).toEqual(jest.mocked(api.create).mock.calls[0][0]);
  });
  it('keeps creation blocked after a failed lookup and permits a later explicit read', async () => {
    await failedCreation(); jest.mocked(api.list).mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }));
    await screen.findByText(/Die Erstellung bleibt gesperrt/); expect(screen.getByLabelText('Bestellnummer des Kunden (optional)')).toBeDisabled(); expect(api.create).toHaveBeenCalledTimes(1);
    jest.mocked(api.list).mockResolvedValueOnce([record]); fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true })); await screen.findByText(/ist zentral gespeichert/);
  });
  it('clears the earlier empty-read notice when a new attempt becomes unconfirmed', async () => {
    await failedCreation(); jest.mocked(api.list).mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true })); await screen.findByText(/Noch keine Auftragsbestätigung gefunden/);
    jest.mocked(api.create).mockRejectedValueOnce(new Error('connection lost again'));
    fireEvent.click(screen.getByRole('checkbox', { name: /^Angebotsstand, Kundenreferenzen/ })); fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigung zentral erstellen', exact: true }));
    await screen.findByRole('alert'); expect(screen.queryByText(/Noch keine Auftragsbestätigung gefunden/)).not.toBeInTheDocument(); expect(api.create).toHaveBeenCalledTimes(2);
  });
  it.each(['DRAFT', 'CONFIRMED'] as const)('adopts the saved result after a lost %s response without repeating a write', async status => {
    const { dialog, changed } = await failedBoard(status);
    expect(dialog.getByRole('checkbox', { name: status === 'DRAFT' ? /^Belegstand, Kundenreferenzen/ : /^Gesamten bestätigten Auftrag/ })).toBeDisabled();
    const next: CustomerConfirmation = { ...record, version: status === 'DRAFT' ? 2 : 3, status: status === 'DRAFT' ? 'CONFIRMED' : 'INVOICED', invoice: status === 'DRAFT' ? null : { id: 'i1', number: 'RE-RECOVERED', status: 'DRAFT' } };
    jest.mocked(api.list).mockResolvedValueOnce([next]); fireEvent.click(dialog.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }));
    await dialog.findByText(status === 'DRAFT' ? /ist bereits freigegeben/ : /ist bereits zentral gespeichert/);
    expect(api.list).toHaveBeenLastCalledWith('q1'); expect(api.confirm).toHaveBeenCalledTimes(status === 'DRAFT' ? 1 : 0); expect(api.invoice).toHaveBeenCalledTimes(status === 'DRAFT' ? 0 : 1);
    expect(changed).toHaveBeenCalledTimes(status === 'DRAFT' ? 0 : 1);
    if (status === 'CONFIRMED') expect(dialog.getByRole('region', { name: 'Verknüpfte Rechnung', exact: true })).toHaveTextContent('RE-RECOVERED');
  });
  it.each(['missing', 'offline'])('retains the lock and entered invoice fields when recovery is %s', async reason => {
    const { dialog } = await failedBoard('CONFIRMED');
    if (reason === 'missing') jest.mocked(api.list).mockResolvedValueOnce([]); else jest.mocked(api.list).mockRejectedValueOnce(new Error('offline'));
    fireEvent.click(dialog.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }));
    await dialog.findByText(/Die Übernahme bleibt gesperrt/); expect(dialog.getByLabelText('Zugehöriges Projekt')).toHaveValue('p1'); expect(dialog.getByLabelText('Zugehöriges Projekt')).toBeDisabled();
    expect(api.invoice).toHaveBeenCalledTimes(1);
  });
  it('requires renewed approval when the saved confirmation is unchanged', async () => {
    const { dialog } = await failedBoard('DRAFT');
    fireEvent.click(dialog.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true }));
    await dialog.findByText(/Gespeicherter Stand geladen/);
    expect(dialog.getByRole('checkbox', { name: /^Belegstand, Kundenreferenzen/ })).not.toBeChecked();
    expect(dialog.getByRole('button', { name: 'Auftragsbestätigung freigeben', exact: true })).toBeDisabled(); expect(api.confirm).toHaveBeenCalledTimes(1);
  });
  it('keeps the failed-write fence when the detail is closed, the list refreshed and the same record reopened', async () => {
    const { dialog } = await failedBoard('DRAFT'); fireEvent.click(dialog.getByRole('button', { name: 'Schließen', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Auftragsbestätigungen aktualisieren', exact: true }));
    fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen', exact: true }));
    expect(screen.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true })).toBeEnabled();
    expect(screen.getByRole('checkbox', { name: /^Belegstand, Kundenreferenzen/ })).toBeDisabled(); expect(api.confirm).toHaveBeenCalledTimes(1);
  });
  it.each(['creation', 'invoice'])('ignores a late %s recovery after changing company', async mode => {
    let complete!: (rows: CustomerConfirmation[]) => void;
    const view = mode === 'creation' ? await failedCreation() : await failedBoard('CONFIRMED');
    jest.mocked(api.list).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Stand prüfen', exact: true })); mockOrganization = 'b';
    jest.mocked(api.list).mockResolvedValue([]);
    view.rerender(mode === 'creation' ? <CustomerOrderConfirmationDialog open quoteId="q1" onClose={jest.fn()} /> : <CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />);
    await act(async () => { complete([{ ...record, status: 'INVOICED', invoice: { id: 'i1', number: 'OLD-FIRM-INVOICE', status: 'DRAFT' } }]); });
    expect(screen.queryByText(/OLD-FIRM-INVOICE/)).not.toBeInTheDocument(); expect(screen.queryByText(/ist zentral gespeichert/)).not.toBeInTheDocument();
  });
});

describe('advance and final order billing', () => {
  it('explains the cent rounding conflict and enables a smaller advance', async () => {
    const confirmed: CustomerConfirmation = { ...record, status: 'CONFIRMED', version: 2,
      snapshot: { ...record.snapshot, currency: 'EUR', subtotalAmount: '0.06', taxAmount: '0.01', totalAmount: '0.07' } };
    searchApi.mockResolvedValue(pageOf([confirmed]));
    api.billingProgress = jest.fn().mockResolvedValue({
      progress: {
        currency: 'EUR', taxTreatment: 'STANDARD', taxRate: '19.00',
        orderSubtotalAmount: '0.06', orderTaxAmount: '0.01', orderTotalAmount: '0.07',
        billedAdvanceCount: 1, billedAdvanceSubtotalAmount: '0.03', billedAdvanceTaxAmount: '0.01', billedAdvanceTotalAmount: '0.04',
        remainingBillableNetAmount: '0.03', hasFullOrFinalInvoice: false, canCreateFull: false, canCreateAdvance: true, canCreateFinal: true,
      },
      billingInvoices: [{
        id: 'cent-billing', invoiceId: 'cent-invoice', invoiceNumber: 'INV-CENT-1', invoiceStatus: 'DRAFT',
        billingType: 'ADVANCE', sequenceNumber: 1, percentage: '50.00', subtotalAmount: '0.03', taxAmount: '0.01', totalAmount: '0.04',
        deductedAdvanceNet: '0.00', deductedAdvanceTax: '0.00', deductedAdvanceTotal: '0.00',
        issueDate: '2026-11-17', dueDate: '2026-11-17', createdAt: '2026-11-17T10:00:00.000Z',
      }],
    });
    render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={jest.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' }));
    const dialog = within(screen.getByRole('dialog'));
    await dialog.findByLabelText('Abrechnungsstand');
    fireEvent.change(dialog.getByLabelText('Abschlag Prozentsatz'), { target: { value: '50' } });
    expect(dialog.getByRole('alert')).toHaveTextContent('Bitte den Abschlag verringern.');
    fireEvent.click(dialog.getByRole('checkbox', { name: /Gesamten bestätigten Auftrag/ }));
    const submit = dialog.getByRole('button', { name: 'Abschlagsrechnung erstellen' });
    expect(submit).toBeDisabled();
    fireEvent.change(dialog.getByLabelText('Abschlag Prozentsatz'), { target: { value: '33' } });
    expect(dialog.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(dialog.getByRole('checkbox', { name: /Gesamten bestätigten Auftrag/ }));
    expect(submit).toBeEnabled();
  });

  it('loads billing progress, previews an advance invoice, and submits createAdvanceInvoice', async () => {
    const confirmedRecord: CustomerConfirmation = {
      ...record,
      status: 'CONFIRMED',
      version: 2,
      snapshot: { ...record.snapshot, currency: 'EUR', subtotalAmount: '1000.00', taxAmount: '190.00', totalAmount: '1190.00' },
    };
    searchApi.mockResolvedValue(pageOf([confirmedRecord]));
    (api as any).billingProgress = jest.fn().mockResolvedValue({
      progress: {
        currency: 'EUR', taxTreatment: 'STANDARD', taxRate: '19.00',
        orderSubtotalAmount: '1000.00', orderTaxAmount: '190.00', orderTotalAmount: '1190.00',
        billedAdvanceCount: 0, billedAdvanceSubtotalAmount: '0.00', billedAdvanceTaxAmount: '0.00', billedAdvanceTotalAmount: '0.00',
        remainingBillableNetAmount: '1000.00', hasFullOrFinalInvoice: false,
        canCreateFull: true, canCreateAdvance: true, canCreateFinal: true,
      },
      billingInvoices: [],
    });
    (api as any).createAdvanceInvoice = jest.fn().mockResolvedValue({
      id: 'b1', invoiceId: 'inv-adv-1', invoiceNumber: 'INV-2026-00011', invoiceStatus: 'DRAFT',
      billingType: 'ADVANCE', sequenceNumber: 1, percentage: '30.00',
      subtotalAmount: '300.00', taxAmount: '57.00', totalAmount: '357.00',
      deductedAdvanceNet: '0.00', deductedAdvanceTax: '0.00', deductedAdvanceTotal: '0.00',
      issueDate: '2026-11-12', dueDate: '2026-11-12', createdAt: '2026-11-12T10:00:00.000Z',
    });
    const onInvoiceCreated = jest.fn();
    render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={onInvoiceCreated} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' }));
    const dialog = within(screen.getByRole('dialog'));
    await dialog.findByLabelText('Abrechnungsstand');
    fireEvent.change(dialog.getByLabelText('Abrechnungsart'), { target: { value: 'ADVANCE' } });
    expect(dialog.getByText('357,00 €')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('checkbox', { name: /Gesamten bestätigten Auftrag/ }));
    fireEvent.click(dialog.getByRole('button', { name: 'Abschlagsrechnung erstellen' }));
    await waitFor(() => expect((api as any).createAdvanceInvoice).toHaveBeenCalledWith('ab1', expect.objectContaining({
      expectedVersion: 2, projectId: 'p1', mode: 'PERCENTAGE', percentage: '30', confirmation: 'CREATE_ADVANCE_ORDER_INVOICE',
    })));
    expect(onInvoiceCreated).toHaveBeenCalledTimes(1);
    await dialog.findByText(/INV-2026-00011 \(Abschlagsrechnung\)/);
  });

  it.each([{sameDay:false,unpaid:false,late:false},{sameDay:true,unpaid:false,late:false},{sameDay:false,unpaid:true,late:false},{sameDay:false,unpaid:false,late:true}])('creates a reviewed final invoice for same-day $sameDay / unpaid $unpaid / paid late $late',async({sameDay,unpaid,late})=>{
    const confirmedRecord:CustomerConfirmation={...record,status:'CONFIRMED',version:2,snapshot:{...record.snapshot,currency:'EUR',subtotalAmount:'1000.00',taxAmount:'190.00',totalAmount:'1190.00'}};
    searchApi.mockResolvedValue(pageOf([confirmedRecord]));
    const progress={progress:{currency:'EUR',taxTreatment:'STANDARD',taxRate:'19.00',orderSubtotalAmount:'1000.00',orderTaxAmount:'190.00',orderTotalAmount:'1190.00',billedAdvanceCount:1,billedAdvanceSubtotalAmount:'300.00',billedAdvanceTaxAmount:'57.00',billedAdvanceTotalAmount:'357.00',remainingBillableNetAmount:'700.00',hasFullOrFinalInvoice:false,canCreateFull:false,canCreateAdvance:true,canCreateFinal:true},
      billingInvoices:[{id:'b1',invoiceId:'inv-adv-1',invoiceNumber:'INV-ADV-1',invoiceStatus:late?'PAID':'SENT',billingType:'ADVANCE',sequenceNumber:1,percentage:null,subtotalAmount:'300.00',taxAmount:'57.00',totalAmount:'357.00',deductedAdvanceNet:'0.00',deductedAdvanceTax:'0.00',deductedAdvanceTotal:'0.00',issueDate:'2026-10-02',dueDate:'2026-10-25',createdAt:'2026-10-02T10:00:00Z'}],
      advancePayments:[{invoiceId:'inv-adv-1',number:'INV-ADV-1',state:late?'PAID':unpaid?'OPEN':'PARTIAL',receivedAmount:late?'357.00':unpaid?'0.00':'120.00',lastPaidOn:late?'2026-10-21':null}],advancePaymentReviewHash:'c'.repeat(64)};
    const receiptPreview={serviceCompletedOn:'2026-10-20',state:sameDay?'SAME_DAY_REVIEW':'READY',advances:[{invoiceId:'inv-adv-1',number:'INV-ADV-1',receivedGross:late?'357.00':unpaid?'0.00':'120.00',outstandingGross:late?'0.00':unpaid?'357.00':'237.00',beforeService:sameDay||unpaid||late?{net:'0.00',tax:'0.00',gross:'0.00'}:{net:'100.84',tax:'19.16',gross:'120.00'},onServiceDayGross:sameDay?'120.00':'0.00',afterServiceGross:late?'357.00':'0.00',lastReceivedOn:late?'2026-10-21':undefined}],deducted:{net:'100.84',tax:'19.16',gross:'120.00'},payable:{net:'899.16',tax:'170.84',gross:'1070.00'}};
    api.billingProgress=jest.fn().mockImplementation(async(_id,_signal,date)=>({...progress,...(date?{receiptPreview}:{})})) as any;
    api.createFinalInvoice=jest.fn().mockResolvedValue({data:{invoiceNumber:'INV-FINAL-1'},orderConfirmation:{...confirmedRecord,status:'INVOICED',version:3}});
    const changed=jest.fn();render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={changed}/>);
    fireEvent.click(await screen.findByRole('button',{name:'Prüfen / weiterführen'}));const dialog=within(screen.getByRole('dialog'));
    await dialog.findByLabelText('Bisherige Abschlags- und Schlussrechnungen');
    fireEvent.change(dialog.getByLabelText('Abrechnungsart'),{target:{value:'FINAL'}});
    expect(dialog.getByRole('button',{name:'Schlussrechnung erstellen'})).toBeDisabled();
    fireEvent.change(dialog.getByLabelText('Datum der Leistungsausführung'),{target:{value:'2026-10-20'}});
    if(sameDay){
      const proof=within(await dialog.findByRole('group',{name:'Zahlung am Leistungstag'}));
      fireEvent.change(proof.getByLabelText('Letzter Zahlungseingang'),{target:{value:'09:00'}});
      fireEvent.change(proof.getByLabelText('Leistung ausgeführt um'),{target:{value:'10:00'}});
      fireEvent.change(proof.getByLabelText('Nachweis zu Zahlung und Leistung'),{target:{value:'Kontoauszug und Abnahmeprotokoll'}});
    }
    if(late){
      fireEvent.change(dialog.getByLabelText('Rechnungsdatum'),{target:{value:'2026-10-20'}});
      await dialog.findByText(/Zahlungseingang liegt nach dem Rechnungsdatum/);
      expect(dialog.getByRole('button',{name:'Schlussrechnung erstellen'})).toBeDisabled();
      fireEvent.change(dialog.getByLabelText('Rechnungsdatum'),{target:{value:'2026-10-22'}});
    }
    await waitFor(()=>expect(dialog.getByLabelText('Vorschau Schlussrechnung')).toHaveTextContent(late?'833,00 €':unpaid?'1.190,00 €':'1.070,00 €'));
    expect(dialog.getByText(/mit ihrem Versand in die Schlussrechnung übernommen/)).toBeVisible();
    fireEvent.click(dialog.getByRole('checkbox',{name:/Gesamten bestätigten Auftrag/}));
    fireEvent.click(dialog.getByRole('button',{name:'Schlussrechnung erstellen'}));
    await waitFor(()=>expect(api.createFinalInvoice).toHaveBeenCalledWith('ab1',expect.objectContaining({transferAdvanceBalances:'TRANSFER_UNPAID_ADVANCE_BALANCES',paymentReviewHash:'c'.repeat(64),serviceCompletedOn:'2026-10-20'})));
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('requires a cleared payment and service date before previewing and submitting a final invoice', async () => {
    const confirmedRecord: CustomerConfirmation = {
      ...record,
      status: 'CONFIRMED',
      version: 2,
      snapshot: { ...record.snapshot, currency: 'EUR', subtotalAmount: '1000.00', taxAmount: '190.00', totalAmount: '1190.00' },
    };
    searchApi.mockResolvedValue(pageOf([confirmedRecord]));
    const progress = {
      progress: {
        currency: 'EUR' as const, taxTreatment: 'STANDARD' as const, taxRate: '19.00',
        orderSubtotalAmount: '1000.00', orderTaxAmount: '190.00', orderTotalAmount: '1190.00',
        billedAdvanceCount: 1, billedAdvanceSubtotalAmount: '300.00', billedAdvanceTaxAmount: '57.00', billedAdvanceTotalAmount: '357.00',
        remainingBillableNetAmount: '700.00', hasFullOrFinalInvoice: false,
        canCreateFull: false, canCreateAdvance: true, canCreateFinal: true,
      },
      billingInvoices: [{
        id: 'b1', invoiceId: 'inv-adv-1', invoiceNumber: 'INV-2026-00011', invoiceStatus: 'SENT',
        billingType: 'ADVANCE' as const, sequenceNumber: 1, percentage: '30.00',
        subtotalAmount: '300.00', taxAmount: '57.00', totalAmount: '357.00',
        deductedAdvanceNet: '0.00', deductedAdvanceTax: '0.00', deductedAdvanceTotal: '0.00',
        issueDate: '2026-11-12', dueDate: '2026-11-12', createdAt: '2026-11-12T10:00:00.000Z',
      }],
    };
    const paid = { invoiceId: 'inv-adv-1', number: 'INV-2026-00011', state: 'PAID' as const, receivedAmount: '357.00', lastPaidOn: '2026-11-13' };
    api.billingProgress = jest.fn()
      .mockResolvedValueOnce({ ...progress, advancePayments: [{ ...paid, state: 'PARTIAL', receivedAmount: '120.00', lastPaidOn: null }] })
      .mockResolvedValue({ ...progress, advancePayments: [paid], advancePaymentReviewHash: 'b'.repeat(64) });
    (api as any).createFinalInvoice = jest.fn().mockResolvedValue({
      data: {
        id: 'b2', invoiceId: 'inv-final-1', invoiceNumber: 'INV-2026-00012', invoiceStatus: 'DRAFT',
        billingType: 'FINAL', sequenceNumber: 2, percentage: null,
        subtotalAmount: '700.00', taxAmount: '133.00', totalAmount: '833.00',
        deductedAdvanceNet: '300.00', deductedAdvanceTax: '57.00', deductedAdvanceTotal: '357.00',
        issueDate: '2026-11-12', dueDate: '2026-11-12', createdAt: '2026-11-12T11:00:00.000Z',
      },
      orderConfirmation: { ...confirmedRecord, status: 'INVOICED', version: 3, invoice: { id: 'inv-final-1', number: 'INV-2026-00012', status: 'DRAFT' } },
    });
    const onInvoiceCreated = jest.fn();
    render(<CustomerOrderConfirmationBoard projects={projects} onInvoiceCreated={onInvoiceCreated} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Prüfen / weiterführen' }));
    const dialog = within(screen.getByRole('dialog'));
    await dialog.findByLabelText('Bisherige Abschlags- und Schlussrechnungen');
    fireEvent.change(dialog.getByLabelText('Abrechnungsart'), { target: { value: 'FINAL' } });
    expect(dialog.getByRole('alert')).toHaveTextContent('offene oder teilweise bezahlte Abschläge');
    expect(dialog.getByRole('button', { name: 'Schlussrechnung erstellen' })).toBeDisabled();
    fireEvent.click(dialog.getByRole('button', { name: 'Zahlungsstand aktualisieren' }));
    await dialog.findByText(/Bezahlt am 13.11.2026/);
    fireEvent.change(dialog.getByLabelText('Datum der Leistungsausführung'), { target: { value: '2026-11-13' } });
    const evidence = within(dialog.getByRole('group',{name:'Zahlung am Leistungstag'}));
    fireEvent.change(evidence.getByLabelText('Letzter Zahlungseingang'), { target: { value: '10:30' } });
    fireEvent.change(evidence.getByLabelText('Leistung ausgeführt um'), { target: { value: '09:00' } });
    fireEvent.change(evidence.getByLabelText('Nachweis zu Zahlung und Leistung'), { target: { value: 'Kontoauszug 7 und Abnahmeprotokoll 1' } });
    expect(dialog.getByRole('alert')).toHaveTextContent('vor der Leistungsausführung');
    fireEvent.change(evidence.getByLabelText('Leistung ausgeführt um'), { target: { value: '11:00' } });
    expect(dialog.getByText('833,00 €')).toBeInTheDocument();
    fireEvent.click(dialog.getByRole('checkbox', { name: /Gesamten bestätigten Auftrag/ }));
    fireEvent.click(dialog.getByRole('button', { name: 'Schlussrechnung erstellen' }));
    await waitFor(() => expect((api as any).createFinalInvoice).toHaveBeenCalledWith('ab1', expect.objectContaining({
      expectedVersion: 2, projectId: 'p1', serviceCompletedOn: '2026-11-13', confirmation: 'CREATE_FINAL_ORDER_INVOICE',
      sameDayReviewHash:'b'.repeat(64), sameDayEvidence:{ latestReceiptTime:'10:30', completionTime:'11:00', reference:'Kontoauszug 7 und Abnahmeprotokoll 1' },
    })));
    expect(onInvoiceCreated).toHaveBeenCalledTimes(1);
    await dialog.findByText(/INV-2026-00012 \(Schlussrechnung\)/);
  });
});
