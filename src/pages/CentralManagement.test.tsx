import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import CentralManagement from './CentralManagement';
import { getManagementReport, getManagementEvidence, getManagementDocument, getManagementBankEvidence, downloadManagementBankEvidence, downloadManagementInvoices, downloadManagementOriginal, type ManagementReport } from '@/services/api/managementReportApi';
import { createManagementOverviewPdf } from '@/services/managementOverviewPdf';
import { AccountingHandoverPanel } from '@/components/dashboard/AccountingHandoverPanel';
import { bankHandoverApi, downloadInvoiceHandover, downloadInvoiceHandoverBundle, downloadInvoiceHandoverEvidence,
  finishInvoiceHandover, listInvoiceHandover, listInvoiceHandoverHistory, prepareInvoiceHandover,
  readInvoiceHandoverReview, type InvoiceHandover, type InvoiceHandoverState } from '@/services/api/invoiceHandover.api';
import { managementReportFixture, managementDocumentFixture, managementBankPaymentFixture, managementBankEvidenceFixture } from '@/services/api/managementReport.fixture';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { downloadInvoicePdf } from '@/services/api/invoiceWorkflowApi';
import { getInvoicePayments } from '@/services/api/invoicePaymentsApi';
import { getBankEntrySource } from '@/services/api/bankStatementApi';
import { bankEntrySourceFixture } from '@/services/api/bankStatementApi.fixture';

let mockUser = { id: 'user-a', organizationId: 'company-a', role: 'MANAGER' };
jest.mock('@/utils/env', () => ({ getEnvVar: () => undefined }));
// These cases verify visibility, local choices and existing callbacks.
// Real Radix portals, focus, keyboard and viewport bounds are exercised by the isolated UI rehearsal.
jest.mock('@/components/ui/dropdown-menu', () => {
  const React = jest.requireActual('react');
  const Menu = React.createContext({ open: false, close: () => {}, toggle: () => {} });
  const Radio = React.createContext({ value: '', onValueChange: (_value: string) => {} });
  return {
    DropdownMenu: ({ children }: { children: React.ReactNode }) => {
      const [open, setOpen] = React.useState(false);
      return <Menu.Provider value={{ open, close: () => setOpen(false), toggle: () => setOpen((value: boolean) => !value) }}>{children}</Menu.Provider>;
    },
    DropdownMenuTrigger: ({ children }: { children: React.ReactElement }) => {
      const menu = React.useContext(Menu);
      return React.cloneElement(children, { onClick: menu.toggle, onKeyDown: (event: React.KeyboardEvent) => { if (event.key === 'Enter') menu.toggle(); } });
    },
    DropdownMenuContent: ({ children }: { children: React.ReactNode }) => React.useContext(Menu).open ? <div role="menu">{children}</div> : null,
    DropdownMenuLabel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
    DropdownMenuSeparator: () => <hr />,
    DropdownMenuItem: ({ children, disabled, onSelect }: { children: React.ReactNode; disabled?: boolean; onSelect: () => void }) => {
      const menu = React.useContext(Menu);
      return <button role="menuitem" disabled={disabled} aria-disabled={disabled ? 'true' : undefined} onClick={() => { if (!disabled) { menu.close(); onSelect(); } }}>{children}</button>;
    },
    DropdownMenuRadioGroup: ({ children, value, onValueChange }: { children: React.ReactNode; value: string; onValueChange: (value: string) => void }) => <Radio.Provider value={{ value, onValueChange }}>{children}</Radio.Provider>,
    DropdownMenuRadioItem: ({ children, value }: { children: React.ReactNode; value: string }) => {
      const radio = React.useContext(Radio), menu = React.useContext(Menu);
      return <button role="menuitemradio" aria-checked={radio.value === value} onClick={() => { radio.onValueChange(value); menu.close(); }}>{children}</button>;
    },
  };
});
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('@/components/dashboard/PersonalAgenda', () => ({ __esModule: true, default: () => <section>Persönliche zentrale Agenda</section> }));
jest.mock('@/components/dashboard/PersonalDashboardPanel', () => ({ PersonalDashboardPanel: () => <section>Persönliche Startseite</section> }));
jest.mock('@/components/DraftRecoveryBanner', () => ({ DraftRecoveryBanner: () => null }));
jest.mock('@/components/LayoutWithSidebar', () => ({ LayoutWithSidebar: ({ children }: { children: ReactNode }) => <>{children}</> }));
jest.mock('@/services/api/managementReportApi', () => ({ ...jest.requireActual('@/services/api/managementReportApi'), getManagementReport: jest.fn(), getManagementEvidence: jest.fn(),
  getManagementBankEvidence: jest.fn(), getManagementDocument: jest.fn(), downloadManagementBankEvidence: jest.fn(), downloadManagementInvoices: jest.fn(), downloadManagementOriginal: jest.fn() }));
jest.mock('@/services/managementOverviewPdf', () => ({ createManagementOverviewPdf: jest.fn() }));
jest.mock('@/services/api/invoiceHandover.api', () => ({ ...jest.requireActual('@/services/api/invoiceHandover.api'),
  bankHandoverApi: { list: jest.fn(), history: jest.fn(), prepare: jest.fn(), finish: jest.fn(), download: jest.fn() },
  listInvoiceHandover: jest.fn(), listInvoiceHandoverHistory: jest.fn(), prepareInvoiceHandover: jest.fn(), finishInvoiceHandover: jest.fn(),
  downloadInvoiceHandover: jest.fn(), downloadInvoiceHandoverBundle: jest.fn(), downloadInvoiceHandoverEvidence: jest.fn(),
  readInvoiceHandoverReview: jest.fn() }));
jest.mock('@/services/api/invoicePaymentsApi', () => ({ ...jest.requireActual('@/services/api/invoicePaymentsApi'), getInvoicePayments: jest.fn() }));
jest.mock('@/services/api/bankStatementApi', () => ({ getBankEntrySource: jest.fn() }));
jest.mock('@/components/invoice/InvoicePdfControls', () => ({ __esModule: true, default: () => <button>Gespeicherten Beleg als PDF laden</button> }));
jest.mock('@/services/api/invoiceWorkflowApi', () => ({ downloadInvoicePdf: jest.fn() }));
jest.mock('react-router-dom', () => ({ Link: ({ children, to, ...props }: { children: ReactNode; to: string }) => <a href={to} {...props}>{children}</a> }));
jest.mock('recharts', () => ({ ResponsiveContainer: () => <div>Diagramm</div>, Bar: () => null, BarChart: () => null, CartesianGrid: () => null, Tooltip: () => null, XAxis: () => null, YAxis: () => null }));
const get = getManagementReport as jest.Mock;
const view = () => <DialogManagerProvider><CentralManagement /></DialogManagerProvider>;
beforeEach(() => {
  (getManagementEvidence as jest.Mock).mockReset();
  jest.mocked(getManagementBankEvidence).mockReset();
  jest.mocked(downloadManagementBankEvidence).mockReset();
  jest.mocked(downloadManagementInvoices).mockReset();
  jest.mocked(createManagementOverviewPdf).mockReset();
  jest.mocked(listInvoiceHandover).mockReset();
  jest.mocked(listInvoiceHandoverHistory).mockReset();
  jest.mocked(prepareInvoiceHandover).mockReset();
  jest.mocked(finishInvoiceHandover).mockReset();
  jest.mocked(downloadInvoiceHandover).mockReset();
  jest.mocked(downloadInvoiceHandoverBundle).mockReset();
  jest.mocked(downloadInvoiceHandoverEvidence).mockReset();
  jest.mocked(readInvoiceHandoverReview).mockReset();
  jest.mocked(bankHandoverApi.list).mockReset();
  jest.mocked(bankHandoverApi.history).mockReset();
  jest.mocked(bankHandoverApi.prepare).mockReset();
  jest.mocked(bankHandoverApi.finish).mockReset();
  jest.mocked(getBankEntrySource).mockReset();
  (getManagementDocument as jest.Mock).mockReset();
  (downloadManagementOriginal as jest.Mock).mockReset();
  (downloadInvoicePdf as jest.Mock).mockReset();
  mockUser = { id: 'user-a', organizationId: 'company-a', role: 'MANAGER' };
  get.mockReset().mockImplementation((year: number) => Promise.resolve(managementReportFixture(year)));
});

it.each(['INVOICES', 'BANK'] as const)('opens the %s history on demand and downloads the archived version for its selected period', async kind => {
  const period = { year: 2026, month: 3 };
  const older = { id: '98b90010-c7db-4055-95e3-7d7417173b0a', revision: 1, previousId: null,
    preparedAt: '2026-03-22T13:00:00Z', finishedAt: '2026-03-22T14:00:00Z',
    addedCount: 2, changedCount: 0, removedCount: 0, confirmedBy: 'Anna Beispiel' };
  const latest = { ...older, id: 'e3b90010-c7db-4055-95e3-7d7417173b0a', revision: 2, previousId: older.id };
  const list = kind === 'BANK' ? bankHandoverApi.list : listInvoiceHandover;
  const history = kind === 'BANK' ? bankHandoverApi.history : listInvoiceHandoverHistory;
  const download = kind === 'BANK' ? bankHandoverApi.download : downloadInvoiceHandover;
  jest.mocked(list).mockResolvedValue({ schemaVersion: 1, organizationId: 'company-a', kind, period: '2026-03', confirmed: latest, pending: null });
  jest.mocked(history).mockResolvedValue({ entries: [older], nextBeforeRevision: null });
  jest.mocked(download).mockResolvedValue(new Blob(['Archiv-CSV']));
  const oldCreate = URL.createObjectURL, oldRevoke = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => 'blob:archivtest');
  URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  try {
    render(<DialogManagerProvider><AccountingHandoverPanel kind={kind} organizationId="company-a" {...period} periodLabel="März 2026" /></DialogManagerProvider>);
    const title = await screen.findByText(kind === 'BANK' ? 'Verlauf der Bankübergaben' : 'Verlauf der Rechnungsübergaben');
    expect(history).not.toHaveBeenCalled();
    const details = title.closest('details')!;
    details.open = true;
    fireEvent(details, new Event('toggle'));
    expect(await screen.findByText('Bestätigt von Anna Beispiel')).toBeVisible();
    expect(history).toHaveBeenCalledWith('company-a', period, 2, expect.objectContaining({ signal: expect.anything() }));
    fireEvent.click(screen.getByRole('button', { name: 'CSV für Version 1 laden' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(download).toHaveBeenCalledWith(period, older, expect.objectContaining({ signal: expect.anything() }));
    expect(screen.queryByRole('button', { name: 'ZIP für Version 1 laden' }) !== null).toBe(kind === 'INVOICES');
    expect(finishInvoiceHandover).not.toHaveBeenCalled();
    expect(bankHandoverApi.finish).not.toHaveBeenCalled();
  } finally { click.mockRestore(); URL.createObjectURL = oldCreate; URL.revokeObjectURL = oldRevoke; }
});

it('confirms the bank handover with its own month and comparison version', async () => {
  const period = { year: 2026, month: 3 };
  const base: InvoiceHandover = { id: '98b90010-c7db-4055-95e3-7d7417173b0a', revision: 1, previousId: null,
    preparedAt: '2026-03-22T13:00:00Z', finishedAt: '2026-03-22T14:00:00Z', addedCount: 2, changedCount: 0, removedCount: 0 };
  const pending: InvoiceHandover = { ...base, id: 'e3b90010-c7db-4055-95e3-7d7417173b0a', revision: 2, previousId: base.id,
    finishedAt: null, addedCount: 0, changedCount: 1, removedCount: 1 };
  const state: InvoiceHandoverState = { schemaVersion: 1, organizationId: 'company-a', kind: 'BANK', period: '2026-03', confirmed: base, pending: null };
  jest.mocked(bankHandoverApi.list).mockResolvedValue(state);
  jest.mocked(bankHandoverApi.prepare).mockResolvedValue({ state: { ...state, pending }, unchanged: false });
  jest.mocked(bankHandoverApi.finish).mockResolvedValue({ ...state, confirmed: { ...pending, finishedAt: base.finishedAt } });
  render(<DialogManagerProvider><AccountingHandoverPanel kind="BANK" organizationId="company-a" {...period} periodLabel="März 2026" /></DialogManagerProvider>);
  await screen.findByText(/Skonto stehen in eigenen Spalten/);
  fireEvent.click(await screen.findByRole('button', { name: 'Änderungsdatei vorbereiten' }));
  await screen.findByText(/0 neu · 1 geändert · 1 entfallen/);
  expect(bankHandoverApi.prepare).toHaveBeenCalledWith('company-a', period, base.id, expect.objectContaining({ signal: expect.anything() }));
  expect(screen.queryByRole('button', { name: 'Belegpaket als ZIP' })).not.toBeInTheDocument();
  expect(prepareInvoiceHandover).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Übergabe bestätigen' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Bankübergabe bestätigen' }));
  expect(dialog.getByText('Banknachweis-Uebergabe-2026-03-v2-e3b90010-c7db.csv')).toBeVisible();
  fireEvent.click(dialog.getByRole('button', { name: 'Als übergeben bestätigen' }));
  await screen.findByText(/Übergabe bestätigt/);
  expect(bankHandoverApi.finish).toHaveBeenCalledWith('company-a', period, pending.id, 'confirm', expect.objectContaining({ signal: expect.anything() }));
  expect(finishInvoiceHandover).not.toHaveBeenCalled();
});

it('allows review and downloads before explicitly confirming the accounting baseline', async () => {
  const period = { year: 2026, month: 3 };
  const pending: InvoiceHandover = { id: '98b90010-c7db-4055-95e3-7d7417173b0a', revision: 1, previousId: null,
    preparedAt: '2026-03-22T13:00:00Z', finishedAt: null, addedCount: 3, changedCount: 0, removedCount: 0 };
  const empty: InvoiceHandoverState = { schemaVersion: 1, organizationId: 'company-a', period: '2026-03', confirmed: null, pending: null };
  const confirmed: InvoiceHandoverState = { ...empty, confirmed: { ...pending, finishedAt: '2026-03-22T13:30:00Z' } };
  jest.mocked(listInvoiceHandover).mockResolvedValue(empty);
  jest.mocked(prepareInvoiceHandover).mockResolvedValueOnce({ state: { ...empty, pending }, unchanged: false })
    .mockResolvedValueOnce({ state: confirmed, unchanged: true });
  jest.mocked(finishInvoiceHandover).mockResolvedValue(confirmed);
  jest.mocked(downloadInvoiceHandover).mockResolvedValue(new Blob(['Test-CSV']));
  jest.mocked(downloadInvoiceHandoverBundle).mockResolvedValue(new Blob(['Test-ZIP'], { type: 'application/zip' }));
  jest.mocked(downloadInvoiceHandoverEvidence).mockResolvedValue(new Blob(['%PDF-Test'], { type: 'application/octet-stream' }));
  const reviewEntries = Array.from({ length: 3 }, (_, index) => ({
    key: 'OUTGOING:' + index, kind: 'OUTGOING' as const, change: 'Neu' as const, documentDate: '2026-03-22',
    number: 'RE-' + index, partner: 'Testkunde', projects: 'BV-' + index, netAmount: '100.00',
    evidence: { previous: null, current: { filename: 'RE-' + index + '.pdf', sha256: 'a'.repeat(64) } },
    fields: [{ field: 'Bauvorhaben' as const, previous: '', current: 'BV-' + index }],
  }));
  jest.mocked(readInvoiceHandoverReview).mockResolvedValueOnce({ total: 3, entries: reviewEntries })
    .mockResolvedValueOnce({ total: 1, entries: reviewEntries.slice(1, 2) });
  const oldCreate = URL.createObjectURL, oldRevoke = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => 'blob:uebergabetest');
  URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  try {
    render(<DialogManagerProvider><AccountingHandoverPanel organizationId="company-a" {...period} periodLabel="März 2026" /></DialogManagerProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Erste Übergabe vorbereiten' }));
    await screen.findByText(/3 neu · 0 geändert · 0 entfallen/);
    expect(prepareInvoiceHandover).toHaveBeenCalledWith('company-a', period, null, expect.objectContaining({ signal: expect.anything() }));
    fireEvent.click(screen.getByRole('button', { name: 'Belege prüfen' }));
    const review = within(screen.getByRole('dialog', { name: 'Rechnungsübergabe prüfen' }));
    expect(await review.findByText('3 Belege')).toBeVisible();
    fireEvent.change(review.getByRole('searchbox', { name: 'Beleg suchen' }), { target: { value: 'BV-1' } });
    fireEvent.click(review.getByRole('button', { name: 'Suchen' }));
    expect(await review.findByText('RE-1')).toBeVisible();
    expect(review.queryByText('RE-0')).not.toBeInTheDocument();
    expect(readInvoiceHandoverReview).toHaveBeenLastCalledWith('company-a', period, pending,
      { page: 1, filter: 'Alle', search: 'BV-1' }, expect.objectContaining({ signal: expect.anything() }));
    fireEvent.click(await review.findByText('RE-1'));
    fireEvent.click(review.getByRole('button', { name: 'Original laden' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(downloadInvoiceHandoverEvidence).toHaveBeenCalledWith(period, pending, 'OUTGOING:1', 'current',
      expect.objectContaining({ signal: expect.anything() }));
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toBe('V1-Neu-RE-1.pdf');
    expect(finishInvoiceHandover).not.toHaveBeenCalled();
    fireEvent.click(review.getByRole('button', { name: 'Schließen', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'CSV zur Übergabe laden' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(2));
    expect((click.mock.instances[1] as HTMLAnchorElement).download).toBe('Rechnungsuebergabe-2026-03-v1-98b90010-c7db.csv');
    fireEvent.click(await screen.findByRole('button', { name: 'Belegpaket als ZIP' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(3));
    expect(downloadInvoiceHandoverBundle).toHaveBeenCalledWith(period, pending, expect.objectContaining({ signal: expect.anything() }));
    expect((click.mock.instances[2] as HTMLAnchorElement).download).toBe('Rechnungsuebergabe-2026-03-v1-98b90010-c7db.zip');
    expect(finishInvoiceHandover).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Übergabe bestätigen' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Rechnungsübergabe bestätigen' }));
    expect(finishInvoiceHandover).not.toHaveBeenCalled();
    fireEvent.click(dialog.getByRole('button', { name: 'Als übergeben bestätigen' }));
    await screen.findByText(/Übergabe bestätigt/);
    expect(finishInvoiceHandover).toHaveBeenCalledWith('company-a', period, pending.id, 'confirm', expect.objectContaining({ signal: expect.anything() }));
    expect(screen.getByRole('button', { name: 'Letzte CSV erneut laden' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Änderungsdatei vorbereiten' }));
    expect(await screen.findByText(/keine Änderungen an den exportierten Rechnungsdaten/)).toBeVisible();
    expect(prepareInvoiceHandover).toHaveBeenLastCalledWith('company-a', period, pending.id, expect.objectContaining({ signal: expect.anything() }));
  } finally { click.mockRestore(); URL.createObjectURL = oldCreate; URL.revokeObjectURL = oldRevoke; }
});

it('downloads a PDF and invoice CSV for the selected accounting month and hides downloads with the financial numbers', async () => {
  const blob = new Blob(['Testdatei']);
  jest.mocked(downloadManagementInvoices).mockResolvedValue(blob);
  jest.mocked(createManagementOverviewPdf).mockReturnValue(blob);
  const oldCreate = URL.createObjectURL, oldRevoke = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => 'blob:finanzexport');
  URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  try {
    render(view());
    await screen.findByRole('button', { name: 'Kleine BWA als PDF' });
    fireEvent.change(screen.getByLabelText('Auswertungszeitraum'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Kleine BWA als PDF' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    const year = get.mock.calls[0][0];
    expect(createManagementOverviewPdf).toHaveBeenCalledWith(expect.objectContaining({ month: 3, periodLabel: `März ${year}` }));
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toBe(`BWA-Beleguebersicht-${year}-03.pdf`);
    fireEvent.click(screen.getByRole('button', { name: 'Rechnungsbelege als CSV' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(2));
    expect(downloadManagementInvoices).toHaveBeenCalledWith(year, 3, expect.objectContaining({ signal: expect.anything() }));
    expect((click.mock.instances[1] as HTMLAnchorElement).download).toBe(`Rechnungsbelege-${year}-03.csv`);
    fireEvent.click(screen.getByRole('button', { name: 'Finanzzahlen und bezahlte Rechnungen ausblenden' }));
    expect(screen.queryByRole('region', { name: 'Downloads zur Auswertung' })).not.toBeInTheDocument();
  } finally {
    click.mockRestore(); URL.createObjectURL = oldCreate; URL.revokeObjectURL = oldRevoke;
  }
});

it('shows confirmed cash movements and non-cash discounts for the selected year or month', async () => {
  get.mockImplementation((year: number) => Promise.resolve({ ...managementReportFixture(year), bankPayments: managementBankPaymentFixture(year) }));
  render(view());
  const bankPanel = () => within(screen.getByRole('region', { name: 'Bestätigte Bankzahlungen' }));
  await screen.findByRole('region', { name: 'Bestätigte Bankzahlungen' });
  expect(bankPanel().getByText('Kundenzahlungen', { selector: 'dt' }).parentElement).toHaveTextContent('1.620,25');
  expect(bankPanel().getByText('Lieferantenzahlungen', { selector: 'dt' }).parentElement).toHaveTextContent('116,62');
  expect(bankPanel().getByText('Lieferantenskonto', { selector: 'dt' }).parentElement).toHaveTextContent('2,38');
  const select = screen.getByLabelText('Auswertungszeitraum');
  fireEvent.change(select, { target: { value: '3' } });
  expect(bankPanel().getByText('Kundenzahlungen', { selector: 'dt' }).parentElement).toHaveTextContent('1.500,25');
  fireEvent.change(select, { target: { value: '12' } });
  expect(bankPanel().getByText(/außerhalb des aktuellen Zahlungszeitraums/)).toBeInTheDocument();
  expect(bankPanel().queryByText('Kundenzahlungen', { selector: 'dt' })).not.toBeInTheDocument();
});

it('opens the monthly bank evidence and its supplier invoice without treating the payment amount as the invoice value', async () => {
  get.mockImplementation((year: number) => Promise.resolve({ ...managementReportFixture(year), bankPayments: managementBankPaymentFixture(year) }));
  jest.mocked(getManagementBankEvidence).mockImplementation(({ year }) => Promise.resolve(managementBankEvidenceFixture(year)));
  jest.mocked(getManagementDocument).mockResolvedValue({ ...managementDocumentFixture('supplier_invoice'), number: 'ER-NACHWEIS', reference: 'SUP-101' });
  render(view());
  await screen.findByRole('region', { name: 'Bestätigte Bankzahlungen' });
  fireEvent.change(screen.getByLabelText('Auswertungszeitraum'), { target: { value: '3' } });
  const panel = screen.getByRole('region', { name: 'Bestätigte Bankzahlungen' });
  const trigger = within(panel).getByRole('button', { name: 'Zahlungsnachweis: Lieferantenskonto' });
  fireEvent.click(trigger);
  const evidence = await screen.findByRole('region', { name: 'Zahlungsnachweis · Lieferantenskonto' });
  expect(await within(evidence).findByText(/Bankreferenz BANK-100 · Einzelumsatz 2/)).toBeInTheDocument();
  expect(within(evidence).getByText(/Überwiesen 116,62/)).toBeInTheDocument();
  expect(getManagementBankEvidence).toHaveBeenCalledWith({ year: get.mock.calls[0][0], month: 3, period: 'current', kind: 'supplierDiscounts', page: 0 },
    'company-a', expect.objectContaining({ signal: expect.anything() }));
  fireEvent.click(within(evidence).getByRole('button', { name: 'Rechnung öffnen: SUP-101' }));
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByText('SUP-101');
  expect(within(dialog).queryByText(/Der Beleg hat sich seit dem Laden/)).not.toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Zurück zum Zahlungsnachweis' }));
  expect(evidence).toBeInTheDocument();
  fireEvent.click(within(evidence).getByRole('button', { name: 'Zahlungsnachweis schließen' }));
  expect(evidence).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
});

it('downloads a bank evidence file for the selected category and month', async () => {
  get.mockImplementation((year: number) => Promise.resolve({ ...managementReportFixture(year), bankPayments: managementBankPaymentFixture(year) }));
  jest.mocked(getManagementBankEvidence).mockImplementation(({ year }) => Promise.resolve(managementBankEvidenceFixture(year)));
  jest.mocked(downloadManagementBankEvidence).mockResolvedValue(new Blob(['in der API getestete CSV'], { type: 'text/csv' }));
  const oldCreate = URL.createObjectURL, oldRevoke = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => 'blob:bank-export');
  URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  try {
    render(view());
    await screen.findByRole('region', { name: 'Bestätigte Bankzahlungen' });
    fireEvent.change(screen.getByLabelText('Auswertungszeitraum'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zahlungsnachweis: Lieferantenskonto' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Zahlungsnachweise als CSV' }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    const year = get.mock.calls[0][0];
    expect(downloadManagementBankEvidence).toHaveBeenCalledWith({ year, month: 3, period: 'current', kind: 'supplierDiscounts' },
      { signal: expect.anything() });
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toBe(`Zahlungsnachweise-Lieferantenskonto-${year}-03.csv`);
  } finally { URL.createObjectURL = oldCreate; URL.revokeObjectURL = oldRevoke; click.mockRestore(); }
});

it('opens the original bank movement and separates a batch total from its selected transaction', async () => {
  get.mockImplementation((year: number) => Promise.resolve({ ...managementReportFixture(year), bankPayments: managementBankPaymentFixture(year) }));
  jest.mocked(getManagementBankEvidence).mockImplementation(({ year }) => Promise.resolve(managementBankEvidenceFixture(year)));
  jest.mocked(getBankEntrySource).mockResolvedValue(bankEntrySourceFixture());
  render(view());
  await screen.findByRole('region', { name: 'Bestätigte Bankzahlungen' });
  fireEvent.change(screen.getByLabelText('Auswertungszeitraum'), { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: 'Zahlungsnachweis: Lieferantenskonto' }));
  const evidence = await screen.findByRole('region', { name: 'Zahlungsnachweis · Lieferantenskonto' });
  fireEvent.click(await within(evidence).findByRole('button', { name: 'Bankbuchung ansehen: BANK-100' }));
  const dialog = await screen.findByRole('dialog', { name: 'Bankbuchung' });
  expect(await within(dialog).findByText('SUP-101 · Beschichtung')).toBeInTheDocument();
  expect(within(dialog).getByText('Gesamte Sammelbuchung').parentElement).toHaveTextContent('-136,62');
  expect(within(dialog).getByText('Einzelumsatz 2').parentElement).toHaveTextContent('-116,62');
  expect(within(dialog).getByText('kontoauszug.xml')).toBeInTheDocument();
  expect(getBankEntrySource).toHaveBeenCalledWith('company-a',
    expect.objectContaining({ entryId: 'bank-entry-1', bookingId: 'BANK-100', detailNumber: 2 }),
    expect.objectContaining({ signal: expect.anything() }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Zurück zum Zahlungsnachweis' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(evidence).toBeInTheDocument();
});

async function openDocument(kind: 'billed' | 'costs' = 'billed') {
  (getManagementEvidence as jest.Mock).mockResolvedValue({ organizationId: 'company-a', totalAmount: '12000.50', totalCount: 1, pageSize: 50, basis: 'net', asOfDate: '2026-10-03', generatedAt: '2026-10-03T12:00:00Z', rows: [{ id: 'r1', number: 'RE-NACHWEIS', reference: null, partnerName: 'Testkunde', date: '2026-03-01', dueDate: '2026-04-01', status: 'PAID', amount: '12000.50' }] });
  render(view()); await screen.findByText('Fakturiert netto');
  fireEvent.click(screen.getByRole('button', { name: kind === 'costs' ? 'Belege: Freigegebene Eingangsrechnungen' : 'Belege: Fakturiert netto' }));
  const open = await screen.findByRole('button', { name: 'Beleg öffnen: RE-NACHWEIS' });
  await act(async () => { fireEvent.click(open); });
}
it('opens exact saved positions, customer references and the PDF action', async () => {
  (getManagementDocument as jest.Mock).mockResolvedValue(managementDocumentFixture());
  await openDocument();
  await screen.findByText('Bauleiter Müller');
  const dialog = screen.getByRole('dialog');
  expect(within(dialog).getByText('K-BE-123')).toBeInTheDocument();
  expect(within(dialog).getByText('Montage')).toBeInTheDocument();
  expect(within(dialog).getByRole('button', { name: 'Gespeicherten Beleg als PDF laden' })).toBeInTheDocument();
  fireEvent.click(within(dialog).getByRole('button', { name: 'Dialog schließen' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});
it('opens the central payment view from a document without leaving nested dialogs', async () => {
  (getManagementDocument as jest.Mock).mockResolvedValue(managementDocumentFixture());
  (getInvoicePayments as jest.Mock).mockResolvedValue({ schemaVersion: 1, organizationId: 'company-a', invoiceId: 'r1', number: 'RE-NACHWEIS', currency: 'EUR', status: 'PAID', grossAmount: '14280.60', receivedAmount: '0.00', balanceAmount: '0.00', legacyPaid: true, canRecord: false, entries: [] });
  await openDocument(); await screen.findByText('Bauleiter Müller'); fireEvent.click(screen.getByRole('button', { name: 'Zahlungseingänge & Restbetrag' }));
  await screen.findByText(/Altdaten:/); expect(screen.getAllByRole('dialog')).toHaveLength(1); expect(screen.queryByRole('heading', { name: 'Belegdetails · RE-NACHWEIS' })).not.toBeInTheDocument();
});
it('compares open evidence with the remainder, not the original invoice gross', async () => {
  (getManagementEvidence as jest.Mock).mockResolvedValue({ organizationId: 'company-a', totalAmount: '100.00', totalCount: 1, pageSize: 50, basis: 'gross', asOfDate: '2026-10-03', generatedAt: '2026-10-03T12:00:00Z', rows: [{ id: 'r1', number: 'RE-TEIL', partnerName: 'Testkunde', date: '2026-03-01', dueDate: '2026-04-01', status: 'SENT', amount: '100.00' }] });
  (getManagementDocument as jest.Mock).mockResolvedValue({ ...managementDocumentFixture(), status: 'SENT', grossAmount: '119.00', receivedAmount: '19.00', balanceAmount: '100.00' });
  render(view()); await screen.findByText('Fakturiert netto'); fireEvent.click(screen.getByRole('button', { name: 'Belege: Offene Kundenrechnungen' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Beleg öffnen: RE-TEIL' })); await screen.findByText('Bauleiter Müller');
  expect(screen.queryByText(/Der Beleg hat sich seit/)).not.toBeInTheDocument(); expect(screen.getByText(/Aktuell offen:/)).toHaveTextContent('100,00 €');
});
it.each(['open', 'supplier_open'] as const)('opens %s due evidence independently of selected month and year', async kind => {
  const supplier = kind === 'supplier_open';
  const evidence = getManagementEvidence as jest.Mock;
  evidence.mockResolvedValue({ organizationId: 'company-a', totalAmount: supplier ? '2500.25' : '13280.60', totalCount: 1, pageSize: 50, basis: supplier ? 'net' : 'gross', asOfDate: '2026-10-02', generatedAt: '2026-10-03T12:00:00Z', rows: [{ id: 'r1', number: 'DUE-TEST', reference: null, partnerName: 'Test', date: '2026-03-01', dueDate: '2026-10-03', status: supplier ? 'APPROVED' : 'SENT', amount: supplier ? '2500.25' : '13280.60' }] });
  (getManagementDocument as jest.Mock).mockResolvedValue(managementDocumentFixture(supplier ? 'supplier_invoice' : 'invoice'));
  render(view()); await screen.findByText('Fakturiert netto');
  fireEvent.change(screen.getByLabelText('Auswertungsjahr'), { target: { value: '2025' } });
  await screen.findByRole('heading', { name: 'Jahresübersicht 2025' });
  fireEvent.change(screen.getByLabelText('Auswertungszeitraum'), { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: `${supplier ? 'Lieferanten' : 'Kunden'}belege: In 1–7 Tagen fällig` }));
  const open = await screen.findByRole('button', { name: 'Beleg öffnen: DUE-TEST' });
  expect(evidence).toHaveBeenLastCalledWith({ year: 2025, month: undefined, kind, dueBucket: 'next_7', page: 0 }, expect.anything());
  expect(screen.queryByText(/Belegbestand hat sich/)).not.toBeInTheDocument();
  await act(async () => { fireEvent.click(open); });
  expect(getManagementDocument).toHaveBeenLastCalledWith(supplier ? 'supplier_invoice' : 'invoice', 'r1', expect.anything());
});
it('does not expose document details from another company', async () => {
  (getManagementDocument as jest.Mock).mockResolvedValue({ ...managementDocumentFixture(), organizationId: 'company-b' });
  await openDocument(); await screen.findByRole('alert');
  expect(screen.queryByText('Bauleiter Müller')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Gespeicherten Beleg als PDF laden' })).not.toBeInTheDocument();
});
it('warns if a document moved to another due bucket after the list was loaded', async () => {
  (getManagementDocument as jest.Mock).mockResolvedValue({ ...managementDocumentFixture(), dueDate: '2026-10-04' });
  await openDocument();
  expect(await screen.findByText(/Der Beleg hat sich seit dem Laden der Liste geändert/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Belegnachweis aktualisieren' })).toBeInTheDocument();
});
it('aborts a pending original download when the document is closed', async () => {
  (getManagementDocument as jest.Mock).mockResolvedValue(managementDocumentFixture('supplier_invoice'));
  (downloadManagementOriginal as jest.Mock).mockImplementation(() => new Promise(() => undefined));
  await openDocument('costs');
  fireEvent.click(await screen.findByRole('button', { name: 'Originaldatei herunterladen' }));
  const signal = (downloadManagementOriginal as jest.Mock).mock.calls[0][1].signal as AbortSignal;
  fireEvent.click(screen.getByRole('button', { name: 'Dialog schließen' }));
  expect(signal.aborted).toBe(true);
});
it('downloads the original using its saved filename after validating its byte count', async () => {
  (getManagementDocument as jest.Mock).mockResolvedValue(managementDocumentFixture('supplier_invoice'));
  (downloadManagementOriginal as jest.Mock).mockResolvedValue(new Blob(['abc']));
  const oldCreate = URL.createObjectURL;
  const oldRevoke = URL.revokeObjectURL;
  URL.createObjectURL = jest.fn(() => 'blob:original-test');
  URL.revokeObjectURL = jest.fn();
  const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  try {
    await openDocument('costs');
    jest.useFakeTimers();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Originaldatei herunterladen' })); });
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledTimes(1);
    expect((click.mock.instances[0] as HTMLAnchorElement).download).toBe('Lieferantenrechnung.pdf');
    act(() => { jest.runOnlyPendingTimers(); });
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:original-test');
  } finally {
    jest.runOnlyPendingTimers(); jest.useRealTimers();
    URL.createObjectURL = oldCreate; URL.revokeObjectURL = oldRevoke; click.mockRestore();
  }
});
it('does not start a late invoice PDF download after its controls were unmounted', async () => {
  const RealPdfControls = jest.requireActual('@/components/invoice/InvoicePdfControls').default;
  let complete!: (value: Blob) => void;
  (downloadInvoicePdf as jest.Mock).mockImplementation(() => new Promise<Blob>(resolve => { complete = resolve; }));
  const rendered = render(<RealPdfControls id="r1" number="RE-TEST" />);
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg als PDF laden' }));
  rendered.unmount();
  const oldCreate = URL.createObjectURL;
  URL.createObjectURL = jest.fn();
  try {
    await act(async () => { complete(new Blob(['pdf'])); });
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  } finally { URL.createObjectURL = oldCreate; }
});

it('keeps print options collapsed and submits the explicitly selected format and letterhead', async () => {
  const RealPdfControls = jest.requireActual('@/components/invoice/InvoicePdfControls').default;
  (downloadInvoicePdf as jest.Mock).mockRejectedValue(new Error('No download in this UI test'));
  render(<RealPdfControls id="r1" number="RE-TEST" />);
  expect(screen.queryByRole('menu')).not.toBeInTheDocument(); expect(downloadInvoicePdf).not.toHaveBeenCalled();
  const more = () => fireEvent.keyDown(screen.getByRole('button', { name: 'Weitere Aktionen für Rechnung RE-TEST' }), { key: 'Enter' });
  more(); expect(screen.getByRole('menuitemradio', { name: 'A4 Hochformat' })).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'A4 Querformat' }));
  expect(screen.getByRole('checkbox', { name: 'Mit Briefpapier für Rechnung RE-TEST' })).toBeChecked();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mit Briefpapier für Rechnung RE-TEST' }));
  expect(screen.getByText('PDF: Querformat · Ohne Briefpapier')).toBeInTheDocument();
  expect(downloadInvoicePdf).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg als PDF laden' }));
  await screen.findByRole('alert'); expect(downloadInvoicePdf).toHaveBeenCalledWith('r1', 'landscape', 'letterhead');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Mit Briefpapier für Rechnung RE-TEST' }));
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg als PDF laden' }));
  await waitFor(() => expect(downloadInvoicePdf).toHaveBeenLastCalledWith('r1', 'landscape', 'digital'));
});

it.each(['role', 'invoice'])('resets a pending PDF control on %s change without accepting its old response or retaining a busy lock', async change => {
  const RealPdfControls = jest.requireActual('@/components/invoice/InvoicePdfControls').default;
  let complete!: (value: Blob) => void;
  (downloadInvoicePdf as jest.Mock).mockImplementation(() => new Promise<Blob>(resolve => { complete = resolve; }));
  const rendered = render(<RealPdfControls id="r1" number="RE-OLD" />);
  fireEvent.keyDown(screen.getByRole('button', { name: 'Weitere Aktionen für Rechnung RE-OLD' }), { key: 'Enter' });
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'A4 Querformat' }));
  fireEvent.click(screen.getByRole('button', { name: 'Gespeicherten Beleg als PDF laden' }));
  expect(screen.getByRole('button', { name: 'PDF wird geladen…' })).toBeDisabled();
  if (change === 'role') mockUser = { ...mockUser, role: 'USER' };
  rendered.rerender(<RealPdfControls id={change === 'invoice' ? 'r2' : 'r1'} number="RE-NEW" />);
  expect(screen.getByRole('button', { name: 'Gespeicherten Beleg als PDF laden' })).not.toBeDisabled();
  expect(screen.getByText('PDF: Hochformat · Mit Briefpapier')).toBeVisible();
  const original = URL.createObjectURL; URL.createObjectURL = jest.fn();
  try { await act(async () => { complete(new Blob(['late'])); }); expect(URL.createObjectURL).not.toHaveBeenCalled(); }
  finally { URL.createObjectURL = original; }
});

it('starts only one PDF request for repeated activation while pending and restores actions on failure', async () => {
  const RealPdfControls = jest.requireActual('@/components/invoice/InvoicePdfControls').default;
  let fail!: (error: Error) => void;
  (downloadInvoicePdf as jest.Mock).mockImplementation(() => new Promise((_resolve, reject) => { fail = reject; }));
  render(<RealPdfControls id="r1" number="RE-TEST" />);
  const button = screen.getByRole('button', { name: 'Gespeicherten Beleg als PDF laden' });
  act(() => { button.click(); button.click(); }); expect(downloadInvoicePdf).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Weitere Aktionen für Rechnung RE-TEST' })).toBeDisabled();
  await act(async () => { fail(new Error('unavailable')); }); await screen.findByRole('alert');
  expect(button).not.toBeDisabled(); expect(screen.getByRole('button', { name: 'Weitere Aktionen für Rechnung RE-TEST' })).not.toBeDisabled();
});

it('opens monthly evidence and drops old rows on a failed reload', async () => {
  const evidence = getManagementEvidence as jest.Mock;
  evidence.mockResolvedValue({ organizationId: 'company-a', totalAmount: '12000.50', totalCount: 2, pageSize: 50, basis: 'net', asOfDate: '2026-10-03', generatedAt: '2026-10-03T12:00:00Z', rows: [{ id: 'r1', number: 'RE-NACHWEIS', reference: null, partnerName: 'Testkunde', date: '2026-03-01', dueDate: '2026-04-01', status: 'PAID', amount: '12000.50' }] });
  render(view()); await screen.findByText('Fakturiert netto');
  fireEvent.change(screen.getByLabelText('Auswertungszeitraum'), { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: 'Belege: Fakturiert netto' }));
  await screen.findByText('RE-NACHWEIS');
  expect(evidence).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'billed', month: 3, page: 0 }), expect.anything());
  evidence.mockRejectedValueOnce(new Error('Unavailable'));
  fireEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
  await screen.findByRole('alert');
  expect(screen.queryByText('RE-NACHWEIS')).not.toBeInTheDocument();
});

it('keeps open items independent of the month and rejects evidence from another firm', async () => {
  const evidence = getManagementEvidence as jest.Mock;
  evidence.mockResolvedValue({ organizationId: 'company-b' });
  render(view()); await screen.findByText('Fakturiert netto');
  fireEvent.change(screen.getByLabelText('Auswertungszeitraum'), { target: { value: '3' } });
  fireEvent.click(screen.getByRole('button', { name: 'Belege: Offene Kundenrechnungen' }));
  await screen.findByRole('alert');
  expect(evidence).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'open', month: undefined }), expect.anything());
  expect(screen.queryByRole('table', { name: /Belegliste/ })).not.toBeInTheDocument();
});

it('returns to the first page when status changes remove the currently viewed page', async () => {
  const evidence = getManagementEvidence as jest.Mock;
  const base = { organizationId: 'company-a', totalAmount: '51.00', totalCount: 51, pageSize: 50, basis: 'net', asOfDate: '2026-10-03', generatedAt: '2026-10-03T12:00:00Z' };
  const row = { id: 'r1', number: 'RE-PAGE', reference: null, partnerName: 'Testkunde', date: '2026-03-01', dueDate: '2026-04-01', status: 'PAID', amount: '1.00' };
  evidence.mockResolvedValueOnce({ ...base, rows: [row] })
    .mockResolvedValueOnce({ ...base, totalCount: 0, totalAmount: '0.00', rows: [] })
    .mockResolvedValueOnce({ ...base, totalCount: 0, totalAmount: '0.00', rows: [] });
  render(view()); await screen.findByText('Fakturiert netto');
  fireEvent.click(screen.getByRole('button', { name: 'Belege: Fakturiert netto' }));
  await screen.findByText('RE-PAGE');
  expect(screen.getByText(/Belegbestand hat sich gegenüber der Übersicht verändert/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Weiter', exact: true }));
  await screen.findByText('Keine Belege auf dieser Seite.');
  await waitFor(() => expect(evidence).toHaveBeenCalledTimes(3));
  expect(evidence.mock.calls.map(call => call[0].page)).toEqual([0, 1, 0]);
  expect(screen.getByText(/Seite 1 von 1/)).toBeInTheDocument();
});

it('shows central month/year/prior-year figures, readable exact tables, and no invented profit', async () => {
  render(view());
  await screen.findByText('Fakturiert netto');
  expect(screen.getByText(/Löhne, Bestände und weitere Buchungen fehlen/)).toBeInTheDocument();
  const row = screen.getByRole('rowheader', { name: 'Betriebsergebnis' }).closest('tr')!;
  expect(within(row).getAllByText('Nicht verfügbar')).toHaveLength(2);
  expect(screen.getByRole('link', { name: 'Rechnungen prüfen' })).toHaveAttribute('href', '/invoices');
  const year = Number(screen.getByLabelText('Auswertungsjahr').getAttribute('value')) || new Date().getFullYear();
  fireEvent.change(screen.getByLabelText('Auswertungszeitraum'), { target: { value: '3' } });
  expect(screen.getByRole('heading', { name: `März ${year}` })).toBeInTheDocument();
  expect(screen.getAllByText(/12\.000,50/).length).toBeGreaterThan(0);
  fireEvent.change(screen.getByLabelText('Auswertungszeitraum'), { target: { value: '1' } });
  expect(screen.getByRole('heading', { name: `Januar ${year}` })).toBeInTheDocument();
  expect(screen.getAllByText(/keine Prozentbasis/).length).toBeGreaterThan(0);
  expect(screen.queryByText(/NaN|Infinity/)).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Auswertungsjahr'), { target: { value: '2025' } });
  await screen.findByRole('heading', { name: 'Januar 2025' });
  expect(get).toHaveBeenLastCalledWith(2025, expect.objectContaining({ signal: expect.any(AbortSignal) }));
});

it('does not request or reveal management data to an employee', () => {
  mockUser.role = 'USER'; render(view());
  expect(get).not.toHaveBeenCalled();
  expect(screen.getByText('Ihr Arbeitsbereich')).toBeInTheDocument();
  expect(screen.getByText('Persönliche zentrale Agenda')).toBeInTheDocument();
  expect(screen.queryByText('Fakturiert netto')).not.toBeInTheDocument();
});

it('clears old numbers on refresh failure and never substitutes local sample figures', async () => {
  render(view()); await screen.findByText('Fakturiert netto');
  get.mockRejectedValueOnce(new Error('Unavailable'));
  fireEvent.click(screen.getByRole('button', { name: 'Aktualisieren' }));
  await screen.findByRole('alert');
  expect(screen.queryByText('Fakturiert netto')).not.toBeInTheDocument();
  expect(screen.getByText(/keine Ersatz-, Beispiel- oder Teilzahlen/)).toBeInTheDocument();
});

it('aborts and discards stale responses when the company changes', async () => {
  let resolve!: (value: ManagementReport) => void;
  get.mockImplementationOnce(() => new Promise<ManagementReport>(done => { resolve = done; }));
  const rendered = render(view());
  const signal = get.mock.calls[0][1].signal as AbortSignal;
  mockUser = { id: 'user-b', organizationId: 'company-b', role: 'MANAGER' };
  get.mockResolvedValueOnce({ ...managementReportFixture(), year: new Date().getFullYear(), organizationId: 'company-b', organizationName: 'Zweite Firma' });
  rendered.rerender(view());
  await screen.findByText(/Zweite Firma/);
  expect(signal.aborted).toBe(true);
  await act(async () => { resolve(managementReportFixture()); });
  expect(screen.queryByText(/Testbetrieb/)).not.toBeInTheDocument();
});

it('rejects an unexpected firm and distinguishes future months from forecasts', async () => {
  get.mockResolvedValueOnce({ ...managementReportFixture(), organizationId: 'company-b' });
  const rendered = render(view()); await screen.findByRole('alert');
  expect(screen.queryByText('Fakturiert netto')).not.toBeInTheDocument();
  rendered.unmount();
  render(view()); await screen.findByText('Fakturiert netto');
  fireEvent.change(screen.getByLabelText('Auswertungszeitraum'), { target: { value: '12' } });
  expect(screen.getByText(/Dieser Monat liegt noch in der Zukunft/)).toBeInTheDocument();
});
