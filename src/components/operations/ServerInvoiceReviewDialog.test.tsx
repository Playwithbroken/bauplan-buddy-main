import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createHash } from 'node:crypto';
import ServerInvoiceReviewDialog from "@/components/operations/ServerInvoiceReviewDialog";
import { ServerProcurementView } from "@/components/operations/OperationsBoard";
jest.mock('@/components/operations/ServerDeliveryNotesPanel', () => ({ __esModule: true, default: () => null }));
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import { procurementApi, type ProcurementInvoiceReview } from "@/services/api/procurement.api";
jest.mock("@/utils/env", () => ({ getEnvVar: jest.fn() }));
jest.mock("@/services/api/procurement.api", () => ({ procurementApi: { getInvoiceReview: jest.fn(), getDirectInvoiceOptions: jest.fn(), approveSupplierInvoice: jest.fn(), getOverview: jest.fn(),
  changeDirectInvoiceProject: jest.fn(), getDocumentInboxPage: jest.fn(), getDocumentInboxEmails: jest.fn(), downloadDocumentInboxEmailOriginal: jest.fn(), downloadSupplierInvoiceOriginal: jest.fn(), recordPriceClarification: jest.fn() } }));
const review: ProcurementInvoiceReview = {
  invoiceId: "i1", invoiceNumber: "RE-1", invoiceVersion: 3, invoiceStatus: "PENDING_REVIEW", savedMatchStatus: "MATCHED", currentMatchStatus: "BLOCKED",
  invoiceCurrency: "EUR", invoiceNetAmount: "312", orderId: "o1", orderNumber: "BE-1", orderVersion: 7, orderCurrency: "EUR", checkedAt: "2026-09-03T10:00:00.000Z", priceTolerancePercent: 2, warnings: [],
  financialConsistency: { lineNetAmount: 312, ancillaryNetAmount: 0, allocatedNetAmount: 312, invoiceNetAmount: 312, totalsMatch: true },
  lines: [{ id: "l1", purchaseOrderLineId: "ol1", description: "Träger", unit: "m", orderedQuantity: 10, receivedQuantity: 6, otherInvoicedQuantity: 4, availableQuantity: 2, invoiceQuantity: 3, orderUnitPrice: 100, invoiceUnitPrice: 104, priceDeviationPercent: 4, exceedsReceivedQuantity: true, priceOutsideTolerance: true, currentMatchStatus: "BLOCKED" }],
};
const view = (invoiceId = 'i1', onClose = jest.fn()) => <DialogManagerProvider><ServerInvoiceReviewDialog invoiceId={invoiceId} onClose={onClose} /></DialogManagerProvider>;
const setup = () => render(view());
describe("ServerInvoiceReviewDialog", () => {
  it('saves a corrected project separately and requires fresh confirmation to approve the new invoice version', async () => {
    const old = { id: 'p1', number: 'BV-1', name: 'Werkstatt' };
    const next = { id: 'p2', number: 'BV-2', name: 'Montage' };
    const originalSha256 = 'a'.repeat(64);
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({
      ...review, directProject: old, directAssignmentReason: 'Vor-Ort-Arbeiten', originalSha256, lines: [],
    });
    jest.mocked(procurementApi.getDirectInvoiceOptions).mockResolvedValue({ projects: [old, next], suppliers: [] });
    jest.mocked(procurementApi.changeDirectInvoiceProject).mockResolvedValue({
      invoiceId: 'i1', invoiceVersion: 4, invoiceStatus: 'PENDING_REVIEW', directProject: next, directAssignmentReason: 'Einsatzort bestätigt',
    });
    const approve = jest.fn().mockResolvedValue(undefined);
    const changed = jest.fn().mockResolvedValue(undefined);
    render(<DialogManagerProvider><ServerInvoiceReviewDialog invoiceId="i1" onClose={jest.fn()}
      onApproveDirect={approve} onDirectProjectChanged={changed} /></DialogManagerProvider>);
    fireEvent.click(await screen.findByRole('checkbox', { name: /Originalbeleg.*Nettobetrag geprüft/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Bauvorhaben ändern' }));
    expect(screen.queryByRole('button', { name: 'Rechnung freigeben' })).not.toBeInTheDocument();
    await screen.findByRole('option', { name: 'BV-2 · Montage' });
    fireEvent.change(screen.getByRole('combobox', { name: 'Neues Bauvorhaben' }), { target: { value: 'p2' } });
    expect(screen.getByRole('button', { name: 'Zuordnung speichern' })).toBeDisabled();
    fireEvent.change(screen.getByRole('textbox', { name: 'Grund für die Korrektur' }), { target: { value: 'Einsatzort bestätigt' } });
    fireEvent.click(screen.getByRole('button', { name: 'Zuordnung speichern' }));
    await screen.findByText('Die Zuordnung wurde gespeichert. Die Rechnung ist weiterhin in Prüfung.');
    expect(procurementApi.changeDirectInvoiceProject).toHaveBeenCalledWith('i1', {
      expectedVersion: 3, previousProjectId: 'p1', projectId: 'p2', originalSha256, reason: 'Einsatzort bestätigt',
    });
    expect(changed).toHaveBeenCalledTimes(1);
    expect(approve).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Rechnung freigeben' })).toBeDisabled();
    fireEvent.click(screen.getByRole('checkbox', { name: /Originalbeleg.*Nettobetrag geprüft/ }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Rechnung freigeben' })); });
    expect(approve).toHaveBeenCalledWith(4, { projectId: 'p2', netAmount: '312', originalSha256 });
  });

  it('keeps the complete accessible read-only instructions below a compact comparison header', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue(review); setup(); await screen.findByText('Rechnungsabgleich · RE-1'); const dialog = screen.getByRole('dialog');
    const instructions = 'Nur lesende Prüfung von Bestellung, Wareneingang und Rechnung. Keine Freigabe, Zahlung oder Änderung des gespeicherten Prüfstatus.';
    expect(dialog.querySelector('[data-dialog-body]')).toContainElement(screen.getByText(instructions)); expect(dialog).toHaveAccessibleDescription(instructions);
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByText('Nur lesender Abgleich.')); expect(screen.getAllByText(instructions)).toHaveLength(1); expect(procurementApi.getInvoiceReview).toHaveBeenCalledTimes(1);
  });
  it('renders the same central inbox alone on the document route without duplicate purchasing actions', async () => {
    jest.mocked(procurementApi.getDocumentInboxPage).mockResolvedValue({ items: [], page: { total: 0, limit: 50, hasMore: false, nextCursor: null } }); jest.mocked(procurementApi.getDocumentInboxEmails).mockResolvedValue([]);
    render(<DialogManagerProvider><ServerProcurementView view="documents" runtimeMode="server-readonly" currentUserRole="Team" onOverviewChange={jest.fn()} overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] }} /></DialogManagerProvider>);
    await screen.findByText('Noch keine Dokumente eingegangen.');
    expect(screen.getByText('Zentraler Dokumenteneingang')).toBeInTheDocument();
    for (const text of ['Bestellungen gesamt', 'Gebuchte Wareneingänge', 'Zentrale Bestellung anlegen', 'Serverbestand neu laden', 'Eingang aktualisieren']) expect(screen.queryByText(text)).not.toBeInTheDocument();
  });
  it('does not show old or empty inbox data after a failed refresh and recovers explicitly', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      jest.mocked(procurementApi.getDocumentInboxPage).mockResolvedValue({ items: [], page: { total: 0, limit: 50, hasMore: false, nextCursor: null } }); jest.mocked(procurementApi.getDocumentInboxEmails).mockRejectedValueOnce(new Error('offline'));
      render(<DialogManagerProvider><ServerProcurementView runtimeMode="server-readonly" currentUserRole="Team" onOverviewChange={jest.fn()} overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] }} /></DialogManagerProvider>);
      await screen.findByRole('alert'); expect(screen.queryByText('Noch keine Dokumente eingegangen.')).not.toBeInTheDocument();
      expect(screen.queryByText('Noch keine E-Mails automatisch eingelesen.')).not.toBeInTheDocument();
      jest.mocked(procurementApi.getDocumentInboxEmails).mockResolvedValue([]); fireEvent.click(screen.getByRole('button', { name: 'Eingang aktualisieren' }));
      await screen.findByText('Noch keine Dokumente eingegangen.'); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally { warn.mockRestore(); }
  });
  it('reports document inspection as busy so page refresh cannot discard its draft', async () => {
    jest.mocked(procurementApi.getDocumentInboxPage).mockResolvedValue({ items: [], page: { total: 0, limit: 50, hasMore: false, nextCursor: null } }); jest.mocked(procurementApi.getDocumentInboxEmails).mockResolvedValue([]);
    const busy = jest.fn();
    render(<DialogManagerProvider><ServerProcurementView view="documents" onInteractionChange={busy} runtimeMode="server-readonly" currentUserRole="Team" onOverviewChange={jest.fn()} overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] }} /></DialogManagerProvider>);
    expect(busy).toHaveBeenCalledWith(true); await waitFor(() => expect(busy).toHaveBeenLastCalledWith(false));
  });
  it("shows separate adjustments and the effective comparison price", async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, invoiceNetAmount: '297', financialConsistency: { ...review.financialConsistency!, lineNetAmount: 297, invoiceNetAmount: 297, allocatedNetAmount: 297 }, lines: [{ ...review.lines[0],
      effectiveUnitPrice: 99, allowanceNetAmount: 3, chargeNetAmount: 0, netAmount: 297,
      adjustments: [{ kind: 'ALLOWANCE', amount: 3, reason: 'Mengenrabatt' }],
    }] });
    setup();
    expect(await screen.findByText(/Effektiver Vergleichspreis:/)).toHaveTextContent('99');
    fireEvent.click(screen.getByText('Rabatte und Zuschläge (1)')); expect(screen.getByText(/Mengenrabatt/)).toBeInTheDocument();
    expect(screen.getByText(/Positionsrabatte:/)).toHaveTextContent('3');
  });
  it('shows a historical price change and its source without changing the order comparison', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review,
      priceHistory: { lookbackDays: 56, unavailable: false }, lines: [{ ...review.lines[0], recentPrice: {
        state: 'compared', invoiceNumber: 'RE-ALT-27', invoiceDate: '2026-08-03', previousUnitNet: '80.0000', currentUnitNet: '104.0000',
        previousQuantity: '5', quantityDiffers: true, direction: 'increased', changePercent: 30,
      } }],
    });
    setup();
    await screen.findByRole('heading', { name: 'Preisverlauf beim selben Lieferanten' });
    expect(screen.getByText('Teurer · +30 %').parentElement).toHaveTextContent('80,00 € → 104,00 € netto je m');
    expect(screen.getByText(/Vergleichsbeleg RE-ALT-27/)).toHaveTextContent('3.8.2026 · Zeitraum 56 Tage');
    expect(screen.getByText(/Mengenstaffel prüfen/)).toHaveTextContent('5 → 3 m');
    expect(screen.getByText(/Preisabweichung:/)).toHaveTextContent('4 %');
  });
  it('displays the net impact for the billed quantity and marks a partial price comparison', async () => {
    const [line] = review.lines;
    const earlier = { state: 'compared', invoiceNumber: 'RE-ALT-27', invoiceDate: '2026-08-03', previousUnitNet: '80.0000',
      currentUnitNet: '104.0000', previousQuantity: '5', quantityDiffers: true, direction: 'increased', changePercent: 30, netImpact: '72.00' } as const;
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review,
      priceHistory: { lookbackDays: 56, unavailable: false, impact: { comparedPositions: 2, extraNet: '72.00', savingsNet: '20.00' } },
      lines: [{ ...line, recentPrice: earlier },
        { ...line, id: 'l2', description: 'Profil', invoiceQuantity: 2, invoiceUnitPrice: 50, recentPrice: { ...earlier,
          previousUnitNet: '60.0000', currentUnitNet: '50.0000', direction: 'decreased', changePercent: -16.6667, netImpact: '-20.00' } },
        { ...line, id: 'l3', description: 'Winkel' }],
    });
    setup();
    const summary = await screen.findByRole('region', { name: 'Änderungen zu früheren Einkaufspreisen' });
    expect(within(summary).getByText('Rechnerische Mehrkosten netto').parentElement).toHaveTextContent('72,00 €');
    expect(within(summary).getByText('Rechnerische Ersparnis netto').parentElement).toHaveTextContent('20,00 €');
    expect(summary).toHaveTextContent('Vergleichspreis für 2 von 3 Positionen');
    const first = screen.getByRole('region', { name: 'Position 1: Träger' });
    expect(within(first).getByText(/Bei 3 m rechnerisch/)).toHaveTextContent('72,00 € mehr netto');
    expect(screen.getByRole('region', { name: 'Position 2: Profil' })).toHaveTextContent('Bei 2 m rechnerisch 20,00 € weniger netto');
    expect(screen.getByRole('region', { name: 'Position 3: Winkel' })).not.toHaveTextContent(/rechnerisch.*netto/);
  });
  it('records an open position clarification and shows the saved result after closing and reopening the review', async () => {
    const line = review.lines[0];
    const start = { ...review, priceClarificationsAvailable: true };
    const open = { id: 'note-1', lineId: line.id, status: 'OPEN', note: 'Staffelpreis erfragen', actorName: 'Mara Beispiel', updatedAt: '2026-09-04T10:00:00Z' } as const;
    const closed = { ...open, id: 'note-2', status: 'RESOLVED', note: 'Staffel bestätigt' } as const;
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValueOnce(start).mockResolvedValueOnce({ ...start, lines: [{ ...line, priceClarification: open }] });
    jest.mocked(procurementApi.recordPriceClarification).mockResolvedValueOnce(open).mockResolvedValueOnce(closed);
    const writable = () => render(<DialogManagerProvider><ServerInvoiceReviewDialog invoiceId="i1" onClose={jest.fn()} allowPriceClarification /></DialogManagerProvider>);
    const initial = writable();
    fireEvent.click(await screen.findByRole('button', { name: 'Preis zur Klärung markieren' }));
    const field = screen.getByRole('textbox', { name: 'Was soll geklärt werden?' });
    expect(screen.getByRole('button', { name: 'Vermerk speichern' })).toBeDisabled();
    fireEvent.change(field, { target: { value: 'Staffelpreis erfragen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vermerk speichern' }));
    await screen.findByText('Offene Preisklärungen · 1');
    expect(procurementApi.recordPriceClarification).toHaveBeenNthCalledWith(1, 'i1', 'l1', { expectedVersion: 3, expectedClarificationId: null, status: 'OPEN', note: open.note });
    expect(procurementApi.approveSupplierInvoice).not.toHaveBeenCalled();
    initial.unmount();
    writable();
    expect(await screen.findByText('Staffelpreis erfragen')).toBeInTheDocument();
    expect(screen.getByText(/Mara Beispiel/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Klärung abschließen' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Wie wurde der Preis geklärt?' }), { target: { value: closed.note } });
    fireEvent.click(screen.getByRole('button', { name: 'Vermerk speichern' }));
    await screen.findByText('Preisklärung abgeschlossen');
    expect(screen.getByText('Staffel bestätigt')).toBeInTheDocument();
    expect(screen.queryByText('Offene Preisklärungen · 1')).not.toBeInTheDocument();
    expect(procurementApi.recordPriceClarification).toHaveBeenNthCalledWith(2, 'i1', 'l1', { expectedVersion: 3, expectedClarificationId: 'note-1', status: 'RESOLVED', note: closed.note });
  });
  it('keeps unsaved text after a parallel clarification and prevents overwriting the newer note', async () => {
    const line = review.lines[0];
    const open = { id: 'foreign-note', lineId: line.id, status: 'OPEN', note: 'Parallel erfasst', actorName: 'Projektleitung', updatedAt: '2026-09-04T10:00:00Z' } as const;
    const start = { ...review, priceClarificationsAvailable: true };
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValueOnce(start).mockResolvedValueOnce({ ...start, lines: [{ ...line, priceClarification: open }] });
    jest.mocked(procurementApi.recordPriceClarification).mockRejectedValue({ statusCode: 409 });
    render(<DialogManagerProvider><ServerInvoiceReviewDialog invoiceId="i1" onClose={jest.fn()} allowPriceClarification /></DialogManagerProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Preis zur Klärung markieren' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Was soll geklärt werden?' }), { target: { value: 'Mein angefangener Vermerk' } });
    fireEvent.click(screen.getByRole('button', { name: 'Vermerk speichern' }));
    await screen.findByText(/Vermerk konnte nicht bestätigt werden/);
    fireEvent.click(screen.getByRole('button', { name: 'Vergleich neu laden' }));
    await screen.findByText('Parallel erfasst');
    expect(screen.getByRole('textbox', { name: 'Was soll geklärt werden?' })).toHaveValue('Mein angefangener Vermerk');
    expect(screen.getByRole('button', { name: 'Vermerk speichern' })).toBeDisabled();
    expect(procurementApi.recordPriceClarification).toHaveBeenCalledTimes(1);
  });
  it('only previews matching original bytes and returns to the current review', async () => {
    const bytes = Buffer.from('synthetic image');
    const imageBlob = (content: Buffer) => Object.assign(new Blob([Uint8Array.from(content)], { type: 'image/png' }), {
      arrayBuffer: async () => Uint8Array.from(content).buffer,
    });
    const createUrl = URL.createObjectURL, revokeUrl = URL.revokeObjectURL;
    URL.createObjectURL = jest.fn(() => 'blob:verified'); URL.revokeObjectURL = jest.fn();
    try {
      jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review,
        priceHistory: { lookbackDays: 56, unavailable: false }, lines: [{ ...review.lines[0], recentPrice: {
          state: 'compared', invoiceNumber: 'RE-ALT-27', invoiceDate: '2026-08-03', previousUnitNet: '80.0000', currentUnitNet: '104.0000',
          previousQuantity: '3', quantityDiffers: false, direction: 'increased', changePercent: 30,
          original: { invoiceId: 'earlier-invoice', fileName: 'alt.png', mimeType: 'image/png', byteSize: bytes.length,
            sha256: createHash('sha256').update(bytes).digest('hex') },
        } }],
      });
      jest.mocked(procurementApi.downloadSupplierInvoiceOriginal)
        .mockResolvedValueOnce(imageBlob(Buffer.from('different image'))).mockResolvedValueOnce(imageBlob(bytes));
      setup();
      expect(procurementApi.downloadSupplierInvoiceOriginal).not.toHaveBeenCalled();
      fireEvent.click(await screen.findByRole('button', { name: 'Vergleichsbeleg öffnen' }));
      const original = within(await screen.findByRole('dialog', { name: 'Vergleichsbeleg · RE-ALT-27' }));
      expect(await original.findByRole('alert')).toHaveTextContent('Datei stimmt nicht mit dem gespeicherten Original überein');
      expect(original.getByRole('button', { name: 'Originaldatei abspeichern' })).toBeDisabled();
      expect(URL.createObjectURL).not.toHaveBeenCalled();
      fireEvent.click(original.getByRole('button', { name: 'Neu laden' }));
      await original.findByRole('img', { name: 'Originalbeleg alt.png' });
      expect(procurementApi.downloadSupplierInvoiceOriginal).toHaveBeenLastCalledWith('earlier-invoice');
      fireEvent.click(original.getByRole('button', { name: 'Zurück zum Abgleich' }));
      expect(screen.getByRole('dialog', { name: 'Rechnungsabgleich · RE-1' })).toBeInTheDocument();
      await waitFor(() => expect(screen.getByRole('button', { name: 'Vergleichsbeleg öffnen' })).toHaveFocus());
      expect(procurementApi.getInvoiceReview).toHaveBeenCalledTimes(1);
    } finally { URL.createObjectURL = createUrl; URL.revokeObjectURL = revokeUrl; }
  });
  it('shows price changes before approval and submits only the freshly reviewed invoice version once', async () => {
    let finishReview!: (value: ProcurementInvoiceReview) => void;
    let finishApproval!: () => void;
    jest.mocked(procurementApi.getInvoiceReview).mockImplementationOnce(() => new Promise(resolve => { finishReview = resolve; }));
    jest.mocked(procurementApi.approveSupplierInvoice).mockImplementationOnce(() => new Promise(resolve => {
      finishApproval = () => resolve({ id: 'i1', status: 'APPROVED' } as never);
    }));
    const refreshed = { purchaseOrders: [], supplierInvoices: [], goodsReceipts: [] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    render(<DialogManagerProvider><ServerProcurementView runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={changed}
      overview={{ ...refreshed, supplierInvoices: [{ id: 'i1', version: 2, invoiceNumber: 'RE-1', dueDate: '2026-09-10', status: 'PENDING_REVIEW',
        matchStatus: 'BLOCKED', netAmount: '312', originalDocument: { id: 'original-1', fileName: 'rechnung.pdf', sha256: 'a'.repeat(64) } } as never] }} /></DialogManagerProvider>);
    expect(screen.queryByRole('button', { name: 'Rechnung freigeben' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rechnung prüfen' }));
    expect(screen.getByRole('button', { name: 'Rechnung freigeben' })).toBeDisabled();
    await waitFor(() => expect(procurementApi.getInvoiceReview).toHaveBeenCalledWith('i1'));
    await act(async () => finishReview({ ...review, currentMatchStatus: 'MATCHED', priceHistory: { lookbackDays: 56, unavailable: false },
      lines: [{ ...review.lines[0], receivedQuantity: 10, availableQuantity: 6, orderUnitPrice: 104, priceDeviationPercent: 0,
        exceedsReceivedQuantity: false, priceOutsideTolerance: false, currentMatchStatus: 'MATCHED', recentPrice: {
        state: 'compared', invoiceNumber: 'ER-ALT', invoiceDate: '2026-08-03', previousUnitNet: '100.0000', currentUnitNet: '104.0000',
        previousQuantity: '3', quantityDiffers: false, direction: 'increased', changePercent: 4,
      } }],
    }));
    expect(screen.getByRole('region', { name: 'Änderungen zu früheren Einkaufspreisen' })).toHaveTextContent('1 teurer');
    expect(procurementApi.approveSupplierInvoice).not.toHaveBeenCalled();
    const approveButton = screen.getByRole('button', { name: 'Rechnung freigeben' });
    expect(approveButton).toBeEnabled();
    fireEvent.click(approveButton);
    fireEvent.click(approveButton);
    await waitFor(() => expect(procurementApi.approveSupplierInvoice).toHaveBeenCalledWith('i1', 3));
    expect(procurementApi.approveSupplierInvoice).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled();
    await act(async () => finishApproval());
    expect(changed).toHaveBeenCalledWith(refreshed);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
  it.each([false, true])('preserves order-price override rules in the approval dialog (Admin: %s)', async allowOrderPriceOverride => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, currentMatchStatus: 'REVIEW_REQUIRED',
      lines: [{ ...review.lines[0], receivedQuantity: 10, availableQuantity: 6, exceedsReceivedQuantity: false, currentMatchStatus: 'REVIEW_REQUIRED' }],
    });
    const approve = jest.fn().mockResolvedValue(undefined);
    render(<DialogManagerProvider><ServerInvoiceReviewDialog invoiceId="i1" onClose={jest.fn()} onApproveOrdered={approve}
      allowOrderPriceOverride={allowOrderPriceOverride} /></DialogManagerProvider>);
    await screen.findByText(allowOrderPriceOverride ? /erfordert eine Sonderfreigabe/ : /kann nur ein Admin freigeben/);
    const approval = screen.getByRole('button', { name: 'Rechnung freigeben' });
    if (allowOrderPriceOverride) expect(approval).toBeEnabled();
    else expect(approval).toBeDisabled();
    expect(approve).not.toHaveBeenCalled();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(procurementApi.getDocumentInboxPage).mockImplementation(() => new Promise(() => undefined));
    jest.mocked(procurementApi.getDocumentInboxEmails).mockImplementation(() => new Promise(() => undefined));
  });
  it("separates stored status from current comparison and explains both quantity and price issues", async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue(review); setup();
    await screen.findByText("Gespeicherter Prüfstatus:", { exact: false });
    expect(screen.getByText(/Gespeicherter Prüfstatus:/)).toHaveTextContent("Passend");
    expect(screen.getByText(/Aktueller Vergleich:/)).toHaveTextContent("Gesperrt");
    expect(screen.getByText("Andere Rechnungen", { exact: true })).toBeInTheDocument();
    expect(screen.getByText(/Rechnungsmenge überschreitet/)).toBeInTheDocument(); expect(screen.getByText(/Rechnungspreis liegt außerhalb/)).toBeInTheDocument();
    const line = screen.getByRole('region', { name: 'Position 1: Träger' });
    expect(within(line).getByText('Bestellpreis').parentElement).toHaveTextContent('100,00 €');
    expect(within(line).getByText('Rechnungspreis').parentElement).toHaveTextContent('104,00 €');
    expect(screen.queryByRole("button", { name: "Rechnung freigeben" })).not.toBeInTheDocument();
  });
  it("does not show a percentage for a zero order price", async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, lines: [{ ...review.lines[0], orderUnitPrice: 0, priceDeviationPercent: null }] }); setup();
    await screen.findByText(/Bestellpreis ist null/); expect(screen.getByText(/Preisabweichung:/)).toHaveTextContent("Nicht als Prozentwert berechenbar");
  });
  it.each(["CURRENCY_MISMATCH", "DUPLICATE_INVOICE_POSITION"] as const)("shows manual review warning for %s", async (warning) => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, currentMatchStatus: null, warnings: [warning] }); setup();
    await screen.findByRole("alert"); expect(screen.getByText(/Aktueller Vergleich:/)).toHaveTextContent("Kein belastbares Gesamtergebnis");
  });
  it("retries a read failure without displaying an invented comparison", async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(review); setup();
    await screen.findByRole("alert"); expect(screen.queryByText(/Aktueller Vergleich:/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Vergleich neu laden" })); await screen.findByText(/Aktueller Vergleich:/);
    expect(procurementApi.getInvoiceReview).toHaveBeenCalledTimes(2);
  });
  it("ignores a late result for a previously selected invoice", async () => {
    let finish!: (value: ProcurementInvoiceReview) => void;
    jest.mocked(procurementApi.getInvoiceReview).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; })).mockResolvedValueOnce({ ...review, invoiceId: "i2", invoiceNumber: "RE-2" });
    const view = setup(); await waitFor(() => expect(procurementApi.getInvoiceReview).toHaveBeenCalledTimes(1));
    view.rerender(<DialogManagerProvider><ServerInvoiceReviewDialog invoiceId="i2" onClose={jest.fn()} /></DialogManagerProvider>);
    await screen.findByText("Rechnungsabgleich · RE-2"); await act(async () => { finish(review); });
    expect(screen.queryByText("Rechnungsabgleich · RE-1")).not.toBeInTheDocument();
  });
  it("lets Team inspect an invoice in the read-only pilot without approval controls", async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue(review);
    render(<DialogManagerProvider><ServerProcurementView runtimeMode="server-readonly" currentUserRole="Team" onOverviewChange={jest.fn()} overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [{ id: "i1", invoiceNumber: "RE-1", dueDate: "2026-09-10", status: "PENDING_REVIEW", matchStatus: "MATCHED", netAmount: "312" } as never] }} /></DialogManagerProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Abgleich ansehen" })); await screen.findByRole("dialog");
    await screen.findByText(/Aktueller Vergleich:/); expect(procurementApi.getInvoiceReview).toHaveBeenCalledWith("i1");
    expect(screen.queryByRole("button", { name: "Rechnung freigeben" })).not.toBeInTheDocument();
  });
  it("shows processed and quarantined inbound emails without exposing quarantined originals", async () => {
    jest.mocked(procurementApi.getDocumentInboxPage).mockResolvedValue({ items: [], page: { total: 0, limit: 50, hasMore: false, nextCursor: null } });
    jest.mocked(procurementApi.getDocumentInboxEmails).mockResolvedValue([
      { id: "mail-ok", messageId: "<ok@example.test>", senderEmail: "rechnung@lieferant.test", subject: "Rechnung 4711", receivedAt: "2026-09-15T10:00:00.000Z", status: "PROCESSED", rawSha256: "a".repeat(64), rawByteSize: 2048, rejectionReason: null, processedAt: "2026-09-15T10:00:01.000Z", attachmentCount: 2 },
      { id: "mail-bad", messageId: "<bad@example.test>", senderEmail: "unknown@example.test", subject: "Unsicherer Anhang", receivedAt: "2026-09-15T11:00:00.000Z", status: "REJECTED", rawSha256: "b".repeat(64), rawByteSize: 1024, rejectionReason: "malware_detected", processedAt: "2026-09-15T11:00:01.000Z", attachmentCount: 1 },
    ]);
    render(<DialogManagerProvider><ServerProcurementView runtimeMode="server-readonly" currentUserRole="Team" onOverviewChange={jest.fn()} overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] }} /></DialogManagerProvider>);
    fireEvent.click(await screen.findByText('Original-E-Mails (2)', { exact: false }));
    await screen.findByText("Rechnung 4711");
    expect(screen.getByText("Unsicherer Anhang")).toBeInTheDocument();
    expect(screen.getByText("Quarantäne")).toBeInTheDocument();
    expect(screen.getByText(/malware_detected/)).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Originalmail (.eml)" })).toHaveLength(1);
  });

  it('uses the shared window, fixed footer and responsive quantity definitions, with no editable or financial actions', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue(review); setup(); await screen.findByText('Rechnungsabgleich · RE-1');
    const dialog = screen.getByRole('dialog'); expect(dialog).toHaveAttribute('data-dialog-frame');
    expect(within(dialog).getByRole('group', { name: 'Fenstersteuerung' })).toContainElement(screen.getByRole('button', { name: 'Dialog schließen' }));
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Vergleich neu laden' }));
    expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(screen.getByRole('button', { name: 'Schließen', exact: true }));
    expect(screen.getByRole('region', { name: 'Rechnungsbezug' }).querySelector('dl')).toHaveClass('dialog-sm:grid-cols-2');
    const position = screen.getByRole('region', { name: 'Position 1: Träger' });
    expect(position.querySelector('dl')).toHaveClass('dialog-sm:grid-cols-2'); expect(within(position).getByText('Verfügbar für diese Rechnung').parentElement).toHaveTextContent('2 m');
    expect(within(position).getByRole('heading', { name: 'Träger' })).toHaveClass('text-base');
    expect(within(position).getByRole('heading', { name: 'Preisabgleich · netto je Einheit' })).toHaveClass('text-sm');
    expect(dialog.querySelectorAll('input,select,textarea')).toHaveLength(0);
    for (const action of ['Rechnung freigeben', 'Als bezahlt markieren', 'Speichern']) expect(within(dialog).queryByRole('button', { name: action })).not.toBeInTheDocument();
  });

  it.each([['PENDING_REVIEW', 'In Prüfung'], ['APPROVED', 'Freigegeben'], ['PAID', 'Als bezahlt markiert'], ['REJECTED', 'Abgelehnt']] as const)('shows an understandable German invoice status for %s', async (status, text) => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, invoiceStatus: status }); setup();
    expect(await screen.findByText(`RE-1 · ${text}`)).toBeInTheDocument();
  });

  it('does not present matching quantities/prices as an overall all-clear when stored sums are inconsistent', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, currentMatchStatus: 'MATCHED', financialConsistency: { ...review.financialConsistency!, totalsMatch: false } }); setup();
    expect(await screen.findByRole('alert')).toHaveTextContent('Summen widersprüchlich');
    expect(screen.getByRole('region', { name: 'Prüfstand des Rechnungsabgleichs' })).toHaveTextContent('Prüfpunkte klären');
    expect(screen.getByText(/Aktueller Vergleich:/)).toHaveTextContent('Passend'); expect(screen.queryByText('Abgleich plausibel – keine Freigabe')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Summenprüfung' })).toHaveTextContent('Auf Bestellungen verteilt');
  });

  it.each(['absent', 'non-finite', 'unknown result'] as const)('does not invent a successful sum check for %s data', async condition => {
    const data = { ...review, currentMatchStatus: 'MATCHED' as const, financialConsistency: condition === 'absent' ? undefined : { ...review.financialConsistency! } };
    if (condition === 'non-finite') data.financialConsistency!.lineNetAmount = NaN;
    if (condition === 'unknown result') data.financialConsistency!.totalsMatch = undefined as never;
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue(data); setup(); await screen.findByText('Rechnungsabgleich · RE-1');
    const sums = screen.getByRole('region', { name: 'Summenprüfung' }); expect(sums).toHaveTextContent('Keine vollständige Summenprüfung verfügbar'); expect(sums).not.toHaveTextContent('0,00');
    expect(screen.queryByText('Abgleich plausibel – keine Freigabe')).not.toBeInTheDocument();
  });

  it('shows real zero ancillary costs and complete consistent totals without granting approval', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, currentMatchStatus: 'MATCHED' }); setup(); await screen.findByText('Rechnungsabgleich · RE-1');
    expect(screen.getByText('Abgleich plausibel – keine Freigabe')).toBeInTheDocument();
    const sums = screen.getByRole('region', { name: 'Summenprüfung' }); expect(within(sums).getByText('Nebenkosten netto').parentElement).toHaveTextContent('0,00 €');
    expect(within(sums).getByText('Positionsnetto').parentElement).toHaveTextContent('312,00 €'); expect(sums).toHaveTextContent('keine fachliche Freigabe');
  });

  it('retains fractional quantities and discloses finer unit prices instead of changing their calculation', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, lines: [{ ...review.lines[0], invoiceQuantity: 1.2345, invoiceUnitPrice: 104.1234 }] }); setup(); await screen.findByText('Rechnungsabgleich · RE-1');
    const line = screen.getByRole('region', { name: 'Position 1: Träger' }); expect(within(line).getByText('Diese Rechnung').parentElement).toHaveTextContent('1,2345 m');
    expect(within(line).getByText('Rechnungspreis').parentElement).toHaveTextContent('104,12 €');
    fireEvent.click(screen.getByText('Genauere Rechenwerte je Einheit')); expect(within(line).getByText(/Bestellung: 100 EUR · Rechnung: 104,1234 EUR/)).toBeInTheDocument();
    expect(procurementApi.getInvoiceReview).toHaveBeenCalledTimes(1);
  });

  it('does not invent adjustment totals or euros when the returned values are unavailable', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, invoiceCurrency: '', invoiceNetAmount: '', financialConsistency: undefined,
      lines: [{ ...review.lines[0], adjustments: [{ kind: 'ALLOWANCE', amount: 2 }], effectiveUnitPrice: undefined, allowanceNetAmount: undefined, chargeNetAmount: undefined, netAmount: undefined }] });
    setup(); await screen.findByText('Rechnungsabgleich · RE-1');
    expect(within(screen.getByRole('region', { name: 'Rechnungsbezug' })).getByText('Rechnungsnetto').parentElement).toHaveTextContent('Nicht verfügbar');
    expect(screen.getByText(/Effektiver Vergleichspreis:/)).toHaveTextContent('Nicht verfügbar'); expect(screen.getByText(/Positionsrabatte:/)).toHaveTextContent('Nicht verfügbar');
    const line = screen.getByRole('region', { name: 'Position 1: Träger' }); expect(within(line).getByText('Rechnungspreis').parentElement).toHaveTextContent('104,00 · Währung fehlt');
  });

  it('does not pretend that an empty position list proves a complete comparison', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, currentMatchStatus: 'MATCHED', lines: [] }); setup();
    await screen.findByText(/Keine Positionsdaten verfügbar/); expect(screen.queryByText('Abgleich plausibel – keine Freigabe')).not.toBeInTheDocument();
  });

  it('explains the common piece unit while retaining its original e-invoice code and quantity', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, lines: [{ ...review.lines[0], unit: 'C62' }] }); setup(); await screen.findByText('Rechnungsabgleich · RE-1');
    const line = screen.getByRole('region', { name: 'Position 1: Träger' }); expect(within(line).getByRole('heading', { name: 'Mengenabgleich · Stück (C62)' })).toBeInTheDocument();
    expect(within(line).getByText('Diese Rechnung').parentElement).toHaveTextContent('3 Stück (C62)');
  });

  it('does not assign the primary order currency to every position when a collective order has mixed currencies', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, orderNumber: 'BE-1, BE-2', currentMatchStatus: null, warnings: ['CURRENCY_MISMATCH'],
      lines: [{ ...review.lines[0], currentMatchStatus: null, priceDeviationPercent: null, priceOutsideTolerance: null }] }); setup();
    expect(await screen.findByRole('alert')).toHaveTextContent('nicht für jede Position');
    const line = screen.getByRole('region', { name: 'Position 1: Träger' }); expect(within(line).getByText('Bestellpreis').parentElement).toHaveTextContent('100,00 · Bestellwährung prüfen');
    expect(within(line).getByText('Bestellpreis').parentElement).not.toHaveTextContent('€'); expect(within(line).getByText('Rechnungspreis').parentElement).toHaveTextContent('104,00 €');
  });

  it('rejects a server reply for a different invoice without displaying its data', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ ...review, invoiceId: 'foreign', invoiceNumber: 'FREMD' }); setup();
    await screen.findByRole('alert'); expect(screen.queryByText(/FREMD/)).not.toBeInTheDocument(); expect(screen.queryByRole('region', { name: 'Summenprüfung' })).not.toBeInTheDocument();
  });

  it('removes previous invoice data immediately while the next invoice is still loading', async () => {
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValueOnce(review).mockImplementationOnce(() => new Promise(() => undefined));
    const rendered = setup(); await screen.findByText('Rechnungsabgleich · RE-1'); rendered.rerender(view('i2'));
    expect(screen.queryByText('Rechnungsabgleich · RE-1')).not.toBeInTheDocument(); expect(screen.queryByText('312,00 €')).not.toBeInTheDocument();
    await screen.findByText('Rechnungsabgleich wird geladen…'); expect(screen.queryByRole('region', { name: 'Rechnungsbezug' })).not.toBeInTheDocument();
  });

  it('clears a prior successful comparison while reloading and retains no stale all-clear after failure', async () => {
    let fail!: (error: Error) => void;
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValueOnce(review).mockImplementationOnce(() => new Promise((_resolve, reject) => { fail = reject; }));
    setup(); await screen.findByText('Rechnungsabgleich · RE-1'); fireEvent.click(screen.getByRole('button', { name: 'Vergleich neu laden' }));
    expect(screen.queryByText(/Aktueller Vergleich:/)).not.toBeInTheDocument(); expect(screen.getByRole('button', { name: 'Vergleich wird geladen…' })).toBeDisabled();
    await waitFor(() => expect(procurementApi.getInvoiceReview).toHaveBeenCalledTimes(2)); await act(async () => fail(new Error('provider_private_details')));
    await screen.findByRole('alert'); expect(screen.queryByText(/provider_private_details/)).not.toBeInTheDocument(); expect(screen.queryByText(/Aktueller Vergleich:/)).not.toBeInTheDocument();
  });

  it.each(['footer', 'X', 'Escape'])('allows closing a read-only load through %s without a discard prompt or late updates', async mode => {
    let finish!: (value: ProcurementInvoiceReview) => void; const close = jest.fn(), confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      jest.mocked(procurementApi.getInvoiceReview).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
      const rendered = render(view('i1', close)); await waitFor(() => expect(procurementApi.getInvoiceReview).toHaveBeenCalledTimes(1));
      if (mode === 'Escape') fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
      else fireEvent.click(screen.getByRole('button', { name: mode === 'footer' ? 'Schließen' : 'Dialog schließen', exact: true }));
      expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); rendered.unmount();
      await act(async () => finish(review)); expect(close).toHaveBeenCalledTimes(1);
    } finally { confirm.mockRestore(); }
  });
});
