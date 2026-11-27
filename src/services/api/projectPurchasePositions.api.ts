import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

export type PositionPurchaseSplit = { positionId: string; net: string };
export type PositionPurchaseEntry = {
  entryId: string; invoiceId: string; amount: string; basis: string; version: number; needsReview: boolean;
  splits: PositionPurchaseSplit[];
};
export type PurchasePositionReport = {
  schemaVersion: 1; organizationId: string; projectId: string; quoteNumber: string; canWrite: boolean;
  canLearn?: boolean;
  actualNet: string; unassignedNet: string; entries: PositionPurchaseEntry[];
  positions: { positionId: string; position: number; title: string; plannedNet: string | null; actualNet: string }[];
};
type Change = { entryId: string; basis: string; expectedVersion: number; reason: string; splits: PositionPurchaseSplit[] };

const money = (value: unknown): value is string => typeof value === 'string' && /^(?:0|[1-9]\d{0,26})\.\d{2}$/.test(value);
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown, limit: number): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= limit;
export const purchasePositionCents = (amount: string) => BigInt(amount.replace('.', ''));
const path = (projectId: string) => `/procurement/projects/${encodeURIComponent(projectId)}/purchase-positions`;

function isPosition(row: unknown): row is PurchasePositionReport['positions'][number] {
  return object(row) && text(row.positionId, 128) && typeof row.position === 'number' && Number.isSafeInteger(row.position) && row.position > 0 &&
    text(row.title, 200) && money(row.actualNet) && (row.plannedNet === null || money(row.plannedNet));
}
function isEntry(row: unknown): row is PositionPurchaseEntry {
  return object(row) && text(row.entryId, 500) && text(row.invoiceId, 128) && money(row.amount) && row.amount !== '0.00' &&
    typeof row.basis === 'string' && /^[a-f0-9]{64}$/.test(row.basis) && typeof row.version === 'number' &&
    Number.isSafeInteger(row.version) && row.version >= 0 && typeof row.needsReview === 'boolean' &&
    Array.isArray(row.splits) && row.splits.length <= 50 && (!(row.needsReview || row.version === 0) || row.splits.length === 0) &&
    row.splits.every(split => object(split) && text(split.positionId, 128) && money(split.net) && split.net !== '0.00') &&
    new Set(row.splits.map(split => split.positionId)).size === row.splits.length;
}

export function isPurchasePositionReport(value: unknown, projectId: string, organizationId: string): value is PurchasePositionReport {
  if (!object(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || value.projectId !== projectId ||
    !text(value.quoteNumber, 120) || typeof value.canWrite !== 'boolean' || (value.canLearn !== undefined && typeof value.canLearn !== 'boolean') ||
    !money(value.actualNet) || !money(value.unassignedNet) ||
    !Array.isArray(value.positions) || !value.positions.length || value.positions.length > 500 || !value.positions.every(isPosition) ||
    !Array.isArray(value.entries) || value.entries.length > 20000 || !value.entries.every(isEntry)) return false;
  const expected = new Map<string, bigint>();
  const ids = new Set(value.positions.map(row => row.positionId));
  if (ids.size !== value.positions.length || new Set(value.entries.map(row => row.entryId)).size !== value.entries.length) return false;
  let assigned = 0n;
  let available = 0n;
  for (const entry of value.entries) {
    let subtotal = 0n;
    for (const split of entry.splits) {
      if (!ids.has(split.positionId)) return false;
      const net = purchasePositionCents(split.net);
      subtotal += net;
      expected.set(split.positionId, (expected.get(split.positionId) ?? 0n) + net);
    }
    const amount = purchasePositionCents(entry.amount);
    if (subtotal > amount) return false;
    available += amount;
    assigned += subtotal;
  }
  const projectTotal = purchasePositionCents(value.actualNet);
  return available <= projectTotal && assigned + purchasePositionCents(value.unassignedNet) === projectTotal &&
    value.positions.every(position => purchasePositionCents(position.actualNet) === (expected.get(position.positionId) ?? 0n));
}

export async function getPurchasePositions(projectId: string, organizationId: string, options?: ApiRequestOptions) {
  const { data } = await apiClient.get<{ data: unknown }>(path(projectId), { ...options, retries: 0 });
  if (data === null) return null;
  if (!isPurchasePositionReport(data, projectId, organizationId)) throw new Error('purchase_position_response_invalid');
  return data;
}

export async function savePurchasePositions(projectId: string, input: Change, options?: ApiRequestOptions) {
  const { data } = await apiClient.post<{ data: unknown }>(path(projectId), input, { ...options, retries: 0 });
  if (!object(data) || data.projectId !== projectId || data.entryId !== input.entryId ||
    data.basis !== input.basis || (data.version !== input.expectedVersion && data.version !== input.expectedVersion + 1)) {
    throw new Error('purchase_position_response_invalid');
  }
  return data;
}
