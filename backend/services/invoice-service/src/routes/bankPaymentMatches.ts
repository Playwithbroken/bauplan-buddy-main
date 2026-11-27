import { Router, type Response } from 'express';
import { getPrismaClient, Prisma } from '@bauplan/database';
import { requireInvoiceRole, type OrganizationRequest } from '../middleware/organization';
import { BankStatementError,sha256 } from '../domain/bankStatement';
import { bankCandidateLimit, bankDateDistance, bankDateReviewDays, bankDayMs, bankMatchEventLimit, bankMatchIdValid, bankMatchRequestHash, bankReceiptDateMatchEnabled, inspectBankMatches, parseBankMatchInput } from '../domain/bankPaymentMatching';
import {bankRefundMatchEnabled,parseBankRefundMatchInput,bankRefundMatchRequestHash} from '../domain/bankPaymentMatching';
import {refundBookingSelect,refundPilotEnabled, berlinToday, invoicePaymentBalance, PaymentError, presentPayments, paymentLimit, receiptInvoiceInclude } from '../domain/invoicePayments';
import {bankRefundAllocationReviewEnabled,parseBankRefundAllocationReview,reviewBankRefundAllocation,bankRefundCreationEnabled,parseBankRefundCreationInput,bankRefundCreationRequestHash,bankRefundCreationEligibility, bankReceiptEligibility, bankReceiptRequestHash, parseBankReceiptInput } from '../domain/bankReceiptCreation';
import { verifiedBankEntry } from './bankStatements';
import {bankRefundAllocationBookingEnabled,parseBankRefundAllocationBooking,bankRefundAllocationRequestHash,reviewNearDateReceipts} from '../domain/bankReceiptCreation';
import {bankReceiptAllocationBookingEnabled,bankReceiptAllocationRequestHash,bankReceiptAllocationReviewEnabled,bankReceiptPartialBookingEnabled,parseBankReceiptAllocationBooking,parseBankReceiptAllocationDraft,parseBankReceiptAllocationReview,reviewBankReceiptAllocation} from '../domain/bankReceiptCreation';
import { bankPurposeReferences, bankRecipientMatches, parseSupplierBankReviewQuery, supplierBankReviewLimit } from '../domain/supplierBankReview';
import { parseSupplierPayment, parseSupplierPaymentReversal, presentSupplierPayment, procurementPaymentEnabled, supplierPaymentHistoryLimit, supplierPaymentInclude, supplierPaymentOrder } from '../domain/supplierBankPayment';
import { verifiedOriginal } from '../domain/managementDocument';
import { parseSupplierAllocationBooking, parseSupplierAllocationReview, presentSupplierAllocation, reviewSupplierAllocation, supplierAllocationInclude } from '../domain/supplierBankAllocation';
const router: Router = Router(); const db = getPrismaClient(); const prefix = '/bank-statement-entries/:entryId/payment-matches';
const failure = (error: unknown, res: Response) => {
  if (error instanceof BankStatementError || error instanceof PaymentError) return res.status(error.status).json({ error: error.code });
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) return res.status(409).json({ error: 'bank_match_conflict' });
  console.warn('bank_match_unavailable', { category: error instanceof Prisma.PrismaClientKnownRequestError ? error.code : error instanceof Error ? error.name : 'unknown' });
  return res.status(503).json({ error: 'bank_match_unavailable' });
};
async function verifiedEntry(tx: Prisma.TransactionClient, organizationId: string, entryId: string) {
  const { entry, parsed, source } = await verifiedBankEntry(tx, organizationId, entryId);
  if (parsed.camtBatch) throw new BankStatementError('bank_camt_batch_review_only', 409);
  return { ...entry, sourceFileName: source.fileName, sourceSha256: source.sourceSha256 };
}

async function readReceiptAllocations(tx: Prisma.TransactionClient, entry: Awaited<ReturnType<typeof verifiedEntry>>) {
  const groups = await tx.bankReceiptAllocation.findMany({ where: { organizationId: entry.organizationId, entryId: entry.id },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: 101,
    include: { payments: { orderBy: { invoiceId: 'asc' }, take: 21, include: { invoice: { select: { number: true, customerId: true, customer: { select: { legalName: true } } } } } } } });
  const books = groups.filter(group => group.kind === 'BOOK');
  if (groups.length > 100 || books.length > 50) throw new BankStatementError('bank_match_history_invalid', 503);
  for (const group of groups) {
    const original = group.reversalOfId ? books.find(book => book.id === group.reversalOfId) : undefined;
    const total = group.payments.reduce((sum, payment) => sum.plus(payment.amount), new Prisma.Decimal(0));
    if (entry.currency !== 'EUR' || !entry.amount.gt(0) || !total.gt(0) || total.gt(entry.amount) || group.sourceSha256 !== entry.sourceSha256
      || !group.payments.length || (group.payments.length === 1 && total.eq(entry.amount)) || group.payments.length > 20 || new Set(group.payments.map(row => row.invoiceId)).size !== group.payments.length
      || (group.kind === 'BOOK' ? group.reversalOfId !== null : group.kind !== 'REVERSAL' || !original || original.reviewFingerprint !== group.reviewFingerprint || original.payments.length !== group.payments.length)
      || group.payments.some(row => row.method !== 'BANK_TRANSFER' || row.paymentDate.getTime() !== entry.bookingDate.getTime()
        || row.reference !== 'Bankimport ' + entry.bookingId || row.recordedBy !== group.recordedBy || row.requestHash !== group.requestHash || row.note !== group.reason
        || (original ? row.kind !== 'REVERSAL' || !original.payments.some(book => row.reversalOfId === book.id && row.invoiceId === book.invoiceId && row.amount.eq(book.amount))
          : row.kind !== 'RECEIPT' || row.reversalOfId !== null))) throw new BankStatementError('bank_match_history_invalid', 503);
  }
  return books.map(group => {
    const reversal = groups.find(row => row.reversalOfId === group.id);
    return { id: group.id, fingerprint: group.reviewFingerprint, sourceSha256: group.sourceSha256, reason: group.reason, recordedBy: group.recordedBy,
      createdAt: group.createdAt.toISOString(), totalAmount: group.payments.reduce((sum, row) => sum.plus(row.amount), new Prisma.Decimal(0)).toFixed(2), reversed: Boolean(reversal),
      reversal: reversal ? { id: reversal.id, reason: reversal.reason, recordedBy: reversal.recordedBy, createdAt: reversal.createdAt.toISOString() } : null,
      rows: group.payments.map(payment => ({ invoiceId: payment.invoiceId, invoiceNumber: payment.invoice.number, customerId: payment.invoice.customerId, customerName: payment.invoice.customer.legalName,
        paymentId: payment.id, amount: payment.amount.toFixed(2) })) };
  });
}

async function readMatches(tx: Prisma.TransactionClient, organizationId: string, entryId: string, invoiceNumber?: string) {
  const entry = await verifiedEntry(tx, organizationId, entryId);
  const bookingDate = entry.bookingDate.toISOString().slice(0, 10);
  const nearDateEnabled = bankReceiptDateMatchEnabled();
  const events = await tx.bankPaymentMatchEvent.findMany({ where: { organizationId, entryId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: bankMatchEventLimit + 1,
    include: { payment: { select: { kind: true, method: true, amount: true, paymentDate: true, reference: true, sourceBankEntryId: true, reversals: { select: { id: true }, take: 1 } } } } });
  const ledger = inspectBankMatches(events);
  for (const event of events) {
    const receipt = event.payment;
    const days = Math.abs(receipt.paymentDate.getTime() - entry.bookingDate.getTime()) / bankDayMs;
    const dateValid = days === 0 ? event.reviewedPaymentDate === null : days <= bankDateReviewDays && !receipt.sourceBankEntryId && event.reviewedPaymentDate?.getTime() === receipt.paymentDate.getTime();
    if (receipt.kind !== 'RECEIPT' || receipt.method !== 'BANK_TRANSFER' || !receipt.amount.eq(entry.amount) || !dateValid || receipt.reference !== event.paymentReference
      || (ledger.active?.id === event.id && receipt.reversals.length)) throw new BankStatementError('bank_match_history_invalid', 503);
  }
  const receiptAllocations = await readReceiptAllocations(tx, entry);
  const activeGroups = receiptAllocations.filter(group => !group.reversed);
  const activeRows = activeGroups.flatMap(group => group.rows);
  const remaining = entry.amount.minus(activeGroups.reduce((sum, group) => sum.plus(group.totalAmount), new Prisma.Decimal(0)));
  if (activeGroups.length && (ledger.active || remaining.lt(0) || new Set(activeRows.map(row => row.invoiceId)).size !== activeRows.length
    || new Set(activeRows.map(row => row.customerId)).size !== 1)) throw new BankStatementError('bank_match_history_invalid', 503);
  const activeReceiptAllocationId = activeGroups[0]?.id ?? null;
  const canLink = entry.currency === 'EUR' && entry.amount.gt(0) && !ledger.active && !activeReceiptAllocationId && ledger.canAdd;
  const origins = await tx.invoicePayment.findMany({ where: { organizationId, sourceBankEntryId: entryId, reversals: { none: {} } }, select: { id: true }, take: 2 });
  if (origins.length > 1 || activeReceiptAllocationId && origins.length || (ledger.active && origins.length && ledger.active.paymentId !== origins[0].id)) throw new BankStatementError('bank_match_history_invalid', 503);
  const originReceiptId = origins[0]?.id ?? null;
  const candidateWhere: Prisma.InvoicePaymentWhereInput = { organizationId, kind: 'RECEIPT', method: 'BANK_TRANSFER', amount: entry.amount, allocationId: null, camtDetailLinkId: null,
    OR: [{ sourceBankEntryId: null }, { sourceBankEntryId: entryId }], ...(originReceiptId ? { id: originReceiptId } : {}),
    reversals: { none: {} }, bankMatches: { none: { kind: 'LINK', reversals: { none: {} } } },
    invoice: { organizationId, project: { organizationId }, currency: 'EUR', totalAmount: { gt: 0 }, status: { in: ['SENT', 'OVERDUE', 'PAID'] }, ...(invoiceNumber ? { number: invoiceNumber } : {}) } };
  const readCandidates = (where: Prisma.InvoicePaymentWhereInput, take: number) => tx.invoicePayment.findMany({ where: { ...candidateWhere, ...where },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take, include: { invoice: { select: { id: true, number: true, customer: { select: { legalName: true } } } } } });
  const candidates = canLink ? await readCandidates({ paymentDate: entry.bookingDate }, bankCandidateLimit + 1) : [];
  if (canLink && nearDateEnabled && invoiceNumber && !originReceiptId && candidates.length <= bankCandidateLimit) {
    const window = bankDateReviewDays * bankDayMs;
    const date = entry.bookingDate.getTime();
    candidates.push(...await readCandidates({ sourceBankEntryId: null, paymentDate: { not: entry.bookingDate, gte: new Date(date - window), lte: new Date(date + window) } }, bankCandidateLimit + 1 - candidates.length));
  }
  const canCreateReceipt = canLink && !originReceiptId;
  const receiptRemainingAmount = entry.amount.gt(0) && !ledger.active && !originReceiptId ? remaining.toFixed(2) : undefined;
  const canContinuePartial = Boolean(activeReceiptAllocationId && remaining.gt(0) && ledger.canAdd && bankReceiptPartialBookingEnabled());
  return { schemaVersion: 1, organizationId, nearDateEnabled, receiptAllocations, activeReceiptAllocationId, receiptRemainingAmount,
    canReviewReceiptAllocation: (canCreateReceipt || canContinuePartial) && receiptAllocations.length < 50 && bankReceiptAllocationReviewEnabled(),
    entry: { id: entry.id, accountIban: entry.accountIban, bookingId: entry.bookingId, bookingDate, name: entry.name, purpose: entry.purpose, amount: entry.amount.toFixed(2), currency: entry.currency,
      sourceImportId: entry.firstImportId, sourceFileName: entry.sourceFileName, sourceSha256: entry.sourceSha256 },
    canLink, canCreateReceipt, originReceiptId, activeMatchId: ledger.active?.id ?? null, linkLimitReached: !ledger.canAdd,
    events: events.map(row => ({ id: row.id, kind: row.kind, invoiceId: row.invoiceId, paymentId: row.paymentId, invoiceNumber: row.invoiceNumber, customerName: row.customerName, paymentReference: row.paymentReference,
      reason: row.reason, reversalOfId: row.reversalOfId, recordedBy: row.recordedBy, createdAt: row.createdAt.toISOString(),
      ...(row.reviewedPaymentDate ? { reviewedPaymentDate: row.reviewedPaymentDate.toISOString().slice(0, 10) } : {}) })),
    candidatesTruncated: candidates.length > bankCandidateLimit,
    candidates: candidates.slice(0, bankCandidateLimit).map(row => ({ invoiceId: row.invoiceId, paymentId: row.id, invoiceNumber: row.invoice.number, customerName: row.invoice.customer.legalName, paymentReference: row.reference, paymentDate: row.paymentDate.toISOString().slice(0, 10), amount: row.amount.toFixed(2) })),
  };
}
router.get(prefix, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const filter = req.query.invoiceNumber;
    if (!bankMatchIdValid(req.params.entryId) || Object.keys(req.query).some(key => key !== 'invoiceNumber') || (filter !== undefined && (typeof filter !== 'string' || !filter.trim() || filter.length > 128 || /[\x00-\x1f\x7f]/.test(filter)))) throw new BankStatementError('bank_match_input_invalid');
    const data = await db.$transaction(tx => readMatches(tx, req.tenantId!, req.params.entryId, typeof filter === 'string' ? filter.trim() : undefined), { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15000 });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});
const write = (unlink: boolean) => async (req: OrganizationRequest, res: Response) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (!bankMatchIdValid(req.params.entryId) || (unlink && !bankMatchIdValid(req.params.matchId)) || Object.keys(req.query).length) throw new BankStatementError('bank_match_input_invalid');
    const input = parseBankMatchInput(req.body, unlink); const organizationId = req.tenantId!; const entryId = req.params.entryId;
    const requestHash = bankMatchRequestHash(entryId, unlink ? req.params.matchId : null, input);
    const result = await db.$transaction(async tx => {
      const original = unlink ? await tx.bankPaymentMatchEvent.findFirst({ where: { organizationId, entryId, id: req.params.matchId, kind: 'LINK' } }) : null;
      if (unlink && !original) throw new BankStatementError('bank_match_not_found', 404);
      const invoiceId = original?.invoiceId ?? input.invoiceId!; const paymentId = original?.paymentId ?? input.paymentId!;
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "organizationId" = ${organizationId} AND "id" = ${invoiceId} FOR UPDATE`);
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId" = ${organizationId} AND "id" = ${entryId} FOR UPDATE`);
      const data = await readMatches(tx, organizationId, entryId);
      const replay = await tx.bankPaymentMatchEvent.findUnique({ where: { organizationId_idempotencyKey: { organizationId, idempotencyKey: input.idempotencyKey } } });
      if (replay) {
        if (replay.entryId !== entryId || replay.requestHash !== requestHash) throw new BankStatementError('bank_match_idempotency_conflict', 409);
        return { data, replayed: true };
      }
      if (data.events.length >= bankMatchEventLimit) throw new BankStatementError('bank_match_limit', 409);
      let values: { kind: string; invoiceNumber: string; customerName: string; paymentReference: string; reversalOfId: string | null; reviewedPaymentDate: Date | null };
      if (unlink && original) {
        if (data.activeMatchId !== original.id) throw new BankStatementError('bank_match_already_unlinked', 409);
        values = { kind: 'UNLINK', invoiceNumber: original.invoiceNumber, customerName: original.customerName, paymentReference: original.paymentReference, reversalOfId: original.id, reviewedPaymentDate: original.reviewedPaymentDate };
      } else {
        if (!data.canLink) throw new BankStatementError('bank_match_not_linkable', 409);
        const invoice = await tx.invoice.findFirst({ where: { organizationId, id: invoiceId, project: { organizationId } }, include: receiptInvoiceInclude });
        if (!invoice) throw new BankStatementError('invoice_not_found', 404);
        const summary = presentPayments(invoice); const payment = summary.entries.find(row => row.id === paymentId);
        if (!payment || payment.kind !== 'RECEIPT' || payment.reversed || payment.method !== 'BANK_TRANSFER' || invoice.currency !== 'EUR' || !['SENT', 'OVERDUE', 'PAID'].includes(invoice.status) || payment.amount !== data.entry.amount) throw new BankStatementError('bank_match_receipt_mismatch', 409);
        const storedPayment = invoice.payments.find(row => row.id === paymentId);
        if (storedPayment?.camtDetailLinkId) throw new BankStatementError('bank_camt_receipt_already_recorded', 409);
        const sourceId = storedPayment?.sourceBankEntryId;
        if (storedPayment?.allocationId) throw new BankStatementError('bank_receipt_allocation_occupied', 409);
        const days = bankDateDistance(payment.paymentDate, data.entry.bookingDate);
        if (days === 0 ? input.reviewedPaymentDate !== undefined : !data.nearDateEnabled || days > bankDateReviewDays || input.reviewedPaymentDate !== payment.paymentDate || sourceId) throw new BankStatementError('bank_match_receipt_mismatch', 409);
        if ((sourceId && sourceId !== entryId) || (data.originReceiptId && data.originReceiptId !== paymentId)) throw new BankStatementError('bank_match_receipt_origin_mismatch', 409);
        const already = await tx.bankPaymentMatchEvent.findFirst({ where: { organizationId, paymentId, kind: 'LINK', reversals: { none: {} } }, select: { id: true } });
        if (already) throw new BankStatementError('bank_match_payment_already_linked', 409);
        values = { kind: 'LINK', invoiceNumber: invoice.number, customerName: invoice.customer.legalName, paymentReference: payment.reference, reversalOfId: null,
          reviewedPaymentDate: input.reviewedPaymentDate ? new Date(input.reviewedPaymentDate + 'T00:00:00Z') : null };
      }
      const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId!, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
      if (!actor) throw new BankStatementError('bank_match_actor_unavailable', 403);
      await tx.bankPaymentMatchEvent.create({ data: { organizationId, entryId, invoiceId, paymentId, ...values, reason: input.reason, idempotencyKey: input.idempotencyKey, requestHash, recordedBy: actor.id } });
      if (!unlink) await tx.bankReceiptAllocationDraft.deleteMany({ where: { organizationId, entryId } });
      return { data: await readMatches(tx, organizationId, entryId), replayed: false };
    }, { timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json(result);
  } catch (error) { return failure(error, res); }
};
router.post(prefix, requireInvoiceRole('ADMIN', 'MANAGER'), write(false));
router.post(prefix + '/:matchId/reversals', requireInvoiceRole('ADMIN', 'MANAGER'), write(true));

const activeBankActor = (tx: Prisma.TransactionClient, req: OrganizationRequest) => tx.user.findFirst({ where: { organizationId: req.tenantId!, supabaseId: req.actorId!, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });

async function lockReceiptAllocationScope(tx: Prisma.TransactionClient, organizationId: string, entryId: string, requested: Prisma.InvoiceWhereInput, expectedCount: number) {
  const targets = await tx.invoice.findMany({ where: { organizationId, project: { organizationId }, ...requested }, select: { id: true }, take: 21 });
  const ids = targets.map(row => row.id);
  if (!ids.length || ids.length !== expectedCount) throw new BankStatementError('invoice_not_found', 404);
  const locked = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "organizationId"=${organizationId} AND "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`);
  if (locked.length !== ids.length) throw new BankStatementError('invoice_not_found', 404);
  await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId"=${organizationId} AND "id"=${entryId} FOR UPDATE`);
  return ids;
}

async function receiptAllocationReview(tx: Prisma.TransactionClient, match: Awaited<ReturnType<typeof readMatches>>, input: ReturnType<typeof parseBankReceiptAllocationReview>, lockedIds?: string[], knownDraftRevision?: number | null) {
  if (!match.canReviewReceiptAllocation) throw new BankStatementError('bank_receipt_allocation_unavailable', 409);
  if (match.entry.sourceSha256 !== input.expectedSourceSha256) throw new BankStatementError('bank_receipt_source_changed', 409);
  const organizationId = match.organizationId;
  const draftRevision = knownDraftRevision === undefined ? (await tx.bankReceiptAllocationDraft.findUnique({
    where: { organizationId_entryId: { organizationId, entryId: match.entry.id } }, select: { revision: true },
  }))?.revision ?? null : knownDraftRevision;
  const invoices = await tx.invoice.findMany({ where: { organizationId, project: { organizationId }, number: { in: input.allocations.map(row => row.invoiceNumber) },
    ...(lockedIds ? { id: { in: lockedIds } } : {}) }, include: receiptInvoiceInclude, take: 21 });
  const byNumber = new Map(invoices.map(invoice => [invoice.number, invoice]));
  if (invoices.length !== input.allocations.length || input.allocations.some(row => !byNumber.has(row.invoiceNumber))) throw new BankStatementError('invoice_not_found', 404);
  const rows = input.allocations.map(row => {
    const invoice = byNumber.get(row.invoiceNumber)!;
    return { summary: presentPayments(invoice), customerId: invoice.customerId, customerName: invoice.customer.legalName,
      issueDate: invoice.issueDate.toISOString().slice(0, 10), amount: row.amount,
      ledgerHash: sha256(JSON.stringify({ payments: invoice.payments, partialCancellation: invoice.partialCancellationBooking })) };
  });
  const review = reviewBankReceiptAllocation({ organizationId, entryId: match.entry.id, sourceSha256: match.entry.sourceSha256,
    bankHistoryHash: sha256(JSON.stringify([match.events, match.receiptAllocations, draftRevision])), bankAmount: match.entry.amount,
    bankRemainingAmount: match.receiptRemainingAmount, activeRows: match.receiptAllocations.filter(group => !group.reversed).flatMap(group => group.rows),
    paymentDate: match.entry.bookingDate, checkedAt: new Date(), rows }, bankReceiptAllocationBookingEnabled(), bankReceiptPartialBookingEnabled());
  return { review: { ...review, draftRevision }, byNumber };
}

router.post(prefix + '/allocation-review', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (!bankMatchIdValid(req.params.entryId) || Object.keys(req.query).length) throw new BankStatementError('bank_receipt_allocation_input_invalid');
    if (!bankReceiptAllocationReviewEnabled()) throw new BankStatementError('bank_receipt_allocation_review_disabled', 403);
    const input = parseBankReceiptAllocationReview(req.body);
    const organizationId = req.tenantId!, entryId = req.params.entryId;
    const data = await db.$transaction(async tx => {
      const actor = await activeBankActor(tx, req);
      if (!actor) throw new BankStatementError('bank_match_actor_unavailable', 403);
      const match = await readMatches(tx, organizationId, entryId);
      return (await receiptAllocationReview(tx, match, input)).review;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15000 });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});

type ReceiptAllocationDraft = Prisma.BankReceiptAllocationDraftGetPayload<Record<string, never>>;
function presentReceiptAllocationDraft(row: ReceiptAllocationDraft, sourceSha256: string) {
  try {
    if (row.sourceSha256 !== sourceSha256) throw new Error('source changed');
    const { allocations } = parseBankReceiptAllocationReview({ allocations: row.allocations, expectedSourceSha256: sourceSha256, confirmation: 'CHECK_BANK_RECEIPT_ALLOCATION' });
    return { organizationId: row.organizationId, entryId: row.entryId, sourceSha256, revision: row.revision, updatedAt: row.updatedAt.toISOString(), allocations };
  } catch { throw new BankStatementError('bank_receipt_allocation_draft_unavailable', 503); }
}

const allocationDraft = (save: boolean) => async (req: OrganizationRequest, res: Response) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const organizationId = req.tenantId!, entryId = req.params.entryId;
    if (!bankMatchIdValid(entryId) || Object.keys(req.query).length) throw new BankStatementError('bank_receipt_allocation_draft_invalid');
    if (!bankReceiptAllocationReviewEnabled()) throw new BankStatementError('bank_receipt_allocation_review_disabled', 403);
    const input = save ? parseBankReceiptAllocationDraft(req.body) : null;
    const data = await db.$transaction(async tx => {
      const actor = await activeBankActor(tx, req);
      if (!actor) throw new BankStatementError('bank_match_actor_unavailable', 403);
      const ids = input ? await lockReceiptAllocationScope(tx, organizationId, entryId, { number: { in: input.allocations.map(row => row.invoiceNumber) } }, input.allocations.length) : undefined;
      const match = await readMatches(tx, organizationId, entryId);
      if (!match.canReviewReceiptAllocation) throw new BankStatementError('bank_receipt_allocation_unavailable', 409);
      const where = { organizationId_entryId: { organizationId, entryId } };
      const existing = await tx.bankReceiptAllocationDraft.findUnique({ where });
      const current = existing ? presentReceiptAllocationDraft(existing, match.entry.sourceSha256) : null;
      if (!input) return current;
      if (input.expectedSourceSha256 !== match.entry.sourceSha256) throw new BankStatementError('bank_receipt_source_changed', 409);
      const nextRevision = (input.expectedRevision ?? 0) + 1;
      if (existing && current?.revision === nextRevision && existing.updatedBy === actor.id && existing.reviewFingerprint === input.expectedFingerprint
        && JSON.stringify(current.allocations) === JSON.stringify(input.allocations)) return current;
      if ((current?.revision ?? null) !== input.expectedRevision) throw new BankStatementError('bank_receipt_allocation_draft_conflict', 409);
      const { review } = await receiptAllocationReview(tx, match, input, ids, current?.revision ?? null);
      if (review.fingerprint !== input.expectedFingerprint) throw new BankStatementError('bank_receipt_allocation_stale', 409);
      if (!review.canSaveDraft) throw new BankStatementError('bank_receipt_allocation_draft_blocked', 409);
      const values = { revision: nextRevision, sourceSha256: match.entry.sourceSha256, reviewFingerprint: input.expectedFingerprint, allocations: input.allocations, updatedBy: actor.id };
      const saved = await tx.bankReceiptAllocationDraft.upsert({ where, create: { organizationId, entryId, ...values }, update: values });
      return presentReceiptAllocationDraft(saved, match.entry.sourceSha256);
    }, { isolationLevel: save ? Prisma.TransactionIsolationLevel.ReadCommitted : Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15000 });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
};
router.get(prefix + '/allocation-draft', requireInvoiceRole('ADMIN', 'MANAGER'), allocationDraft(false));
router.put(prefix + '/allocation-draft', requireInvoiceRole('ADMIN', 'MANAGER'), allocationDraft(true));

const writeReceiptAllocation = (reversal: boolean) => async (req: OrganizationRequest, res: Response) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const entryId = req.params.entryId, reversalOfId = reversal ? req.params.allocationId : null, organizationId = req.tenantId!;
    if (!bankMatchIdValid(entryId) || reversal && !bankMatchIdValid(reversalOfId) || Object.keys(req.query).length) throw new BankStatementError('bank_receipt_allocation_input_invalid');
    const input = parseBankReceiptAllocationBooking(req.body, reversal);
    const requestHash = bankReceiptAllocationRequestHash(entryId, reversalOfId, input);
    const result = await db.$transaction(async tx => {
      const actor = await activeBankActor(tx, req);
      if (!actor) throw new BankStatementError('bank_match_actor_unavailable', 403);
      const original = reversalOfId ? await tx.bankReceiptAllocation.findFirst({ where: { organizationId, entryId, id: reversalOfId, kind: 'BOOK' }, include: { payments: { take: 21 } } }) : null;
      if (reversal && !original) throw new BankStatementError('bank_receipt_allocation_not_found', 404);
      const requested = original ? { id: { in: original.payments.map(payment => payment.invoiceId) } } : { number: { in: input.allocations.map(row => row.invoiceNumber) } };
      const count = original ? original.payments.length : input.allocations.length;
      if (count < 1 || count > 20) throw new BankStatementError('bank_match_history_invalid', 503);
      const ids = await lockReceiptAllocationScope(tx, organizationId, entryId, requested, count);
      const match = await readMatches(tx, organizationId, entryId);
      const replay = await tx.bankReceiptAllocation.findUnique({ where: { organizationId_idempotencyKey: { organizationId, idempotencyKey: input.idempotencyKey } } });
      if (replay) {
        if (replay.entryId !== entryId || replay.reversalOfId !== reversalOfId || replay.requestHash !== requestHash) throw new BankStatementError('bank_receipt_allocation_idempotency_conflict', 409);
        return { data: match, allocationId: replay.id, replayed: true };
      }
      const rows: { invoice: Prisma.InvoiceGetPayload<{ include: typeof receiptInvoiceInclude }>; amount: string; reversalOfId: string | null }[] = [];
      if (original) {
        if (!match.receiptAllocations.some(group => group.id === original.id && !group.reversed)) throw new BankStatementError('bank_receipt_allocation_already_reversed', 409);
        if (input.expectedFingerprint !== original.reviewFingerprint) throw new BankStatementError('bank_receipt_allocation_stale', 409);
        const invoices = await tx.invoice.findMany({ where: { organizationId, id: { in: ids }, project: { organizationId } }, include: receiptInvoiceInclude });
        for (const payment of original.payments) {
          const invoice = invoices.find(row => row.id === payment.invoiceId);
          if (!invoice || invoice.cancellationBooking || !['SENT', 'OVERDUE', 'PAID'].includes(invoice.status)) throw new BankStatementError('bank_receipt_allocation_invoice_locked', 409);
          rows.push({ invoice, amount: payment.amount.toFixed(2), reversalOfId: payment.id });
        }
      } else {
        if (!bankReceiptAllocationBookingEnabled() || input.partial && !bankReceiptPartialBookingEnabled()) throw new BankStatementError('bank_receipt_allocation_booking_disabled', 403);
        const { review, byNumber } = await receiptAllocationReview(tx, match, input, ids);
        if (review.fingerprint !== input.expectedFingerprint) throw new BankStatementError('bank_receipt_allocation_stale', 409);
        if (review.bookingMode !== (input.partial ? 'PARTIAL' : 'FULL')) throw new BankStatementError('bank_receipt_allocation_not_ready', 409);
        for (const row of input.allocations) rows.push({ invoice: byNumber.get(row.invoiceNumber)!, amount: row.amount, reversalOfId: null });
      }
      const allocation = await tx.bankReceiptAllocation.create({ data: { organizationId, entryId, kind: reversal ? 'REVERSAL' : 'BOOK', reversalOfId,
        sourceSha256: match.entry.sourceSha256, reviewFingerprint: input.expectedFingerprint, reason: input.reason, idempotencyKey: input.idempotencyKey, requestHash, recordedBy: actor.id } });
      const today = berlinToday();
      for (const { invoice, amount, reversalOfId: originalPaymentId } of rows) {
        const payment = await tx.invoicePayment.create({ data: { organizationId, allocationId: allocation.id, invoiceId: invoice.id, kind: reversal ? 'REVERSAL' : 'RECEIPT', amount,
          paymentDate: new Date(match.entry.bookingDate + 'T00:00:00Z'), method: 'BANK_TRANSFER', reference: 'Bankimport ' + match.entry.bookingId,
          note: input.reason, reversalOfId: originalPaymentId, recordedBy: actor.id, idempotencyKey: sha256(allocation.id + ':' + invoice.id), requestHash } });
        const { balance } = invoicePaymentBalance(invoice, [...invoice.payments, payment]);
        const status = balance.eq(0) ? 'PAID' : invoice.dueDate.toISOString().slice(0, 10) < today ? 'OVERDUE' : 'SENT';
        await tx.invoice.update({ where: { id: invoice.id }, data: { status } });
      }
      await tx.$executeRaw(Prisma.sql`SET CONSTRAINTS ALL IMMEDIATE`);
      if (!reversal) await tx.bankReceiptAllocationDraft.deleteMany({ where: { organizationId, entryId } });
      return { data: await readMatches(tx, organizationId, entryId), allocationId: allocation.id, replayed: false };
    }, { timeout: 20000 });
    return res.status(result.replayed ? 200 : 201).json(result);
  } catch (error) { return failure(error, res); }
};
router.post(prefix + '/allocations', requireInvoiceRole('ADMIN', 'MANAGER'), writeReceiptAllocation(false));
router.post(prefix + '/allocations/:allocationId/reversals', requireInvoiceRole('ADMIN', 'MANAGER'), writeReceiptAllocation(true));

router.get(prefix + '/receipt-target', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const number = req.query.invoiceNumber;
    if (!bankMatchIdValid(req.params.entryId) || Object.keys(req.query).some(key => key !== 'invoiceNumber') || typeof number !== 'string' || !number.trim() || number.length > 128 || /[\x00-\x1f\x7f]/.test(number)) throw new BankStatementError('bank_receipt_input_invalid');
    const data = await db.$transaction(async tx => {
      const match = await readMatches(tx, req.tenantId!, req.params.entryId);
      if (!match.canCreateReceipt) throw new BankStatementError('bank_receipt_bank_unavailable', 409);
      const invoice = await tx.invoice.findFirst({ where: { organizationId: req.tenantId!, number: number.trim(), project: { organizationId: req.tenantId! } }, include: receiptInvoiceInclude });
      if (!invoice) throw new BankStatementError('invoice_not_found', 404);
      const summary = presentPayments(invoice);
      const eligibility = bankReceiptEligibility(summary, invoice.issueDate.toISOString().slice(0, 10), match.entry, match.canCreateReceipt);
      return { schemaVersion: 1, organizationId: req.tenantId!, entryId: req.params.entryId, sourceSha256: match.entry.sourceSha256, bankAmount: match.entry.amount, paymentDate: match.entry.bookingDate,
        invoiceId: invoice.id, invoiceNumber: invoice.number, customerName: invoice.customer.legalName, currency: invoice.currency, grossAmount: summary.grossAmount, balanceAmount: summary.balanceAmount,
        ...eligibility, nearDateReview: eligibility.canRecord ? reviewNearDateReceipts(summary, match.entry) : null };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15000 });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});
router.post(prefix + '/receipts', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    if (!bankMatchIdValid(req.params.entryId) || Object.keys(req.query).length) throw new BankStatementError('bank_receipt_input_invalid');
    const input = parseBankReceiptInput(req.body); const organizationId = req.tenantId!; const entryId = req.params.entryId; const requestHash = bankReceiptRequestHash(entryId, input);
    const result = await db.$transaction(async tx => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "organizationId" = ${organizationId} AND "id" = ${input.invoiceId} FOR UPDATE`);
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId" = ${organizationId} AND "id" = ${entryId} FOR UPDATE`);
      const match = await readMatches(tx, organizationId, entryId);
      if (input.expectedSourceSha256 !== match.entry.sourceSha256) throw new BankStatementError('bank_receipt_source_changed', 409);
      const invoice = await tx.invoice.findFirst({ where: { organizationId, id: input.invoiceId, project: { organizationId } }, include: receiptInvoiceInclude });
      if (!invoice) throw new BankStatementError('invoice_not_found', 404);
      const key = { organizationId_idempotencyKey: { organizationId, idempotencyKey: input.idempotencyKey } };
      const recorded = await tx.invoicePayment.findUnique({ where: key }); const linked = await tx.bankPaymentMatchEvent.findUnique({ where: key });
      if (recorded || linked) {
        if (recorded?.requestHash !== requestHash || linked?.requestHash !== requestHash || recorded.invoiceId !== input.invoiceId || recorded.sourceBankEntryId !== entryId || linked.entryId !== entryId || linked.paymentId !== recorded.id || linked.kind !== 'LINK') throw new BankStatementError('bank_receipt_idempotency_conflict', 409);
        return { data: match, payment: presentPayments(invoice), entryId: recorded.id, replayed: true };
      }
      const summary = presentPayments(invoice);
      const eligibility = bankReceiptEligibility(summary, invoice.issueDate.toISOString().slice(0, 10), match.entry, match.canCreateReceipt);
      if (!eligibility.canRecord) throw new BankStatementError('bank_receipt_' + eligibility.blockedReason, 409);
      if (summary.balanceAmount !== input.expectedBalanceAmount) throw new BankStatementError('bank_receipt_balance_changed', 409);
      const nearDateReview = reviewNearDateReceipts(summary, match.entry);
      if (input.reviewedNearDateFingerprint !== nearDateReview?.fingerprint) throw new BankStatementError('bank_receipt_near_date_review_changed', 409);
      const actor = await tx.user.findFirst({ where: { organizationId, supabaseId: req.actorId!, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
      if (!actor) throw new BankStatementError('bank_match_actor_unavailable', 403);
      const payment = await tx.invoicePayment.create({ data: { organizationId, invoiceId: invoice.id, kind: 'RECEIPT', sourceBankEntryId: entryId, amount: match.entry.amount, paymentDate: new Date(match.entry.bookingDate + 'T00:00:00Z'), method: 'BANK_TRANSFER', reference: 'Bankimport ' + match.entry.bookingId, note: input.reason, recordedBy: actor.id, idempotencyKey: input.idempotencyKey, requestHash } });
      const payments = [...invoice.payments, payment]; const { balance } = invoicePaymentBalance(invoice, payments);
      const status = balance.eq(0) ? 'PAID' : invoice.dueDate.toISOString().slice(0, 10) < berlinToday() ? 'OVERDUE' : 'SENT';
      await tx.invoice.update({ where: { id: invoice.id }, data: { status } });
      await tx.bankPaymentMatchEvent.create({ data: { organizationId, entryId, invoiceId: invoice.id, paymentId: payment.id, kind: 'LINK', invoiceNumber: invoice.number, customerName: invoice.customer.legalName, paymentReference: payment.reference, reason: input.reason, recordedBy: actor.id, idempotencyKey: input.idempotencyKey, requestHash } });
      await tx.bankReceiptAllocationDraft.deleteMany({ where: { organizationId, entryId } });
      // Surface deferred proof/status failures before the driver's COMMIT response.
      await tx.$executeRaw(Prisma.sql`SET CONSTRAINTS ALL IMMEDIATE`);
      return { data: await readMatches(tx, organizationId, entryId), payment: presentPayments({ ...invoice, status, payments }), entryId: payment.id, replayed: false };
    }, { timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json(result);
  } catch (error) { return failure(error, res); }
});
// The common view uses paymentId for a selected payment record; here that record
// is an InvoiceRefund. Storage and request bodies explicitly use refundId.
const refundPrefix='/bank-statement-entries/:entryId/refund-matches';
async function readRefundAllocations(tx:Prisma.TransactionClient,organizationId:string,entry:Awaited<ReturnType<typeof verifiedEntry>>){
  const groups=await tx.bankRefundAllocation.findMany({where:{organizationId,entryId:entry.id},orderBy:[{createdAt:'asc'},{id:'asc'}],take:101,include:{events:{orderBy:{invoiceId:'asc'},take:21,include:{refund:{include:{reversals:{select:{id:true},take:1}}}}},refunds:{take:21}}});
  if(groups.length>100)throw new BankStatementError('bank_match_history_invalid',503);
  for(const group of groups){
    const total=group.events.reduce((sum,event)=>sum.plus(event.refund.amount),new Prisma.Decimal(0));
    if(group.sourceSha256!==entry.sourceSha256||group.events.length<2||group.events.length>20||group.refunds.length!==group.events.length||new Set(group.events.map(row=>row.invoiceId)).size!==group.events.length||!total.eq(entry.amount.negated())||group.events.some(row=>row.entryId!==entry.id||row.recordedBy!==group.recordedBy||row.requestHash!==group.requestHash||row.refund.method!=='BANK_TRANSFER'||row.refund.paymentDate.getTime()!==entry.bookingDate.getTime()))throw new BankStatementError('bank_match_history_invalid',503);
    if(group.kind==='BOOK'){
      const reversed=groups.some(row=>row.kind==='REVERSAL'&&row.reversalOfId===group.id);
      if(group.reversalOfId||group.events.some(row=>row.kind!=='LINK'||row.refund.allocationId!==group.id||Boolean(row.refund.reversals.length)!==reversed))throw new BankStatementError('bank_match_history_invalid',503);
    }else{
      const original=groups.find(row=>row.id===group.reversalOfId&&row.kind==='BOOK');
      if(group.kind!=='REVERSAL'||!original||original.events.length!==group.events.length||group.events.some(row=>row.kind!=='UNLINK'||!original.events.some(value=>value.id===row.reversalOfId&&value.refundId===row.refundId)||!group.refunds.some(value=>value.kind==='REVERSAL'&&value.reversalOfId===row.refundId)))throw new BankStatementError('bank_match_history_invalid',503);
    }
  }
  const result=groups.filter(group=>group.kind==='BOOK').map(group=>{const reversed=groups.find(row=>row.reversalOfId===group.id);return {id:group.id,fingerprint:group.reviewFingerprint,sourceSha256:group.sourceSha256,reason:group.reason,recordedBy:group.recordedBy,createdAt:group.createdAt.toISOString(),totalAmount:entry.amount.negated().toFixed(2),reversed:Boolean(reversed),reversal:reversed?{id:reversed.id,reason:reversed.reason,recordedBy:reversed.recordedBy,createdAt:reversed.createdAt.toISOString()}:null,rows:group.events.map(row=>({invoiceId:row.invoiceId,invoiceNumber:row.invoiceNumber,customerName:row.customerName,refundId:row.refundId,amount:row.refund.amount.toFixed(2)}))};});
  if(result.filter(row=>!row.reversed).length>1)throw new BankStatementError('bank_match_history_invalid',503);
  return result;
}
async function readRefundMatches(tx:Prisma.TransactionClient,organizationId:string,entryId:string,invoiceNumber?:string){
  const entry=await verifiedEntry(tx,organizationId,entryId);
  const supplierPayment = await tx.supplierBankPayment.findFirst({ where: { organizationId, entryId, reversedAt: null }, select: { id: true } })
    || await tx.supplierBankAllocation.findFirst({ where: { organizationId, entryId, reversedAt: null }, select: { id: true } });
  const allocations=await readRefundAllocations(tx,organizationId,entry),activeAllocationId=allocations.find(row=>!row.reversed)?.id??null;
  const events=await tx.bankRefundMatchEvent.findMany({where:{organizationId,entryId,allocationId:null},orderBy:[{createdAt:'asc'},{id:'asc'}],take:bankMatchEventLimit+1,
    include:{refund:{include:{reversals:{select:{id:true},take:1}}}}});
  const normalized=events.map(row=>({...row,paymentId:row.refundId}));
  const ledger=inspectBankMatches(normalized);
  for(const event of events){
    const refund=event.refund;
    if(entry.currency!=='EUR'||!entry.amount.lt(0)||refund.kind!=='REFUND'||refund.method!=='BANK_TRANSFER'||!refund.amount.eq(entry.amount.negated())||refund.paymentDate.getTime()!==entry.bookingDate.getTime()||refund.reference!==event.paymentReference||(ledger.active?.id===event.id&&refund.reversals.length))throw new BankStatementError('bank_match_history_invalid',503);
  }
  const enabled=bankRefundMatchEnabled();
  const canLink=enabled&&entry.currency==='EUR'&&entry.amount.lt(0)&&!supplierPayment&&!ledger.active&&!activeAllocationId&&ledger.canAdd&&allocations.length<50;
  const origins=await tx.invoiceRefund.findMany({where:{organizationId,sourceBankEntryId:entryId,reversals:{none:{}}},select:{id:true},take:2});
  if(origins.length>1||(ledger.active&&origins.length&&ledger.active.paymentId!==origins[0].id)||(activeAllocationId&&(origins.length||ledger.active))||(supplierPayment&&(origins.length||ledger.active||activeAllocationId)))throw new BankStatementError('bank_match_history_invalid',503);
  const originRefundId=origins[0]?.id??null,creationEnabled=bankRefundCreationEnabled();
  const candidates=canLink?await tx.invoiceRefund.findMany({where:{organizationId,allocationId:null,kind:'REFUND',method:'BANK_TRANSFER',amount:entry.amount.negated(),paymentDate:entry.bookingDate,
    OR:[{sourceBankEntryId:null},{sourceBankEntryId:entryId}],...(originRefundId?{id:originRefundId}:{}),
    reversals:{none:{}},bankMatches:{none:{kind:'LINK',reversals:{none:{}}}},booking:{invoice:{organizationId,project:{organizationId},currency:'EUR',status:'CANCELLED',...(invoiceNumber?{number:invoiceNumber}:{})}}},
    orderBy:[{createdAt:'desc'},{id:'asc'}],take:bankCandidateLimit+1,include:{booking:{include:{invoice:{select:{id:true,number:true,customer:{select:{legalName:true}}}}}}}}):[];
  return {schemaVersion:1,organizationId,matchKind:'REFUND' as const,enabled,originRefundId,creationEnabled,canCreateRefund:creationEnabled&&canLink&&!originRefundId,allocationReviewEnabled:bankRefundAllocationReviewEnabled(),canReviewAllocation:bankRefundAllocationReviewEnabled()&&creationEnabled&&canLink&&!originRefundId,allocations,activeAllocationId, occupiedBySupplierPayment: Boolean(supplierPayment),
    entry:{id:entry.id,accountIban:entry.accountIban,bookingId:entry.bookingId,bookingDate:entry.bookingDate.toISOString().slice(0,10),name:entry.name,purpose:entry.purpose,amount:entry.amount.toFixed(2),currency:entry.currency,sourceImportId:entry.firstImportId,sourceFileName:entry.sourceFileName,sourceSha256:entry.sourceSha256},
    canLink,canCreateReceipt:false,originReceiptId:null,activeMatchId:ledger.active?.id??null,linkLimitReached:!ledger.canAdd,
    events:normalized.map(row=>({id:row.id,kind:row.kind,invoiceId:row.invoiceId,paymentId:row.paymentId,invoiceNumber:row.invoiceNumber,customerName:row.customerName,paymentReference:row.paymentReference,reason:row.reason,reversalOfId:row.reversalOfId,recordedBy:row.recordedBy,createdAt:row.createdAt.toISOString()})),
    candidatesTruncated:candidates.length>bankCandidateLimit,candidates:candidates.slice(0,bankCandidateLimit).map(row=>({invoiceId:row.invoiceId,paymentId:row.id,invoiceNumber:row.booking.invoice.number,customerName:row.booking.invoice.customer.legalName,paymentReference:row.reference,paymentDate:row.paymentDate.toISOString().slice(0,10),amount:row.amount.toFixed(2)}))};
}
router.get(refundPrefix,requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  try{
    const filter=req.query.invoiceNumber;
    if(!bankMatchIdValid(req.params.entryId)||Object.keys(req.query).some(key=>key!=='invoiceNumber')||(filter!==undefined&&(typeof filter!=='string'||!filter.trim()||filter.length>128||/[\x00-\x1f\x7f]/.test(filter))))throw new BankStatementError('bank_match_input_invalid');
    const data=await db.$transaction(tx=>readRefundMatches(tx,req.tenantId!,req.params.entryId,typeof filter==='string'?filter.trim():undefined),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:15000});
    return res.json({data});
  }catch(error){return failure(error,res);}
});
const writeRefundMatch=(unlink:boolean)=>async(req:OrganizationRequest,res:Response)=>{
  res.setHeader('Cache-Control','private, no-store');
  try{
    if(!bankMatchIdValid(req.params.entryId)||(unlink&&!bankMatchIdValid(req.params.matchId))||Object.keys(req.query).length)throw new BankStatementError('bank_match_input_invalid');
    const input=parseBankRefundMatchInput(req.body,unlink),organizationId=req.tenantId!,entryId=req.params.entryId;
    const requestHash=bankRefundMatchRequestHash(entryId,unlink?req.params.matchId:null,input);
    const result=await db.$transaction(async tx=>{
      const original=unlink?await tx.bankRefundMatchEvent.findFirst({where:{organizationId,entryId,id:req.params.matchId,kind:'LINK'}}):null;
      if(unlink&&!original)throw new BankStatementError('bank_match_not_found',404);
      const invoiceId=original?.invoiceId??input.invoiceId!,refundId=original?.refundId??input.paymentId!;
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "organizationId"=${organizationId} AND "id"=${invoiceId} FOR UPDATE`);
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId"=${organizationId} AND "id"=${entryId} FOR UPDATE`);
      const data=await readRefundMatches(tx,organizationId,entryId);
      const replay=await tx.bankRefundMatchEvent.findUnique({where:{organizationId_idempotencyKey:{organizationId,idempotencyKey:input.idempotencyKey}}});
      if(replay){if(replay.entryId!==entryId||replay.requestHash!==requestHash)throw new BankStatementError('bank_match_idempotency_conflict',409);return {data,replayed:true};}
      if(data.events.length>=bankMatchEventLimit)throw new BankStatementError('bank_match_limit',409);
      let values:{kind:string;invoiceNumber:string;customerName:string;paymentReference:string;reversalOfId:string|null};
      if(unlink&&original){
        if(data.activeMatchId!==original.id)throw new BankStatementError('bank_match_already_unlinked',409);
        values={kind:'UNLINK',invoiceNumber:original.invoiceNumber,customerName:original.customerName,paymentReference:original.paymentReference,reversalOfId:original.id};
      }else{
        if(!data.enabled)throw new BankStatementError('bank_refund_match_pilot_disabled',403);
        const refund=await tx.invoiceRefund.findFirst({where:{organizationId,invoiceId,id:refundId},include:{reversals:{select:{id:true},take:1},booking:{include:{invoice:{include:{customer:true,project:true}}}}}});
        if(!refund||refund.booking.invoice.organizationId!==organizationId||refund.booking.invoice.project.organizationId!==organizationId)throw new BankStatementError('invoice_refund_not_found',404);
        if(refund.allocationId)throw new BankStatementError('bank_refund_allocation_occupied',409);
        if(!data.canLink||refund.kind!=='REFUND'||refund.method!=='BANK_TRANSFER'||refund.reversals.length||refund.booking.invoice.status!=='CANCELLED'||refund.booking.invoice.currency!=='EUR'||refund.amount.toFixed(2)!==new Prisma.Decimal(data.entry.amount).negated().toFixed(2)||refund.paymentDate.toISOString().slice(0,10)!==data.entry.bookingDate)throw new BankStatementError('bank_match_receipt_mismatch',409);
        if(await tx.bankRefundMatchEvent.findFirst({where:{organizationId,refundId,kind:'LINK',reversals:{none:{}}},select:{id:true}}))throw new BankStatementError('bank_match_payment_already_linked',409);
        if((refund.sourceBankEntryId&&refund.sourceBankEntryId!==entryId)||(data.originRefundId&&data.originRefundId!==refund.id))throw new BankStatementError('bank_match_receipt_origin_mismatch',409);
        values={kind:'LINK',invoiceNumber:refund.booking.invoice.number,customerName:refund.booking.invoice.customer.legalName,paymentReference:refund.reference,reversalOfId:null};
      }
      const actor=await tx.user.findFirst({where:{organizationId,supabaseId:req.actorId!,role:req.actorRole,status:'ACTIVE'},select:{id:true}});
      if(!actor)throw new BankStatementError('bank_match_actor_unavailable',403);
      await tx.bankRefundMatchEvent.create({data:{organizationId,entryId,invoiceId,refundId,...values,reason:input.reason,idempotencyKey:input.idempotencyKey,requestHash,recordedBy:actor.id}});
      return {data:await readRefundMatches(tx,organizationId,entryId),replayed:false};
    },{timeout:15000});
    return res.status(result.replayed?200:201).json(result);
  }catch(error){return failure(error,res);}
};
router.post(refundPrefix,requireInvoiceRole('ADMIN','MANAGER'),writeRefundMatch(false));
router.post(refundPrefix+'/:matchId/reversals',requireInvoiceRole('ADMIN','MANAGER'),writeRefundMatch(true));
const refundInvoiceInclude={customer:true,payments:{orderBy:[{createdAt:'asc' as const},{id:'asc' as const}],take:paymentLimit+1},cancellationBooking:{select:refundBookingSelect}};
router.get(refundPrefix+'/refund-target',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  try{
    const number=req.query.invoiceNumber;
    if(!bankMatchIdValid(req.params.entryId)||Object.keys(req.query).some(key=>key!=='invoiceNumber')||typeof number!=='string'||!number.trim()||number.length>128||/[\x00-\x1f\x7f]/.test(number))throw new BankStatementError('bank_refund_input_invalid');
    const data=await db.$transaction(async tx=>{
      const match=await readRefundMatches(tx,req.tenantId!,req.params.entryId);
      if(!match.canCreateRefund)throw new BankStatementError('bank_refund_bank_unavailable',409);
      const invoice=await tx.invoice.findFirst({where:{organizationId:req.tenantId!,number:number.trim(),project:{organizationId:req.tenantId!}},include:refundInvoiceInclude});
      if(!invoice)throw new BankStatementError('invoice_not_found',404);
      const summary=presentPayments(invoice,refundPilotEnabled());
      return {schemaVersion:1,organizationId:req.tenantId!,entryId:req.params.entryId,sourceSha256:match.entry.sourceSha256,bankAmount:match.entry.amount,paymentDate:match.entry.bookingDate,
        invoiceId:invoice.id,invoiceNumber:invoice.number,customerName:invoice.customer.legalName,currency:invoice.currency,originalAmount:summary.refunds?.originalAmount??'0.00',outstandingAmount:summary.refunds?.outstandingAmount??'0.00',
        ...bankRefundCreationEligibility(summary,invoice.cancellationBooking?.bookingDate.toISOString().slice(0,10)??null,match.entry,match.canCreateRefund)};
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:15000});
    return res.json({data});
  }catch(error){return failure(error,res);}
});
router.post(refundPrefix+'/refunds',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  try{
    if(!bankMatchIdValid(req.params.entryId)||Object.keys(req.query).length)throw new BankStatementError('bank_refund_input_invalid');
    const input=parseBankRefundCreationInput(req.body),organizationId=req.tenantId!,entryId=req.params.entryId,requestHash=bankRefundCreationRequestHash(entryId,input);
    const result=await db.$transaction(async tx=>{
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "organizationId"=${organizationId} AND "id"=${input.invoiceId} FOR UPDATE`);
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId"=${organizationId} AND "id"=${entryId} FOR UPDATE`);
      const match=await readRefundMatches(tx,organizationId,entryId);
      if(input.expectedSourceSha256!==match.entry.sourceSha256)throw new BankStatementError('bank_refund_source_changed',409);
      const invoice=await tx.invoice.findFirst({where:{organizationId,id:input.invoiceId,project:{organizationId}},include:refundInvoiceInclude});
      if(!invoice)throw new BankStatementError('invoice_not_found',404);
      const key={organizationId_idempotencyKey:{organizationId,idempotencyKey:input.idempotencyKey}};
      const recorded=await tx.invoiceRefund.findUnique({where:key}),linked=await tx.bankRefundMatchEvent.findUnique({where:key});
      if(recorded||linked){
        if(recorded?.requestHash!==requestHash||linked?.requestHash!==requestHash||recorded.invoiceId!==invoice.id||recorded.sourceBankEntryId!==entryId||linked.entryId!==entryId||linked.refundId!==recorded.id||linked.kind!=='LINK')throw new BankStatementError('bank_refund_idempotency_conflict',409);
        return {data:match,payment:presentPayments(invoice,refundPilotEnabled()),entryId:recorded.id,replayed:true};
      }
      const summary=presentPayments(invoice,refundPilotEnabled());
      const eligibility=bankRefundCreationEligibility(summary,invoice.cancellationBooking?.bookingDate.toISOString().slice(0,10)??null,match.entry,match.canCreateRefund);
      if(!eligibility.canRecord)throw new BankStatementError('bank_refund_'+eligibility.blockedReason,409);
      if(summary.refunds?.outstandingAmount!==input.expectedOutstandingAmount)throw new BankStatementError('bank_refund_credit_changed',409);
      const actor=await tx.user.findFirst({where:{organizationId,supabaseId:req.actorId!,role:req.actorRole,status:'ACTIVE'},select:{id:true}});
      if(!actor)throw new BankStatementError('bank_match_actor_unavailable',403);
      const refund=await tx.invoiceRefund.create({data:{organizationId,invoiceId:invoice.id,kind:'REFUND',sourceBankEntryId:entryId,amount:new Prisma.Decimal(match.entry.amount).negated(),paymentDate:new Date(match.entry.bookingDate+'T00:00:00Z'),method:'BANK_TRANSFER',reference:'Bankimport '+match.entry.bookingId,note:input.reason,recordedBy:actor.id,idempotencyKey:input.idempotencyKey,requestHash}});
      await tx.bankRefundMatchEvent.create({data:{organizationId,entryId,invoiceId:invoice.id,refundId:refund.id,kind:'LINK',invoiceNumber:invoice.number,customerName:invoice.customer.legalName,paymentReference:refund.reference,reason:input.reason,recordedBy:actor.id,idempotencyKey:input.idempotencyKey,requestHash}});
      await tx.$executeRaw(Prisma.sql`SET CONSTRAINTS ALL IMMEDIATE`);
      return {data:await readRefundMatches(tx,organizationId,entryId),payment:presentPayments({...invoice,cancellationBooking:{...invoice.cancellationBooking!,refunds:[...invoice.cancellationBooking!.refunds,refund]}},refundPilotEnabled()),entryId:refund.id,replayed:false};
    },{timeout:15000});
    return res.status(result.replayed?200:201).json(result);
  }catch(error){return failure(error,res);}
});
router.post(refundPrefix+'/allocation-review',requireInvoiceRole('ADMIN','MANAGER'),async(req:OrganizationRequest,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  try{
    if(!bankMatchIdValid(req.params.entryId)||Object.keys(req.query).length)throw new BankStatementError('bank_refund_allocation_input_invalid');
    const input=parseBankRefundAllocationReview(req.body),organizationId=req.tenantId!,entryId=req.params.entryId;
    const data=await db.$transaction(tx=>allocationReview(tx,organizationId,entryId,input),{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead,timeout:15000});
    return res.json({data});
  }catch(error){return failure(error,res);}
});
async function allocationReview(tx:Prisma.TransactionClient,organizationId:string,entryId:string,input:ReturnType<typeof parseBankRefundAllocationReview>){
  const match=await readRefundMatches(tx,organizationId,entryId);
  if(!match.canReviewAllocation)throw new BankStatementError('bank_refund_allocation_unavailable',409);
  if(match.entry.sourceSha256!==input.expectedSourceSha256)throw new BankStatementError('bank_refund_source_changed',409);
  const invoices=await tx.invoice.findMany({where:{organizationId,project:{organizationId},number:{in:input.allocations.map(row=>row.invoiceNumber)}},include:refundInvoiceInclude,take:21});
  if(invoices.length!==input.allocations.length)throw new BankStatementError('invoice_not_found',404);
  const rows=input.allocations.map(row=>{const invoice=invoices.find(value=>value.number===row.invoiceNumber)!;return {invoiceId:invoice.id,invoiceNumber:invoice.number,customerId:invoice.customerId,customerName:invoice.customer.legalName,status:invoice.status,currency:invoice.currency,bookingDate:invoice.cancellationBooking?.bookingDate.toISOString().slice(0,10)??null,amount:row.amount,summary:presentPayments(invoice,refundPilotEnabled()),ledgerHash:sha256(JSON.stringify({payments:invoice.payments,booking:invoice.cancellationBooking}))};});
  return reviewBankRefundAllocation({organizationId,entryId,sourceSha256:match.entry.sourceSha256,bankHistoryHash:sha256(JSON.stringify({events:match.events,allocations:match.allocations,originRefundId:match.originRefundId,canLink:match.canLink,canCreateRefund:match.canCreateRefund})),bankAmount:match.entry.amount,paymentDate:match.entry.bookingDate,checkedAt:new Date(),rows},bankRefundAllocationBookingEnabled());
}
const writeAllocation=(reversal:boolean)=>async(req:OrganizationRequest,res:Response)=>{
  res.setHeader('Cache-Control','private, no-store');
  try{
    if(!bankMatchIdValid(req.params.entryId)||(reversal&&!bankMatchIdValid(req.params.allocationId))||Object.keys(req.query).length)throw new BankStatementError('bank_refund_allocation_input_invalid');
    const input=parseBankRefundAllocationBooking(req.body,reversal),organizationId=req.tenantId!,entryId=req.params.entryId,reversalOfId=reversal?req.params.allocationId:null,requestHash=bankRefundAllocationRequestHash(entryId,reversalOfId,input);
    const result=await db.$transaction(async tx=>{
      const original=reversal?await tx.bankRefundAllocation.findFirst({where:{organizationId,entryId,id:reversalOfId!,kind:'BOOK'},include:{events:{include:{refund:true},orderBy:{invoiceId:'asc'}}}}):null;
      if(reversal&&!original)throw new BankStatementError('bank_refund_allocation_not_found',404);
      const invoices=await tx.invoice.findMany({where:{organizationId,project:{organizationId},...(original?{id:{in:original.events.map(row=>row.invoiceId)}}:{number:{in:input.allocations.map(row=>row.invoiceNumber)}})},select:{id:true},take:21});
      if(invoices.length!==(original?original.events.length:input.allocations.length))throw new BankStatementError('invoice_not_found',404);
      const ids=invoices.map(row=>row.id).sort();
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Invoice" WHERE "organizationId"=${organizationId} AND "id" IN (${Prisma.join(ids)}) ORDER BY "id" FOR UPDATE`);
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId"=${organizationId} AND "id"=${entryId} FOR UPDATE`);
      const match=await readRefundMatches(tx,organizationId,entryId);
      const replay=await tx.bankRefundAllocation.findUnique({where:{organizationId_idempotencyKey:{organizationId,idempotencyKey:input.idempotencyKey}}});
      if(replay){if(replay.entryId!==entryId||replay.requestHash!==requestHash||replay.reversalOfId!==reversalOfId)throw new BankStatementError('bank_refund_allocation_idempotency_conflict',409);return {data:match,allocationId:replay.id,replayed:true};}
      if(original){
        if(match.activeAllocationId!==original.id)throw new BankStatementError('bank_refund_allocation_already_reversed',409);
        if(input.expectedFingerprint!==original.reviewFingerprint)throw new BankStatementError('bank_refund_allocation_stale',409);
      }else{
        if(!bankRefundAllocationBookingEnabled())throw new BankStatementError('bank_refund_allocation_booking_disabled',403);
        const review=await allocationReview(tx,organizationId,entryId,input);
        if(review.fingerprint!==input.expectedFingerprint)throw new BankStatementError('bank_refund_allocation_stale',409);
        if(!review.ready||!review.bookAvailable)throw new BankStatementError('bank_refund_allocation_not_ready',409);
      }
      const actor=await tx.user.findFirst({where:{organizationId,supabaseId:req.actorId!,role:req.actorRole,status:'ACTIVE'},select:{id:true}});
      if(!actor)throw new BankStatementError('bank_match_actor_unavailable',403);
      const allocation=await tx.bankRefundAllocation.create({data:{organizationId,entryId,kind:reversal?'REVERSAL':'BOOK',reversalOfId,sourceSha256:match.entry.sourceSha256,reviewFingerprint:input.expectedFingerprint,reason:input.reason,idempotencyKey:input.idempotencyKey,requestHash,recordedBy:actor.id}});
      const common={organizationId,allocationId:allocation.id,recordedBy:actor.id,requestHash};
      if(original){
        // Remove every active link before reversing any of its refund entries.
        for(const event of original.events)await tx.bankRefundMatchEvent.create({data:{...common,entryId,invoiceId:event.invoiceId,refundId:event.refundId,kind:'UNLINK',invoiceNumber:event.invoiceNumber,customerName:event.customerName,paymentReference:event.paymentReference,reason:input.reason,reversalOfId:event.id,idempotencyKey:sha256(allocation.id+':match:'+event.invoiceId)}});
        for(const event of original.events){const p=event.refund;await tx.invoiceRefund.create({data:{...common,invoiceId:p.invoiceId,kind:'REVERSAL',amount:p.amount,paymentDate:p.paymentDate,method:p.method,reference:p.reference,note:input.reason,reversalOfId:p.id,idempotencyKey:sha256(allocation.id+':refund:'+p.invoiceId)}});}
      }else{
        const targets=await tx.invoice.findMany({where:{organizationId,id:{in:ids}},include:{customer:true}});
        for(const row of input.allocations){
          const invoice=targets.find(value=>value.number===row.invoiceNumber)!,idempotencyKey=sha256(allocation.id+':'+invoice.id),reference='Bankimport '+match.entry.bookingId;
          const refund=await tx.invoiceRefund.create({data:{...common,invoiceId:invoice.id,kind:'REFUND',amount:row.amount,paymentDate:new Date(match.entry.bookingDate+'T00:00:00Z'),method:'BANK_TRANSFER',reference,note:input.reason,idempotencyKey}});
          await tx.bankRefundMatchEvent.create({data:{...common,entryId,invoiceId:invoice.id,refundId:refund.id,kind:'LINK',invoiceNumber:invoice.number,customerName:invoice.customer.legalName,paymentReference:reference,reason:input.reason,idempotencyKey}});
        }
      }
      await tx.$executeRaw(Prisma.sql`SET CONSTRAINTS ALL IMMEDIATE`);
      return {data:await readRefundMatches(tx,organizationId,entryId),allocationId:allocation.id,replayed:false};
    },{timeout:20000});
    return res.status(result.replayed?200:201).json(result);
  }catch(error){return failure(error,res);}
};
router.post(refundPrefix+'/allocations',requireInvoiceRole('ADMIN','MANAGER'),writeAllocation(false));
router.post(refundPrefix+'/allocations/:allocationId/reversals',requireInvoiceRole('ADMIN','MANAGER'),writeAllocation(true));

const supplierReviewPath = '/bank-statement-entries/:entryId/supplier-invoice-review';
const supplierPaymentsPath = '/bank-statement-entries/:entryId/supplier-payments';
const supplierAllocationsPath = `${supplierReviewPath}/allocations`;

router.get(supplierReviewPath, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const entryId = req.params.entryId, organizationId = req.tenantId!;
    if (!bankMatchIdValid(entryId)) throw new BankStatementError('bank_supplier_review_input_invalid');
    const filters = parseSupplierBankReviewQuery(req.query);
    const data = await db.$transaction(async tx => {
      if (!await activeBankActor(tx, req)) throw new BankStatementError('bank_match_actor_unavailable', 403);
      const match = await readRefundMatches(tx, organizationId, entryId);
      if (!match.entry.amount.startsWith('-')) throw new BankStatementError('bank_supplier_review_requires_outgoing', 409);
      const occupied = Boolean(match.activeMatchId || match.originRefundId || match.activeAllocationId);
      const payments = await tx.supplierBankPayment.findMany({ where: { organizationId, entryId }, include: supplierPaymentInclude,
        orderBy: supplierPaymentOrder, take: supplierPaymentHistoryLimit + 1 });
      const allocations = await tx.supplierBankAllocation.findMany({ where: { organizationId, entryId }, include: supplierAllocationInclude,
        orderBy: [{ reversedAt: { sort: 'desc', nulls: 'first' } }, { bookedAt: 'desc' }, { id: 'asc' }], take: supplierPaymentHistoryLimit + 1 });
      const canConsiderBooking = req.actorRole === 'ADMIN' && !occupied && !match.occupiedBySupplierPayment;
      const bookingAvailable = canConsiderBooking && await procurementPaymentEnabled(tx, organizationId);
      const latestPaymentDate = berlinToday();
      const references = bankPurposeReferences(match.entry.purpose);
      const manual = Boolean(filters.invoiceNumber || filters.supplierName);
      const purposeTerms = references.map(reference => Prisma.sql`UPPER(${reference})`);
      const terms = filters.invoiceNumber ? [Prisma.sql`UPPER(${filters.invoiceNumber})`] : manual ? [] : purposeTerms;
      const inReferences = (items: Prisma.Sql[]) => Prisma.sql`(UPPER(i."number") IN (${Prisma.join(items)}) OR UPPER(i."invoiceNumber") IN (${Prisma.join(items)}))`;
      const invoices = occupied || !manual && references.length === 0 ? [] : await tx.$queryRaw<{
        id: string; number: string; invoiceNumber: string; supplierName: string; invoiceDate: Date; dueDate: Date; status: 'APPROVED' | 'PAID'; paidAt: Date | null;
        netAmount: Prisma.Decimal; payableAmount: Prisma.Decimal | null; payableRevision: number | null; assignedAmount: Prisma.Decimal; version: number; originalAvailable: boolean; referenceInPurpose: boolean;
      }[]>(Prisma.sql`
        SELECT i."id", i."number", i."invoiceNumber", s."name" AS "supplierName", i."invoiceDate", i."dueDate", i."status", i."paidAt", i."netAmount", i."version",
          payable."amount" AS "payableAmount", payable."revision" AS "payableRevision",
          supplier_allocated_amount(i."organizationId", i."id") AS "assignedAmount",
          ${purposeTerms.length ? inReferences(purposeTerms) : Prisma.sql`FALSE`} AS "referenceInPurpose",
          EXISTS (SELECT 1 FROM "SupplierInvoiceOriginal" o WHERE o."organizationId" = i."organizationId" AND o."supplierInvoiceId" = i."id") AS "originalAvailable"
        FROM "SupplierInvoice" i JOIN "Supplier" s ON s."organizationId" = i."organizationId" AND s."id" = i."supplierId"
        LEFT JOIN LATERAL (SELECT c."amount", c."revision" FROM "SupplierInvoicePayableConfirmation" c WHERE c."organizationId" = i."organizationId"
          AND c."supplierInvoiceId" = i."id" ORDER BY c."revision" DESC LIMIT 1) payable ON TRUE
        WHERE i."organizationId" = ${organizationId} AND i."currency" = 'EUR' AND i."status" IN ('APPROVED', 'PAID')
          AND i."netAmount" > 0 AND (i."status" = 'PAID' OR i."paidAt" IS NULL)
        ${terms.length ? Prisma.sql`AND ${inReferences(terms)}` : Prisma.empty}
        ${filters.supplierName ? Prisma.sql`AND UPPER(s."name") = UPPER(${filters.supplierName})` : Prisma.empty}
        ORDER BY i."invoiceDate" DESC, i."id" ASC LIMIT ${supplierBankReviewLimit + 1}`);
      const { id, bookingId, amount, bookingDate, name, purpose, sourceFileName, sourceSha256 } = match.entry;
      return { schemaVersion: 1, organizationId, entry: { id, bookingId, amount, bookingDate, name, purpose, sourceFileName, sourceSha256 }, filters, occupiedByCustomerRefund: occupied,
        payments: payments.slice(0, supplierPaymentHistoryLimit).map(presentSupplierPayment), paymentsTruncated: payments.length > supplierPaymentHistoryLimit,
        canReversePayment: req.actorRole === 'ADMIN' && payments.some(payment => !payment.reversedAt),
        allocations: allocations.slice(0, supplierPaymentHistoryLimit).map(presentSupplierAllocation), allocationsTruncated: allocations.length > supplierPaymentHistoryLimit,
        canReverseAllocation: req.actorRole === 'ADMIN' && allocations.some(allocation => !allocation.reversedAt),
        requiresProcurementWrite: canConsiderBooking && !bookingAvailable,
        candidatesTruncated: invoices.length > supplierBankReviewLimit,
        candidates: invoices.slice(0, supplierBankReviewLimit).map(invoice => ({
          id: invoice.id, number: invoice.number, invoiceNumber: invoice.invoiceNumber, supplierName: invoice.supplierName,
          invoiceDate: invoice.invoiceDate.toISOString().slice(0, 10), dueDate: invoice.dueDate.toISOString().slice(0, 10),
          status: invoice.status, paidOn: invoice.paidAt?.toISOString().slice(0, 10) ?? null, netAmount: invoice.netAmount.toFixed(2), payableAmount: invoice.payableAmount?.toFixed(2) ?? null,
          openAmount: invoice.status === 'PAID' ? '0.00' : invoice.payableAmount?.minus(invoice.assignedAmount).toFixed(2) ?? null,
          originalAvailable: invoice.originalAvailable, recipientMatches: bankRecipientMatches(match.entry.name, invoice.supplierName),
          referenceInPurpose: invoice.referenceInPurpose,
          bookingReview: bookingAvailable && invoice.status === 'APPROVED' && invoice.originalAvailable && invoice.payableRevision !== null && invoice.assignedAmount.eq(0)
            && invoice.payableAmount?.eq(new Prisma.Decimal(amount).negated()) && bankRecipientMatches(name, invoice.supplierName)
            && bookingDate >= invoice.invoiceDate.toISOString().slice(0, 10) && bookingDate <= latestPaymentDate
            ? { invoiceVersion: invoice.version, payableRevision: invoice.payableRevision } : null,
        })) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15000 });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});

async function prepareSupplierAllocation(tx: Prisma.TransactionClient, organizationId: string, entryId: string, input: ReturnType<typeof parseSupplierAllocationReview>) {
  const { entry, occupiedBySupplierPayment, activeMatchId, originRefundId, activeAllocationId } = await readRefundMatches(tx, organizationId, entryId);
  if (entry.currency !== 'EUR' || !entry.amount.startsWith('-') || entry.sourceSha256 !== input.expectedSourceSha256
    || occupiedBySupplierPayment || activeMatchId || originRefundId || activeAllocationId) throw new BankStatementError('supplier_bank_allocation_unavailable', 409);
  const ids = input.allocations.map(row => row.invoiceId);
  const invoices = await tx.supplierInvoice.findMany({ where: { organizationId, id: { in: ids } },
    select: { id: true, invoiceNumber: true, invoiceDate: true, supplierId: true, supplier: { select: { name: true } }, status: true, currency: true, paidAt: true, version: true,
      bankPayments: { where: { reversedAt: null }, select: { id: true }, take: 1 },
      originalDocument: { select: { sha256: true, payableConfirmations: { orderBy: { revision: 'desc' }, take: 1, select: { revision: true, amount: true, originalSha256: true } } } } } });
  const paid = await tx.supplierBankAllocationLine.groupBy({ by: ['supplierInvoiceId'], where: { organizationId, supplierInvoiceId: { in: ids }, allocation: { reversedAt: null } }, _sum: { amount: true, discountAmount: true } });
  const assignedById = new Map(paid.map(row => [row.supplierInvoiceId, (row._sum.amount ?? new Prisma.Decimal(0)).plus(row._sum.discountAmount ?? 0)]));
  const byId = new Map(invoices.map(invoice => [invoice.id, invoice]));
  const allocations = input.allocations.map(row => {
    const invoice = byId.get(row.invoiceId);
    if (!invoice) throw new BankStatementError('management_document_not_found', 404);
    const original = invoice.originalDocument;
    const payable = original?.payableConfirmations[0];
    const assignedAmount = assignedById.get(invoice.id) ?? new Prisma.Decimal(0);
    if ((payable && (payable.originalSha256 !== original?.sha256 || !payable.amount.gt(0)))
      || (assignedAmount.gt(0) && (!payable || assignedAmount.gt(payable.amount)))) throw new BankStatementError('supplier_bank_allocation_unavailable', 409);
    return { amount: row.amount, discount: row.discount, invoice: { id: invoice.id, invoiceNumber: invoice.invoiceNumber, supplierId: invoice.supplierId, supplierName: invoice.supplier.name,
      status: invoice.status, currency: invoice.currency, invoiceDate: invoice.invoiceDate.toISOString().slice(0, 10), version: invoice.version,
      alreadyPaid: invoice.status === 'PAID' || Boolean(invoice.paidAt) || invoice.bankPayments.length > 0,
      originalAvailable: Boolean(original), confirmedAmount: payable?.amount ?? null, payableRevision: payable?.revision ?? null, assignedAmount } };
  });
  const review = reviewSupplierAllocation({ organizationId, entryId, sourceSha256: entry.sourceSha256, paymentDate: entry.bookingDate,
    recipient: entry.name, bankAmount: entry.amount.slice(1), allocations });
  return { review, allocations };
}

router.post(`${supplierReviewPath}/allocation-review`, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const { entryId } = req.params, organizationId = req.tenantId!;
    if (!bankMatchIdValid(entryId) || Object.keys(req.query).length) throw new BankStatementError('supplier_bank_allocation_input_invalid');
    const input = parseSupplierAllocationReview(req.body);
    const data = await db.$transaction(async tx => {
      if (!await activeBankActor(tx, req)) throw new BankStatementError('bank_match_actor_unavailable', 403);
      const { review } = await prepareSupplierAllocation(tx, organizationId, entryId, input);
      const supportsBooking = input.discountBooking || !input.allocations.some(row => row.discount);
      return { ...review, bookAvailable: review.eligible && supportsBooking && req.actorRole === 'ADMIN' && await procurementPaymentEnabled(tx, organizationId) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15000 });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});

async function lockSupplierAllocation(tx: Prisma.TransactionClient, organizationId: string, entryId: string, invoiceIds: string[]) {
  await tx.$queryRaw`SELECT "id" FROM "SupplierInvoice" WHERE "organizationId" = ${organizationId} AND "id" IN (${Prisma.join(invoiceIds)}) ORDER BY "id" FOR UPDATE`;
  await tx.$queryRaw`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId" = ${organizationId} AND "id" = ${entryId} FOR UPDATE`;
}

router.post(supplierAllocationsPath, requireInvoiceRole('ADMIN'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const { entryId } = req.params, organizationId = req.tenantId!;
    if (!bankMatchIdValid(entryId) || Object.keys(req.query).length) throw new BankStatementError('supplier_bank_allocation_input_invalid');
    const input = parseSupplierAllocationBooking(req.body);
    const result = await db.$transaction(async tx => {
      const actor = await activeBankActor(tx, req);
      if (!actor) throw new BankStatementError('bank_match_actor_unavailable', 403);
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${organizationId}), 731001)::text AS "lock"`;
      await lockSupplierAllocation(tx, organizationId, entryId, input.allocations.map(row => row.invoiceId));
      const replay = await tx.supplierBankAllocation.findUnique({ where: { organizationId_bookingKey: { organizationId, bookingKey: input.idempotencyKey } }, include: supplierAllocationInclude });
      if (replay) {
        if (replay.camtDetailLinkId || replay.entryId !== entryId || replay.bookedBy !== actor.id || replay.sourceSha256 !== input.expectedSourceSha256 || replay.fingerprint !== input.expectedFingerprint
          || replay.lines.length !== input.allocations.length || !input.allocations.every(row => replay.lines.some(line => line.supplierInvoiceId === row.invoiceId && line.amount.eq(row.amount)
            && (row.discount ? line.discountPercent?.eq(row.discount.percent) && line.discountBase?.eq(row.discount.baseAmount)
              && line.discountDeadline?.toISOString().slice(0, 10) === row.discount.deadline : line.discountAmount === null)))) {
          throw new BankStatementError('bank_match_idempotency_conflict', 409);
        }
        return { data: presentSupplierAllocation(replay), replayed: true };
      }
      if (!await procurementPaymentEnabled(tx, organizationId)) throw new BankStatementError('procurement_write_rollout_not_active', 409);
      const { review, allocations } = await prepareSupplierAllocation(tx, organizationId, entryId, input);
      if (!review.eligible || review.fingerprint !== input.expectedFingerprint) throw new BankStatementError('supplier_bank_allocation_changed', 409);
      const header = await tx.supplierBankAllocation.create({ data: { organizationId, entryId, amount: review.bankAmount, sourceSha256: review.sourceSha256,
        fingerprint: review.fingerprint, bookedBy: actor.id, bookingKey: input.idempotencyKey } });
      await tx.supplierBankAllocationLine.createMany({ data: allocations.map(({ invoice, amount, discount }, index) => ({ organizationId, allocationId: header.id,
        supplierInvoiceId: invoice.id, payableRevision: invoice.payableRevision!, amount,
        ...(discount ? { discountAmount: review.rows[index].discount!.discountAmount!, discountPercent: discount.percent,
          discountBase: discount.baseAmount, discountDeadline: new Date(discount.deadline) } : {}) })) });
      const booked = await tx.supplierBankAllocation.findUniqueOrThrow({ where: { id: header.id }, include: supplierAllocationInclude });
      return { data: presentSupplierAllocation(booked), replayed: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json({ ...result, organizationId });
  } catch (error) { return failure(error, res); }
});

router.post(`${supplierAllocationsPath}/:allocationId/reversals`, requireInvoiceRole('ADMIN'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const { entryId, allocationId } = req.params, organizationId = req.tenantId!;
    if (!bankMatchIdValid(entryId) || !bankMatchIdValid(allocationId) || Object.keys(req.query).length) throw new BankStatementError('supplier_bank_allocation_input_invalid');
    const input = parseSupplierPaymentReversal(req.body);
    const result = await db.$transaction(async tx => {
      const actor = await activeBankActor(tx, req);
      if (!actor) throw new BankStatementError('bank_match_actor_unavailable', 403);
      const original = await tx.supplierBankAllocation.findFirst({ where: { id: allocationId, organizationId, entryId }, include: { lines: { select: { supplierInvoiceId: true } } } });
      if (!original?.lines.length) throw new BankStatementError('supplier_bank_payment_not_found', 404);
      await lockSupplierAllocation(tx, organizationId, entryId, original.lines.map(line => line.supplierInvoiceId));
      const replay = await tx.supplierBankAllocation.findUnique({ where: { organizationId_reversalKey: { organizationId, reversalKey: input.idempotencyKey } }, include: supplierAllocationInclude });
      if (replay) {
        if (replay.id !== allocationId || replay.reversedBy !== actor.id || replay.reversalReason !== input.reason) throw new BankStatementError('bank_match_idempotency_conflict', 409);
        return { data: presentSupplierAllocation(replay), replayed: true };
      }
      const reversed = await tx.supplierBankAllocation.updateMany({ where: { id: allocationId, organizationId, entryId, reversedAt: null },
        data: { reversedAt: new Date(), reversedBy: actor.id, reversalReason: input.reason, reversalKey: input.idempotencyKey } });
      if (reversed.count !== 1) throw new BankStatementError('supplier_bank_payment_already_reversed', 409);
      const updated = await tx.supplierBankAllocation.findUniqueOrThrow({ where: { id: allocationId }, include: supplierAllocationInclude });
      return { data: presentSupplierAllocation(updated), replayed: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json({ ...result, organizationId });
  } catch (error) { return failure(error, res); }
});

router.post(supplierPaymentsPath, requireInvoiceRole('ADMIN'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const { entryId } = req.params, organizationId = req.tenantId!;
    if (!bankMatchIdValid(entryId) || Object.keys(req.query).length) throw new BankStatementError('supplier_bank_payment_input_invalid');
    const input = parseSupplierPayment(req.body);
    const result = await db.$transaction(async tx => {
      const actor = await activeBankActor(tx, req);
      if (!actor) throw new BankStatementError('bank_match_actor_unavailable', 403);
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${organizationId}), 731001)::text AS "lock"`;
      await tx.$queryRaw`SELECT "id" FROM "SupplierInvoice" WHERE "organizationId" = ${organizationId} AND "id" = ${input.invoiceId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId" = ${organizationId} AND "id" = ${entryId} FOR UPDATE`;
      const replay = await tx.supplierBankPayment.findUnique({ where: { organizationId_bookingKey: { organizationId, bookingKey: input.idempotencyKey } }, include: supplierPaymentInclude });
      if (replay) {
        if (replay.camtDetailLinkId || replay.entryId !== entryId || replay.supplierInvoiceId !== input.invoiceId || replay.sourceSha256 !== input.sourceSha256 || replay.payableRevision !== input.payableRevision
          || replay.invoiceVersion !== input.invoiceVersion || replay.bookedBy !== actor.id) throw new BankStatementError('bank_match_idempotency_conflict', 409);
        return { data: presentSupplierPayment(replay), replayed: true };
      }
      if (!await procurementPaymentEnabled(tx, organizationId)) throw new BankStatementError('procurement_write_rollout_not_active', 409);
      const { entry, occupiedBySupplierPayment, activeMatchId, originRefundId, activeAllocationId } = await readRefundMatches(tx, organizationId, entryId);
      if (occupiedBySupplierPayment || activeMatchId || originRefundId || activeAllocationId) throw new BankStatementError('supplier_bank_payment_entry_occupied', 409);
      const invoice = await tx.supplierInvoice.findUnique({ where: { organizationId_id: { organizationId, id: input.invoiceId } },
        include: { supplier: { select: { name: true } }, originalDocument: { include: { payableConfirmations: { orderBy: { revision: 'desc' }, take: 1 } } } } });
      if (!invoice) throw new BankStatementError('management_document_not_found', 404);
      if (await tx.supplierBankAllocationLine.findFirst({ where: { organizationId, supplierInvoiceId: invoice.id, allocation: { reversedAt: null } }, select: { allocationId: true } })) {
        throw new BankStatementError('supplier_bank_payment_evidence_changed', 409);
      }
      const payable = invoice.originalDocument?.payableConfirmations[0];
      const amount = new Prisma.Decimal(entry.amount).negated();
      if (invoice.status !== 'APPROVED' || invoice.paidAt || invoice.currency !== 'EUR' || invoice.version !== input.invoiceVersion || !invoice.originalDocument || !payable
        || payable.revision !== input.payableRevision || payable.originalSha256 !== invoice.originalDocument.sha256 || !payable.amount.eq(amount)
        || !amount.gt(0) || entry.currency !== 'EUR' || entry.sourceSha256 !== input.sourceSha256 || !bankRecipientMatches(entry.name, invoice.supplier.name)
        || entry.bookingDate < invoice.invoiceDate.toISOString().slice(0, 10) || entry.bookingDate > berlinToday()) throw new BankStatementError('supplier_bank_payment_evidence_changed', 409);
      verifiedOriginal(invoice.originalDocument);
      const booked = await tx.supplierBankPayment.create({ data: { organizationId, entryId, supplierInvoiceId: input.invoiceId, payableRevision: input.payableRevision,
        amount, paymentDate: new Date(entry.bookingDate), sourceSha256: entry.sourceSha256, invoiceVersion: input.invoiceVersion, bookedBy: actor.id, bookingKey: input.idempotencyKey }, include: supplierPaymentInclude });
      return { data: presentSupplierPayment(booked), replayed: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json({ ...result, organizationId });
  } catch (error) { return failure(error, res); }
});

router.post(`${supplierPaymentsPath}/:paymentId/reversals`, requireInvoiceRole('ADMIN'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const { entryId, paymentId } = req.params, organizationId = req.tenantId!;
    if (!bankMatchIdValid(entryId) || !bankMatchIdValid(paymentId) || Object.keys(req.query).length) throw new BankStatementError('supplier_bank_payment_input_invalid');
    const input = parseSupplierPaymentReversal(req.body);
    const result = await db.$transaction(async tx => {
      const actor = await activeBankActor(tx, req);
      if (!actor) throw new BankStatementError('bank_match_actor_unavailable', 403);
      const payment = await tx.supplierBankPayment.findFirst({ where: { id: paymentId, organizationId, entryId }, select: { supplierInvoiceId: true } });
      if (!payment) throw new BankStatementError('supplier_bank_payment_not_found', 404);
      await tx.$queryRaw`SELECT "id" FROM "SupplierInvoice" WHERE "organizationId" = ${organizationId} AND "id" = ${payment.supplierInvoiceId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId" = ${organizationId} AND "id" = ${entryId} FOR UPDATE`;
      const replay = await tx.supplierBankPayment.findUnique({ where: { organizationId_reversalKey: { organizationId, reversalKey: input.idempotencyKey } }, include: supplierPaymentInclude });
      if (replay) {
        if (replay.id !== paymentId || replay.reversalReason !== input.reason || replay.reversedBy !== actor.id) throw new BankStatementError('bank_match_idempotency_conflict', 409);
        return { data: presentSupplierPayment(replay), replayed: true };
      }
      const reversed = await tx.supplierBankPayment.updateMany({ where: { id: paymentId, organizationId, entryId, reversedAt: null },
        data: { reversedAt: new Date(), reversedBy: actor.id, reversalKey: input.idempotencyKey, reversalReason: input.reason } });
      if (reversed.count !== 1) throw new BankStatementError('supplier_bank_payment_already_reversed', 409);
      const updated = await tx.supplierBankPayment.findUniqueOrThrow({ where: { id: paymentId }, include: supplierPaymentInclude });
      return { data: presentSupplierPayment(updated), replayed: false };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json({ ...result, organizationId });
  } catch (error) { return failure(error, res); }
});
export default router;
