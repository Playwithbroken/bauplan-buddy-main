import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

type PurchaseSplit = { sectionId: string; net: string };
export type SectionPurchaseInvoice = {
  invoiceId: string; invoiceNumber: string; supplierInvoiceNumber: string; supplierName: string;
  basis: string; version: number; projectNet: string; remainingNet: string; needsReview: boolean; splits: PurchaseSplit[];
};
export type PurchaseSectionReport = {
  asOfDate: string; canWrite: boolean; projectNet: string; unassignedNet: string; foreignCurrency: boolean;
  invoices: SectionPurchaseInvoice[]; sections: Array<{ id: string; name: string; net: string }>;
};
type Change = { basis: string; expectedVersion: number; reason: string; splits: PurchaseSplit[] };
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const net = (value: unknown): value is string => typeof value === 'string' && /^(?:0|[1-9]\d{0,19})\.\d{2}$/.test(value);
export const purchaseCents = (value: string) => BigInt(value.replace('.', ''));
const id = (value: unknown): value is string => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
const text = (value: unknown): value is string => typeof value === 'string' && !!value.trim();
const day = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;

export function isPurchaseSectionReport(value: unknown, projectId: string, organizationId: string, viewerId: string): value is PurchaseSectionReport {
  if (!record(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || value.projectId !== projectId || value.viewerId !== viewerId
    || value.currency !== 'EUR' || !day(value.asOfDate) || typeof value.canWrite !== 'boolean' || typeof value.foreignCurrency !== 'boolean'
    || !net(value.projectNet) || !net(value.unassignedNet) || !Array.isArray(value.sections) || value.sections.length > 1000
    || !Array.isArray(value.invoices) || value.invoices.length > 2000) return false;
  const sections = new Map<string, { reported: bigint; calculated: bigint }>();
  for (const section of value.sections) {
    if (!record(section) || !id(section.id) || !text(section.name) || !net(section.net) || sections.has(section.id)) return false;
    sections.set(section.id, { reported: purchaseCents(section.net), calculated: 0n });
  }
  const invoices = new Set<string>();
  let projectNet = 0n, unassignedNet = 0n;
  for (const invoice of value.invoices) {
    if (!record(invoice) || !id(invoice.invoiceId) || invoices.has(invoice.invoiceId) || !text(invoice.invoiceNumber)
      || !text(invoice.supplierInvoiceNumber) || !text(invoice.supplierName) || typeof invoice.basis !== 'string' || !/^[a-f0-9]{64}$/.test(invoice.basis)
      || typeof invoice.version !== 'number' || !Number.isInteger(invoice.version) || invoice.version < 0 || invoice.version > 2147483647
      || !net(invoice.projectNet) || invoice.projectNet === '0.00' || !net(invoice.remainingNet) || typeof invoice.needsReview !== 'boolean'
      || !Array.isArray(invoice.splits) || invoice.splits.length > 100
      || (invoice.splits.length > 0 && (invoice.needsReview || invoice.version === 0))) return false;
    const assigned = new Set<string>();
    let sum = 0n;
    for (const split of invoice.splits) {
      if (!record(split) || !id(split.sectionId) || assigned.has(split.sectionId) || !net(split.net) || split.net === '0.00') return false;
      const section = sections.get(split.sectionId);
      if (!section) return false;
      assigned.add(split.sectionId);
      const amount = purchaseCents(split.net);
      sum += amount;
      section.calculated += amount;
    }
    const remaining = purchaseCents(invoice.remainingNet), amount = purchaseCents(invoice.projectNet);
    if (sum + remaining !== amount) return false;
    invoices.add(invoice.invoiceId);
    unassignedNet += remaining;
    projectNet += amount;
  }
  return unassignedNet === purchaseCents(value.unassignedNet) && projectNet === purchaseCents(value.projectNet)
    && [...sections.values()].every(section => section.reported === section.calculated);
}

const endpoint = (projectId: string) => `/procurement/projects/${encodeURIComponent(projectId)}/purchase-sections`;
export async function getPurchaseSections(projectId: string, organizationId: string, viewerId: string, options?: ApiRequestOptions) {
  const response = await apiClient.get<{ data: unknown }>(endpoint(projectId), { ...options, retries: 0 });
  if (!isPurchaseSectionReport(response.data, projectId, organizationId, viewerId)) throw new Error('purchase_section_report_invalid');
  return response.data;
}

export async function savePurchaseSections(projectId: string, invoiceId: string, change: Change, options?: ApiRequestOptions) {
  const response = await apiClient.post<{ data: unknown }>(endpoint(projectId) + '/' + encodeURIComponent(invoiceId), change, { ...options, retries: 0 });
  const receipt = response?.data;
  if (!record(receipt) || receipt.projectId !== projectId || receipt.invoiceId !== invoiceId || receipt.basis !== change.basis
    || (receipt.version !== change.expectedVersion && receipt.version !== change.expectedVersion + 1)) throw new Error('purchase_section_save_unconfirmed');
}
