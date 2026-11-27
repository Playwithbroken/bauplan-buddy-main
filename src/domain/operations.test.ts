import {
  buildPurchasePriceBenchmarks,
  buildSupplierInvoiceMatch,
  canTransitionDeliveryNote,
  canTransitionPurchaseOrder,
  defaultRoleProfiles,
  getOpenPurchaseCommitment,
  getPurchaseOrderNet,
  hasOperationsPermission,
  normalizePurchaseOrders,
  reconcilePurchaseOrdersWithGoodsReceipts,
} from "@/domain/operations";

describe("operations domain", () => {
  it("keeps purchase and delivery workflows controlled", () => {
    expect(canTransitionPurchaseOrder("draft", "pending_approval")).toBe(true);
    expect(canTransitionPurchaseOrder("draft", "received")).toBe(false);
    expect(canTransitionDeliveryNote("delivered", "accepted")).toBe(true);
    expect(canTransitionDeliveryNote("accepted", "draft")).toBe(false);
  });

  it("calculates purchase commitment from open quantities", () => {
    const order = {
      id: "PO-1",
      number: "BE-2026-001",
      scope: "company" as const,
      costCenterId: "KST-ALLG",
      supplierName: "Stahlhandel",
      status: "ordered" as const,
      priority: "medium" as const,
      orderDate: "2026-08-27",
      requiredDate: "2026-09-01",
      deliveryAddress: "Werkstatt",
      requestedBy: "Test",
      notes: "",
      createdAt: "2026-08-27T10:00:00.000Z",
      updatedAt: "2026-08-27T10:00:00.000Z",
      lines: [{
        id: "POL-1",
        description: "Stahl",
        quantity: 10,
        unit: "m",
        unitPrice: 20,
        receivedQuantity: 4,
      }],
    };
    expect(getPurchaseOrderNet(order)).toBe(200);
    expect(getOpenPurchaseCommitment([order])).toBe(120);
    expect(reconcilePurchaseOrdersWithGoodsReceipts([order], [{
      id: "GR-1",
      number: "WE-1",
      purchaseOrderId: order.id,
      supplierDeliveryNoteNumber: "LS-1",
      receivedAt: "2026-08-28T10:00:00.000Z",
      receivedBy: "Test",
      notes: "",
      lines: [{ purchaseOrderLineId: order.lines[0].id, quantity: 3 }],
    }])[0]).toMatchObject({
      status: "partially_received",
      lines: [expect.objectContaining({ receivedQuantity: 3 })],
    });
  });

  it("learns weighted purchase prices only from received quantities", () => {
    const base = {
      id: "PO-1",
      number: "BE-1",
      scope: "company" as const,
      costCenterId: "KST-ALLG",
      supplierName: "Lieferant A",
      status: "received" as const,
      priority: "medium" as const,
      orderDate: "2026-08-01",
      requiredDate: "2026-08-05",
      deliveryAddress: "",
      requestedBy: "Test",
      notes: "",
      createdAt: "2026-08-01T10:00:00.000Z",
      updatedAt: "2026-08-05T10:00:00.000Z",
      lines: [{
        id: "L-1",
        description: "Stahlprofil S235",
        quantity: 10,
        unit: "m",
        unitPrice: 20,
        receivedQuantity: 10,
      }],
    };
    const newer = {
      ...base,
      id: "PO-2",
      number: "BE-2",
      supplierName: "Lieferant B",
      updatedAt: "2026-08-10T10:00:00.000Z",
      lines: [{ ...base.lines[0], id: "L-2", quantity: 5, receivedQuantity: 5, unitPrice: 30 }],
    };

    expect(buildPurchasePriceBenchmarks([base, newer])).toEqual([expect.objectContaining({
      description: "Stahlprofil S235",
      sampleCount: 2,
      supplierCount: 2,
      receivedQuantity: 15,
      averageUnitPrice: 23.33,
      minimumUnitPrice: 20,
      maximumUnitPrice: 30,
      latestUnitPrice: 30,
      latestSupplierName: "Lieferant B",
    })]);
  });

  it("enforces role permissions and rejects project orders without project", () => {
    expect(hasOperationsPermission(defaultRoleProfiles, "Team", "purchase.approve")).toBe(false);
    expect(hasOperationsPermission(defaultRoleProfiles, "Projektleitung", "purchase.approve")).toBe(true);
    expect(normalizePurchaseOrders([{
      id: "PO-1",
      number: "BE-1",
      scope: "project",
      costCenterId: "KST-PROJ",
      supplierName: "Lieferant",
      lines: [{ id: "L-1", description: "Material", quantity: 1 }],
    }], [], [{ id: "KST-PROJ", name: "Projekt", scope: "project", active: true }])).toEqual([]);
  });

  it("blocks invoices above received quantity and flags price variances", () => {
    const order = {
      id: "PO-MATCH",
      number: "BE-2026-0001",
      scope: "project" as const,
      projectId: "PRJ-1",
      costCenterId: "KST-PROJ",
      supplierName: "Stahlhandel",
      status: "partially_received" as const,
      priority: "medium" as const,
      orderDate: "2026-08-01",
      requiredDate: "2026-08-10",
      deliveryAddress: "",
      requestedBy: "Test",
      notes: "",
      lines: [{
        id: "POL-1",
        description: "Stahlprofil",
        quantity: 10,
        unit: "m",
        unitPrice: 100,
        receivedQuantity: 5,
      }],
      createdAt: "2026-08-01T10:00:00.000Z",
      updatedAt: "2026-08-10T10:00:00.000Z",
    };
    const invoice = {
      id: "SI-1",
      number: "ER-4711",
      supplierName: order.supplierName,
      purchaseOrderId: order.id,
      projectId: order.projectId,
      invoiceDate: "2026-08-10",
      dueDate: "2026-09-09",
      taxRate: 19,
      status: "pending_review" as const,
      lines: [{
        id: "SIL-1",
        purchaseOrderLineId: "POL-1",
        description: "Stahlprofil",
        quantity: 6,
        unit: "m",
        unitPrice: 100,
      }],
      createdBy: "Test",
      createdAt: "2026-08-10T10:00:00.000Z",
      updatedAt: "2026-08-10T10:00:00.000Z",
    };

    expect(buildSupplierInvoiceMatch(invoice, order, [])).toMatchObject({
      status: "blocked",
      invoiceNet: 600,
      lines: [expect.objectContaining({ status: "blocked", quantityVariance: 1 })],
    });
    expect(buildSupplierInvoiceMatch({
      ...invoice,
      lines: [{ ...invoice.lines[0], quantity: 5, unitPrice: 103 }],
    }, order, [])).toMatchObject({
      status: "review_required",
      lines: [expect.objectContaining({ priceVariancePercent: 3 })],
    });
    expect(buildSupplierInvoiceMatch({
      ...invoice,
      lines: [{ ...invoice.lines[0], quantity: 5, unitPrice: 101 }],
    }, order, [])).toMatchObject({ status: "matched" });

    const approved = {
      ...invoice,
      status: "approved" as const,
      lines: [{ ...invoice.lines[0], quantity: 5 }],
    };
    const later = {
      ...invoice,
      id: "SI-2",
      number: "ER-4712",
      createdAt: "2026-08-11T10:00:00.000Z",
      updatedAt: "2026-08-11T10:00:00.000Z",
      lines: [{ ...invoice.lines[0], id: "SIL-2", quantity: 1 }],
    };
    expect(buildSupplierInvoiceMatch(approved, order, [approved, later]).status).toBe("matched");
    expect(buildSupplierInvoiceMatch(later, order, [approved, later]).status).toBe("blocked");
  });
});
