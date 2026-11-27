import { Prisma } from '@bauplan/database';
import { ProjectInputError, projectDate } from './projectRecord';

const orderedStatuses = new Set(['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED']);
const day = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;
const invalid = () => new ProjectInputError('project_section_logistics_invalid');

function record(value: unknown, keys: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !keys.includes(key))) throw invalid();
  return value as Record<string, unknown>;
}

function versionOf(value: unknown, minimum: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value >= 2147483647) throw invalid();
  return value;
}

function quantity(value: unknown, allowZero: boolean) {
  if (typeof value !== 'string' || !/^\d{1,15}(?:\.\d{1,3})?$/.test(value)) throw invalid();
  const amount = new Prisma.Decimal(value);
  if (!allowZero && amount.isZero()) throw invalid();
  return amount;
}

export function materialInput(value: unknown) {
  const input = record(value, ['version', 'required', 'received']);
  const version = versionOf(input.version, 0);
  if (input.required === null && input.received === null && version > 0) return { version, plan: null };
  const required = quantity(input.required, false), received = quantity(input.received, true);
  if (received.gt(required)) throw invalid();
  return { version, plan: { required, received } };
}

const fields = ['provider', 'plannedDispatch', 'actualDispatch', 'expectedReturn', 'actualReturn'] as const;
const partialFields = ['totalQuantity', 'returnedQuantity', 'unit', 'partialNote'] as const;
export type SurfaceLogistics = {
  provider: string;
  plannedDispatch: string | null;
  actualDispatch: string | null;
  expectedReturn: string | null;
  actualReturn: string | null;
  totalQuantity?: string | null;
  returnedQuantity?: string | null;
  unit?: string | null;
  partialNote?: string | null;
};

function optionalDecimalString(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{1,15}(?:\.\d{1,3})?$/.test(value.trim())) throw invalid();
  return value.trim();
}

function optionalSafeText(value: unknown, maxLen: number): string | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || value.length > maxLen || /[\p{Cc}\u2028\u2029]/u.test(value)) throw invalid();
  const trimmed = value.trim();
  return trimmed || null;
}

export function logisticsInput(value: unknown, today: string) {
  const input = record(value, ['version', ...fields, ...partialFields]);
  const version = versionOf(input.version, 1);
  if (typeof input.provider !== 'string' || input.provider.length > 160 || /[\p{Cc}\u2028\u2029]/u.test(input.provider)) throw invalid();
  const [plannedDispatch, actualDispatch, expectedReturn, actualReturn] = fields.slice(1).map(name => day(projectDate(input[name])));
  if ((actualDispatch && actualDispatch > today) || (actualReturn && (!actualDispatch || actualReturn < actualDispatch || actualReturn > today))
    || (expectedReturn && (actualDispatch ?? plannedDispatch) && expectedReturn < (actualDispatch ?? plannedDispatch)!)) throw invalid();

  const totalQuantity = optionalDecimalString(input.totalQuantity);
  const returnedQuantity = optionalDecimalString(input.returnedQuantity);
  const unit = optionalSafeText(input.unit, 24);
  const partialNote = optionalSafeText(input.partialNote, 160);

  if (returnedQuantity !== null && totalQuantity === null) throw invalid();
  if (totalQuantity !== null && new Prisma.Decimal(totalQuantity).isZero()) throw invalid();
  if (totalQuantity !== null && returnedQuantity !== null && new Prisma.Decimal(returnedQuantity).gt(new Prisma.Decimal(totalQuantity))) {
    throw invalid();
  }

  const plan: SurfaceLogistics = {
    provider: input.provider.trim(),
    plannedDispatch,
    actualDispatch,
    expectedReturn,
    actualReturn,
    ...(totalQuantity !== null || returnedQuantity !== null || unit !== null || partialNote !== null
      ? { totalQuantity, returnedQuantity, unit, partialNote }
      : {}),
  };
  return { version, plan: Object.values(plan).some(Boolean) ? plan : null };
}

export async function sectionMaterials(tx: Prisma.TransactionClient, organizationId: string, projectId: string) {
  const scope = { organizationId, projectId };
  const [lines, allocations] = await Promise.all([
    tx.purchaseOrderLine.findMany({ where: { purchaseOrder: scope }, orderBy: { id: 'asc' }, take: 1001, select: {
      id: true, quantity: true, receivedQuantity: true, requiredDate: true,
      inventoryItem: { select: { name: true, unit: true } }, purchaseOrder: { select: { number: true, status: true, expectedDate: true } },
    } }),
    tx.projectSectionMaterial.findMany({ where: scope, orderBy: [{ sectionId: 'asc' }, { orderLineId: 'asc' }], take: 2001 }),
  ]);
  if (lines.length > 1000 || allocations.length > 2000) throw new ProjectInputError('project_section_material_limit', 503);
  const byLine = new Map(lines.map(line => [line.id, line]));
  const totals = new Map<string, { required: Prisma.Decimal; received: Prisma.Decimal }>();
  for (const row of allocations) {
    const sum = totals.get(row.orderLineId);
    totals.set(row.orderLineId, { required: row.required.plus(sum?.required ?? 0), received: row.received.plus(sum?.received ?? 0) });
  }
  return {
    lines: lines.map(line => ({ id: line.id, ...line.inventoryItem, number: line.purchaseOrder.number, status: line.purchaseOrder.status,
      quantity: line.quantity.toFixed(3), received: line.receivedQuantity.toFixed(3), expected: day(line.requiredDate ?? line.purchaseOrder.expectedDate), ordered: orderedStatuses.has(line.purchaseOrder.status) })),
    allocations: allocations.map(row => {
      const line = byLine.get(row.orderLineId);
      const sum = totals.get(row.orderLineId)!;
      const confirmed = !!line && orderedStatuses.has(line.purchaseOrder.status) && sum.required.lte(line.quantity);
      const received = confirmed && sum.received.lte(line.receivedQuantity) ? row.received : null;
      return { sectionId: row.sectionId, orderLineId: row.orderLineId, version: row.version, required: row.required.toFixed(3),
        allocatedReceived: row.received.toFixed(3), ordered: confirmed ? Prisma.Decimal.min(row.required, line.quantity).toFixed(3) : null,
        received: received?.toFixed(3) ?? null, missing: received ? row.required.minus(received).toFixed(3) : null };
    }),
  };
}

export async function writeSectionMaterial(tx: Prisma.TransactionClient, scope: { organizationId: string; projectId: string; sectionId: string }, orderLineId: string, input: ReturnType<typeof materialInput>) {
  const key = { sectionId: scope.sectionId, orderLineId };
  const current = await tx.projectSectionMaterial.findUnique({ where: { sectionId_orderLineId: key } });
  if ((current?.version ?? 0) !== input.version) {
    if (current && input.plan && current.version === input.version + 1 && current.required.eq(input.plan.required) && current.received.eq(input.plan.received)) return current.version;
    throw new ProjectInputError('project_section_material_conflict', 409);
  }
  if (!input.plan) {
    await tx.projectSectionMaterial.delete({ where: { sectionId_orderLineId: key, version: input.version } });
    return 0;
  }
  const line = await tx.purchaseOrderLine.findFirst({ where: { id: orderLineId, purchaseOrder: { organizationId: scope.organizationId, projectId: scope.projectId } },
    select: { quantity: true, receivedQuantity: true, purchaseOrder: { select: { status: true } } } });
  if (!line || ['CANCELLED', 'REJECTED'].includes(line.purchaseOrder.status)) throw new ProjectInputError('project_section_order_line_unavailable', 409);
  const totals = await tx.projectSectionMaterial.aggregate({ where: { orderLineId, organizationId: scope.organizationId, projectId: scope.projectId, sectionId: { not: scope.sectionId } }, _sum: { required: true, received: true } });
  if (input.plan.required.plus(totals._sum.required ?? 0).gt(line.quantity)
    || input.plan.received.plus(totals._sum.received ?? 0).gt(orderedStatuses.has(line.purchaseOrder.status) ? line.receivedQuantity : 0)) {
    throw new ProjectInputError('project_section_material_quantity_conflict', 409);
  }
  if (current?.required.eq(input.plan.required) && current.received.eq(input.plan.received)) return current.version;
  const saved = current ? await tx.projectSectionMaterial.update({ where: { sectionId_orderLineId: key, version: input.version }, data: { ...input.plan, version: { increment: 1 } } })
    : await tx.projectSectionMaterial.create({ data: { ...scope, ...key, ...input.plan } });
  return saved.version;
}
