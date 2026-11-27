import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import DocumentInboxLinksDialog from './DocumentInboxLinksDialog';
import { getDocumentInboxLinks, type DocumentInboxLinks } from '@/services/api/documentInboxLinks.api';
jest.mock('@/services/api/documentInboxLinks.api', () => ({ getDocumentInboxLinks: jest.fn() }));
let account = { user: { id: 'manager-1', organizationId: 'company-a', status: 'ACTIVE', role: 'MANAGER' }, isAuthenticated: true };
jest.mock('@/contexts/AuthContext', () => ({ useAuth: () => account }));
jest.mock('@/components/invoice/DocumentDialog', () => ({ DocumentDialog: ({ title, children, onOpenChange }: any) => <section aria-label={title}>{children}<button onClick={() => onOpenChange(false)}>Schließen</button></section> }));
jest.mock('@/components/project/CentralProjectCostView', () => ({ __esModule: true, default: ({ projectId, organizationId }: any) => <div>Projektkosten {organizationId}/{projectId}</div> }));
const get = jest.mocked(getDocumentInboxLinks);
const fixture = (): DocumentInboxLinks => ({ schemaVersion: 1, organizationId: 'company-a', documentId: 'doc-1', state: 'RESOLVED', target: { kind: 'SupplierInvoice', number: 'ER-1', reference: 'SUP-1', status: 'PENDING_REVIEW', isCurrentRevision: null }, orders: [{ id: 'order-1', number: 'BE-1', projectAssignment: 'PROJECT', project: { id: 'project-1', number: 'BV-1', name: 'Baustelle Nord' } }, { id: 'order-2', number: 'BE-2', projectAssignment: 'COMPANY', project: null }], receipts: [] });
const props = { documentId: 'doc-1', fileName: 'Rechnung-Nord.pdf', onClose: jest.fn() };
beforeEach(() => { get.mockReset(); get.mockResolvedValue(fixture()); account = { user: { id: 'manager-1', organizationId: 'company-a', status: 'ACTIVE', role: 'MANAGER' }, isAuthenticated: true }; });
it('shows real references, multi-order/project/company distinctions and explicit no-booking wording', async () => {
  render(<DocumentInboxLinksDialog {...props} />); expect(await screen.findByText('Eingangsrechnung · ER-1')).toBeInTheDocument();
  expect(screen.getByText('Lieferanten-Rechnungsnummer: SUP-1')).toBeInTheDocument(); expect(screen.getByText('BV-1 · Baustelle Nord')).toBeInTheDocument(); expect(screen.getByText(/Firmenbestellung/)).toBeInTheDocument(); expect(screen.getByText(/noch in Prüfung/)).toBeInTheDocument(); expect(screen.getByText(/ändert, genehmigt oder bucht nichts/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Einkaufs-Nachkalkulation · BV-1' })); expect(screen.getByText('Projektkosten company-a/project-1')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Zurück zum Belegbezug' })); expect(screen.getByText('Eingangsrechnung · ER-1')).toBeInTheDocument(); expect(get).toHaveBeenCalledTimes(1);
});
it('deduplicates the same project across orders and gives USER references but no cost view', async () => {
  const data = fixture(); data.orders[1] = { ...data.orders[0], id: 'order-2', number: 'BE-2' }; get.mockResolvedValue(data);
  const view = render(<DocumentInboxLinksDialog {...props} />); await screen.findByText('Eingangsrechnung · ER-1'); expect(screen.getAllByRole('button', { name: 'Einkaufs-Nachkalkulation · BV-1' })).toHaveLength(1);
  account.user.role = 'USER'; view.rerender(<DocumentInboxLinksDialog {...props} />); await screen.findByText(/Projektkosten sind nur/); expect(screen.queryByRole('button', { name: /Einkaufs-Nachkalkulation/ })).not.toBeInTheDocument(); expect(screen.queryByText(/Projektkosten company/)).not.toBeInTheDocument();
});
it.each(['GUEST', 'SUSPENDED', 'no organization', 'signed out'])('does not read data for inactive access: %s', async variant => {
  if (variant === 'GUEST') account.user.role = 'GUEST'; if (variant === 'SUSPENDED') account.user.status = 'SUSPENDED'; if (variant === 'no organization') account.user.organizationId = ''; if (variant === 'signed out') account.isAuthenticated = false;
  render(<DocumentInboxLinksDialog {...props} />); expect(screen.getByRole('alert')).toHaveTextContent('aktiver Firmenzugang'); expect(get).not.toHaveBeenCalled();
});
it('keeps an aborted previous account read from restoring data after account switch', async () => {
  let finish!: (value: DocumentInboxLinks) => void; get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const view = render(<DocumentInboxLinksDialog {...props} />); const signal = get.mock.calls[0][2]!.signal!;
  account.user.organizationId = 'company-b'; get.mockResolvedValue({ ...fixture(), organizationId: 'company-b', state: 'UNLINKED', target: null, orders: [] }); view.rerender(<DocumentInboxLinksDialog {...props} />);
  await screen.findByText(/noch nicht in einen Beleg/); expect(signal.aborted).toBe(true); await act(async () => { finish(fixture()); }); expect(screen.queryByText('Eingangsrechnung · ER-1')).not.toBeInTheDocument();
});
it('distinguishes load failure from an empty assignment, retries explicitly and cancels on close/unmount', async () => {
  get.mockRejectedValueOnce(new Error('offline')); const view = render(<DocumentInboxLinksDialog {...props} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('bedeutet nicht'); expect(get).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Belegbezug erneut laden' })); await screen.findByText('Eingangsrechnung · ER-1'); expect(get).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole('button', { name: 'Schließen' })); expect(props.onClose).toHaveBeenCalled(); view.unmount(); expect(get.mock.calls[1][2]!.signal!.aborted).toBe(true);
});
it.each(['UNLINKED', 'UNAVAILABLE', 'UNSUPPORTED'] as const)('does not invent a project for %s', async state => {
  get.mockResolvedValue({ ...fixture(), state, target: null, orders: [] }); render(<DocumentInboxLinksDialog {...props} />); await waitFor(() => expect(screen.queryByText(/werden geladen/)).not.toBeInTheDocument());
  expect(screen.queryByRole('button', { name: /Einkaufs-Nachkalkulation/ })).not.toBeInTheDocument(); expect(screen.getByRole('status')).toBeInTheDocument();
});
it('shows superseded ABs and receipts without treating either as actual invoice cost', async () => {
  get.mockResolvedValue({ ...fixture(), target: { kind: 'SupplierOrderConfirmation', number: 'AB-1', reference: null, status: 'CONFIRMED', isCurrentRevision: false } });
  const view = render(<DocumentInboxLinksDialog {...props} />); expect(await screen.findByText(/frühere Bestellrevision/)).toBeInTheDocument(); expect(screen.getByText(/keine zusätzlichen Istkosten/)).toBeInTheDocument();
  get.mockResolvedValue({ ...fixture(), target: { kind: 'GoodsReceiptBatch', number: null, reference: null, status: null, isCurrentRevision: null }, receipts: [{ number: 'WE-1', supplierDeliveryNoteNumber: 'LS-1', status: 'COMPLETED' }] });
  view.rerender(<DocumentInboxLinksDialog {...props} documentId="doc-2" />); expect(await screen.findByText('Sammel-Wareneingang')).toBeInTheDocument(); expect(screen.getByText('WE-1 · Abgeschlossen · Lieferschein LS-1')).toBeInTheDocument();
});
