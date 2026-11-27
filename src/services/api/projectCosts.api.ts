import { apiClient, type ApiRequestOptions } from '@/services/apiClient';

export const projectCostCategories = ['PURCHASE_POSITION', 'FREIGHT', 'SETUP', 'COATING', 'MATERIAL_SURCHARGE', 'DIRECT_INVOICE'] as const;
export type ProjectCostCategory = typeof projectCostCategories[number];
export type ProjectCostEntry = {
  id: string; invoiceId: string; invoiceNumber: string; supplierInvoiceNumber: string; supplierName: string; date: string;
  status: 'APPROVED' | 'PAID' | 'PENDING_REVIEW'; currency: string; fullInvoiceNet: string; approvedAt: string | null;
  purchaseOrderId: string | null; orderNumber: string | null; orderLineId: string | null; category: ProjectCostCategory; description: string;
  quantity: string | null; unit: string | null; actualNet: string; orderBasisNet: string | null; priceVarianceNet: string | null;
  allocationMethod: 'ORDER_LINE' | 'DIRECT' | 'EQUAL_ORDERS' | 'PROPORTIONAL_NET' | 'DIRECT_PROJECT'; supplierDeliveryNoteNumbers: string[];
  original: { id: string; fileName: string; sha256: string } | null;
};
export type ProjectCostTotal = {
  currency: string; approvedNet: string; reviewNet: string; orderBasisNet: string; priceVarianceNet: string; ancillaryNet: string;
  openCommitmentNet: string; receivedUninvoicedNet: string; approvedInvoiceCount: number; reviewInvoiceCount: number;
  categories: Array<{ category: ProjectCostCategory; netAmount: string }>;
};
export type ProjectCostReport = {
  schemaVersion: 1; source: 'central_supplier_invoices'; organizationId: string; project: { id: string; number: string; name: string };
  generatedAt: string; asOfDate: string; totals: ProjectCostTotal[]; entries: ProjectCostEntry[];
  quality: { fullProjectCostComplete: false; legacyAllocationCount: number; missingOriginalCount: number; futureInvoiceCount: number; missingSources: string[] };
};
export type ProjectInvoiceCostEvidence = {
  schemaVersion: 1; organizationId: string; project: ProjectCostReport['project']; invoiceId: string;
  status: ProjectCostEntry['status']; currency: string; fullInvoiceNet: string; projectNet: string; originalSha256: string | null;
  categories: Array<{ category: ProjectCostCategory; netAmount: string }>;
  selectedEntry: { id: string; category: ProjectCostCategory; description: string; netAmount: string } | null;
};
export type CalculationPurchasePrice = {
  id: string; description: string; unit: string; quantity: string; lineNet: string; effectiveUnitNet: string;
  invoiceId: string; invoiceNumber: string; supplierInvoiceNumber: string; supplierName: string; invoiceDate: string; originalSha256: string;
  item: { sku: string; name: string };
  project: { number: string; name: string } | null;
};
export type CalculationPurchasePriceResult = { entries: CalculationPurchasePrice[]; asOfDate: string; hasMore: boolean };
const record = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const money = (value: unknown, signed = false): value is string => typeof value === 'string' && (signed ? /^-?\d{1,30}\.\d{2}$/ : /^\d{1,30}\.\d{2}$/).test(value);
const cents = (value: string) => BigInt(value.replace('.', ''));
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const date = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const instant = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
const nullableText = (value: unknown) => value === null || typeof value === 'string';
const currency = (value: unknown) => typeof value === 'string' && /^[A-Z]{3}$/.test(value);
function validEntry(value: unknown): value is ProjectCostEntry {
  if (!record(value) || !['id', 'invoiceId', 'invoiceNumber', 'supplierInvoiceNumber', 'supplierName'].every(key => text(value[key]))
    || typeof value.description !== 'string' || !date(value.date) || !currency(value.currency) || !['APPROVED', 'PAID', 'PENDING_REVIEW'].includes(String(value.status))
    || !money(value.actualNet) || !money(value.fullInvoiceNet) || !projectCostCategories.includes(value.category as ProjectCostCategory)
    || !nullableText(value.orderLineId) || !nullableText(value.unit) || !(value.quantity === null || typeof value.quantity === 'string' && /^\d+(?:\.\d{1,3})?$/.test(value.quantity))
    || !(value.approvedAt === null || instant(value.approvedAt)) || value.status !== 'PENDING_REVIEW' && !instant(value.approvedAt)
    || !['ORDER_LINE', 'DIRECT', 'EQUAL_ORDERS', 'PROPORTIONAL_NET', 'DIRECT_PROJECT'].includes(String(value.allocationMethod))
    || !Array.isArray(value.supplierDeliveryNoteNumbers) || !value.supplierDeliveryNoteNumbers.every(text)
    || !(value.original === null || record(value.original) && text(value.original.id) && text(value.original.fileName) && typeof value.original.sha256 === 'string' && /^[a-f0-9]{64}$/.test(value.original.sha256))) return false;
  if (value.category === 'DIRECT_INVOICE') {
    return value.purchaseOrderId === null && value.orderNumber === null && value.orderLineId === null
      && value.quantity === null && value.unit === null && value.actualNet === value.fullInvoiceNet && cents(value.actualNet) > 0n
      && value.orderBasisNet === null && value.priceVarianceNet === null && value.allocationMethod === 'DIRECT_PROJECT'
      && value.original !== null && value.supplierDeliveryNoteNumbers.length === 0;
  }
  if (!text(value.purchaseOrderId) || !text(value.orderNumber) || value.allocationMethod === 'DIRECT_PROJECT') return false;
  if (value.category === 'PURCHASE_POSITION') {
    if (!text(value.orderLineId) || !text(value.quantity) || !/[1-9]/.test(value.quantity) || value.allocationMethod !== 'ORDER_LINE') return false;
    if (value.orderBasisNet === null && value.priceVarianceNet === null) return value.status === 'PENDING_REVIEW';
    return money(value.orderBasisNet) && money(value.priceVarianceNet, true) && cents(value.orderBasisNet) + cents(value.priceVarianceNet) === cents(value.actualNet);
  }
  return value.orderLineId === null && value.quantity === null && value.unit === null && value.orderBasisNet === null && value.priceVarianceNet === null && value.allocationMethod !== 'ORDER_LINE';
}
export function isProjectCostReport(value: unknown, projectId: string, organizationId: string): value is ProjectCostReport {
  if (!record(value) || value.schemaVersion !== 1 || value.source !== 'central_supplier_invoices' || value.organizationId !== organizationId
    || !record(value.project) || value.project.id !== projectId || !text(value.project.number) || !text(value.project.name)
    || !instant(value.generatedAt) || !date(value.asOfDate) || !record(value.quality) || value.quality.fullProjectCostComplete !== false
    || !['legacyAllocationCount', 'missingOriginalCount', 'futureInvoiceCount'].every(key => count((value.quality as Record<string, unknown>)[key]))
    || !Array.isArray(value.quality.missingSources) || !value.quality.missingSources.length || !value.quality.missingSources.every(text)
    || !Array.isArray(value.entries) || value.entries.length > 40000 || !value.entries.every(validEntry)
    || new Set(value.entries.map(entry => entry.id)).size !== value.entries.length
    || !Array.isArray(value.totals) || value.totals.length > 2000) return false;
  const entries = value.entries as ProjectCostEntry[];
  const invoices = new Map<string, { first: ProjectCostEntry; net: bigint }>();
  for (const entry of entries) {
    if (entry.date > value.asOfDate) return false;
    const previous = invoices.get(entry.invoiceId);
    if (previous && (entry.category === 'DIRECT_INVOICE' || previous.first.category === 'DIRECT_INVOICE'
      || ['currency', 'fullInvoiceNet', 'status', 'supplierName', 'supplierInvoiceNumber', 'invoiceNumber', 'date', 'approvedAt']
        .some(key => previous.first[key as keyof ProjectCostEntry] !== entry[key as keyof ProjectCostEntry]))) return false;
    const net = (previous?.net ?? 0n) + cents(entry.actualNet);
    if (net > cents(entry.fullInvoiceNet)) return false;
    invoices.set(entry.invoiceId, { first: entry, net });
  }
  const currencies = new Set<string>();
  for (const total of value.totals) {
    if (!record(total) || !currency(total.currency) || currencies.has(total.currency as string)
      || !['approvedNet', 'reviewNet', 'orderBasisNet', 'ancillaryNet', 'openCommitmentNet', 'receivedUninvoicedNet'].every(key => money(total[key]))
      || !money(total.priceVarianceNet, true) || !count(total.approvedInvoiceCount) || !count(total.reviewInvoiceCount)
      || !Array.isArray(total.categories) || ![projectCostCategories.length - 1, projectCostCategories.length].includes(total.categories.length)
      || !total.categories.every((row, index) => record(row) && row.category === projectCostCategories[index] && money(row.netAmount))) return false;
    currencies.add(total.currency as string);
    const own = entries.filter(entry => entry.currency === total.currency); const approved = own.filter(entry => entry.status !== 'PENDING_REVIEW');
    const review = own.filter(entry => entry.status === 'PENDING_REVIEW');
    const sum = (rows: ProjectCostEntry[], key: 'actualNet' | 'orderBasisNet' | 'priceVarianceNet') => rows.reduce((sum, entry) => sum + cents(entry[key] ?? '0.00'), 0n);
    if (sum(approved, 'actualNet') !== cents(total.approvedNet as string) || sum(review, 'actualNet') !== cents(total.reviewNet as string)
      || sum(approved, 'orderBasisNet') !== cents(total.orderBasisNet as string) || sum(approved, 'priceVarianceNet') !== cents(total.priceVarianceNet)
      || sum(approved.filter(entry => entry.category !== 'PURCHASE_POSITION' && entry.category !== 'DIRECT_INVOICE'), 'actualNet') !== cents(total.ancillaryNet as string)
      || (approved.some(entry => entry.category === 'DIRECT_INVOICE') && total.categories.length !== projectCostCategories.length)
      || new Set(approved.map(entry => entry.invoiceId)).size !== total.approvedInvoiceCount || new Set(review.map(entry => entry.invoiceId)).size !== total.reviewInvoiceCount
      || !total.categories.every(row => record(row) && sum(approved.filter(entry => entry.category === row.category), 'actualNet') === cents(row.netAmount as string))) return false;
  }
  return entries.every(entry => currencies.has(entry.currency));
}
export async function getProjectCostReport(projectId: string, organizationId: string, options?: ApiRequestOptions): Promise<ProjectCostReport> {
  const response = await apiClient.get<{ data: unknown }>(`/procurement/projects/${encodeURIComponent(projectId)}/costs`, { ...options, retries: 0 });
  if (!isProjectCostReport(response.data, projectId, organizationId)) throw new Error('project_cost_report_invalid');
  return response.data;
}

export async function getProjectInvoiceCostEvidence(projectId: string, organizationId: string, invoiceId: string, entryId: string,
  options?: ApiRequestOptions): Promise<ProjectInvoiceCostEvidence> {
  const { data } = await apiClient.get<{ data: unknown }>(
    `/procurement/projects/${encodeURIComponent(projectId)}/costs/invoices/${encodeURIComponent(invoiceId)}`,
    { ...options, params: { entryId }, retries: 0 },
  );
  const validCategory = (value: unknown) => record(value) && projectCostCategories.includes(value.category as ProjectCostCategory) && money(value.netAmount);
  const invalid = new Error('project_invoice_cost_evidence_invalid');
  if (!record(data) || data.schemaVersion !== 1 || data.organizationId !== organizationId || data.invoiceId !== invoiceId ||
      !record(data.project) || data.project.id !== projectId || !text(data.project.name) || !text(data.project.number) ||
      !['APPROVED', 'PAID', 'PENDING_REVIEW'].includes(String(data.status)) || !currency(data.currency) ||
      !money(data.fullInvoiceNet) || !money(data.projectNet) || cents(data.projectNet) > cents(data.fullInvoiceNet) ||
      !(data.originalSha256 === null || typeof data.originalSha256 === 'string' && /^[a-f0-9]{64}$/.test(data.originalSha256)) ||
      !Array.isArray(data.categories) || !data.categories.length || data.categories.length > projectCostCategories.length ||
      !data.categories.every(validCategory) || new Set(data.categories.map(row => row.category)).size !== data.categories.length ||
      data.categories.reduce((total, row) => total + cents(row.netAmount), 0n) !== cents(data.projectNet)) throw invalid;
  const selected = data.selectedEntry;
  if (selected !== null && (!record(selected) || selected.id !== entryId || typeof selected.description !== 'string' || !money(selected.netAmount) ||
      !data.categories.some(row => row.category === selected.category && cents(row.netAmount) >= cents(selected.netAmount as string)))) throw invalid;
  return data as unknown as ProjectInvoiceCostEvidence;
}

function validCalculationPurchasePrice(value: unknown): value is CalculationPurchasePrice {
  if (!record(value) || !['id', 'unit', 'invoiceId', 'invoiceNumber', 'supplierInvoiceNumber', 'supplierName'].every(key => text(value[key])) ||
      typeof value.description !== 'string' || !date(value.invoiceDate) ||
      typeof value.originalSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.originalSha256) ||
      !record(value.item) || !text(value.item.sku) || !text(value.item.name) ||
      !(value.project === null || record(value.project) && text(value.project.number) && text(value.project.name)) ||
      !money(value.lineNet) || cents(value.lineNet) <= 0n ||
      typeof value.quantity !== 'string' || !/^\d{1,15}(?:\.\d{1,3})?$/.test(value.quantity) ||
      typeof value.effectiveUnitNet !== 'string' || !/^\d{1,22}\.\d{4}$/.test(value.effectiveUnitNet)) return false;
  const [whole, fraction = ''] = value.quantity.split('.');
  const quantity = BigInt(whole + fraction.padEnd(3, '0'));
  return quantity > 0n && (200000n * cents(value.lineNet) + quantity) / (2n * quantity) === BigInt(value.effectiveUnitNet.replace('.', ''));
}

export async function searchCalculationPurchasePrices(organizationId: string, search: string, options?: ApiRequestOptions): Promise<CalculationPurchasePriceResult> {
  const term = search.trim();
  const { data } = await apiClient.get<{ data: unknown }>('/procurement/calculation-purchase-prices',
    { ...options, params: { search: term }, retries: 0 });
  if (!record(data) || data.schemaVersion !== 1 || data.organizationId !== organizationId || data.search !== term || !date(data.asOfDate) ||
      typeof data.hasMore !== 'boolean' || !Array.isArray(data.entries) || data.entries.length > 25 ||
      (data.hasMore && data.entries.length !== 25) ||
      !data.entries.every(validCalculationPurchasePrice) || data.entries.some(row => row.invoiceDate > (data.asOfDate as string)) ||
      new Set(data.entries.map(row => row.id)).size !== data.entries.length) throw new Error('calculation_purchase_prices_invalid');
  return { entries: data.entries, asOfDate: data.asOfDate, hasMore: data.hasMore };
}
