import type { WorkspaceItem } from "@/domain/workspace";
import { parseDeliverySignatureDataUrl } from "@/domain/deliverySignature";

export type ProcurementScope = "company" | "project";
export type PurchaseOrderStatus =
  | "draft"
  | "pending_approval"
  | "approved"
  | "ordered"
  | "partially_received"
  | "received"
  | "cancelled";

export type DeliveryNoteStatus =
  | "draft"
  | "released"
  | "delivered"
  | "accepted"
  | "cancelled";

export type SupplierInvoiceStatus =
  | "pending_review"
  | "approved"
  | "rejected"
  | "paid";

export type SupplierInvoiceMatchStatus =
  | "matched"
  | "review_required"
  | "blocked";

export type OperationsPermission =
  | "operations.view"
  | "purchase.create"
  | "purchase.approve"
  | "purchase.receive"
  | "supplier_invoice.create"
  | "supplier_invoice.approve"
  | "supplier_invoice.pay"
  | "delivery.create"
  | "delivery.release"
  | "delivery.accept"
  | "access.manage"
  | "financials.view";

export interface CostCenter {
  id: string;
  name: string;
  scope: ProcurementScope;
  active: boolean;
}

export interface PurchaseOrderLine {
  id: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  receivedQuantity: number;
  projectPhaseId?: string;
}

export interface PurchaseOrder {
  id: string;
  number: string;
  scope: ProcurementScope;
  projectId?: string;
  costCenterId: string;
  supplierName: string;
  status: PurchaseOrderStatus;
  priority: "low" | "medium" | "high" | "critical";
  orderDate: string;
  requiredDate: string;
  confirmedDeliveryDate?: string;
  deliveryAddress: string;
  requestedBy: string;
  approvedBy?: string;
  notes: string;
  lines: PurchaseOrderLine[];
  createdAt: string;
  updatedAt: string;
}

export interface GoodsReceiptLine {
  purchaseOrderLineId: string;
  quantity: number;
}

export interface GoodsReceipt {
  id: string;
  number: string;
  purchaseOrderId: string;
  projectId?: string;
  supplierDeliveryNoteNumber: string;
  receivedAt: string;
  receivedBy: string;
  notes: string;
  lines: GoodsReceiptLine[];
}

export interface CreateGoodsReceiptInput {
  purchaseOrderId: string;
  supplierDeliveryNoteNumber: string;
  receivedBy: string;
  notes: string;
  lines: GoodsReceiptLine[];
}

export interface SupplierInvoiceLine {
  id: string;
  purchaseOrderLineId: string;
  description: string;
  quantity: number;
  unit: string;
  unitPrice: number;
}

export interface SupplierInvoice {
  id: string;
  number: string;
  supplierName: string;
  purchaseOrderId: string;
  projectId?: string;
  invoiceDate: string;
  dueDate: string;
  taxRate: number;
  status: SupplierInvoiceStatus;
  lines: SupplierInvoiceLine[];
  createdBy: string;
  approvedBy?: string;
  paidAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSupplierInvoiceInput {
  number: string;
  purchaseOrderId: string;
  invoiceDate: string;
  dueDate: string;
  taxRate: number;
  createdBy: string;
  line: Omit<SupplierInvoiceLine, "id" | "description" | "unit">;
}

export interface SupplierInvoiceMatchLine {
  invoiceLineId: string;
  description: string;
  orderedQuantity: number;
  receivedQuantity: number;
  previouslyInvoicedQuantity: number;
  invoiceQuantity: number;
  orderedUnitPrice: number;
  invoiceUnitPrice: number;
  quantityVariance: number;
  priceVariancePercent: number | null;
  status: SupplierInvoiceMatchStatus;
  reason: string;
}

export interface SupplierInvoiceMatch {
  status: SupplierInvoiceMatchStatus;
  orderNet: number;
  invoiceNet: number;
  varianceNet: number;
  lines: SupplierInvoiceMatchLine[];
}

export interface PurchasePriceBenchmark {
  key: string;
  description: string;
  unit: string;
  sampleCount: number;
  supplierCount: number;
  receivedQuantity: number;
  averageUnitPrice: number;
  latestUnitPrice: number;
  minimumUnitPrice: number;
  maximumUnitPrice: number;
  latestSupplierName: string;
  latestReceivedAt: string;
}

export interface CreatePurchaseOrderInput {
  scope: ProcurementScope;
  projectId?: string;
  costCenterId: string;
  supplierName: string;
  priority: PurchaseOrder["priority"];
  requiredDate: string;
  deliveryAddress: string;
  requestedBy: string;
  notes: string;
  line: Omit<PurchaseOrderLine, "id" | "receivedQuantity">;
}

export interface DeliveryNoteLine {
  id: string;
  articleNumber?: string;
  description: string;
  quantity: number;
  deliveredQuantity?: number;
  unitPriceSnapshot?: number;
  currencySnapshot?: string;
  unit: string;
  quoteItemId?: string;
}

export interface OutgoingDeliveryNote {
  id: string;
  number: string;
  projectId: string;
  customerId: string;
  status: DeliveryNoteStatus;
  issueDate: string;
  deliveryDate: string;
  recipientName: string;
  deliveryAddress: string;
  orderReference: string;
  notes: string;
  lines: DeliveryNoteLine[];
  acceptedAt?: string;
  acceptedBy?: string;
  acceptanceRecipient?: string;
  acceptanceSignatureDataUrl?: string;
  acceptanceSignatureSha256?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDeliveryNoteInput {
  projectId: string;
  customerId: string;
  deliveryDate: string;
  recipientName: string;
  deliveryAddress: string;
  orderReference: string;
  notes: string;
  line: Omit<DeliveryNoteLine, "id">;
}

export interface WorkspaceRoleProfile {
  id: "management" | "project_manager" | "field";
  name: string;
  description: string;
  permissions: OperationsPermission[];
}

export const operationsPermissionLabels: Record<OperationsPermission, string> = {
  "operations.view": "Einkauf und Lieferungen ansehen",
  "purchase.create": "Bestellungen anlegen",
  "purchase.approve": "Bestellungen freigeben",
  "purchase.receive": "Wareneingänge buchen",
  "supplier_invoice.create": "Lieferantenrechnungen erfassen",
  "supplier_invoice.approve": "Lieferantenrechnungen freigeben",
  "supplier_invoice.pay": "Lieferantenrechnungen als bezahlt markieren",
  "delivery.create": "Lieferscheine anlegen",
  "delivery.release": "Lieferscheine freigeben",
  "delivery.accept": "Kundenannahme bestätigen",
  "access.manage": "Rollen und Rechte verwalten",
  "financials.view": "Unternehmenszahlen sehen",
};

export const allOperationsPermissions = Object.keys(
  operationsPermissionLabels,
) as OperationsPermission[];

export const defaultRoleProfiles: WorkspaceRoleProfile[] = [
  {
    id: "management",
    name: "Geschäftsführung",
    description: "Vollständige Unternehmenssicht und alle Freigaben.",
    permissions: [...allOperationsPermissions],
  },
  {
    id: "project_manager",
    name: "Projektleitung",
    description: "Projektbezogene Planung, Beschaffung und Lieferungen.",
    permissions: [
      "operations.view",
      "purchase.create",
      "purchase.approve",
      "purchase.receive",
      "supplier_invoice.create",
      "supplier_invoice.approve",
      "supplier_invoice.pay",
      "delivery.create",
      "delivery.release",
      "delivery.accept",
      "financials.view",
    ],
  },
  {
    id: "field",
    name: "Team / Baustelle",
    description: "Operative Erfassung ohne kaufmännische Freigaben.",
    permissions: [
      "operations.view",
      "purchase.create",
      "purchase.receive",
      "supplier_invoice.create",
      "delivery.create",
    ],
  },
];

export const defaultCostCenters: CostCenter[] = [
  { id: "KST-ALLG", name: "Allgemeiner Betrieb", scope: "company", active: true },
  { id: "KST-WERK", name: "Werkstatt", scope: "company", active: true },
  { id: "KST-PROJ", name: "Projektkosten", scope: "project", active: true },
];

const purchaseTransitions: Record<PurchaseOrderStatus, PurchaseOrderStatus[]> = {
  draft: ["pending_approval", "cancelled"],
  pending_approval: ["approved", "cancelled"],
  approved: ["ordered", "cancelled"],
  ordered: ["partially_received", "received", "cancelled"],
  partially_received: ["received", "cancelled"],
  received: [],
  cancelled: [],
};

const deliveryTransitions: Record<DeliveryNoteStatus, DeliveryNoteStatus[]> = {
  draft: ["released", "cancelled"],
  released: ["delivered", "cancelled"],
  delivered: ["accepted", "cancelled"],
  accepted: [],
  cancelled: [],
};

const supplierInvoiceTransitions: Record<
  SupplierInvoiceStatus,
  SupplierInvoiceStatus[]
> = {
  pending_review: ["approved", "rejected"],
  approved: ["paid", "rejected"],
  rejected: [],
  paid: [],
};

export function canTransitionPurchaseOrder(
  current: PurchaseOrderStatus,
  next: PurchaseOrderStatus,
) {
  return purchaseTransitions[current].includes(next);
}

export function canTransitionDeliveryNote(
  current: DeliveryNoteStatus,
  next: DeliveryNoteStatus,
) {
  return deliveryTransitions[current].includes(next);
}

export function canTransitionSupplierInvoice(
  current: SupplierInvoiceStatus,
  next: SupplierInvoiceStatus,
) {
  return supplierInvoiceTransitions[current].includes(next);
}

export function getPurchaseOrderNet(order: Pick<PurchaseOrder, "lines">) {
  return Math.round(
    order.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0) *
      100,
  ) / 100;
}

export function getPurchaseOrderReceivedNet(
  order: Pick<PurchaseOrder, "lines">,
) {
  return Math.round(
    order.lines.reduce(
      (sum, line) => sum + line.receivedQuantity * line.unitPrice,
      0,
    ) * 100,
  ) / 100;
}

export function getOpenPurchaseCommitment(orders: PurchaseOrder[]) {
  return Math.round(
    orders
      .filter((order) => !["received", "cancelled"].includes(order.status))
      .reduce(
        (sum, order) =>
          sum + getPurchaseOrderNet(order) - getPurchaseOrderReceivedNet(order),
        0,
      ) * 100,
  ) / 100;
}

export function getSupplierInvoiceNet(
  invoice: Pick<SupplierInvoice, "lines">,
) {
  return Math.round(
    invoice.lines.reduce(
      (sum, line) => sum + line.quantity * line.unitPrice,
      0,
    ) * 100,
  ) / 100;
}

export function buildSupplierInvoiceMatch(
  invoice: SupplierInvoice,
  order: PurchaseOrder | undefined,
  invoices: SupplierInvoice[],
  priceTolerancePercent = 2,
): SupplierInvoiceMatch {
  const orderNet = order ? getPurchaseOrderNet(order) : 0;
  const invoiceNet = getSupplierInvoiceNet(invoice);
  const previousInvoices = invoices.filter(
    (item) =>
      item.id !== invoice.id &&
      item.purchaseOrderId === invoice.purchaseOrderId &&
      item.status !== "rejected" &&
      (["approved", "paid"].includes(item.status) ||
        (item.status === "pending_review" && item.createdAt < invoice.createdAt)),
  );
  const lines = invoice.lines.map((invoiceLine): SupplierInvoiceMatchLine => {
    const orderLine = order?.lines.find(
      (line) => line.id === invoiceLine.purchaseOrderLineId,
    );
    const previouslyInvoicedQuantity = previousInvoices.reduce(
      (sum, previousInvoice) =>
        sum + previousInvoice.lines
          .filter((line) => line.purchaseOrderLineId === invoiceLine.purchaseOrderLineId)
          .reduce((lineSum, line) => lineSum + line.quantity, 0),
      0,
    );
    if (!orderLine) {
      return {
        invoiceLineId: invoiceLine.id,
        description: invoiceLine.description,
        orderedQuantity: 0,
        receivedQuantity: 0,
        previouslyInvoicedQuantity,
        invoiceQuantity: invoiceLine.quantity,
        orderedUnitPrice: 0,
        invoiceUnitPrice: invoiceLine.unitPrice,
        quantityVariance: invoiceLine.quantity,
        priceVariancePercent: null,
        status: "blocked",
        reason: "Bestellposition fehlt",
      };
    }
    const remainingReceived = Math.max(
      0,
      orderLine.receivedQuantity - previouslyInvoicedQuantity,
    );
    const quantityVariance = Math.round(
      (invoiceLine.quantity - remainingReceived) * 1000,
    ) / 1000;
    const priceVariancePercent = orderLine.unitPrice > 0
      ? Math.round(
          ((invoiceLine.unitPrice - orderLine.unitPrice) / orderLine.unitPrice) *
            10_000,
        ) / 100
      : invoiceLine.unitPrice === 0
        ? 0
        : null;
    const quantityBlocked = invoiceLine.quantity > remainingReceived + 0.0001;
    const priceRequiresReview =
      priceVariancePercent === null ||
      Math.abs(priceVariancePercent) > priceTolerancePercent;
    return {
      invoiceLineId: invoiceLine.id,
      description: orderLine.description,
      orderedQuantity: orderLine.quantity,
      receivedQuantity: orderLine.receivedQuantity,
      previouslyInvoicedQuantity,
      invoiceQuantity: invoiceLine.quantity,
      orderedUnitPrice: orderLine.unitPrice,
      invoiceUnitPrice: invoiceLine.unitPrice,
      quantityVariance,
      priceVariancePercent,
      status: quantityBlocked
        ? "blocked"
        : priceRequiresReview
          ? "review_required"
          : "matched",
      reason: quantityBlocked
        ? "Rechnungsmenge übersteigt den noch nicht abgerechneten Wareneingang"
        : priceRequiresReview
          ? `Preisabweichung außerhalb ±${priceTolerancePercent} %`
          : "Bestellung, Wareneingang und Rechnung stimmen überein",
    };
  });
  const status = lines.some((line) => line.status === "blocked")
    ? "blocked"
    : lines.some((line) => line.status === "review_required")
      ? "review_required"
      : "matched";
  return {
    status,
    orderNet,
    invoiceNet,
    varianceNet: Math.round((invoiceNet - orderNet) * 100) / 100,
    lines,
  };
}

export function buildPurchasePriceBenchmarks(
  orders: PurchaseOrder[],
): PurchasePriceBenchmark[] {
  const groups = new Map<string, {
    description: string;
    unit: string;
    sampleCount: number;
    suppliers: Set<string>;
    receivedQuantity: number;
    weightedNet: number;
    minimumUnitPrice: number;
    maximumUnitPrice: number;
    latestUnitPrice: number;
    latestSupplierName: string;
    latestReceivedAt: string;
  }>();

  for (const order of orders) {
    if (!["partially_received", "received"].includes(order.status)) continue;
    for (const line of order.lines) {
      if (line.receivedQuantity <= 0) continue;
      const descriptionKey = line.description
        .trim()
        .toLocaleLowerCase("de-DE")
        .replace(/\s+/g, " ");
      const unitKey = line.unit.trim().toLocaleLowerCase("de-DE");
      const key = `${descriptionKey}::${unitKey}`;
      const existing = groups.get(key);
      const updatedAt = order.updatedAt || `${order.orderDate}T12:00:00.000Z`;
      if (!existing) {
        groups.set(key, {
          description: line.description.trim(),
          unit: line.unit.trim() || "St",
          sampleCount: 1,
          suppliers: new Set([order.supplierName]),
          receivedQuantity: line.receivedQuantity,
          weightedNet: line.receivedQuantity * line.unitPrice,
          minimumUnitPrice: line.unitPrice,
          maximumUnitPrice: line.unitPrice,
          latestUnitPrice: line.unitPrice,
          latestSupplierName: order.supplierName,
          latestReceivedAt: updatedAt,
        });
        continue;
      }
      existing.sampleCount += 1;
      existing.suppliers.add(order.supplierName);
      existing.receivedQuantity += line.receivedQuantity;
      existing.weightedNet += line.receivedQuantity * line.unitPrice;
      existing.minimumUnitPrice = Math.min(existing.minimumUnitPrice, line.unitPrice);
      existing.maximumUnitPrice = Math.max(existing.maximumUnitPrice, line.unitPrice);
      if (updatedAt >= existing.latestReceivedAt) {
        existing.description = line.description.trim();
        existing.unit = line.unit.trim() || "St";
        existing.latestUnitPrice = line.unitPrice;
        existing.latestSupplierName = order.supplierName;
        existing.latestReceivedAt = updatedAt;
      }
    }
  }

  return [...groups.entries()]
    .map(([key, group]) => ({
      key,
      description: group.description,
      unit: group.unit,
      sampleCount: group.sampleCount,
      supplierCount: group.suppliers.size,
      receivedQuantity: Math.round(group.receivedQuantity * 1000) / 1000,
      averageUnitPrice:
        Math.round((group.weightedNet / group.receivedQuantity) * 100) / 100,
      latestUnitPrice: group.latestUnitPrice,
      minimumUnitPrice: group.minimumUnitPrice,
      maximumUnitPrice: group.maximumUnitPrice,
      latestSupplierName: group.latestSupplierName,
      latestReceivedAt: group.latestReceivedAt,
    }))
    .sort((left, right) => right.latestReceivedAt.localeCompare(left.latestReceivedAt))
    .slice(0, 250);
}

export function roleIdForBetaRole(role: "Admin" | "Projektleitung" | "Team") {
  return role === "Admin"
    ? "management"
    : role === "Projektleitung"
      ? "project_manager"
      : "field";
}

export function hasOperationsPermission(
  profiles: WorkspaceRoleProfile[],
  role: "Admin" | "Projektleitung" | "Team",
  permission: OperationsPermission,
) {
  return Boolean(
    profiles
      .find((profile) => profile.id === roleIdForBetaRole(role))
      ?.permissions.includes(permission),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function text(value: unknown, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function nonNegative(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.max(0, Math.round(value * 1000) / 1000)
    : 0;
}

function isoDate(value: unknown, fallback: string) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? value
    : fallback;
}

export function normalizeCostCenters(value: unknown): CostCenter[] {
  if (!Array.isArray(value)) return defaultCostCenters;
  const result = value.flatMap((entry) => {
    if (!isRecord(entry)) return [];
    const id = text(entry.id, 40);
    const name = text(entry.name, 120);
    if (!id || !name) return [];
    return [{
      id,
      name,
      scope: entry.scope === "project" ? "project" as const : "company" as const,
      active: entry.active !== false,
    }];
  });
  return result.length ? result.slice(0, 100) : defaultCostCenters;
}

export function normalizePurchaseOrders(
  value: unknown,
  projects: WorkspaceItem[],
  costCenters: CostCenter[],
): PurchaseOrder[] {
  if (!Array.isArray(value)) return [];
  const projectIds = new Set(projects.map((project) => project.id));
  const costCenterIds = new Set(costCenters.map((center) => center.id));
  const statuses: PurchaseOrderStatus[] = [
    "draft", "pending_approval", "approved", "ordered",
    "partially_received", "received", "cancelled",
  ];
  return value.flatMap((entry) => {
    if (!isRecord(entry) || !Array.isArray(entry.lines)) return [];
    const id = text(entry.id, 80);
    const number = text(entry.number, 80);
    const supplierName = text(entry.supplierName, 160);
    const costCenterId = text(entry.costCenterId, 40);
    const scope = entry.scope === "project" ? "project" as const : "company" as const;
    const projectId = text(entry.projectId, 80) || undefined;
    if (
      !id || !number || !supplierName || !costCenterIds.has(costCenterId) ||
      (scope === "project" && (!projectId || !projectIds.has(projectId)))
    ) return [];
    const lines = entry.lines.flatMap((line) => {
      if (!isRecord(line)) return [];
      const lineId = text(line.id, 80);
      const description = text(line.description, 500);
      const quantity = nonNegative(line.quantity);
      if (!lineId || !description || quantity <= 0) return [];
      return [{
        id: lineId,
        description,
        quantity,
        deliveredQuantity: Math.min(quantity, nonNegative(line.deliveredQuantity ?? quantity)),
        articleNumber: text(line.articleNumber, 80) || undefined,
        unitPriceSnapshot: isRecord(line) && line.unitPriceSnapshot !== undefined ? nonNegative(line.unitPriceSnapshot) : undefined,
        currencySnapshot: /^[A-Z]{3}$/.test(text(line.currencySnapshot, 3)) ? text(line.currencySnapshot, 3) : "EUR",
        unit: text(line.unit, 30) || "St",
        unitPrice: nonNegative(line.unitPrice),
        receivedQuantity: Math.min(quantity, nonNegative(line.receivedQuantity)),
        projectPhaseId: text(line.projectPhaseId, 80) || undefined,
      }];
    });
    if (!lines.length) return [];
    const today = new Date().toISOString().slice(0, 10);
    const status = statuses.includes(entry.status as PurchaseOrderStatus)
      ? entry.status as PurchaseOrderStatus
      : "draft";
    return [{
      id,
      number,
      scope,
      projectId,
      costCenterId,
      supplierName,
      status,
      priority: ["low", "medium", "high", "critical"].includes(String(entry.priority))
        ? entry.priority as PurchaseOrder["priority"]
        : "medium",
      orderDate: isoDate(entry.orderDate, today),
      requiredDate: isoDate(entry.requiredDate, today),
      confirmedDeliveryDate: text(entry.confirmedDeliveryDate, 10) || undefined,
      deliveryAddress: text(entry.deliveryAddress, 500),
      requestedBy: text(entry.requestedBy, 120) || "Unbekannt",
      approvedBy: text(entry.approvedBy, 120) || undefined,
      notes: text(entry.notes, 2000),
      lines,
      createdAt: text(entry.createdAt, 40) || new Date(0).toISOString(),
      updatedAt: text(entry.updatedAt, 40) || new Date(0).toISOString(),
    }];
  }).slice(0, 5000);
}

export function normalizeGoodsReceipts(
  value: unknown,
  orders: PurchaseOrder[],
): GoodsReceipt[] {
  if (!Array.isArray(value)) return [];
  const orderMap = new Map(orders.map((order) => [order.id, order]));
  return value.flatMap((entry) => {
    if (!isRecord(entry) || !Array.isArray(entry.lines)) return [];
    const id = text(entry.id, 80);
    const number = text(entry.number, 80);
    const purchaseOrderId = text(entry.purchaseOrderId, 80);
    const order = orderMap.get(purchaseOrderId);
    if (
      !id ||
      !number ||
      !order ||
      !["ordered", "partially_received", "received"].includes(order.status)
    ) return [];
    const lineIds = new Set(order.lines.map((line) => line.id));
    const lines = entry.lines.flatMap((line) => {
      if (!isRecord(line)) return [];
      const purchaseOrderLineId = text(line.purchaseOrderLineId, 80);
      const quantity = nonNegative(line.quantity);
      return lineIds.has(purchaseOrderLineId) && quantity > 0
        ? [{ purchaseOrderLineId, quantity }]
        : [];
    });
    if (!lines.length) return [];
    return [{
      id,
      number,
      purchaseOrderId,
      projectId: order.projectId,
      supplierDeliveryNoteNumber: text(entry.supplierDeliveryNoteNumber, 120),
      receivedAt: text(entry.receivedAt, 40) || new Date(0).toISOString(),
      receivedBy: text(entry.receivedBy, 120) || "Unbekannt",
      notes: text(entry.notes, 2000),
      lines,
    }];
  }).slice(0, 10_000);
}

export function reconcilePurchaseOrdersWithGoodsReceipts(
  orders: PurchaseOrder[],
  receipts: GoodsReceipt[],
): PurchaseOrder[] {
  const quantities = new Map<string, number>();
  for (const receipt of receipts) {
    for (const line of receipt.lines) {
      const key = `${receipt.purchaseOrderId}::${line.purchaseOrderLineId}`;
      quantities.set(key, (quantities.get(key) ?? 0) + line.quantity);
    }
  }
  return orders.map((order) => {
    if (!["ordered", "partially_received", "received"].includes(order.status)) {
      return order;
    }
    const lines = order.lines.map((line) => ({
      ...line,
      receivedQuantity: Math.min(
        line.quantity,
        Math.round((quantities.get(`${order.id}::${line.id}`) ?? 0) * 1000) / 1000,
      ),
    }));
    const anyReceived = lines.some((line) => line.receivedQuantity > 0);
    const allReceived = lines.every(
      (line) => line.receivedQuantity >= line.quantity - 0.0001,
    );
    return {
      ...order,
      lines,
      status: allReceived
        ? "received"
        : anyReceived
          ? "partially_received"
          : "ordered",
    };
  });
}

export function normalizeSupplierInvoices(
  value: unknown,
  orders: PurchaseOrder[],
): SupplierInvoice[] {
  if (!Array.isArray(value)) return [];
  const orderMap = new Map(orders.map((order) => [order.id, order]));
  const statuses: SupplierInvoiceStatus[] = [
    "pending_review",
    "approved",
    "rejected",
    "paid",
  ];
  return value.flatMap((entry) => {
    if (!isRecord(entry) || !Array.isArray(entry.lines)) return [];
    const id = text(entry.id, 80);
    const number = text(entry.number, 120);
    const purchaseOrderId = text(entry.purchaseOrderId, 80);
    const order = orderMap.get(purchaseOrderId);
    if (!id || !number || !order) return [];
    const orderLines = new Map(order.lines.map((line) => [line.id, line]));
    const lines = entry.lines.flatMap((line) => {
      if (!isRecord(line)) return [];
      const lineId = text(line.id, 80);
      const purchaseOrderLineId = text(line.purchaseOrderLineId, 80);
      const orderLine = orderLines.get(purchaseOrderLineId);
      const quantity = nonNegative(line.quantity);
      if (!lineId || !orderLine || quantity <= 0) return [];
      return [{
        id: lineId,
        purchaseOrderLineId,
        description: text(line.description, 500) || orderLine.description,
        quantity,
        unit: text(line.unit, 30) || orderLine.unit,
        unitPrice: nonNegative(line.unitPrice),
      }];
    });
    if (!lines.length) return [];
    const today = new Date().toISOString().slice(0, 10);
    const createdAt = text(entry.createdAt, 40) || new Date(0).toISOString();
    return [{
      id,
      number,
      supplierName: text(entry.supplierName, 160) || order.supplierName,
      purchaseOrderId,
      projectId: order.projectId,
      invoiceDate: isoDate(entry.invoiceDate, today),
      dueDate: isoDate(entry.dueDate, today),
      taxRate: Math.min(100, nonNegative(entry.taxRate)),
      status: statuses.includes(entry.status as SupplierInvoiceStatus)
        ? entry.status as SupplierInvoiceStatus
        : "pending_review",
      lines,
      createdBy: text(entry.createdBy, 120) || "Unbekannt",
      approvedBy: text(entry.approvedBy, 120) || undefined,
      paidAt: text(entry.paidAt, 40) || undefined,
      createdAt,
      updatedAt: text(entry.updatedAt, 40) || createdAt,
    }];
  }).slice(0, 10_000);
}

export function normalizeDeliveryNotes(
  value: unknown,
  projects: WorkspaceItem[],
  customers: WorkspaceItem[],
): OutgoingDeliveryNote[] {
  if (!Array.isArray(value)) return [];
  const projectIds = new Set(projects.map((project) => project.id));
  const customerIds = new Set(customers.map((customer) => customer.id));
  const statuses: DeliveryNoteStatus[] = [
    "draft", "released", "delivered", "accepted", "cancelled",
  ];
  return value.flatMap((entry) => {
    if (!isRecord(entry) || !Array.isArray(entry.lines)) return [];
    const id = text(entry.id, 80);
    const projectId = text(entry.projectId, 80);
    const customerId = text(entry.customerId, 80);
    const number = text(entry.number, 80);
    if (!id || !number || !projectIds.has(projectId) || !customerIds.has(customerId)) return [];
    const lines = entry.lines.flatMap((line) => {
      if (!isRecord(line)) return [];
      const lineId = text(line.id, 80);
      const description = text(line.description, 500);
      const quantity = nonNegative(line.quantity);
      if (!lineId || !description || quantity <= 0) return [];
      return [{
        id: lineId,
        articleNumber: text(line.articleNumber, 80) || undefined,
        description,
        quantity,
        deliveredQuantity: Math.min(quantity, nonNegative(line.deliveredQuantity ?? line.quantity)),
        unitPriceSnapshot: line.unitPriceSnapshot === undefined ? undefined : nonNegative(line.unitPriceSnapshot),
        currencySnapshot: /^[A-Z]{3}$/.test(text(line.currencySnapshot, 3).toUpperCase()) ? text(line.currencySnapshot, 3).toUpperCase() : "EUR",
        unit: text(line.unit, 30) || "St",
        quoteItemId: text(line.quoteItemId, 80) || undefined,
      }];
    });
    if (!lines.length) return [];
    const today = new Date().toISOString().slice(0, 10);
    const signatureEvidence = parseDeliverySignatureDataUrl(entry.acceptanceSignatureDataUrl);
    return [{
      id,
      number,
      projectId,
      customerId,
      status: statuses.includes(entry.status as DeliveryNoteStatus)
        ? entry.status as DeliveryNoteStatus
        : "draft",
      issueDate: isoDate(entry.issueDate, today),
      deliveryDate: isoDate(entry.deliveryDate, today),
      recipientName: text(entry.recipientName, 160),
      deliveryAddress: text(entry.deliveryAddress, 500),
      orderReference: text(entry.orderReference, 120),
      notes: text(entry.notes, 2000),
      lines,
      acceptedAt: text(entry.acceptedAt, 40) || undefined,
      acceptedBy: text(entry.acceptedBy, 120) || undefined,
      acceptanceRecipient: text(entry.acceptanceRecipient, 200) || undefined,
      acceptanceSignatureDataUrl: signatureEvidence?.dataUrl,
      acceptanceSignatureSha256: signatureEvidence?.sha256,
      createdAt: text(entry.createdAt, 40) || new Date(0).toISOString(),
      updatedAt: text(entry.updatedAt, 40) || new Date(0).toISOString(),
    }];
  }).slice(0, 5000);
}

export function normalizeRoleProfiles(value: unknown): WorkspaceRoleProfile[] {
  if (!Array.isArray(value)) return defaultRoleProfiles;
  return defaultRoleProfiles.map((fallback) => {
    const source = value.find(
      (entry) => isRecord(entry) && entry.id === fallback.id,
    );
    if (!isRecord(source) || !Array.isArray(source.permissions)) return fallback;
    const permissions = source.permissions.filter(
      (permission): permission is OperationsPermission =>
        typeof permission === "string" &&
        allOperationsPermissions.includes(permission as OperationsPermission),
    );
    return {
      ...fallback,
      permissions: [...new Set(permissions)],
    };
  });
}
