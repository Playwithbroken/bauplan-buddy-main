import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import ServerMasterDataHistory from "@/components/operations/ServerMasterDataHistory";
import { procurementApi, type ProcurementMasterDataHistory } from "@/services/api/procurement.api";

jest.mock("@/services/api/procurement.api", () => ({ procurementApi: { getMasterDataHistory: jest.fn() } }));
const entry = (id: string): ProcurementMasterDataHistory["entries"][number] => ({
  id, action: "INVENTORY_PRICE_CHANGED", actorId: "admin-1", actorRole: "ADMIN", occurredAt: "2026-09-03T10:00:00.000Z", fromValue: "5", toValue: "6.1234", reason: `Grund ${id}`,
});
const setup = () => render(<ServerMasterDataHistory kind="item" entityId="i1" label="A-1" onClose={jest.fn()} />);
describe("ServerMasterDataHistory", () => {
  beforeEach(() => jest.resetAllMocks());
  it("shows the stored actor, old/new values and reason", async () => {
    jest.mocked(procurementApi.getMasterDataHistory).mockResolvedValue({ entries: [entry("1")], nextCursor: null }); setup();
    await screen.findByText("Artikelpreis geändert");
    expect(screen.getByText(/Bearbeiter-ID/)).toHaveTextContent("admin-1");
    expect(screen.getByText(/Vorher/)).toHaveTextContent("5 → Nachher: 6.1234");
    expect(screen.getByText("Begründung: Grund 1")).toBeInTheDocument();
    expect(procurementApi.getMasterDataHistory).toHaveBeenCalledWith("item", "i1", undefined);
  });
  it("loads earlier pages and preserves existing entries after a page failure", async () => {
    jest.mocked(procurementApi.getMasterDataHistory).mockResolvedValueOnce({ entries: [entry("1")], nextCursor: "1" }).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ entries: [entry("2")], nextCursor: null });
    setup(); fireEvent.click(await screen.findByRole("button", { name: "Ältere Einträge laden" }));
    await screen.findByRole("alert"); expect(screen.getByText("Begründung: Grund 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Historie erneut laden" }));
    await screen.findByText("Begründung: Grund 2"); expect(screen.getAllByText("Artikelpreis geändert")).toHaveLength(2);
    expect(procurementApi.getMasterDataHistory).toHaveBeenLastCalledWith("item", "i1", "1");
    expect(screen.queryByRole("button", { name: "Ältere Einträge laden" })).not.toBeInTheDocument();
  });
  it("retries an initial read failure without claiming an empty history", async () => {
    jest.mocked(procurementApi.getMasterDataHistory).mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce({ entries: [], nextCursor: null }); setup();
    await screen.findByRole("alert"); expect(screen.queryByText(/Keine protokollierten/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Historie erneut laden" })); await screen.findByText(/Keine protokollierten Ereignisse/);
  });
  it("does not invent missing historical values or creation prices", async () => {
    jest.mocked(procurementApi.getMasterDataHistory).mockResolvedValue({ entries: [{ ...entry("1"), fromValue: null, toValue: "0", reason: null }, { ...entry("2"), action: "INVENTORY_ITEM_CREATED", fromValue: null, toValue: null, reason: null }], nextCursor: null }); setup();
    await screen.findByText("Artikel angelegt"); expect(screen.getAllByText(/Vorher:/)).toHaveLength(1);
    expect(screen.getByText(/Vorher:/)).toHaveTextContent("Nicht dokumentiert → Nachher: 0"); expect(screen.getByText("Begründung: Nicht dokumentiert")).toBeInTheDocument();
  });
  it("ignores a late response after switching to another entity", async () => {
    let resolveFirst!: (page: ProcurementMasterDataHistory) => void;
    jest.mocked(procurementApi.getMasterDataHistory).mockImplementationOnce(() => new Promise((resolve) => { resolveFirst = resolve; })).mockResolvedValueOnce({ entries: [entry("second")], nextCursor: null });
    const view = setup(); await waitFor(() => expect(procurementApi.getMasterDataHistory).toHaveBeenCalledTimes(1));
    view.rerender(<ServerMasterDataHistory kind="item" entityId="i2" label="A-2" onClose={jest.fn()} />);
    await screen.findByText("Begründung: Grund second");
    await act(async () => { resolveFirst({ entries: [entry("first")], nextCursor: null }); });
    expect(screen.queryByText("Begründung: Grund first")).not.toBeInTheDocument();
  });
  it("prevents repeated page requests while a page is pending", async () => {
    let finish!: (page: ProcurementMasterDataHistory) => void;
    jest.mocked(procurementApi.getMasterDataHistory).mockResolvedValueOnce({ entries: [entry("1")], nextCursor: "1" }).mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; })); setup();
    const more = await screen.findByRole("button", { name: "Ältere Einträge laden" }); fireEvent.click(more); fireEvent.click(more);
    await waitFor(() => expect(procurementApi.getMasterDataHistory).toHaveBeenCalledTimes(2));
    await act(async () => { finish({ entries: [entry("2")], nextCursor: null }); });
  });
});
