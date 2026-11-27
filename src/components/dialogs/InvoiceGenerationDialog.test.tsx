import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { InvoiceGenerationDialog } from './InvoiceGenerationDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import invoiceService, { InvoiceIssuerConfigurationError } from '@/services/invoiceGenerationService';
import { createProjectInvoice, downloadInvoicePdf, findInvoiceCreationAttempt, getInvoiceIssuerProfile, type InvoiceRecord } from '@/services/api/invoiceWorkflowApi';
import { dialogDraftKey } from '@/domain/dialogDraftFields';
import { documentTemplatesApi } from '@/services/api/documentTemplates.api';
import { defaultDocumentTemplate } from '@/domain/documentTemplates';
import { ApiError } from '@/services/apiClient';

let mockUser = { id: 'manager-a', organizationId: 'company-a', role: 'MANAGER' };
const mockToast = jest.fn();
jest.mock('@/utils/env', () => ({ getEnvVar: (key: string, fallback?: string) => key === 'VITE_USE_API' ? 'true' : fallback }));
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mockToast }) }));
jest.mock('@/services/api/invoiceWorkflowApi', () => ({ createProjectInvoice: jest.fn(), downloadInvoicePdf: jest.fn(), findInvoiceCreationAttempt: jest.fn(), getInvoiceIssuerProfile: jest.fn() }));
jest.mock('@/services/api/documentTemplates.api', () => ({ documentTemplatesApi: { get: jest.fn() } }));
jest.mock('jspdf', () => jest.fn());
// Catalog transport is covered separately; this verifies the editor's exact copy.
jest.mock('@/components/position-catalog/CompanyPositionPicker', () => ({ CompanyPositionPicker: ({ onSelect }: { onSelect: (value: unknown) => void }) => <button type="button" onClick={() => onSelect({ description: 'Material aus Firmenkatalog', unit: 'm', unitPrice: 185.5678, taxRate: 19, category: 'Metallbau' })}>Laborposition einsetzen</button> }));

const project = { id: 'project-a', name: 'Werkhalle Nord', customerId: 'customer-a', customer: 'Kunde A GmbH', customerAddress: 'Werkstraße 1\n12345 Musterstadt', customerEmail: 'kunde@example.test' };
const issuer = { name: 'Testbetrieb', street: 'Laborweg 1', postalCode: '12345', city: 'Musterstadt', countryCode: 'DE', taxNumber: '123/456', email: 'labor@example.test' };
const record = (patch: Partial<InvoiceRecord> = {}): InvoiceRecord => ({ id: 'invoice-a', number: 'RE-LAB-001', projectId: project.id, customerId: project.customerId, status: 'draft', currency: 'EUR', issueDate: '2026-10-18', dueDate: '2026-11-18', subtotalAmount: 200, taxAmount: 38, totalAmount: 238, taxTreatment: 'standard', issuerSnapshot: issuer, lineItems: [], ...patch });
const recoveredRecord = (patch: Partial<InvoiceRecord> = {}): InvoiceRecord => record({ customerSnapshot: { name: 'Gespeicherter Kunde GmbH', email: 'gespeichert@example.test', address: { street: 'Altweg 7', postalCode: '54321', city: 'Altstadt', countryCode: 'DE' } },
  lineItems: [{ id: 'saved-line', description: 'Gespeicherte Montage', quantity: 2, unit: 'Std.', unitPrice: 185.5678, taxRate: 19 }], ...patch });
const pendingAttempt = (value = 'invoice-pending-attempt') => { const key = dialogDraftKey('company-a', 'manager-a', `invoice-create-attempt:${project.id}:no-quote`)!; sessionStorage.setItem(key, value); return key; };
const close = jest.fn();
type Options = Partial<React.ComponentProps<typeof InvoiceGenerationDialog>>;
const surface = (options: Options = {}) => <DialogManagerProvider><InvoiceGenerationDialog open onOpenChange={close} projectData={{ ...project }} {...options} /></DialogManagerProvider>;
const show = (options: Options = {}) => render(surface(options));
const tab = (name: 'details' | 'positions' | 'preview') => fireEvent.mouseDown(screen.getByRole('tab', { name: { details: '1. Beleg und Kunde', positions: '2. Positionen', preview: '3. Prüfen und PDF' }[name], exact: true }), { button: 0, ctrlKey: false });
const fill = (name: string, value: string) => fireEvent.change(screen.getByLabelText(name, { exact: true }), { target: { value } });
function add(description = 'Montage nach Zeichnung', quantity = '2', price = '100', tax = '19') {
  tab('positions'); fill('Beschreibung', description); fill('Menge', quantity); fill('Einheit', 'Std.'); fill('Einzelpreis (EUR)', price); fill('MwSt. %', tax);
  fireEvent.click(screen.getByRole('button', { name: 'Position übernehmen', exact: true }));
}
function review() { tab('preview'); fireEvent.click(screen.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft' })); }
function generate() { fireEvent.click(screen.getByRole('button', { name: 'Entwurf speichern & PDF öffnen', exact: true })); }
const draftKey = () => Object.keys(sessionStorage).find(key => key.includes(encodeURIComponent('form:invoice-create:')))!;
beforeAll(() => { let key = 0; Object.defineProperty(crypto, 'randomUUID', { configurable: true, value: () => `invoice-test-${++key}` }); });
beforeEach(() => {
  jest.clearAllMocks(); sessionStorage.clear(); mockUser = { id: 'manager-a', organizationId: 'company-a', role: 'MANAGER' };
  jest.mocked(getInvoiceIssuerProfile).mockResolvedValue(issuer); jest.mocked(createProjectInvoice).mockResolvedValue(record()); jest.mocked(downloadInvoicePdf).mockResolvedValue(new Blob(['%PDF-laboratory']));
  jest.mocked(findInvoiceCreationAttempt).mockResolvedValue(recoveredRecord());
  jest.mocked(documentTemplatesApi.get).mockResolvedValue({ template: defaultDocumentTemplate('invoice'), inherited: true, version: 1 } as Awaited<ReturnType<typeof documentTemplatesApi.get>>);
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: jest.fn(() => 'blob:invoice-test') }); Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: jest.fn() });
});
afterEach(() => jest.restoreAllMocks());

it('does not mount, consume a number or call services when closed', () => {
  const number = jest.spyOn(invoiceService, 'generateInvoiceNumber'); show({ open: false });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(number).not.toHaveBeenCalled(); expect(getInvoiceIssuerProfile).not.toHaveBeenCalled();
});
it('blocks direct central creation for USER without displaying commercial editor inputs', () => {
  mockUser.role = 'USER'; show(); expect(screen.getByRole('alert')).toHaveTextContent('Nur Administration'); expect(screen.queryByRole('tab')).not.toBeInTheDocument(); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it('uses three steps, one footer preview and a read-only central number/customer', () => {
  const number = jest.spyOn(invoiceService, 'generateInvoiceNumber'); show();
  expect(screen.getByRole('dialog', { name: 'Rechnung erstellen' })).toHaveAttribute('aria-modal', 'true');
  expect(screen.getAllByRole('tab')).toHaveLength(3); expect(screen.getByLabelText('Rechnungsnummer')).toHaveAttribute('readonly'); expect(screen.getByLabelText('Rechnungsnummer')).toHaveValue('Wird beim zentralen Speichern vergeben');
  expect(screen.getByLabelText('Kundenname')).toBeDisabled(); expect(screen.getByLabelText('Adresse')).toHaveValue(project.customerAddress);
  expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('0,00 €'); expect(document.querySelectorAll('output')).toHaveLength(1);
  expect(screen.queryByLabelText('Zahlungsbedingungen')).not.toBeInTheDocument(); expect(number).not.toHaveBeenCalled(); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it('reading steps and print defaults does not create a dirty warning or a business write', () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); show(); tab('positions'); tab('preview'); tab('details');
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen', exact: true })); expect(close).toHaveBeenCalledWith(false); expect(confirm).not.toHaveBeenCalled(); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it('calculates only adopted rows and requires explicit review, reset by changed inputs', () => {
  show(); add(); expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('238,00 €');
  expect(screen.getByRole('button', { name: 'Entwurf speichern & PDF öffnen' })).toBeDisabled(); review(); expect(screen.getByRole('button', { name: 'Entwurf speichern & PDF öffnen' })).toBeEnabled();
  tab('details'); fill('Faelligkeitsdatum', '2026-01-01'); tab('preview'); expect(screen.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft' })).not.toBeChecked(); expect(screen.getByRole('button', { name: 'Entwurf speichern & PDF öffnen' })).toBeDisabled();
});
it('does not silently omit a started unadopted position from the save', () => {
  show(); add(); review(); tab('positions'); fill('Beschreibung', 'Noch nicht übernommen'); tab('preview');
  expect(screen.getByText('Begonnene Position zuerst übernehmen oder ihre Beschreibung leeren.')).toBeInTheDocument(); expect(screen.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft' })).toBeDisabled(); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it('previews the V1 line-net/group-VAT calculation without reducing unit-price precision', () => {
  show(); add('Feinpreis', '2', '185.5678'); expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('441,66 €');
});
it('keeps decimal halfway rounding correct in a standard zero-rate preview', () => {
  show(); add('Centgrenze', '1', '1.015', '0'); expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('1,02 €');
});
it('blocks overprecise new prices with an explanation instead of silently rounding the input', () => {
  show(); add('Zu genauer Preis', '1', '1.00001'); tab('preview');
  expect(screen.getByText(/Nachkommastellen und Betragsgrenzen der Positionen prüfen/)).toBeInTheDocument();
  expect(screen.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft' })).toBeDisabled(); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it('recovers a V1 invoice with its saved line net, VAT group and total', async () => {
  pendingAttempt(); const found = recoveredRecord({ calculationPolicy:'LINE_NET_VAT_GROUP_HALF_UP_V1',subtotalAmount:371.14,taxAmount:70.52,totalAmount:441.66,
    taxBreakdown:[{ rate:'19.00',taxableAmount:'371.14',taxAmount:'70.52' }],lineItems:recoveredRecord().lineItems.map(line=>({ ...line,netAmount:371.14 })) });
  jest.mocked(findInvoiceCreationAttempt).mockResolvedValue(found); show();
  fireEvent.click(screen.getByRole('button',{ name:'Gespeicherten Beleg suchen' })); await screen.findByRole('button',{ name:'Gespeichertes PDF öffnen' });
  expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('441,66 €'); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it('uses frozen V1 server positions after a successful POST, not a cached binary-rounded row', async () => {
  const created=recoveredRecord({ calculationPolicy:'LINE_NET_VAT_GROUP_HALF_UP_V1',subtotalAmount:1.01,taxAmount:0.19,totalAmount:1.20,
    taxBreakdown:[{ rate:'19.00',taxableAmount:'1.01',taxAmount:'0.19' }],lineItems:[{ id:'saved-cent',description:'Gespeicherter Centbetrag',quantity:1,unit:'Stk.',unitPrice:1.005,taxRate:19,netAmount:1.01 }] });
  jest.mocked(createProjectInvoice).mockResolvedValue(created); show(); add('Lokale Position', '1', '1.005'); review(); generate(); await screen.findByTitle('Rechnung PDF-Vorschau');
  tab('positions'); expect(screen.getByText('Gespeicherter Centbetrag')).toBeInTheDocument(); expect(screen.getByText(/= 1,01 €/)).toBeInTheDocument();
  expect(screen.queryByText('Lokale Position')).not.toBeInTheDocument(); expect(createProjectInvoice).toHaveBeenCalledTimes(1);
});
it.each(['unknown-policy','wrong-line','wrong-vat','wrong-gross'])('keeps recovery locked for damaged V1 calculation: %s',async change=>{
  const key=pendingAttempt(); const found=recoveredRecord({ calculationPolicy:'LINE_NET_VAT_GROUP_HALF_UP_V1',subtotalAmount:371.14,taxAmount:70.52,totalAmount:441.66,
    taxBreakdown:[{ rate:'19.00',taxableAmount:'371.14',taxAmount:'70.52' }],lineItems:recoveredRecord().lineItems.map(line=>({ ...line,netAmount:371.14 })) });
  if(change==='unknown-policy') found.calculationPolicy='FUTURE';
  if(change==='wrong-line') found.lineItems[0].netAmount=371.13;
  if(change==='wrong-vat') found.taxBreakdown![0].taxAmount='70.51';
  if(change==='wrong-gross') found.totalAmount=441.65;
  jest.mocked(findInvoiceCreationAttempt).mockResolvedValue(found); show(); fireEvent.click(screen.getByRole('button',{ name:'Gespeicherten Beleg suchen' }));
  await screen.findByText(/Der gespeicherte Beleg konnte nicht sicher zugeordnet werden/); expect(sessionStorage.getItem(key)).toBe('invoice-pending-attempt');
  expect(createProjectInvoice).not.toHaveBeenCalled(); expect(downloadInvoicePdf).not.toHaveBeenCalled();
});
it('copies the catalog selling rate at four decimals and submits reviewed section metadata once', async () => {
  show(); tab('positions'); fireEvent.click(screen.getByRole('button', { name: 'Laborposition einsetzen' }));
  expect(screen.getByLabelText('Einzelpreis (EUR)')).toHaveValue(185.5678); fireEvent.click(screen.getByRole('button', { name: 'Position übernehmen' })); review(); generate();
  await waitFor(() => expect(createProjectInvoice).toHaveBeenCalledTimes(1)); expect(createProjectInvoice).toHaveBeenCalledWith(project.id, expect.objectContaining({ customerId: project.customerId, lineItems: [expect.objectContaining({ description: 'Material aus Firmenkatalog', quantity: 1, unitPrice: 185.5678, taxRate: 19, sectionTitle: 'Metallbau', metadata: expect.objectContaining({ category: 'Metallbau', section: expect.objectContaining({ title: 'Metallbau', sortOrder: 0 }) }) })] }));
  await screen.findByTitle('Rechnung PDF-Vorschau');
  await waitFor(() => expect(downloadInvoicePdf).toHaveBeenCalledWith('invoice-a', 'portrait', 'digital'));
});
it('requires an explanation for standard zero-rate lines and keeps the existing reverse-charge guard', () => {
  show(); add('Bauleistung', '2', '100', '0'); tab('preview'); expect(screen.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft' })).toBeDisabled();
  tab('details'); fill('Steuerhinweis bei Positionen mit 0 %', 'Geprüfter Grund'); review(); expect(screen.getByRole('button', { name: 'Entwurf speichern & PDF öffnen' })).toBeEnabled();
  // Treatment choice uses existing buttons; entering this mode never confirms it.
  tab('details'); fireEvent.click(screen.getByRole('button', { name: 'Bauleistung nach § 13b UStG' })); tab('preview'); expect(screen.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft' })).toBeDisabled();
  tab('details'); fill('Nachweis / Prüfvermerk', 'Prüfung im Labor'); fireEvent.click(screen.getByRole('checkbox', { name: /Voraussetzungen/ })); review(); expect(screen.getByRole('button', { name: 'Entwurf speichern & PDF öffnen' })).toBeEnabled();
});
it('blocks malformed spacing and resets review when the template changes', async () => {
  show(); add(); review(); tab('details'); fireEvent.click(screen.getByRole('button', { name: 'Texte und Abstände für diesen Beleg anpassen' }));
  await screen.findByText('Abstände und eigenes Briefpapier (Millimeter)'); fireEvent.click(screen.getByText('Abstände und eigenes Briefpapier (Millimeter)')); fill('Rand links (mm)', '999');
  tab('preview'); expect(screen.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft' })).toBeDisabled(); expect(screen.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft' })).not.toBeChecked(); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it('does not overwrite typed input when a refreshed parent passes another object for the same project', () => {
  const view = show(); add(); tab('positions'); fill('Beschreibung', 'Offene Reparatur');
  view.rerender(surface({ projectData: { ...project, name: 'Hintergrundaktualisierung', customer: 'Nicht still ersetzen' } }));
  expect(screen.getByLabelText('Beschreibung')).toHaveValue('Offene Reparatur'); expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('238,00 €');
});
it('guards both close paths and explicitly restores adopted and pending rows, not the review checkbox', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const view = show(); add(); tab('positions'); fill('Beschreibung', 'Reparatur in Arbeit');
  fireEvent.click(screen.getByRole('button', { name: 'Abbrechen', exact: true })); expect(close).not.toHaveBeenCalled(); expect(confirm).toHaveBeenCalledTimes(1);
  confirm.mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Fenster schließen', exact: true })); expect(close).toHaveBeenCalledWith(false);
  view.rerender(surface({ open: false })); view.rerender(surface());
  fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); tab('positions'); expect(screen.getByLabelText('Beschreibung')).toHaveValue('Reparatur in Arbeit'); expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('238,00 €');
  fill('Beschreibung', ''); tab('preview'); expect(screen.getByRole('checkbox', { name: 'Rechnungsentwurf geprüft' })).not.toBeChecked();
});
it.each(['project', 'company', 'user'])('does not restore another %s scope', async scope => {
  const view = show(); add(); view.rerender(surface({ open: false }));
  if (scope === 'company') mockUser.organizationId = 'company-b'; if (scope === 'user') mockUser.id = 'manager-b';
  view.rerender(surface(scope === 'project' ? { projectData: { ...project, id: 'project-b' } } : {}));
  expect(screen.queryByRole('button', { name: 'Zwischenentwurf wiederherstellen' })).not.toBeInTheDocument(); expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('0,00 €');
});
it('shares the busy lock across close, tabs, inputs and repeated generation', async () => {
  let loaded!: (value: typeof issuer) => void; jest.mocked(getInvoiceIssuerProfile).mockImplementation(() => new Promise(resolve => { loaded = resolve; }));
  show(); add(); review(); generate(); fireEvent.click(screen.getByRole('button', { name: 'Wird vorbereitet…' }));
  expect(getInvoiceIssuerProfile).toHaveBeenCalledTimes(1); expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeDisabled(); expect(screen.getAllByRole('tab').every(tab => tab.hasAttribute('disabled'))).toBe(true);
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(close).not.toHaveBeenCalled();
  await act(async () => loaded(issuer)); await waitFor(() => expect(createProjectInvoice).toHaveBeenCalledTimes(1)); await screen.findByTitle('Rechnung PDF-Vorschau');
});
it('retains an uncertain POST marker across reopen and allows only read-only input restoration', async () => {
  jest.mocked(createProjectInvoice).mockRejectedValue(new Error('Response lost')); const view = show(); add(); review(); generate();
  await screen.findByText(/Möglicherweise wurde bereits ein Entwurf/); expect(createProjectInvoice).toHaveBeenCalledTimes(1); expect(downloadInvoicePdf).not.toHaveBeenCalled();
  view.rerender(surface({ open: false })); view.rerender(surface());
  fireEvent.click(await screen.findByRole('button', { name: 'Eingaben zum Abgleich wiederherstellen' })); tab('positions'); expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('238,00 €'); expect(screen.getByLabelText('Beschreibung')).toBeDisabled();
  tab('preview'); expect(screen.queryByRole('button', { name: 'Entwurf speichern & PDF öffnen' })).not.toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' })).toBeEnabled(); expect(createProjectInvoice).toHaveBeenCalledTimes(1);
});
it('persists the exact server deduplication key before a POST and keeps it after a lost reply', async () => {
  let pendingKey = '';
  jest.mocked(createProjectInvoice).mockImplementation(async (_project, payload) => {
    pendingKey = payload.idempotencyKey;
    expect(pendingKey).toMatch(/^invoice-test-\d+$/);
    const marker = Object.keys(sessionStorage).find(key => key.includes(encodeURIComponent('invoice-create-attempt:')))!;
    expect(sessionStorage.getItem(marker)).toBe(pendingKey);
    throw new Error('Reply lost');
  });
  show(); add(); review(); generate();
  await screen.findByText(/Möglicherweise wurde bereits ein Entwurf/);
  expect(pendingKey).not.toBe(''); expect(Object.values(sessionStorage)).toContain(pendingKey);
  expect(createProjectInvoice).toHaveBeenCalledTimes(1);
});
it('keeps an idempotency conflict locked instead of authorizing a fresh creation', async () => {
  jest.mocked(createProjectInvoice).mockRejectedValue(new ApiError('invoice_creation_idempotency_conflict', 409, '409'));
  show(); add(); review(); generate(); await screen.findByText(/Möglicherweise wurde bereits ein Entwurf/);
  expect(screen.queryByRole('button', { name: 'Entwurf speichern & PDF öffnen' })).not.toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' })).toBeEnabled();
  expect(Object.keys(sessionStorage).some(key => key.includes(encodeURIComponent('invoice-create-attempt:')))).toBe(true);
  expect(createProjectInvoice).toHaveBeenCalledTimes(1); expect(downloadInvoicePdf).not.toHaveBeenCalled();
});
it('keeps a definite server rejection editable and never falls back to a local invoice PDF', async () => {
  jest.mocked(createProjectInvoice).mockRejectedValue(new ApiError('Rejected', 400, '400')); const localPdf = jest.spyOn(invoiceService, 'generateInvoicePDF'); show(); add(); review(); generate();
  await screen.findByText(/Der Server hat die Entwurfsanlage abgelehnt/); tab('positions'); expect(screen.getByLabelText('Beschreibung')).toBeEnabled(); expect(localPdf).not.toHaveBeenCalled(); expect(downloadInvoicePdf).not.toHaveBeenCalled();
});
it.each([{ projectId: 'foreign-project' }, { customerId: 'foreign-customer' }, { totalAmount: NaN }, { taxTreatment: 'reverse_charge_13b' as const }])('does not show or download an unrelated or malformed save ACK %j', async patch => {
  jest.mocked(createProjectInvoice).mockResolvedValue(record(patch)); show(); add(); review(); generate(); await screen.findByText(/Möglicherweise wurde bereits ein Entwurf/);
  expect(downloadInvoicePdf).not.toHaveBeenCalled(); expect(screen.queryByText(/ist zentral gespeichert/)).not.toBeInTheDocument();
});
it('retries only the PDF after a confirmed save and locks saved financial fields', async () => {
  jest.mocked(downloadInvoicePdf).mockRejectedValueOnce(new Error('PDF unavailable')).mockResolvedValueOnce(new Blob(['%PDF-retry'])); show(); add(); review(); generate();
  await screen.findByText(/Ein bereits bestätigter Rechnungsentwurf bleibt gespeichert/); tab('positions'); expect(screen.getByLabelText('Beschreibung')).toBeDisabled(); tab('preview');
  fireEvent.click(screen.getByRole('button', { name: 'Gespeichertes PDF öffnen' })); await screen.findByTitle('Rechnung PDF-Vorschau');
  expect(createProjectInvoice).toHaveBeenCalledTimes(1); expect(downloadInvoicePdf).toHaveBeenCalledTimes(2); expect(screen.queryByRole('button', { name: 'Per E-Mail senden' })).not.toBeInTheDocument();
});
it('shows confirmed server totals, preserves both print choices and uses the real invoice number for download', async () => {
  const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false); const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  jest.mocked(createProjectInvoice).mockResolvedValue(record({ subtotalAmount: 200.01, taxAmount: 38, totalAmount: 238.01 })); show(); add(); review(); generate(); await screen.findByTitle('Rechnung PDF-Vorschau');
  expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('238,01 €'); expect(screen.getAllByRole('button', { name: 'PDF herunterladen' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'PDF herunterladen' })); expect(click).toHaveBeenCalledTimes(1);
  fill('Rechnungsformat', 'landscape'); fireEvent.click(screen.getByRole('checkbox', { name: 'Mit Briefpapier für Rechnung' })); fireEvent.click(screen.getByRole('button', { name: 'Gespeichertes PDF öffnen' })); await screen.findByTitle('Rechnung PDF-Vorschau');
  expect(downloadInvoicePdf).toHaveBeenLastCalledWith('invoice-a', 'landscape', 'letterhead'); expect(createProjectInvoice).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Zur Rechnungsübersicht' })); expect(close).toHaveBeenCalledWith(false); expect(confirm).not.toHaveBeenCalled();
});
it('ignores a late issuer read after unmount before touching company state or creating a record', async () => {
  let loaded!: (value: typeof issuer) => void; jest.mocked(getInvoiceIssuerProfile).mockImplementation(() => new Promise(resolve => { loaded = resolve; })); const apply = jest.spyOn(invoiceService, 'updateCompanyInfo');
  const view = show(); add(); review(); generate(); view.unmount(); await act(async () => loaded(issuer)); expect(apply).not.toHaveBeenCalled(); expect(createProjectInvoice).not.toHaveBeenCalled(); expect(mockToast).not.toHaveBeenCalled();
});
it('ignores a late create ACK after role loss and leaves the original attempt marker', async () => {
  let saved!: (value: InvoiceRecord) => void; jest.mocked(createProjectInvoice).mockImplementation(() => new Promise(resolve => { saved = resolve; })); const view = show(); add(); review(); generate();
  await waitFor(() => expect(createProjectInvoice).toHaveBeenCalledTimes(1)); mockUser.role = 'USER'; view.rerender(surface()); await act(async () => saved(record()));
  expect(downloadInvoicePdf).not.toHaveBeenCalled(); expect(mockToast).not.toHaveBeenCalled(); expect(Object.keys(sessionStorage).some(key => key.includes('invoice-create-attempt'))).toBe(true);
});
it('revokes preview URLs when print settings change and on unmount', async () => {
  const view = show(); add(); review(); generate(); await screen.findByTitle('Rechnung PDF-Vorschau'); fill('Rechnungsformat', 'landscape'); expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:invoice-test');
  fireEvent.click(screen.getByRole('button', { name: 'Gespeichertes PDF öffnen' })); await screen.findByTitle('Rechnung PDF-Vorschau'); view.unmount(); expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
});
it('does not POST if the pre-write session marker cannot be stored', async () => {
  show(); add(); review(); const write = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Storage unavailable'); }); generate();
  await screen.findByText(/Es wurde keine Rechnung angelegt/); expect(createProjectInvoice).not.toHaveBeenCalled(); expect(write).toHaveBeenCalled();
});
it('does not create any record when issuer configuration is incomplete', async () => {
  jest.spyOn(invoiceService, 'assertCompanyInfoComplete').mockImplementation(() => { throw new InvoiceIssuerConfigurationError(['Steuernummer']); }); show(); add(); review(); generate();
  await screen.findByText(/Bitte zuerst die Firmendaten vervollständigen/); expect(createProjectInvoice).not.toHaveBeenCalled(); expect(downloadInvoicePdf).not.toHaveBeenCalled();
});

it('reconciles only on request and replaces local guesses with frozen server data without another POST', async () => {
  const key = pendingAttempt(); show();
  expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('Serverstand ungeklärt');
  expect(findInvoiceCreationAttempt).not.toHaveBeenCalled(); expect(createProjectInvoice).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' }));
  await screen.findByRole('button', { name: 'Gespeichertes PDF öffnen' });
  expect(findInvoiceCreationAttempt).toHaveBeenCalledWith('invoice-pending-attempt', project.id, project.customerId);
  expect(sessionStorage.getItem(key)).toBeNull(); expect(createProjectInvoice).not.toHaveBeenCalled(); expect(downloadInvoicePdf).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('238,00 €');
  tab('details'); expect(screen.getByLabelText('Kundenname')).toHaveValue('Gespeicherter Kunde GmbH'); expect(screen.getByLabelText('Adresse')).toHaveValue('Altweg 7\n54321 Altstadt\nDE');
  tab('positions'); expect(screen.getByText('Gespeicherte Montage')).toBeInTheDocument(); expect(screen.getByLabelText('Beschreibung')).toBeDisabled();
  tab('preview'); fireEvent.click(screen.getByRole('button', { name: 'Gespeichertes PDF öffnen' })); await screen.findByTitle('Rechnung PDF-Vorschau');
  expect(downloadInvoicePdf).toHaveBeenCalledWith('invoice-a', 'portrait', 'digital'); expect(getInvoiceIssuerProfile).not.toHaveBeenCalled(); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it('leaves an inconclusive 404 locked, permits another read and never creates a replacement', async () => {
  const key = pendingAttempt(); jest.mocked(findInvoiceCreationAttempt).mockRejectedValueOnce(new ApiError('Not found', 404, '404')); show();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' })); await screen.findByText(/Der ursprüngliche Speichervorgang kann noch laufen/);
  expect(sessionStorage.getItem(key)).toBe('invoice-pending-attempt'); expect(screen.queryByRole('button', { name: 'Entwurf speichern & PDF öffnen' })).not.toBeInTheDocument();
  tab('positions'); expect(screen.getByLabelText('Beschreibung')).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' })); await screen.findByRole('button', { name: 'Gespeichertes PDF öffnen' });
  expect(findInvoiceCreationAttempt).toHaveBeenCalledTimes(2); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it.each([new ApiError('Forbidden', 403, '403'), new ApiError('Unavailable', 503, '503'), new Error('Network lost')])('retains the marker and inputs when a lookup fails: %s', async error => {
  const key = pendingAttempt(); jest.mocked(findInvoiceCreationAttempt).mockRejectedValue(error); show();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' })); await screen.findByText(/Der gespeicherte Beleg konnte nicht sicher zugeordnet werden/);
  expect(sessionStorage.getItem(key)).toBe('invoice-pending-attempt'); expect(findInvoiceCreationAttempt).toHaveBeenCalledTimes(1); expect(createProjectInvoice).not.toHaveBeenCalled(); expect(downloadInvoicePdf).not.toHaveBeenCalled();
});
it.each([
  { projectId: 'foreign-project' }, { customerId: 'foreign-customer' }, { status: 'unknown' }, { currency: 'USD' }, { totalAmount: NaN },
  { taxTreatment: 'unknown' }, { issueDate: '2026-02-30' }, { dueDate: '2020-01-01' }, { lineItems: [] },
  { lineItems: [{ id: 'bad', description: 'Bad', quantity: 1, unit: 'Stk.', unitPrice: -1, taxRate: 19 }] },
  { customerSnapshot: { name: 'Wrong data', address: {} } }, { documentTemplate: { invalid: true } },
])('rejects an invalid or wrongly scoped lookup response without clearing the marker: %j', async patch => {
  const key = pendingAttempt(); jest.mocked(findInvoiceCreationAttempt).mockResolvedValue(recoveredRecord(patch as Partial<InvoiceRecord>)); show();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' })); await screen.findByText(/Der gespeicherte Beleg konnte nicht sicher zugeordnet werden/);
  expect(sessionStorage.getItem(key)).toBe('invoice-pending-attempt'); expect(screen.queryByRole('button', { name: 'Gespeichertes PDF öffnen' })).not.toBeInTheDocument();
  expect(createProjectInvoice).not.toHaveBeenCalled(); expect(downloadInvoicePdf).not.toHaveBeenCalled();
});
it('shares the lookup busy lock across close, tabs and repeated clicks', async () => {
  pendingAttempt(); let resolve!: (value: InvoiceRecord) => void; jest.mocked(findInvoiceCreationAttempt).mockImplementation(() => new Promise(done => { resolve = done; })); show();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' })); fireEvent.click(screen.getByRole('button', { name: 'Beleg wird gesucht…' }));
  expect(findInvoiceCreationAttempt).toHaveBeenCalledTimes(1); expect(screen.getByRole('button', { name: 'Abbrechen' })).toBeDisabled(); expect(screen.getAllByRole('tab').every(tab => tab.hasAttribute('disabled'))).toBe(true);
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(close).not.toHaveBeenCalled();
  await act(async () => resolve(recoveredRecord())); expect(screen.getByRole('button', { name: 'Gespeichertes PDF öffnen' })).toBeEnabled(); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it.each(['account', 'role', 'unmount'])('ignores a late lookup after %s change and preserves the old marker', async change => {
  const key = pendingAttempt(); let resolve!: (value: InvoiceRecord) => void; jest.mocked(findInvoiceCreationAttempt).mockImplementation(() => new Promise(done => { resolve = done; })); const view = show();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' }));
  if (change === 'unmount') view.unmount(); else { if (change === 'role') mockUser.role = 'USER'; else mockUser.id = 'manager-b'; view.rerender(surface()); }
  await act(async () => resolve(recoveredRecord())); expect(sessionStorage.getItem(key)).toBe('invoice-pending-attempt');
  expect(screen.queryByText(/Entwurf RE-LAB-001 ist zentral gespeichert/)).not.toBeInTheDocument(); expect(createProjectInvoice).not.toHaveBeenCalled(); expect(downloadInvoicePdf).not.toHaveBeenCalled(); expect(mockToast).not.toHaveBeenCalled();
});
it('does not discard a different attempt marker that appeared while the lookup was in flight', async () => {
  const key = pendingAttempt(); let resolve!: (value: InvoiceRecord) => void; jest.mocked(findInvoiceCreationAttempt).mockImplementation(() => new Promise(done => { resolve = done; })); show();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' })); sessionStorage.setItem(key, 'other-pending-attempt'); await act(async () => resolve(recoveredRecord()));
  expect(sessionStorage.getItem(key)).toBe('other-pending-attempt'); expect(screen.getByRole('alert')).toHaveTextContent('nicht sicher zugeordnet'); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it.each(['unconfirmed', 'invalid/key'])('does not guess a server key for an old or damaged session marker: %s', async value => {
  const key = pendingAttempt(value); show(); expect(screen.getByRole('alert')).toHaveTextContent('Vorgangskennung fehlt');
  expect(screen.queryByRole('button', { name: 'Gespeicherten Beleg suchen' })).not.toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Entwurf speichern & PDF öffnen' })).toBeDisabled();
  expect(sessionStorage.getItem(key)).toBe(value); expect(findInvoiceCreationAttempt).not.toHaveBeenCalled(); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it('opens a recovered reverse-charge PDF without inventing a new tax approval or consulting live issuer data', async () => {
  pendingAttempt(); const found = recoveredRecord({ taxTreatment: 'reverse_charge_13b', taxNote: 'Steuerschuldnerschaft des Leistungsempfängers', taxEvidence: 'Gespeicherte Prüfung', taxAmount: 0, totalAmount: 200 }); found.lineItems[0].taxRate = 0;
  jest.mocked(findInvoiceCreationAttempt).mockResolvedValue(found); jest.mocked(getInvoiceIssuerProfile).mockRejectedValue(new Error('Changed live issuer')); show();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' })); fireEvent.click(await screen.findByRole('button', { name: 'Gespeichertes PDF öffnen' })); await screen.findByTitle('Rechnung PDF-Vorschau');
  expect(getInvoiceIssuerProfile).not.toHaveBeenCalled(); expect(createProjectInvoice).not.toHaveBeenCalled(); expect(downloadInvoicePdf).toHaveBeenCalledWith('invoice-a', 'portrait', 'digital');
});
it.each(['sent', 'paid', 'overdue', 'cancelled'] as const)('reads a recovered %s invoice without allowing a new creation or status change', async status => {
  pendingAttempt(); jest.mocked(findInvoiceCreationAttempt).mockResolvedValue(recoveredRecord({ status })); show();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' }));
  if (status === 'cancelled') expect(await screen.findByRole('button', { name: 'Beleg storniert' })).toBeDisabled(); else expect(await screen.findByRole('button', { name: 'Gespeichertes PDF öffnen' })).toBeEnabled();
  expect(createProjectInvoice).not.toHaveBeenCalled(); expect(downloadInvoicePdf).not.toHaveBeenCalled(); expect(screen.queryByRole('checkbox', { name: 'Rechnungsentwurf geprüft' })).not.toBeInTheDocument();
});
it('displays exact decimal line rounding after recovery instead of a binary float half-cent error', async () => {
  pendingAttempt(); jest.mocked(findInvoiceCreationAttempt).mockResolvedValue(recoveredRecord({ lineItems: [{ id: 'half-cent', description: 'Gespeicherte Kleinstposition', quantity: 1, unit: 'Stk.', unitPrice: 1.005, taxRate: 19 }], subtotalAmount: 1.005, taxAmount: 0.19095, totalAmount: 1.19595 })); show();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg suchen' })); await screen.findByRole('button', { name: 'Gespeichertes PDF öffnen' }); tab('positions');
  expect(screen.getByText(/1,005 € = 1,01 €/)).toBeInTheDocument(); expect(screen.getByLabelText('Rechnungsbetrag Vorschau')).toHaveTextContent('1,20 €'); expect(createProjectInvoice).not.toHaveBeenCalled();
});
it('whitelists restored input and never restores customer/project authority, server totals or private metadata', async () => {
  const view = show(); add(); const key = draftKey(); const saved = JSON.parse(sessionStorage.getItem(key)!); saved.data.projectId = 'foreign'; saved.data.customerId = 'foreign'; saved.data.customerName = 'Spoof'; saved.data.persistedInvoice = record(); saved.data.positions[0].internalCost = 1; saved.data.positions[0].total = 999999;
  sessionStorage.setItem(key, JSON.stringify(saved)); view.rerender(surface({ open: false })); view.rerender(surface()); fireEvent.click(await screen.findByRole('button', { name: 'Zwischenentwurf wiederherstellen' })); review(); generate();
  await waitFor(() => expect(createProjectInvoice).toHaveBeenCalledTimes(1)); expect(createProjectInvoice).toHaveBeenCalledWith(project.id, expect.objectContaining({ customerId: project.customerId, lineItems: [expect.not.objectContaining({ internalCost: expect.anything() })] }));
});
