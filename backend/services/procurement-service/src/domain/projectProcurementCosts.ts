import { Prisma } from '@bauplan/database';
import { verifiedPurchaseUnitCost } from '@bauplan/common';

type Amount = string | number | { toString(): string };
export const projectCostCategories = ['PURCHASE_POSITION', 'FREIGHT', 'SETUP', 'COATING', 'MATERIAL_SURCHARGE', 'DIRECT_INVOICE'] as const;
type Category = typeof projectCostCategories[number];
export type ProjectCostOrder = {
  id: string; organizationId: string; projectId: string | null; number: string; currency: string; status: string; supplierId: string;
  lines: Array<{ id: string; quantity: Amount; receivedQuantity: Amount; unitPrice: Amount }>;
  goodsReceipts: Array<{ supplierDeliveryNoteNumber: string | null; lines: Array<{ purchaseOrderLineId: string }> }>;
};
export type ProjectCostInvoice = {
  id: string; organizationId: string; purchaseOrderId: string | null; directProjectId?: string | null; supplierId: string; supplierName: string;
  number: string; invoiceNumber: string; invoiceDate: Date; status: string; currency: string; netAmount: Amount;
  approvedAt: Date | null; approvedBy: string | null; matchStatus: string;
  original: { id: string; fileName: string; sha256: string } | null;
  lines: Array<{ id: string; purchaseOrderLineId: string; description: string; unit: string; quantity: Amount; unitPrice: Amount; netAmount: Amount;
    adjustments: Array<{ kind: string; netAmount: Amount }> }>;
  orderAllocations: Array<{ organizationId: string; purchaseOrderId: string; allocatedNetAmount: Amount }>;
  ancillaryCosts: Array<{ id: string; organizationId: string; description: string; costType: string; netAmount: Amount; allocationMethod: string;
    allocations: Array<{ organizationId: string; purchaseOrderId: string; projectId: string | null; allocatedNetAmount: Amount }> }>;
};
const invalid = () => { throw new Error('project_cost_source_inconsistent'); };
const decimal = (value: Amount, precision: number, positive = false) => {
  const text = String(value);
  if (!/^\d+(?:\.\d+)?$/.test(text)) return invalid();
  const result = new Prisma.Decimal(text);
  if (!result.isFinite() || result.decimalPlaces() > precision || result.isNegative() || positive && !result.gt(0)) return invalid();
  return result;
};
const cents = (value: Amount) => BigInt(decimal(value, 2).times(100).toFixed(0));
const roundedCents = (value: Prisma.Decimal) => BigInt(value.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).times(100).toFixed(0));
const money = (value: bigint) => `${value < 0n ? '-' : ''}${(value < 0n ? -value : value) / 100n}.${String((value < 0n ? -value : value) % 100n).padStart(2, '0')}`;
const unique = (ids: string[]) => new Set(ids).size === ids.length && ids.every(Boolean);
const validDate = (value: Date) => value instanceof Date && Number.isFinite(value.valueOf());

type PurchaseLine = ProjectCostInvoice['lines'][number];
export function verifiedPurchaseLineAmount(line: Pick<PurchaseLine, 'quantity' | 'unitPrice' | 'netAmount' | 'adjustments'>) {
  const quantity = decimal(line.quantity, 3, true);
  let calculated = roundedCents(quantity.times(decimal(line.unitPrice, 4)));
  for (const adjustment of line.adjustments) {
    if (!['ALLOWANCE', 'CHARGE'].includes(adjustment.kind)) return invalid();
    calculated += (adjustment.kind === 'CHARGE' ? 1n : -1n) * cents(adjustment.netAmount);
  }
  const actual = cents(line.netAmount);
  if (calculated < 0n || calculated !== actual) return invalid();
  return { quantity, actual };
}

export function purchaseLineUnitCost(line: Pick<PurchaseLine, 'quantity' | 'unitPrice' | 'netAmount' | 'adjustments'>) {
  return verifiedPurchaseUnitCost({ quantity: String(line.quantity), unitPrice: String(line.unitPrice), netAmount: String(line.netAmount),
    adjustments: line.adjustments.map(adjustment => ({ ...adjustment, netAmount: String(adjustment.netAmount) })) }) ?? invalid();
}

export function projectInvoiceCostEvidence(report: ReturnType<typeof buildProjectProcurementCosts>, entryId: string) {
  const first = report.entries[0];
  if (!first) return null;
  const byCategory = new Map<Category, bigint>();
  for (const entry of report.entries) {
    if (entry.invoiceId !== first.invoiceId) return invalid();
    byCategory.set(entry.category, (byCategory.get(entry.category) ?? 0n) + cents(entry.actualNet));
  }
  const selected = report.entries.find(entry => entry.id === entryId);
  return {
    schemaVersion: 1 as const, organizationId: report.organizationId, project: report.project, invoiceId: first.invoiceId,
    status: first.status, currency: first.currency, fullInvoiceNet: first.fullInvoiceNet, originalSha256: first.original?.sha256 ?? null,
    projectNet: money([...byCategory.values()].reduce((sum, value) => sum + value, 0n)),
    categories: projectCostCategories.flatMap(category => {
      const amount = byCategory.get(category);
      return amount === undefined ? [] : [{ category, netAmount: money(amount) }];
    }),
    selectedEntry: selected ? { id: selected.id, category: selected.category, description: selected.description, netAmount: selected.actualNet } : null,
  };
}

/** Read-only projection, not a second ledger. Allocations reconcile, never become additional costs. */
export function buildProjectProcurementCosts(input: { organizationId: string; project: { id: string; number: string; name: string }; now: Date;
  orders: ProjectCostOrder[]; invoices: ProjectCostInvoice[] }) {
  const { organizationId, project, orders, invoices, now } = input;
  if (!organizationId || !project.id || !validDate(now) || !unique(orders.map(order => order.id)) || !unique(invoices.map(invoice => invoice.id))) return invalid();
  const asOfDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(now);
  const orderMap = new Map(orders.map(order => [order.id, order]));
  const lines = new Map<string, { order: ProjectCostOrder; line: ProjectCostOrder['lines'][number] }>();
  for (const order of orders) {
    if (order.organizationId !== organizationId || !/^[A-Z]{3}$/.test(order.currency)) return invalid();
    for (const line of order.lines) {
      if (!line.id || lines.has(line.id)) return invalid();
      const ordered = decimal(line.quantity, 3, true); const received = decimal(line.receivedQuantity, 3);
      decimal(line.unitPrice, 4); if (received.gt(ordered)) return invalid();
      lines.set(line.id, { order, line });
    }
  }
  const approvedQuantities = new Map<string, Prisma.Decimal>();
  const bucket = () => ({ approvedNet: 0n, reviewNet: 0n, orderBasisNet: 0n, priceVarianceNet: 0n, ancillaryNet: 0n,
    openCommitmentNet: 0n, receivedUninvoicedNet: 0n, approvedInvoices: new Set<string>(), reviewInvoices: new Set<string>(),
    categories: new Map<Category, bigint>(projectCostCategories.map(category => [category, 0n])) });
  const buckets = new Map<string, ReturnType<typeof bucket>>();
  const getBucket = (currency: string) => { if (!buckets.has(currency)) buckets.set(currency, bucket()); return buckets.get(currency)!; };
  type Entry = { id: string; invoiceId: string; invoiceNumber: string; supplierInvoiceNumber: string; supplierName: string;
    date: string; status: 'APPROVED' | 'PAID' | 'PENDING_REVIEW'; currency: string; fullInvoiceNet: string; approvedAt: string | null;
    purchaseOrderId: string | null; orderNumber: string | null; orderLineId: string | null; category: Category; description: string;
    quantity: string | null; unit: string | null; actualNet: string; orderBasisNet: string | null; priceVarianceNet: string | null;
    allocationMethod: string; supplierDeliveryNoteNumbers: string[]; original: ProjectCostInvoice['original'] };
  const entries: Entry[] = []; let legacyAllocationCount = 0; let missingOriginalCount = 0; let futureInvoiceCount = 0;
  for (const invoice of invoices) {
    if (invoice.organizationId !== organizationId) return invalid();
    if (invoice.status === 'REJECTED') continue;
    if (!['APPROVED', 'PAID', 'PENDING_REVIEW'].includes(invoice.status) || !/^[A-Z]{3}$/.test(invoice.currency) || !validDate(invoice.invoiceDate)) return invalid();
    const date = invoice.invoiceDate.toISOString().slice(0, 10);
    if (date > asOfDate) { futureInvoiceCount++; continue; }
    const approved = invoice.status === 'APPROVED' || invoice.status === 'PAID';
    if (approved && (!invoice.approvedAt || !validDate(invoice.approvedAt) || !invoice.approvedBy || invoice.matchStatus === 'BLOCKED')) return invalid();
    if (!unique(invoice.lines.map(line => line.id)) || !unique(invoice.ancillaryCosts.map(cost => cost.id))) return invalid();
    const allocated = new Map<string, bigint>(); let invoiceSum = 0n;
    const ownEntries: Entry[] = [];
    const orderFor = (id: string) => {
      const order = orderMap.get(id);
      if (!order || order.supplierId !== invoice.supplierId || approved && order.currency !== invoice.currency) return invalid();
      return order;
    };
    const assign = (orderId: string, amount: bigint) => allocated.set(orderId, (allocated.get(orderId) ?? 0n) + amount);
    const entry = (order: ProjectCostOrder | null, detail: Pick<Entry, 'id' | 'orderLineId' | 'category' | 'description' | 'quantity' | 'unit' | 'actualNet' | 'orderBasisNet' | 'priceVarianceNet' | 'allocationMethod'>): Entry => ({
      ...detail, invoiceId: invoice.id, invoiceNumber: invoice.number, supplierInvoiceNumber: invoice.invoiceNumber, supplierName: invoice.supplierName,
      date, status: invoice.status as Entry['status'], currency: invoice.currency, fullInvoiceNet: money(cents(invoice.netAmount)),
      approvedAt: invoice.approvedAt?.toISOString() ?? null, purchaseOrderId: order?.id ?? null, orderNumber: order?.number ?? null,
      supplierDeliveryNoteNumbers: order ? [...new Set(order.goodsReceipts.filter(receipt => detail.orderLineId === null || receipt.lines.some(line => line.purchaseOrderLineId === detail.orderLineId))
        .flatMap(receipt => receipt.supplierDeliveryNoteNumber ? [receipt.supplierDeliveryNoteNumber] : []))] : [], original: invoice.original,
    });
    if (invoice.directProjectId) {
      if (invoice.purchaseOrderId !== null || invoice.lines.length || invoice.ancillaryCosts.length || invoice.orderAllocations.length
        || !invoice.original || cents(invoice.netAmount) <= 0n) return invalid();
      if (invoice.directProjectId === project.id) ownEntries.push(entry(null, {
        id: `${invoice.id}/direct`, category: 'DIRECT_INVOICE', description: 'Eingangsrechnung ohne Bestellung', actualNet: money(cents(invoice.netAmount)),
        orderLineId: null, quantity: null, unit: null, orderBasisNet: null, priceVarianceNet: null, allocationMethod: 'DIRECT_PROJECT',
      }));
    } else {
      if (!invoice.purchaseOrderId) return invalid();
      orderFor(invoice.purchaseOrderId);
      for (const line of invoice.lines) {
        const target = lines.get(line.purchaseOrderLineId); if (!target) return invalid();
        const order = orderFor(target.order.id);
        const { quantity: qty, actual } = verifiedPurchaseLineAmount(line);
        invoiceSum += actual; assign(order.id, actual);
        if (order.projectId === project.id) {
          const basis = order.currency === invoice.currency ? roundedCents(qty.times(decimal(target.line.unitPrice, 4))) : null;
          ownEntries.push(entry(order, { id: `${invoice.id}/line/${line.id}`, orderLineId: line.purchaseOrderLineId, category: 'PURCHASE_POSITION', description: line.description,
            quantity: qty.toString(), unit: line.unit, actualNet: money(actual), orderBasisNet: basis === null ? null : money(basis),
            priceVarianceNet: basis === null ? null : money(actual - basis), allocationMethod: 'ORDER_LINE' }));
          if (approved) approvedQuantities.set(line.purchaseOrderLineId, (approvedQuantities.get(line.purchaseOrderLineId) ?? new Prisma.Decimal(0)).plus(qty));
        }
      }
      for (const cost of invoice.ancillaryCosts) {
        if (cost.organizationId !== organizationId || !projectCostCategories.includes(cost.costType as Category) || ['PURCHASE_POSITION', 'DIRECT_INVOICE'].includes(cost.costType)
          || !['DIRECT', 'EQUAL_ORDERS', 'PROPORTIONAL_NET'].includes(cost.allocationMethod) || !cost.allocations.length
          || !unique(cost.allocations.map(allocation => allocation.purchaseOrderId))) return invalid();
        let costSum = 0n;
        for (const allocation of cost.allocations) {
          const order = orderFor(allocation.purchaseOrderId);
          if (allocation.organizationId !== organizationId || allocation.projectId !== order.projectId) return invalid();
          const actual = cents(allocation.allocatedNetAmount); costSum += actual; assign(order.id, actual);
          if (allocation.projectId === project.id) ownEntries.push(entry(order, { id: `${invoice.id}/cost/${cost.id}/${order.id}`, orderLineId: null,
            category: cost.costType as Category, description: cost.description, quantity: null, unit: null, actualNet: money(actual), orderBasisNet: null,
            priceVarianceNet: null, allocationMethod: cost.allocationMethod }));
        }
        if (costSum !== cents(cost.netAmount)) return invalid(); invoiceSum += costSum;
      }
      if (invoiceSum !== cents(invoice.netAmount)) return invalid();
      if (invoice.orderAllocations.length) {
        if (!unique(invoice.orderAllocations.map(allocation => allocation.purchaseOrderId)) || invoice.orderAllocations.length !== allocated.size) return invalid();
        for (const allocation of invoice.orderAllocations) {
          orderFor(allocation.purchaseOrderId);
          if (allocation.organizationId !== organizationId || allocated.get(allocation.purchaseOrderId) !== cents(allocation.allocatedNetAmount)) return invalid();
        }
      } else {
        if (invoice.ancillaryCosts.length || allocated.size !== 1 || allocated.get(invoice.purchaseOrderId) !== invoiceSum) return invalid();
        if (ownEntries.length) legacyAllocationCount++;
      }
    }
    if (ownEntries.length && !invoice.original) missingOriginalCount++;
    for (const row of ownEntries) {
      const total = getBucket(invoice.currency); const actual = cents(row.actualNet);
      if (approved) {
        total.approvedNet += actual; total.approvedInvoices.add(invoice.id);
        total.categories.set(row.category, total.categories.get(row.category)! + actual);
        if (row.category === 'PURCHASE_POSITION') { total.orderBasisNet += cents(row.orderBasisNet!); total.priceVarianceNet += actual - cents(row.orderBasisNet!); }
        else if (row.category !== 'DIRECT_INVOICE') total.ancillaryNet += actual;
      } else { total.reviewNet += actual; total.reviewInvoices.add(invoice.id); }
      entries.push(row);
    }
  }
  for (const order of orders.filter(order => order.projectId === project.id && ['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(order.status))) {
    const total = getBucket(order.currency);
    for (const line of order.lines) {
      const ordered = decimal(line.quantity, 3, true); const received = decimal(line.receivedQuantity, 3);
      const invoiced = approvedQuantities.get(line.id) ?? new Prisma.Decimal(0); if (invoiced.gt(received)) return invalid();
      const price = decimal(line.unitPrice, 4);
      total.openCommitmentNet += roundedCents(ordered.minus(received).times(price));
      total.receivedUninvoicedNet += roundedCents(received.minus(invoiced).times(price));
    }
  }
  return { schemaVersion: 1 as const, source: 'central_supplier_invoices' as const, organizationId, project, generatedAt: now.toISOString(), asOfDate,
    totals: [...buckets].sort(([a], [b]) => a.localeCompare(b)).map(([currency, total]) => ({ currency,
      approvedNet: money(total.approvedNet), reviewNet: money(total.reviewNet), orderBasisNet: money(total.orderBasisNet), priceVarianceNet: money(total.priceVarianceNet),
      ancillaryNet: money(total.ancillaryNet), openCommitmentNet: money(total.openCommitmentNet), receivedUninvoicedNet: money(total.receivedUninvoicedNet),
      approvedInvoiceCount: total.approvedInvoices.size, reviewInvoiceCount: total.reviewInvoices.size,
      categories: projectCostCategories.filter(category => category !== 'DIRECT_INVOICE' || total.categories.get(category)! > 0n)
        .map(category => ({ category, netAmount: money(total.categories.get(category)!) })) })),
    entries: entries.sort((a, b) => b.date.localeCompare(a.date) || a.invoiceNumber.localeCompare(b.invoiceNumber) || a.id.localeCompare(b.id)),
    quality: { fullProjectCostComplete: false as const, legacyAllocationCount, missingOriginalCount, futureInvoiceCount,
      missingSources: ['Arbeitszeiten und interne Lohnkosten', 'Sonstige direkte Projektkosten', 'Materialverbrauch und Bestandsbewertung', 'Gutschriften und Rücklieferungen'] },
  };
}
