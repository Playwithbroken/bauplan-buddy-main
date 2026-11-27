import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode, useLayoutEffect } from "react";
import ServerInvoiceHistoryDialog from "@/components/operations/ServerInvoiceHistoryDialog";
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import { procurementApi, type ProcurementSupplierInvoiceHistory } from "@/services/api/procurement.api";

jest.mock("@/services/api/procurement.api", () => ({ procurementApi: { getSupplierInvoiceHistory: jest.fn() } }));
const entry = (id: string): ProcurementSupplierInvoiceHistory["entries"][number] => ({
  id, action: "SUPPLIER_INVOICE_REJECTED", actorId: "manager-1", actorRole: "MANAGER", occurredAt: "2026-09-04T10:00:00.000Z",
  fromStatus: "PENDING_REVIEW", toStatus: "REJECTED", previousVersion: 3, version: 4,
  savedMatchStatus: "BLOCKED", currentMatchStatus: "BLOCKED", reason: `Grund ${id}`, orderVersion: null, priceDeviationOverride: null,
});
const setup = (invoiceId = "invoice-1") => render(<DialogManagerProvider><ServerInvoiceHistoryDialog invoiceId={invoiceId} label="RE-1" onClose={jest.fn()} /></DialogManagerProvider>);
function ObserveHistory({ invoiceId, label, onCommit }: { invoiceId: string; label: string; onCommit: (text: string) => void }) {
  useLayoutEffect(() => { onCommit(document.body.textContent ?? ''); });
  return <ServerInvoiceHistoryDialog invoiceId={invoiceId} label={label} onClose={jest.fn()} />;
}

describe("ServerInvoiceHistoryDialog", () => {
  beforeEach(() => jest.resetAllMocks());

  it("shows actor, status, revision and rejection reason", async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValue({ entries: [entry("1")], nextCursor: null });
    setup();
    await screen.findByText("Rechnung abgelehnt");
    expect(screen.getByText(/Bearbeiter-ID/)).toHaveTextContent("manager-1");
    expect(screen.getByText(/Status:/)).toHaveTextContent("Zur Prüfung → Abgelehnt");
    expect(screen.getByText(/Belegrevision:/)).toHaveTextContent("3 → 4");
    expect(screen.getByText("Begründung: Grund 1")).toBeInTheDocument();
  });

  it("shows previous and new projects with the recorded reason", async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValue({
      entries: [{ ...entry("1"), action: "SUPPLIER_INVOICE_DIRECT_PROJECT_CHANGED", toStatus: "PENDING_REVIEW",
        savedMatchStatus: null, currentMatchStatus: null, reason: "Einsatzort bestätigt", previousProject: { id: "p1", number: "BV-1", name: "Werkstatt" },
        project: { id: "p2", number: "BV-2", name: "Montage" } }], nextCursor: null,
    });
    setup();
    expect(await screen.findByText("Bauvorhaben korrigiert")).toBeVisible();
    expect(screen.getByText("Bisher: BV-1 · Werkstatt")).toBeVisible();
    expect(screen.getByText("Neu: BV-2 · Montage")).toBeVisible();
    expect(screen.getByText("Begründung: Einsatzort bestätigt")).toBeVisible();
  });

  it("shows approval recheck governance without raw audit payload", async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValue({ entries: [{ ...entry("1"), action: "SUPPLIER_INVOICE_APPROVED", toStatus: "APPROVED", currentMatchStatus: "REVIEW_REQUIRED", reason: null, orderVersion: 9, priceDeviationOverride: true }], nextCursor: null });
    setup();
    await screen.findByText("Rechnung freigegeben");
    expect(screen.getByText(/Prüfstatus:/)).toHaveTextContent("Gesperrt → Preisprüfung erforderlich");
    expect(screen.getByText("Geprüfte Bestellrevision: 9")).toBeInTheDocument();
    expect(screen.getByText("Admin-Entscheidung zur Preisabweichung: Ja")).toBeInTheDocument();
    expect(screen.queryByText(/payload/i)).not.toBeInTheDocument();
  });

  it("loads older pages and keeps the first page after a failure", async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValueOnce({ entries: [entry("1")], nextCursor: "1" }).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ entries: [entry("2")], nextCursor: null });
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Ältere Einträge laden" }));
    await screen.findByRole("alert");
    expect(screen.getByText("Begründung: Grund 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Historie erneut laden" }));
    await screen.findByText("Begründung: Grund 2");
    expect(procurementApi.getSupplierInvoiceHistory).toHaveBeenLastCalledWith("invoice-1", "1");
  });

  it("does not claim an empty history when the initial request failed", async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ entries: [], nextCursor: null });
    setup();
    await screen.findByRole("alert");
    expect(screen.queryByText(/Keine Einzelereignisse/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Historie erneut laden" }));
    await screen.findByText(/Keine Einzelereignisse/);
  });

  it("ignores a late response after switching invoices", async () => {
    let resolveFirst!: (page: ProcurementSupplierInvoiceHistory) => void;
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; })).mockResolvedValueOnce({ entries: [entry("second")], nextCursor: null });
    const view = setup();
    await waitFor(() => expect(procurementApi.getSupplierInvoiceHistory).toHaveBeenCalledTimes(1));
    view.rerender(<DialogManagerProvider><ServerInvoiceHistoryDialog invoiceId="invoice-2" label="RE-2" onClose={jest.fn()} /></DialogManagerProvider>);
    await screen.findByText("Begründung: Grund second");
    await act(async () => { resolveFirst({ entries: [entry("first")], nextCursor: null }); });
    expect(screen.queryByText("Begründung: Grund first")).not.toBeInTheDocument();
  });

  it('keeps history actions outside the scrolling body and the full instructions accessible', async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValue({ entries: [entry('1')], nextCursor: 'cursor-1' });
    setup();
    const older = await screen.findByRole('button', { name: 'Ältere Einträge laden', exact: true });
    expect(older.closest('[data-dialog-frame]')).not.toBeNull();
    expect(older.closest('[data-dialog-body]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Schließen', exact: true }).closest('[data-dialog-body]')).toBeNull();
    const dialog = screen.getByRole('dialog', { name: 'Rechnungshistorie · RE-1', exact: true });
    expect(dialog).toHaveAccessibleDescription('Neueste Ereignisse zuerst. Die Ansicht ist nur lesend und zeigt ausschließlich freigegebene Auditfelder.');
    expect(screen.getByText('Neueste Ereignisse zuerst. Die Ansicht ist nur lesend und zeigt ausschließlich freigegebene Auditfelder.').closest('[data-dialog-body]')).not.toBeNull();
    expect(screen.getByRole('list', { name: 'Dokumentierter Rechnungsverlauf', exact: true })).toHaveAttribute('aria-busy', 'false');
  });

  it('focuses an older-page error before the retained history without advancing the cursor', async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValueOnce({ entries: [entry('1')], nextCursor: 'cursor-1' }).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ entries: [entry('1'), entry('2')], nextCursor: null });
    setup(); fireEvent.click(await screen.findByRole('button', { name: 'Ältere Einträge laden', exact: true }));
    const error = await screen.findByRole('alert');
    await waitFor(() => expect(error).toHaveFocus());
    expect(error.compareDocumentPosition(screen.getByText('Begründung: Grund 1')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Historie erneut laden', exact: true }));
    await screen.findByText('Begründung: Grund 2');
    expect(screen.getAllByText('Begründung: Grund 1')).toHaveLength(1);
    expect(procurementApi.getSupplierInvoiceHistory).toHaveBeenLastCalledWith('invoice-1', 'cursor-1');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('does not render a previous invoice history even briefly under a new label', async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValueOnce({ entries: [entry('first')], nextCursor: 'first-cursor' }).mockImplementationOnce(() => new Promise(() => undefined));
    const seen: string[] = [];
    const onCommit = (text: string) => { seen.push(text); };
    const view = render(<DialogManagerProvider><ObserveHistory invoiceId="invoice-1" label="RE-1" onCommit={onCommit} /></DialogManagerProvider>);
    await screen.findByText('Begründung: Grund first'); seen.length = 0;
    // A layout effect observes the committed DOM before passive clearing effects.
    view.rerender(<DialogManagerProvider><ObserveHistory invoiceId="invoice-2" label="RE-2" onCommit={onCommit} /></DialogManagerProvider>);
    expect(seen).toHaveLength(1);
    expect(seen.every(value => !value.includes('Grund first'))).toBe(true);
    await screen.findByRole('dialog', { name: 'Rechnungshistorie · RE-2', exact: true });
    expect(screen.queryByText('Begründung: Grund first')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ältere Einträge laden' })).not.toBeInTheDocument();
  });

  it.each(['Schließen', 'Dialog schließen', 'Escape'])('allows closing a pending read without a discard prompt through %s', async way => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockImplementation(() => new Promise(() => undefined));
    const close = jest.fn(), confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    try {
      render(<DialogManagerProvider><ServerInvoiceHistoryDialog invoiceId="invoice-1" label="RE-1" onClose={close} /></DialogManagerProvider>);
      await screen.findByRole('status');
      if (way === 'Escape') fireEvent.keyDown(document, { key: 'Escape' }); else fireEvent.click(screen.getByRole('button', { name: way, exact: true }));
      expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled();
    } finally { confirm.mockRestore(); }
  });

  it('keeps multiline reasons and original filenames as complete wrapping readouts', async () => {
    const reason = 'Erste Zeile\nZweite Zeile mit Prüfung', fileName = 'Originalrechnung-Nord-ABCDEFGHIJKLMNOPQRSTUVWXYZ.pdf';
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValue({ entries: [{ ...entry('1'), reason, originalFileName: fileName, originalByteSize: 123, originalSha256: 'a'.repeat(64) }], nextCursor: null });
    setup(); await screen.findByText('Rechnung abgelehnt');
    expect(screen.getByText('Begründung: Erste Zeile Zweite Zeile mit Prüfung')).toHaveClass('whitespace-pre-wrap');
    expect(screen.getByText(/Original: Originalrechnung-Nord/)).toHaveTextContent(fileName);
    expect(screen.getByText(/SHA-256:/)).toHaveTextContent('a'.repeat(64));
    expect(screen.queryByRole('button', { name: /freigeben|bezahlt markieren|speichern/i })).not.toBeInTheDocument();
  });

  it('does not display an invalid audit timestamp as a real date', async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValue({ entries: [{ ...entry('1'), occurredAt: 'invalid' }], nextCursor: null });
    setup(); await screen.findByText('Rechnung abgelehnt');
    expect(screen.getByText(/Bearbeiter-ID:/)).toHaveTextContent('Zeitpunkt nicht verfügbar');
    expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument();
  });

  it('locks repeated older-page reads and preserves the current entries while waiting', async () => {
    let finish!: (page: ProcurementSupplierInvoiceHistory) => void;
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValueOnce({ entries: [entry('1')], nextCursor: 'cursor-1' }).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    setup(); const older = await screen.findByRole('button', { name: 'Ältere Einträge laden', exact: true });
    fireEvent.click(older); fireEvent.click(older);
    await waitFor(() => expect(procurementApi.getSupplierInvoiceHistory).toHaveBeenCalledTimes(2));
    expect(older).toBeDisabled(); expect(screen.getByText('Begründung: Grund 1')).toBeInTheDocument();
    await act(async () => finish({ entries: [entry('2')], nextCursor: null }));
    expect(screen.getByText('Begründung: Grund 2')).toBeInTheDocument();
  });

  it.each(['success', 'failure'])('ignores a late %s after unmount', async outcome => {
    let finish!: (page: ProcurementSupplierInvoiceHistory) => void, fail!: (error: Error) => void;
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockImplementationOnce(() => new Promise((resolve, reject) => { finish = resolve; fail = reject; }));
    const close = jest.fn(); const view = render(<DialogManagerProvider><ServerInvoiceHistoryDialog invoiceId="invoice-1" label="RE-1" onClose={close} /></DialogManagerProvider>);
    await waitFor(() => expect(procurementApi.getSupplierInvoiceHistory).toHaveBeenCalledTimes(1)); view.unmount();
    await act(async () => { if (outcome === 'success') finish({ entries: [entry('late')], nextCursor: null }); else fail(new Error('late')); });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(); expect(close).not.toHaveBeenCalled();
    expect(procurementApi.getSupplierInvoiceHistory).toHaveBeenCalledTimes(1);
  });

  it('loads after StrictMode effect replay without keeping a stale in-flight lock', async () => {
    jest.mocked(procurementApi.getSupplierInvoiceHistory).mockResolvedValue({ entries: [entry('strict')], nextCursor: null });
    render(<StrictMode><DialogManagerProvider><ServerInvoiceHistoryDialog invoiceId="invoice-1" label="RE-1" onClose={jest.fn()} /></DialogManagerProvider></StrictMode>);
    await screen.findByText('Begründung: Grund strict');
    expect(screen.getByRole('list', { name: 'Dokumentierter Rechnungsverlauf', exact: true })).toHaveAttribute('aria-busy', 'false');
    expect(procurementApi.getSupplierInvoiceHistory).toHaveBeenCalledTimes(1);
  });
});
