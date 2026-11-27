import { getInvoiceAmounts } from "@/domain/invoiceConditions";
import { getPurchaseOrderNet, getSupplierInvoiceNet } from "@/domain/operations";
import type { LocalWorkspace, WorkspaceItem } from "@/domain/workspace";

export interface ExecutiveMonthlyRow {
  month: string;
  orderIntake: number;
  billed: number;
  paid: number;
  purchases: number;
  supplierInvoices: number;
  supplierPayments: number;
  actualCosts: number;
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}

function monthOf(value: string | undefined, fallback = "") {
  return typeof value === "string" && /^\d{4}-\d{2}/.test(value)
    ? value.slice(0, 7)
    : fallback;
}

function isFinalized(invoice: WorkspaceItem) {
  return Boolean(invoice.finalizedAt) ||
    ["Finalisiert", "Bezahlt", "Gutschrift"].includes(invoice.status);
}

export function buildExecutiveMonthlyRows(
  store: LocalWorkspace,
  year: number,
): ExecutiveMonthlyRow[] {
  const rows = Array.from({ length: 12 }, (_, index) => ({
    month: `${year}-${String(index + 1).padStart(2, "0")}`,
    orderIntake: 0,
    billed: 0,
    paid: 0,
    purchases: 0,
    supplierInvoices: 0,
    supplierPayments: 0,
    actualCosts: 0,
  }));
  const byMonth = new Map(rows.map((row) => [row.month, row]));

  store.projects.forEach((project) => {
    const row = byMonth.get(monthOf(project.date));
    if (row && typeof project.amount === "number" && Number.isFinite(project.amount)) {
      row.orderIntake += Math.max(0, project.amount);
    }
  });
  store.invoices.forEach((invoice) => {
    if (!isFinalized(invoice)) return;
    const amount = getInvoiceAmounts(invoice).netAmount;
    if (amount === null) return;
    const billedRow = byMonth.get(monthOf(invoice.finalizedAt, monthOf(invoice.date)));
    if (billedRow) billedRow.billed += amount;
    if (invoice.paidAt || invoice.status === "Bezahlt") {
      const paidRow = byMonth.get(monthOf(invoice.paidAt, monthOf(invoice.date)));
      if (paidRow) paidRow.paid += Math.max(0, amount);
    }
  });
  store.purchaseOrders.forEach((order) => {
    if (order.status === "cancelled") return;
    const row = byMonth.get(monthOf(order.orderDate));
    if (row) row.purchases += getPurchaseOrderNet(order);
  });
  store.supplierInvoices.forEach((invoice) => {
    if (invoice.status === "rejected") return;
    const amount = getSupplierInvoiceNet(invoice);
    const invoiceRow = byMonth.get(monthOf(invoice.invoiceDate));
    if (invoiceRow) invoiceRow.supplierInvoices += amount;
    if (invoice.paidAt || invoice.status === "paid") {
      const paidRow = byMonth.get(monthOf(invoice.paidAt, monthOf(invoice.invoiceDate)));
      if (paidRow) paidRow.supplierPayments += amount;
    }
  });
  store.projectDirectCostEntries.forEach((entry) => {
    const row = byMonth.get(monthOf(entry.documentDate));
    if (row) row.actualCosts += entry.netAmount;
  });
  store.projectTimeEntries.forEach((entry) => {
    const row = byMonth.get(monthOf(entry.workDate));
    if (row && entry.hourlyCostRateSnapshot) {
      row.actualCosts += entry.hours * entry.hourlyCostRateSnapshot;
    }
  });
  return rows.map((row) => ({
    ...row,
    orderIntake: round(row.orderIntake),
    billed: round(row.billed),
    paid: round(row.paid),
    purchases: round(row.purchases),
    supplierInvoices: round(row.supplierInvoices),
    supplierPayments: round(row.supplierPayments),
    actualCosts: round(row.actualCosts),
  }));
}

export function summarizeExecutiveYear(rows: ExecutiveMonthlyRow[]) {
  return rows.reduce(
    (summary, row) => ({
      orderIntake: round(summary.orderIntake + row.orderIntake),
      billed: round(summary.billed + row.billed),
      paid: round(summary.paid + row.paid),
      purchases: round(summary.purchases + row.purchases),
      supplierInvoices: round(summary.supplierInvoices + row.supplierInvoices),
      supplierPayments: round(summary.supplierPayments + row.supplierPayments),
      actualCosts: round(summary.actualCosts + row.actualCosts),
    }),
    { orderIntake: 0, billed: 0, paid: 0, purchases: 0, supplierInvoices: 0, supplierPayments: 0, actualCosts: 0 },
  );
}
