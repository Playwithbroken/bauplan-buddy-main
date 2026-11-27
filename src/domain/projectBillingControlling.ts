import { getInvoiceAmounts } from "@/domain/invoiceConditions";
import { roundCurrency } from "@/domain/internalCostRate";
import type { WorkspaceItem } from "@/domain/workspace";

export type ProjectBillingControlling = {
  contractNet: number | null;
  billedNet: number;
  paidNet: number;
  openNet: number;
  unbilledNet: number | null;
  overbilledNet: number;
  overpaidNet: number;
  billingPercent: number | null;
  finalizedInvoiceCount: number;
  openInvoiceCount: number;
  incompleteInvoiceCount: number;
};

function isFinalizedInvoice(invoice: WorkspaceItem) {
  return (
    invoice.status === "Finalisiert" ||
    invoice.status === "Bezahlt" ||
    invoice.status === "Gutschrift" ||
    Boolean(invoice.finalizedAt)
  );
}

function isEffectivelyPaid(invoice: WorkspaceItem) {
  return (
    !invoice.paymentReversedAt &&
    (invoice.status === "Bezahlt" || Boolean(invoice.paidAt))
  );
}

function percentage(value: number, base: number) {
  return base > 0 ? Math.round((value / base) * 1_000) / 10 : null;
}

export function buildProjectBillingControlling(
  project: WorkspaceItem,
  invoices: WorkspaceItem[],
): ProjectBillingControlling {
  const contractNet =
    typeof project.amount === "number" &&
    Number.isFinite(project.amount) &&
    project.amount >= 0
      ? roundCurrency(project.amount)
      : null;
  const finalizedInvoices = invoices.filter(
    (invoice) => invoice.projectId === project.id && isFinalizedInvoice(invoice),
  );
  const ratedInvoices = finalizedInvoices.flatMap((invoice) => {
    const netAmount = getInvoiceAmounts(invoice).netAmount;
    return netAmount === null || !Number.isFinite(netAmount)
      ? []
      : [{ invoice, netAmount: roundCurrency(netAmount) }];
  });
  const billedNet = roundCurrency(
    ratedInvoices.reduce((sum, entry) => sum + entry.netAmount, 0),
  );
  const paidNet = roundCurrency(
    ratedInvoices.reduce(
      (sum, entry) =>
        entry.netAmount > 0 && isEffectivelyPaid(entry.invoice)
          ? sum + entry.netAmount
          : sum,
      0,
    ),
  );
  const balanceNet = roundCurrency(billedNet - paidNet);
  const contractBalance =
    contractNet === null ? null : roundCurrency(contractNet - billedNet);

  return {
    contractNet,
    billedNet,
    paidNet,
    openNet: Math.max(0, balanceNet),
    unbilledNet: contractBalance === null ? null : Math.max(0, contractBalance),
    overbilledNet:
      contractBalance === null ? 0 : Math.max(0, -contractBalance),
    overpaidNet: Math.max(0, -balanceNet),
    billingPercent:
      contractNet === null ? null : percentage(billedNet, contractNet),
    finalizedInvoiceCount: finalizedInvoices.length,
    openInvoiceCount: ratedInvoices.filter(
      ({ invoice, netAmount }) => netAmount > 0 && !isEffectivelyPaid(invoice),
    ).length,
    incompleteInvoiceCount: finalizedInvoices.length - ratedInvoices.length,
  };
}
