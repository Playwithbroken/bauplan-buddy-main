import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@bauplan/database';
import { bankEvidenceCsv, buildBankPaymentSummary, parseBankEvidenceQuery } from '../src/domain/managementBankPayments';
import { buildManagementReport, parseReportYear, type ReportInvoice, type ReportSupplierInvoice } from '../src/domain/managementReport';
import { dueBucketFor, dueBucketKeys, dueDateFilter } from '../src/domain/managementDue';

const day = (value: string) => new Date(`${value}T00:00:00Z`);
const invoice = (patch: Partial<ReportInvoice> = {}): ReportInvoice => ({ issueDate: day('2026-03-01'), dueDate: day('2026-03-15'), status: 'SENT', currency: 'EUR', subtotalAmount: '100.00', totalAmount: '119.00', ...patch });
const supplier = (patch: Partial<ReportSupplierInvoice> = {}): ReportSupplierInvoice => ({ invoiceDate: day('2026-03-02'), dueDate: day('2026-03-16'), status: 'APPROVED', currency: 'EUR', netAmount: '30.00', ...patch });
const report = (patch: Partial<Parameters<typeof buildManagementReport>[0]> = {}) => buildManagementReport({ organizationId: 'company-a', organizationName: 'Testbetrieb', year: 2026, now: new Date('2026-10-02T12:00:00Z'), invoices: [], supplierInvoices: [], orders: [], ...patch });

test('reconciles active bank amounts by month and year with non-cash discounts separate', () => {
  const zero = new Prisma.Decimal(0);
  const row = (month: string, receipts: string, payments = '0', discount = '0') => ({
    month, customerReceipts: new Prisma.Decimal(receipts), customerRefunds: zero,
    supplierPayments: new Prisma.Decimal(payments), supplierDiscounts: new Prisma.Decimal(discount),
  });
  const jan = row('2026-01', '0.10', '116.62', '2.38');
  const result = buildBankPaymentSummary(2026, [jan, row('2026-02', '0.20'), row('2025-03', '100.01')]);
  assert.deepEqual(result.yearTotals, { customerReceipts: '0.30', customerRefunds: '0.00', supplierPayments: '116.62', supplierDiscounts: '2.38' });
  assert.equal(result.previousYearTotals.customerReceipts, '100.01');
  assert.equal(result.months[11].supplierPayments, '0.00');
  for (const invalid of [[jan, jan], [row('2024-12', '0')], [row('2026-03', '-0.01')], [row('2026-03', '1.001')]]) {
    assert.throws(() => buildBankPaymentSummary(2026, invalid), /management_bank_amount_invalid/);
  }
});

test('bank evidence applies the report comparison cutoff to the requested period', () => {
  const now = new Date('2024-02-29T12:00:00Z');
  const query = { year: '2024', month: '2', period: 'previous', kind: 'supplierDiscounts', page: '1' };
  assert.deepEqual(parseBankEvidenceQuery(query, now), { year: 2024, month: 2, period: 'previous', kind: 'supplierDiscounts', page: 1,
    from: '2023-02-01', through: '2023-02-28', today: '2024-02-29' });
  assert.equal(parseBankEvidenceQuery({ ...query, year: '2023', month: undefined }, now)?.through, '2022-12-31');
  assert.equal(parseBankEvidenceQuery({ ...query, period: 'current', month: '3' }, now)?.through, '2024-02-29');
  for (const patch of [{ organizationId: 'company-b' }, { year: '2025' }, { year: ['2024'] }, { period: 'earlier' }, { kind: 'receipt' }, { month: '02' }, { page: '-1' }]) {
    assert.equal(parseBankEvidenceQuery({ ...query, ...patch }, now), null);
  }
});

test('bank CSV exports the full checked selection with separate cents for bank amount and discount', () => {
  const row = { id: 'supplier-payment:1', entryId: 'entry-1', bookingId: 'BANK-100', bookingDate: '2026-03-15',
    detailNumber: 2, invoiceId: 'invoice-1', number: 'ER-1', reference: 'SUP-101', partnerName: ' \t=1+1; "Müller"\r\nGmbH',
    amount: '116.62', discountAmount: '2.38' };
  const evidence = { entries: [row], totalCount: 1, totalAmount: '2.38' };
  const csv = bankEvidenceCsv('supplierDiscounts', evidence)!;
  assert(csv.startsWith('\uFEFFKategorie;Bankdatum;'));
  assert(csv.includes(`"Lieferantenskonto";"2026-03-15";"BANK-100";2;"ER-1";"SUP-101";"'  =1+1; ""Müller""  GmbH";116,62;2,38;"supplier-payment:1"\r\n`));
  assert.equal(csv.split('\r\n').length, 3);
  assert.throws(() => bankEvidenceCsv('supplierDiscounts', { ...evidence, totalAmount: '116.62' }), /management_bank_evidence_invalid/);
  assert.throws(() => bankEvidenceCsv('supplierDiscounts', { ...evidence, entries: [row, row], totalCount: 2, totalAmount: '4.76' }), /management_bank_evidence_invalid/);
  assert.equal(bankEvidenceCsv('supplierDiscounts', { ...evidence, totalCount: 5001 }), null);
});

test('uses decimal cents, signed amounts, and separate statuses without double-counting orders', () => {
  const result = report({ invoices: [invoice({ subtotalAmount: '100.105' }), invoice({ status: 'PAID', subtotalAmount: '-10.11', totalAmount: '-12.03' }), invoice({ status: 'DRAFT', subtotalAmount: '200.00' }), invoice({ status: 'RELEASED', subtotalAmount: '600.00' }), invoice({ status: 'CANCELLED', subtotalAmount: '9000' })],
    supplierInvoices: [supplier(), supplier({ status: 'PAID', netAmount: '0.10' }), supplier({ status: 'PENDING_REVIEW', netAmount: '300.00' }), supplier({ status: 'REJECTED', netAmount: '9000' })],
    orders: [{ orderDate: day('2026-03-02'), status: 'RECEIVED', currency: 'EUR', totalAmount: '500.00' }, { orderDate: day('2026-03-02'), status: 'DRAFT', currency: 'EUR', totalAmount: '9000' }] });
  assert.equal(result.yearTotals.billedNet, '90.00');
  assert.equal(result.yearTotals.billedCount, 2);
  assert.equal(result.yearTotals.approvedCostsNet, '30.10');
  assert.equal(result.yearTotals.documentBalanceNet, '59.90');
  assert.equal(result.yearTotals.ordersNet, '500.00');
  assert.equal(result.yearTotals.draftNet, '200.00');
  assert.equal(result.yearTotals.reviewNet, '300.00');
  assert.equal(result.months[2].documentBalanceNet, '59.90');
  assert.equal(result.currentOpenItems.openReceivablesGross, '119.00');
  assert.equal(result.currentOpenItems.openSupplierNet, '30.00');
  assert.equal(result.quality.accountingComplete, false);
  assert(!('profit' in result.yearTotals));
});

test('compares current year to the same prior-year calendar day, not the whole prior year', () => {
  const result = report({ invoices: [invoice({ issueDate: day('2025-10-02') }), invoice({ issueDate: day('2025-10-03') }), invoice({ issueDate: day('2026-10-02') }), invoice({ issueDate: day('2026-10-03') })] });
  assert.equal(result.yearTotals.billedNet, '100.00');
  assert.equal(result.previousYearTotals.billedNet, '100.00');
  assert.equal(result.previousPeriodCutoffDate, '2025-10-02');
  assert.equal(result.quality.futureDocumentCount, 1);
  // Prior-year later dated open invoices are still current open items.
  assert.equal(result.currentOpenItems.openReceivablesCount, 3);
});

test('keeps a booked cancellation in its own period and closes the original receivable',()=>{
  const result=report({invoices:[invoice({status:'CANCELLED',issueDate:day('2025-08-14'),
    cancellationBooking:{bookingDate:day('2026-03-01'),netAmount:'-100.00',grossAmount:'-119.00'}})]});
  assert.equal(result.previousMonths[7].billedNet,'100.00');
  assert.equal(result.months[2].billedNet,'-100.00');
  assert.equal(result.yearTotals.billedCount,1);
  assert.equal(result.currentOpenItems.openReceivablesCount,0);
  assert.equal(result.currentOpenItems.openReceivablesGross,'0.00');
});
test('books a partial correction in its own month and retains the reduced open receivable',()=>{
  const result=report({invoices:[invoice({issueDate:day('2025-08-14'),partialCancellationBooking:{
    bookingDate:day('2026-03-01'),netAmount:'-40.00',grossAmount:'-47.60',approval:{number:'ST-TEIL-fixture'},
  }})]});
  assert.equal(result.previousMonths[7].billedGross,'119.00');
  assert.equal(result.months[2].billedNet,'-40.00');
  assert.equal(result.months[2].billedGross,'-47.60');
  assert.equal(result.currentOpenItems.openReceivablesGross,'71.40');
  assert.equal(result.currentOpenItems.openReceivablesCount,1);
});

test('full historical years use full previous years; current open items are not historical balances', () => {
  const result = report({ year: 2025, invoices: [invoice({ issueDate: day('2024-12-31') }), invoice({ issueDate: day('2025-12-31') }), invoice({ issueDate: day('2026-05-01') })] });
  assert.equal(result.periodCutoffDate, '2025-12-31');
  assert.equal(result.previousPeriodCutoffDate, '2024-12-31');
  assert.equal(result.yearTotals.billedNet, '100.00');
  assert.equal(result.previousYearTotals.billedNet, '100.00');
  assert.equal(result.currentOpenItems.openReceivablesCount, 3);
});

test('clamps leap-day comparison and uses Berlin midnight and actual due date', () => {
  const leap = report({ year: 2024, now: new Date('2024-02-29T12:00:00Z') });
  assert.equal(leap.previousPeriodCutoffDate, '2023-02-28');
  const result = report({ now: new Date('2026-10-01T22:05:00Z'), invoices: [invoice({ status: 'OVERDUE', dueDate: day('2026-10-02') }), invoice({ dueDate: day('2026-10-01') })] });
  assert.equal(result.asOfDate, '2026-10-02');
  assert.equal(result.currentOpenItems.overdueReceivablesCount, 1);
  assert.equal(result.currentOpenItems.overdueReceivablesGross, '119.00');
});

test('excludes foreign currency and future documents instead of inventing rates or projections', () => {
  const result = report({ invoices: [invoice({ currency: 'USD' }), invoice({ issueDate: day('2026-12-01') })], supplierInvoices: [supplier({ currency: 'CHF' })], orders: [{ orderDate: day('2026-01-01'), currency: 'USD', status: 'ORDERED', totalAmount: '1000.00' }] });
  assert.equal(result.yearTotals.billedNet, '0.00');
  assert.equal(result.yearTotals.approvedCostsNet, '0.00');
  assert.equal(result.quality.excludedCurrencyCount, 3);
  assert.deepEqual(result.quality.excludedCurrencies, ['CHF', 'USD']);
  assert.equal(result.quality.futureDocumentCount, 1);
});

test('refuses non-finite monetary values and unknown invoice states', () => {
  assert.throws(() => report({ invoices: [invoice({ subtotalAmount: 'NaN' })] }), /report_amount_invalid/);
  assert.throws(() => report({ invoices: [invoice({ status: 'UNKNOWN' })] }), /report_invoice_status_invalid/);
  assert.throws(() => report({ supplierInvoices: [supplier({ status: 'UNKNOWN' })] }), /report_supplier_status_invalid/);
});

test('validates the year strictly, including arrays and injections', () => {
  assert.equal(parseReportYear('2026'), 2026);
  assert.equal(parseReportYear('2000'), 2000);
  for (const value of [undefined, 2026, ['2026'], '1999', '2101', '2026.0', ' 2026', '2026 OR 1=1']) assert.equal(parseReportYear(value), null);
});

test('due buckets and database boundaries agree across DST, year-end and leap day', () => {
  for (const today of ['2026-03-29', '2026-10-25', '2026-12-31', '2024-02-29']) {
    const start = day(today).getTime();
    for (const offset of [-1000, -91, -90, -61, -60, -31, -30, -1, 0, 1, 7, 8, 30, 31, 1000]) {
      const due = new Date(start + offset * 86400000);
      const matching = dueBucketKeys.filter(key => {
        const range = dueDateFilter(key, today);
        return (!range.gte || due >= range.gte) && (!range.lt || due < range.lt);
      });
      assert.deepEqual(matching, [dueBucketFor(due, today)]);
    }
  }
  assert.equal(dueBucketFor(day('2026-10-02'), '2026-10-02'), 'today');
  assert.throws(() => dueDateFilter('today', '2026-02-30'), /management_due_date_invalid/);
});

test('due schedule partitions only the current open portfolio with exact signed cents, not selected-year balances', () => {
  const result = report({ year: 2025, invoices: [
    invoice({ issueDate: day('2023-01-01'), dueDate: day('2026-10-02'), totalAmount: '9999999999999999.995' }),
    invoice({ dueDate: day('2026-10-01'), totalAmount: '-0.015' }),
    invoice({ dueDate: day('2026-10-09'), totalAmount: '0.105' }),
    invoice({ status: 'PAID' }), invoice({ status: 'DRAFT' }), invoice({ currency: 'USD' }), invoice({ issueDate: day('2027-01-01') }),
  ], supplierInvoices: [supplier({ dueDate: day('2026-10-10'), netAmount: '4.005' }), supplier({ status: 'PAID' }), supplier({ status: 'PENDING_REVIEW' }), supplier({ currency: 'USD' })] });
  assert.equal(result.dueSchedule.find(row => row.key === 'today')!.receivablesGross, '10000000000000000.00');
  assert.equal(result.dueSchedule.find(row => row.key === 'overdue_1_30')!.receivablesGross, '-0.02');
  assert.equal(result.dueSchedule.find(row => row.key === 'next_7')!.receivablesGross, '0.11');
  assert.equal(result.dueSchedule.find(row => row.key === 'next_30')!.supplierNet, '4.01');
  assert.equal(result.dueSchedule.reduce((sum, row) => sum + row.receivablesCount, 0), result.currentOpenItems.openReceivablesCount);
  assert.equal(result.currentOpenItems.openReceivablesGross, '10000000000000000.09');
  assert.equal(result.dueSchedule.reduce((sum, row) => sum + row.supplierCount, 0), 1);
});
