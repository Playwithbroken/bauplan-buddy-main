import { purchasePositionBasis } from '@bauplan/database';
import type { buildProjectProcurementCosts } from './projectProcurementCosts';
import { PurchaseSectionError, purchaseSectionId } from './projectPurchaseSections';

type CostReport = ReturnType<typeof buildProjectProcurementCosts>;
type Position = { positionId: string; position: number; title: string; plannedNet: string | null };
export type PurchasePositionSplit = { positionId: string; net: string };
type Saved = { entryId: string; supplierInvoiceId: string; version: number; basis: string; splits: unknown };
const invalid = () => new PurchaseSectionError(400, 'purchase_position_input_invalid');
const inconsistent = () => new PurchaseSectionError(503, 'purchase_position_source_invalid');
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const digest = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const entryKey = (value: unknown): value is string => typeof value === 'string' && value.length <= 500 && /^[A-Za-z0-9][A-Za-z0-9._:/-]+$/.test(value);
const positive = (value: unknown): value is string => typeof value === 'string' && /^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(value) && value !== '0.00';
const cents = (value: string) => BigInt(value.replace('.', ''));
const euro = (value: bigint) => `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;

function readSplits(value: unknown): PurchasePositionSplit[] {
  if (!Array.isArray(value) || value.length > 50) throw invalid();
  const ids = new Set<string>();
  return value.map(row => {
    if (!object(row) || Object.keys(row).length !== 2 || !purchaseSectionId(row.positionId) || !positive(row.net) || ids.has(row.positionId)) throw invalid();
    ids.add(row.positionId);
    return { positionId: row.positionId, net: row.net };
  }).sort((a, b) => a.positionId.localeCompare(b.positionId));
}

export function readPurchasePositionChange(value: unknown) {
  if (!object(value) || Object.keys(value).length !== 5 || !entryKey(value.entryId) || !digest(value.basis) ||
    typeof value.expectedVersion !== 'number' || !Number.isInteger(value.expectedVersion) || value.expectedVersion < 0 ||
    value.expectedVersion >= 2147483647 || typeof value.reason !== 'string' || value.reason.trim().length < 5 ||
    value.reason.trim().length > 500 || /[\x00-\x1f\x7f]/.test(value.reason)) throw invalid();
  return { entryId: value.entryId, basis: value.basis, expectedVersion: value.expectedVersion, reason: value.reason.trim(), splits: readSplits(value.splits) };
}

const allocated = (splits: PurchasePositionSplit[]) => splits.reduce((sum, split) => sum + cents(split.net), 0n);
export function verifyPurchasePositionSplits(splits: PurchasePositionSplit[], positions: Position[], amount: string) {
  const ids = new Set(positions.map(row => row.positionId));
  if (splits.some(split => !ids.has(split.positionId)) || allocated(splits) > cents(amount)) {
    throw new PurchaseSectionError(422, 'purchase_position_split_invalid');
  }
}

export function buildPurchasePositions(report: CostReport, offer: { id: string; number: string; positions: Position[] }, saved: Saved[], canWrite: boolean) {
  if (report.entries.length > 20000 || saved.length > 2000) throw inconsistent();
  const totals = new Map(offer.positions.map(row => [row.positionId, 0n]));
  const prior = new Map(saved.map(row => [row.entryId, row]));
  const byEntry = new Set<string>();
  const entries = [];
  let projectActual = 0n;
  let totalAssigned = 0n;
  for (const row of report.entries) {
    if (row.currency !== 'EUR' || row.status === 'PENDING_REVIEW') continue;
    if (byEntry.has(row.id)) throw inconsistent();
    byEntry.add(row.id);
    projectActual += cents(row.actualNet);
    if (!row.approvedAt || !digest(row.original?.sha256) || !positive(row.actualNet) || !entryKey(row.id)) continue;
    const basis = purchasePositionBasis(report.organizationId, report.project.id, offer.id, row.id, row.approvedAt, row.original.sha256, row.actualNet);
    const previous = prior.get(row.id);
    if (previous && previous.supplierInvoiceId !== row.invoiceId) throw inconsistent();
    let needsReview = !!previous && previous.basis !== basis;
    let splits: PurchasePositionSplit[] = [];
    if (previous && !needsReview) {
      try { splits = readSplits(previous.splits); } catch { throw inconsistent(); }
      if (splits.some(split => !totals.has(split.positionId))) { needsReview = true; splits = []; }
    }
    const applied = allocated(splits);
    if (applied > cents(row.actualNet)) throw inconsistent();
    for (const split of splits) totals.set(split.positionId, totals.get(split.positionId)! + cents(split.net));
    totalAssigned += applied;
    entries.push({ entryId: row.id, invoiceId: row.invoiceId, amount: row.actualNet, basis, version: previous?.version ?? 0, needsReview, splits });
  }
  if (projectActual !== cents(report.totals.find(total => total.currency === 'EUR')?.approvedNet ?? '0.00')) throw inconsistent();
  return {
    schemaVersion: 1 as const, organizationId: report.organizationId, projectId: report.project.id, quoteNumber: offer.number,
    canWrite, actualNet: euro(projectActual), unassignedNet: euro(projectActual - totalAssigned), entries,
    positions: offer.positions.map(row => ({ ...row, actualNet: euro(totals.get(row.positionId)!) })),
  };
}
