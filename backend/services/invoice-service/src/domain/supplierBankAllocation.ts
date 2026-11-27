import { Prisma } from '@bauplan/database';
import { BankStatementError, sha256 } from './bankStatement';
import { bankMatchIdValid } from './bankPaymentMatching';
import { bankRecipientMatches } from './supplierBankReview';
import { parseSupplierDiscountTerms, reviewSupplierDiscount, type SupplierDiscountTerms } from './supplierDiscountReview';

const invalid = (): never => { throw new BankStatementError('supplier_bank_allocation_input_invalid'); };
const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function parseSupplierAllocationReview(value: unknown, allowDiscount = true) {
  if (!isObject(value) || Object.keys(value).some(key => !['allocations', 'expectedSourceSha256', 'confirmation', 'discountBooking'].includes(key))
    || (value.discountBooking !== undefined && value.discountBooking !== true)
    || value.confirmation !== 'CHECK_SUPPLIER_BANK_ALLOCATION' || typeof value.expectedSourceSha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.expectedSourceSha256)
    || !Array.isArray(value.allocations) || value.allocations.length < 1 || value.allocations.length > 20) return invalid();
  const allocations = value.allocations.map(row => {
    if (!isObject(row) || Object.keys(row).some(key => key !== 'invoiceId' && key !== 'amount' && (!allowDiscount || key !== 'discount')) || !bankMatchIdValid(row.invoiceId)
      || typeof row.amount !== 'string' || !/^(?:0|[1-9]\d{0,15})\.\d{2}$/.test(row.amount) || row.amount === '0.00') return invalid();
    return { invoiceId: row.invoiceId, amount: row.amount, ...(row.discount !== undefined ? { discount: parseSupplierDiscountTerms(row.discount) } : {}) };
  });
  if (new Set(allocations.map(row => row.invoiceId)).size !== allocations.length) return invalid();
  return { allocations, expectedSourceSha256: value.expectedSourceSha256, discountBooking: value.discountBooking === true };
}

type InvoiceForAllocation = {
  id: string; invoiceNumber: string; supplierId: string; supplierName: string; status: string; currency: string; invoiceDate: string;
  alreadyPaid: boolean; originalAvailable: boolean; confirmedAmount: Prisma.Decimal | null; assignedAmount: Prisma.Decimal;
  payableRevision: number | null; version: number;
};

function allocationIssue(invoice: InvoiceForAllocation, amount: string, paymentDate: string, recipient: string) {
  if (invoice.currency !== 'EUR') return 'other_currency';
  if (invoice.alreadyPaid) return 'already_paid';
  if (invoice.status !== 'APPROVED') return 'not_approved';
  if (!invoice.originalAvailable) return 'original_missing';
  if (!invoice.confirmedAmount) return 'payable_unconfirmed';
  if (!bankRecipientMatches(recipient, invoice.supplierName)) return 'recipient_mismatch';
  if (paymentDate < invoice.invoiceDate) return 'before_invoice';
  return invoice.confirmedAmount.minus(invoice.assignedAmount).lt(amount) ? 'exceeds_open' : null;
}

function inspectAllocationRow(invoice: InvoiceForAllocation, amount: string, paymentDate: string, recipient: string, discount?: SupplierDiscountTerms) {
  const issue = allocationIssue(invoice, amount, paymentDate, recipient);
  const open = invoice.confirmedAmount?.minus(invoice.assignedAmount);
  return { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber, supplierName: invoice.supplierName, amount,
    openAmount: invoice.currency !== 'EUR' ? null : invoice.alreadyPaid ? '0.00' : invoice.status === 'APPROVED' ? open?.toFixed(2) ?? null : null,
    openAfterAmount: issue === null ? open?.minus(amount).toFixed(2) ?? null : null, issue,
    ...(discount ? { discount: reviewSupplierDiscount({ terms: discount, amount, payable: invoice.confirmedAmount?.toFixed(2) ?? null,
      invoiceDate: invoice.invoiceDate, paymentDate, invoiceEligible: issue === null || issue === 'exceeds_open', previousPayment: invoice.assignedAmount.gt(0) }) } : {}) };
}

export function reviewSupplierAllocation(input: {
  organizationId: string; entryId: string; sourceSha256: string; paymentDate: string; recipient: string; bankAmount: string;
  allocations: { invoice: InvoiceForAllocation; amount: string; discount?: SupplierDiscountTerms }[];
}) {
  const rows = input.allocations.map(({ invoice, amount, discount }) => inspectAllocationRow(invoice, amount, input.paymentDate, input.recipient, discount));
  const total = rows.reduce((sum, row) => sum.plus(row.amount), new Prisma.Decimal(0));
  const sameSupplier = new Set(input.allocations.map(row => row.invoice.supplierId)).size === 1;
  const canAssess = sameSupplier && rows.every(row => row.issue === null);
  const openAfter = canAssess ? rows.reduce((sum, row) => sum.plus(row.openAfterAmount!), new Prisma.Decimal(0)).toFixed(2) : null;
  const bankDifference = new Prisma.Decimal(input.bankAmount).minus(total).toFixed(2);
  const fingerprint = sha256(JSON.stringify({ organizationId: input.organizationId, entryId: input.entryId, sourceSha256: input.sourceSha256, paymentDate: input.paymentDate,
    bankAmount: input.bankAmount, sameSupplier, rows, versions: input.allocations.map(({ invoice }) => [invoice.supplierId, invoice.version, invoice.payableRevision]) }));
  return { schemaVersion: 1, organizationId: input.organizationId, entryId: input.entryId, sourceSha256: input.sourceSha256, paymentDate: input.paymentDate,
    bankAmount: input.bankAmount, allocatedAmount: total.toFixed(2), bankDifference,
    sameSupplier, openAfterAmount: openAfter, rows, fingerprint, eligible: canAssess && bankDifference === '0.00' && rows.every(row => !row.discount || row.discount.status === 'matches') };
}

export function parseSupplierAllocationBooking(value: unknown) {
  if (!isObject(value) || Object.keys(value).some(key => !['confirmation', 'allocations', 'expectedSourceSha256', 'expectedFingerprint', 'idempotencyKey'].includes(key))
    || (value.confirmation !== 'BOOK_SUPPLIER_BANK_ALLOCATION' && value.confirmation !== 'BOOK_SUPPLIER_BANK_ALLOCATION_WITH_DISCOUNT')
    || typeof value.expectedFingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(value.expectedFingerprint)
    || !bankMatchIdValid(value.idempotencyKey)) return invalid();
  const withDiscount = value.confirmation === 'BOOK_SUPPLIER_BANK_ALLOCATION_WITH_DISCOUNT';
  const review = parseSupplierAllocationReview({ allocations: value.allocations, expectedSourceSha256: value.expectedSourceSha256, confirmation: 'CHECK_SUPPLIER_BANK_ALLOCATION' }, withDiscount);
  if (withDiscount && !review.allocations.some(row => row.discount)) return invalid();
  return { ...review,
    expectedFingerprint: value.expectedFingerprint, idempotencyKey: value.idempotencyKey };
}

export const supplierAllocationInclude = {
  entry: { select: { bookingId: true, bookingDate: true } },
  camtDetailLink: { select: { detailNumber: true } },
  booker: { select: { firstName: true, lastName: true, email: true } },
  reverser: { select: { firstName: true, lastName: true, email: true } },
  lines: { orderBy: { supplierInvoiceId: 'asc' }, include: { invoice: { select: { number: true, invoiceNumber: true } } } },
} satisfies Prisma.SupplierBankAllocationInclude;

function actorName(actor: { firstName: string | null; lastName: string | null; email: string }) {
  return [actor.firstName, actor.lastName].filter(Boolean).join(' ').trim() || actor.email;
}

export function presentSupplierAllocation(row: Prisma.SupplierBankAllocationGetPayload<{ include: typeof supplierAllocationInclude }>) {
  return { id: row.id, entryId: row.entryId, bookingId: row.entry.bookingId, amount: row.amount.toFixed(2), paymentDate: row.entry.bookingDate.toISOString().slice(0, 10),
    bookedAt: row.bookedAt.toISOString(), bookedBy: actorName(row.booker),
    ...(row.camtDetailLink ? { camtDetailNumber: row.camtDetailLink.detailNumber, bookingReason: row.camtReason } : {}),
    reversal: row.reversedAt && row.reverser && row.reversalReason ? { reversedAt: row.reversedAt.toISOString(), reversedBy: actorName(row.reverser), reason: row.reversalReason } : null,
    lines: row.lines.map(line => ({ invoiceId: line.supplierInvoiceId, invoiceNumber: line.invoice.number, supplierInvoiceNumber: line.invoice.invoiceNumber, amount: line.amount.toFixed(2),
      ...(line.discountAmount && line.discountPercent && line.discountBase && line.discountDeadline ? { discount: { amount: line.discountAmount.toFixed(2),
        percent: line.discountPercent.toFixed(2), baseAmount: line.discountBase.toFixed(2), deadline: line.discountDeadline.toISOString().slice(0, 10) } } : {}) })) };
}
