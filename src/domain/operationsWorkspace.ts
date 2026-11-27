import {
  buildSupplierInvoiceMatch,
  canTransitionSupplierInvoice,
  type CreateGoodsReceiptInput,
  type CreateSupplierInvoiceInput,
  type GoodsReceipt,
  type SupplierInvoice,
  type SupplierInvoiceMatch,
  type SupplierInvoiceStatus,
} from "@/domain/operations";
import type {
  LocalWorkspace,
  ProjectDirectCostEntry,
} from "@/domain/workspace";

type WorkspaceCommandError = { ok: false; error: string };

export type GoodsReceiptCommandResult = WorkspaceCommandError | {
  ok: true;
  store: LocalWorkspace;
  receipt: GoodsReceipt;
  postedCostCount: number;
};

export function recordGoodsReceiptInWorkspace(
  store: LocalWorkspace,
  input: CreateGoodsReceiptInput,
  actorName: string,
  now = new Date(),
): GoodsReceiptCommandResult {
  const order = store.purchaseOrders.find(
    (item) => item.id === input.purchaseOrderId,
  );
  if (!order || !["ordered", "partially_received"].includes(order.status)) {
    return { ok: false, error: "Wareneingänge sind nur für bestellte Positionen möglich." };
  }
  const quantities = new Map(
    input.lines
      .filter((line) => Number.isFinite(line.quantity) && line.quantity > 0)
      .map((line) => [line.purchaseOrderLineId, line.quantity]),
  );
  if (!quantities.size) {
    return { ok: false, error: "Bitte mindestens eine gelieferte Menge eintragen." };
  }
  for (const [lineId, quantity] of quantities) {
    const line = order.lines.find((item) => item.id === lineId);
    if (!line || quantity > line.quantity - line.receivedQuantity + 0.0001) {
      return { ok: false, error: "Eine Liefermenge übersteigt die noch offene Bestellmenge." };
    }
  }
  const year = now.getFullYear();
  const highest = store.goodsReceipts.reduce((maximum, receipt) => {
    const match = receipt.number.match(new RegExp(`^WE-${year}-(\\d+)$`));
    return match ? Math.max(maximum, Number(match[1])) : maximum;
  }, 0);
  const sequence = String(highest + 1).padStart(4, "0");
  const timestamp = now.toISOString();
  const receipt: GoodsReceipt = {
    id: `GR-${year}-${sequence}`,
    number: `WE-${year}-${sequence}`,
    purchaseOrderId: order.id,
    projectId: order.projectId,
    supplierDeliveryNoteNumber: input.supplierDeliveryNoteNumber.trim().slice(0, 120),
    receivedAt: timestamp,
    receivedBy: actorName,
    notes: input.notes.trim().slice(0, 2000),
    lines: [...quantities].map(([purchaseOrderLineId, quantity]) => ({
      purchaseOrderLineId,
      quantity: Math.round(quantity * 1000) / 1000,
    })),
  };
  const updatedLines = order.lines.map((line) => ({
    ...line,
    receivedQuantity: Math.min(
      line.quantity,
      Math.round((line.receivedQuantity + (quantities.get(line.id) ?? 0)) * 1000) / 1000,
    ),
  }));
  const receivedCompletely = updatedLines.every(
    (line) => line.receivedQuantity >= line.quantity - 0.0001,
  );
  const project = order.projectId
    ? store.projects.find((item) => item.id === order.projectId)
    : undefined;
  const phases = project?.projectPhases ?? [];
  const receiptEntries: ProjectDirectCostEntry[] = project && phases.length
    ? receipt.lines.flatMap((receiptLine, index) => {
        const orderLine = order.lines.find(
          (line) => line.id === receiptLine.purchaseOrderLineId,
        );
        if (!orderLine) return [];
        const phase = phases.find((item) => item.id === orderLine.projectPhaseId) ?? phases[0];
        const netAmount = Math.round(receiptLine.quantity * orderLine.unitPrice * 100) / 100;
        if (!phase || netAmount <= 0) return [];
        return [{
          id: `KOST-${receipt.id}-${index + 1}`.slice(0, 120),
          projectId: project.id,
          phaseId: phase.id,
          category: "material" as const,
          documentDate: timestamp.slice(0, 10),
          netAmount,
          description: orderLine.description,
          supplier: order.supplierName,
          reference: `${order.number}/${receipt.number}`,
          createdAt: timestamp,
          updatedAt: timestamp,
        }];
      })
    : [];
  return {
    ok: true,
    receipt,
    postedCostCount: receiptEntries.length,
    store: {
      ...store,
      goodsReceipts: [receipt, ...store.goodsReceipts],
      purchaseOrders: store.purchaseOrders.map((item) =>
        item.id === order.id
          ? {
              ...item,
              lines: updatedLines,
              status: receivedCompletely ? "received" : "partially_received",
              updatedAt: timestamp,
            }
          : item,
      ),
      projectDirectCostEntries: [...receiptEntries, ...store.projectDirectCostEntries],
    },
  };
}

export type SupplierInvoiceCreateResult = WorkspaceCommandError | {
  ok: true;
  store: LocalWorkspace;
  invoice: SupplierInvoice;
  match: SupplierInvoiceMatch;
};

export function createSupplierInvoiceInWorkspace(
  store: LocalWorkspace,
  input: CreateSupplierInvoiceInput,
  actorName: string,
  now = new Date(),
): SupplierInvoiceCreateResult {
  const order = store.purchaseOrders.find((item) => item.id === input.purchaseOrderId);
  const orderLine = order?.lines.find((line) => line.id === input.line.purchaseOrderLineId);
  const number = input.number.trim().slice(0, 120);
  if (!order || !orderLine || !number) {
    return { ok: false, error: "Bestellung, Position oder Rechnungsnummer ist ungültig." };
  }
  if (store.supplierInvoices.some((invoice) =>
    invoice.number.toLocaleLowerCase("de-DE") === number.toLocaleLowerCase("de-DE") &&
    invoice.supplierName.toLocaleLowerCase("de-DE") === order.supplierName.toLocaleLowerCase("de-DE")
  )) {
    return { ok: false, error: "Diese Lieferantenrechnung wurde bereits erfasst." };
  }
  const timestamp = now.toISOString();
  const invoice: SupplierInvoice = {
    id: `SI-${now.getTime().toString(36).toUpperCase()}`,
    number,
    supplierName: order.supplierName,
    purchaseOrderId: order.id,
    projectId: order.projectId,
    invoiceDate: input.invoiceDate,
    dueDate: input.dueDate,
    taxRate: Math.max(0, Math.min(100, input.taxRate)),
    status: "pending_review",
    lines: [{
      id: `SIL-${now.getTime().toString(36).toUpperCase()}-1`,
      purchaseOrderLineId: orderLine.id,
      description: orderLine.description,
      quantity: Math.max(0.001, input.line.quantity),
      unit: orderLine.unit,
      unitPrice: Math.max(0, input.line.unitPrice),
    }],
    createdBy: actorName,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  const match = buildSupplierInvoiceMatch(invoice, order, store.supplierInvoices);
  return {
    ok: true,
    invoice,
    match,
    store: { ...store, supplierInvoices: [invoice, ...store.supplierInvoices] },
  };
}

export type SupplierInvoiceTransitionResult = WorkspaceCommandError | {
  ok: true;
  store: LocalWorkspace;
  invoice: SupplierInvoice;
};

export function transitionSupplierInvoiceInWorkspace(
  store: LocalWorkspace,
  id: string,
  status: SupplierInvoiceStatus,
  actor: { name: string; role: "Admin" | "Projektleitung" | "Team" },
  now = new Date(),
): SupplierInvoiceTransitionResult {
  const invoice = store.supplierInvoices.find((item) => item.id === id);
  if (!invoice || !canTransitionSupplierInvoice(invoice.status, status)) {
    return { ok: false, error: "Dieser Rechnungsstatus kann nicht gesetzt werden." };
  }
  const order = store.purchaseOrders.find((item) => item.id === invoice.purchaseOrderId);
  const match = buildSupplierInvoiceMatch(invoice, order, store.supplierInvoices);
  if (status === "approved" && match.status === "blocked") {
    return { ok: false, error: "Freigabe gesperrt: Die Rechnung übersteigt den belegten Wareneingang." };
  }
  if (status === "approved" && match.status === "review_required" && actor.role !== "Admin") {
    return { ok: false, error: "Preisabweichungen außerhalb der Toleranz dürfen nur durch die Geschäftsführung freigegeben werden." };
  }
  const timestamp = now.toISOString();
  const updated: SupplierInvoice = {
    ...invoice,
    status,
    approvedBy: status === "approved" ? actor.name : invoice.approvedBy,
    paidAt: status === "paid" ? timestamp : invoice.paidAt,
    updatedAt: timestamp,
  };
  return {
    ok: true,
    invoice: updated,
    store: {
      ...store,
      supplierInvoices: store.supplierInvoices.map((item) =>
        item.id === id ? updated : item,
      ),
    },
  };
}
