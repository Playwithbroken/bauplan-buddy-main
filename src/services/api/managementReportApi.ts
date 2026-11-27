import { apiClient, type ApiRequestOptions } from '@/services/apiClient';
import { BANK_PAYMENT_EXPORT_COLUMNS } from '../../../backend/common/src/bankPaymentExport';
import { isInvoicePartialCorrection, type InvoicePartialCorrection } from './invoicePaymentsApi';
import { dueBucketForDate, managementDueBuckets, type ManagementDueBucket } from '@/domain/managementDue';
import { isSupplierAllocationHistory, isSupplierPaymentHistory, type SupplierAllocationGroup, type SupplierBankPayment } from './supplierBankReviewApi';

export interface ManagementTotals {
  billedNet: string; billedGross: string; approvedCostsNet: string; ordersNet: string; draftNet: string; reviewNet: string; documentBalanceNet: string;
  billedCount: number; approvedCostsCount: number; draftCount: number; reviewCount: number;
}
export interface ManagementMonth extends ManagementTotals { month: string }
export interface ManagementDueRow { key: ManagementDueBucket; receivablesGross: string; receivablesCount: number; supplierNet: string; supplierCount: number }
export interface ManagementBankPaymentTotals {
  customerReceipts: string; customerRefunds: string; supplierPayments: string; supplierDiscounts: string;
}
export interface ManagementBankPaymentMonth extends ManagementBankPaymentTotals { month: string }
export interface ManagementBankPaymentSummary {
  source: 'confirmed_bank_payments';
  months: ManagementBankPaymentMonth[]; previousMonths: ManagementBankPaymentMonth[];
  yearTotals: ManagementBankPaymentTotals; previousYearTotals: ManagementBankPaymentTotals;
}
export type ManagementBankPaymentKind = keyof ManagementBankPaymentTotals;
export interface ManagementBankEvidenceQuery {
  year: number; month?: number; period: 'current' | 'previous'; kind: ManagementBankPaymentKind; page: number;
}
export interface ManagementBankEvidenceRow {
  id: string; entryId?: string; bookingId: string; bookingDate: string; detailNumber: number | null;
  invoiceId: string; number: string; reference: string | null; partnerName: string; amount: string; discountAmount: string;
}
export interface ManagementBankEvidence extends Omit<ManagementBankEvidenceQuery, 'month'> {
  schemaVersion: 1; source: 'confirmed_bank_payments'; currency: 'EUR'; organizationId: string;
  month: number | null; from: string; through: string; asOfDate: string; generatedAt: string;
  pageSize: 50; totalCount: number; totalAmount: string; rows: ManagementBankEvidenceRow[];
}
export interface ManagementReport {
  schemaVersion: 1; organizationId: string; organizationName: string; year: number; generatedAt: string; asOfDate: string;
  periodCutoffDate: string; previousPeriodCutoffDate: string; currency: 'EUR'; source: 'central_documents';
  months: ManagementMonth[]; previousMonths: ManagementMonth[]; yearTotals: ManagementTotals; previousYearTotals: ManagementTotals;
  currentOpenItems: { openReceivablesGross: string; openReceivablesCount: number; overdueReceivablesGross: string; overdueReceivablesCount: number; openSupplierNet: string; openSupplierCount: number };
  dueSchedule: ManagementDueRow[];
  customerCredits?:{grossAmount:string;count:number};
  bankPayments?: ManagementBankPaymentSummary;
  quality: { excludedCurrencyCount: number; excludedCurrencies: string[]; futureDocumentCount: number; accountingComplete: false; missingSources: string[] };
}

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const isMoney = (value: unknown) => typeof value === 'string' && /^-?\d+\.\d{2}$/.test(value) && Number.isFinite(Number(value));
const isCount = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
const isDate = (value: unknown) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const validTotals = (value: unknown) => isRecord(value)
  && ['billedNet', 'billedGross', 'approvedCostsNet', 'ordersNet', 'draftNet', 'reviewNet', 'documentBalanceNet'].every(key => isMoney(value[key]))
  && ['billedCount', 'approvedCostsCount', 'draftCount', 'reviewCount'].every(key => isCount(value[key]));
const validMonths = (value: unknown, year: number) => Array.isArray(value) && value.length === 12
  && value.every((row, index) => isRecord(row) && row.month === `${year}-${String(index + 1).padStart(2, '0')}` && validTotals(row));
const cents = (value: string) => BigInt(value.replace('.', ''));
const bankAmountKeys = ['customerReceipts', 'customerRefunds', 'supplierPayments', 'supplierDiscounts'] as const;
const isBankAmount = (value: unknown): value is string => typeof value === 'string' && /^(?:0|[1-9]\d{0,21})\.\d{2}$/.test(value);
const validBankTotals = (value: unknown): value is ManagementBankPaymentTotals => isRecord(value) && bankAmountKeys.every(key =>
  isBankAmount(value[key]));

function validBankPeriod(months: unknown, total: unknown, year: number, cutoff: unknown) {
  if (typeof cutoff !== 'string' || !isDate(cutoff) || !cutoff.startsWith(`${year}-`) || !validBankTotals(total)
    || !Array.isArray(months) || months.length !== 12) return false;
  const lastMonth = cutoff.slice(0, 7);
  return months.every((row, index) => isRecord(row) && row.month === `${year}-${String(index + 1).padStart(2, '0')}`
    && validBankTotals(row) && (String(row.month) <= lastMonth || bankAmountKeys.every(key => row[key] === '0.00')))
    && bankAmountKeys.every(key => months.reduce((sum, row: ManagementBankPaymentMonth) => sum + cents(row[key]), 0n) === cents(total[key]));
}

function validBankPayments(value: unknown, year: number, cutoff: unknown, previousCutoff: unknown) {
  return isRecord(value) && value.source === 'confirmed_bank_payments'
    && validBankPeriod(value.months, value.yearTotals, year, cutoff)
    && validBankPeriod(value.previousMonths, value.previousYearTotals, year - 1, previousCutoff);
}
function validDueSchedule(value: unknown, open: Record<string, unknown>) {
  if (!Array.isArray(value) || value.length !== managementDueBuckets.length || !value.every((row, index) => isRecord(row)
    && row.key === managementDueBuckets[index].key && isMoney(row.receivablesGross) && isMoney(row.supplierNet)
    && isCount(row.receivablesCount) && isCount(row.supplierCount))) return false;
  const rows = value as ManagementDueRow[];
  return rows.reduce((sum, row) => sum + cents(row.receivablesGross), 0n) === cents(open.openReceivablesGross as string)
    && rows.reduce((sum, row) => sum + row.receivablesCount, 0) === open.openReceivablesCount
    && rows.reduce((sum, row) => sum + cents(row.supplierNet), 0n) === cents(open.openSupplierNet as string)
    && rows.reduce((sum, row) => sum + row.supplierCount, 0) === open.openSupplierCount
    && rows.slice(0, 4).reduce((sum, row) => sum + cents(row.receivablesGross), 0n) === cents(open.overdueReceivablesGross as string)
    && rows.slice(0, 4).reduce((sum, row) => sum + row.receivablesCount, 0) === open.overdueReceivablesCount;
}

// Reject malformed/partial responses; a failed source must never look like a zero report.
function isReport(value: unknown, year: number): value is ManagementReport {
  if (!isRecord(value) || !isRecord(value.currentOpenItems) || !isRecord(value.quality)) return false;
  const { currentOpenItems: open, quality } = value;
  if(value.customerCredits!==undefined&&(!isRecord(value.customerCredits)||!isMoney(value.customerCredits.grossAmount)
    ||!isCount(value.customerCredits.count)||cents(value.customerCredits.grossAmount as string)<0n
    ||(value.customerCredits.count===0)!==(value.customerCredits.grossAmount==='0.00')))return false;
  if (value.bankPayments !== undefined && !validBankPayments(value.bankPayments, year, value.periodCutoffDate, value.previousPeriodCutoffDate)) return false;
  return value.schemaVersion === 1 && value.year === year && value.source === 'central_documents' && value.currency === 'EUR'
    && typeof value.organizationId === 'string' && value.organizationId.length > 0 && typeof value.organizationName === 'string'
    && typeof value.generatedAt === 'string' && !Number.isNaN(Date.parse(value.generatedAt))
    && ['asOfDate', 'periodCutoffDate', 'previousPeriodCutoffDate'].every(key => isDate(value[key]))
    && validMonths(value.months, year) && validMonths(value.previousMonths, year - 1)
    && validTotals(value.yearTotals) && validTotals(value.previousYearTotals)
    && ['openReceivablesGross', 'overdueReceivablesGross', 'openSupplierNet'].every(key => isMoney(open[key]))
    && ['openReceivablesCount', 'overdueReceivablesCount', 'openSupplierCount'].every(key => isCount(open[key]))
    && validDueSchedule(value.dueSchedule, open)
    && quality.accountingComplete === false && isCount(quality.excludedCurrencyCount) && isCount(quality.futureDocumentCount)
    && Array.isArray(quality.excludedCurrencies) && quality.excludedCurrencies.every(item => typeof item === 'string')
    && Array.isArray(quality.missingSources) && quality.missingSources.every(item => typeof item === 'string');
}

export async function getManagementReport(year: number, options?: ApiRequestOptions): Promise<ManagementReport> {
  const response = await apiClient.get<{ data: unknown }>('/invoices/management-report', { ...options, params: { year }, retries: 0 });
  const report = response.data;
  if (!isReport(report, year)) throw new Error('management_report_invalid');
  return report;
}

export type ProjectFinancialOverview = {
  schemaVersion: 1; organizationId: string; projectId: string; currency: 'EUR'; generatedAt: string; asOfDate: string;
  billedNet: string; billedEvidenceCount: number; foreignInvoiceCount: number;
  orders: { net: string | null; count: number; foreignCount: number };
};

function isProjectFinancialOverview(value: unknown, projectId: string, organizationId: string): value is ProjectFinancialOverview {
  if (!isRecord(value) || value.schemaVersion !== 1 || value.organizationId !== organizationId || value.projectId !== projectId
    || value.currency !== 'EUR' || !isDate(value.asOfDate) || typeof value.generatedAt !== 'string' || !Number.isFinite(Date.parse(value.generatedAt))
    || !isMoney(value.billedNet) || !isCount(value.billedEvidenceCount) || !isCount(value.foreignInvoiceCount) || !isRecord(value.orders)) return false;
  const { count, foreignCount, net } = value.orders;
  return isCount(count) && isCount(foreignCount) && Number(count) + Number(foreignCount) <= 1000
    && (count === 0 ? net === null : typeof net === 'string' && /^\d{1,27}\.\d{2}$/.test(net))
    && (value.billedEvidenceCount !== 0 || value.billedNet === '0.00');
}

export async function getProjectFinancialOverview(projectId: string, organizationId: string, options?: ApiRequestOptions): Promise<ProjectFinancialOverview> {
  const response = await apiClient.get<{ data: unknown }>(`/invoices/management-report/projects/${encodeURIComponent(projectId)}/overview`, {
    ...options, retries: 0, timeout: 35000,
  });
  if (!isProjectFinancialOverview(response.data, projectId, organizationId)) throw new Error('project_financial_overview_invalid');
  return response.data;
}

export function managementBankEvidenceAmount(row: ManagementBankEvidenceRow, kind: ManagementBankPaymentKind) {
  return kind === 'supplierDiscounts' ? row.discountAmount : row.amount;
}

function validBankEvidence(value: unknown, query: ManagementBankEvidenceQuery, organizationId: string): value is ManagementBankEvidence {
  if (!isRecord(value) || value.schemaVersion !== 1 || value.source !== 'confirmed_bank_payments' || value.currency !== 'EUR'
    || value.organizationId !== organizationId || value.year !== query.year || value.month !== (query.month ?? null)
    || value.period !== query.period || value.kind !== query.kind || value.page !== query.page || value.pageSize !== 50
    || typeof value.totalCount !== 'number' || !isCount(value.totalCount)
    || !isBankAmount(value.totalAmount) || (value.totalCount === 0) !== (value.totalAmount === '0.00')
    || typeof value.generatedAt !== 'string' || !Number.isFinite(Date.parse(value.generatedAt))
    || typeof value.asOfDate !== 'string' || !isDate(value.asOfDate) || typeof value.from !== 'string' || typeof value.through !== 'string'
    || !Array.isArray(value.rows) || value.rows.length !== Math.min(50, Math.max(0, value.totalCount - query.page * 50))) return false;
  const year = query.year - (query.period === 'previous' ? 1 : 0);
  const todayYear = Number(value.asOfDate.slice(0, 4));
  if (query.year > todayYear) return false;
  const month = Number(value.asOfDate.slice(5, 7));
  const day = Math.min(Number(value.asOfDate.slice(8, 10)), new Date(Date.UTC(year, month, 0)).getUTCDate());
  const cutoff = query.year < todayYear ? `${year}-12-31` : `${year}-${value.asOfDate.slice(5, 7)}-${String(day).padStart(2, '0')}`;
  const monthEnd = new Date(Date.UTC(year, query.month ?? 12, 0)).toISOString().slice(0, 10);
  if (value.from !== `${year}-${String(query.month ?? 1).padStart(2, '0')}-01` || value.through !== (monthEnd < cutoff ? monthEnd : cutoff)) return false;
  const { from, through } = value;
  const supplier = query.kind === 'supplierPayments' || query.kind === 'supplierDiscounts';
  const text = (input: unknown, max: number): input is string => typeof input === 'string' && input.length > 0 && input.length <= max;
  const seen = new Set<string>();
  let pageTotal = 0n;
  for (const row of value.rows) {
    if (!isRecord(row) || !text(row.id, 512) || seen.has(row.id) || !text(row.invoiceId, 200) || !text(row.number, 200)
      || (row.entryId !== undefined && (typeof row.entryId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(row.entryId)))
      || (supplier ? !text(row.reference, 200) : row.reference !== null) || typeof row.partnerName !== 'string' || row.partnerName.length > 1000
      || typeof row.bookingId !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,127}$/.test(row.bookingId)
      || typeof row.bookingDate !== 'string' || !isDate(row.bookingDate) || row.bookingDate < from || row.bookingDate > through
      || (row.detailNumber !== null && (typeof row.detailNumber !== 'number' || !isCount(row.detailNumber)
        || row.detailNumber < 1 || row.detailNumber > 500 || query.kind === 'customerRefunds'))
      || !isBankAmount(row.amount) || row.amount === '0.00' || !isBankAmount(row.discountAmount)
      || (!supplier && row.discountAmount !== '0.00')) return false;
    const metric = query.kind === 'supplierDiscounts' ? row.discountAmount : row.amount;
    if (metric === '0.00') return false;
    seen.add(row.id);
    pageTotal += cents(metric);
  }
  const total = cents(value.totalAmount);
  return pageTotal <= total && (query.page !== 0 || value.totalCount > 50 || pageTotal === total);
}

export async function getManagementBankEvidence(query: ManagementBankEvidenceQuery, organizationId: string, options?: ApiRequestOptions): Promise<ManagementBankEvidence> {
  const response = await apiClient.get<{ data: unknown }>('/invoices/management-report/bank-payments', { ...options, params: { ...query }, retries: 0 });
  if (!validBankEvidence(response.data, query, organizationId)) throw new Error('management_bank_evidence_invalid');
  return response.data;
}

export async function downloadManagementBankEvidence(query: Omit<ManagementBankEvidenceQuery, 'page'>, options?: ApiRequestOptions): Promise<Blob> {
  const csv = await apiClient.get<unknown>('/invoices/management-report/bank-payments/export', { ...options, params: query, retries: 0, timeout: 35000 });
  if (typeof csv !== 'string') throw new Error('management_bank_export_invalid');
  const content = csv.replace(/^\uFEFF/, '');
  if (!content.startsWith(BANK_PAYMENT_EXPORT_COLUMNS.join(';') + '\r\n') || !content.endsWith('\r\n')) {
    throw new Error('management_bank_export_invalid');
  }
  return new Blob(['\uFEFF', content], { type: 'text/csv;charset=utf-8' });
}

export type ManagementEvidenceKind = 'billed' | 'costs' | 'open' | 'supplier_open';
export interface ManagementEvidence {
  schemaVersion: 1; source: 'central_documents'; organizationId: string; year: number; month: number | null;
  kind: ManagementEvidenceKind; basis: 'net' | 'gross'; currency: 'EUR'; asOfDate: string; generatedAt: string;
  dueBucket: ManagementDueBucket | null;
  page: number; pageSize: 50; totalCount: number; totalAmount: string;
  rows: { id: string; number: string; reference: string | null; partnerName: string; date: string; dueDate: string; status: string; amount: string }[];
}
export type ManagementEvidenceQuery = { year: number; month?: number; kind: ManagementEvidenceKind; dueBucket?: ManagementDueBucket; page: number };
export type ManagementDocumentType = 'invoice' | 'supplier_invoice';
export interface SupplierPayableConfirmation { amount: string; revision: number; confirmedAt: string; reason: string | null }
export interface ManagementDocument {
  schemaVersion: 1; organizationId: string; type: ManagementDocumentType; id: string; number: string; reference: string | null;
  partnerName: string; status: string; currency: string; date: string; dueDate: string; updatedAt: string;
  netAmount: string; taxAmount: string | null; grossAmount: string | null; taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxNote: string | null;
  projectName: string | null; orderNumber: string | null; customerOrderNumber: string | null; customerReference: string | null;
  original: { fileName: string; byteSize: number; sha256?: string } | null;
  payableConfirmation?: SupplierPayableConfirmation | null;
  canConfirmPayable?: boolean;
  supplierPayments?: SupplierBankPayment[];
  supplierPaymentsTruncated?: boolean;
  supplierAllocations?: SupplierAllocationGroup[];
  supplierAllocationsTruncated?: boolean;
  supplierOpenAmount?: string | null;
  balanceAmount?: string; receivedAmount?: string; cancellationBooked?:true;refundDueAmount?:string;refundedAmount?:string;outstandingRefundAmount?:string;
  partialCorrection?:InvoicePartialCorrection;
  transferToFinal?:{invoiceId:string;number:string;amount:string};
  lines: { id: string; title: string | null; description: string; quantity: string; unit: string; unitPrice: string; netAmount: string }[];
  ancillaryCosts: { description: string; netAmount: string }[];
}
const nullableText = (value: unknown) => value === null || typeof value === 'string';
const isSourceHash = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isPayableConfirmation = (value: unknown): value is SupplierPayableConfirmation => isRecord(value) && typeof value.amount === 'string'
  && /^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(value.amount) && value.amount !== '0.00'
  && typeof value.revision === 'number' && Number.isInteger(value.revision) && value.revision >= 1 && value.revision <= 2147483647
  && typeof value.confirmedAt === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.confirmedAt) && Number.isFinite(Date.parse(value.confirmedAt))
  && (value.revision === 1 ? value.reason === null : typeof value.reason === 'string' && value.reason.length >= 5 && value.reason.length <= 500);
function validDocumentBalance(value: Record<string, unknown>) {
  const correction=value.partialCorrection;
  const transfer=value.transferToFinal;
  if(transfer!==undefined)return isRecord(transfer)&&value.type==='invoice'&&value.currency==='EUR'&&!value.cancellationBooked&&correction===undefined
    &&['SENT','OVERDUE'].includes(String(value.status))&&typeof transfer.invoiceId==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(transfer.invoiceId)&&transfer.invoiceId!==value.id
    &&typeof transfer.number==='string'&&Boolean(transfer.number.trim())&&isMoney(transfer.amount)&&cents(transfer.amount as string)>0n
    &&isMoney(value.grossAmount)&&isMoney(value.receivedAmount)&&cents(value.receivedAmount as string)>=0n
    &&cents(transfer.amount as string)+cents(value.receivedAmount as string)===cents(value.grossAmount as string)&&value.balanceAmount==='0.00';
  if(correction!==undefined&&(!isInvoicePartialCorrection(correction)||value.type!=='invoice'||value.currency!=='EUR'||value.cancellationBooked
    ||!['SENT','OVERDUE','PAID'].includes(String(value.status))||!isMoney(value.balanceAmount)||!isMoney(value.receivedAmount)))return false;
  if(value.refundedAmount!==undefined||value.outstandingRefundAmount!==undefined){
    if(value.cancellationBooked!==true||!isMoney(value.refundedAmount)||!isMoney(value.outstandingRefundAmount)||!isMoney(value.refundDueAmount)||cents(value.refundedAmount as string)<0n||cents(value.outstandingRefundAmount as string)<0n||cents(value.refundedAmount as string)+cents(value.outstandingRefundAmount as string)!==cents(value.refundDueAmount as string))return false;
  }
  if(value.cancellationBooked!==undefined&&value.cancellationBooked!==true)return false;
  if(value.cancellationBooked===true)return value.type==='invoice'&&value.status==='CANCELLED'&&value.currency==='EUR'
    &&isMoney(value.grossAmount)&&cents(value.grossAmount as string)>0n&&value.balanceAmount==='0.00'
    &&isMoney(value.receivedAmount)&&cents(value.receivedAmount as string)>=0n&&cents(value.receivedAmount as string)<=cents(value.grossAmount as string)
    &&(value.refundDueAmount??'0.00')===value.receivedAmount;
  if (value.balanceAmount === undefined && value.receivedAmount === undefined) return true; // Older saved/test detail payloads.
  if (value.type !== 'invoice' || !isMoney(value.balanceAmount) || !isMoney(value.receivedAmount) || !isMoney(value.grossAmount)) return false;
  const received = cents(value.receivedAmount as string); const balance = cents(value.balanceAmount as string); const gross = cents(value.grossAmount as string);
  if(isInvoicePartialCorrection(correction)){
    const collectible=gross-cents(correction.amount);
    return collectible>0n&&received>=0n&&balance>=0n&&balance+received===collectible&&(value.status==='PAID')===(balance===0n);
  }
  if (received < 0n) return false;
  return value.status === 'PAID' ? balance === 0n && (received === 0n || received === gross) : balance + received === gross;
}
export async function getManagementDocument(type: ManagementDocumentType, id: string, options?: ApiRequestOptions): Promise<ManagementDocument> {
  const response = await apiClient.get<{ data: unknown }>(`/invoices/management-report/documents/${type}/${encodeURIComponent(id)}`, { ...options, retries: 0 });
  const value = response.data;
  const statuses = type === 'invoice' ? ['DRAFT', 'RELEASED', 'SENT', 'OVERDUE', 'PAID', 'CANCELLED'] : ['PENDING_REVIEW', 'APPROVED', 'PAID', 'REJECTED'];
  if (!isRecord(value) || value.schemaVersion !== 1 || value.type !== type || value.id !== id || typeof value.organizationId !== 'string' || !value.organizationId
    || !['number', 'partnerName', 'currency'].every(key => typeof value[key] === 'string' && Boolean(value[key]))
    || !statuses.includes(String(value.status)) || !isDate(value.date) || !isDate(value.dueDate)
    || typeof value.updatedAt !== 'string' || Number.isNaN(Date.parse(value.updatedAt)) || !isMoney(value.netAmount)
    || !validDocumentBalance(value)
    || (type === 'invoice' ? !isMoney(value.taxAmount) || !isMoney(value.grossAmount) || value.original !== null : value.taxAmount !== null || value.grossAmount !== null)
    || !['STANDARD', 'REVERSE_CHARGE_13B'].includes(String(value.taxTreatment))
    || !['reference', 'taxNote', 'projectName', 'orderNumber', 'customerOrderNumber', 'customerReference'].every(key => nullableText(value[key]))
    || (value.original !== null && (!isRecord(value.original) || typeof value.original.fileName !== 'string' || !value.original.fileName || !isCount(value.original.byteSize)
      || (value.original.sha256 !== undefined && !isSourceHash(value.original.sha256))))
    || (value.payableConfirmation !== undefined && (type !== 'supplier_invoice' || (value.payableConfirmation !== null
      && (!isPayableConfirmation(value.payableConfirmation) || value.currency !== 'EUR' || !isRecord(value.original) || !isSourceHash(value.original.sha256)))))
    || (value.canConfirmPayable !== undefined && (type !== 'supplier_invoice' || typeof value.canConfirmPayable !== 'boolean' || (value.canConfirmPayable
      && (value.status !== 'APPROVED' || value.currency !== 'EUR' || !isRecord(value.original) || !isSourceHash(value.original.sha256)))))
    || (value.supplierPayments !== undefined && (type !== 'supplier_invoice' || !isSupplierPaymentHistory(value.supplierPayments, value.supplierPaymentsTruncated)
      || !value.supplierPayments.every(row => row.invoiceId === id && row.invoiceNumber === value.number && row.supplierInvoiceNumber === value.reference
        && (row.reversal !== null || value.status === 'PAID'))))
    || (value.supplierAllocations !== undefined && (type !== 'supplier_invoice' || !isSupplierAllocationHistory(value.supplierAllocations, value.supplierAllocationsTruncated)
      || !value.supplierAllocations.every(group => group.lines.some(line => line.invoiceId === id && line.invoiceNumber === value.number && line.supplierInvoiceNumber === value.reference))))
    || (value.supplierOpenAmount !== undefined && (type !== 'supplier_invoice' || (value.supplierOpenAmount !== null
      && (typeof value.supplierOpenAmount !== 'string' || !isMoney(value.supplierOpenAmount) || cents(value.supplierOpenAmount) < 0n))))
    || !Array.isArray(value.lines) || value.lines.length > 5000
    || !value.lines.every(line => isRecord(line) && typeof line.id === 'string' && Boolean(line.id) && nullableText(line.title)
      && typeof line.description === 'string' && typeof line.unit === 'string' && typeof line.quantity === 'string'
      && /^-?\d+(?:\.\d+)?$/.test(line.quantity) && Number.isFinite(Number(line.quantity)) && isMoney(line.unitPrice) && isMoney(line.netAmount))
    || new Set(value.lines.map(line => line.id)).size !== value.lines.length
    || !Array.isArray(value.ancillaryCosts) || value.ancillaryCosts.length > 5000
    || !value.ancillaryCosts.every(cost => isRecord(cost) && typeof cost.description === 'string' && isMoney(cost.netAmount))) throw new Error('management_document_invalid');
  return value as unknown as ManagementDocument;
}
export const downloadManagementOriginal = (id: string, options?: ApiRequestOptions) => apiClient.get<Blob>(`/invoices/management-report/documents/supplier_invoice/${encodeURIComponent(id)}/original`, { ...options, retries: 0 });
export async function confirmSupplierPayable(organizationId: string, invoiceId: string, input: { amount: string; expectedRevision: number; originalSha256: string; reason?: string }, signal: AbortSignal) {
  const { data } = await apiClient.post<{ data: unknown }>(`/invoices/management-report/documents/supplier_invoice/${encodeURIComponent(invoiceId)}/payable-confirmation`,
    { ...input, confirmation: 'CONFIRM_PAYABLE_FROM_ORIGINAL' }, { retries: 0, signal });
  if (!isRecord(data) || data.organizationId !== organizationId || data.supplierInvoiceId !== invoiceId || data.originalSha256 !== input.originalSha256
    || !isPayableConfirmation(data.confirmation) || data.confirmation.revision !== input.expectedRevision + 1 || data.confirmation.amount !== input.amount
    || data.confirmation.reason !== (input.reason ?? null)) throw new Error('supplier_payable_response_invalid');
  return data.confirmation;
}
export async function getManagementEvidence(query: ManagementEvidenceQuery, options?: ApiRequestOptions, projectId?: string): Promise<ManagementEvidence> {
  const url = projectId ? `/invoices/management-report/projects/${encodeURIComponent(projectId)}/revenue` : '/invoices/management-report/documents';
  const params = projectId ? { year: query.year, month: query.month, page: query.page } : query;
  const response = await apiClient.get<{ data: unknown }>(url, { ...options, params, retries: 0 });
  const value = response.data;
  const statuses = query.kind === 'supplier_open' ? ['APPROVED'] : query.kind === 'costs' ? ['APPROVED', 'PAID'] : query.kind === 'open' ? ['SENT', 'OVERDUE'] : ['SENT', 'OVERDUE', 'PAID','CANCELLED','CANCELLATION_BOOKED','PARTIAL_CANCELLATION_BOOKED','ADVANCE_TRANSFERRED'];
  if (!isRecord(value) || value.schemaVersion !== 1 || value.source !== 'central_documents' || value.currency !== 'EUR'
    || typeof value.organizationId !== 'string' || !value.organizationId || value.year !== query.year || value.month !== (query.month ?? null)
    || value.kind !== query.kind || value.basis !== (query.kind === 'open' ? 'gross' : 'net')
    || (projectId !== undefined && value.projectId !== projectId)
    || value.dueBucket !== (query.dueBucket ?? null)
    || !isDate(value.asOfDate) || typeof value.generatedAt !== 'string' || Number.isNaN(Date.parse(value.generatedAt))
    || value.page !== query.page || value.pageSize !== 50 || !isCount(value.totalCount) || Number(value.totalCount) > 50000 || !isMoney(value.totalAmount)
    || !Array.isArray(value.rows) || value.rows.length !== Math.min(50, Math.max(0, Number(value.totalCount) - query.page * 50))
    || !value.rows.every(row => isRecord(row) && typeof row.id === 'string' && row.id.length > 0 && typeof row.number === 'string'
      && (row.reference === null || typeof row.reference === 'string') && typeof row.partnerName === 'string'
      && isDate(row.date) && isDate(row.dueDate) && statuses.includes(String(row.status)) && isMoney(row.amount)
      && (!query.dueBucket || dueBucketForDate(row.dueDate as string, value.asOfDate as string) === query.dueBucket))
    || new Set(value.rows.map(row => row.id)).size !== value.rows.length) throw new Error('management_evidence_invalid');
  return value as unknown as ManagementEvidence;
}

const invoiceCsvHeader = 'Belegart;Belegdatum;Belegnummer;Referenz;Geschäftspartner;Bauvorhaben;Belegwert netto EUR;Belegstatus\r\n';

export async function downloadManagementInvoices(year: number, month: number | undefined, options?: ApiRequestOptions): Promise<Blob> {
  const csv = await apiClient.get<unknown>('/invoices/management-report/documents/export', { ...options, params: { year, month }, retries: 0, timeout: 35000 });
  if (typeof csv !== 'string') throw new Error('management_document_export_invalid');
  const body = csv.replace(/^\uFEFF/, '');
  if (!body.startsWith(invoiceCsvHeader) || !body.endsWith('\r\n')) throw new Error('management_document_export_invalid');
  return new Blob(['\uFEFF', body], { type: 'text/csv;charset=utf-8' });
}
