import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import CentralCompanyData from './CentralCompanyData';
import { useAuth, type AuthContextType } from '@/contexts/AuthContext';
import { procurementApi, type BusinessPartnerOption, type ProcurementMasterData } from '@/services/api/procurement.api';
import type { PrintSettings } from '@/components/settings/printSettingsTypes';

jest.mock('@/contexts/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('@/components/operations/OperationsBoard', () => ({ ServerProcurementView: (props: any) => <div data-testid="inbox">{props.view} · {props.runtimeMode} · {props.currentUserRole}<button onClick={() => props.onInteractionChange(true)}>Prüfung öffnen</button><button onClick={() => props.onInteractionChange(false)}>Prüfung schließen</button></div> }));
jest.mock('@/components/operations/ServerMasterDataDialog', () => ({ __esModule: true, default: (props: any) => <div role="dialog">{props.customersOnly ? 'Nur Kunden' : 'Alle Stammdaten'} · {props.readOnly ? 'Lesen' : 'Schreiben'}
  <button disabled={props.readOnly} onClick={() => { void props.onSave({ kind: 'partner', input: { number: 'K-2', legalName: 'Neukunde', roles: ['CUSTOMER'] } }).catch(() => undefined); }}>Kunde speichern</button>
  <button disabled={props.readOnly} onClick={() => { void props.onSave({ kind: 'partner-update', id: 'bp1', input: { number: 'K-1', legalName: 'Geändert', roles: ['CUSTOMER'], expectedVersion: 3, confirmation: 'UPDATE_BUSINESS_PARTNER' } }).catch(() => undefined); }}>Kunde ändern</button>
  <button onClick={props.onClose}>Editor schließen</button></div> }));
jest.mock('@/services/api/procurement.api', () => ({ procurementApi: { getBusinessPartnerOptions: jest.fn(), getMasterData: jest.fn(), getMigrationRolloutStatus: jest.fn(), createBusinessPartner: jest.fn(), updateBusinessPartner: jest.fn(), getOverview: jest.fn() } }));
const api = jest.mocked(procurementApi);
const customer: BusinessPartnerOption = { id: 'bp1', number: 'K-1', legalName: 'Zentrale Baufirma GmbH', displayName: 'Baufirma', email: null, phone: '0561 123', paymentTermsDays: 0, paymentTermsText: null,
  addresses: [{ type: 'BILLING', street: 'Rechnungsweg 1', additionalLine: null, postalCode: '34117', city: 'Kassel', region: null, countryCode: 'DE', isDefault: true }, { type: 'DELIVERY', street: 'Baustelle 7', additionalLine: 'Tor 3', postalCode: '34225', city: 'Baunatal', region: null, countryCode: 'DE', isDefault: false }],
  contacts: [{ firstName: 'Anna', lastName: 'Meier', email: 'anna@example.test', phone: null, isPrimary: true }] };
const user = { id: 'u1', organizationId: 'firm-a', role: 'ADMIN', status: 'ACTIVE' };
const auth = (changes = {}) => jest.mocked(useAuth).mockReturnValue({ user: { ...user, ...changes }, isLoading: false, isAuthenticated: true } as AuthContextType);
const props = { view: 'customers' as const, printSettings: {} as PrintSettings };
const deferred = <T,>() => { let resolve!: (value: T) => void; const promise = new Promise<T>(done => { resolve = done; }); return { promise, resolve }; };
beforeEach(() => {
  jest.resetAllMocks(); auth();
  api.getBusinessPartnerOptions.mockResolvedValue([customer]);
  api.getMasterData.mockResolvedValue({ businessPartners: [], suppliers: [], inventoryItems: [] });
  api.getMigrationRolloutStatus.mockResolvedValue({ active: true, writeAccess: { active: true } } as never);
  api.getOverview.mockResolvedValue({ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] });
  api.createBusinessPartner.mockResolvedValue({} as never); api.updateBusinessPartner.mockResolvedValue({} as never);
});

it('reads active central customers, separates postal addresses and searches contacts and delivery towns', async () => {
  render(<CentralCompanyData {...props} />);
  await screen.findByRole('heading', { name: 'Baufirma' });
  expect(api.getBusinessPartnerOptions).toHaveBeenCalledWith('CUSTOMER', expect.objectContaining({ retries: 0 }));
  expect(api.getMasterData).not.toHaveBeenCalled();
  expect(screen.getByText('Rechnungsweg 1').closest('address')?.textContent).toBe('Zentrale Baufirma GmbHRechnungsweg 134117 Kassel');
  expect(screen.getByText('Baustelle 7').closest('address')?.textContent).toContain('Tor 334225 Baunatal');
  expect(screen.getByText('Zahlungsbedingungen: 0 Tage')).toBeInTheDocument();
  for (const query of [' meier ', 'BAUNATAL', 'K-1', 'anna@example.test']) {
    fireEvent.change(screen.getByLabelText('Zentrale Kunden suchen'), { target: { value: query } });
    expect(screen.getByRole('heading', { name: 'Baufirma' })).toBeInTheDocument();
  }
  fireEvent.change(screen.getByLabelText('Zentrale Kunden suchen'), { target: { value: 'unbekannt' } });
  expect(screen.getByText('Keine Kunden passen zur Suche.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Suche leeren' }));
  expect(screen.getByRole('heading', { name: 'Baufirma' })).toBeInTheDocument();
});
it.each(['USER', 'MANAGER'])('keeps %s read-only and never requests admin master data', async role => {
  auth({ role }); render(<CentralCompanyData {...props} />); await screen.findByText('Baufirma');
  expect(screen.queryByRole('button', { name: 'Kunden verwalten' })).not.toBeInTheDocument();
  expect(api.getMasterData).not.toHaveBeenCalled();
});
it.each([{ role: 'GUEST' }, { status: 'SUSPENDED' }, { organizationId: undefined }])('does not request company data without an eligible active account: %j', changes => {
  auth(changes); render(<CentralCompanyData {...props} />);
  expect(screen.getByText(/fehlt ein aktives Firmenkonto/)).toBeInTheDocument();
  expect(api.getBusinessPartnerOptions).not.toHaveBeenCalled();
});
it('distinguishes a failed customer read from an empty database and permits retry', async () => {
  api.getBusinessPartnerOptions.mockRejectedValueOnce(new Error('offline')); render(<CentralCompanyData {...props} />);
  await screen.findByRole('alert'); expect(screen.queryByText(/Noch keine aktiven/)).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' })); await screen.findByText('Baufirma'); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
it('drops old-account results and immediately resets search on account change', async () => {
  const old = deferred<BusinessPartnerOption[]>(); api.getBusinessPartnerOptions.mockReturnValueOnce(old.promise);
  const view = render(<CentralCompanyData {...props} />);
  fireEvent.change(screen.getByLabelText('Zentrale Kunden suchen'), { target: { value: 'Alter Suchbegriff' } });
  auth({ id: 'u2', organizationId: 'firm-b' }); api.getBusinessPartnerOptions.mockResolvedValue([]); view.rerender(<CentralCompanyData {...props} />);
  await screen.findByText('Noch keine aktiven zentralen Kunden vorhanden.');
  await act(async () => old.resolve([customer]));
  expect(screen.queryByText('Baufirma')).not.toBeInTheDocument(); expect(screen.getByLabelText('Zentrale Kunden suchen')).toHaveValue('');
});
it('loads admin editing explicitly, respects revisions and refreshes after a confirmed update', async () => {
  render(<CentralCompanyData {...props} />); await screen.findByText('Baufirma');
  fireEvent.click(screen.getByRole('button', { name: 'Kunden verwalten' })); await screen.findByText('Nur Kunden · Schreiben');
  expect(screen.getByRole('button', { name: 'Aktualisieren' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Kunde ändern' }));
  await waitFor(() => expect(api.updateBusinessPartner).toHaveBeenCalledWith('bp1', expect.objectContaining({ expectedVersion: 3, confirmation: 'UPDATE_BUSINESS_PARTNER' })));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(api.getBusinessPartnerOptions).toHaveBeenCalledTimes(2);
});
it.each([{ active: false, writeAccess: { active: true } }, { active: true, writeAccess: { active: false } }])('never enables writes without both active rollout guards: %j', status => {
  api.getMigrationRolloutStatus.mockResolvedValue(status as never);
  return (async () => { render(<CentralCompanyData {...props} />); await screen.findByText('Baufirma'); fireEvent.click(screen.getByRole('button', { name: 'Kunden verwalten' }));
    await screen.findByText('Nur Kunden · Lesen'); expect(screen.getByRole('button', { name: 'Kunde speichern' })).toBeDisabled(); expect(api.createBusinessPartner).not.toHaveBeenCalled(); })();
});
it('locks an uncertain save against duplicate submission until an explicit read', async () => {
  const pending = deferred<never>(); api.createBusinessPartner.mockReturnValueOnce(pending.promise);
  render(<CentralCompanyData {...props} />); await screen.findByText('Baufirma'); fireEvent.click(screen.getByRole('button', { name: 'Kunden verwalten' })); await screen.findByRole('dialog');
  fireEvent.click(screen.getByRole('button', { name: 'Kunde speichern' })); fireEvent.click(screen.getByRole('button', { name: 'Kunde speichern' }));
  expect(api.createBusinessPartner).toHaveBeenCalledTimes(1);
  await act(async () => pending.resolve({} as never)); await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole('button', { name: 'Kunden verwalten' })); await screen.findByRole('dialog');
  api.createBusinessPartner.mockRejectedValueOnce(new Error('response lost')); fireEvent.click(screen.getByRole('button', { name: 'Kunde speichern' })); await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Kunde speichern' })); expect(api.createBusinessPartner).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: 'Editor schließen' })); expect(screen.getByRole('button', { name: 'Kunden verwalten' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' })); await waitFor(() => expect(screen.getByRole('button', { name: 'Kunden verwalten' })).toBeEnabled());
});
it('discards a late editor response when the company changes', async () => {
  const old = deferred<ProcurementMasterData>(); api.getMasterData.mockReturnValueOnce(old.promise);
  const view = render(<CentralCompanyData {...props} />); await screen.findByText('Baufirma'); fireEvent.click(screen.getByRole('button', { name: 'Kunden verwalten' }));
  auth({ organizationId: 'firm-b' }); view.rerender(<CentralCompanyData {...props} />);
  await act(async () => old.resolve({ businessPartners: [], suppliers: [], inventoryItems: [] })); expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('uses the shared document controller without purchasing cards and preserves an open review on refresh', async () => {
  auth({ role: 'MANAGER' }); render(<CentralCompanyData {...props} view="documents" />);
  await screen.findByText(/documents · server-write · Projektleitung/);
  fireEvent.click(screen.getByRole('button', { name: 'Prüfung öffnen' })); expect(screen.getByRole('button', { name: 'Serverdaten aktualisieren' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Prüfung schließen' })); fireEvent.click(screen.getByRole('button', { name: 'Serverdaten aktualisieren' }));
  await waitFor(() => expect(api.getOverview).toHaveBeenCalledTimes(2));
});
it('fails closed if document rollout status fails, without local fallback', async () => {
  api.getMigrationRolloutStatus.mockRejectedValueOnce(new Error('offline')); render(<CentralCompanyData {...props} view="documents" />);
  await screen.findByRole('alert'); expect(screen.queryByTestId('inbox')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Serverdaten aktualisieren' })); await screen.findByTestId('inbox');
});
it('resets a document workspace on account or role change and ignores its old request', async () => {
  const old = deferred<any>(); api.getOverview.mockReturnValueOnce(old.promise);
  const view = render(<CentralCompanyData {...props} view="documents" />); auth({ id: 'u2', role: 'USER' });
  api.getMigrationRolloutStatus.mockResolvedValue({ active: false, writeAccess: null } as never); view.rerender(<CentralCompanyData {...props} view="documents" />);
  await screen.findByText(/documents · server-readonly · Team/); await act(async () => old.resolve({ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] }));
  expect(screen.getByText(/documents · server-readonly · Team/)).toBeInTheDocument();
});
