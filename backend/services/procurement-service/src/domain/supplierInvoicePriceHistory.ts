import { normalizeCalculationUnit, verifiedPurchaseUnitCost } from '@bauplan/common';
import { Prisma } from '@bauplan/database';

export const supplierPriceLookbackDays = 56;
const maxHistoryLines = 2000;
const maxLineAdjustments = 100;

type Amount = { toString(): string };
type InvoiceLinePrice = {
  id: string;
  purchaseOrderLineId: string;
  unit: string;
  quantity: Amount;
  unitPrice: Amount;
  netAmount: Amount;
  adjustments: Array<{ kind: string; netAmount: Amount }>;
};
type PriceReference = {
  state: 'compared';
  invoiceNumber: string;
  invoiceDate: string;
  original: { invoiceId: string; fileName: string; mimeType: string; byteSize: number; sha256: string };
  previousUnitNet: string;
  currentUnitNet: string;
  previousQuantity: string;
  quantityDiffers: boolean;
  direction: 'increased' | 'decreased' | 'unchanged';
  changePercent: number;
  netImpact: string;
} | { state: 'ambiguous' };

type PriceImpact = { comparedPositions: number; extraNet: string; savingsNet: string };

function centsToNet(cents: bigint) {
  const absolute = cents < 0n ? -cents : cents;
  return `${cents < 0n ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

const scaledAmount = (value: Amount, scale: number) => BigInt(new Prisma.Decimal(String(value)).toFixed(scale).replace('.', ''));

const unitKey = (unit: string) => {
  const key = normalizeCalculationUnit(unit);
  return ['c62', 'pcs', 'h87'].includes(key) ? 'stk' : key;
};

function verifiedPrice(line: InvoiceLinePrice) {
  if (line.adjustments.length > maxLineAdjustments) return null;
  const evidence = verifiedPurchaseUnitCost({
    quantity: String(line.quantity), unitPrice: String(line.unitPrice), netAmount: String(line.netAmount),
    adjustments: line.adjustments.map(({ kind, netAmount }) => ({ kind, netAmount: String(netAmount) })),
  });
  if (!evidence) return null;
  // Keep the stated rate when only the extended line total was rounded to cents.
  return new Prisma.Decimal(line.adjustments.length ? evidence.effectiveUnitNet : String(line.unitPrice));
}

export async function readSupplierInvoicePriceHistory(
  tx: Pick<Prisma.TransactionClient, 'supplierInvoiceLine'>,
  invoice: { id: string; organizationId: string; supplierId: string; currency: string; invoiceDate: Date; lines: InvoiceLinePrice[] },
  orders: Array<{ supplierId: string; currency: string; lines: Array<{ id: string; inventoryItemId: string }> }>,
) {
  const references = new Map<string, PriceReference>();
  const history = { lookbackDays: supplierPriceLookbackDays, references, unavailable: false, impact: undefined as PriceImpact | undefined };
  const orderItemIds = new Map(orders.filter(order => order.supplierId === invoice.supplierId && order.currency === invoice.currency)
    .flatMap(order => order.lines.map(line => [line.id, line.inventoryItemId] as const)));
  const itemIds = [...new Set(invoice.lines.flatMap(line => orderItemIds.get(line.purchaseOrderLineId) ?? []))];
  if (!itemIds.length) return history;

  const before = new Date(invoice.invoiceDate.toISOString().slice(0, 10));
  const from = new Date(before);
  from.setUTCDate(from.getUTCDate() - supplierPriceLookbackDays);
  const { organizationId, supplierId, currency } = invoice;
  const rows = await tx.supplierInvoiceLine.findMany({
    where: {
      netAmount: { gt: 0 }, quantity: { gt: 0 }, unit: { not: '' },
      supplierInvoice: {
        id: { not: invoice.id }, organizationId, supplierId, currency, invoiceDate: { gte: from, lt: before },
        status: { in: ['APPROVED', 'PAID'] }, approvedAt: { not: null }, approvedBy: { not: null },
        matchStatus: { not: 'BLOCKED' }, originalDocument: { is: { organizationId } },
      },
      purchaseOrderLine: {
        inventoryItemId: { in: itemIds }, inventoryItem: { organizationId },
        purchaseOrder: { organizationId, supplierId, currency },
      },
    },
    orderBy: [{ supplierInvoice: { invoiceDate: 'desc' } }, { id: 'asc' }],
    take: maxHistoryLines + 1,
    select: {
      id: true, purchaseOrderLineId: true, unit: true, quantity: true, unitPrice: true, netAmount: true,
      adjustments: { take: maxLineAdjustments + 1, select: { kind: true, netAmount: true } },
      purchaseOrderLine: { select: { inventoryItemId: true } },
      supplierInvoice: { select: { id: true, invoiceNumber: true, invoiceDate: true,
        originalDocument: { select: { sha256: true, fileName: true, mimeType: true, byteSize: true } } } },
    },
  });
  if (rows.length > maxHistoryLines) return { ...history, unavailable: true };

  const index = new Map<string, Array<{ price: Prisma.Decimal; invoiceNumber: string; date: string; quantity: string;
    original: Extract<PriceReference, { state: 'compared' }>['original']; centsNumerator: bigint; centsDivisor: bigint }>>();
  for (const row of rows) {
    const unit = unitKey(row.unit);
    const { id, invoiceNumber, invoiceDate, originalDocument } = row.supplierInvoice;
    if (!unit || !originalDocument || !/^[a-f0-9]{64}$/.test(originalDocument.sha256)) continue;
    const price = verifiedPrice(row);
    if (!price?.gt(0)) continue;
    const key = JSON.stringify([row.purchaseOrderLine.inventoryItemId, unit]);
    const adjusted = row.adjustments.length > 0;
    const entry = { price, date: invoiceDate.toISOString().slice(0, 10), invoiceNumber, quantity: String(row.quantity),
      original: { invoiceId: id, ...originalDocument },
      // Prorate the exact adjusted total, avoiding the rounding of the displayed unit price.
      centsNumerator: adjusted ? scaledAmount(row.netAmount, 2) : scaledAmount(price, 4),
      centsDivisor: adjusted ? scaledAmount(row.quantity, 3) : 100000n,
    };
    const latest = index.get(key);
    if (!latest) index.set(key, [entry]);
    else if (latest[0].date === entry.date) latest.push(entry);
  }

  let comparedPositions = 0;
  let extraCents = 0n;
  let savingsCents = 0n;
  for (const line of invoice.lines) {
    const itemId = orderItemIds.get(line.purchaseOrderLineId);
    const sameDay = index.get(JSON.stringify([itemId, unitKey(line.unit)]));
    if (!sameDay) continue;
    const currentPrice = verifiedPrice(line);
    if (!currentPrice) continue;
    const currentQuantity = new Prisma.Decimal(String(line.quantity));
    const reference = sameDay.find(entry => currentQuantity.eq(entry.quantity)) ?? sameDay[0];
    if (sameDay.some(entry => !entry.price.eq(reference.price))) {
      references.set(line.id, { state: 'ambiguous' });
      continue;
    }
    const difference = currentPrice.minus(reference.price);
    const historicalScaledNet = reference.centsNumerator * scaledAmount(currentQuantity, 3);
    const historicalCents = (2n * historicalScaledNet + reference.centsDivisor) / (2n * reference.centsDivisor);
    const invoiceCents = scaledAmount(line.netAmount, 2);
    const cents = difference.isZero() ? 0n : invoiceCents - historicalCents;
    comparedPositions++;
    if (cents > 0n) extraCents += cents;
    if (cents < 0n) savingsCents -= cents;
    references.set(line.id, {
      state: 'compared', invoiceNumber: reference.invoiceNumber, invoiceDate: reference.date, original: reference.original,
      previousUnitNet: reference.price.toFixed(4), currentUnitNet: currentPrice.toFixed(4),
      previousQuantity: reference.quantity, quantityDiffers: !currentQuantity.eq(reference.quantity),
      direction: difference.gt(0) ? 'increased' : difference.lt(0) ? 'decreased' : 'unchanged',
      changePercent: difference.div(reference.price).times(100).toDecimalPlaces(4).toNumber(),
      netImpact: centsToNet(cents),
    });
  }
  if (comparedPositions) history.impact = { comparedPositions, extraNet: centsToNet(extraCents), savingsNet: centsToNet(savingsCents) };
  return history;
}
