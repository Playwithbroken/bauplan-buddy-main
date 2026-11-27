import { createHash } from 'node:crypto';
import type { buildProjectProcurementCosts } from './projectProcurementCosts';

type CostReport = ReturnType<typeof buildProjectProcurementCosts>;
type CostEntry = CostReport['entries'][number];
type Section = { id: string; name: string };
type Split = { sectionId: string; net: string };
type Stored = { supplierInvoiceId: string; version: number; basis: string; splits: unknown };

export class PurchaseSectionError extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

export const purchaseSectionId = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const basisHash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const positiveNet = (value: unknown): value is string => typeof value === 'string' && /^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(value) && value !== '0.00';
const cents = (value: string) => BigInt(value.replace('.', ''));
const money = (value: bigint) => `${value / 100n}.${String(value % 100n).padStart(2, '0')}`;

function readSplits(value: unknown): Split[] {
  const invalid = new PurchaseSectionError(400, 'purchase_section_input_invalid');
  if (!Array.isArray(value) || value.length > 100) throw invalid;
  const seen = new Set<string>();
  const rows = value.map(row => {
    if (!record(row) || Object.keys(row).length !== 2 || !purchaseSectionId(row.sectionId) || !positiveNet(row.net) || seen.has(row.sectionId)) throw invalid;
    seen.add(row.sectionId);
    return { sectionId: row.sectionId, net: row.net };
  });
  return rows.sort((a, b) => a.sectionId.localeCompare(b.sectionId));
}

export function purchaseSectionChange(value: unknown) {
  if (!record(value) || Object.keys(value).length !== 4 || !basisHash(value.basis) || typeof value.expectedVersion !== 'number'
    || !Number.isInteger(value.expectedVersion) || value.expectedVersion < 0 || value.expectedVersion >= 2147483647
    || typeof value.reason !== 'string' || value.reason.trim().length < 5 || value.reason.trim().length > 500 || /[\x00-\x1f\x7f]/.test(value.reason)) {
    throw new PurchaseSectionError(400, 'purchase_section_input_invalid');
  }
  return { basis: value.basis, expectedVersion: value.expectedVersion, reason: value.reason.trim(), splits: readSplits(value.splits) };
}

export function buildPurchaseSections(report: CostReport, sections: Section[], saved: Stored[], canWrite: boolean, viewerId: string) {
  const invalid = new PurchaseSectionError(503, 'purchase_section_source_invalid');
  if (sections.length > 1000 || saved.length > 2000) throw invalid;
  const totals = new Map(sections.map(section => [section.id, 0n]));
  const distributions = new Map(saved.map(row => [row.supplierInvoiceId, row]));
  const groups = new Map<string, CostEntry[]>();
  for (const entry of report.entries) {
    if (entry.currency !== 'EUR' || entry.status === 'PENDING_REVIEW') continue;
    const group = groups.get(entry.invoiceId) ?? [];
    group.push(entry);
    groups.set(entry.invoiceId, group);
  }

  let projectNet = 0n;
  let unassignedNet = 0n;
  const invoices = [];
  for (const [invoiceId, entries] of groups) {
    const entry = entries[0];
    const amount = entries.reduce((sum, item) => sum + cents(item.actualNet), 0n);
    if (amount === 0n) continue;
    const proof = entries.map(row => [row.id, row.actualNet]).sort(([a], [b]) => a.localeCompare(b));
    const basis = createHash('sha256').update(JSON.stringify([entry.approvedAt, report.project.id, proof])).digest('hex');
    const previous = distributions.get(invoiceId);
    let splits: Split[] = [];
    let needsReview = !!previous && previous.basis !== basis;
    if (previous && !needsReview) {
      try { splits = readSplits(previous.splits); } catch { throw invalid; }
      if (splits.some(split => !totals.has(split.sectionId))) { needsReview = true; splits = []; }
    }
    const assigned = splits.reduce((sum, split) => sum + cents(split.net), 0n);
    if (assigned > amount) throw invalid;
    for (const split of splits) totals.set(split.sectionId, totals.get(split.sectionId)! + cents(split.net));
    projectNet += amount;
    unassignedNet += amount - assigned;
    invoices.push({
      invoiceId, invoiceNumber: entry.invoiceNumber, supplierInvoiceNumber: entry.supplierInvoiceNumber, supplierName: entry.supplierName,
      basis, version: previous?.version ?? 0, projectNet: money(amount), remainingNet: money(amount - assigned), needsReview, splits,
    });
  }
  if (projectNet !== cents(report.totals.find(total => total.currency === 'EUR')?.approvedNet ?? '0.00')) throw invalid;
  return {
    organizationId: report.organizationId, projectId: report.project.id, viewerId, asOfDate: report.asOfDate,
    schemaVersion: 1 as const, currency: 'EUR' as const, canWrite,
    projectNet: money(projectNet), unassignedNet: money(unassignedNet), invoices,
    sections: sections.map(section => ({ ...section, net: money(totals.get(section.id)!) })),
    foreignCurrency: report.totals.some(total => total.currency !== 'EUR' && cents(total.approvedNet) > 0n),
  };
}

export function verifyPurchaseSectionSplits(splits: Split[], sections: Section[], projectNet: string) {
  const ids = new Set(sections.map(section => section.id));
  if (splits.some(split => !ids.has(split.sectionId))) throw new PurchaseSectionError(422, 'purchase_section_unavailable');
  if (splits.reduce((sum, split) => sum + cents(split.net), 0n) > cents(projectNet)) throw new PurchaseSectionError(422, 'purchase_section_amount_exceeded');
}
