import { Router, type Response } from 'express';
import { getPrismaClient, Prisma, type BankCamtDetailLinkEvent } from '@bauplan/database';
import { bankMatchIdValid } from '../domain/bankPaymentMatching';
import { bankReceiptEligibility, reviewNearDateReceipts } from '../domain/bankReceiptCreation';
import { BankStatementError, bankRowLimit, normalizeBankText, sha256 } from '../domain/bankStatement';
import { berlinToday, invoicePaymentBalance, PaymentError, presentPayments, receiptInvoiceInclude } from '../domain/invoicePayments';
import { verifiedOriginal } from '../domain/managementDocument';
import { procurementPaymentEnabled } from '../domain/supplierBankPayment';
import { bankPurposeReferences, bankRecipientMatches } from '../domain/supplierBankReview';
import { parseSupplierDiscountTerms, reviewSupplierDiscount, type SupplierDiscountTerms } from '../domain/supplierDiscountReview';
import { requireInvoiceRole, type OrganizationRequest } from '../middleware/organization';
import { verifiedBankEntry } from './bankStatements';

const router: Router = Router();
const db = getPrismaClient();
const detailPath = '/bank-statement-entries/:entryId/camt-details/:detailNumber';
const path = detailPath + '/links';
const limit = 20;
const invalid = () => new BankStatementError('bank_camt_detail_input_invalid');
const isHash = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const supportedCustomerStatus = ['RELEASED', 'SENT', 'OVERDUE', 'PAID'] as const;
const supportedSupplierStatus = ['APPROVED', 'PAID'] as const;

function routeScope(req: OrganizationRequest) {
  const { entryId, detailNumber } = req.params;
  const index = Number(detailNumber);
  if (!bankMatchIdValid(entryId) || !/^[1-9][0-9]{0,2}$/.test(detailNumber) || index > bankRowLimit) throw invalid();
  return { organizationId: req.tenantId!, entryId, detailNumber: index };
}
type Scope = ReturnType<typeof routeScope>;

function readText(value: unknown, max: number, min = 1) {
  const result = typeof value === 'string' ? normalizeBankText(value, max) : null;
  if (result === null || result.length < min) throw invalid();
  return result;
}

function writeInput(body: unknown) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
  const data = body as Record<string, unknown>;
  const link = data.confirmation === 'LINK_CAMT_DETAIL';
  const fields = ['confirmation', 'expectedContentSha256', 'expectedRevision', 'reason', ...(link ? ['documentId', 'expectedTargetSha256'] : [])];
  if ((!link && data.confirmation !== 'UNLINK_CAMT_DETAIL') || Object.keys(data).some(key => !fields.includes(key))
    || typeof data.expectedContentSha256 !== 'string' || !isHash(data.expectedContentSha256) || typeof data.expectedRevision !== 'number'
    || !Number.isInteger(data.expectedRevision) || data.expectedRevision < 0 || data.expectedRevision >= 2147483647) throw invalid();
  const common = { expectedContentSha256: data.expectedContentSha256, expectedRevision: data.expectedRevision, reason: readText(data.reason, 1000, 5) };
  if (!link) return { ...common, kind: 'UNLINK' as const };
  if (!bankMatchIdValid(data.documentId) || typeof data.expectedTargetSha256 !== 'string' || !isHash(data.expectedTargetSha256)) throw invalid();
  return { ...common, kind: 'LINK' as const, documentId: data.documentId, expectedTargetSha256: data.expectedTargetSha256 };
}

function paymentInput(body: unknown, confirmation: string, maxReasonLength: number, allowDiscount = false) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid();
  const value = body as Record<string, unknown>;
  const { linkId, fingerprint, idempotencyKey } = value;
  if (Object.keys(value).some(key => !['confirmation', 'linkId', 'fingerprint', 'idempotencyKey', 'reason'].includes(key) && !(allowDiscount && key === 'discount'))
    || value.confirmation !== confirmation || !bankMatchIdValid(linkId) || !isHash(fingerprint)
    || !bankMatchIdValid(idempotencyKey) || idempotencyKey.length < 8) throw invalid();
  return { confirmation, linkId, fingerprint, idempotencyKey, reason: readText(value.reason, maxReasonLength, 5),
    discount: value.discount === undefined ? undefined : parseSupplierDiscountTerms(value.discount) };
}

async function actor(tx: Prisma.TransactionClient, req: OrganizationRequest) {
  const result = await tx.user.findFirst({ where: { organizationId: req.tenantId!, supabaseId: req.actorId!, role: req.actorRole, status: 'ACTIVE' }, select: { id: true } });
  if (!result) throw new BankStatementError('bank_match_actor_unavailable', 403);
  return result.id;
}

async function evidence(tx: Prisma.TransactionClient, scope: Scope) {
  const { parsed, source } = await verifiedBankEntry(tx, scope.organizationId, scope.entryId);
  const detail = parsed.camtBatch?.details[scope.detailNumber - 1];
  if (!detail?.amount) throw new BankStatementError('bank_camt_detail_unavailable', 409);
  return { contentSha256: parsed.contentSha256, sourceSha256: source.sourceSha256, detail, amount: detail.amount, bookingId: parsed.bookingId, bookingDate: parsed.bookingDate,
    type: detail.amount.startsWith('-') ? 'SUPPLIER' as const : 'CUSTOMER' as const };
}
type Evidence = Awaited<ReturnType<typeof evidence>>;

async function documents(tx: Prisma.TransactionClient, organizationId: string, source: Evidence, lookup: { references: string[] } | { id: string }) {
  const number = 'references' in lookup ? { in: lookup.references, mode: 'insensitive' as const } : undefined;
  const identity = 'id' in lookup ? { id: lookup.id } : {};
  if (number?.in.length === 0) return [];
  const common = { organizationId, currency: 'EUR', ...identity };
  const rows = source.type === 'CUSTOMER'
    ? (await tx.invoice.findMany({
      where: { ...common, number, status: { in: [...supportedCustomerStatus] }, totalAmount: { gt: 0 } },
      select: { id: true, number: true, issueDate: true, totalAmount: true, customer: { select: { legalName: true } } },
      orderBy: [{ issueDate: 'desc' }, { id: 'asc' }], take: limit + 1,
    })).map(row => ({ id: row.id, number: row.number, party: row.customer.legalName, date: row.issueDate, amount: row.totalAmount, references: [row.number] }))
    : (await tx.supplierInvoice.findMany({
      where: { ...common, ...(number ? { OR: [{ invoiceNumber: number }, { number }] } : {}),
        status: { in: [...supportedSupplierStatus] }, netAmount: { gt: 0 } },
      select: { id: true, number: true, invoiceNumber: true, invoiceDate: true, netAmount: true, supplier: { select: { name: true } } },
      orderBy: [{ invoiceDate: 'desc' }, { id: 'asc' }], take: limit + 1,
    })).map(row => ({ id: row.id, number: row.invoiceNumber, party: row.supplier.name, date: row.invoiceDate, amount: row.netAmount, references: [row.invoiceNumber, row.number] }));
  const references = new Set(bankPurposeReferences(source.detail.purpose).map(value => value.toLocaleUpperCase('de-DE')));
  return rows.flatMap(row => {
    const invoiceNumber = normalizeBankText(row.number, 128);
    const partyName = normalizeBankText(row.party, 300);
    if (!invoiceNumber || !partyName) return [];
    const document = { id: row.id, invoiceNumber, partyName, date: row.date.toISOString().slice(0, 10), amount: row.amount.toFixed(2) };
    return [{ ...document, sha256: sha256(JSON.stringify({ type: source.type, ...document })),
      referenceInPurpose: row.references.some(value => references.has(value.toLocaleUpperCase('de-DE'))),
      nameMatches: bankRecipientMatches(source.detail.name, partyName) }];
  });
}
type Candidate = Awaited<ReturnType<typeof documents>>[number];

function history(tx: Prisma.TransactionClient, scope: Scope) {
  return tx.bankCamtDetailLinkEvent.findMany({ where: scope, orderBy: { revision: 'desc' }, take: limit });
}
async function customerReceiptReview(tx: Prisma.TransactionClient, scope: Scope, source: Evidence, link: BankCamtDetailLinkEvent | undefined) {
  if (source.type !== 'CUSTOMER' || link?.kind !== 'LINK' || !link.invoiceId) return null;
  const invoice = await tx.invoice.findFirst({ where: { organizationId: scope.organizationId, id: link.invoiceId, project: { organizationId: scope.organizationId } },
    include: receiptInvoiceInclude });
  if (!invoice) throw new BankStatementError('invoice_not_found', 404);
  const summary = presentPayments(invoice);
  const reversed = new Set(summary.entries.filter(row => row.reversed).map(row => row.id));
  const active = invoice.payments.find(row => row.camtDetailLinkId === link.id && !reversed.has(row.id));
  const bank = { id: link.id, sourceSha256: source.contentSha256, amount: source.amount, bookingDate: source.bookingDate };
  const eligibility = bankReceiptEligibility(summary, invoice.issueDate.toISOString().slice(0, 10), bank, true);
  const nearby = eligibility.canRecord && Boolean(reviewNearDateReceipts(summary, bank));
  const blockedReason = active ? 'already_recorded' : nearby ? 'near_date_receipt' : eligibility.blockedReason;
  const fingerprint = blockedReason === null ? sha256(JSON.stringify({ scope, linkId: link.id, bank, status: invoice.status, balance: summary.balanceAmount,
    ledger: invoice.payments.map(row => row.id) })) : null;
  return { invoice, data: { linkId: link.id, invoiceId: invoice.id, amount: source.amount, bookingDate: source.bookingDate, balanceAmount: summary.balanceAmount,
    balanceAfterAmount: blockedReason === null ? eligibility.balanceAfterAmount : null, blockedReason, fingerprint, activePaymentId: active?.id ?? null,
    canReverse: Boolean(active && !invoice.cancellationBooking) } };
}
type ReceiptReview = NonNullable<Awaited<ReturnType<typeof customerReceiptReview>>>['data'];

async function supplierPaymentReview(tx: Prisma.TransactionClient, scope: Scope, source: Evidence, link: BankCamtDetailLinkEvent | undefined, administrator: boolean, terms?: SupplierDiscountTerms) {
  if (source.type !== 'SUPPLIER' || link?.kind !== 'LINK' || !link.supplierInvoiceId) return null;
  const invoice = await tx.supplierInvoice.findFirst({ where: { organizationId: scope.organizationId, id: link.supplierInvoiceId },
    include: { supplier: { select: { name: true } }, originalDocument: {
      select: { sha256: true, payableConfirmations: { orderBy: { revision: 'desc' }, take: 1 } },
    }, bankPayments: { where: { reversedAt: null }, select: { id: true, camtDetailLinkId: true, invoiceVersion: true, paymentDate: true }, take: 1 } } });
  if (!invoice) throw new BankStatementError('management_document_not_found', 404);
  const amount = source.amount.slice(1);
  const original = invoice.originalDocument;
  const payable = original?.payableConfirmations[0];
  const confirmed = payable && payable.amount.gt(0) && payable.originalSha256 === original?.sha256 ? payable.amount : null;
  const active = invoice.bankPayments.find(row => row.camtDetailLinkId === link.id);
  const [sums, allocation] = await Promise.all([
    tx.supplierBankAllocationLine.aggregate({ where: { organizationId: scope.organizationId, supplierInvoiceId: invoice.id, allocation: { reversedAt: null } },
      _sum: { amount: true, discountAmount: true } }),
    tx.supplierBankAllocation.findFirst({ where: { organizationId: scope.organizationId, camtDetailLinkId: link.id, reversedAt: null },
      select: { id: true, lines: { select: { discountAmount: true } } } }),
  ]);
  const assigned = (sums._sum.amount ?? new Prisma.Decimal(0)).plus(sums._sum.discountAmount ?? 0);
  if ((active && allocation) || (assigned.gt(0) && (!confirmed || assigned.gt(confirmed))))
    throw new BankStatementError('bank_camt_supplier_payment_unavailable', 503);
  const open = invoice.status === 'PAID' ? new Prisma.Decimal(0) : confirmed?.minus(assigned) ?? null;
  const invoiceEligible = invoice.status === 'APPROVED' && !invoice.paidAt && invoice.currency === 'EUR' && !invoice.bankPayments.length;
  const discount = terms && !active && !allocation ? reviewSupplierDiscount({ terms, amount, payable: confirmed?.toFixed(2) ?? null,
    invoiceDate: invoice.invoiceDate.toISOString().slice(0, 10), paymentDate: source.bookingDate, invoiceEligible, previousPayment: assigned.gt(0) }) : null;
  let blockedReason = null;
  if (active || allocation) blockedReason = 'already_recorded' as const;
  else if (!administrator) blockedReason = 'admin_required' as const;
  else if (!invoiceEligible) blockedReason = 'invoice_not_recordable' as const;
  else if (!original || !payable || !confirmed) blockedReason = 'missing_evidence' as const;
  else if (!(await tx.$queryRaw<{ matches: boolean }[]>`SELECT supplier_camt_recipient_matches(${source.detail.name}, ${invoice.supplier.name}) AS "matches"`)[0]?.matches)
    blockedReason = 'recipient_mismatch' as const;
  else if (!open || open.lt(amount)) blockedReason = 'amount_mismatch' as const;
  else if (source.bookingDate < invoice.invoiceDate.toISOString().slice(0, 10) || source.bookingDate > berlinToday()) blockedReason = 'invalid_date' as const;
  else if (discount && discount.status !== 'matches') blockedReason = 'discount_not_applicable' as const;
  else if (!await procurementPaymentEnabled(tx, scope.organizationId)) blockedReason = 'procurement_not_active' as const;
  if (blockedReason === null) {
    const bytes = await tx.supplierInvoiceOriginal.findUnique({ where: { organizationId_supplierInvoiceId: { organizationId: scope.organizationId, supplierInvoiceId: invoice.id } },
      select: { sha256: true, byteSize: true, content: true } });
    if (!bytes || bytes.sha256 !== original?.sha256) blockedReason = 'missing_evidence';
    else {
      try { verifiedOriginal(bytes); }
      catch { blockedReason = 'missing_evidence'; }
    }
  }
  const plan = blockedReason === null && open ? !discount && assigned.eq(0) && open.eq(amount) ? 'FULL' as const : 'ALLOCATION' as const : null;
  const fingerprint = plan && payable ? sha256(JSON.stringify({ scope, linkId: link.id, contentSha256: source.contentSha256,
    sourceSha256: source.sourceSha256, invoiceVersion: invoice.version, payableRevision: payable.revision, originalSha256: payable.originalSha256,
    amount, bookingDate: source.bookingDate, supplier: invoice.supplier.name, open: open?.toFixed(2), discount, plan })) : null;
  return { invoice, payable, plan, data: { linkId: link.id, invoiceId: invoice.id, amount, bookingId: source.bookingId, bookingDate: source.bookingDate,
    payableAmount: confirmed?.toFixed(2) ?? null, openAmount: open?.toFixed(2) ?? null,
    openAfterAmount: plan ? open?.minus(amount).minus(discount?.discountAmount ?? 0).toFixed(2) ?? null : null,
    discount, bookedDiscountAmount: allocation?.lines[0]?.discountAmount?.toFixed(2) ?? null,
    blockedReason, fingerprint, activePaymentId: active?.id ?? null, activeAllocationId: allocation?.id ?? null,
    canReverse: Boolean(administrator && (allocation || (active && invoice.status === 'PAID' && invoice.version === active.invoiceVersion + 1
      && invoice.paidAt?.getTime() === active.paymentDate.getTime()))) } };
}
type SupplierReview = NonNullable<Awaited<ReturnType<typeof supplierPaymentReview>>>['data'];

function present(scope: Scope, source: Evidence, events: BankCamtDetailLinkEvent[], candidates: Candidate[], reviews: { receiptReview?: ReceiptReview; supplierReview?: SupplierReview } = {}) {
  return { schemaVersion: 1, ...scope, contentSha256: source.contentSha256, documentType: source.type, revision: events[0]?.revision ?? 0,
    candidates: candidates.slice(0, limit), candidatesTruncated: candidates.length > limit,
    ...reviews,
    history: events.map(event => ({ id: event.id, revision: event.revision, kind: event.kind, documentId: event.invoiceId ?? event.supplierInvoiceId,
      invoiceNumber: event.invoiceNumber, partyName: event.partyName, reason: event.reason, recordedBy: event.recordedBy, createdAt: event.createdAt.toISOString() })) };
}

function failure(error: unknown, res: Response) {
  if (error instanceof BankStatementError || error instanceof PaymentError) return res.status(error.status).json({ error: error.code });
  if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2003', 'P2034'].includes(error.code)) return res.status(409).json({ error: 'bank_camt_detail_conflict' });
  console.warn('bank_camt_detail_unavailable', { category: error instanceof Prisma.PrismaClientKnownRequestError ? error.code : error instanceof Error ? error.name : 'unknown' });
  return res.status(503).json({ error: 'bank_camt_detail_unavailable' });
}

router.get(path, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const scope = routeScope(req);
    if (Object.keys(req.query).some(key => key !== 'invoiceNumber')) throw invalid();
    const number = req.query.invoiceNumber === undefined ? null : readText(req.query.invoiceNumber, 128);
    const data = await db.$transaction(async tx => {
      await actor(tx, req);
      const source = await evidence(tx, scope);
      const events = await history(tx, scope);
      const candidates = events[0]?.kind === 'LINK' ? [] : await documents(tx, scope.organizationId, source, {
        references: number ? [number] : bankPurposeReferences(source.detail.purpose),
      });
      const receipt = await customerReceiptReview(tx, scope, source, events[0]);
      const supplier = await supplierPaymentReview(tx, scope, source, events[0], req.actorRole === 'ADMIN');
      return present(scope, source, events, candidates, { receiptReview: receipt?.data, supplierReview: supplier?.data });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15000 });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});

router.post(path, requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const scope = routeScope(req);
    if (Object.keys(req.query).length) throw invalid();
    const input = writeInput(req.body);
    const data = await db.$transaction(async tx => {
      const recordedBy = await actor(tx, req);
      // Serialize writes for the same bank entry. The database enforces the revision chain as well.
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId" = ${scope.organizationId} AND "id" = ${scope.entryId} FOR UPDATE`);
      const source = await evidence(tx, scope);
      const events = await history(tx, scope);
      const latest = events[0];
      const revision = latest?.revision ?? 0;
      if (revision !== input.expectedRevision || source.contentSha256 !== input.expectedContentSha256
        || (input.kind === 'UNLINK') !== (latest?.kind === 'LINK')) throw new BankStatementError('bank_camt_detail_conflict', 409);

      let target: Pick<BankCamtDetailLinkEvent, 'invoiceId' | 'supplierInvoiceId' | 'invoiceNumber' | 'partyName'>;
      if (input.kind === 'UNLINK') {
        if (await tx.invoicePayment.findFirst({ where: { organizationId: scope.organizationId, camtDetailLinkId: latest.id, reversals: { none: {} } }, select: { id: true } }))
          throw new BankStatementError('bank_camt_receipt_reverse_first', 409);
        if (await tx.supplierBankPayment.findFirst({ where: { organizationId: scope.organizationId, camtDetailLinkId: latest.id, reversedAt: null }, select: { id: true } }))
          throw new BankStatementError('bank_camt_supplier_payment_reverse_first', 409);
        if (await tx.supplierBankAllocation.findFirst({ where: { organizationId: scope.organizationId, camtDetailLinkId: latest.id, reversedAt: null }, select: { id: true } }))
          throw new BankStatementError('bank_camt_supplier_payment_reverse_first', 409);
        target = { invoiceId: latest.invoiceId, supplierInvoiceId: latest.supplierInvoiceId, invoiceNumber: latest.invoiceNumber, partyName: latest.partyName };
      } else {
        const [document] = await documents(tx, scope.organizationId, source, { id: input.documentId });
        if (!document || document.sha256 !== input.expectedTargetSha256) throw new BankStatementError('bank_camt_detail_target_changed', 409);
        target = { invoiceId: source.type === 'CUSTOMER' ? document.id : null, supplierInvoiceId: source.type === 'SUPPLIER' ? document.id : null,
          invoiceNumber: document.invoiceNumber, partyName: document.partyName };
      }
      const event = await tx.bankCamtDetailLinkEvent.create({ data: { ...scope, ...target, revision: revision + 1, kind: input.kind, reason: input.reason, recordedBy } });
      const candidates = input.kind === 'UNLINK' ? await documents(tx, scope.organizationId, source, { references: bankPurposeReferences(source.detail.purpose) }) : [];
      const receipt = await customerReceiptReview(tx, scope, source, event);
      const supplier = await supplierPaymentReview(tx, scope, source, event, req.actorRole === 'ADMIN');
      return present(scope, source, [event, ...events.slice(0, limit - 1)], candidates, { receiptReview: receipt?.data, supplierReview: supplier?.data });
    }, { timeout: 15000 });
    return res.status(201).json({ data });
  } catch (error) { return failure(error, res); }
});

router.post(detailPath + '/receipts', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const scope = routeScope(req);
    const { organizationId, entryId } = scope;
    if (Object.keys(req.query).length) throw invalid();
    const { confirmation, linkId, fingerprint, idempotencyKey, reason } = paymentInput(req.body, 'BOOK_CAMT_CUSTOMER_RECEIPT', 1000);
    const result = await db.$transaction(async tx => {
      const recordedBy = await actor(tx, req);
      const link = await tx.bankCamtDetailLinkEvent.findFirst({ where: { ...scope, id: linkId, kind: 'LINK' }, select: { invoiceId: true } });
      if (!link?.invoiceId) throw new BankStatementError('bank_camt_receipt_unavailable', 409);
      const invoiceId = link.invoiceId;
      await tx.$queryRaw`SELECT "id" FROM "Invoice" WHERE "organizationId" = ${organizationId} AND "id" = ${invoiceId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId" = ${organizationId} AND "id" = ${entryId} FOR UPDATE`;
      const source = await evidence(tx, scope);
      const events = await history(tx, scope);
      if (events[0]?.id !== linkId) throw new BankStatementError('bank_camt_receipt_unavailable', 409);
      const review = await customerReceiptReview(tx, scope, source, events[0]);
      if (!review) throw new BankStatementError('bank_camt_receipt_unavailable', 409);
      const requestHash = sha256(JSON.stringify({ scope, confirmation, linkId, fingerprint, recordedBy, reason }));
      const existing = await tx.invoicePayment.findUnique({ where: { organizationId_idempotencyKey: { organizationId, idempotencyKey } } });
      if (existing) {
        if (existing.camtDetailLinkId !== linkId || existing.requestHash !== requestHash || review.data.activePaymentId !== existing.id)
          throw new BankStatementError('bank_camt_receipt_conflict', 409);
        return { data: present(scope, source, events, [], { receiptReview: review.data }), replayed: true };
      }
      if (review.data.fingerprint !== fingerprint || review.data.blockedReason) throw new BankStatementError('bank_camt_receipt_conflict', 409);
      const payment = await tx.invoicePayment.create({ data: { organizationId, invoiceId, kind: 'RECEIPT', camtDetailLinkId: linkId, amount: source.amount,
        paymentDate: new Date(source.bookingDate), method: 'BANK_TRANSFER', reference: `CAMT ${source.bookingId} / ${scope.detailNumber}`, note: reason, recordedBy, idempotencyKey, requestHash } });
      const { balance } = invoicePaymentBalance(review.invoice, [...review.invoice.payments, payment]);
      const status = balance.eq(0) ? 'PAID' : review.invoice.dueDate.toISOString().slice(0, 10) < berlinToday() ? 'OVERDUE' : 'SENT';
      await tx.invoice.update({ where: { id: invoiceId }, data: { status } });
      await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
      const saved = await customerReceiptReview(tx, scope, source, events[0]);
      if (saved?.data.activePaymentId !== payment.id) throw new BankStatementError('bank_camt_receipt_unavailable', 503);
      return { data: present(scope, source, events, [], { receiptReview: saved.data }), replayed: false };
    }, { timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json(result);
  } catch (error) { return failure(error, res); }
});

router.post(detailPath + '/supplier-payment-review', requireInvoiceRole('ADMIN', 'MANAGER'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const scope = routeScope(req);
    if (Object.keys(req.query).length || !req.body || typeof req.body !== 'object' || Array.isArray(req.body)
      || Object.keys(req.body).some(key => !['linkId', 'discount'].includes(key)) || !bankMatchIdValid(req.body.linkId)) throw invalid();
    const discount = parseSupplierDiscountTerms(req.body.discount);
    const data = await db.$transaction(async tx => {
      await actor(tx, req);
      const source = await evidence(tx, scope);
      const events = await history(tx, scope);
      if (events[0]?.id !== req.body.linkId) throw new BankStatementError('bank_camt_supplier_payment_unavailable', 409);
      const review = await supplierPaymentReview(tx, scope, source, events[0], req.actorRole === 'ADMIN', discount);
      if (!review) throw new BankStatementError('bank_camt_supplier_payment_unavailable', 409);
      return present(scope, source, events, [], { supplierReview: review.data });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead, timeout: 15000 });
    return res.json({ data });
  } catch (error) { return failure(error, res); }
});

router.post(detailPath + '/supplier-payments', requireInvoiceRole('ADMIN'), async (req: OrganizationRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const scope = routeScope(req);
    const { organizationId, entryId } = scope;
    if (Object.keys(req.query).length) throw invalid();
    const { confirmation, linkId, fingerprint, idempotencyKey, reason, discount } = paymentInput(req.body, 'BOOK_CAMT_SUPPLIER_PAYMENT', 500, true);
    const result = await db.$transaction(async tx => {
      const bookedBy = await actor(tx, req);
      const link = await tx.bankCamtDetailLinkEvent.findFirst({ where: { ...scope, id: linkId, kind: 'LINK' }, select: { supplierInvoiceId: true } });
      if (!link?.supplierInvoiceId) throw new BankStatementError('bank_camt_supplier_payment_unavailable', 409);
      const supplierInvoiceId = link.supplierInvoiceId;
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${organizationId}), 731001)::text AS "lock"`;
      await tx.$queryRaw`SELECT "id" FROM "SupplierInvoice" WHERE "organizationId" = ${organizationId} AND "id" = ${supplierInvoiceId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "BankStatementEntry" WHERE "organizationId" = ${organizationId} AND "id" = ${entryId} FOR UPDATE`;
      const source = await evidence(tx, scope);
      const events = await history(tx, scope);
      if (events[0]?.id !== linkId) throw new BankStatementError('bank_camt_supplier_payment_unavailable', 409);
      const review = await supplierPaymentReview(tx, scope, source, events[0], true, discount);
      if (!review) throw new BankStatementError('bank_camt_supplier_payment_unavailable', 409);
      const camtRequestHash = sha256(JSON.stringify({ scope, confirmation, linkId, fingerprint, bookedBy, reason }));
      const existing = await tx.supplierBankPayment.findUnique({ where: { organizationId_bookingKey: { organizationId, bookingKey: idempotencyKey } } });
      const existingAllocation = await tx.supplierBankAllocation.findUnique({ where: { organizationId_bookingKey: { organizationId, bookingKey: idempotencyKey } }, include: { lines: true } });
      if (existing || existingAllocation) {
        const priorLine = existingAllocation?.lines[0];
        const matchesDiscount = discount ? priorLine?.discountPercent?.eq(discount.percent) && priorLine.discountBase?.eq(discount.baseAmount)
          && priorLine.discountDeadline?.toISOString().slice(0, 10) === discount.deadline : priorLine?.discountAmount == null;
        if ((existing && existingAllocation) || (existing && (discount || existing.camtDetailLinkId !== linkId
          || existing.camtRequestHash !== camtRequestHash || review.data.activePaymentId !== existing.id))
          || (existingAllocation && (existingAllocation.camtDetailLinkId !== linkId || existingAllocation.bookedBy !== bookedBy
            || existingAllocation.fingerprint !== fingerprint || existingAllocation.camtReason !== reason
            || review.data.activeAllocationId !== existingAllocation.id || !matchesDiscount)))
          throw new BankStatementError('bank_camt_supplier_payment_conflict', 409);
        return { data: present(scope, source, events, [], { supplierReview: review.data }), replayed: true };
      }
      if (review.data.fingerprint !== fingerprint || review.data.blockedReason || !review.payable || !review.plan)
        throw new BankStatementError('bank_camt_supplier_payment_conflict', 409);
      const { amount } = review.data;
      const payableRevision = review.payable.revision;
      let recordedId: string;
      if (review.plan === 'FULL') {
        const payment = await tx.supplierBankPayment.create({ data: { organizationId, entryId, supplierInvoiceId, camtDetailLinkId: linkId, camtRequestHash, camtReason: reason,
          payableRevision, amount, paymentDate: new Date(source.bookingDate), sourceSha256: source.sourceSha256,
          invoiceVersion: review.invoice.version, bookedBy, bookingKey: idempotencyKey } });
        recordedId = payment.id;
      } else {
        const header = await tx.supplierBankAllocation.create({ data: { organizationId, entryId, amount, camtDetailLinkId: linkId, camtReason: reason,
          sourceSha256: source.sourceSha256, fingerprint, bookedBy, bookingKey: idempotencyKey } });
        await tx.supplierBankAllocationLine.create({ data: { organizationId, allocationId: header.id, supplierInvoiceId, payableRevision, amount,
          ...(discount && review.data.discount?.discountAmount ? { discountAmount: review.data.discount.discountAmount, discountPercent: discount.percent,
            discountBase: discount.baseAmount, discountDeadline: new Date(discount.deadline) } : {}) } });
        await tx.$executeRaw`SET CONSTRAINTS ALL IMMEDIATE`;
        recordedId = header.id;
      }
      const saved = await supplierPaymentReview(tx, scope, source, events[0], true);
      if ((saved?.data.activePaymentId ?? saved?.data.activeAllocationId) !== recordedId || !saved) throw new BankStatementError('bank_camt_supplier_payment_unavailable', 503);
      return { data: present(scope, source, events, [], { supplierReview: saved.data }), replayed: false };
    }, { timeout: 15000 });
    return res.status(result.replayed ? 200 : 201).json(result);
  } catch (error) { return failure(error, res); }
});

export default router;
