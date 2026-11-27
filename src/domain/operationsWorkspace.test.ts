import { recordGoodsReceiptInWorkspace } from "@/domain/operationsWorkspace";
import type { LocalWorkspace } from "@/domain/workspace";

describe("operations workspace commands", () => {
  it("posts only the received quantity into project actual costs", () => {
    const store = {
      projects: [{
        id: "PRJ-1",
        projectPhases: [{ id: "PHA-1" }],
      }],
      purchaseOrders: [{
        id: "PO-1",
        number: "BE-2026-0001",
        scope: "project",
        projectId: "PRJ-1",
        supplierName: "Stahlhandel",
        status: "ordered",
        lines: [{
          id: "POL-1",
          description: "Stahlprofil",
          quantity: 10,
          unit: "m",
          unitPrice: 100,
          receivedQuantity: 0,
          projectPhaseId: "PHA-1",
        }],
      }],
      goodsReceipts: [],
      projectDirectCostEntries: [],
    } as unknown as LocalWorkspace;

    const result = recordGoodsReceiptInWorkspace(store, {
      purchaseOrderId: "PO-1",
      supplierDeliveryNoteNumber: "LS-1",
      receivedBy: "Test",
      notes: "",
      lines: [{ purchaseOrderLineId: "POL-1", quantity: 4 }],
    }, "Test", new Date("2026-08-28T10:00:00.000Z"));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.store.purchaseOrders[0]).toMatchObject({
      status: "partially_received",
      lines: [expect.objectContaining({ receivedQuantity: 4 })],
    });
    expect(result.store.projectDirectCostEntries[0]).toMatchObject({
      netAmount: 400,
      reference: "BE-2026-0001/WE-2026-0001",
    });
  });
});
