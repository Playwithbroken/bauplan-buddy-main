import { Prisma } from '@bauplan/database';
import { dueBucketFor, dueBucketKeys } from './managementDue';
import { outstandingAmount, refundBalance, type PartialBooking, type PaymentEntry, type RefundEntry } from './invoicePayments';
import { activeAdvanceTransfer, type AdvanceTransfer } from './orderAdvanceTransfer';

type Amount = { toString(): string } | string | number;
export type ReportInvoice = { issueDate: Date; dueDate: Date; status: string; currency: string; subtotalAmount: Amount; totalAmount: Amount; payments?: PaymentEntry[]; cancellationBooking?:{bookingDate:Date;netAmount:Amount;grossAmount:Amount;refundDueAmount?:Amount;refunds?:RefundEntry[]}|null;
  partialCancellationBooking?:(PartialBooking & {netAmount:Amount})|null; finalTransfer?:AdvanceTransfer|null };
export type ReportSupplierInvoice = { invoiceDate: Date; dueDate: Date; status: string; currency: string; netAmount: Amount };
export type ReportOrder = { orderDate: Date; status: string; currency: string; totalAmount: Amount };
type Totals = { billedNet: Prisma.Decimal; billedGross: Prisma.Decimal; approvedCostsNet: Prisma.Decimal; ordersNet: Prisma.Decimal; draftNet: Prisma.Decimal; reviewNet: Prisma.Decimal; billedCount: number; approvedCostsCount: number; draftCount: number; reviewCount: number };
const zero = () => new Prisma.Decimal(0);
const empty = (): Totals => ({ billedNet: zero(), billedGross: zero(), approvedCostsNet: zero(), ordersNet: zero(), draftNet: zero(), reviewNet: zero(), billedCount: 0, approvedCostsCount: 0, draftCount: 0, reviewCount: 0 });
const amount = (value: Amount) => { const parsed = new Prisma.Decimal(value.toString()); if (!parsed.isFinite()) throw new Error('report_amount_invalid'); return parsed.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP); };
export { amount as reportAmount };
const money = (value: Prisma.Decimal) => value.toFixed(2);
const serialise = (row: Totals) => ({ billedNet: money(row.billedNet), billedGross: money(row.billedGross), approvedCostsNet: money(row.approvedCostsNet), ordersNet: money(row.ordersNet), draftNet: money(row.draftNet), reviewNet: money(row.reviewNet), billedCount: row.billedCount, approvedCostsCount: row.approvedCostsCount, draftCount: row.draftCount, reviewCount: row.reviewCount, documentBalanceNet: money(row.billedNet.minus(row.approvedCostsNet)) });
const sum = (rows: Totals[]) => rows.reduce((total, row) => {
  for (const key of ['billedNet', 'billedGross', 'approvedCostsNet', 'ordersNet', 'draftNet', 'reviewNet'] as const) total[key] = total[key].plus(row[key]);
  for (const key of ['billedCount', 'approvedCostsCount', 'draftCount', 'reviewCount'] as const) total[key] += row[key];
  return total;
}, empty());
const dateOnly = (date: Date) => date.toISOString().slice(0, 10);
export function parseReportYear(value: unknown): number | null {
  return typeof value === 'string' && /^\d{4}$/.test(value) && Number(value) >= 2000 && Number(value) <= 2100 ? Number(value) : null;
}

export function managementReportCalendar(year: number, now: Date) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const currentYear = Number(today.slice(0, 4));
  const periodCutoffDate = year < currentYear ? `${year}-12-31` : today;
  const comparisonMonth = year < currentYear ? 12 : Number(today.slice(5, 7));
  const comparisonDay = year < currentYear ? 31 : Math.min(Number(today.slice(8, 10)), new Date(Date.UTC(year - 1, comparisonMonth, 0)).getUTCDate());
  const previousPeriodCutoffDate = `${year - 1}-${String(comparisonMonth).padStart(2, '0')}-${String(comparisonDay).padStart(2, '0')}`;
  return { today, periodCutoffDate, previousPeriodCutoffDate };
}

/** Operational document report, deliberately not a ledger, profit, or cash-flow statement. */
export function buildManagementReport(input: { organizationId: string; organizationName: string; year: number; now: Date; invoices: ReportInvoice[]; supplierInvoices: ReportSupplierInvoice[]; orders: ReportOrder[] }) {
  const { today, periodCutoffDate, previousPeriodCutoffDate } = managementReportCalendar(input.year, input.now);
  const rows = Array.from({ length: 24 }, empty);
  const dueSchedule = dueBucketKeys.map(key => ({ key, receivablesGross: zero(), receivablesCount: 0, supplierNet: zero(), supplierCount: 0 }));
  let excludedCurrencyCount = 0, futureDocumentCount = 0;
  const currencies = new Set<string>();
  const accept = (currency: string, date: Date) => {
    if (currency !== 'EUR') { excludedCurrencyCount++; currencies.add(currency); return false; }
    if (dateOnly(date) > today) { futureDocumentCount++; return false; }
    return true;
  };
  const rowFor = (date: Date) => {
    const offset = date.getUTCFullYear() - (input.year - 1);
    if (offset === 0 && dateOnly(date) > previousPeriodCutoffDate) return undefined;
    return offset >= 0 && offset < 2 ? rows[offset * 12 + date.getUTCMonth()] : undefined;
  };
  let openReceivablesGross = zero(), overdueReceivablesGross = zero(), openSupplierNet = zero();
  let openReceivablesCount = 0, overdueReceivablesCount = 0, openSupplierCount = 0;
  let customerCredits=zero(),customerCreditCount=0;
  for (const invoice of input.invoices) {
    const booking=invoice.cancellationBooking;
    const partial=invoice.partialCancellationBooking;
    if(partial&&(booking||!['SENT','OVERDUE','PAID'].includes(invoice.status)||invoice.currency!=='EUR'
      ||dateOnly(partial.bookingDate)<dateOnly(invoice.issueDate)||dateOnly(partial.bookingDate)>today
      ||!amount(partial.netAmount).lt(0)||!amount(partial.grossAmount).lt(0)))throw new Error('report_partial_cancellation_invalid');
    if(booking){
      if(invoice.status!=='CANCELLED'||!accept(invoice.currency,invoice.issueDate)||!accept(invoice.currency,booking.bookingDate))throw new Error('report_cancellation_invalid');
      outstandingAmount(invoice);
      const credit=amount(refundBalance(booking).outstandingAmount);
      if(credit.gt(0)){customerCredits=customerCredits.plus(credit);customerCreditCount++;}
      for(const [date,net,gross] of [[invoice.issueDate,invoice.subtotalAmount,invoice.totalAmount],[booking.bookingDate,booking.netAmount,booking.grossAmount]] as const){
        const month=rowFor(date);
        if(month){month.billedNet=month.billedNet.plus(amount(net));month.billedGross=month.billedGross.plus(amount(gross));month.billedCount++;}
      }
      continue;
    }
    if (['CANCELLED', 'RELEASED'].includes(invoice.status) || !accept(invoice.currency, invoice.issueDate)) continue;
    const row = rowFor(invoice.issueDate);
    if (invoice.status === 'DRAFT') { if (row) { row.draftNet = row.draftNet.plus(amount(invoice.subtotalAmount)); row.draftCount++; } continue; }
    if (!['SENT', 'PAID', 'OVERDUE'].includes(invoice.status)) throw new Error('report_invoice_status_invalid');
    const outstanding = outstandingAmount(invoice);
    if (row) { row.billedNet = row.billedNet.plus(amount(invoice.subtotalAmount)); row.billedGross = row.billedGross.plus(amount(invoice.totalAmount)); row.billedCount++; }
    const transfer=invoice.finalTransfer;
    if(activeAdvanceTransfer(transfer)){
      const transferMonth=rowFor(transfer!.finalInvoice.issueDate);
      if(transferMonth){transferMonth.billedNet=transferMonth.billedNet.minus(transfer!.netAmount);transferMonth.billedGross=transferMonth.billedGross.minus(transfer!.grossAmount);transferMonth.billedCount++;}
    }
    if(partial){
      const correctionMonth=rowFor(partial.bookingDate);
      if(correctionMonth){
        correctionMonth.billedNet=correctionMonth.billedNet.plus(amount(partial.netAmount));
        correctionMonth.billedGross=correctionMonth.billedGross.plus(amount(partial.grossAmount));
        correctionMonth.billedCount++;
      }
    }
    if (['SENT', 'OVERDUE'].includes(invoice.status) && !outstanding.eq(0)) {
      const gross = outstanding; openReceivablesGross = openReceivablesGross.plus(gross); openReceivablesCount++;
      const key = dueBucketFor(invoice.dueDate, today);
      const bucket = dueSchedule.find(row => row.key === key)!;
      bucket.receivablesGross = bucket.receivablesGross.plus(gross); bucket.receivablesCount++;
      if (dateOnly(invoice.dueDate) < today) { overdueReceivablesGross = overdueReceivablesGross.plus(gross); overdueReceivablesCount++; }
    }
  }
  for (const invoice of input.supplierInvoices) {
    if (invoice.status === 'REJECTED' || !accept(invoice.currency, invoice.invoiceDate)) continue;
    const row = rowFor(invoice.invoiceDate);
    if (invoice.status === 'PENDING_REVIEW') { if (row) { row.reviewNet = row.reviewNet.plus(amount(invoice.netAmount)); row.reviewCount++; } continue; }
    if (!['APPROVED', 'PAID'].includes(invoice.status)) throw new Error('report_supplier_status_invalid');
    if (row) { row.approvedCostsNet = row.approvedCostsNet.plus(amount(invoice.netAmount)); row.approvedCostsCount++; }
    if (invoice.status === 'APPROVED') {
      const net = amount(invoice.netAmount); openSupplierNet = openSupplierNet.plus(net); openSupplierCount++;
      const key = dueBucketFor(invoice.dueDate, today);
      const bucket = dueSchedule.find(row => row.key === key)!;
      bucket.supplierNet = bucket.supplierNet.plus(net); bucket.supplierCount++;
    }
  }
  for (const order of input.orders) {
    if (!['ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED'].includes(order.status) || !accept(order.currency, order.orderDate)) continue;
    const row = rowFor(order.orderDate); if (row) row.ordersNet = row.ordersNet.plus(amount(order.totalAmount));
  }
  const months = (offset: number) => rows.slice(offset * 12, offset * 12 + 12).map((row, index) => ({ month: `${input.year - 1 + offset}-${String(index + 1).padStart(2, '0')}`, ...serialise(row) }));
  return {
    schemaVersion: 1 as const, organizationId: input.organizationId, organizationName: input.organizationName, year: input.year,
    generatedAt: input.now.toISOString(), asOfDate: today, periodCutoffDate, previousPeriodCutoffDate, currency: 'EUR' as const, source: 'central_documents' as const,
    months: months(1), previousMonths: months(0), yearTotals: serialise(sum(rows.slice(12))), previousYearTotals: serialise(sum(rows.slice(0, 12))),
    currentOpenItems: { openReceivablesGross: money(openReceivablesGross), openReceivablesCount, overdueReceivablesGross: money(overdueReceivablesGross), overdueReceivablesCount, openSupplierNet: money(openSupplierNet), openSupplierCount },
    customerCredits:{grossAmount:money(customerCredits),count:customerCreditCount},
    dueSchedule: dueSchedule.map(row => ({ ...row, receivablesGross: money(row.receivablesGross), supplierNet: money(row.supplierNet) })),
    quality: { excludedCurrencyCount, excludedCurrencies: [...currencies].sort(), futureDocumentCount, accountingComplete: false as const,
      missingSources: ['Kontenzuordnung / Finanzbuchführung', 'Löhne und Lohnnebenkosten', 'Bestandsveränderungen / unfertige Leistungen', 'Abschreibungen, Zinsen und Ertragsteuern', 'Vollständige Bank- und historische Zahlungsnachweise'] },
  };
}
