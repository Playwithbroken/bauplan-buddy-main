import { InvoiceTaxTreatment, Prisma } from '@bauplan/database';
import type { InvoiceExtraction } from './documentInboxExtraction';
import { purchaseSectionId } from './projectPurchaseSections';

const invalid = () => new Error('supplier_invoice_input_invalid');
const keys = ['projectId', 'supplierId', 'expectedSha256', 'confirmation', 'assignmentReason', 'invoiceNumber',
  'invoiceDate', 'dueDate', 'netAmount', 'currency', 'taxRate', 'taxTreatment', 'taxEvidence'];
const text = (value: unknown, min: number, max: number) => {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max || /[\x00-\x1f\x7f]/.test(value)) throw invalid();
  return value.trim();
};
const day = (value: unknown) => {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value))
    || new Date(value).toISOString().slice(0, 10) !== value) throw invalid();
  return new Date(value);
};

export function parseDirectSupplierInvoice(raw: unknown) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some(key => !keys.includes(key))) throw invalid();
  const body = raw as Record<string, unknown>;
  const { projectId, supplierId, expectedSha256, currency, taxTreatment } = body;
  if (!purchaseSectionId(projectId) || !purchaseSectionId(supplierId) || typeof expectedSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(expectedSha256)
    || typeof currency !== 'string' || !/^[A-Z]{3}$/.test(currency) || body.confirmation !== 'CONFIRM_INVOICE_WITHOUT_ORDER') throw invalid();
  if (typeof body.netAmount !== 'string' || !/^(?:0|[1-9]\d{0,11})\.\d{2}$/.test(body.netAmount) || body.netAmount === '0.00') throw invalid();
  if (typeof body.taxRate !== 'string' || !/^(?:0|[1-9]\d?)(?:\.\d{1,3})?$/.test(body.taxRate)) throw invalid();
  const taxRate = new Prisma.Decimal(body.taxRate);
  if (taxTreatment !== 'STANDARD' && taxTreatment !== 'REVERSE_CHARGE_13B') throw invalid();
  if ((taxTreatment === 'REVERSE_CHARGE_13B') !== taxRate.isZero()) throw new Error('document_inbox_tax_review_required');
  const invoiceDate = day(body.invoiceDate), dueDate = day(body.dueDate);
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  if (dueDate < invoiceDate || invoiceDate.toISOString().slice(0, 10) > today) throw invalid();
  return { projectId, supplierId, expectedSha256, currency, taxTreatment: InvoiceTaxTreatment[taxTreatment], taxRate, invoiceDate, dueDate,
    taxEvidence: taxTreatment === 'REVERSE_CHARGE_13B' ? text(body.taxEvidence, 3, 500) : null,
    invoiceNumber: text(body.invoiceNumber, 1, 120), assignmentReason: text(body.assignmentReason, 5, 240),
    netAmount: new Prisma.Decimal(body.netAmount) };
}

export function verifyDirectStructuredInvoice(input: ReturnType<typeof parseDirectSupplierInvoice>, extraction: InvoiceExtraction) {
  if (!['UBL', 'CII', 'ZUGFERD'].includes(extraction.format)) return;
  if (!extraction.invoiceNumber || input.invoiceNumber !== extraction.invoiceNumber.trim()
    || !extraction.invoiceDate || input.invoiceDate.toISOString().slice(0, 10) !== extraction.invoiceDate
    || (extraction.dueDate && input.dueDate.toISOString().slice(0, 10) !== extraction.dueDate)
    || !extraction.currency || input.currency !== extraction.currency || extraction.netAmount === undefined || !Number.isFinite(extraction.netAmount)
    || !input.netAmount.eq(extraction.netAmount) || extraction.taxRate === undefined || !Number.isFinite(extraction.taxRate)
    || !input.taxRate.eq(extraction.taxRate)) throw new Error('document_inbox_total_mismatch');
}

export function parseDirectInvoiceProjectChange(raw: unknown) {
  const keys = ['expectedVersion', 'previousProjectId', 'projectId', 'originalSha256', 'reason'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || Object.keys(raw).some(key => !keys.includes(key))) throw invalid();
  const { expectedVersion, previousProjectId, projectId, originalSha256, reason } = raw as Record<string, unknown>;
  if (typeof expectedVersion !== 'number' || !Number.isInteger(expectedVersion) || expectedVersion < 1 || expectedVersion >= 2147483647 ||
      !purchaseSectionId(previousProjectId) || !purchaseSectionId(projectId) ||
      typeof originalSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(originalSha256)) throw invalid();
  if (previousProjectId === projectId) throw new Error('supplier_invoice_direct_project_unchanged');
  return { expectedVersion, previousProjectId, projectId, originalSha256, reason: text(reason, 5, 240) };
}

export async function loadSelectableDirectProject(tx: Prisma.TransactionClient, organizationId: string, projectId: string) {
  const [project] = await tx.$queryRaw<{ id: string; number: string; name: string }[]>`
    SELECT "id", "number", "name" FROM "Project" WHERE "organizationId" = ${organizationId} AND "id" = ${projectId}
      AND "archivedAt" IS NULL AND "status" <> 'CANCELLED' FOR SHARE`;
  if (!project) throw new Error('project_not_found');
  return project;
}
