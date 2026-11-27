import { normalizeCalculationUnit, verifiedPurchaseUnitCost, type QuotePurchaseCostEvidence, type QuotePurchaseCostSelection } from '@bauplan/common';
import type { Prisma } from '@bauplan/database';
import { QuoteEditError } from './quoteDraft';

type CostActor = { organizationId: string; userId?: string; role?: string };
const digest = /^[a-f0-9]{64}$/;
const identifier = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/;
const rate = /^\d{1,7}\.\d{4}$/;

export async function assertQuotePurchaseCostAccess(tx: Prisma.TransactionClient, actor: CostActor) {
  const { organizationId, userId, role } = actor;
  if (!userId || !identifier.test(userId) || (role !== 'ADMIN' && role !== 'MANAGER')) {
    throw new QuoteEditError('quote_purchase_cost_permission_denied', 403);
  }
  const member = await tx.user.findFirst({
    where: { organizationId, supabaseId: userId, role, status: 'ACTIVE' },
    select: { id: true },
  });
  if (!member) throw new QuoteEditError('quote_purchase_cost_permission_denied', 403);
}

export function readQuotePurchaseCostSelections(positions: Array<{ purchaseCostSource?: unknown }>) {
  const selections = new Map<number, QuotePurchaseCostSelection>();
  positions.forEach(({ purchaseCostSource }, index) => {
    if (purchaseCostSource === undefined) return;
    if (!purchaseCostSource || typeof purchaseCostSource !== 'object' || Array.isArray(purchaseCostSource)) {
      throw new QuoteEditError('quote_purchase_cost_input_invalid');
    }
    const { lineId, originalSha256, effectiveUnitNet } = purchaseCostSource as Partial<QuotePurchaseCostSelection>;
    if (Object.keys(purchaseCostSource).length !== 3 ||
      typeof lineId !== 'string' || !identifier.test(lineId) ||
      typeof originalSha256 !== 'string' || !digest.test(originalSha256) ||
      typeof effectiveUnitNet !== 'string' || !rate.test(effectiveUnitNet) ||
      Number(effectiveUnitNet) <= 0 || Number(effectiveUnitNet) > 1000000) {
      throw new QuoteEditError('quote_purchase_cost_input_invalid');
    }
    selections.set(index, { lineId, originalSha256, effectiveUnitNet });
  });
  return selections;
}

export async function verifyQuotePurchaseCostSources(
  tx: Prisma.TransactionClient, actor: CostActor, positions: Array<{ unit: string }>,
  selections: Map<number, QuotePurchaseCostSelection>,
) {
  await assertQuotePurchaseCostAccess(tx, actor);
  const { organizationId } = actor;
  const asOfDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  const rows = await tx.supplierInvoiceLine.findMany({
    where: {
      id: { in: [...new Set([...selections.values()].map(({ lineId }) => lineId))] },
      netAmount: { gt: 0 }, quantity: { gt: 0 }, unit: { not: '' },
      supplierInvoice: { organizationId, status: { in: ['APPROVED', 'PAID'] }, currency: 'EUR',
        approvedAt: { not: null }, approvedBy: { not: null }, matchStatus: { not: 'BLOCKED' },
        invoiceDate: { lte: new Date(asOfDate) }, supplier: { organizationId }, originalDocument: { is: { organizationId } } },
      purchaseOrderLine: { inventoryItem: { organizationId }, purchaseOrder: { organizationId, currency: 'EUR' } },
    },
    select: {
      id: true, unit: true, quantity: true, unitPrice: true, netAmount: true,
      adjustments: { take: 1001, select: { kind: true, netAmount: true } },
      purchaseOrderLine: { select: { inventoryItem: { select: { sku: true, name: true } },
        purchaseOrder: { select: { supplierId: true } } } },
      supplierInvoice: { select: { id: true, number: true, invoiceNumber: true, invoiceDate: true, supplierId: true,
        supplier: { select: { name: true } }, originalDocument: { select: { sha256: true } } } },
    },
  });
  const byId = new Map(rows.map(line => [line.id, line]));
  const evidence = new Map<number, QuotePurchaseCostEvidence>();
  for (const [index, selection] of selections) {
    const line = byId.get(selection.lineId);
    const targetUnit = normalizeCalculationUnit(positions[index].unit);
    if (!line || !targetUnit || targetUnit !== normalizeCalculationUnit(line.unit) || line.adjustments.length > 1000) {
      throw new QuoteEditError('quote_purchase_cost_source_changed', 409);
    }
    const { supplierInvoice: invoice, purchaseOrderLine: orderLine } = line;
    const costs = verifiedPurchaseUnitCost({
      quantity: line.quantity.toFixed(), unitPrice: line.unitPrice.toFixed(), netAmount: line.netAmount.toFixed(),
      adjustments: line.adjustments.map(({ kind, netAmount }) => ({ kind, netAmount: netAmount.toFixed() })),
    });
    if (!costs || costs.effectiveUnitNet !== selection.effectiveUnitNet ||
      invoice.originalDocument?.sha256 !== selection.originalSha256 || invoice.supplierId !== orderLine.purchaseOrder.supplierId) {
      throw new QuoteEditError('quote_purchase_cost_source_changed', 409);
    }
    evidence.set(index, {
      schemaVersion: 1, lineId: line.id, invoiceId: invoice.id, invoiceNumber: invoice.number,
      supplierInvoiceNumber: invoice.invoiceNumber, supplierName: invoice.supplier.name,
      invoiceDate: invoice.invoiceDate.toISOString().slice(0, 10), originalSha256: selection.originalSha256,
      sku: orderLine.inventoryItem.sku, itemName: orderLine.inventoryItem.name, unit: line.unit, ...costs,
    });
  }
  return evidence;
}
