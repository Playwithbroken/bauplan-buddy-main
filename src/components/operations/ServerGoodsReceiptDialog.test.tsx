import { fireEvent, render, screen, waitFor, act } from "@testing-library/react";
import ServerGoodsReceiptDialog from "@/components/operations/ServerGoodsReceiptDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import type { ProcurementOrderRecord } from "@/services/api/procurement.api";
import { procurementApi } from "@/services/api/procurement.api";
import { ServerProcurementView } from "@/components/operations/OperationsBoard";
jest.mock('@/components/operations/ServerDeliveryNotesPanel', () => ({ __esModule: true, default: ({ runtimeMode, currentUserRole }: { runtimeMode: string; currentUserRole: string }) => <p>Zentrale Lieferscheine · {currentUserRole} · {runtimeMode}</p> }));

jest.mock("@/utils/env", () => ({ getEnvVar: jest.fn() }));
jest.mock("@/services/api/procurement.api", () => ({
  procurementApi: { recordGoodsReceipt: jest.fn(), uploadSupplierInvoiceOriginal: jest.fn(), approveSupplierInvoice: jest.fn(), getInvoiceReview: jest.fn(), rejectSupplierInvoice: jest.fn(), rejectOrder: jest.fn(), cancelOrder: jest.fn(), rescheduleOrder: jest.fn(), amendOrder: jest.fn(), createFollowUpOrder: jest.fn(), recordOrderDispatch: jest.fn(), recordSupplierOrderConfirmation: jest.fn(), getOrderOptions: jest.fn(), getSupplierInvoiceHistory: jest.fn(), getOrderHistory: jest.fn(), getOverview: jest.fn(), getDocumentInboxPage: jest.fn(() => new Promise(() => undefined)), getDocumentInboxEmails: jest.fn(() => new Promise(() => undefined)) },
}));

const order: ProcurementOrderRecord = {
  id: "order-1", number: "BE-1", supplierId: "supplier-1", projectId: null,
  status: "PARTIALLY_RECEIVED", expectedDate: null, totalAmount: "100", currency: "EUR",
  version: 7, updatedAt: "2026-09-02T10:00:00.000Z",
  lines: [
    { id: "line-1", inventoryItemId: "item-1", quantity: "10", receivedQuantity: "4", unitPrice: "5", totalPrice: "50", inventoryItem: { id: "item-1", name: "Träger", unit: "m" } },
    { id: "line-2", inventoryItemId: "item-2", quantity: "5", receivedQuantity: "0", unitPrice: "10", totalPrice: "50", inventoryItem: { id: "item-2", name: "Platten", unit: "St" } },
  ],
};

const setup = (onSave = jest.fn().mockResolvedValue(undefined), close = jest.fn()) => {
  render(<DialogManagerProvider><ServerGoodsReceiptDialog order={order} onClose={close} onSave={onSave} /></DialogManagerProvider>);
  return onSave;
};

const submit = () => fireEvent.click(screen.getByRole("button", { name: "Wareneingang verbindlich buchen" }));

describe("ServerGoodsReceiptDialog", () => {
  it('protects programmatically adopted quantities and blocks every close path during booking', async () => {
    const close = jest.fn(); const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    let finish!: () => void;
    try {
      const save = setup(jest.fn(() => new Promise<void>(resolve => { finish = resolve; })), close);
      fireEvent.click(screen.getByRole('button', { name: 'Alle offenen Mengen übernehmen' }));
      fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
      expect(close).not.toHaveBeenCalled(); expect(confirm).toHaveBeenCalledTimes(1);
      submit(); confirm.mockClear();
      fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
      fireEvent.click(screen.getByRole('button', { name: 'Dialog schließen' }));
      expect(close).not.toHaveBeenCalled(); expect(confirm).not.toHaveBeenCalled();
      await act(async () => finish());
      fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
      expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled();
      submit(); expect(save).toHaveBeenCalledTimes(1);
    } finally { confirm.mockRestore(); }
  });
  it("starts with empty quantities and rejects an empty receipt", () => {
    const save = setup();
    expect(screen.getByLabelText("Liefermenge Träger")).toHaveValue("");
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("mindestens eine");
    expect(save).not.toHaveBeenCalled();
  });

  it("submits a decimal partial delivery with date, reference and captured revision", async () => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Liefermenge Träger"), { target: { value: "2,125" } });
    fireEvent.change(screen.getByLabelText("Eingangsdatum"), { target: { value: "2026-09-02" } });
    fireEvent.change(screen.getByLabelText("Lieferanten-Lieferscheinnummer"), { target: { value: " LS-25 " } });
    fireEvent.change(screen.getByLabelText("Notiz zur Lieferung"), { target: { value: "Teillieferung" } });
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith({
      expectedVersion: 7, receiptDate: "2026-09-02", supplierDeliveryNoteNumber: "LS-25", notes: "Teillieferung",
      lines: [{ purchaseOrderLineId: "line-1", quantity: 2.125 }],
    }));
  });

  it.each(["6.001", "-1", "1.0001", "NaN"])("rejects invalid quantity %s without sending a request", (value) => {
    const save = setup();
    fireEvent.change(screen.getByLabelText("Liefermenge Träger"), { target: { value } });
    submit();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it("offers explicit remaining quantities without booking immediately", () => {
    const save = setup();
    fireEvent.click(screen.getByRole("button", { name: "Alle offenen Mengen übernehmen" }));
    expect(screen.getByLabelText("Liefermenge Träger")).toHaveValue("6");
    expect(screen.getByLabelText("Liefermenge Platten")).toHaveValue("5");
    expect(save).not.toHaveBeenCalled();
  });

  it("prevents repeated submits while a request is pending", async () => {
    let finish!: () => void;
    const save = setup(jest.fn(() => new Promise<void>((resolve) => { finish = resolve; })));
    fireEvent.change(screen.getByLabelText("Liefermenge Träger"), { target: { value: "1" } });
    submit();
    fireEvent.submit((screen.getByRole("button", { name: "Wird gebucht…" }) as HTMLButtonElement).form!);
    expect(save).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
  });

  it("locks repeat booking after an unconfirmed server result", async () => {
    const save = setup(jest.fn().mockRejectedValue(new Error("connection lost")));
    fireEvent.change(screen.getByLabelText("Liefermenge Träger"), { target: { value: "1" } });
    submit();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Buchung nicht bestätigt"));
    expect(screen.getByRole("button", { name: "Wareneingang verbindlich buchen" })).toBeDisabled();
    expect(screen.getByLabelText("Liefermenge Träger")).toHaveValue("1");
    expect(save).toHaveBeenCalledTimes(1);
  });
});


describe('manual receipt window and feedback', () => {
  beforeEach(() => { jest.clearAllMocks(); window.sessionStorage.clear(); jest.spyOn(window, 'confirm').mockReturnValue(false); });
  afterEach(() => jest.restoreAllMocks());
  const quantity = () => screen.getByLabelText('Liefermenge Träger');
  const note = () => screen.getByLabelText('Notiz zur Lieferung');
  it('uses shared window controls and a fixed footer associated with the real receipt form', () => {
    setup(); const dialog = screen.getByRole('dialog'), button = screen.getByRole('button', { name: 'Wareneingang verbindlich buchen' }) as HTMLButtonElement;
    expect(dialog).toHaveAttribute('data-dialog-frame'); expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(button);
    expect(button.form).not.toBeNull(); expect(button.form).toHaveAttribute('novalidate'); expect(button.form).not.toContainElement(button);
    expect(dialog.querySelector('[data-dialog-body]')).toContainElement(button.form); expect(screen.getByRole('button', { name: 'Dialog schließen' })).toBeInTheDocument();
    expect(dialog).toHaveAccessibleDescription('Nur tatsächlich gelieferte Mengen buchen. Leere Felder bleiben offen. Grundlage ist die Serverrevision 7.');
  });
  it('focuses a visible date error instead of relying on silent browser validation', async () => {
    const save = setup(); fireEvent.change(quantity(), { target: { value: '1' } }); fireEvent.change(screen.getByLabelText('Eingangsdatum'), { target: { value: '' } }); submit();
    expect(screen.getByRole('alert')).toHaveTextContent('gültiges Eingangsdatum'); await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); expect(save).not.toHaveBeenCalled();
  });
  it('supports multiline delivery notes and preserves them in the existing trimmed payload', async () => {
    const save = setup(); expect(note().tagName).toBe('TEXTAREA'); fireEvent.change(quantity(), { target: { value: '2,125' } });
    fireEvent.change(note(), { target: { value: '  Tor 3 geprüft\nZwei Platten beschädigt\nRest folgt  ' } }); submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ expectedVersion: 7, notes: 'Tor 3 geprüft\nZwei Platten beschädigt\nRest folgt', lines: [{ purchaseOrderLineId: 'line-1', quantity: 2.125 }] })));
  });
  it('focuses invalid quantity feedback without altering the raw input', async () => {
    const save = setup(); fireEvent.change(quantity(), { target: { value: '6,001' } }); submit();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); expect(screen.getByRole('alert')).toHaveTextContent('offene Bestellmenge'); expect(quantity()).toHaveValue('6,001'); expect(save).not.toHaveBeenCalled();
  });
  it('allows correcting validation and reports the acknowledged success without a discard warning', async () => {
    const close = jest.fn(), save = setup(jest.fn().mockResolvedValue(undefined), close); submit(); await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus());
    fireEvent.change(quantity(), { target: { value: '1' } }); submit(); await screen.findByRole('status'); expect(screen.getByRole('status')).toHaveTextContent('Wareneingang gespeichert');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument(); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled(); expect(save).toHaveBeenCalledTimes(1);
  });
  it.each(['footer', 'header', 'escape'])('retains failed receipt inputs through rejected %s closure', async path => {
    const close = jest.fn(), save = setup(jest.fn().mockRejectedValue(new Error('offline')), close); fireEvent.change(quantity(), { target: { value: '1,125' } }); fireEvent.change(note(), { target: { value: 'Original geprüft\nRest offen' } }); submit();
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); const requestClose = () => path === 'escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }) : fireEvent.click(screen.getByRole('button', { name: path === 'header' ? 'Dialog schließen' : 'Schließen', exact: true }));
    requestClose(); expect(close).not.toHaveBeenCalled(); expect(window.confirm).toHaveBeenCalledTimes(1); expect(quantity()).toHaveValue('1,125'); expect(note()).toHaveValue('Original geprüft\nRest offen'); expect(quantity()).toBeDisabled();
    expect(save).toHaveBeenCalledTimes(1); expect(window.sessionStorage.length).toBe(0); jest.mocked(window.confirm).mockReturnValue(true); requestClose(); expect(close).toHaveBeenCalledTimes(1);
  });
  it('closes a clean receipt without inventing a discard warning', () => {
    const close = jest.fn(); setup(jest.fn(), close); fireEvent.click(screen.getByRole('button', { name: 'Schließen', exact: true })); expect(close).toHaveBeenCalledTimes(1); expect(window.confirm).not.toHaveBeenCalled();
  });
  it('uses a wrapping explicit adoption action without creating a receipt', () => {
    const save = setup(); const adopt = screen.getByRole('button', { name: 'Alle offenen Mengen übernehmen' }); expect(adopt).toHaveClass('whitespace-normal', 'h-auto', 'min-h-11');
    fireEvent.click(adopt); expect(quantity()).toHaveValue('6'); expect(screen.getByLabelText('Liefermenge Platten')).toHaveValue('5'); expect(save).not.toHaveBeenCalled(); expect(screen.getByText(/bucht noch nichts/)).toBeInTheDocument();
  });
  it('does not offer empty adoption or booking when nothing remains open', () => {
    render(<DialogManagerProvider><ServerGoodsReceiptDialog order={{ ...order, lines: order.lines.map(line => ({ ...line, receivedQuantity: line.quantity })) }} onClose={jest.fn()} onSave={jest.fn()} /></DialogManagerProvider>);
    expect(screen.getByRole('button', { name: 'Alle offenen Mengen übernehmen' })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Wareneingang verbindlich buchen' })).toBeDisabled();
  });
  it.each(['success', 'failure'])('ignores late %s state updates after the receipt window is unmounted', async outcome => {
    let finish!: () => void; const close = jest.fn(), save = jest.fn(() => new Promise<void>((resolve, reject) => { finish = () => outcome === 'success' ? resolve() : reject(new Error('offline')); }));
    const rendered = render(<DialogManagerProvider><ServerGoodsReceiptDialog order={order} onClose={close} onSave={save} /></DialogManagerProvider>);
    fireEvent.change(quantity(), { target: { value: '1' } }); submit(); rendered.unmount(); await act(async () => finish()); expect(save).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled();
  });
  it.each(['pending', 'failure'])('ignores late input events after receipt controls are locked: %s', async outcome => {
    let finish!: () => void; const save = jest.fn(() => new Promise<void>((resolve, reject) => { finish = () => outcome === 'failure' ? reject(new Error('offline')) : resolve(); })); setup(save);
    fireEvent.change(quantity(), { target: { value: '1,125' } }); fireEvent.change(note(), { target: { value: 'Original geprüft\nRest offen' } }); submit();
    if (outcome === 'failure') await act(async () => finish());
    fireEvent.change(quantity(), { target: { value: '6' } }); fireEvent.change(note(), { target: { value: 'Ersetzt' } });
    expect(quantity()).toHaveValue('1,125'); expect(note()).toHaveValue('Original geprüft\nRest offen'); expect(save).toHaveBeenCalledTimes(1);
    if (outcome === 'pending') await act(async () => finish());
  });
});

describe("server goods receipt integration", () => {
  beforeEach(() => jest.clearAllMocks());

  it("books a partial receipt and delivers the refreshed server snapshot", async () => {
    jest.mocked(procurementApi.recordGoodsReceipt).mockResolvedValue({ id: "receipt-1" } as never);
    const refreshed = { purchaseOrders: [], supplierInvoices: [], goodsReceipts: [] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [order], supplierInvoices: [], goodsReceipts: [] }} runtimeMode="server-write" currentUserRole="Team" onOverviewChange={changed} /></DialogManagerProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Wareneingang erfassen" }));
    fireEvent.change(screen.getByLabelText("Liefermenge Träger"), { target: { value: "2" } });
    submit();
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
    expect(procurementApi.recordGoodsReceipt).toHaveBeenCalledWith("order-1", expect.objectContaining({ expectedVersion: 7, lines: [{ purchaseOrderLineId: "line-1", quantity: 2 }] }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("does not describe an acknowledged booking as failed when only refresh fails", async () => {
    jest.mocked(procurementApi.recordGoodsReceipt).mockResolvedValue({ id: "receipt-1" } as never);
    jest.mocked(procurementApi.getOverview).mockRejectedValue(new Error("offline"));
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [order], supplierInvoices: [], goodsReceipts: [] }} runtimeMode="server-write" currentUserRole="Admin" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Wareneingang erfassen" }));
    fireEvent.change(screen.getByLabelText("Liefermenge Träger"), { target: { value: "1" } });
    submit();
    await screen.findByText(/Wareneingang gespeichert, Übersicht nicht aktualisiert/);
    expect(screen.getByRole("button", { name: "Wareneingang erfassen" })).toBeDisabled();
    expect(procurementApi.recordGoodsReceipt).toHaveBeenCalledTimes(1);
  });

  it("does not expose invoice approval to Team even for a matched invoice", () => {
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [{ id: "invoice-1", invoiceNumber: "ER-1", dueDate: "2026-09-02", status: "PENDING_REVIEW", matchStatus: "MATCHED", netAmount: "50" } as never] }} runtimeMode="server-write" currentUserRole="Team" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    expect(screen.queryByRole("button", { name: "Rechnung freigeben" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rechnung ablehnen" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Historie ansehen" })).not.toBeInTheDocument();
  });

  it("offers a fresh server-side approval check even when the saved match is blocked", () => {
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [{ id: "invoice-1", invoiceNumber: "ER-1", dueDate: "2026-09-02", status: "PENDING_REVIEW", matchStatus: "BLOCKED", netAmount: "50", version: 3, originalDocument: { id: "original-1", fileName: "rechnung.pdf", sha256: "a".repeat(64) } } as never] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    expect(screen.getByRole("button", { name: "Rechnung prüfen" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Rechnung freigeben" })).not.toBeInTheDocument();
  });

  it("blocks approval visibly when the immutable original is missing", () => {
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [{ id: "invoice-1", invoiceNumber: "ER-1", dueDate: "2026-09-02", status: "PENDING_REVIEW", matchStatus: "MATCHED", netAmount: "50", version: 3 } as never] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    expect(screen.getByText("Originalbeleg fehlt – Freigabe gesperrt")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rechnung freigeben" })).not.toBeInTheDocument();
  });

  it("lets an unfinished invoice recover by attaching its original once", async () => {
    const refreshed = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
    jest.mocked(procurementApi.uploadSupplierInvoiceOriginal).mockResolvedValue({ id: "original-1" } as never);
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [{ id: "invoice-1", invoiceNumber: "ER-1", dueDate: "2026-09-02", status: "PENDING_REVIEW", matchStatus: "MATCHED", netAmount: "50", version: 3 } as never] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={changed} /></DialogManagerProvider>);
    const file = new File(["%PDF-1.7 invoice"], "rechnung.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Originalbeleg ER-1 nachreichen"), { target: { files: [file] } });
    await waitFor(() => expect(procurementApi.uploadSupplierInvoiceOriginal).toHaveBeenCalledWith("invoice-1", file));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
  });

  it("explains a failed current quantity check without claiming an approval", async () => {
    const consoleWarn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.mocked(procurementApi.approveSupplierInvoice).mockRejectedValue({ details: { error: "invoice_blocked" } });
    jest.mocked(procurementApi.getInvoiceReview).mockResolvedValue({ invoiceId: 'invoice-1', invoiceNumber: 'ER-1', invoiceVersion: 3,
      invoiceStatus: 'PENDING_REVIEW', savedMatchStatus: 'MATCHED', currentMatchStatus: 'MATCHED', invoiceCurrency: 'EUR', invoiceNetAmount: '50',
      orderId: 'order-1', orderNumber: 'BE-1', orderVersion: 7, orderCurrency: 'EUR', checkedAt: '2026-09-02T10:00:00Z', priceTolerancePercent: 2, warnings: [],
      financialConsistency: { lineNetAmount: 50, ancillaryNetAmount: 0, allocatedNetAmount: 50, invoiceNetAmount: 50, totalsMatch: true },
      lines: [{ id: 'i-line', purchaseOrderLineId: 'line-1', description: 'Träger', unit: 'm', orderedQuantity: 10, receivedQuantity: 10,
        invoiceQuantity: 10, availableQuantity: 10, otherInvoicedQuantity: 0, orderUnitPrice: 5, invoiceUnitPrice: 5, priceDeviationPercent: 0,
        exceedsReceivedQuantity: false, priceOutsideTolerance: false, currentMatchStatus: 'MATCHED' }],
    });
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [{ id: "invoice-1", invoiceNumber: "ER-1", dueDate: "2026-09-02", status: "PENDING_REVIEW", matchStatus: "MATCHED", netAmount: "50", version: 3, originalDocument: { id: "original-1", fileName: "rechnung.pdf", sha256: "a".repeat(64) } } as never] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Rechnung prüfen" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Rechnung freigeben" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Rechnung freigeben" }));
    expect(await screen.findByText(/aktuelle Rechnungsmenge ist nicht vollständig/)).toBeInTheDocument();
    expect(procurementApi.getOverview).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Rechnung freigeben" })).not.toBeInTheDocument();
    consoleWarn.mockRestore();
  });

  it("rejects a pending invoice through the confirmed server workflow", async () => {
    jest.mocked(procurementApi.rejectSupplierInvoice).mockResolvedValue({ id: "invoice-1", status: "REJECTED" } as never);
    const refreshed = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [{ id: "invoice-1", number: "ER-1", invoiceNumber: "RE-1", dueDate: "2026-09-02", status: "PENDING_REVIEW", matchStatus: "BLOCKED", netAmount: "50", version: 3 } as never] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={changed} /></DialogManagerProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Rechnung ablehnen" }));
    fireEvent.change(screen.getByLabelText("Ablehnungsgrund"), { target: { value: "Menge falsch" } });
    fireEvent.click(screen.getByLabelText("Ablehnung bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "Rechnung verbindlich ablehnen" }));
    await waitFor(() => expect(procurementApi.rejectSupplierInvoice).toHaveBeenCalledWith("invoice-1", { expectedVersion: 3, reason: "Menge falsch", confirmation: "REJECT_SUPPLIER_INVOICE" }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
  });

  it("keeps invoice history available to project management in read-only mode", async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValue({ entries: [], nextCursor: null });
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [], goodsReceipts: [], supplierInvoices: [{ id: "invoice-1", number: "ER-1", invoiceNumber: "RE-1", dueDate: "2026-09-02", status: "REJECTED", matchStatus: "BLOCKED", netAmount: "50", version: 4 } as never] }} runtimeMode="server-readonly" currentUserRole="Projektleitung" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Historie ansehen" }));
    await screen.findByText(/Keine Einzelereignisse/);
    expect(procurementApi.getSupplierInvoiceHistory).toHaveBeenCalledWith("invoice-1", undefined);
    expect(screen.queryByRole("button", { name: "Rechnung ablehnen" })).not.toBeInTheDocument();
  });

  it("rejects a pending order through the confirmed server workflow", async () => {
    jest.mocked(procurementApi.rejectOrder).mockResolvedValue({ id: "pending-1", status: "REJECTED" } as never);
    const refreshed = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    const pending = { ...order, id: "pending-1", number: "BE-9", status: "PENDING_APPROVAL" as const, version: 2 };
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [pending], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={changed} /></DialogManagerProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Anforderung ablehnen" }));
    fireEvent.change(screen.getByLabelText("Bestellablehnungsgrund"), { target: { value: "Bedarf entfallen" } });
    fireEvent.click(screen.getByLabelText("Bestellablehnung bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "Bestellanforderung verbindlich ablehnen" }));
    await waitFor(() => expect(procurementApi.rejectOrder).toHaveBeenCalledWith("pending-1", { expectedVersion: 2, reason: "Bedarf entfallen", confirmation: "REJECT_PURCHASE_ORDER" }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
  });

  it("does not expose order approval or rejection to Team", () => {
    const pending = { ...order, id: "pending-1", status: "PENDING_APPROVAL" as const };
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [pending], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-write" currentUserRole="Team" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    expect(screen.queryByRole("button", { name: "Bestellung freigeben" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Anforderung ablehnen" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Historie ansehen" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Liefertermin ändern" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mengen und Preise ändern" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Verknüpfte Nachbestellung" })).not.toBeInTheDocument();
    expect(screen.queryByText(/^Bestellung verwalten · /)).not.toBeInTheDocument();
    expect(screen.getByText('Zentrale Lieferscheine · Team · server-write')).toBeInTheDocument();
  });

  it("cancels an ordered purchase without downstream documents", async () => {
    jest.mocked(procurementApi.cancelOrder).mockResolvedValue({ id: "order-1", status: "CANCELLED" } as never);
    const refreshed = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    const cancellable = { ...order, status: "ORDERED" as const, version: 8, lines: order.lines.map((line) => ({ ...line, receivedQuantity: "0" })) };
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [cancellable], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={changed} /></DialogManagerProvider>);
    fireEvent.click(screen.getByText(/^Bestellung verwalten · /));
    fireEvent.click(screen.getByRole("button", { name: "Bestellung stornieren" }));
    fireEvent.change(screen.getByLabelText("Stornogrund"), { target: { value: "Projekt entfällt" } });
    fireEvent.click(screen.getByLabelText("Bestellstorno bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "Bestellung verbindlich stornieren" }));
    await waitFor(() => expect(procurementApi.cancelOrder).toHaveBeenCalledWith("order-1", { expectedVersion: 8, reason: "Projekt entfällt", confirmation: "CANCEL_PURCHASE_ORDER" }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
  });

  it("changes an active order delivery date through the confirmed server workflow", async () => {
    jest.mocked(procurementApi.rescheduleOrder).mockResolvedValue({ id: "order-1", expectedDate: "2026-09-27", version: 9 } as never);
    const refreshed = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    const active = { ...order, status: "ORDERED" as const, expectedDate: "2026-09-20T00:00:00.000Z", version: 8 };
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [active], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={changed} /></DialogManagerProvider>);
    fireEvent.click(screen.getByText(/^Bestellung verwalten · /));
    fireEvent.click(screen.getByRole("button", { name: "Liefertermin ändern" }));
    fireEvent.change(screen.getByLabelText("Neuer erwarteter Liefertermin"), { target: { value: "2026-09-27" } });
    fireEvent.change(screen.getByLabelText("Grund der Lieferterminänderung"), { target: { value: "Lieferverzug" } });
    fireEvent.click(screen.getByLabelText("Lieferterminänderung bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "Liefertermin verbindlich ändern" }));
    await waitFor(() => expect(procurementApi.rescheduleOrder).toHaveBeenCalledWith("order-1", { expectedVersion: 8, expectedDate: "2026-09-27", reason: "Lieferverzug", confirmation: "CHANGE_ORDER_EXPECTED_DATE" }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
  });

  it("saves a complete commercial amendment and refreshes the server snapshot", async () => {
    jest.mocked(procurementApi.amendOrder).mockResolvedValue({ id: "order-1", totalAmount: "105", version: 9 } as never);
    const refreshed = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    const active = { ...order, status: "ORDERED" as const, version: 8, lines: order.lines.map((line) => ({ ...line, receivedQuantity: "0" })) };
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [active], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={changed} /></DialogManagerProvider>);
    fireEvent.click(screen.getByText(/^Bestellung verwalten · /));
    fireEvent.click(screen.getByRole("button", { name: "Mengen und Preise ändern" }));
    fireEvent.change(screen.getByLabelText("Neue Bestellmenge Träger"), { target: { value: "11" } });
    fireEvent.change(screen.getByLabelText("Grund des Bestellnachtrags"), { target: { value: "Aufmaß ergänzt" } });
    fireEvent.click(screen.getByLabelText("Bestellnachtrag bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "Bestellnachtrag verbindlich speichern" }));
    await waitFor(() => expect(procurementApi.amendOrder).toHaveBeenCalledWith("order-1", { expectedVersion: 8, reason: "Aufmaß ergänzt", confirmation: "AMEND_PURCHASE_ORDER", lines: [{ purchaseOrderLineId: "line-1", quantity: 11, unitPrice: 5 }, { purchaseOrderLineId: "line-2", quantity: 5, unitPrice: 10 }] }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
  });

  it("creates a linked follow-up as a separate approval document", async () => {
    jest.mocked(procurementApi.getOrderOptions).mockResolvedValue({ suppliers: [], projects: [], inventoryItems: [{ id: "item-1", sku: "MAT-1", name: "Träger", unit: "m", unitPrice: "5" }] });
    jest.mocked(procurementApi.createFollowUpOrder).mockResolvedValue({ id: "follow-1", number: "BE-2", status: "PENDING_APPROVAL", parentOrderId: "order-1" } as never);
    const refreshed = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    const received = { ...order, status: "RECEIVED" as const, version: 9 };
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [received], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={changed} /></DialogManagerProvider>);
    fireEvent.click(screen.getByText(/^Bestellung verwalten · /));
    fireEvent.click(screen.getByRole("button", { name: "Verknüpfte Nachbestellung" }));
    await screen.findByText("Verknüpfte Nachbestellung", { selector: "h2" });
    fireEvent.change(screen.getByLabelText("Nachbestellung Artikel 1"), { target: { value: "item-1" } });
    fireEvent.change(screen.getByLabelText("Nachbestellung Menge 1"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Grund der Nachbestellung"), { target: { value: "Zusatzbedarf" } });
    fireEvent.click(screen.getByLabelText("Nachbestellung bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "Nachbestellung zur Freigabe anlegen" }));
    await waitFor(() => expect(procurementApi.createFollowUpOrder).toHaveBeenCalledWith("order-1", { expectedVersion: 9, reason: "Zusatzbedarf", confirmation: "CREATE_FOLLOW_UP_ORDER", priority: "MEDIUM", lines: [{ inventoryItemId: "item-1", quantity: 3, unitPrice: 5 }] }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
  });

  it("shows the linked order chain in both directions", () => {
    const source = { ...order, id: "source-1", number: "BE-1", status: "RECEIVED" as const };
    const followUp = { ...order, id: "follow-1", number: "BE-2", status: "PENDING_APPROVAL" as const, parentOrderId: "source-1" };
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [source, followUp], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-readonly" currentUserRole="Projektleitung" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    expect(screen.getByText("Nachbestellungen: BE-2")).toBeInTheDocument();
    expect(screen.getByText("Nachbestellung zu BE-1")).toBeInTheDocument();
  });

  it("records an immutable dispatch and refreshes its server summary", async () => {
    jest.mocked(procurementApi.recordOrderDispatch).mockResolvedValue({ id: "dispatch-1", snapshotHash: "abc" } as never);
    const refreshed = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    const active = { ...order, status: "ORDERED" as const, version: 8, supplier: { id: "supplier-1", code: "L-1", name: "Lieferant", email: "orders@example.test" } };
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [active], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={changed} /></DialogManagerProvider>);
    fireEvent.click(screen.getByText(/^Bestellung verwalten · /));
    fireEvent.click(screen.getByRole("button", { name: "Versand protokollieren" }));
    fireEvent.click(screen.getByLabelText("Bestellversand bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "Versand verbindlich protokollieren" }));
    await waitFor(() => expect(procurementApi.recordOrderDispatch).toHaveBeenCalledWith("order-1", {
      expectedOrderVersion: 8,
      channel: "EMAIL",
      recipient: "orders@example.test",
      note: undefined,
      orientation: "portrait",
      confirmation: "RECORD_ORDER_DISPATCH",
    }));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
  });

  it("records a supplier confirmation against the selected dispatch", async () => {
    jest.mocked(procurementApi.recordSupplierOrderConfirmation).mockResolvedValue({ id: "confirmation-1", status: "CONFIRMED" } as never);
    const refreshed = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = jest.fn();
    const active = { ...order, status: "ORDERED" as const, version: 8, expectedDate: "2026-09-15T00:00:00Z", dispatches: [{ id: "dispatch-1", orderVersion: 8, channel: "EMAIL" as const, recipient: "orders@example.test", note: null, snapshotHash: "abc", sentAt: "2026-09-07T10:00:00Z", sentBy: "m1", confirmations: [] }] };
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [active], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={changed} /></DialogManagerProvider>);
    fireEvent.click(screen.getByText(/^Bestellung verwalten · /));
    fireEvent.click(screen.getByRole("button", { name: "Lieferantenbestätigung erfassen" }));
    fireEvent.change(screen.getByLabelText("Lieferanten-Bestätigungsnummer"), { target: { value: "AB-1" } });
    fireEvent.click(screen.getByLabelText("Lieferantenbestätigung bestätigen"));
    fireEvent.click(screen.getByRole("button", { name: "Bestätigung verbindlich erfassen" }));
    await waitFor(() => expect(procurementApi.recordSupplierOrderConfirmation).toHaveBeenCalledWith("order-1", "dispatch-1", expect.objectContaining({ expectedOrderVersion: 8, confirmationNumber: "AB-1", confirmedExpectedDate: "2026-09-15", confirmedTotalAmount: 100, confirmedCurrency: "EUR" })));
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
  });

  it("disables cancellation when a downstream receipt exists", () => {
    const ordered = { ...order, status: "ORDERED" as const, lines: order.lines.map((line) => ({ ...line, receivedQuantity: "0" })) };
    const receipt = {
      id: "r1", number: "WE-1", purchaseOrderId: order.id, supplierDeliveryNoteNumber: "LS-1",
      receiptDate: "2026-09-02T10:00:00.000Z", receivedBy: "user-1", status: "COMPLETED" as const, lines: [],
    };
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [ordered], goodsReceipts: [receipt], supplierInvoices: [] }} runtimeMode="server-write" currentUserRole="Projektleitung" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    fireEvent.click(screen.getByText(/^Bestellung verwalten · /));
    expect(screen.getByRole("button", { name: "Bestellung stornieren" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Mengen und Preise ändern" })).toBeDisabled();
    expect(screen.getByText(/Storno gesperrt/)).toBeInTheDocument();
    expect(screen.getByText(/Bestellnachtrag gesperrt/)).toBeInTheDocument();
  });

  it("keeps order history available to project management in read-only mode", async () => {
    jest.mocked(procurementApi.getOrderHistory).mockResolvedValue({ entries: [], nextCursor: null });
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [{ ...order, status: "CANCELLED" }], goodsReceipts: [], supplierInvoices: [] }} runtimeMode="server-readonly" currentUserRole="Projektleitung" onOverviewChange={jest.fn()} /></DialogManagerProvider>);
    fireEvent.click(screen.getByText(/^Bestellung verwalten · /));
    fireEvent.click(screen.getByRole("button", { name: "Historie ansehen" }));
    await screen.findByText(/Keine Einzelereignisse/);
    expect(procurementApi.getOrderHistory).toHaveBeenCalledWith("order-1", undefined);
    expect(screen.queryByRole("button", { name: "Bestellung stornieren" })).not.toBeInTheDocument();
  });
});
