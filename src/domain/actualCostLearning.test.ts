import type { ProjectCostEntry } from "@/services/api/projectCosts.api";
import { buildActualCostLearningBasis } from "./actualCostLearning";

const makeEntry = (overrides: Partial<ProjectCostEntry> = {}): ProjectCostEntry => ({
  id: "entry-1",
  invoiceId: "inv-1",
  invoiceNumber: "ER-1",
  supplierInvoiceNumber: "LIEF-1",
  supplierName: "Stahlhandel GmbH",
  orderNumber: "BE-1",
  date: "2026-10-01",
  status: "APPROVED",
  category: "PURCHASE_POSITION",
  allocationMethod: "ORDER_LINE",
  description: "HEA 160 Stahlträger feuerverzinkt",
  quantity: "10",
  unit: "m",
  actualNet: "450.00",
  fullInvoiceNet: "450.00",
  orderBasisNet: "440.00",
  priceVarianceNet: "10.00",
  currency: "EUR",
  original: true,
  supplierDeliveryNoteNumbers: [],
  ...overrides,
});

describe("actualCostLearning", () => {
  it("excludes pending-review, non-EUR, and unquantified entries from the cost learning basis", () => {
    const entries: ProjectCostEntry[] = [
      makeEntry({ id: "e-pending", status: "PENDING_REVIEW", actualNet: "999.00" }),
      makeEntry({ id: "e-usd", currency: "USD", actualNet: "888.00" }),
      makeEntry({ id: "e-no-qty", quantity: null, unit: null }),
      makeEntry({ id: "e-valid", invoiceId: "inv-valid", quantity: "10", actualNet: "450.00" }),
    ];

    const basis = buildActualCostLearningBasis(entries, new Date("2026-11-12T00:00:00Z"));
    expect(basis).toHaveLength(1);
    expect(basis[0].medianUnitCostNet).toBe(45);
    expect(basis[0].distinctInvoiceCount).toBe(1);
    expect(basis[0].stale).toBe(false);
    expect(basis[0].allOriginalsPresent).toBe(true);
  });

  it("aggregates multiple invoices for the same position and marks aged or missing-original evidence", () => {
    const entries: ProjectCostEntry[] = [
      makeEntry({ id: "e1", invoiceId: "inv-1", date: "2025-01-10", quantity: "5", actualNet: "200.00", original: true }),
      makeEntry({ id: "e2", invoiceId: "inv-2", date: "2025-02-15", quantity: "10", actualNet: "500.00", original: false }),
    ];

    const basis = buildActualCostLearningBasis(entries, new Date("2026-11-12T00:00:00Z"));
    expect(basis).toHaveLength(1);
    expect(basis[0].sampleCount).toBe(2);
    expect(basis[0].distinctInvoiceCount).toBe(2);
    expect(basis[0].minUnitCostNet).toBe(40);
    expect(basis[0].maxUnitCostNet).toBe(50);
    expect(basis[0].medianUnitCostNet).toBe(45);
    expect(basis[0].stale).toBe(true);
    expect(basis[0].allOriginalsPresent).toBe(false);
  });
});
