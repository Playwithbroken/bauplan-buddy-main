import { buildProjectProcurementControlling } from "@/domain/projectProcurementControlling";
import type { PurchaseOrder } from "@/domain/operations";
import type { ProjectDirectCostEntry } from "@/domain/workspace";

function order(
  status: PurchaseOrder["status"],
  receivedQuantity: number,
): PurchaseOrder {
  return {
    id: `PO-${status}`,
    number: `BE-${status}`,
    scope: "project",
    projectId: "PRJ-1",
    costCenterId: "KST-PROJ",
    supplierName: "Stahlhandel",
    status,
    priority: "medium",
    orderDate: "2026-08-01",
    requiredDate: "2026-08-10",
    deliveryAddress: "",
    requestedBy: "Leitung",
    notes: "",
    lines: [{
      id: "LINE-1",
      description: "Stahlprofil",
      quantity: 10,
      unit: "m",
      unitPrice: 20,
      receivedQuantity,
    }],
    createdAt: "2026-08-01T10:00:00.000Z",
    updatedAt: "2026-08-10T10:00:00.000Z",
  };
}

describe("projectProcurementControlling", () => {
  it("trennt Freigabe, Wareneingang und offenes Bestellobligo", () => {
    const result = buildProjectProcurementControlling(
      "PRJ-1",
      [order("pending_approval", 0), order("partially_received", 4)],
      [],
    );

    expect(result).toEqual({
      approvedOrderCount: 1,
      pendingApprovalNet: 200,
      receivedNet: 80,
      postedReceivedNet: 0,
      unpostedReceivedNet: 80,
      openCommitmentNet: 120,
      procurementExposureNet: 200,
    });
  });

  it("vermeidet Doppelzählung bei bereits als Direktkosten gebuchten Bestellungen", () => {
    const posted: ProjectDirectCostEntry = {
      id: "KOST-1",
      projectId: "PRJ-1",
      phaseId: "PHA-1",
      category: "material",
      documentDate: "2026-08-10",
      netAmount: 200,
      description: "Stahlprofil",
      reference: "BE-received",
      createdAt: "2026-08-10T10:00:00.000Z",
      updatedAt: "2026-08-10T10:00:00.000Z",
    };

    expect(
      buildProjectProcurementControlling(
        "PRJ-1",
        [order("received", 10)],
        [posted],
      ),
    ).toMatchObject({
      receivedNet: 200,
      postedReceivedNet: 200,
      unpostedReceivedNet: 0,
      openCommitmentNet: 0,
      procurementExposureNet: 0,
    });
  });
});
