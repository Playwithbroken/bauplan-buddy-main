import {
  buildExecutiveMonthlyRows,
  summarizeExecutiveYear,
} from "@/domain/executiveDashboard";
import type { LocalWorkspace } from "@/domain/workspace";

describe("executive dashboard", () => {
  it("keeps order intake, invoices, cash and commitments distinct", () => {
    const store = {
      projects: [{ id: "P1", title: "Projekt", subtitle: "", status: "Aktiv", amount: 1000, date: "2026-01-10" }],
      invoices: [{ id: "R1", title: "Rechnung", subtitle: "", status: "Bezahlt", amount: 400, date: "2026-02-02", finalizedAt: "2026-02-02T10:00:00.000Z", paidAt: "2026-03-02T10:00:00.000Z" }],
      purchaseOrders: [{ status: "ordered", orderDate: "2026-01-15", lines: [{ quantity: 2, unitPrice: 100 }] }],
      supplierInvoices: [{ status: "paid", invoiceDate: "2026-02-10", paidAt: "2026-03-10T10:00:00.000Z", lines: [{ quantity: 2, unitPrice: 90 }] }],
      projectDirectCostEntries: [{ documentDate: "2026-02-05", netAmount: 75 }],
      projectTimeEntries: [{ workDate: "2026-02-06", hours: 2, hourlyCostRateSnapshot: 50 }],
    } as unknown as LocalWorkspace;
    const rows = buildExecutiveMonthlyRows(store, 2026);
    expect(rows[0]).toMatchObject({ orderIntake: 1000, purchases: 200 });
    expect(rows[1]).toMatchObject({ billed: 400, supplierInvoices: 180, actualCosts: 175 });
    expect(rows[2]).toMatchObject({ paid: 400, supplierPayments: 180 });
    expect(summarizeExecutiveYear(rows)).toMatchObject({
      orderIntake: 1000,
      billed: 400,
      paid: 400,
      purchases: 200,
      supplierInvoices: 180,
      supplierPayments: 180,
      actualCosts: 175,
    });
  });
});
