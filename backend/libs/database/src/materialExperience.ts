import { createHash } from 'node:crypto';
import { Prisma } from './generated';
import { readCompletedOfferPosition } from './laborExperience';

const hash = (fields: unknown[]) => createHash('sha256').update(JSON.stringify(fields)).digest('hex');
export function purchasePositionBasis(organizationId: string, projectId: string, quoteId: string, entryId: string,
  approvedAt: string, originalSha256: string, actualNet: string) {
  return hash([organizationId, projectId, quoteId, entryId, approvedAt, originalSha256, actualNet]);
}
type VerifyLine = (line: { quantity: string; unitPrice: string; netAmount: string; adjustments: { kind: string; netAmount: string }[] }) => unknown;
const money = /^(?:0|[1-9]\d{0,15})\.\d{2}$/;
const digest = /^[a-f0-9]{64}$/;

export async function readMaterialExperienceBasis(tx: Prisma.TransactionClient, organizationId: string, projectId: string,
  quoteItemId: string, verifyLine: VerifyLine) {
  const completed = await readCompletedOfferPosition(tx, organizationId, projectId, quoteItemId);
  if (!completed) return null;
  const { project, item, quoteId } = completed;
  const rows = await tx.projectPurchasePositionDistribution.findMany({
    where: { organizationId, projectId, splits: { array_contains: [{ positionId: quoteItemId }] } },
    select: { supplierInvoiceId: true, entryId: true, basis: true, version: true, splits: true },
    orderBy: { entryId: 'asc' }, take: 2001,
  });
  if (rows.length > 2000) return null;
  const distributions = rows.flatMap(row => {
    const prefix = row.supplierInvoiceId + '/line/';
    return row.entryId.startsWith(prefix) ? [{ ...row, lineId: row.entryId.slice(prefix.length) }] : [];
  });
  if (!distributions.length || distributions.length > 100) return null;
  const asOf = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  const lines = await tx.supplierInvoiceLine.findMany({ where: {
    id: { in: distributions.map(row => row.lineId) },
    supplierInvoice: { organizationId, currency: 'EUR', status: { in: ['APPROVED', 'PAID'] }, matchStatus: { not: 'BLOCKED' },
      approvedAt: { not: null }, approvedBy: { not: null }, invoiceDate: { lte: new Date(asOf) },
      originalDocument: { is: { organizationId } }, supplier: { organizationId } },
    purchaseOrderLine: { inventoryItem: { organizationId }, purchaseOrder: { organizationId, projectId, currency: 'EUR' } },
  }, select: {
    id: true, quantity: true, unitPrice: true, netAmount: true,
    adjustments: { select: { kind: true, netAmount: true }, take: 1001 },
    purchaseOrderLine: { select: { purchaseOrder: { select: { supplierId: true } } } },
    supplierInvoice: { select: { id: true, number: true, invoiceNumber: true, supplierId: true, approvedAt: true,
      originalDocument: { select: { sha256: true } } } },
  } });
  const indexed = new Map(lines.map(line => [line.id, line]));
  const evidence = [];
  let net = new Prisma.Decimal(0);
  for (const row of distributions) {
    const line = indexed.get(row.lineId);
    const invoice = line?.supplierInvoice;
    const sha = invoice?.originalDocument?.sha256;
    if (!line || !invoice?.approvedAt || invoice.id !== row.supplierInvoiceId || !sha || !digest.test(sha) ||
      line.purchaseOrderLine.purchaseOrder.supplierId !== invoice.supplierId || line.adjustments.length > 1000 ||
      !verifyLine({ quantity: line.quantity.toFixed(), unitPrice: line.unitPrice.toFixed(), netAmount: line.netAmount.toFixed(),
        adjustments: line.adjustments.map(part => ({ kind: part.kind, netAmount: part.netAmount.toFixed() })) }) ||
      row.basis !== purchasePositionBasis(organizationId, projectId, quoteId, row.entryId,
        invoice.approvedAt.toISOString(), sha, line.netAmount.toFixed(2))) return null;
    const splits = Array.isArray(row.splits) ? row.splits : [];
    const ids = new Set<string>();
    let total = new Prisma.Decimal(0);
    let assigned: string | null = null;
    if (splits.length > 50) return null;
    for (const part of splits) {
      if (!part || typeof part !== 'object' || Array.isArray(part) || typeof part.positionId !== 'string' ||
        typeof part.net !== 'string' || part.net === '0.00' || !money.test(part.net) || ids.has(part.positionId)) return null;
      ids.add(part.positionId);
      total = total.plus(part.net);
      if (part.positionId === quoteItemId) assigned = part.net;
    }
    if (assigned === null || total.gt(line.netAmount)) return null;
    net = net.plus(assigned);
    evidence.push({ entryId: row.entryId, version: row.version, basis: row.basis, invoiceId: invoice.id, invoiceNumber: invoice.number,
      supplierInvoiceNumber: invoice.invoiceNumber, originalSha256: sha, assignedNet: assigned });
  }
  const rate = net.div(item.quantity).toDecimalPlaces(4, Prisma.Decimal.ROUND_HALF_UP);
  if (!rate.gt(0) || rate.gt(1000000)) return null;
  const quantity = item.quantity.toFixed();
  return {
    fingerprint: hash([organizationId, projectId, quoteId, quoteItemId, quantity, item.unit, evidence]),
    quoteItemId, position: item.position, quoteNumber: item.quote.number, projectNumber: project.number, projectId,
    title: item.description.trim().slice(0, 200) || `Position ${item.position}`, description: item.description.slice(0, 4000),
    metadata: item.metadata, unit: item.unit,
    quantity, materialNet: net.toFixed(2), materialPerUnit: rate.toFixed(4), evidence,
  };
}
