import {
  getPurchaseOrderNet,
  getPurchaseOrderReceivedNet,
  type PurchaseOrder,
} from "@/domain/operations";
import { roundCurrency } from "@/domain/internalCostRate";
import type { ProjectDirectCostEntry } from "@/domain/workspace";

export type ProjectProcurementControlling = {
  approvedOrderCount: number;
  pendingApprovalNet: number;
  receivedNet: number;
  postedReceivedNet: number;
  unpostedReceivedNet: number;
  openCommitmentNet: number;
  procurementExposureNet: number;
};

const committedStatuses = new Set([
  "approved",
  "ordered",
  "partially_received",
  "received",
]);

export function buildProjectProcurementControlling(
  projectId: string,
  orders: PurchaseOrder[],
  directCostEntries: ProjectDirectCostEntry[],
): ProjectProcurementControlling {
  const projectOrders = orders.filter(
    (order) => order.scope === "project" && order.projectId === projectId,
  );
  const committed = projectOrders.filter((order) =>
    committedStatuses.has(order.status),
  );
  const pendingApprovalNet = roundCurrency(
    projectOrders
      .filter((order) => order.status === "pending_approval")
      .reduce((sum, order) => sum + getPurchaseOrderNet(order), 0),
  );
  const receivedNet = roundCurrency(
    committed.reduce((sum, order) => sum + getPurchaseOrderReceivedNet(order), 0),
  );
  const postedReceivedNet = roundCurrency(
    committed.reduce(
      (sum, order) => {
        const orderReference = order.number.trim().toLocaleLowerCase("de-DE");
        const postedNet = directCostEntries
          .filter((entry) => {
            const reference = entry.reference?.trim().toLocaleLowerCase("de-DE");
            return entry.projectId === projectId &&
              (reference === orderReference || reference?.startsWith(`${orderReference}/`));
          })
          .reduce((entrySum, entry) => entrySum + entry.netAmount, 0);
        return sum + Math.min(getPurchaseOrderReceivedNet(order), postedNet);
      },
      0,
    ),
  );
  const openCommitmentNet = roundCurrency(
    committed.reduce(
      (sum, order) =>
        sum + getPurchaseOrderNet(order) - getPurchaseOrderReceivedNet(order),
      0,
    ),
  );
  const unpostedReceivedNet = roundCurrency(
    Math.max(0, receivedNet - postedReceivedNet),
  );

  return {
    approvedOrderCount: committed.length,
    pendingApprovalNet,
    receivedNet,
    postedReceivedNet,
    unpostedReceivedNet,
    openCommitmentNet,
    procurementExposureNet: roundCurrency(
      openCommitmentNet + unpostedReceivedNet,
    ),
  };
}
