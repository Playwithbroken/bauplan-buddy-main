import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode, useLayoutEffect } from "react";
import ServerOrderHistoryDialog from "@/components/operations/ServerOrderHistoryDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import { procurementApi, type ProcurementPurchaseOrderHistory } from "@/services/api/procurement.api";
jest.mock("@/services/api/procurement.api", () => ({ procurementApi: { getOrderHistory: jest.fn() } }));
const entry = (id: string): ProcurementPurchaseOrderHistory["entries"][number] => ({ id, action: "ORDER_CANCELLED", actorId: "manager-1", actorRole: "MANAGER", occurredAt: "2026-09-04T10:00:00Z", fromStatus: "ORDERED", toStatus: "CANCELLED", previousVersion: 2, version: 3, reason: `Grund ${id}`, previousExpectedDate: null, expectedDate: null, previousTotalAmount: null, totalAmount: null, lineChanges: [], parentOrderId: null, parentOrderNumber: null, followUpOrderId: null, followUpOrderNumber: null, dispatchId: null, dispatchChannel: null, recipient: null, snapshotHash: null, orderVersion: null, confirmationId: null, confirmationNumber: null, confirmationStatus: null, isCurrentRevision: null, deliveryStatus: null, deliveryAttempt: null, deliveryError: null, providerMessageId: null });
const setup = () => render(<DialogManagerProvider><ServerOrderHistoryDialog orderId="o1" label="BE-1" onClose={jest.fn()} /></DialogManagerProvider>);
function ObserveHistory({ orderId, label, onCommit }: { orderId: string; label: string; onCommit: (text: string) => void }) {
  useLayoutEffect(() => { onCommit(document.body.textContent ?? ''); });
  return <ServerOrderHistoryDialog orderId={orderId} label={label} onClose={jest.fn()} />;
}
describe("ServerOrderHistoryDialog", () => {
  beforeEach(() => jest.resetAllMocks());
  it("shows actor, status, revision and reason", async () => { jest.mocked(procurementApi.getOrderHistory).mockResolvedValue({ entries: [entry("1")], nextCursor: null }); setup(); await screen.findByText("Bestellung storniert"); expect(screen.getByText(/Status:/)).toHaveTextContent("Bestellt → Storniert"); expect(screen.getByText(/Bestellrevision:/)).toHaveTextContent("2 → 3"); expect(screen.getByText("Begründung: Grund 1")).toBeInTheDocument(); });
  it("shows the old and new expected delivery date", async () => { jest.mocked(procurementApi.getOrderHistory).mockResolvedValue({ entries: [{ ...entry("date"), action: "ORDER_EXPECTED_DATE_CHANGED", fromStatus: null, toStatus: null, previousExpectedDate: "2026-09-20", expectedDate: "2026-09-27" }], nextCursor: null }); setup(); await screen.findByText("Liefertermin geändert"); expect(screen.getByText(/Liefertermin:/)).toHaveTextContent("2026-09-20 → 2026-09-27"); });
  it("shows the commercial totals and whitelisted line changes", async () => { jest.mocked(procurementApi.getOrderHistory).mockResolvedValue({ entries: [{ ...entry("commercial"), action: "ORDER_COMMERCIAL_AMENDED", fromStatus: null, toStatus: null, previousTotalAmount: "100", totalAmount: "125", lineChanges: [{ purchaseOrderLineId: "l1", inventoryItemId: "i1", sku: "MAT-1", itemName: "Träger", previousQuantity: "2", quantity: "2.5", previousUnitPrice: "50", unitPrice: "50", previousTotalPrice: "100", totalPrice: "125" }] }], nextCursor: null }); setup(); await screen.findByText("Mengen und Preise geändert"); expect(screen.getByText(/Bestellwert netto:/)).toHaveTextContent("100 → 125"); expect(screen.getByText(/Träger: Menge/)).toHaveTextContent("2 → 2.5, Preis 50 → 50"); });
  it("shows a linked follow-up in the source history", async () => { jest.mocked(procurementApi.getOrderHistory).mockResolvedValue({ entries: [{ ...entry("follow-up"), action: "ORDER_FOLLOW_UP_CREATED", fromStatus: null, toStatus: null, followUpOrderId: "o2", followUpOrderNumber: "BE-2" }], nextCursor: null }); setup(); await screen.findByText("Nachbestellung angelegt"); expect(screen.getByText("Nachbestellung: BE-2")).toBeInTheDocument(); });
  it("shows dispatch proof and a confirmation for an older revision", async () => { jest.mocked(procurementApi.getOrderHistory).mockResolvedValue({ entries: [{ ...entry("dispatch"), action: "ORDER_DISPATCHED", dispatchId: "d1", dispatchChannel: "EMAIL", recipient: "orders@example.test", snapshotHash: "abc", orderVersion: 4 }, { ...entry("confirmation"), action: "SUPPLIER_ORDER_CONFIRMATION_RECORDED", dispatchId: "d1", confirmationId: "c1", confirmationNumber: "AB-1", confirmationStatus: "DEVIATION", orderVersion: 4, isCurrentRevision: false }], nextCursor: null }); setup(); await screen.findByText("Bestellrevision versendet"); expect(screen.getAllByText(/Versand: Revision 4/).find((element) => element.textContent?.includes("orders@example.test"))).toHaveTextContent("E-Mail · orders@example.test"); expect(screen.getByText(/Snapshot-Prüfsumme/)).toHaveTextContent("abc"); expect(screen.getByText(/Bestätigung AB-1/)).toHaveTextContent("Abweichung · ältere Bestellrevision"); });
  it("keeps loaded events when loading an older page fails", async () => { jest.mocked(procurementApi.getOrderHistory).mockResolvedValueOnce({ entries: [entry("1")], nextCursor: "1" }).mockRejectedValueOnce(new Error("offline")); setup(); fireEvent.click(await screen.findByRole("button", { name: "Ältere Einträge laden" })); await screen.findByRole("alert"); expect(screen.getByText("Begründung: Grund 1")).toBeInTheDocument(); expect(procurementApi.getOrderHistory).toHaveBeenLastCalledWith("o1", "1"); });
  it("distinguishes initial failure from an empty legacy history", async () => { jest.mocked(procurementApi.getOrderHistory).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ entries: [], nextCursor: null }); setup(); await screen.findByRole("alert"); expect(screen.queryByText(/Keine Einzelereignisse/)).not.toBeInTheDocument(); fireEvent.click(screen.getByRole("button", { name: "Historie erneut laden" })); await screen.findByText(/Keine Einzelereignisse/); });

  it('keeps order history actions outside the scrolling body with complete accessible instructions', async () => {
    jest.mocked(procurementApi.getOrderHistory).mockResolvedValue({ entries: [entry('1')], nextCursor: 'cursor-1' }); setup();
    const older = await screen.findByRole('button', { name: 'Ältere Einträge laden', exact: true });
    expect(older.closest('[data-dialog-frame]')).not.toBeNull(); expect(older.closest('[data-dialog-body]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Schließen', exact: true }).closest('[data-dialog-body]')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Bestellhistorie · BE-1', exact: true })).toHaveAccessibleDescription('Neueste Ereignisse zuerst. Die Ansicht ist nur lesend und zeigt ausschließlich freigegebene Auditfelder.');
    expect(screen.getByText('Neueste Ereignisse zuerst. Die Ansicht ist nur lesend und zeigt ausschließlich freigegebene Auditfelder.').closest('[data-dialog-body]')).not.toBeNull();
    expect(screen.getByRole('list', { name: 'Dokumentierter Bestellverlauf', exact: true })).toHaveAttribute('aria-busy', 'false');
  });

  it('focuses an older-page failure before retained order events and retries the same cursor without duplicates', async () => {
    jest.mocked(procurementApi.getOrderHistory).mockResolvedValueOnce({ entries: [entry('1')], nextCursor: 'cursor-1' }).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ entries: [entry('1'), entry('2')], nextCursor: null });
    setup(); fireEvent.click(await screen.findByRole('button', { name: 'Ältere Einträge laden', exact: true }));
    const error = await screen.findByRole('alert'); await waitFor(() => expect(error).toHaveFocus());
    expect(error.compareDocumentPosition(screen.getByText('Begründung: Grund 1')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Historie erneut laden', exact: true })); await screen.findByText('Begründung: Grund 2');
    expect(screen.getAllByText('Begründung: Grund 1')).toHaveLength(1); expect(procurementApi.getOrderHistory).toHaveBeenLastCalledWith('o1', 'cursor-1'); expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('never commits a previous order history under a new order label', async () => {
    jest.mocked(procurementApi.getOrderHistory).mockResolvedValueOnce({ entries: [entry('first')], nextCursor: 'first-cursor' }).mockImplementationOnce(() => new Promise(() => undefined));
    const seen: string[] = [], onCommit = (text: string) => { seen.push(text); };
    const view = render(<DialogManagerProvider><ObserveHistory orderId="o1" label="BE-1" onCommit={onCommit} /></DialogManagerProvider>);
    await screen.findByText('Begründung: Grund first'); seen.length = 0;
    view.rerender(<DialogManagerProvider><ObserveHistory orderId="o2" label="BE-2" onCommit={onCommit} /></DialogManagerProvider>);
    expect(seen).toHaveLength(1); expect(seen.every(value => !value.includes('Grund first'))).toBe(true);
    await screen.findByRole('dialog', { name: 'Bestellhistorie · BE-2', exact: true });
    expect(screen.queryByText('Begründung: Grund first')).not.toBeInTheDocument(); expect(screen.queryByRole('button', { name: 'Ältere Einträge laden' })).not.toBeInTheDocument();
  });

  it.each(['Schließen', 'Dialog schließen', 'Escape'])('allows closing a pending order history read without a discard prompt through %s', async way => {
    jest.mocked(procurementApi.getOrderHistory).mockImplementation(() => new Promise(() => undefined));
    const close = jest.fn(), confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      render(<DialogManagerProvider><ServerOrderHistoryDialog orderId="o1" label="BE-1" onClose={close} /></DialogManagerProvider>);
      await screen.findByRole('status');
      if (way === 'Escape') fireEvent.keyDown(document, { key: 'Escape' }); else fireEvent.click(screen.getByRole('button', { name: way, exact: true }));
      expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled();
    } finally { confirm.mockRestore(); }
  });

  it('keeps multiline audit reasons and delivery errors readable without changing dispatch or confirmation evidence', async () => {
    jest.mocked(procurementApi.getOrderHistory).mockResolvedValue({ entries: [{ ...entry('1'), reason: 'Erste Zeile\nZweite Zeile', action: 'ORDER_EMAIL_FAILED', dispatchId: 'dispatch-1', dispatchChannel: 'EMAIL', recipient: 'orders@example.test', orderVersion: 7, deliveryStatus: 'FAILED', deliveryAttempt: 2, deliveryError: 'Erster Fehler\nZweiter Fehler', providerMessageId: 'message-123', snapshotHash: 'a'.repeat(64), confirmationNumber: 'AB-123', confirmationStatus: 'DEVIATION', isCurrentRevision: false, parentOrderId: 'parent-1', parentOrderNumber: 'BE-ALT', followUpOrderId: 'next-1', followUpOrderNumber: 'BE-NEU' }], nextCursor: null });
    setup(); await screen.findByText('E-Mail-Versand fehlgeschlagen');
    expect(screen.getByText('Begründung: Erste Zeile Zweite Zeile')).toHaveClass('whitespace-pre-wrap'); expect(screen.getByText('Fehler: Erster Fehler Zweiter Fehler')).toHaveClass('whitespace-pre-wrap');
    expect(screen.getByText(/Versand: Revision 7/)).toHaveTextContent('E-Mail · orders@example.test'); expect(screen.getByText(/Zustand:/)).toHaveTextContent('FAILED · Versuch 2');
    expect(screen.getByText(/Mailserver-ID:/)).toHaveTextContent('message-123'); expect(screen.getByText(/Snapshot-Prüfsumme:/)).toHaveTextContent('a'.repeat(64));
    expect(screen.getByText(/Bestätigung AB-123/)).toHaveTextContent('Abweichung · ältere Bestellrevision'); expect(screen.getByText('Ausgangsbestellung: BE-ALT')).toBeInTheDocument(); expect(screen.getByText('Nachbestellung: BE-NEU')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /versenden|freigeben|speichern/i })).not.toBeInTheDocument();
  });

  it('does not display an invalid order audit timestamp as a real date', async () => {
    jest.mocked(procurementApi.getOrderHistory).mockResolvedValue({ entries: [{ ...entry('1'), occurredAt: 'invalid' }], nextCursor: null }); setup(); await screen.findByText('Bestellung storniert');
    expect(screen.getByText(/Bearbeiter-ID:/)).toHaveTextContent('Zeitpunkt nicht verfügbar'); expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument();
  });

  it('locks repeated older-page reads while preserving the visible order history', async () => {
    let finish!: (page: ProcurementPurchaseOrderHistory) => void;
    jest.mocked(procurementApi.getOrderHistory).mockResolvedValueOnce({ entries: [entry('1')], nextCursor: 'cursor-1' }).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    setup(); const older = await screen.findByRole('button', { name: 'Ältere Einträge laden', exact: true }); fireEvent.click(older); fireEvent.click(older);
    await waitFor(() => expect(procurementApi.getOrderHistory).toHaveBeenCalledTimes(2)); expect(older).toBeDisabled(); expect(screen.getByText('Begründung: Grund 1')).toBeInTheDocument();
    await act(async () => finish({ entries: [entry('2')], nextCursor: null })); expect(screen.getByText('Begründung: Grund 2')).toBeInTheDocument();
  });

  it.each(['success', 'failure'])('ignores late order history %s after unmount', async outcome => {
    let finish!: (page: ProcurementPurchaseOrderHistory) => void, fail!: (error: Error) => void;
    jest.mocked(procurementApi.getOrderHistory).mockImplementationOnce(() => new Promise((resolve, reject) => { finish = resolve; fail = reject; }));
    const close = jest.fn(), view = render(<DialogManagerProvider><ServerOrderHistoryDialog orderId="o1" label="BE-1" onClose={close} /></DialogManagerProvider>);
    await waitFor(() => expect(procurementApi.getOrderHistory).toHaveBeenCalledTimes(1)); view.unmount();
    await act(async () => { if (outcome === 'success') finish({ entries: [entry('late')], nextCursor: null }); else fail(new Error('late')); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(close).not.toHaveBeenCalled(); expect(procurementApi.getOrderHistory).toHaveBeenCalledTimes(1);
  });

  it('loads order history after StrictMode effect replay without keeping a stale lock', async () => {
    jest.mocked(procurementApi.getOrderHistory).mockResolvedValue({ entries: [entry('strict')], nextCursor: null });
    render(<StrictMode><DialogManagerProvider><ServerOrderHistoryDialog orderId="o1" label="BE-1" onClose={jest.fn()} /></DialogManagerProvider></StrictMode>);
    await screen.findByText('Begründung: Grund strict'); expect(screen.getByRole('list', { name: 'Dokumentierter Bestellverlauf', exact: true })).toHaveAttribute('aria-busy', 'false'); expect(procurementApi.getOrderHistory).toHaveBeenCalledTimes(1);
  });
});
