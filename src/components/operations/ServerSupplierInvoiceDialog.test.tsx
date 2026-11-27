import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ServerSupplierInvoiceDialog from "@/components/operations/ServerSupplierInvoiceDialog";
import { ServerProcurementView } from "@/components/operations/OperationsBoard";
jest.mock('@/components/operations/ServerDeliveryNotesPanel', () => ({ __esModule: true, default: () => null }));
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import { procurementApi, type ProcurementOrderRecord, type SupplierInvoiceRecord } from "@/services/api/procurement.api";
import InvoiceOcrService, { type OcrProcessingResult } from '@/services/invoiceOcrService';

jest.mock("@/utils/env", () => ({ getEnvVar: jest.fn() }));
jest.mock("@/services/api/procurement.api", () => ({
  procurementApi: { createSupplierInvoice: jest.fn(), uploadSupplierInvoiceOriginal: jest.fn(), getOverview: jest.fn(), getDocumentInboxPage: jest.fn(() => new Promise(() => undefined)), getDocumentInboxEmails: jest.fn(() => new Promise(() => undefined)) },
}));
jest.mock("@/services/invoiceOcrService", () => {
  const processInvoicePdf = jest.fn(() => { throw new Error('OCR für manuelle Formular-Tests nicht verfügbar.'); });
  return { __esModule: true, default: { getInstance: () => ({ processInvoicePdf }) } };
});

const order: ProcurementOrderRecord = {
  id: "order-1", number: "BE-1", supplierId: "supplier-1", projectId: null,
  status: "PARTIALLY_RECEIVED", expectedDate: null, totalAmount: "100", currency: "EUR",
  version: 7, updatedAt: "2026-09-02T10:00:00.000Z",
  lines: [
    { id: "line-1", inventoryItemId: "item-1", quantity: "10", receivedQuantity: "4", unitPrice: "5", totalPrice: "50", inventoryItem: { id: "item-1", name: "Träger", unit: "m" } },
    { id: "line-2", inventoryItemId: "item-2", quantity: "5", receivedQuantity: "0", unitPrice: "10", totalPrice: "50", inventoryItem: { id: "item-2", name: "Platten", unit: "St" } },
  ],
};
const prior = (overrides: Partial<SupplierInvoiceRecord> = {}): SupplierInvoiceRecord => ({
  id: "invoice-1", number: "ER-1", invoiceNumber: "RE-1", purchaseOrderId: order.id, supplierId: order.supplierId,
  invoiceDate: "2026-09-01", dueDate: "2026-09-10", status: "PENDING_REVIEW", matchStatus: "MATCHED",
  netAmount: "5", currency: "EUR", version: 1, approvedBy: null, approvedAt: null, paidBy: null, paidAt: null,
  lines: [{ id: "il-1", purchaseOrderLineId: "line-1", description: "Träger", unit: "m", quantity: "1", unitPrice: "5", priceDeviationPercent: "0" }],
  ...overrides,
});
const setup = (onSave = jest.fn().mockResolvedValue(undefined), invoices: SupplierInvoiceRecord[] = []) => {
  render(<DialogManagerProvider><ServerSupplierInvoiceDialog order={order} invoices={invoices} onClose={jest.fn()} onSave={onSave} /></DialogManagerProvider>);
  return onSave;
};
const fill = () => {
  fireEvent.change(screen.getByLabelText("Rechnungsdatei zum Auslesen"), {
    target: { files: [new File(["%PDF-1.7 invoice"], "rechnung.pdf", { type: "application/pdf" })] },
  });
  fireEvent.change(screen.getByLabelText("Lieferanten-Rechnungsnummer"), { target: { value: " RE-2 " } });
  fireEvent.change(screen.getByLabelText("Rechnungsdatum"), { target: { value: "2026-09-02" } });
  fireEvent.change(screen.getByLabelText("Fällig am"), { target: { value: "2026-09-16" } });
  fireEvent.change(screen.getByLabelText("Rechnungsmenge Träger"), { target: { value: "2,125" } });
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Rechnung mit Original zur Prüfung erfassen" }));

describe("ServerSupplierInvoiceDialog", () => {
  it('blocks saving and close during OCR and protects the selected original even if no values were recognized', async () => {
    let finish!: (value: any) => void;
    jest.mocked(InvoiceOcrService.getInstance().processInvoicePdf).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const close = jest.fn(); const save = jest.fn(); const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      render(<DialogManagerProvider><ServerSupplierInvoiceDialog order={order} invoices={[]} onClose={close} onSave={save} /></DialogManagerProvider>);
      fireEvent.change(screen.getByLabelText('Rechnungsdatei zum Auslesen'), { target: { files: [new File(['%PDF'], 'original.pdf')] } });
      fireEvent.click(screen.getByRole('button', { name: 'Rechnung lokal auslesen', exact: true }));
      expect(screen.getByRole('button', { name: 'Schließen' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Rechnung mit Original zur Prüfung erfassen' })).toBeDisabled();
      fireEvent.click(screen.getByRole('button', { name: 'Dialog schließen' }));
      expect(close).not.toHaveBeenCalled(); expect(confirm).not.toHaveBeenCalled();
      await act(async () => finish({ success: false, error: 'Unlesbar' }));
      fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
      expect(confirm).toHaveBeenCalledTimes(1); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
    } finally { confirm.mockRestore(); }
  });
  it("starts without assumed invoice quantities or payment terms", () => {
    const save = setup();
    expect(screen.getByLabelText("Rechnungsmenge Träger")).toHaveValue("");
    expect(screen.getByLabelText("Nettopreis Träger")).toHaveValue("5");
    expect(screen.getByLabelText("Fällig am")).toHaveValue("");
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("Rechnungsnummer");
    expect(save).not.toHaveBeenCalled();
  });

  it("sends actual decimal invoice values, dates, currency and captured order revision", async () => {
    const save = setup();
    fill();
    fireEvent.change(screen.getByLabelText("Nettopreis Träger"), { target: { value: "6,1234" } });
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith({
      purchaseOrderId: "order-1", expectedOrderVersion: 7, invoiceNumber: "RE-2",
      invoiceDate: "2026-09-02", dueDate: "2026-09-16", currency: "EUR",
      lines: [{ purchaseOrderLineId: "line-1", quantity: 2.125, unitPrice: 6.1234 }],
    }, expect.any(File)));
  });

  it("preserves quantities above receipts for the server match instead of silently correcting them", async () => {
    const save = setup();
    fill();
    fireEvent.change(screen.getByLabelText("Rechnungsmenge Träger"), { target: { value: "11" } });
    fireEvent.change(screen.getByLabelText("Nettopreis Träger"), { target: { value: "0" } });
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ lines: [{ purchaseOrderLineId: "line-1", quantity: 11, unitPrice: 0 }] }), expect.any(File)));
  });

  it.each([
    ["Rechnungsmenge Träger", "-1"], ["Rechnungsmenge Träger", "0"],
    ["Rechnungsmenge Träger", "1.0001"], ["Rechnungsmenge Träger", "Infinity"],
    ["Rechnungsmenge Träger", "99999999999999999999"],
    ["Nettopreis Träger", "-1"], ["Nettopreis Träger", "1.00001"], ["Nettopreis Träger", "NaN"], ["Nettopreis Träger", ""],
  ])("rejects invalid %s = %s", (label, value) => {
    const save = setup();
    fill();
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
    submit();
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it("rejects an invoice with no included lines", () => {
    const save = setup();
    fill();
    fireEvent.change(screen.getByLabelText("Rechnungsmenge Träger"), { target: { value: "" } });
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("mindestens eine Rechnungsmenge");
    expect(save).not.toHaveBeenCalled();
  });

  it.each(["", "2026-09-01", "2026-02-30"])("rejects invalid or early due date %s", (value) => {
    const save = setup();
    fill();
    fireEvent.change(screen.getByLabelText("Fällig am"), { target: { value } });
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("Datumswerte");
    expect(save).not.toHaveBeenCalled();
  });

  it("counts existing invoices for this order, excluding rejected invoices", () => {
    setup(undefined, [prior(), prior({ id: "rejected", status: "REJECTED" }), prior({ id: "other-order", purchaseOrderId: "other" })]);
    expect(screen.getByText(/Bestellt 10/)).toHaveTextContent("Bereits berechnet 1 m");
  });

  it("blocks a duplicate supplier invoice number even on another order or a rejected invoice", () => {
    const save = setup(undefined, [prior({ invoiceNumber: "RE-2", purchaseOrderId: "other-order", status: "REJECTED" })]);
    fill();
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("bereits vorhanden");
    expect(save).not.toHaveBeenCalled();
  });

  it("allows the same invoice number for a different supplier", async () => {
    const save = setup(undefined, [prior({ invoiceNumber: "RE-2", supplierId: "other-supplier" })]);
    fill();
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  });

  it("guards repeated submissions during and after an acknowledged request", async () => {
    let finish!: () => void;
    const save = setup(jest.fn(() => new Promise<void>((resolve) => { finish = resolve; })));
    fill();
    submit();
    fireEvent.submit((screen.getByRole("button", { name: "Wird erfasst…" }) as HTMLButtonElement).form!);
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Schließen" })).toBeDisabled();
    await act(async () => { finish(); });
    expect(screen.getByRole("button", { name: "Rechnung mit Original zur Prüfung erfassen" })).toBeDisabled();
    expect(screen.getByText('Lieferantenrechnung zur Prüfung erfasst. Keine automatische Freigabe oder Zahlung.')).toBeInTheDocument();
  });

  it("retains inputs and locks repeat creation after an unconfirmed result", async () => {
    const save = setup(jest.fn().mockRejectedValue(new Error("offline")));
    fill();
    submit();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Erfassung nicht bestätigt"));
    expect(screen.getByLabelText("Rechnungsmenge Träger")).toHaveValue("2,125");
    expect(screen.getByRole("button", { name: "Rechnung mit Original zur Prüfung erfassen" })).toBeDisabled();
    expect(save).toHaveBeenCalledTimes(1);
  });
});

describe('explicit supplier invoice extraction', () => {
  const ocr = jest.mocked(InvoiceOcrService.getInstance().processInvoicePdf);
  const file = (name = 'original.pdf') => new File(['%PDF-1.7 invoice'], name, { type: 'application/pdf' });
  const result = (): OcrProcessingResult => ({ success: true, processingTime: 1, data: { invoiceNumber: 'RE-OCR', invoiceDate: '2026-10-25', dueDate: '2026-11-08', confidence: 0.98, extractedText: 'Probe', processingDate: '2026-10-25T10:00:00Z', positions: [{ description: 'Träger', quantity: 2.125, unitPrice: 6.1234, total: 13.012225 }, { description: 'Platten', quantity: 1, unitPrice: 10, total: 10 }] } });
  const view = (save = jest.fn().mockResolvedValue(undefined), close = jest.fn()) => render(<DialogManagerProvider><ServerSupplierInvoiceDialog order={order} invoices={[]} onClose={close} onSave={save} /></DialogManagerProvider>);
  const select = (original = file()) => { fireEvent.change(screen.getByLabelText('Rechnungsdatei zum Auslesen'), { target: { files: [original] } }); return original; };
  const scan = () => fireEvent.click(screen.getByRole('button', { name: 'Rechnung lokal auslesen', exact: true }));
  const number = () => screen.getByLabelText('Lieferanten-Rechnungsnummer');
  beforeEach(() => { jest.clearAllMocks(); ocr.mockReset(); ocr.mockResolvedValue(result()); window.sessionStorage.clear(); jest.spyOn(window, 'confirm').mockReturnValue(false); });
  afterEach(() => jest.restoreAllMocks());

  it('attaches the exact original without extracting or replacing manual inputs', async () => {
    const save = jest.fn().mockResolvedValue(undefined); view(save); fill(); expect(ocr).not.toHaveBeenCalled(); expect(number()).toHaveValue(' RE-2 '); expect(screen.getByLabelText('Rechnungsmenge Träger')).toHaveValue('2,125');
    expect(screen.getByRole('note', { name: 'Gewählter Originalbeleg' })).toHaveTextContent('rechnung.pdf'); submit(); await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ invoiceNumber: 'RE-2', expectedOrderVersion: 7 }), expect.objectContaining({ name: 'rechnung.pdf' })));
  });
  it('replaces only the selected file and clears an old extraction notice without silently rereading', async () => {
    view(); select(); scan(); await screen.findByText(/Dokumentauswertung abgeschlossen/); const second = select(file('neues-original.pdf'));
    expect(ocr).toHaveBeenCalledTimes(1); expect(number()).toHaveValue('RE-OCR'); expect(screen.queryByText(/Dokumentauswertung abgeschlossen/)).not.toBeInTheDocument(); expect(screen.getByRole('note', { name: 'Gewählter Originalbeleg' })).toHaveTextContent(second.name);
  });
  it('extracts a pristine form only on explicit request and keeps the existing document-value payload', async () => {
    const save = jest.fn().mockResolvedValue(undefined); view(save); const original = select(); expect(ocr).not.toHaveBeenCalled(); scan(); await screen.findByText(/Dokumentauswertung abgeschlossen/);
    expect(window.confirm).not.toHaveBeenCalled(); expect(number()).toHaveValue('RE-OCR'); expect(screen.getByLabelText('Nettopreis Träger')).toHaveValue('6.1234'); submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith({ purchaseOrderId: 'order-1', expectedOrderVersion: 7, invoiceNumber: 'RE-OCR', invoiceDate: '2026-10-25', dueDate: '2026-11-08', currency: 'EUR', lines: [{ purchaseOrderLineId: 'line-1', quantity: 2.125, unitPrice: 6.1234 }, { purchaseOrderLineId: 'line-2', quantity: 1, unitPrice: 10 }] }, original));
  });
  it('keeps all manual values and the original when replacement is declined', () => {
    view(); fill(); scan(); expect(window.confirm).toHaveBeenCalledTimes(1); expect(ocr).not.toHaveBeenCalled(); expect(number()).toHaveValue(' RE-2 '); expect(screen.getByLabelText('Rechnungsmenge Träger')).toHaveValue('2,125'); expect(screen.getByLabelText('Fällig am')).toHaveValue('2026-09-16'); expect(screen.getByRole('note', { name: 'Gewählter Originalbeleg' })).toHaveTextContent('rechnung.pdf');
  });
  it('replaces reviewed values only after explicit confirmation without creating an invoice', async () => {
    const save = jest.fn(); view(save); fill(); jest.mocked(window.confirm).mockReturnValue(true); scan(); await screen.findByText(/Dokumentauswertung abgeschlossen/); expect(ocr).toHaveBeenCalledTimes(1); expect(number()).toHaveValue('RE-OCR'); expect(save).not.toHaveBeenCalled(); expect(window.sessionStorage.length).toBe(0);
  });
  it('locks duplicate scan starts synchronously', async () => {
    let finish!: (value: OcrProcessingResult) => void; ocr.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); view(); select();
    const button = screen.getByRole('button', { name: 'Rechnung lokal auslesen', exact: true }); act(() => { fireEvent.click(button); fireEvent.click(button); }); expect(ocr).toHaveBeenCalledTimes(1); await act(async () => finish(result()));
  });
  it('blocks every close path and saving while an explicit scan is pending', async () => {
    let finish!: (value: OcrProcessingResult) => void; ocr.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); const close = jest.fn(), save = jest.fn(); view(save, close); select(); scan();
    expect(screen.getByRole('button', { name: 'Schließen', exact: true })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Dialog schließen', exact: true })).toBeDisabled(); expect(screen.getByRole('button', { name: 'Rechnung mit Original zur Prüfung erfassen' })).toBeDisabled(); fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled(); await act(async () => finish(result()));
  });
  it('retains the selected original and manual values after an extraction failure', async () => {
    ocr.mockRejectedValueOnce(new Error('Unlesbarer Originalbeleg')); view(); fill(); jest.mocked(window.confirm).mockReturnValue(true); scan(); await screen.findByRole('alert'); expect(screen.getByRole('alert')).toHaveFocus(); expect(number()).toHaveValue(' RE-2 '); expect(screen.getByLabelText('Rechnungsmenge Träger')).toHaveValue('2,125'); expect(number()).toBeEnabled(); expect(screen.getByRole('note', { name: 'Gewählter Originalbeleg' })).toHaveTextContent('rechnung.pdf');
  });
  it.each(['success', 'failure'])('ignores late scan %s after unmount', async outcome => {
    let finish!: () => void; ocr.mockImplementationOnce(() => new Promise((resolve, reject) => { finish = () => outcome === 'success' ? resolve(result()) : reject(new Error('offline')); })); const close = jest.fn(), save = jest.fn(), rendered = view(save, close); select(); scan(); rendered.unmount(); await act(async () => finish()); expect(close).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
  });
  it.each(['success', 'failure'])('ignores late save %s after unmount', async outcome => {
    let finish!: () => void; const save = jest.fn(() => new Promise<void>((resolve, reject) => { finish = () => outcome === 'success' ? resolve() : reject(new Error('offline')); })), close = jest.fn(), rendered = view(save, close); fill(); submit(); rendered.unmount(); await act(async () => finish()); expect(close).not.toHaveBeenCalled(); expect(save).toHaveBeenCalledTimes(1);
  });
  it('ignores late file and input changes during extraction', async () => {
    let finish!: (value: OcrProcessingResult) => void; ocr.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; })); view(); const original = select(); scan(); fireEvent.change(number(), { target: { value: 'LATE' } }); select(file('late.pdf')); expect(number()).toHaveValue(''); expect(screen.getByRole('note', { name: 'Gewählter Originalbeleg' })).toHaveTextContent(original.name); await act(async () => finish(result())); expect(ocr).toHaveBeenCalledWith(original);
  });
  it.each(['pending', 'failure'])('ignores late manual input changes while creation is locked: %s', async outcome => {
    let finish!: () => void; const save = jest.fn(() => new Promise<void>((resolve, reject) => { finish = () => outcome === 'failure' ? reject(new Error('offline')) : resolve(); })); view(save); fill(); submit(); if (outcome === 'failure') await act(async () => finish());
    fireEvent.change(number(), { target: { value: 'LATE' } }); fireEvent.change(screen.getByLabelText('Nettopreis Träger'), { target: { value: '999' } }); expect(number()).toHaveValue(' RE-2 '); expect(screen.getByLabelText('Nettopreis Träger')).toHaveValue('5'); expect(save).toHaveBeenCalledTimes(1); if (outcome === 'pending') await act(async () => finish());
  });
  it('uses a fixed footer with a native form association and complete accessible instructions', () => {
    view(); const dialog = screen.getByRole('dialog'), button = screen.getByRole('button', { name: 'Rechnung mit Original zur Prüfung erfassen' }) as HTMLButtonElement; expect(dialog).toHaveAttribute('data-dialog-frame'); expect(button.form).not.toBeNull(); expect(button.form).not.toContainElement(button); expect(dialog.querySelector('[data-dialog-body]')).not.toContainElement(button); expect(dialog).toHaveAccessibleDescription(expect.stringContaining('Keine automatische Freigabe oder Zahlung.'));
  });
  it('focuses required-field validation without starting extraction or saving', async () => {
    const save = jest.fn(); view(save); submit(); await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus()); expect(ocr).not.toHaveBeenCalled(); expect(save).not.toHaveBeenCalled();
  });
  it('reports unavailable extraction confidence instead of inventing a percentage', async () => {
    const extracted = result(); extracted.data!.confidence = Number.NaN; ocr.mockResolvedValueOnce(extracted); const save = jest.fn(); view(save); select(); scan();
    await screen.findByText(/Erkennungssicherheit unbekannt/); expect(screen.queryByText(/NaN/)).not.toBeInTheDocument(); expect(save).not.toHaveBeenCalled();
  });
  it.each(['footer', 'header', 'escape'])('protects original and inputs after a failed write through %s', async path => {
    const save = jest.fn().mockRejectedValue(new Error('offline')), close = jest.fn(); view(save, close); fill(); submit(); await screen.findByRole('alert'); const requestClose = () => path === 'escape' ? fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' }) : fireEvent.click(screen.getByRole('button', { name: path === 'header' ? 'Dialog schließen' : 'Schließen', exact: true })); requestClose(); expect(close).not.toHaveBeenCalled(); expect(number()).toHaveValue(' RE-2 '); expect(screen.getByRole('note', { name: 'Gewählter Originalbeleg' })).toHaveTextContent('rechnung.pdf'); expect(save).toHaveBeenCalledTimes(1); expect(window.sessionStorage.length).toBe(0); jest.mocked(window.confirm).mockReturnValue(true); requestClose(); expect(close).toHaveBeenCalledTimes(1);
  });
});

describe("server supplier invoice integration", () => {
  beforeEach(() => jest.clearAllMocks());
  const view = (runtimeMode: "server-write" | "server-readonly" = "server-write", changed = jest.fn()) => {
    render(<DialogManagerProvider><ServerProcurementView overview={{ purchaseOrders: [order], supplierInvoices: [], goodsReceipts: [] }} runtimeMode={runtimeMode} currentUserRole="Team" onOverviewChange={changed} /></DialogManagerProvider>);
    return changed;
  };

  it("creates an invoice as Team without approval and refreshes the central snapshot", async () => {
    jest.mocked(procurementApi.createSupplierInvoice).mockResolvedValue(prior());
    jest.mocked(procurementApi.uploadSupplierInvoiceOriginal).mockResolvedValue({ id: "original-1", fileName: "rechnung.pdf", mimeType: "application/pdf", byteSize: 16, sha256: "a".repeat(64), createdAt: "2026-09-09T00:00:00.000Z", createdBy: "user-1" });
    const refreshed = { purchaseOrders: [order], goodsReceipts: [], supplierInvoices: [prior()] };
    jest.mocked(procurementApi.getOverview).mockResolvedValue(refreshed);
    const changed = view();
    fireEvent.click(screen.getByRole("button", { name: "Lieferantenrechnung erfassen" }));
    fill();
    submit();
    await waitFor(() => expect(changed).toHaveBeenCalledWith(refreshed));
    expect(procurementApi.createSupplierInvoice).toHaveBeenCalledWith(expect.objectContaining({ purchaseOrderId: order.id, expectedOrderVersion: 7, invoiceNumber: "RE-2" }));
    expect(procurementApi.uploadSupplierInvoiceOriginal).toHaveBeenCalledWith("invoice-1", expect.any(File));
    expect(procurementApi.getOverview).toHaveBeenCalledWith({ retries: 0 });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("reports an acknowledged save separately from a failed refresh and blocks further writes", async () => {
    jest.mocked(procurementApi.createSupplierInvoice).mockResolvedValue(prior());
    jest.mocked(procurementApi.uploadSupplierInvoiceOriginal).mockResolvedValue({ id: "original-1", fileName: "rechnung.pdf", mimeType: "application/pdf", byteSize: 16, sha256: "a".repeat(64), createdAt: "2026-09-09T00:00:00.000Z", createdBy: "user-1" });
    jest.mocked(procurementApi.getOverview).mockRejectedValue(new Error("offline"));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Lieferantenrechnung erfassen" }));
    fill();
    submit();
    await screen.findByText(/Rechnung gespeichert, Übersicht nicht aktualisiert/);
    expect(screen.getByRole("button", { name: "Lieferantenrechnung erfassen" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Wareneingang erfassen" })).toBeDisabled();
    expect(procurementApi.createSupplierInvoice).toHaveBeenCalledTimes(1);
  });

  it("requires explicit refresh after an unconfirmed request, without retrying the mutation", async () => {
    jest.mocked(procurementApi.createSupplierInvoice).mockRejectedValue(new Error("conflict or lost response"));
    jest.mocked(procurementApi.getOverview).mockResolvedValue({ purchaseOrders: [order], goodsReceipts: [], supplierInvoices: [] });
    const changed = view();
    fireEvent.click(screen.getByRole("button", { name: "Lieferantenrechnung erfassen" }));
    fill();
    submit();
    await screen.findByRole("alert");
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Schließen" })); confirm.mockRestore();
    expect(screen.getByRole("button", { name: "Lieferantenrechnung erfassen" })).toBeDisabled();
    expect(procurementApi.getOverview).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Serverbestand neu laden" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Lieferantenrechnung erfassen" })).toBeEnabled());
    expect(changed).toHaveBeenCalledTimes(1);
    expect(procurementApi.createSupplierInvoice).toHaveBeenCalledTimes(1);
  });

  it("does not offer invoice creation in the read-only pilot", () => {
    view("server-readonly");
    expect(screen.queryByRole("button", { name: "Lieferantenrechnung erfassen" })).not.toBeInTheDocument();
  });
});

describe('central procurement readouts', () => {
  beforeEach(() => jest.clearAllMocks());
  const board = (orders: ProcurementOrderRecord[] = [], invoices: SupplierInvoiceRecord[] = []) => {
    const overview = { purchaseOrders: orders, supplierInvoices: invoices, goodsReceipts: [] }, before = JSON.stringify(overview), changed = jest.fn();
    render(<DialogManagerProvider><ServerProcurementView overview={overview} runtimeMode="server-readonly" currentUserRole="Team" onOverviewChange={changed} /></DialogManagerProvider>);
    expect(JSON.stringify(overview)).toBe(before); expect(changed).not.toHaveBeenCalled();
  };
  const orderCard = (number: string) => screen.getByRole('article', { name: `Bestellung ${number}`, exact: true });
  const invoiceCard = (number: string) => screen.getByRole('article', { name: `Eingangsrechnung ${number}`, exact: true });

  it('uses readable order statuses for every server lifecycle state', () => {
    const statuses = { DRAFT: 'Entwurf', PENDING_APPROVAL: 'Zur Freigabe', APPROVED: 'Freigegeben', REJECTED: 'Abgelehnt', ORDERED: 'Bestellt', PARTIALLY_RECEIVED: 'Teilweise geliefert', RECEIVED: 'Vollständig geliefert', CANCELLED: 'Storniert' } as const;
    board(Object.entries(statuses).map(([status], index) => ({ ...order, id: `o-${index}`, number: `BE-${index}`, status: status as ProcurementOrderRecord['status'] })));
    Object.entries(statuses).forEach(([status, label], index) => { expect(orderCard(`BE-${index}`)).toHaveTextContent(label); expect(orderCard(`BE-${index}`)).not.toHaveTextContent(status); });
  });

  it('distinguishes invoice lifecycle and saved match status without claiming a current approval', () => {
    const statuses = ['PENDING_REVIEW', 'APPROVED', 'REJECTED', 'PAID'] as const, labels = ['In Prüfung', 'Freigegeben', 'Abgelehnt', 'Als bezahlt markiert'];
    const matches = ['MATCHED', 'REVIEW_REQUIRED', 'BLOCKED', 'MATCHED'] as const, matchLabels = ['Passend', 'Preisprüfung erforderlich', 'Gesperrt', 'Passend'];
    board([], statuses.map((status, index) => prior({ id: `i-${index}`, invoiceNumber: `RE-${index}`, status, matchStatus: matches[index] })));
    statuses.forEach((status, index) => { const card = invoiceCard(`RE-${index}`); expect(card).toHaveTextContent(labels[index]); expect(card).toHaveTextContent(`Gespeicherter Abgleich: ${matchLabels[index]}`); expect(card).not.toHaveTextContent(status); expect(card).not.toHaveTextContent(matches[index]); });
    expect(screen.getAllByRole('button', { name: 'Abgleich ansehen' })).toHaveLength(statuses.length);
  });

  it('shows open price clarifications on the affected invoice', () => {
    board([], [prior({ invoiceNumber: 'RE-OPEN', openPriceClarifications: 2 }), prior({ id: 'resolved', invoiceNumber: 'RE-DONE', openPriceClarifications: 0 })]);
    expect(invoiceCard('RE-OPEN')).toHaveTextContent('2 offene Preisklärungen');
    expect(invoiceCard('RE-DONE')).not.toHaveTextContent('offene Preisklärung');
  });

  it('filters open clarifications and restores all invoices when the filter is cleared', () => {
    board([], [prior({ invoiceNumber: 'RE-OPEN', openPriceClarifications: 2 }), prior({ id: 'resolved', invoiceNumber: 'RE-DONE', openPriceClarifications: 0 })]);
    const filter = screen.getByRole('button', { name: 'Offene Preisklärungen' });
    fireEvent.click(filter);
    expect(filter).toHaveAttribute('aria-pressed', 'true');
    expect(invoiceCard('RE-OPEN')).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Eingangsrechnung RE-DONE' })).not.toBeInTheDocument();
    expect(screen.getByText('1 von 2 Rechnungen')).toHaveAttribute('role', 'status');
    fireEvent.click(filter);
    expect(invoiceCard('RE-DONE')).toBeInTheDocument();
  });

  it('does not offer a filter when the server does not provide complete clarification counts', () => {
    board([], [prior({ invoiceNumber: 'RE-OPEN', openPriceClarifications: 2 }), prior({ id: 'unknown', invoiceNumber: 'RE-UNKNOWN' })]);
    expect(screen.queryByRole('button', { name: 'Offene Preisklärungen' })).not.toBeInTheDocument();
    expect(invoiceCard('RE-UNKNOWN')).toBeInTheDocument();
  });

  it('finds supplier, order and project references while combining the open-clarification filter', () => {
    board([{ ...order, projectName: 'Werkhalle Kassel', projectNumber: 'BV-7' }], [
      prior({ invoiceNumber: 'RE-OPEN', purchaseOrderId: order.id, supplier: { id: 's1', name: 'Stahlhandel Nord', code: 'STA' }, openPriceClarifications: 1 }),
      prior({ id: 'other', invoiceNumber: 'RE-OTHER', purchaseOrderId: null, directProject: { id: 'p2', number: 'BV-8', name: 'Schule' }, openPriceClarifications: 0 }),
    ]);
    const search = screen.getByRole('searchbox', { name: 'Rechnungen suchen' });
    for (const term of ['stahlhandel', 'be-1', 'werkhalle', 'BV-7', 'RE-open']) {
      fireEvent.change(search, { target: { value: term } });
      expect(invoiceCard('RE-OPEN')).toBeInTheDocument();
      expect(screen.queryByRole('article', { name: 'Eingangsrechnung RE-OTHER' })).not.toBeInTheDocument();
    }
    fireEvent.change(search, { target: { value: 'schule' } });
    expect(invoiceCard('RE-OTHER')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Offene Preisklärungen' }));
    expect(screen.getByText('Keine passenden Rechnungen gefunden.')).toBeInTheDocument();
    fireEvent.change(search, { target: { value: '' } });
    expect(invoiceCard('RE-OPEN')).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Eingangsrechnung RE-OTHER' })).not.toBeInTheDocument();
  });

  it('keeps unknown lifecycle and match states explicit instead of treating them as matched', () => {
    board([{ ...order, status: 'UNKNOWN_ORDER' as ProcurementOrderRecord['status'] }], [prior({ status: 'UNKNOWN_INVOICE' as SupplierInvoiceRecord['status'], matchStatus: 'UNKNOWN_MATCH' as SupplierInvoiceRecord['matchStatus'] })]);
    expect(orderCard('BE-1')).toHaveTextContent('Status unbekannt'); expect(invoiceCard('RE-1')).toHaveTextContent('Status unbekannt'); expect(invoiceCard('RE-1')).toHaveTextContent('Gespeicherter Abgleich: Nicht verfügbar'); expect(invoiceCard('RE-1')).not.toHaveTextContent('Passend');
  });

  it('shows each document amount in its own currency with two decimals and keeps zero and credits visible', () => {
    board([{ ...order, totalAmount: '1250.5678', currency: 'USD' }], [prior({ invoiceNumber: 'RE-CHF', netAmount: '100.01', currency: 'CHF' }), prior({ id: 'zero', invoiceNumber: 'RE-NULL', netAmount: '0', currency: 'EUR' }), prior({ id: 'credit', invoiceNumber: 'RE-GUT', netAmount: '-25.5', currency: 'USD' })]);
    expect(orderCard('BE-1')).toHaveTextContent('1.250,57 USD'); expect(orderCard('BE-1')).not.toHaveTextContent('€'); expect(invoiceCard('RE-CHF')).toHaveTextContent('100,01 CHF'); expect(invoiceCard('RE-NULL')).toHaveTextContent('0,00 EUR'); expect(invoiceCard('RE-GUT')).toHaveTextContent('-25,50 USD');
  });

  it.each(['', 'NaN', 'Infinity', '0x10', '1e3', '100,25', '9007199254740993'])('does not turn an unavailable or unsafe amount into a payable zero or EUR value: %s', amount => {
    board([{ ...order, totalAmount: amount }], [prior({ netAmount: amount })]);
    expect(orderCard('BE-1')).toHaveTextContent('Betrag nicht verfügbar'); expect(invoiceCard('RE-1')).toHaveTextContent('Betrag nicht verfügbar'); expect(orderCard('BE-1')).not.toHaveTextContent('0,00 EUR'); expect(invoiceCard('RE-1')).not.toHaveTextContent('NaN');
    expect(screen.getByRole('region', { name: 'Offenes Bestellvolumen', exact: true })).toHaveTextContent('Nicht vollständig verfügbar');
  });

  it('does not assume EUR when a document currency is missing or malformed', () => {
    board([{ ...order, currency: '' }], [prior({ currency: 'not-a-currency' })]);
    expect(orderCard('BE-1')).toHaveTextContent('100,00 · Währung fehlt'); expect(invoiceCard('RE-1')).toHaveTextContent('5,00 · Währung prüfen (not-a-currency)'); expect(orderCard('BE-1')).not.toHaveTextContent('EUR'); expect(invoiceCard('RE-1')).not.toHaveTextContent('EUR');
    expect(screen.getByRole('region', { name: 'Offenes Bestellvolumen', exact: true })).toHaveTextContent('Nicht vollständig verfügbar');
  });

  it('sums only open orders with a shared currency without changing stored precision', () => {
    board([{ ...order, id: 'o1', number: 'BE-A', totalAmount: '0.10', currency: 'USD' }, { ...order, id: 'o2', number: 'BE-B', totalAmount: '0.20', currency: 'USD' }, { ...order, id: 'closed', number: 'BE-C', totalAmount: '999', currency: 'EUR', status: 'RECEIVED' }, { ...order, id: 'rejected', number: 'BE-D', totalAmount: '999', currency: 'CHF', status: 'REJECTED' }]);
    const volume = screen.getByRole('region', { name: 'Offenes Bestellvolumen', exact: true }); expect(volume).toHaveTextContent('0,30 USD'); expect(volume).not.toHaveTextContent('EUR'); expect(volume).not.toHaveTextContent('CHF');
  });

  it('does not add different currencies into a shared euro total', () => {
    board([{ ...order, id: 'eur', number: 'BE-EUR', totalAmount: '100', currency: 'EUR' }, { ...order, id: 'usd', number: 'BE-USD', totalAmount: '200', currency: 'USD' }]);
    const volume = screen.getByRole('region', { name: 'Offenes Bestellvolumen', exact: true }); expect(volume).toHaveTextContent('Mehrere Währungen'); expect(volume).toHaveTextContent('Einzelbelege prüfen.'); expect(volume).not.toHaveTextContent('300'); expect(orderCard('BE-EUR')).toHaveTextContent('100,00 EUR'); expect(orderCard('BE-USD')).toHaveTextContent('200,00 USD');
  });

  it('does not invent a currency for an empty open-order set', () => {
    board(); const volume = screen.getByRole('region', { name: 'Offenes Bestellvolumen', exact: true }); expect(volume).toHaveTextContent('Keine offenen Bestellungen'); expect(volume).not.toHaveTextContent('EUR');
  });
});
