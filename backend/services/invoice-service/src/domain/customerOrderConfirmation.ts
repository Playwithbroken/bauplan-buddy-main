import { createHash } from 'node:crypto';
import { Prisma } from '@bauplan/database';
import { validCatalogAmount } from './positionTemplateCosts';
import { parseDocumentAdjustment, parseDocumentTemplate, type DocumentTemplate, documentCommercialTotals, DocumentAdjustmentError, GROUPED_VAT_V1, parseSameDayAdvanceEvidence, validInvoiceServiceDate, type DocumentAdjustmentSummary, type SameDayAdvanceEvidence } from '@bauplan/common';
import { parseCustomerDocumentReferences, type CustomerDocumentReferences } from './customerDocumentReferences';

export class ChainError extends Error { constructor(public code: string, public status = 409) { super(code); } }
export const dateOnly = (value: unknown): Date | null => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
};
const canonical = (value: unknown): string => Array.isArray(value) ? `[${value.map(canonical).join(',')}]` : value && typeof value === 'object'
  ? `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(',')}}` : JSON.stringify(value);
export const chainHash = (value: unknown) => createHash('sha256').update(canonical(value)).digest('hex');
export const quoteContentHash = (quote: any) => chainHash({ id: quote.id, number: quote.number, customerId: quote.customerId, currency: quote.currency,
  totalAmount: String(quote.totalAmount), validUntil: quote.validUntil?.toISOString() ?? null,
  lines: quote.items.map((line: any) => ({ id: line.id, position: line.position, description: line.description, quantity: String(line.quantity), unit: line.unit, unitPrice: String(line.unitPrice), category: line.category, metadata: line.metadata })) });
const text = (value: unknown, max: number) => typeof value === 'string' && value.trim().length <= max;
const key = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{7,127}$/.test(value);
export type CreateConfirmationInput = CustomerDocumentReferences & { quoteId: string; expectedQuoteUpdatedAt: string; issueDate: string; deliveryDate: string | null; projectId: string | null; taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxRate: number; taxNote: string | null; paymentTerms: string; deliveryTerms: string; idempotencyKey: string; confirmation: 'CREATE_CUSTOMER_ORDER_CONFIRMATION' };
export function parseCreateConfirmation(value: any): (CreateConfirmationInput & { documentTemplate?: DocumentTemplate }) | null {
  const fields = ['quoteId', 'expectedQuoteUpdatedAt', 'issueDate', 'deliveryDate', 'projectId', 'taxTreatment', 'taxRate', 'taxNote', 'paymentTerms', 'deliveryTerms', 'idempotencyKey', 'confirmation', 'documentTemplate', 'customerOrderNumber', 'customerReference'];
  if (value?.documentTemplate !== undefined && !parseDocumentTemplate(value.documentTemplate)) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(field => !fields.includes(field)) || value.confirmation !== 'CREATE_CUSTOMER_ORDER_CONFIRMATION'
    || !text(value.quoteId, 128) || !value.quoteId.trim() || !text(value.expectedQuoteUpdatedAt, 40) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value.expectedQuoteUpdatedAt) || !Number.isFinite(Date.parse(value.expectedQuoteUpdatedAt)) || new Date(value.expectedQuoteUpdatedAt).toISOString() !== value.expectedQuoteUpdatedAt
    || !dateOnly(value.issueDate) || (value.deliveryDate != null && (!dateOnly(value.deliveryDate) || value.deliveryDate < value.issueDate))
    || (value.projectId != null && (!text(value.projectId, 128) || !value.projectId.trim())) || !['STANDARD', 'REVERSE_CHARGE_13B'].includes(value.taxTreatment)
    || !validCatalogAmount(value.taxRate, 100, 2) || !text(value.paymentTerms, 1000) || !text(value.deliveryTerms, 1000) || (value.taxNote != null && !text(value.taxNote, 500)) || !key(value.idempotencyKey)) return null;
  const references = parseCustomerDocumentReferences(value); if (!references) return null;
  const rate = Number(value.taxRate); const note = value.taxNote?.trim() || null;
  if ((value.taxTreatment === 'REVERSE_CHARGE_13B' && rate !== 0) || (value.taxTreatment === 'STANDARD' && rate === 0 && (!note || note.length < 3))) return null;
  return { quoteId: value.quoteId.trim(), expectedQuoteUpdatedAt: value.expectedQuoteUpdatedAt, issueDate: value.issueDate, deliveryDate: value.deliveryDate ?? null, projectId: value.projectId?.trim() || null,
    taxTreatment: value.taxTreatment, taxRate: rate, taxNote: value.taxTreatment === 'REVERSE_CHARGE_13B' ? 'Steuerschuldnerschaft des Leistungsempfängers' : note,
    ...references, paymentTerms: value.paymentTerms.trim(), deliveryTerms: value.deliveryTerms.trim(), idempotencyKey: value.idempotencyKey, confirmation: value.confirmation,
    ...(value.documentTemplate !== undefined ? { documentTemplate: parseDocumentTemplate(value.documentTemplate)! } : {}) };
}
export type ChainInvoiceInput = { expectedVersion: number; projectId: string; issueDate: string; dueDate: string; taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B'; taxEvidence: string | null; reverseChargeConfirmation: string | null; confirmation: 'CREATE_FULL_ORDER_INVOICE' };
export function parseChainInvoice(value: any): (ChainInvoiceInput & { documentTemplate?: DocumentTemplate }) | null {
  const fields = ['expectedVersion', 'projectId', 'issueDate', 'dueDate', 'taxTreatment', 'taxEvidence', 'reverseChargeConfirmation', 'confirmation', 'documentTemplate'];
  if (value?.documentTemplate !== undefined && !parseDocumentTemplate(value.documentTemplate)) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(field => !fields.includes(field)) || value.confirmation !== 'CREATE_FULL_ORDER_INVOICE'
    || !Number.isSafeInteger(value.expectedVersion) || value.expectedVersion < 1 || !text(value.projectId, 128) || !value.projectId.trim()
    || !dateOnly(value.issueDate) || !dateOnly(value.dueDate) || value.dueDate < value.issueDate || !['STANDARD', 'REVERSE_CHARGE_13B'].includes(value.taxTreatment)
    || (value.taxEvidence != null && !text(value.taxEvidence, 500)) || (value.reverseChargeConfirmation != null && typeof value.reverseChargeConfirmation !== 'string')) return null;
  if (value.taxTreatment === 'REVERSE_CHARGE_13B' && (value.reverseChargeConfirmation !== 'CONFIRM_REVERSE_CHARGE_13B' || !value.taxEvidence?.trim() || value.taxEvidence.trim().length < 3)) return null;
  if (value.taxTreatment === 'STANDARD' && (value.taxEvidence != null || value.reverseChargeConfirmation != null)) return null;
  return { expectedVersion: value.expectedVersion, projectId: value.projectId.trim(), issueDate: value.issueDate, dueDate: value.dueDate, taxTreatment: value.taxTreatment,
    taxEvidence: value.taxEvidence?.trim() || null, reverseChargeConfirmation: value.reverseChargeConfirmation ?? null, confirmation: value.confirmation,
    ...(value.documentTemplate !== undefined ? { documentTemplate: parseDocumentTemplate(value.documentTemplate)! } : {}) };
}

export type CreateAdvanceInvoiceInput = {
  expectedVersion: number;
  projectId: string;
  issueDate: string;
  dueDate: string;
  taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B';
  taxEvidence: string | null;
  reverseChargeConfirmation: string | null;
  mode: 'PERCENTAGE' | 'FIXED_NET';
  percentage?: string | number;
  netAmount?: string | number;
  description?: string;
  idempotencyKey: string;
  confirmation: 'CREATE_ADVANCE_ORDER_INVOICE';
  documentTemplate?: DocumentTemplate;
};

export function parseCreateAdvanceInvoice(value: any): CreateAdvanceInvoiceInput | null {
  const fields = ['expectedVersion', 'projectId', 'issueDate', 'dueDate', 'taxTreatment', 'taxEvidence', 'reverseChargeConfirmation', 'mode', 'percentage', 'netAmount', 'description', 'idempotencyKey', 'confirmation', 'documentTemplate'];
  if (value?.documentTemplate !== undefined && !parseDocumentTemplate(value.documentTemplate)) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(field => !fields.includes(field))
    || value.confirmation !== 'CREATE_ADVANCE_ORDER_INVOICE' || !key(value.idempotencyKey)
    || !Number.isSafeInteger(value.expectedVersion) || value.expectedVersion < 1 || !text(value.projectId, 128) || !value.projectId.trim()
    || !dateOnly(value.issueDate) || !dateOnly(value.dueDate) || value.dueDate < value.issueDate || !['STANDARD', 'REVERSE_CHARGE_13B'].includes(value.taxTreatment)
    || (value.taxEvidence != null && !text(value.taxEvidence, 500)) || (value.reverseChargeConfirmation != null && typeof value.reverseChargeConfirmation !== 'string')
    || !['PERCENTAGE', 'FIXED_NET'].includes(value.mode)
    || (value.description !== undefined && (!text(value.description, 300) || /[\u0000-\u001f\u007f]/.test(value.description)))) return null;
  if (value.mode === 'PERCENTAGE' && (value.netAmount !== undefined || !validCatalogAmount(value.percentage, 100, 2) || Number(value.percentage) <= 0)) return null;
  if (value.mode === 'FIXED_NET' && (value.percentage !== undefined || !validCatalogAmount(value.netAmount, 1e12, 2) || Number(value.netAmount) <= 0)) return null;
  if (value.taxTreatment === 'REVERSE_CHARGE_13B' && (value.reverseChargeConfirmation !== 'CONFIRM_REVERSE_CHARGE_13B' || !value.taxEvidence?.trim() || value.taxEvidence.trim().length < 3)) return null;
  if (value.taxTreatment === 'STANDARD' && (value.taxEvidence != null || value.reverseChargeConfirmation != null)) return null;
  return {
    expectedVersion: value.expectedVersion, projectId: value.projectId.trim(), issueDate: value.issueDate, dueDate: value.dueDate,
    taxTreatment: value.taxTreatment, taxEvidence: value.taxEvidence?.trim() || null, reverseChargeConfirmation: value.reverseChargeConfirmation ?? null,
    mode: value.mode,
    ...(value.mode === 'PERCENTAGE' ? { percentage: value.percentage } : { netAmount: value.netAmount }),
    ...(value.description?.trim() ? { description: value.description.trim() } : {}),
    idempotencyKey: value.idempotencyKey, confirmation: value.confirmation,
    ...(value.documentTemplate !== undefined ? { documentTemplate: parseDocumentTemplate(value.documentTemplate)! } : {}),
  };
}

export type CreateFinalInvoiceInput = {
  expectedVersion: number;
  projectId: string;
  issueDate: string;
  dueDate: string;
  serviceCompletedOn?: string;
  sameDayEvidence?: SameDayAdvanceEvidence;
  sameDayReviewHash?: string;
  transferAdvanceBalances?: 'TRANSFER_UNPAID_ADVANCE_BALANCES';
  paymentReviewHash?: string;
  taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B';
  taxEvidence: string | null;
  reverseChargeConfirmation: string | null;
  idempotencyKey: string;
  confirmation: 'CREATE_FINAL_ORDER_INVOICE';
  documentTemplate?: DocumentTemplate;
};

export function parseCreateFinalInvoice(value: any): CreateFinalInvoiceInput | null {
  const fields = ['expectedVersion', 'projectId', 'issueDate', 'dueDate', 'serviceCompletedOn', 'sameDayEvidence', 'sameDayReviewHash', 'transferAdvanceBalances', 'paymentReviewHash', 'taxTreatment', 'taxEvidence', 'reverseChargeConfirmation', 'idempotencyKey', 'confirmation', 'documentTemplate'];
  if (value?.documentTemplate !== undefined && !parseDocumentTemplate(value.documentTemplate)) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(field => !fields.includes(field))
    || value.confirmation !== 'CREATE_FINAL_ORDER_INVOICE' || !key(value.idempotencyKey)
    || !Number.isSafeInteger(value.expectedVersion) || value.expectedVersion < 1 || !text(value.projectId, 128) || !value.projectId.trim()
    || !dateOnly(value.issueDate) || !dateOnly(value.dueDate) || value.dueDate < value.issueDate || !['STANDARD', 'REVERSE_CHARGE_13B'].includes(value.taxTreatment)
    || (value.taxEvidence != null && !text(value.taxEvidence, 500)) || (value.reverseChargeConfirmation != null && typeof value.reverseChargeConfirmation !== 'string')) return null;
  if (value.taxTreatment === 'REVERSE_CHARGE_13B' && (value.reverseChargeConfirmation !== 'CONFIRM_REVERSE_CHARGE_13B' || !value.taxEvidence?.trim() || value.taxEvidence.trim().length < 3)) return null;
  if (value.taxTreatment === 'STANDARD' && (value.taxEvidence != null || value.reverseChargeConfirmation != null)) return null;
  if (value.serviceCompletedOn !== undefined && (!validInvoiceServiceDate(value.serviceCompletedOn) || value.serviceCompletedOn > value.issueDate)) return null;
  const sameDayEvidence = parseSameDayAdvanceEvidence(value.sameDayEvidence);
  if ((value.transferAdvanceBalances !== undefined || value.paymentReviewHash !== undefined) && (value.transferAdvanceBalances !== 'TRANSFER_UNPAID_ADVANCE_BALANCES'
    || typeof value.paymentReviewHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.paymentReviewHash))) return null;
  if ((value.sameDayEvidence !== undefined || value.sameDayReviewHash !== undefined)
    && (!sameDayEvidence || !value.serviceCompletedOn || typeof value.sameDayReviewHash !== 'string' || !/^[a-f0-9]{64}$/.test(value.sameDayReviewHash))) return null;
  return {
    expectedVersion: value.expectedVersion, projectId: value.projectId.trim(), issueDate: value.issueDate, dueDate: value.dueDate,
    taxTreatment: value.taxTreatment, taxEvidence: value.taxEvidence?.trim() || null, reverseChargeConfirmation: value.reverseChargeConfirmation ?? null,
    idempotencyKey: value.idempotencyKey, confirmation: value.confirmation,
    ...(value.serviceCompletedOn !== undefined ? { serviceCompletedOn: value.serviceCompletedOn } : {}),
    ...(sameDayEvidence ? { sameDayEvidence, sameDayReviewHash: value.sameDayReviewHash } : {}),
    ...(value.transferAdvanceBalances ? { transferAdvanceBalances: value.transferAdvanceBalances, paymentReviewHash: value.paymentReviewHash } : {}),
    ...(value.documentTemplate !== undefined ? { documentTemplate: parseDocumentTemplate(value.documentTemplate)! } : {}),
  };
}
export interface ConfirmationSnapshot extends CustomerDocumentReferences {
  vatCalculation?: typeof GROUPED_VAT_V1;
  documentAdjustment?: DocumentAdjustmentSummary;
  documentTemplate?: DocumentTemplate;
  schemaVersion: 1;
  quote: { id: string; number: string; updatedAt: string; projectName: string };
  issuer: Record<string, any>;
  customer: Record<string, any>;
  deliveryAddress: Record<string, any> | null;
  issueDate: string;
  deliveryDate: string | null;
  paymentTerms: string;
  deliveryTerms: string;
  currency: string;
  taxTreatment: 'STANDARD' | 'REVERSE_CHARGE_13B';
  taxRate: string;
  taxNote: string | null;
  subtotalAmount: string;
  taxAmount: string;
  totalAmount: string;
  lines: Array<{ title?: string; position: number; description: string; quantity: string; unit: string; unitPrice: string; taxRate: string; netAmount: string }>;
}
export function assertConfirmationSnapshot(record: { snapshot: unknown; snapshotHash: string }): ConfirmationSnapshot {
  const saved = record.snapshot as ConfirmationSnapshot | null;
  if (!saved || saved.schemaVersion !== 1 || chainHash(saved) !== record.snapshotHash) throw new ChainError('order_confirmation_snapshot_invalid');
  if (saved.vatCalculation !== undefined && saved.vatCalculation !== GROUPED_VAT_V1) throw new ChainError('order_confirmation_snapshot_invalid');
  if (saved.documentAdjustment || saved.vatCalculation === GROUPED_VAT_V1) {
    const terms = saved.documentAdjustment;
    const adjustment = terms ? parseDocumentAdjustment({ type: terms.type, mode: terms.mode, value: terms.value, reason: terms.reason }) : null;
    const totals = confirmationTotals(saved.lines, Number(saved.taxRate), adjustment, saved.vatCalculation);
    if (!('documentAdjustment' in totals) || chainHash(totals.documentAdjustment) !== chainHash(terms ?? null)
      || totals.netAmounts.some((net, index) => net !== saved.lines[index].netAmount)
      || totals.subtotalAmount !== saved.subtotalAmount || totals.taxAmount !== saved.taxAmount || totals.totalAmount !== saved.totalAmount) throw new ChainError('order_confirmation_snapshot_invalid');
  }
  return saved;
}

export function confirmationTotals(lines: Array<{ quantity: unknown; unitPrice: unknown }>, rate: number, adjustment?: unknown, vatCalculation?: typeof GROUPED_VAT_V1) {
  if (adjustment != null || vatCalculation === GROUPED_VAT_V1) {
    try { return documentCommercialTotals(lines, rate, adjustment, vatCalculation); }
    catch (error) { if (error instanceof DocumentAdjustmentError) throw new ChainError(adjustment != null ? 'document_adjustment_invalid' : 'quote_amount_invalid'); throw error; }
  }
  if (!validCatalogAmount(rate, 100, 2)) throw new ChainError('quote_amount_invalid');
  let subtotal = new Prisma.Decimal(0); let tax = new Prisma.Decimal(0);
  const mapped = lines.map(line => {
    const quantity = new Prisma.Decimal(String(line.quantity)); const unitPrice = new Prisma.Decimal(String(line.unitPrice));
    if (!quantity.isFinite() || quantity.lte(0) || quantity.gt(1e9) || quantity.decimalPlaces() > 8 || !unitPrice.isFinite() || unitPrice.lt(0) || unitPrice.gt(1e12) || unitPrice.decimalPlaces() > 4) throw new ChainError('quote_amount_invalid');
    const net = quantity.times(unitPrice).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
    subtotal = subtotal.plus(net); tax = tax.plus(net.times(rate).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP));
    return net.toFixed(2);
  });
  return { netAmounts: mapped, subtotalAmount: subtotal.toFixed(2), taxAmount: tax.toFixed(2), totalAmount: subtotal.plus(tax).toFixed(2) };
}
