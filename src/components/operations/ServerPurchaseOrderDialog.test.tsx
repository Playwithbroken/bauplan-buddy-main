import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ServerPurchaseOrderDialog from "@/components/operations/ServerPurchaseOrderDialog";
import { ServerProcurementView } from "@/components/operations/OperationsBoard";
jest.mock('@/components/operations/ServerDeliveryNotesPanel', () => ({ __esModule: true, default: () => null }));
import { DialogManagerProvider } from "@/contexts/DialogManagerContext";
import { procurementApi, type ProcurementOrderOptions } from "@/services/api/procurement.api";

jest.mock("@/utils/env", () => ({ getEnvVar: jest.fn() }));
jest.mock("@/services/api/procurement.api", () => ({
  procurementApi: { getOrderOptions: jest.fn(), createOrder: jest.fn(), getOverview: jest.fn(), getDocumentInboxPage: jest.fn(), getDocumentInboxEmails: jest.fn() },
}));
const options: ProcurementOrderOptions = {
  suppliers: [{ id: "supplier-1", name: "Baustoffe", code: "L-1" }],
  projects: [{ id: "project-1", name: "Neubau", number: "P-1", deliveryAddress: "Montageweg 9, 14467 Potsdam, DE" }],
  inventoryItems: [
    { id: "item-1", name: "Träger", sku: "T-1", unit: "m", unitPrice: "5" },
    { id: "item-2", name: "Platten", sku: "P-1", unit: "St", unitPrice: "10" },
  ],
};
const setup = (save = jest.fn().mockResolvedValue(undefined), source = options, close = jest.fn()) => {
  render(<DialogManagerProvider><ServerPurchaseOrderDialog options={source} onClose={close} onSave={save} /></DialogManagerProvider>);
  return save;
};
const change = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fill = () => { change("Lieferant", "supplier-1"); change("Artikel 1", "item-1"); change("Menge 1", "2,125"); };
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Bestellung zur Freigabe anlegen" }));

describe("ServerPurchaseOrderDialog", () => {
  afterEach(() => jest.restoreAllMocks());
  it('guards footer cancellation and custom added rows, but allows clean or saved forms to close', async () => {
    const close = jest.fn(); const confirm = jest.spyOn(window, 'confirm').mockReturnValue(false);
    setup(undefined, options, close);
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled(); close.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Position hinzufügen' }));
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(close).not.toHaveBeenCalled(); expect(confirm).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Position 2 entfernen' }));
    fill(); submit();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Schließen' })).toBeEnabled());
    confirm.mockClear(); fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(close).toHaveBeenCalledTimes(1); expect(confirm).not.toHaveBeenCalled();
  });
  it("requires an explicit supplier and line without assuming project or delivery date", () => {
    const save = setup();
    expect(screen.getByLabelText("Zuordnung")).toHaveValue("");
    expect(screen.getByLabelText("Gewünschter Liefertermin")).toHaveValue("");
    expect(screen.getByLabelText("Menge 1")).toHaveValue("");
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent("aktiven Lieferanten");
    expect(save).not.toHaveBeenCalled();
  });
  it("creates a company order with decimal quantities and no local project identifier", async () => {
    const save = setup();
    fill();
    expect(screen.getByLabelText("Nettopreis 1")).toHaveValue("5");
    expect(screen.getByText(/Nettosumme/)).toHaveTextContent("10,63");
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith({ supplierId: "supplier-1", priority: "MEDIUM", currency: "EUR", lines: [{ inventoryItemId: "item-1", quantity: 2.125, unitPrice: 5 }] }));
  });
  it("creates a project order with multiple lines, actual prices, date and trimmed metadata", async () => {
    const save = setup();
    fill();
    change("Zuordnung", "project-1");
    expect(screen.getByLabelText("Lieferadresse")).toHaveValue("Montageweg 9, 14467 Potsdam, DE");
    change("Nettopreis 1", "5,1234");
    change("Gewünschter Liefertermin", "2026-09-20");
    change("Kostenstelle", " K-2 ");
    change("Bestellnotiz", " Baustelle Nord ");
    change("Priorität", "HIGH");
    fireEvent.click(screen.getByRole("button", { name: "Position hinzufügen" }));
    change("Artikel 2", "item-2"); change("Menge 2", "3"); change("Nettopreis 2", "0");
    submit();
    await waitFor(() => expect(save).toHaveBeenCalledWith({ supplierId: "supplier-1", projectId: "project-1", priority: "HIGH", currency: "EUR", expectedDate: "2026-09-20", costCenter: "K-2", deliveryAddress: "Montageweg 9, 14467 Potsdam, DE", notes: "Baustelle Nord", lines: [
      { inventoryItemId: "item-1", quantity: 2.125, unitPrice: 5.1234 },
      { inventoryItemId: "item-2", quantity: 3, unitPrice: 0 },
    ] }));
  });
  it.each([["Menge 1", "0"], ["Menge 1", "-1"], ["Menge 1", "1.0001"], ["Menge 1", "Infinity"], ["Nettopreis 1", "-1"], ["Nettopreis 1", "1.00001"], ["Nettopreis 1", "NaN"], ["Nettopreis 1", ""]])("rejects invalid %s = %s", (label, value) => {
    const save = setup(); fill(); change(label, value); submit();
    expect(save).not.toHaveBeenCalled(); expect(screen.getByRole("alert")).toHaveTextContent("vollständige Positionen");
  });
  it("requires at least one line after removal", () => {
    const save = setup(); fill();
    fireEvent.click(screen.getByRole("button", { name: "Position 1 entfernen" })); submit();
    expect(save).not.toHaveBeenCalled(); expect(screen.getByRole("alert")).toHaveTextContent("vollständige Positionen");
  });
  it("does not silently merge duplicate material lines", () => {
    const save = setup(); fill();
    fireEvent.click(screen.getByRole("button", { name: "Position hinzufügen" }));
    change("Artikel 2", "item-1"); change("Menge 2", "1"); submit();
    expect(screen.getByRole("alert")).toHaveTextContent("nur einmal"); expect(save).not.toHaveBeenCalled();
  });
  it("blocks creation when central master data is missing", () => {
    setup(undefined, { ...options, suppliers: [] });
    expect(screen.getByRole("alert")).toHaveTextContent("Serverbestand");
    expect(screen.getByRole("button", { name: "Bestellung zur Freigabe anlegen" })).toBeDisabled();
  });
  it("prevents repeated submissions while pending and after success", async () => {
    let finish!: () => void;
    const save = setup(jest.fn(() => new Promise<void>((resolve) => { finish = resolve; })));
    fill(); submit();
    fireEvent.submit(screen.getByRole("button", { name: "Wird angelegt…" }).closest("form")!);
    expect(save).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Schließen" })).toBeDisabled();
    await act(async () => { finish(); });
    expect(screen.getByRole("button", { name: "Bestellung zur Freigabe anlegen" })).toBeDisabled();
  });
  it("retains values but locks creation after an unconfirmed result", async () => {
    const save = setup(jest.fn().mockRejectedValue(new Error("lost response")));
    fill(); submit();
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Menge 1")).toHaveValue("2,125");
    expect(screen.getByRole("button", { name: "Bestellung zur Freigabe anlegen" })).toBeDisabled();
  });
});

describe("central order integration", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(procurementApi.getDocumentInboxPage).mockImplementation(() => new Promise(() => undefined));
    jest.mocked(procurementApi.getDocumentInboxEmails).mockImplementation(() => new Promise(() => undefined));
  });
  const overview = { purchaseOrders: [], goodsReceipts: [], supplierInvoices: [] };
  const view = (role: "Admin" | "Projektleitung" | "Team" = "Projektleitung", mode: "server-write" | "server-readonly" = "server-write") => {
    const changed = jest.fn();
    render(<DialogManagerProvider><ServerProcurementView overview={overview} runtimeMode={mode} currentUserRole={role} onOverviewChange={changed} /></DialogManagerProvider>);
    return changed;
  };
  const open = async () => {
    jest.mocked(procurementApi.getOrderOptions).mockResolvedValue(options);
    fireEvent.click(screen.getByRole("button", { name: "Zentrale Bestellung anlegen" }));
    await screen.findByRole("dialog"); fill();
  };
  it("loads central options, creates and refreshes without automatically approving", async () => {
    jest.mocked(procurementApi.createOrder).mockResolvedValue({ id: "new-order", status: "PENDING_APPROVAL" } as never);
    jest.mocked(procurementApi.getOverview).mockResolvedValue(overview);
    const changed = view(); await open(); submit();
    await waitFor(() => expect(changed).toHaveBeenCalledWith(overview));
    expect(procurementApi.getOrderOptions).toHaveBeenCalledWith({ retries: 0 });
    expect(procurementApi.createOrder).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
  it("does not open a local fallback when central options fail", async () => {
    jest.mocked(procurementApi.getOrderOptions).mockRejectedValue(new Error("offline"));
    view(); fireEvent.click(screen.getByRole("button", { name: "Zentrale Bestellung anlegen" }));
    await screen.findByText(/Bestellstammdaten konnten nicht geladen/);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument(); expect(procurementApi.createOrder).not.toHaveBeenCalled();
  });
  it("distinguishes acknowledged creation from refresh failure", async () => {
    jest.mocked(procurementApi.createOrder).mockResolvedValue({ id: "new-order" } as never);
    jest.mocked(procurementApi.getOverview).mockRejectedValue(new Error("offline"));
    view(); await open(); submit();
    await screen.findByText(/Bestellung gespeichert, Übersicht nicht aktualisiert/);
    expect(screen.getByRole("button", { name: "Zentrale Bestellung anlegen" })).toBeDisabled();
    expect(procurementApi.createOrder).toHaveBeenCalledTimes(1);
  });
  it("requires reloading after unknown creation outcome", async () => {
    jest.mocked(procurementApi.createOrder).mockRejectedValue(new Error("offline"));
    jest.mocked(procurementApi.getOverview).mockResolvedValue(overview);
    view(); await open(); submit(); await screen.findByRole("alert");
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Schließen" })); confirm.mockRestore();
    expect(screen.getByRole("button", { name: "Zentrale Bestellung anlegen" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Serverbestand neu laden" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Zentrale Bestellung anlegen" })).toBeEnabled());
    expect(procurementApi.createOrder).toHaveBeenCalledTimes(1);
  });
  it.each([["Team", "server-write"], ["Admin", "server-readonly"]] as const)("hides creation for %s in %s", (role, mode) => {
    view(role, mode); expect(screen.queryByRole("button", { name: "Zentrale Bestellung anlegen" })).not.toBeInTheDocument();
    expect(procurementApi.getOrderOptions).not.toHaveBeenCalled();
  });
});
