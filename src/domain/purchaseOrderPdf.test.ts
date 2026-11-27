import { buildPurchaseOrderPdfDocument } from "@/domain/purchaseOrderPdf";
import type { ProcurementOrderRecord } from "@/services/api/procurement.api";

const layout = {
  logoSize: "medium" as const,
  logoPlacement: "beside" as const,
  letterhead: "Metallbau Muster GmbH",
  footer: "Berlin",
  paperSize: "A4" as const,
  orientation: "portrait" as const,
  marginPreset: "normal" as const,
};

const order: ProcurementOrderRecord = {
  id: "order-2",
  number: "BE-2026-0002",
  supplierId: "supplier-1",
  projectId: "project-1",
  parentOrderId: "order-1",
  status: "ORDERED",
  orderDate: "2026-09-05T08:00:00.000Z",
  expectedDate: "2026-09-12T08:00:00.000Z",
  totalAmount: "125.00",
  currency: "EUR",
  version: 4,
  updatedAt: "2026-09-05T09:00:00.000Z",
  deliveryAddress: "Baustelle 1",
  requestedBy: "Einkauf",
  approvedBy: "Leitung",
  approvedAt: "2026-09-05T08:30:00.000Z",
  supplier: {
    id: "supplier-1",
    name: "Stahlhandel GmbH",
    code: "L-100",
    contactPerson: "Frau Beispiel",
    email: "einkauf@example.test",
  },
  lines: [{
    id: "line-1",
    inventoryItemId: "item-1",
    quantity: "2.5",
    receivedQuantity: "0",
    unitPrice: "50",
    totalPrice: "125",
    inventoryItem: { id: "item-1", sku: "STAHL-1", name: "Stahlträger", unit: "m" },
  }],
};

describe("purchase order PDF", () => {
  it("does not print null or undefined for an absent cost center", () => {
    const document = buildPurchaseOrderPdfDocument({ ...order, costCenter: null }, [], layout);
    expect(document.businessHeader?.projectLine).not.toMatch(/Kostenstelle|null|undefined/);
    const assigned = buildPurchaseOrderPdfDocument({ ...order, costCenter: 'Werkstatt' }, [], layout);
    expect(assigned.businessHeader?.projectLine).toContain('Kostenstelle: Werkstatt');
  });
  it("builds an order document with revision, relations, positions and net total", () => {
    const document = buildPurchaseOrderPdfDocument(order, [
      { ...order, id: "order-1", number: "BE-2026-0001", parentOrderId: null },
      order,
      { ...order, id: "order-3", number: "BE-2026-0003", parentOrderId: "order-2" },
    ], layout);
    const rows = document.sections.flatMap((section) => section.rows);

    expect(document.type).toBe("Bestellung");
    expect(document.title).toBe("Stahlhandel GmbH");
    expect(rows).toEqual(expect.arrayContaining([
      { label: "Revision", value: "4" },
      { label: "Ausgangsbestellung", value: "BE-2026-0001" },
      { label: "Nachbestellungen", value: "BE-2026-0003" },
      { label: "Nettogesamt", value: "125,00 €" },
    ]));
    expect(rows.find((row) => row.label.startsWith("1. 2,5 m"))?.value).toContain("Stahlträger (STAHL-1)");
    expect(document.notice).toContain("Serverrevision 4");
  });

  it.each([
    ["DRAFT", "ENTWURF", "NICHT FREIGEGEBEN"],
    ["REJECTED", "ABGELEHNT", "ABGELEHNT"],
    ["CANCELLED", "STORNIERT", "STORNIERT"],
  ] as const)("marks %s documents unmistakably", (status, titleMarker, noticeMarker) => {
    const document = buildPurchaseOrderPdfDocument({ ...order, status }, [order], layout);
    expect(document.title).toContain(titleMarker);
    expect(document.notice).toContain(noticeMarker);
  });
});
