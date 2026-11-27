import { Router } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { requireInvoiceRole, type OrganizationRequest } from '../middleware/organization';
import { buildManagementReport, parseReportYear, reportAmount } from '../domain/managementReport';
import { parseBankEvidenceQuery, readManagementBankEvidence, readManagementBankExport, readManagementBankPayments } from '../domain/managementBankPayments';
import { evidenceLimit, parseEvidenceQuery, presentEvidence, type EvidenceRecord } from '../domain/managementEvidence';
import { csvDocument, csvText } from '../domain/managementCsv';
import { documentExportLimit, invoiceEvidenceHash, invoiceExportCells, invoiceExportLabel, readInvoiceSnapshot, renderInvoiceHandover, reviewInvoiceHandover,
  type InvoiceAccountingDetail, type InvoiceExportRow } from '../domain/invoiceHandover';
import { readBankHandoverRows, readBankSnapshot, renderBankHandover } from '../domain/bankHandover';
import { createAccountingHandoverRouter } from './accountingHandovers';
import { buildDatevInvoiceHandover, buildInvoiceHandoverBundle, planDatevInvoiceHandover, readInvoiceHandoverEvidence,
  renderDatevInvoiceHandoverManifest } from '../domain/invoiceHandoverBundle';
import { documentMoney, parseManagementDocumentInput, verifiedOriginal } from '../domain/managementDocument';
import { parseSupplierPayableConfirmation, presentSupplierPayable } from '../domain/supplierInvoicePayable';
import { presentSupplierPayment, supplierPaymentHistoryLimit, supplierPaymentInclude, supplierPaymentOrder } from '../domain/supplierBankPayment';
import { presentSupplierAllocation, supplierAllocationInclude } from '../domain/supplierBankAllocation';
import { orderedInvoiceItems } from '../domain/orderPosition';
import { parseCustomerDocumentReferences } from '../domain/customerDocumentReferences';
import { bankHandoverFilename, datevInvoiceHandoverFilename, datevInvoiceHandoverManifestFilename, invoiceHandoverBundleFilename,
  invoiceHandoverFilename, positionTitleFields, releasedInvoiceFilename } from '@bauplan/common';
import { berlinToday, outstandingAmount, invoicePaymentBalance, partialBookingSelect, presentPartialCorrection, paymentLimit } from '../domain/invoicePayments';
import {refundBalance,refundBookingSelect} from '../domain/invoicePayments';
import {activeAdvanceTransfer,advanceTransferSelect} from '../domain/orderAdvanceTransfer';
import { projectOrderFigures } from '../domain/projectFinancialFigures';

const router: Router = Router();
const db = getPrismaClient();
const limit = 50000;
async function checkPaymentReportLimit(tx: Prisma.TransactionClient, organizationId: string, invoiceWhere: Prisma.InvoiceWhereInput) {
  const count = await tx.invoicePayment.count({ where: { organizationId, invoice: invoiceWhere } });
  if (count > limit) throw new Error('management_payment_limit');
}
router.get('/management-report/documents/:type/:id/original', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const input = parseManagementDocumentInput(req.params.type, req.params.id, req.query);
  if (!input || input.type !== 'supplier_invoice') return res.status(400).json({ error: 'management_document_input_invalid' });
  try {
    const original = await db.supplierInvoiceOriginal.findFirst({ where: { organizationId: req.tenantId!, supplierInvoiceId: input.id } });
    if (!original) return res.status(404).json({ error: 'management_original_not_found' });
    const content = verifiedOriginal(original);
    return res.set('Content-Type', 'application/octet-stream').set('X-Content-Type-Options', 'nosniff')
      .set('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(original.fileName).replace(/'/g, '%27')}`)
      .set('Content-Length', String(content.length)).send(content);
  } catch { return res.status(503).json({ error: 'management_original_unavailable' }); }
});
router.post('/management-report/documents/supplier_invoice/:id/payable-confirmation', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const document = parseManagementDocumentInput('supplier_invoice', req.params.id, req.query);
  const input = parseSupplierPayableConfirmation(req.body);
  if (!document || !input) return res.status(400).json({ error: 'supplier_payable_input_invalid' });
  const organizationId = req.tenantId!, supplierInvoiceId = document.id;
  try {
    const result = await db.$transaction(async tx => {
      const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId!, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
      if (!actor) return { status: 403, error: 'supplier_payable_actor_unavailable' };
      // Lock the invoice before loading the latest revision, including on the first confirmation.
      const [invoice] = await tx.$queryRaw<{ status: string; currency: string; paidAt: Date | null }[]>`
        SELECT "status", "currency", "paidAt" FROM "SupplierInvoice" WHERE "organizationId" = ${organizationId} AND "id" = ${supplierInvoiceId} FOR UPDATE`;
      if (!invoice) return { status: 404, error: 'management_document_not_found' };
      const where = { organizationId, supplierInvoiceId };
      const original = await tx.supplierInvoiceOriginal.findUnique({ where: { organizationId_supplierInvoiceId: where } });
      if (!original || original.sha256 !== input.originalSha256) return { status: 409, error: 'supplier_payable_source_changed' };
      verifiedOriginal(original);
      const current = await tx.supplierInvoicePayableConfirmation.findFirst({ where, orderBy: { revision: 'desc' } });
      if (current?.revision === input.expectedRevision + 1 && current.confirmedBy === actor.id && current.amount.eq(input.amount) && current.reason === input.reason) {
        return { status: 200, data: presentSupplierPayable(current) };
      }
      if (invoice.status !== 'APPROVED' || invoice.paidAt || invoice.currency !== 'EUR') return { status: 409, error: 'supplier_payable_invoice_ineligible' };
      if (await tx.supplierBankAllocationLine.findFirst({ where: { ...where, allocation: { reversedAt: null } }, select: { allocationId: true } })) {
        return { status: 409, error: 'supplier_payable_invoice_ineligible' };
      }
      if ((current?.revision ?? 0) !== input.expectedRevision) return { status: 409, error: 'supplier_payable_revision_stale' };
      if (current?.amount.eq(input.amount)) return { status: 409, error: 'supplier_payable_amount_unchanged' };
      const confirmation = await tx.supplierInvoicePayableConfirmation.create({ data: { ...where, amount: input.amount, originalSha256: input.originalSha256,
        revision: input.expectedRevision + 1, reason: input.reason, confirmedBy: actor.id } });
      return { status: 201, data: presentSupplierPayable(confirmation) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 });
    if (result.error) return res.status(result.status).json({ error: result.error });
    return res.status(result.status).json({ data: { organizationId, supplierInvoiceId, originalSha256: input.originalSha256, confirmation: result.data } });
  } catch { return res.status(503).json({ error: 'supplier_payable_unavailable' }); }
});
router.get('/management-report/documents/:type/:id', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const input = parseManagementDocumentInput(req.params.type, req.params.id, req.query);
  if (!input) return res.status(400).json({ error: 'management_document_input_invalid' });
  const organizationId = req.tenantId!;
  try {
    const data = await db.$transaction(async tx => {
      if (input.type === 'supplier_invoice') {
        const invoice = await tx.supplierInvoice.findFirst({ where: { organizationId, id: input.id },
          include: { supplier: { select: { name: true } }, purchaseOrder: { select: { number: true } }, directProject: { select: { name: true } },
            lines: { orderBy: { id: 'asc' }, take: 5001 }, ancillaryCosts: { orderBy: { invoiceLineNumber: 'asc' }, take: 5001 },
            bankPayments: { orderBy: supplierPaymentOrder, take: supplierPaymentHistoryLimit + 1, include: supplierPaymentInclude },
            bankAllocationLines: { orderBy: [{ allocation: { bookedAt: 'desc' } }, { allocationId: 'asc' }], take: supplierPaymentHistoryLimit + 1,
              select: { allocation: { include: supplierAllocationInclude } } },
            originalDocument: { select: { fileName: true, byteSize: true, sha256: true,
              payableConfirmations: { orderBy: { revision: 'desc' }, take: 1, select: { revision: true, amount: true, confirmedAt: true, reason: true } } } } } });
        if (!invoice) return null;
        if (invoice.lines.length > 5000 || invoice.ancillaryCosts.length > 5000) throw new Error('management_document_limit');
        const original = invoice.originalDocument;
        const payable = original?.payableConfirmations[0];
        const assigned = await tx.supplierBankAllocationLine.aggregate({ where: { organizationId, supplierInvoiceId: invoice.id, allocation: { reversedAt: null } }, _sum: { amount: true, discountAmount: true } });
        const allocated = (assigned._sum.amount ?? new Prisma.Decimal(0)).plus(assigned._sum.discountAmount ?? 0);
        return { schemaVersion: 1, organizationId, type: input.type, id: invoice.id, number: invoice.number,
          reference: invoice.invoiceNumber, partnerName: invoice.supplier.name, status: invoice.status, currency: invoice.currency,
          date: invoice.invoiceDate.toISOString().slice(0, 10), dueDate: invoice.dueDate.toISOString().slice(0, 10),
          netAmount: documentMoney(invoice.netAmount), taxAmount: null, grossAmount: null,
          taxTreatment: invoice.taxTreatment, taxNote: invoice.taxNote, projectName: invoice.directProject?.name ?? null, orderNumber: invoice.purchaseOrder?.number ?? null,
          customerOrderNumber: null, customerReference: null, original: original ? { fileName: original.fileName, byteSize: original.byteSize, sha256: original.sha256 } : null,
          payableConfirmation: payable ? presentSupplierPayable(payable) : null, canConfirmPayable: Boolean(original && invoice.status === 'APPROVED' && !invoice.paidAt && invoice.currency === 'EUR' && allocated.eq(0)),
          supplierPayments: invoice.bankPayments.slice(0, supplierPaymentHistoryLimit).map(presentSupplierPayment), supplierPaymentsTruncated: invoice.bankPayments.length > supplierPaymentHistoryLimit,
          supplierAllocations: invoice.bankAllocationLines.slice(0, supplierPaymentHistoryLimit).map(row => presentSupplierAllocation(row.allocation)),
          supplierAllocationsTruncated: invoice.bankAllocationLines.length > supplierPaymentHistoryLimit,
          supplierOpenAmount: invoice.status === 'PAID' && invoice.currency === 'EUR' ? '0.00' : invoice.status === 'APPROVED' && payable ? payable.amount.minus(allocated).toFixed(2) : null,
          updatedAt: invoice.updatedAt.toISOString(),
          lines: invoice.lines.map(line => ({ id: line.id, title: null, description: line.description, quantity: line.quantity.toString(), unit: line.unit,
            unitPrice: documentMoney(line.unitPrice), netAmount: documentMoney(line.netAmount) })),
          ancillaryCosts: invoice.ancillaryCosts.map(cost => ({ description: cost.description, netAmount: documentMoney(cost.netAmount) })) };
      }
      const invoice = await tx.invoice.findFirst({ where: { organizationId, id: input.id, project: { organizationId } },
        include: { finalTransfer:{select:advanceTransferSelect}, customer: { select: { displayName: true, legalName: true } }, project: { select: { name: true } }, items: { take: 5001 }, payments: { take: paymentLimit + 1 },cancellationBooking:{select:refundBookingSelect},partialCancellationBooking:{select:partialBookingSelect} } });
      if (!invoice) return null;
      if (invoice.items.length > 5000) throw new Error('management_document_limit');
      const customer = invoice.customerSnapshot && typeof invoice.customerSnapshot === 'object' && !Array.isArray(invoice.customerSnapshot) ? invoice.customerSnapshot : {};
      const references = parseCustomerDocumentReferences(customer);
      return { schemaVersion: 1, organizationId, type: input.type, id: invoice.id, number: invoice.number, reference: null,
        partnerName: invoice.customer.displayName || invoice.customer.legalName, status: invoice.status, currency: invoice.currency,
        date: invoice.issueDate.toISOString().slice(0, 10), dueDate: invoice.dueDate.toISOString().slice(0, 10),
        netAmount: documentMoney(invoice.subtotalAmount), taxAmount: documentMoney(invoice.taxAmount), grossAmount: documentMoney(invoice.totalAmount),
        balanceAmount: outstandingAmount(invoice).toFixed(2), receivedAmount: invoicePaymentBalance(invoice, invoice.payments).received.toFixed(2),
        ...(activeAdvanceTransfer(invoice.finalTransfer)?{transferToFinal:{invoiceId:invoice.finalTransfer!.finalInvoice.id,number:invoice.finalTransfer!.finalInvoice.number,amount:invoice.finalTransfer!.grossAmount.toFixed(2)}}:{}),
        ...(invoice.partialCancellationBooking?{partialCorrection:presentPartialCorrection(invoice.partialCancellationBooking)}:{}),
        ...(invoice.cancellationBooking?{cancellationBooked:true,refundDueAmount:invoice.cancellationBooking.refundDueAmount.toFixed(2),refundedAmount:refundBalance(invoice.cancellationBooking).refundedAmount,outstandingRefundAmount:refundBalance(invoice.cancellationBooking).outstandingAmount}:{}),
        taxTreatment: invoice.taxTreatment, taxNote: invoice.taxNote, projectName: invoice.project.name, orderNumber: null,
        customerOrderNumber: references?.customerOrderNumber ?? null, customerReference: references?.customerReference ?? null,
        original: null, updatedAt: invoice.updatedAt.toISOString(),
        lines: orderedInvoiceItems(invoice.items).map(line => ({ id: line.id, title: positionTitleFields(line.metadata).title ?? null, description: line.description,
          quantity: line.quantity.toString(), unit: line.unit, unitPrice: documentMoney(line.unitPrice),
          netAmount: documentMoney(new Prisma.Decimal(line.quantity).times(line.unitPrice)) })), ancillaryCosts: [] };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    if (!data) return res.status(404).json({ error: 'management_document_not_found' });
    return res.json({ data });
  } catch { return res.status(503).json({ error: 'management_document_unavailable' }); }
});
type DocumentEvidenceQuery = NonNullable<ReturnType<typeof parseEvidenceQuery>>;
type DocumentEvidenceRecord = EvidenceRecord & { sourceInvoiceId?: string };
const billedInvoiceFilter = (dateFilter: DocumentEvidenceQuery['dateFilter']): Prisma.InvoiceWhereInput => ({
  OR: [
    { status: { in: ['SENT', 'OVERDUE', 'PAID'] }, issueDate: dateFilter },
    { status: 'CANCELLED', issueDate: dateFilter, cancellationBooking: { isNot: null } },
    { status: 'CANCELLED', cancellationBooking: { is: { bookingDate: dateFilter } } },
    { status: { in: ['SENT', 'OVERDUE', 'PAID'] }, partialCancellationBooking: { is: { bookingDate: dateFilter } } },
    { finalTransfer: { is: { finalInvoice: { status: { in: ['SENT', 'OVERDUE', 'PAID'] }, issueDate: dateFilter } } } },
  ],
});
async function loadDocumentEvidence(tx: Prisma.TransactionClient, organizationId: string, query: DocumentEvidenceQuery,
  limit = evidenceLimit, projectId?: string): Promise<DocumentEvidenceRecord[]> {
      if (query.kind === 'costs' || query.kind === 'supplier_open') {
        const records = await tx.supplierInvoice.findMany({
          where: { organizationId, currency: 'EUR', status: { in: query.kind === 'supplier_open' ? ['APPROVED'] : ['APPROVED', 'PAID'] }, invoiceDate: query.dateFilter, dueDate: query.dueDateFilter },
          select: { id: true, number: true, invoiceNumber: true, invoiceDate: true, dueDate: true, status: true, netAmount: true, supplier: { select: { name: true } } },
          orderBy: query.kind === 'supplier_open' ? [{ dueDate: 'asc' }, { id: 'asc' }] : [{ invoiceDate: 'desc' }, { id: 'asc' }], take: limit + 1,
        });
        return records.map(row => ({ id: row.id, number: row.number, reference: row.invoiceNumber, partnerName: row.supplier.name, date: row.invoiceDate, dueDate: row.dueDate, status: row.status, amount: row.netAmount }));
      }
      const invoiceWhere: Prisma.InvoiceWhereInput = { organizationId, currency: 'EUR', dueDate: query.dueDateFilter,
        ...(projectId ? { projectId, project: { organizationId } } : {}),
        ...(query.kind === 'open' ? { status: { in: ['SENT', 'OVERDUE'] }, issueDate: query.dateFilter } : billedInvoiceFilter(query.dateFilter)),
      };
      await checkPaymentReportLimit(tx, organizationId, invoiceWhere);
      const records = await tx.invoice.findMany({
        where: invoiceWhere,
        select: { id: true, number: true, issueDate: true, dueDate: true, status: true, subtotalAmount: true, totalAmount: true, payments: { take: paymentLimit + 1 }, customer: { select: { displayName: true, legalName: true } },
          cancellationBooking:{select:{bookingDate:true,netAmount:true,approval:{select:{number:true}}}},
          partialCancellationBooking:{select:{...partialBookingSelect,netAmount:true}},finalTransfer:{select:advanceTransferSelect} },
        orderBy: query.kind === 'open' ? [{ dueDate: 'asc' }, { id: 'asc' }] : [{ issueDate: 'desc' }, { id: 'asc' }], take: limit + 1,
      });
      if (records.length > limit) throw new Error('management_report_limit');
      const inside=(date:Date)=>date<query.dateFilter.lt&&(!('gte' in query.dateFilter)||!query.dateFilter.gte||date>=query.dateFilter.gte);
      const evidence=records.flatMap(row=>{
        const original={id:row.id,sourceInvoiceId:row.id,number:row.number,reference:null,partnerName:row.customer.displayName||row.customer.legalName,
          date:row.issueDate,dueDate:row.dueDate,status:String(row.status),amount:query.kind==='open'?outstandingAmount(row):row.subtotalAmount};
        const booking=row.cancellationBooking;
        const partial=row.partialCancellationBooking;
        const transfer=activeAdvanceTransfer(row.finalTransfer)?row.finalTransfer:null;
        return [
          ...(inside(row.issueDate)&&(query.kind!=='open'||!new Prisma.Decimal(original.amount).eq(0))?[original]:[]),
          ...(query.kind==='billed'&&transfer&&inside(transfer.finalInvoice.issueDate)?[{
            ...original,id:`advance-transfer-${row.id}`,number:transfer.finalInvoice.number,reference:row.number,
            date:transfer.finalInvoice.issueDate,dueDate:transfer.finalInvoice.issueDate,status:'ADVANCE_TRANSFERRED',amount:transfer.netAmount.negated(),
          }]:[]),
          ...(query.kind==='billed'&&booking&&inside(booking.bookingDate)?[{
            ...original,id:`storno-${row.id}`,number:booking.approval.number,reference:row.number,date:booking.bookingDate,
            dueDate:booking.bookingDate,status:'CANCELLATION_BOOKED',amount:booking.netAmount,
          }]:[]),
          ...(query.kind==='billed'&&partial&&inside(partial.bookingDate)?[{
            ...original,id:`teilstorno-${row.id}`,number:partial.approval.number,reference:row.number,date:partial.bookingDate,
            dueDate:partial.bookingDate,status:'PARTIAL_CANCELLATION_BOOKED',amount:partial.netAmount,
          }]:[]),
        ];
      });
      if(query.kind==='billed')evidence.sort((a,b)=>b.date.getTime()-a.date.getTime()||a.id.localeCompare(b.id));
      return evidence;
}

router.get('/management-report/documents', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const now = new Date();
  const query = parseEvidenceQuery(req.query, now);
  if (!query) return res.status(400).json({ error: 'management_evidence_query_invalid' });
  const organizationId = req.tenantId!;
  try {
    const data = await db.$transaction(async tx => {
      const records = await loadDocumentEvidence(tx, organizationId, query);
      return presentEvidence(evidencePresentationRows(records), query, organizationId, now);
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    return res.json({ data });
  } catch {
    return res.status(503).json({ error: 'management_evidence_unavailable' });
  }
});

function evidencePresentationRows(records: DocumentEvidenceRecord[]): EvidenceRecord[] {
  return records.map(({ sourceInvoiceId: _sourceInvoiceId, ...row }) => row);
}

router.get('/management-report/projects/:projectId/revenue', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const now = new Date();
  const { projectId } = req.params;
  const query = parseEvidenceQuery({ ...req.query, kind: 'billed' }, now);
  if (!query || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(projectId)
    || Object.keys(req.query).some(key => !['year', 'month', 'page'].includes(key))) return res.status(400).json({ error: 'project_revenue_query_invalid' });
  const organizationId = req.tenantId!;
  try {
    const data = await db.$transaction(async tx => {
      const project = await tx.project.findFirst({ where: { id: projectId, organizationId }, select: { id: true } });
      if (!project) return null;
      const rows = await loadDocumentEvidence(tx, organizationId, query, evidenceLimit, projectId);
      return { ...presentEvidence(evidencePresentationRows(rows), query, organizationId, now), projectId };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    if (!data) return res.status(404).json({ error: 'project_not_found' });
    return res.json({ data });
  } catch {
    return res.status(503).json({ error: 'project_revenue_unavailable' });
  }
});

router.get('/management-report/projects/:projectId/overview', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const { projectId } = req.params;
  const organizationId = req.tenantId!;
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(projectId) || Object.keys(req.query).length) {
    return res.status(400).json({ error: 'project_financial_overview_query_invalid' });
  }
  const now = new Date();
  const today = berlinToday(now);
  const tomorrow = new Date(today + 'T00:00:00.000Z');
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const query: DocumentEvidenceQuery = { kind: 'billed', dateFilter: { lt: tomorrow }, today, year: Number(today.slice(0, 4)),
    month: null, dueBucket: null, dueDateFilter: undefined, page: 0 };
  try {
    const data = await db.$transaction(async tx => {
      const project = await tx.project.findFirst({ where: { id: projectId, organizationId }, select: { id: true } });
      if (!project) return null;
      const [invoices, foreignInvoiceCount, orders] = await Promise.all([
        loadDocumentEvidence(tx, organizationId, query, evidenceLimit, projectId),
        tx.invoice.count({ where: { organizationId, projectId, currency: { not: 'EUR' }, ...billedInvoiceFilter(query.dateFilter) } }),
        tx.customerOrderConfirmation.findMany({ where: { organizationId, projectId, status: { in: ['CONFIRMED', 'INVOICED'] },
          OR: [{ confirmedAt: null }, { confirmedAt: { lte: now } }] },
          select: { quoteId: true, customerId: true, confirmedAt: true, snapshot: true, snapshotHash: true }, take: 1001 }),
      ]);
      if (orders.length > 1000) throw new Error('project_order_figures_limit');
      const revenue = presentEvidence(evidencePresentationRows(invoices), query, organizationId, now);
      return { schemaVersion: 1, organizationId, projectId, currency: 'EUR', asOfDate: today, generatedAt: now.toISOString(),
        billedNet: revenue.totalAmount, billedEvidenceCount: revenue.totalCount, foreignInvoiceCount, orders: projectOrderFigures(orders) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    if (!data) return res.status(404).json({ error: 'project_not_found' });
    return res.json({ data });
  } catch {
    return res.status(503).json({ error: 'project_financial_overview_unavailable' });
  }
});

const accountingCorrectionSelect = {
  taxAmount: true, grossAmount: true, approval: { select: { number: true, validation: true } },
} as const;
const outgoingAccountingSelect = {
  id: true, projectId: true, taxAmount: true, totalAmount: true, taxTreatment: true,
  release: { select: { pdfSha256: true } },
  cancellationBooking: { select: accountingCorrectionSelect },
  partialCancellationBooking: { select: accountingCorrectionSelect },
  finalTransfer: { select: { taxAmount: true, grossAmount: true } },
} satisfies Prisma.InvoiceSelect;
const dayText = (date: Date) => date.toISOString().slice(0, 10);
const noFile = { evidence: 'Dateinachweis fehlt', filename: '', sha256: '' } as const;
type FileEvidence = Pick<InvoiceAccountingDetail, 'evidence' | 'filename' | 'sha256'>;
function correctionFile(validation: Prisma.JsonValue, evidence: 'Storno-XML' | 'Teilstorno-XML', filename: string): FileEvidence {
  if (!validation || typeof validation !== 'object' || Array.isArray(validation) || validation.accepted !== true
    || validation.errors !== 0 || !invoiceEvidenceHash(validation.documentSha256)) return noFile;
  return { evidence, filename, sha256: validation.documentSha256 };
}
function accountingAmounts(net: string, tax: Prisma.Decimal, gross: Prisma.Decimal) {
  const vat = reportAmount(tax), total = reportAmount(gross);
  return vat.add(net).eq(total) ? { taxAmount: vat.toFixed(2), grossAmount: total.toFixed(2) } : { taxAmount: '', grossAmount: '' };
}
function outgoingAccounting(row: DocumentEvidenceRecord, entry: Prisma.InvoiceGetPayload<{ select: typeof outgoingAccountingSelect }>,
  net: string, projectNumbers: string): InvoiceAccountingDetail {
  const common = { projectNumbers, taxTreatment: entry.taxTreatment };
  if (row.status === 'ADVANCE_TRANSFERRED' && entry.finalTransfer) {
    return { ...common, dueDate: '', ...accountingAmounts(net, entry.finalTransfer.taxAmount.negated(), entry.finalTransfer.grossAmount.negated()),
      evidence: 'Interne Anzahlungsverrechnung', filename: '', sha256: '' };
  }
  const partial = row.status === 'PARTIAL_CANCELLATION_BOOKED';
  const isCorrection = partial || row.status === 'CANCELLATION_BOOKED';
  if (isCorrection) {
    const booking = partial ? entry.partialCancellationBooking : entry.cancellationBooking;
    if (!booking) throw new Error('invoice_handover_source_invalid');
    const evidence = correctionFile(booking.approval.validation, partial ? 'Teilstorno-XML' : 'Storno-XML',
      `${partial ? 'Teilstorno' : 'Stornobeleg'}-${booking.approval.number}.xml`);
    return { ...common, dueDate: '', ...accountingAmounts(net, booking.taxAmount, booking.grossAmount), ...evidence };
  }
  if (row.status === 'ADVANCE_TRANSFERRED') throw new Error('invoice_handover_source_invalid');
  const file: FileEvidence = invoiceEvidenceHash(entry.release?.pdfSha256)
    ? { evidence: 'Freigegebenes PDF', filename: releasedInvoiceFilename(row.number, 'pdf'), sha256: entry.release.pdfSha256 } : noFile;
  return { ...common, dueDate: dayText(row.dueDate), ...accountingAmounts(net, entry.taxAmount, entry.totalAmount), ...file };
}

async function readInvoiceExportRows(tx: Prisma.TransactionClient, organizationId: string, query: DocumentEvidenceQuery): Promise<InvoiceExportRow[]> {
      const outgoing = await loadDocumentEvidence(tx, organizationId, query, documentExportLimit);
      const incoming = await loadDocumentEvidence(tx, organizationId, { ...query, kind: 'costs' }, documentExportLimit);
      if (outgoing.length + incoming.length > documentExportLimit) throw new Error('management_report_limit');
      const outgoingIds = [...new Set(outgoing.map(row => row.sourceInvoiceId!))];
      const [invoices, supplierInvoices] = await Promise.all([
        tx.invoice.findMany({ where: { organizationId, id: { in: outgoingIds } }, select: outgoingAccountingSelect }),
        tx.supplierInvoice.findMany({ where: { organizationId, id: { in: incoming.map(row => row.id) } }, select: {
          id: true, directProjectId: true, purchaseOrder: { select: { projectId: true } },
          taxTreatment: true, taxConfirmedAt: true, taxConfirmedBy: true, taxEvidence: true, taxRate: true,
          originalDocument: { select: { fileName: true, sha256: true } },
          lines: { select: { purchaseOrderLine: { select: { purchaseOrder: { select: { projectId: true } } } } } },
          orderAllocations: { select: { purchaseOrder: { select: { projectId: true } } } },
          ancillaryCosts: { select: { allocations: { select: { projectId: true } } } },
        } }),
      ]);
      const outgoingRecords = new Map(invoices.map(invoice => [invoice.id, invoice]));
      const supplierRecords = new Map(supplierInvoices.map(invoice => [invoice.id, invoice]));
      const outgoingProjects = new Map(invoices.map(invoice => [invoice.id, [invoice.projectId]]));
      const incomingProjects = new Map(supplierInvoices.map(invoice => [invoice.id, [invoice.directProjectId, invoice.purchaseOrder?.projectId,
        ...invoice.lines.map(line => line.purchaseOrderLine.purchaseOrder.projectId),
        ...invoice.orderAllocations.map(order => order.purchaseOrder.projectId),
        ...invoice.ancillaryCosts.flatMap(cost => cost.allocations.map(allocation => allocation.projectId)),
      ]]));
      const projectIds = [...new Set([...outgoingProjects.values(), ...incomingProjects.values()].flat()
        .filter((id): id is string => Boolean(id)))];
      const projects = await tx.project.findMany({ where: { organizationId, id: { in: projectIds } }, select: { id: true, number: true, name: true } });
      const projectLabels = new Map(projects.map(project => [project.id, project]));
      return [
        ...outgoing.map(row => ({ row, kind: 'OUTGOING' as const, projectIds: outgoingProjects.get(row.sourceInvoiceId!) ?? [] })),
        ...incoming.map(row => ({ row, kind: 'INCOMING' as const, projectIds: incomingProjects.get(row.id) ?? [] })),
      ].map(({ row, kind, projectIds: related }) => {
        const linked = [...new Set(related)].flatMap(id => id && projectLabels.has(id) ? [projectLabels.get(id)!] : []);
        const projectNumbers = linked.map(project => project.number).sort().join(' | ');
        const netAmount = reportAmount(row.amount).toFixed(2);
        let accounting: InvoiceAccountingDetail;
        if (kind === 'INCOMING') {
          const entry = supplierRecords.get(row.id);
          if (!entry) throw new Error('invoice_handover_source_invalid');
          const original = entry.originalDocument;
          const file: FileEvidence = original?.fileName.trim() && invoiceEvidenceHash(original.sha256)
            ? { evidence: 'Lieferantenoriginal', filename: original.fileName, sha256: original.sha256 } : noFile;
          accounting = { dueDate: dayText(row.dueDate), projectNumbers, taxAmount: '', grossAmount: '',
            taxTreatment: entry.taxTreatment === 'REVERSE_CHARGE_13B' && entry.taxConfirmedAt && entry.taxConfirmedBy
              && entry.taxEvidence?.trim() && entry.taxRate.isZero() ? entry.taxTreatment : '',
            ...file };
        } else {
          const entry = outgoingRecords.get(row.sourceInvoiceId!);
          if (!entry) throw new Error('invoice_handover_source_invalid');
          accounting = outgoingAccounting(row, entry, netAmount, projectNumbers);
        }
        return { key: `${kind}:${row.id}`, kind, documentDate: dayText(row.date), number: row.number, reference: row.reference ?? '',
          partner: row.partnerName, projects: linked.map(project => `${project.number} · ${project.name}`).sort().join(' | '),
          netAmount, status: row.status, accounting };
      });
}

const documentExportColumns = ['Belegart', 'Belegdatum', 'Belegnummer', 'Referenz', 'Geschäftspartner',
  'Bauvorhaben', 'Belegwert netto EUR', 'Belegstatus'] as const;
router.get('/management-report/documents/export', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const now = new Date();
  const query = parseEvidenceQuery({ ...req.query, kind: 'billed' }, now);
  if (!query || Object.keys(req.query).some(key => key !== 'year' && key !== 'month')) return res.status(400).json({ error: 'management_document_export_query_invalid' });
  const organizationId = req.tenantId!;
  try {
    const csv = await db.$transaction(async tx => {
      const rows = await readInvoiceExportRows(tx, organizationId, query);
      return csvDocument(documentExportColumns, rows.map(row => [csvText(invoiceExportLabel(row.kind)), ...invoiceExportCells(row)].join(';')));
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    const suffix = query.month === null ? '' : '-' + String(query.month).padStart(2, '0');
    return res.type('text/csv').set('X-Content-Type-Options', 'nosniff')
      .attachment(`Rechnungsbelege-${query.year}${suffix}.csv`).send(csv);
  } catch (error) {
    if (error instanceof Error && error.message === 'management_report_limit') return res.status(409).json({ error: 'management_document_export_limit' });
    return res.status(503).json({ error: 'management_document_export_unavailable' });
  }
});
router.use(createAccountingHandoverRouter(db, { kind: 'INVOICES', readRows: readInvoiceExportRows,
  readSnapshot: readInvoiceSnapshot, render: renderInvoiceHandover, filename: invoiceHandoverFilename,
  review: reviewInvoiceHandover,
  evidence: readInvoiceHandoverEvidence,
  bundle: { build: buildInvoiceHandoverBundle, filename: invoiceHandoverBundleFilename },
  datev: { plan: planDatevInvoiceHandover, build: buildDatevInvoiceHandover, filename: datevInvoiceHandoverFilename,
    manifest: renderDatevInvoiceHandoverManifest, manifestFilename: datevInvoiceHandoverManifestFilename } }));
router.use(createAccountingHandoverRouter(db, { kind: 'BANK', readRows: readBankHandoverRows,
  readSnapshot: readBankSnapshot, render: renderBankHandover, filename: bankHandoverFilename }));
router.get('/management-report/bank-payments', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const now = new Date();
  const query = parseBankEvidenceQuery(req.query, now);
  if (!query) return res.status(400).json({ error: 'management_bank_evidence_query_invalid' });
  try {
    const data = await db.$transaction(tx => readManagementBankEvidence(tx, req.tenantId!, query, now),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    return res.json({ data });
  } catch {
    return res.status(503).json({ error: 'management_bank_evidence_unavailable' });
  }
});
router.get('/management-report/bank-payments/export', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const query = parseBankEvidenceQuery(req.query, new Date());
  if (!query || req.query.page !== undefined) return res.status(400).json({ error: 'management_bank_evidence_query_invalid' });
  try {
    const csv = await db.$transaction(tx => readManagementBankExport(tx, req.tenantId!, query),
      { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    if (csv === null) return res.status(422).json({ error: 'management_bank_export_limit' });
    return res.type('text/csv')
      .set('X-Content-Type-Options', 'nosniff')
      .attachment(`Zahlungsnachweise-${query.kind}-${query.from}-bis-${query.through}.csv`)
      .send(csv);
  } catch {
    return res.status(503).json({ error: 'management_bank_export_unavailable' });
  }
});
router.get('/management-report', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  const now = new Date();
  const currentYear = Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Berlin', year: 'numeric' }).format(now));
  const year = parseReportYear(req.query.year);
  if (year === null || year > currentYear || Object.keys(req.query).some(key => key !== 'year')) return res.status(400).json({ error: 'management_report_year_invalid' });
  const organizationId = req.tenantId!;
  const period = { gte: new Date(Date.UTC(year - 1, 0, 1)), lt: new Date(Date.UTC(year + 1, 0, 1)) };
  try {
    const report = await db.$transaction(async tx => {
      const organization = await tx.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { name: true, legalName: true } });
      const invoiceWhere: Prisma.InvoiceWhereInput = { organizationId, OR: [{ issueDate: period }, { status: { in: ['SENT', 'OVERDUE'] } },{cancellationBooking:{is:{bookingDate:period}}},{cancellationBooking:{is:{refundDueAmount:{gt:0}}}},{partialCancellationBooking:{is:{bookingDate:period}}},{finalTransfer:{is:{finalInvoice:{status:{in:['SENT','OVERDUE','PAID']},issueDate:period}}}}] };
      await checkPaymentReportLimit(tx, organizationId, invoiceWhere);
      const [invoices, supplierInvoices, orders, bankPayments] = await Promise.all([
        tx.invoice.findMany({ where: invoiceWhere, select: { finalTransfer:{select:advanceTransferSelect},issueDate: true, dueDate: true, status: true, currency: true, subtotalAmount: true, totalAmount: true, payments: { take: paymentLimit + 1 },cancellationBooking:{select:{...refundBookingSelect,netAmount:true,grossAmount:true}},partialCancellationBooking:{select:{...partialBookingSelect,netAmount:true}} }, take: limit + 1 }),
        tx.supplierInvoice.findMany({ where: { organizationId, OR: [{ invoiceDate: period }, { status: 'APPROVED' }] }, select: { invoiceDate: true, dueDate: true, status: true, currency: true, netAmount: true }, take: limit + 1 }),
        tx.purchaseOrder.findMany({ where: { organizationId, orderDate: period, status: { in: ['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'] } }, select: { orderDate: true, status: true, currency: true, totalAmount: true }, take: limit + 1 }),
        readManagementBankPayments(tx, organizationId, year, now),
      ]);
      if ([invoices, supplierInvoices, orders].some(items => items.length > limit)) throw new Error('management_report_limit');
      return { ...buildManagementReport({ organizationId, organizationName: organization.legalName || organization.name, year, now, invoices, supplierInvoices, orders }), bankPayments };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 30000 });
    return res.json({ data: report });
  } catch {
    // Never send partial figures or a successful zero report when a source could not be read.
    return res.status(503).json({ error: 'management_report_unavailable' });
  }
});
export default router;
