import { Prisma } from '@bauplan/database';
import { BANK_PAYMENT_EXPORT_COLUMNS, BANK_PAYMENT_EXPORT_LIMIT } from '@bauplan/common';
import { managementReportCalendar, parseReportYear } from './managementReport';

const fields = ['customerReceipts', 'customerRefunds', 'supplierPayments', 'supplierDiscounts'] as const;
type BankTotals = Record<typeof fields[number], Prisma.Decimal>;
type BankMonth = BankTotals & { month: string };
const empty = (): BankTotals => ({ customerReceipts: new Prisma.Decimal(0), customerRefunds: new Prisma.Decimal(0), supplierPayments: new Prisma.Decimal(0), supplierDiscounts: new Prisma.Decimal(0) });
const serialise = (row: BankTotals) => ({
  customerReceipts: row.customerReceipts.toFixed(2), customerRefunds: row.customerRefunds.toFixed(2),
  supplierPayments: row.supplierPayments.toFixed(2), supplierDiscounts: row.supplierDiscounts.toFixed(2),
});

export function buildBankPaymentSummary(year: number, records: BankMonth[]) {
  const byMonth = new Map(records.map(record => [record.month, record]));
  const monthInReport = new RegExp(`^(?:${year - 1}|${year})-(?:0[1-9]|1[0-2])$`);
  if (byMonth.size !== records.length || records.some(record =>
    !monthInReport.test(record.month)
    || fields.some(key => !record[key].isFinite() || record[key].lt(0) || record[key].decimalPlaces() > 2))) {
    throw new Error('management_bank_amount_invalid');
  }
  function period(periodYear: number) {
    const totals = empty();
    const months = Array.from({ length: 12 }, (_, index) => {
      const month = `${periodYear}-${String(index + 1).padStart(2, '0')}`;
      const amounts = byMonth.get(month) ?? empty();
      for (const field of fields) totals[field] = totals[field].plus(amounts[field]);
      return { month, ...serialise(amounts) };
    });
    return { months, totals: serialise(totals) };
  }
  const current = period(year), previous = period(year - 1);
  return { source: 'confirmed_bank_payments' as const, months: current.months, previousMonths: previous.months,
    yearTotals: current.totals, previousYearTotals: previous.totals };
}

type DateRange = { from: string; through: string };
const bankDateFilter = (ranges: DateRange[]) =>
  Prisma.join(ranges.map(({ from, through }) => Prisma.sql`"bookingDate" BETWEEN ${from}::date AND ${through}::date`), ' OR ');

function bankMovements(organizationId: string, filter: Prisma.Sql) {
  return Prisma.sql`
    WITH bank AS (
      SELECT "organizationId", "id", "bookingId", "bookingDate", "amount" FROM "BankStatementEntry"
      WHERE "organizationId" = ${organizationId} AND "currency" = 'EUR' AND (${filter})
    ), receipts AS (
      SELECT b."id" AS "entryId", b."bookingDate", p."id", NULL::int AS "detailNumber"
      FROM bank b JOIN "InvoicePayment" p ON p."organizationId" = b."organizationId" AND p."sourceBankEntryId" = b."id"
      WHERE b."amount" > 0
      UNION ALL
      SELECT b."id" AS "entryId", b."bookingDate", p."id", NULL::int AS "detailNumber"
      FROM bank b JOIN "BankReceiptAllocation" a ON a."organizationId" = b."organizationId" AND a."entryId" = b."id" AND a."kind" = 'BOOK'
        JOIN "InvoicePayment" p ON p."organizationId" = a."organizationId" AND p."allocationId" = a."id"
      WHERE b."amount" > 0
      UNION ALL
      SELECT b."id" AS "entryId", b."bookingDate", p."id", l."detailNumber"
      FROM bank b JOIN "BankCamtDetailLinkEvent" l ON l."organizationId" = b."organizationId" AND l."entryId" = b."id"
        JOIN "InvoicePayment" p ON p."organizationId" = l."organizationId" AND p."camtDetailLinkId" = l."id"
      WHERE b."amount" > 0
      UNION ALL
      SELECT b."id" AS "entryId", b."bookingDate", p."id", NULL::int AS "detailNumber"
      FROM bank b JOIN "BankPaymentMatchEvent" e ON e."organizationId" = b."organizationId" AND e."entryId" = b."id" AND e."kind" = 'LINK'
        JOIN "InvoicePayment" p ON p."organizationId" = e."organizationId" AND p."invoiceId" = e."invoiceId" AND p."id" = e."paymentId"
      WHERE b."amount" > 0 AND p."sourceBankEntryId" IS NULL AND p."allocationId" IS NULL AND p."camtDetailLinkId" IS NULL
        AND NOT EXISTS (SELECT 1 FROM "BankPaymentMatchEvent" r WHERE r."reversalOfId" = e."id")
    ), refunds AS (
      SELECT b."id" AS "entryId", b."bookingDate", p."id", NULL::int AS "detailNumber"
      FROM bank b JOIN "InvoiceRefund" p ON p."organizationId" = b."organizationId" AND p."sourceBankEntryId" = b."id"
      WHERE b."amount" < 0
      UNION ALL
      SELECT b."id" AS "entryId", b."bookingDate", p."id", NULL::int AS "detailNumber"
      FROM bank b JOIN "BankRefundAllocation" a ON a."organizationId" = b."organizationId" AND a."entryId" = b."id" AND a."kind" = 'BOOK'
        JOIN "InvoiceRefund" p ON p."organizationId" = a."organizationId" AND p."allocationId" = a."id"
      WHERE b."amount" < 0
      UNION ALL
      SELECT b."id" AS "entryId", b."bookingDate", p."id", NULL::int AS "detailNumber"
      FROM bank b JOIN "BankRefundMatchEvent" e ON e."organizationId" = b."organizationId" AND e."entryId" = b."id" AND e."kind" = 'LINK'
        JOIN "InvoiceRefund" p ON p."organizationId" = e."organizationId" AND p."invoiceId" = e."invoiceId" AND p."id" = e."refundId"
      WHERE b."amount" < 0 AND p."sourceBankEntryId" IS NULL AND p."allocationId" IS NULL
        AND NOT EXISTS (SELECT 1 FROM "BankRefundMatchEvent" r WHERE r."reversalOfId" = e."id")
    ), movements AS (
      SELECT 'receipt:' || p."id" AS id, r."entryId", r."bookingDate", r."detailNumber", p."invoiceId", 'receipt' AS kind, p."amount", 0::numeric AS discount
      FROM receipts r JOIN "InvoicePayment" p ON p."organizationId" = ${organizationId} AND p."id" = r."id"
      WHERE p."kind" = 'RECEIPT' AND p."method" = 'BANK_TRANSFER'
        AND NOT EXISTS (SELECT 1 FROM "InvoicePayment" correction WHERE correction."reversalOfId" = p."id")
      UNION ALL
      SELECT 'refund:' || p."id", r."entryId", r."bookingDate", r."detailNumber", p."invoiceId", 'refund', p."amount", 0::numeric
      FROM refunds r JOIN "InvoiceRefund" p ON p."organizationId" = ${organizationId} AND p."id" = r."id"
      WHERE p."kind" = 'REFUND' AND p."method" = 'BANK_TRANSFER'
        AND NOT EXISTS (SELECT 1 FROM "InvoiceRefund" correction WHERE correction."reversalOfId" = p."id")
      UNION ALL
      SELECT 'supplier-payment:' || p."id", b."id", b."bookingDate", source."detailNumber", p."supplierInvoiceId", 'supplier', p."amount", 0::numeric
      FROM bank b JOIN "SupplierBankPayment" p ON p."organizationId" = b."organizationId" AND p."entryId" = b."id"
        LEFT JOIN "BankCamtDetailLinkEvent" source ON source."organizationId" = p."organizationId" AND source."id" = p."camtDetailLinkId"
      WHERE b."amount" < 0 AND p."reversedAt" IS NULL
      UNION ALL
      SELECT 'supplier-allocation:' || a."id" || ':' || l."supplierInvoiceId", b."id", b."bookingDate", source."detailNumber", l."supplierInvoiceId",
        'supplier', l."amount", COALESCE(l."discountAmount", 0)
      FROM bank b JOIN "SupplierBankAllocation" a ON a."organizationId" = b."organizationId" AND a."entryId" = b."id"
        JOIN "SupplierBankAllocationLine" l ON l."organizationId" = a."organizationId" AND l."allocationId" = a."id"
        LEFT JOIN "BankCamtDetailLinkEvent" source ON source."organizationId" = a."organizationId" AND source."id" = a."camtDetailLinkId"
      WHERE b."amount" < 0 AND a."reversedAt" IS NULL
    )`;
}

export async function readManagementBankPayments(tx: Prisma.TransactionClient, organizationId: string, year: number, now: Date) {
  const { periodCutoffDate, previousPeriodCutoffDate } = managementReportCalendar(year, now);
  const records = await tx.$queryRaw<BankMonth[]>`
    ${bankMovements(organizationId, bankDateFilter([
      { from: year + '-01-01', through: periodCutoffDate },
      { from: (year - 1) + '-01-01', through: previousPeriodCutoffDate },
    ]))}
    SELECT to_char("bookingDate", 'YYYY-MM') AS month,
      COALESCE(sum("amount") FILTER (WHERE kind = 'receipt'), 0) AS "customerReceipts",
      COALESCE(sum("amount") FILTER (WHERE kind = 'refund'), 0) AS "customerRefunds",
      COALESCE(sum("amount") FILTER (WHERE kind = 'supplier'), 0) AS "supplierPayments",
      sum(discount) AS "supplierDiscounts"
    FROM movements GROUP BY to_char("bookingDate", 'YYYY-MM') ORDER BY month`;
  return buildBankPaymentSummary(year, records);
}

const evidencePageSize = 50;
const kindMap = { customerReceipts: 'receipt', customerRefunds: 'refund', supplierPayments: 'supplier', supplierDiscounts: 'supplier' } as const;
type EvidenceKind = keyof typeof kindMap;

export function parseBankEvidenceQuery(query: Record<string, unknown>, now: Date) {
  if (Object.keys(query).some(key => !['year', 'month', 'kind', 'page', 'period'].includes(key))) return null;
  const year = parseReportYear(query.year);
  if (year === null) return null;
  const calendar = managementReportCalendar(year, now);
  if (year > Number(calendar.today.slice(0, 4))) return null;
  const { kind, period = 'current' } = query;
  if (typeof kind !== 'string' || !fields.includes(kind as EvidenceKind) || (period !== 'current' && period !== 'previous')) return null;
  if (query.month !== undefined && (typeof query.month !== 'string' || !/^(?:[1-9]|1[0-2])$/.test(query.month))) return null;
  if (query.page !== undefined && (typeof query.page !== 'string' || !/^(?:0|[1-9][0-9]{0,5})$/.test(query.page))) return null;
  const month = query.month === undefined ? null : Number(query.month);
  const displayYear = period === 'previous' ? year - 1 : year;
  const cutoff = period === 'previous' ? calendar.previousPeriodCutoffDate : calendar.periodCutoffDate;
  const from = `${displayYear}-${String(month ?? 1).padStart(2, '0')}-01`;
  const monthEnd = new Date(Date.UTC(displayYear, month ?? 12, 0)).toISOString().slice(0, 10);
  const through = monthEnd < cutoff ? monthEnd : cutoff;
  return { year, month, period, kind: kind as EvidenceKind, page: Number(query.page ?? 0), from, through, today: calendar.today };
}
type EvidenceQuery = NonNullable<ReturnType<typeof parseBankEvidenceQuery>>;

type EvidenceRow = {
  totalCount: bigint; totalAmount: Prisma.Decimal; id: string | null; entryId: string | null; bookingId: string | null; bookingDate: Date | null;
  invoiceId: string | null; number: string | null; reference: string | null; partnerName: string | null; detailNumber: number | null;
  amount: Prisma.Decimal | null; discount: Prisma.Decimal | null;
};
const validAmount = (amount: Prisma.Decimal) => amount.isFinite() && amount.gte(0) && amount.decimalPlaces() <= 2;

async function loadBankEvidence(tx: Prisma.TransactionClient, organizationId: string, query: EvidenceQuery, offset: number, limit: number) {
  const metric = query.kind === 'supplierDiscounts' ? Prisma.sql`discount` : Prisma.sql`"amount"`;
  const supplier = kindMap[query.kind] === 'supplier';
  const documents = supplier ? Prisma.sql`LEFT JOIN "SupplierInvoice" i ON i."organizationId" = ${organizationId} AND i."id" = p."invoiceId"
    LEFT JOIN "Supplier" partner ON partner."organizationId" = i."organizationId" AND partner."id" = i."supplierId"`
    : Prisma.sql`LEFT JOIN "Invoice" i ON i."organizationId" = ${organizationId} AND i."id" = p."invoiceId"
    LEFT JOIN "BusinessPartner" partner ON partner."organizationId" = i."organizationId" AND partner."id" = i."customerId"`;
  const reference = supplier ? Prisma.sql`i."invoiceNumber"` : Prisma.sql`NULL::text`;
  const partnerName = supplier ? Prisma.sql`partner."name"` : Prisma.sql`COALESCE(NULLIF(partner."displayName", ''), partner."legalName")`;
  const rows = await tx.$queryRaw<EvidenceRow[]>`
    ${bankMovements(organizationId, bankDateFilter([query]))}, filtered AS (
      SELECT *, ${metric} AS metric FROM movements WHERE kind = ${kindMap[query.kind]} AND ${metric} > 0
    ), totals AS (
      SELECT count(*) AS "totalCount", COALESCE(sum(metric), 0) AS "totalAmount" FROM filtered
    ), page_rows AS (
      SELECT * FROM filtered ORDER BY "bookingDate" DESC, id ASC LIMIT ${limit} OFFSET ${offset}
    )
    SELECT t.*, p.id, p."entryId", b."bookingId", p."bookingDate", p."invoiceId", p."detailNumber",
      i."number", ${reference} AS reference, ${partnerName} AS "partnerName", p."amount", p.discount
    FROM totals t LEFT JOIN page_rows p ON true
      LEFT JOIN bank b ON b."id" = p."entryId"
      ${documents}
    ORDER BY p."bookingDate" DESC, p.id ASC`;
  const total = rows[0];
  if (!total || !validAmount(total.totalAmount)) throw new Error('management_bank_evidence_invalid');
  const totalCount = Number(total.totalCount);
  if (!Number.isSafeInteger(totalCount) || totalCount < 0) throw new Error('management_bank_evidence_invalid');
  const entries = rows.flatMap(row => {
    if (row.id === null) return [];
    if (!row.entryId || !row.bookingId || !row.bookingDate || !row.invoiceId || !row.number || row.partnerName === null
      || !row.amount || !row.discount || !validAmount(row.amount) || !validAmount(row.discount)) throw new Error('management_bank_evidence_invalid');
    return [{ id: row.id, entryId: row.entryId, bookingId: row.bookingId, bookingDate: row.bookingDate.toISOString().slice(0, 10), detailNumber: row.detailNumber,
      invoiceId: row.invoiceId, number: row.number, reference: row.reference, partnerName: row.partnerName,
      amount: row.amount.toFixed(2), discountAmount: row.discount.toFixed(2) }];
  });
  if (entries.length !== Math.min(limit, Math.max(0, totalCount - offset))) throw new Error('management_bank_evidence_invalid');
  return { entries, totalCount, totalAmount: total.totalAmount.toFixed(2) };
}

export async function readManagementBankEvidence(tx: Prisma.TransactionClient, organizationId: string, query: EvidenceQuery, now: Date) {
  const { entries, totalCount, totalAmount } = await loadBankEvidence(tx, organizationId, query, query.page * evidencePageSize, evidencePageSize);
  return { schemaVersion: 1 as const, source: 'confirmed_bank_payments' as const, currency: 'EUR' as const, organizationId,
    year: query.year, month: query.month, period: query.period, kind: query.kind, from: query.from, through: query.through, asOfDate: query.today,
    generatedAt: now.toISOString(), page: query.page, pageSize: evidencePageSize, totalCount, totalAmount, rows: entries };
}

export const bankExportLabels: Record<EvidenceKind, string> = {
  customerReceipts: 'Kundenzahlung',
  customerRefunds: 'Kundenrückzahlung',
  supplierPayments: 'Lieferantenzahlung',
  supplierDiscounts: 'Lieferantenskonto',
};

function completeBankEvidence(kind: EvidenceKind, evidence: Awaited<ReturnType<typeof loadBankEvidence>>) {
  const { entries, totalCount, totalAmount } = evidence;
  if (totalCount > BANK_PAYMENT_EXPORT_LIMIT) return null;
  const exportedTotal = entries.reduce((sum, row) => sum.plus(kind === 'supplierDiscounts' ? row.discountAmount : row.amount), new Prisma.Decimal(0));
  if (entries.length !== totalCount || new Set(entries.map(row => row.id)).size !== entries.length || !exportedTotal.eq(totalAmount)) {
    throw new Error('management_bank_evidence_invalid');
  }
  return entries;
}

export function bankEvidenceCsv(kind: EvidenceKind, evidence: Awaited<ReturnType<typeof loadBankEvidence>>) {
  const entries = completeBankEvidence(kind, evidence);
  if (!entries) return null;
  const lines = entries.map(row => [
    csvText(bankExportLabels[kind]), csvText(row.bookingDate), csvText(row.bookingId), String(row.detailNumber ?? ''),
    csvText(row.number), csvText(row.reference ?? ''), csvText(row.partnerName),
    row.amount.replace('.', ','), row.discountAmount.replace('.', ','), csvText(row.id),
  ].join(';'));
  return csvDocument(BANK_PAYMENT_EXPORT_COLUMNS, lines);
}

export async function readCompleteBankEvidence(tx: Prisma.TransactionClient, organizationId: string, query: EvidenceQuery) {
  return completeBankEvidence(query.kind, await loadBankEvidence(tx, organizationId, query, 0, BANK_PAYMENT_EXPORT_LIMIT));
}

export async function readManagementBankExport(tx: Prisma.TransactionClient, organizationId: string, query: EvidenceQuery) {
  const evidence = await loadBankEvidence(tx, organizationId, query, 0, BANK_PAYMENT_EXPORT_LIMIT);
  return bankEvidenceCsv(query.kind, evidence);
}

export async function readBankImportReconciliation(tx: Prisma.TransactionClient, organizationId: string,
  entries: { entryId: string; amount: string }[]) {
  const filter = Prisma.sql`"id" IN (${Prisma.join(entries.map(entry => entry.entryId))})`;
  const totals = await tx.$queryRaw<{ entryId: string; confirmed: Prisma.Decimal; amountsValid: boolean }[]>`
    ${bankMovements(organizationId, filter)}
    SELECT "entryId", sum(amount) AS confirmed, bool_and(amount > 0) AS "amountsValid"
    FROM movements GROUP BY "entryId"`;
  const byId = new Map(totals.map(total => [total.entryId, total]));
  return entries.map(({ entryId, amount }) => {
    const bankAmount = new Prisma.Decimal(amount).abs();
    const booked = byId.get(entryId);
    const confirmed = booked?.confirmed ?? new Prisma.Decimal(0);
    if (booked?.amountsValid === false || !validAmount(confirmed) || confirmed.gt(bankAmount)) {
      throw new Error('bank_reconciliation_invalid');
    }
    return { entryId, confirmedAmount: confirmed.toFixed(2), remainingAmount: bankAmount.minus(confirmed).toFixed(2) };
  });
}
import { csvDocument, csvText } from './managementCsv';
