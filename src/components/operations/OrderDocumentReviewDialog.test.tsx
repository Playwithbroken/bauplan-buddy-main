import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import OrderDocumentReviewDialog from './OrderDocumentReviewDialog';
import { DialogManagerProvider } from '@/contexts/DialogManagerContext';
import { procurementApi, type SupplierOrderDocumentReview } from '@/services/api/procurement.api';
jest.mock('@/services/api/procurement.api', () => ({ procurementApi: { getOrderDocumentReview: jest.fn(), getOrderOptions: jest.fn(), importSupplierConfirmation: jest.fn(), createOrder: jest.fn() } }));
const fixture = (): SupplierOrderDocumentReview => ({ itemId: 'doc1', sha256: 'a'.repeat(64), extractionHash: 'b'.repeat(64), bookingEnabled: true, schemaReady: true,
  extraction: { schemaVersion: 1, kind: 'SUPPLIER_ORDER_CONFIRMATION', format: 'PDF_TEXT', documentNumber: 'AB1', documentDate: '2026-10-04', supplierName: 'Metall GmbH', orderReferences: ['BE1'], expectedDate: '2026-10-15', currency: 'EUR', netAmount: 200, confidence: 1, positions: [{ lineNumber: 1, description: 'Träger', quantity: 10, unit: 'Stk.', unitPrice: 20, netAmount: 200 }], reviewReasons: [] },
  proposal: { decision: 'READY_FOR_CONFIRMATION', orderId: 'o1', orderNumber: 'BE1', expectedOrderVersion: 4, dispatchId: 'd1', dispatchOrderVersion: 4, status: 'CONFIRMED', reasons: [], deviations: [], lines: [{ lineNumber: 1, description: 'Träger', quantity: 10, unit: 'Stk.', unitPrice: 20, netAmount: 200, orderLineId: 'l1', orderedQuantity: 10, orderedUnitPrice: 20, confirmedExpectedDate: '2026-10-15', deviations: [] }] } });
const options = { suppliers: [{ id: 's1', name: 'Metall GmbH', code: 'L1' }], inventoryItems: [{ id: 'i1', name: 'Träger', sku: 'T1', unit: 'Stk.', unitPrice: '999' }], projects: [{ id: 'p1', number: 'P1', name: 'Halle', deliveryAddress: 'Baustelle 1' }] };
const setup = (review = fixture(), canWrite = true, onBooked = jest.fn().mockResolvedValue(undefined)) => {
  jest.mocked(procurementApi.getOrderDocumentReview).mockResolvedValue(review);
  jest.mocked(procurementApi.getOrderOptions).mockResolvedValue(options);
  jest.mocked(procurementApi.importSupplierConfirmation).mockResolvedValue({} as never);
  jest.mocked(procurementApi.createOrder).mockResolvedValue({} as never);
  render(<DialogManagerProvider><OrderDocumentReviewDialog itemId="doc1" fileName="AB.pdf" canWrite={canWrite} onClose={jest.fn()} onBooked={onBooked} /></DialogManagerProvider>);
  return onBooked;
};
const check = () => fireEvent.click(screen.getByLabelText('Belegübernahme bestätigen'));
const api = jest.mocked(procurementApi);
const view = (id = 'doc1', onBooked = jest.fn().mockResolvedValue(undefined), onClose = jest.fn()) => <DialogManagerProvider><OrderDocumentReviewDialog itemId={id} fileName="Beleg.pdf" canWrite onClose={onClose} onBooked={onBooked} /></DialogManagerProvider>;
beforeEach(() => {
  jest.resetAllMocks(); window.sessionStorage.clear(); jest.spyOn(window, 'confirm').mockReturnValue(false);
  api.getOrderDocumentReview.mockResolvedValue(fixture()); api.getOrderOptions.mockResolvedValue(options);
  api.importSupplierConfirmation.mockResolvedValue({} as never); api.createOrder.mockResolvedValue({} as never);
});
afterEach(() => jest.restoreAllMocks());
describe('OrderDocumentReviewDialog', () => {
  it('uses a compact order review header while retaining the complete no-dispatch instructions', async () => {
    setup(); await screen.findByLabelText('Belegübernahme bestätigen'); const dialog = screen.getByRole('dialog');
    const instructions = 'Angaben mit dem Original prüfen. Die Übernahme versendet nichts und bucht keinen Warenempfang.';
    expect(dialog.querySelector('[data-dialog-body]')).toContainElement(screen.getByText(instructions)); expect(dialog).toHaveAccessibleDescription(instructions);
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByText('Belegdaten prüfen.')); expect(screen.getAllByText(instructions)).toHaveLength(1); expect(api.importSupplierConfirmation).not.toHaveBeenCalled(); expect(api.createOrder).not.toHaveBeenCalled();
  });
  it('requires explicit confirmation and binds the write to document hashes and order version', async () => {
    const refresh = setup(); const button = await screen.findByRole('button', { name: 'Lieferanten-AB übernehmen' });
    expect(button).toBeDisabled(); check(); fireEvent.click(button);
    await waitFor(() => expect(procurementApi.importSupplierConfirmation).toHaveBeenCalledWith('doc1', { orderId: 'o1', dispatchId: 'd1', expectedOrderVersion: 4, expectedSha256: 'a'.repeat(64), expectedExtractionHash: 'b'.repeat(64), confirmation: 'IMPORT_SUPPLIER_CONFIRMATION_DOCUMENT' }));
    await screen.findByText(/Lieferantenbestätigung gespeichert/); expect(refresh).toHaveBeenCalledTimes(1); expect(screen.queryByRole('button', { name: 'Lieferanten-AB übernehmen' })).not.toBeInTheDocument();
  });
  it('shows deviations without hiding changed quantities or treating them as receipt', async () => {
    const review = fixture(); review.proposal!.deviations = ['QUANTITY_CHANGED']; review.proposal!.status = 'DEVIATION';
    setup(review); await screen.findByText('Abweichungen zur versendeten Bestellung'); expect(screen.getByText(/Bestellung bleiben unverändert/)).toBeInTheDocument();
    expect(screen.getByLabelText('Belegübernahme bestätigen').parentElement).toHaveTextContent('Dokumentation der gezeigten Abweichungen');
  });
  it('blocks uncertain OCR and unknown position layouts even when other data looks plausible', async () => {
    const review = fixture(); review.extraction.reviewReasons = ['TEXT_CONFIDENCE_REVIEW', 'UNSUPPORTED_POSITION_COLUMNS']; setup(review);
    await screen.findByText('Klärung erforderlich – keine Übernahme.'); expect(screen.queryByLabelText('Belegübernahme bestätigen')).not.toBeInTheDocument();
  });
  it('allows read-only inspection without write actions or fetching order creation master data', async () => {
    setup(fixture(), false); await screen.findByText('Schreibgeschützte Ansicht – keine Übernahme.');
    expect(screen.queryByRole('button', { name: 'Lieferanten-AB übernehmen' })).not.toBeInTheDocument(); expect(procurementApi.getOrderOptions).not.toHaveBeenCalled();
  });
  it('does not retry unknown writes or refresh after a failed write', async () => {
    const refresh = setup(); jest.mocked(procurementApi.importSupplierConfirmation).mockRejectedValue(new Error('timeout'));
    const button = await screen.findByRole('button', { name: 'Lieferanten-AB übernehmen' }); check(); fireEvent.click(button);
    await screen.findByText(/Übernahme nicht bestätigt/); expect(refresh).not.toHaveBeenCalled(); expect(procurementApi.importSupplierConfirmation).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Lieferanten-AB übernehmen' })).not.toBeInTheDocument();
  });
  it('retains success when the overview refresh fails', async () => {
    setup(fixture(), true, jest.fn().mockRejectedValue(new Error('offline'))); const button = await screen.findByRole('button', { name: 'Lieferanten-AB übernehmen' }); check(); fireEvent.click(button);
    await screen.findByText(/Übernahme gespeichert, Übersicht nicht aktualisiert/); expect(screen.getByText(/Lieferantenbestätigung gespeichert/)).toBeInTheDocument();
    expect(procurementApi.importSupplierConfirmation).toHaveBeenCalledTimes(1);
  });
  it('does not re-read an already linked original when the parent refresh changes write readiness', async () => {
    jest.mocked(procurementApi.getOrderDocumentReview).mockResolvedValue(fixture());
    jest.mocked(procurementApi.importSupplierConfirmation).mockResolvedValue({} as never);
    const refresh = jest.fn().mockResolvedValue(undefined);
    const view = (canWrite: boolean) => <DialogManagerProvider><OrderDocumentReviewDialog itemId="doc1" fileName="AB.pdf" canWrite={canWrite} onClose={jest.fn()} onBooked={refresh} /></DialogManagerProvider>;
    const { rerender } = render(view(true));
    const button = await screen.findByRole('button', { name: 'Lieferanten-AB übernehmen' }); check(); fireEvent.click(button);
    await screen.findByText(/Lieferantenbestätigung gespeichert/);
    jest.mocked(procurementApi.getOrderDocumentReview).mockRejectedValue(new Error('already linked'));
    rerender(view(false)); rerender(view(true));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(procurementApi.getOrderDocumentReview).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/Es wurde nichts übernommen/)).not.toBeInTheDocument();
    expect(screen.getByText(/Lieferantenbestätigung gespeichert/)).toBeInTheDocument();
  });
  it('blocks imports when the database evidence migration is missing', async () => {
    setup({ ...fixture(), schemaReady: false, bookingEnabled: false });
    await screen.findByText(/Datenbankupdate für unveränderliche Belegnachweise fehlt/);
    expect(screen.queryByLabelText('Belegübernahme bestätigen')).not.toBeInTheDocument();
    expect(procurementApi.importSupplierConfirmation).not.toHaveBeenCalled();
  });
  it('imports an exactly mapped company order using document prices, not catalog prices', async () => {
    const review = fixture(); review.extraction.kind = 'PURCHASE_ORDER'; review.extraction.documentNumber = 'BE1'; review.proposal = null; setup(review);
    const button = await screen.findByRole('button', { name: 'Bestellung zur Freigabe übernehmen' }); check(); fireEvent.click(button);
    await waitFor(() => expect(procurementApi.createOrder).toHaveBeenCalledWith({ supplierId: 's1', currency: 'EUR', expectedDate: '2026-10-15', sourceDocument: { itemId: 'doc1', expectedSha256: 'a'.repeat(64), expectedExtractionHash: 'b'.repeat(64), confirmation: 'IMPORT_PURCHASE_ORDER_DOCUMENT' }, lines: [{ inventoryItemId: 'i1', quantity: 10, unitPrice: 20 }] }));
    expect(procurementApi.importSupplierConfirmation).not.toHaveBeenCalled();
  });
  it('requires re-confirmation after changing the project assignment', async () => {
    const review = fixture(); review.extraction.kind = 'PURCHASE_ORDER'; review.proposal = null; setup(review);
    const button = await screen.findByRole('button', { name: 'Bestellung zur Freigabe übernehmen' }); check();
    fireEvent.change(screen.getByLabelText('Zuordnung der importierten Bestellung'), { target: { value: 'p1' } }); expect(button).toBeDisabled(); check(); fireEvent.click(button);
    await waitFor(() => expect(procurementApi.createOrder).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'p1', deliveryAddress: 'Baustelle 1' })));
  });
  it('never invents missing suppliers or articles', async () => {
    const review = fixture(); review.extraction.kind = 'PURCHASE_ORDER'; review.extraction.positions[0].description = 'Unbekannt'; review.proposal = null; setup(review);
    await screen.findByText(/Lieferant oder Artikel sind nicht eindeutig/); expect(screen.queryByRole('button', { name: 'Bestellung zur Freigabe übernehmen' })).not.toBeInTheDocument();
  });

  it('uses shared window controls, a fixed footer and responsive position cards', async () => {
    setup(); await screen.findByRole('button', { name: 'Lieferanten-AB übernehmen' }); const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveAttribute('data-dialog-frame'); expect(screen.getByRole('group', { name: 'Fenstersteuerung' })).toContainElement(screen.getByRole('button', { name: 'Dialog schließen' }));
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Lieferanten-AB übernehmen' }));
    expect(screen.getByRole('region', { name: 'Erkannte Bestellbelegdaten' }).querySelector('dl')).toHaveClass('dialog-sm:grid-cols-2');
    const position = screen.getByRole('region', { name: 'Position 1: Träger' }); expect(position.querySelector('dl')).toHaveClass('dialog-sm:grid-cols-2');
    expect(within(position).getByRole('heading', { name: 'Träger' })).toHaveClass('text-base'); expect(within(position).getByText('Bestellt laut Versandnachweis').parentElement).toHaveTextContent('10 Stk.');
    expect(within(position).getByText('Bestätigter Nettopreis je Einheit').parentElement).toHaveTextContent('20,00 €'); expect(dialog.querySelector('table')).not.toBeInTheDocument();
  });

  it('correlates reordered comparison lines by position number instead of array index', async () => {
    const data = fixture(); data.extraction.positions.push({ lineNumber: 2, description: 'Winkel', quantity: 5, unit: 'm', unitPrice: 10, netAmount: 50 });
    data.extraction.netAmount = 250; data.proposal!.lines.unshift({ ...data.extraction.positions[1], orderLineId: 'l2', orderedQuantity: 30, orderedUnitPrice: 12, confirmedExpectedDate: '2026-10-15', deviations: ['QUANTITY_CHANGED', 'PRICE_CHANGED'] });
    data.proposal!.deviations = ['QUANTITY_CHANGED', 'PRICE_CHANGED']; data.proposal!.status = 'DEVIATION'; setup(data);
    await screen.findByRole('button', { name: 'Lieferanten-AB übernehmen' });
    const first = screen.getByRole('region', { name: 'Position 1: Träger' }), second = screen.getByRole('region', { name: 'Position 2: Winkel' });
    expect(within(first).getByText('Bestellt laut Versandnachweis').parentElement).toHaveTextContent('10 Stk.');
    expect(within(second).getByText('Bestellt laut Versandnachweis').parentElement).toHaveTextContent('30 m'); expect(within(second).getByText('Bestätigt laut Beleg').parentElement).toHaveTextContent('5 m');
  });

  it.each(['missing comparison', 'duplicate comparison', 'missing order line', 'missing dispatch', 'bad version', 'changed quantity', 'changed amount', 'duplicate original', 'duplicate order line', 'missing date', 'non-finite ordered quantity'])('blocks an inconsistent READY proposal: %s', async corruption => {
    const data = fixture();
    if (corruption === 'missing comparison') data.proposal!.lines = [];
    if (corruption === 'duplicate comparison') data.proposal!.lines.push(data.proposal!.lines[0]);
    if (corruption === 'missing order line') data.proposal!.lines[0].orderLineId = null;
    if (corruption === 'missing dispatch') data.proposal!.dispatchId = null;
    if (corruption === 'bad version') data.proposal!.expectedOrderVersion = -1;
    if (corruption === 'changed quantity') data.proposal!.lines[0].quantity = 9;
    if (corruption === 'changed amount') data.proposal!.lines[0].netAmount = 99;
    if (corruption === 'duplicate original') data.extraction.positions.push(data.extraction.positions[0]);
    if (corruption === 'duplicate order line') { data.extraction.positions.push({ ...data.extraction.positions[0], lineNumber: 2 }); data.proposal!.lines.push({ ...data.proposal!.lines[0], lineNumber: 2 }); }
    if (corruption === 'missing date') data.proposal!.lines[0].confirmedExpectedDate = null;
    if (corruption === 'non-finite ordered quantity') data.proposal!.lines[0].orderedQuantity = Infinity;
    setup(data); await screen.findByRole('region', { name: 'Erkannte Bestellbelegdaten' });
    expect(screen.queryByLabelText('Belegübernahme bestätigen')).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Lieferanten-AB übernehmen' })).not.toBeInTheDocument();
    expect(api.importSupplierConfirmation).not.toHaveBeenCalled();
  });

  it('allows a commercially valid older dispatch revision instead of requiring equal operational versions', async () => {
    const data = fixture(); data.proposal!.dispatchOrderVersion = 2; setup(data); await screen.findByRole('button', { name: 'Lieferanten-AB übernehmen' }); check();
    fireEvent.click(screen.getByRole('button', { name: 'Lieferanten-AB übernehmen' }));
    await waitFor(() => expect(api.importSupplierConfirmation).toHaveBeenCalledWith('doc1', expect.objectContaining({ expectedOrderVersion: 4, dispatchId: 'd1' })));
  });

  it('never labels the original order price with a changed confirmation currency', async () => {
    const data = fixture(); data.extraction.currency = 'USD'; data.proposal!.deviations = ['CURRENCY_CHANGED']; data.proposal!.status = 'DEVIATION'; setup(data);
    const position = await screen.findByRole('region', { name: 'Position 1: Träger' }); const price = within(position).getByText('Bestellpreis netto je Einheit').parentElement;
    expect(price).toHaveTextContent('20,00 · Bestellwährung im Versandnachweis prüfen'); expect(price).not.toHaveTextContent('$'); expect(price).not.toHaveTextContent('€');
  });

  it('does not expose unknown internal reason codes as user instructions', async () => {
    const data = fixture(); data.extraction.reviewReasons = ['INTERNAL_UNKNOWN_CODE']; setup(data); await screen.findByText('Weitere fachliche Prüfung erforderlich.');
    expect(screen.queryByText(/INTERNAL_UNKNOWN_CODE/)).not.toBeInTheDocument(); expect(screen.queryByLabelText('Belegübernahme bestätigen')).not.toBeInTheDocument();
  });

  it('keeps schema readiness mandatory even if a response incorrectly enables booking', async () => {
    setup({ ...fixture(), schemaReady: false, bookingEnabled: true }); await screen.findByText(/Datenbankupdate für unveränderliche Belegnachweise fehlt/);
    expect(screen.queryByLabelText('Belegübernahme bestätigen')).not.toBeInTheDocument(); expect(api.importSupplierConfirmation).not.toHaveBeenCalled();
  });

  it('guards footer, X and Escape after confirmation, retaining the choice when close is cancelled', async () => {
    const close = jest.fn(); render(view('doc1', jest.fn(), close)); await screen.findByLabelText('Belegübernahme bestätigen'); check();
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); fireEvent.click(screen.getByRole('button', { name: 'Dialog schließen' })); fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(window.confirm).toHaveBeenCalledTimes(3); expect(close).not.toHaveBeenCalled(); expect(screen.getByLabelText('Belegübernahme bestätigen')).toBeChecked();
    expect(screen.getByLabelText('Belegübernahme bestätigen')).toHaveAttribute('data-autosave-ignore'); expect(window.sessionStorage.length).toBe(0);
    jest.mocked(window.confirm).mockReturnValue(true); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).toHaveBeenCalledTimes(1);
  });

  it('guards a selected project even before the import is confirmed', async () => {
    const data = fixture(); data.extraction.kind = 'PURCHASE_ORDER'; data.proposal = null; const close = jest.fn(); api.getOrderDocumentReview.mockResolvedValue(data);
    render(view('doc1', jest.fn(), close)); await screen.findByRole('button', { name: 'Bestellung zur Freigabe übernehmen' });
    fireEvent.change(screen.getByLabelText('Zuordnung der importierten Bestellung'), { target: { value: 'p1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(window.confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Zuordnung der importierten Bestellung')).toHaveValue('p1'); expect(api.createOrder).not.toHaveBeenCalled();
  });

  it('blocks every close path and duplicate clicks while a write is pending, then closes without discard after success', async () => {
    let finish!: () => void; const close = jest.fn(), refreshed = jest.fn(); api.importSupplierConfirmation.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({} as never); }));
    render(view('doc1', refreshed, close)); await screen.findByLabelText('Belegübernahme bestätigen'); check(); fireEvent.click(screen.getByRole('button', { name: 'Lieferanten-AB übernehmen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Wird übernommen…' })); expect(screen.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Dialog schließen' })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(close).not.toHaveBeenCalled(); expect(window.confirm).not.toHaveBeenCalled();
    await waitFor(() => expect(api.importSupplierConfirmation).toHaveBeenCalledTimes(1)); await act(async () => finish()); await screen.findByText(/Lieferantenbestätigung gespeichert/);
    expect(refreshed).toHaveBeenCalledTimes(1); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled();
  });

  it.each(['success', 'failure'])('ignores late write %s after the old document is unmounted', async outcome => {
    let finish!: () => void; const refreshed = jest.fn(); api.importSupplierConfirmation.mockImplementationOnce(() => new Promise((resolve, reject) => { finish = () => outcome === 'success' ? resolve({} as never) : reject(new Error('offline')); }));
    const rendered = render(view('doc1', refreshed)); await screen.findByLabelText('Belegübernahme bestätigen'); check(); fireEvent.click(screen.getByRole('button', { name: 'Lieferanten-AB übernehmen' }));
    await waitFor(() => expect(api.importSupplierConfirmation).toHaveBeenCalledTimes(1)); rendered.unmount(); await act(async () => finish()); expect(refreshed).not.toHaveBeenCalled();
  });

  it('retries failed company data explicitly without blaming the already recognized original', async () => {
    const data = fixture(); data.extraction.kind = 'PURCHASE_ORDER'; data.proposal = null; api.getOrderDocumentReview.mockResolvedValue(data); api.getOrderOptions.mockRejectedValueOnce(new Error('private_provider_detail'));
    render(view()); await screen.findByText(/Firmenstammdaten konnten nicht vollständig/); expect(screen.getByLabelText('Zuordnung der importierten Bestellung')).toBeDisabled(); expect(screen.queryByText(/private_provider_detail/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bestellung zur Freigabe übernehmen' })).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: 'Erneut prüfen' }));
    await screen.findByRole('button', { name: 'Bestellung zur Freigabe übernehmen' }); expect(api.getOrderOptions).toHaveBeenCalledTimes(2); expect(api.createOrder).not.toHaveBeenCalled();
  });

  it('rejects wrong-document replies and explicitly retries failed reads', async () => {
    api.getOrderDocumentReview.mockResolvedValueOnce({ ...fixture(), itemId: 'wrong' }); render(view()); await screen.findByRole('alert'); expect(screen.queryByRole('region', { name: 'Erkannte Bestellbelegdaten' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Erneut prüfen' })); await screen.findByLabelText('Belegübernahme bestätigen'); expect(api.getOrderDocumentReview).toHaveBeenCalledTimes(2);
  });

  it('removes data and confirmation immediately on document switch and ignores the old late result', async () => {
    let finish!: (value: SupplierOrderDocumentReview) => void;
    api.getOrderDocumentReview.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const rendered = render(view());
    await waitFor(() => expect(api.getOrderDocumentReview).toHaveBeenCalledTimes(1)); api.getOrderDocumentReview.mockResolvedValueOnce({ ...fixture(), itemId: 'doc2' }); rendered.rerender(view('doc2'));
    await screen.findByLabelText('Belegübernahme bestätigen'); await act(async () => finish({ ...fixture(), extraction: { ...fixture().extraction, documentNumber: 'OLD' } }));
    expect(screen.queryByText('OLD')).not.toBeInTheDocument(); expect(screen.getByLabelText('Belegübernahme bestätigen')).not.toBeChecked();
  });

  it('does not pretend to load writable master data for a read-only order', async () => {
    const data = fixture(); data.extraction.kind = 'PURCHASE_ORDER'; data.proposal = null; setup(data, false);
    await screen.findByText('Schreibgeschützte Ansicht – keine Übernahme.'); expect(screen.getByText('Kein Stammdatenabgleich')).toBeInTheDocument();
    expect(screen.queryByText('Stammdaten werden geprüft')).not.toBeInTheDocument(); expect(api.getOrderOptions).not.toHaveBeenCalled(); expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });


  describe('readable selected project', () => {
    const project = { id: 'p1', number: 'P-LANG-123', name: 'Werkhalle Nord · Erweiterung\nmit einer sehr langen Montageabschnittsbezeichnung-ohne-Leerzeichen-1234567890', deliveryAddress: 'Baustellenweg 12\nTor 3 · Annahme Werkhalle Nord\n34117 Kassel' };
    const prepare = async () => {
      const result = fixture(); result.extraction.kind = 'PURCHASE_ORDER'; result.proposal = null; api.getOrderDocumentReview.mockResolvedValue(result);
      api.getOrderOptions.mockResolvedValue({ ...options, projects: [project, { id: 'p2', number: 'P2', name: 'Südhalle', deliveryAddress: 'Südstraße 2' }] });
      const close = jest.fn(), refreshed = jest.fn().mockResolvedValue(undefined), rendered = render(view('doc1', refreshed, close));
      await screen.findByLabelText('Belegübernahme bestätigen');
      return { close, refreshed, rendered, select: screen.getByRole('combobox', { name: 'Zuordnung der importierten Bestellung', exact: true }) };
    };
    it('shows the complete selected project and actual delivery address without changing the field name', async () => {
      const { select } = await prepare(); fireEvent.change(select, { target: { value: 'p1' } });
      const note = screen.getByRole('note', { name: 'Gewähltes Projekt', exact: true });
      expect(note.textContent).toContain(project.name); expect(note.textContent).toContain(project.deliveryAddress); expect(note).toHaveTextContent(project.number);
      expect(select).toHaveAccessibleName('Zuordnung der importierten Bestellung'); expect(note).toContainElement(document.getElementById(select.getAttribute('aria-describedby')!)); expect(select).toHaveAccessibleDescription(expect.stringContaining('Baustellenweg 12'));
      expect(note).toHaveClass('[overflow-wrap:anywhere]'); expect(note.querySelector('p')).toHaveClass('whitespace-pre-wrap'); expect(api.createOrder).not.toHaveBeenCalled();
    });
    it('shows no invented project or address before a selection', async () => {
      const { select, close } = await prepare(); expect(screen.queryByRole('note', { name: 'Gewähltes Projekt' })).not.toBeInTheDocument(); expect(select).not.toHaveAttribute('aria-describedby');
      fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled();
    });
    it('updates and clears the visible project when the actual selection changes', async () => {
      const { select } = await prepare(); fireEvent.change(select, { target: { value: 'p1' } }); check(); fireEvent.change(select, { target: { value: 'p2' } });
      const note = screen.getByRole('note', { name: 'Gewähltes Projekt' }); expect(note).toHaveTextContent('P2 · Südhalle'); expect(note).toHaveTextContent('Südstraße 2'); expect(note.textContent).not.toContain(project.deliveryAddress);
      expect(screen.getByLabelText('Belegübernahme bestätigen')).not.toBeChecked(); fireEvent.change(select, { target: { value: '' } }); expect(screen.queryByRole('note', { name: 'Gewähltes Projekt' })).not.toBeInTheDocument(); expect(select).not.toHaveAttribute('aria-describedby'); expect(api.createOrder).not.toHaveBeenCalled();
    });
    it('keeps the selected project readable after a failed import and preserves the exact payload', async () => {
      const { select, close, refreshed } = await prepare(); api.createOrder.mockRejectedValueOnce(new Error('offline')); fireEvent.change(select, { target: { value: 'p1' } }); check();
      fireEvent.click(screen.getByRole('button', { name: 'Bestellung zur Freigabe übernehmen' })); await screen.findByText(/Übernahme nicht bestätigt/);
      expect(select).toBeDisabled(); const note = screen.getByRole('note', { name: 'Gewähltes Projekt' }); expect(note.textContent).toContain(project.name); expect(note.textContent).toContain(project.deliveryAddress);
      expect(api.createOrder).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'p1', deliveryAddress: project.deliveryAddress, lines: [{ inventoryItemId: 'i1', quantity: 10, unitPrice: 20 }] }));
      fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).not.toHaveBeenCalled(); expect(window.confirm).toHaveBeenCalledTimes(1); expect(refreshed).not.toHaveBeenCalled(); expect(api.createOrder).toHaveBeenCalledTimes(1); expect(window.sessionStorage.length).toBe(0);
    });
    it('keeps the exact project visible during import and removes the selection block after success', async () => {
      let finish!: () => void; api.createOrder.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({} as never); }));
      const { select, refreshed } = await prepare(); fireEvent.change(select, { target: { value: 'p1' } }); check(); fireEvent.click(screen.getByRole('button', { name: 'Bestellung zur Freigabe übernehmen' }));
      expect(select).toBeDisabled(); expect(screen.getByRole('note', { name: 'Gewähltes Projekt' }).textContent).toContain(project.name); await act(async () => finish());
      await screen.findByText(/Bestellung zur Freigabe angelegt/); expect(screen.queryByRole('note', { name: 'Gewähltes Projekt' })).not.toBeInTheDocument(); expect(refreshed).toHaveBeenCalledTimes(1); expect(api.createOrder).toHaveBeenCalledTimes(1);
    });
    it('does not carry the selected project block into a different document', async () => {
      const { select, rendered } = await prepare(); fireEvent.change(select, { target: { value: 'p1' } }); api.getOrderDocumentReview.mockResolvedValue({ ...fixture(), itemId: 'doc2' }); rendered.rerender(view('doc2'));
      await screen.findByLabelText('Belegübernahme bestätigen'); expect(screen.queryByRole('note', { name: 'Gewähltes Projekt' })).not.toBeInTheDocument(); expect(screen.queryByText(project.name)).not.toBeInTheDocument(); expect(screen.getByLabelText('Belegübernahme bestätigen')).not.toBeChecked();
    });
    it('does not invent a project readout or load writable company data in read-only review', async () => {
      const result = fixture(); result.extraction.kind = 'PURCHASE_ORDER'; result.proposal = null; setup(result, false); await screen.findByText('Schreibgeschützte Ansicht – keine Übernahme.');
      expect(screen.queryByRole('note', { name: 'Gewähltes Projekt' })).not.toBeInTheDocument(); expect(screen.queryByRole('combobox')).not.toBeInTheDocument(); expect(api.getOrderOptions).not.toHaveBeenCalled(); expect(api.createOrder).not.toHaveBeenCalled();
    });
  });

  describe('retained review after an unconfirmed import', () => {
    const purchaseOrder = () => { const data = fixture(); data.extraction.kind = 'PURCHASE_ORDER'; data.proposal = null; return data; };
    const failImport = async (kind: 'order' | 'confirmation', close = jest.fn()) => {
      api.getOrderDocumentReview.mockResolvedValue(kind === 'order' ? purchaseOrder() : fixture());
      const write = kind === 'order' ? api.createOrder : api.importSupplierConfirmation;
      write.mockRejectedValueOnce(new Error('private_failure_detail'));
      const refreshed = jest.fn().mockResolvedValue(undefined), rendered = render(view('doc1', refreshed, close));
      await screen.findByLabelText('Belegübernahme bestätigen');
      if (kind === 'order') fireEvent.change(screen.getByLabelText('Zuordnung der importierten Bestellung'), { target: { value: 'p1' } });
      check(); fireEvent.click(screen.getByRole('button', { name: kind === 'order' ? 'Bestellung zur Freigabe übernehmen' : 'Lieferanten-AB übernehmen' }));
      await screen.findByText(/Übernahme nicht bestätigt/);
      return { write, refreshed, rendered };
    };

    for (const kind of ['order', 'confirmation'] as const) {
      it.each(['footer', 'header', 'escape'])(`protects failed ${kind} review through %s`, async path => {
        const close = jest.fn(), { write, refreshed } = await failImport(kind, close);
        const confirmation = screen.getByLabelText('Belegübernahme bestätigen');
        expect(confirmation).toBeChecked(); expect(confirmation).toBeDisabled(); expect(confirmation).toHaveAttribute('data-autosave-ignore');
        expect(screen.getByText(/nicht automatisch zwischengespeichert/)).toBeInTheDocument();
        const requestClose = () => path === 'escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }) : fireEvent.click(screen.getByRole('button', { name: path === 'header' ? 'Dialog schließen' : 'Schließen', exact: true }));
        requestClose(); expect(window.confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled();
        expect(confirmation).toBeChecked();
        if (kind === 'order') expect(screen.getByLabelText('Zuordnung der importierten Bestellung')).toHaveValue('p1');
        expect(screen.queryByRole('button', { name: /^(Bestellung zur Freigabe übernehmen|Lieferanten-AB übernehmen|Erneut prüfen)$/ })).not.toBeInTheDocument();
        expect(screen.queryByText(/private_failure_detail/)).not.toBeInTheDocument(); expect(window.sessionStorage.length).toBe(0);
        expect(write).toHaveBeenCalledTimes(1); expect(refreshed).not.toHaveBeenCalled();
        jest.mocked(window.confirm).mockReturnValue(true); requestClose(); expect(close).toHaveBeenCalledTimes(1); expect(write).toHaveBeenCalledTimes(1);
      });
    }

    it('rejects late project events after an import failure', async () => {
      const { write } = await failImport('order'); const project = screen.getByLabelText('Zuordnung der importierten Bestellung');
      expect(project).toBeDisabled(); expect(project).toHaveValue('p1');
      fireEvent.change(project, { target: { value: '' } });
      expect(project).toHaveValue('p1'); expect(screen.getByLabelText('Belegübernahme bestätigen')).toBeChecked();
      expect(write).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'p1', deliveryAddress: 'Baustelle 1',
        sourceDocument: { itemId: 'doc1', expectedSha256: 'a'.repeat(64), expectedExtractionHash: 'b'.repeat(64), confirmation: 'IMPORT_PURCHASE_ORDER_DOCUMENT' },
        lines: [{ inventoryItemId: 'i1', quantity: 10, unitPrice: 20 }] }));
      expect(write).toHaveBeenCalledTimes(1); expect(window.sessionStorage.length).toBe(0);
    });

    it('clears failed project and review choices when another document is opened', async () => {
      const { rendered } = await failImport('order'); api.getOrderDocumentReview.mockResolvedValue({ ...purchaseOrder(), itemId: 'doc2' });
      const close = jest.fn(); rendered.rerender(view('doc2', jest.fn(), close));
      await screen.findByLabelText('Belegübernahme bestätigen'); expect(screen.getByLabelText('Belegübernahme bestätigen')).not.toBeChecked();
      expect(screen.getByLabelText('Zuordnung der importierten Bestellung')).toHaveValue(''); expect(screen.queryByText(/Übernahme nicht bestätigt/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled();
      expect(api.createOrder).toHaveBeenCalledTimes(1); expect(api.getOrderDocumentReview).toHaveBeenCalledTimes(2);
    });

    it.each(['order', 'confirmation'] as const)('does not guard a confirmed %s import after a failed overview refresh', async kind => {
      api.getOrderDocumentReview.mockResolvedValue(kind === 'order' ? purchaseOrder() : fixture());
      const close = jest.fn(), refreshed = jest.fn().mockRejectedValue(new Error('refresh failed')); render(view('doc1', refreshed, close));
      await screen.findByLabelText('Belegübernahme bestätigen');
      if (kind === 'order') fireEvent.change(screen.getByLabelText('Zuordnung der importierten Bestellung'), { target: { value: 'p1' } });
      check(); fireEvent.click(screen.getByRole('button', { name: kind === 'order' ? 'Bestellung zur Freigabe übernehmen' : 'Lieferanten-AB übernehmen' }));
      await screen.findByText(/Übernahme gespeichert, Übersicht nicht aktualisiert/);
      expect(screen.queryByLabelText('Belegübernahme bestätigen')).not.toBeInTheDocument(); expect(screen.queryByText(/nicht automatisch zwischengespeichert/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled();
      expect(refreshed).toHaveBeenCalledTimes(1); expect(kind === 'order' ? api.createOrder : api.importSupplierConfirmation).toHaveBeenCalledTimes(1);
    });

    it.each(['order', 'confirmation'] as const)('closes a clean %s review without a discard warning', async kind => {
      api.getOrderDocumentReview.mockResolvedValue(kind === 'order' ? purchaseOrder() : fixture()); const close = jest.fn(); render(view('doc1', jest.fn(), close));
      await screen.findByLabelText('Belegübernahme bestätigen'); fireEvent.click(screen.getByRole('button', { name: 'Dialog schließen' }));
      expect(close).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled(); expect(api.createOrder).not.toHaveBeenCalled(); expect(api.importSupplierConfirmation).not.toHaveBeenCalled();
    });
  });
});
