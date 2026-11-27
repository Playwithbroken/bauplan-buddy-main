import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseReceipt, parseReversal, paymentBalance, invoicePaymentBalance, paymentRequestHash, presentPayments, outstandingAmount, type PaymentEntry } from '../src/domain/invoicePayments';
import { buildManagementReport } from '../src/domain/managementReport';
import {parseRefund,refundBalance} from '../src/domain/invoicePayments';
import { Prisma } from '@bauplan/database';
const day = (value: string) => new Date(value + 'T00:00:00Z');
const receipt = (patch: Partial<PaymentEntry> = {}): PaymentEntry => ({ id: 'p1', kind: 'RECEIPT', amount: '0.10', paymentDate: day('2026-10-03'), method: 'BANK_TRANSFER', reference: 'Kontoauszug 1', note: null, reversalOfId: null, recordedBy: 'manager', createdAt: new Date('2026-10-03T10:00:00Z'), ...patch });
const invoice = (patch = {}) => ({ id: 'r1', organizationId: 'org-a', number: 'RE-1', status: 'SENT', currency: 'EUR', totalAmount: '0.30', issueDate: day('2026-10-01'), dueDate: day('2026-10-10'), payments: [] as PaymentEntry[], ...patch });
const input = { amount: '0.10', paymentDate: '2026-10-03', method: 'BANK_TRANSFER', reference: 'Kontoauszug 1', idempotencyKey: 'receipt-test-key', confirmation: 'RECORD_MANUAL_PAYMENT' };

test('partial advance transfer preserves cash and original amounts while moving only the unpaid receivable',()=>{
  const transfer={netAmount:new Prisma.Decimal('199.16'),taxAmount:new Prisma.Decimal('37.84'),grossAmount:new Prisma.Decimal('237.00'),
    finalInvoice:{id:'final-1',number:'RE-FINAL-1',status:'SENT' as const,issueDate:day('2026-10-22'),cancellationBooking:null}};
  const original=invoice({totalAmount:'357.00',subtotalAmount:'300.00',payments:[receipt({amount:'120.00'})],finalTransfer:transfer});
  const before=JSON.stringify(original), summary=presentPayments(original);
  assert.equal(summary.receivedAmount,'120.00');assert.equal(summary.grossAmount,'357.00');assert.equal(summary.balanceAmount,'0.00');assert.equal(summary.canRecord,false);
  assert.deepEqual(summary.transferToFinal,{invoiceId:'final-1',number:'RE-FINAL-1',amount:'237.00',active:true});
  const final=invoice({id:'final-1',number:'RE-FINAL-1',issueDate:day('2026-10-22'),totalAmount:'1070.00',subtotalAmount:'899.16'});
  const result=buildManagementReport({organizationId:'org-a',organizationName:'Test',year:2026,now:day('2026-10-25'),supplierInvoices:[],orders:[],invoices:[original,final]});
  assert.equal(result.yearTotals.billedNet,'1000.00');assert.equal(result.yearTotals.billedGross,'1190.00');
  assert.equal(result.currentOpenItems.openReceivablesGross,'1070.00');assert.equal(result.currentOpenItems.openReceivablesCount,1);
  assert.equal(JSON.stringify(original),before);
  const draft={...original,finalTransfer:{...transfer,finalInvoice:{...transfer.finalInvoice,status:'DRAFT' as const}}};
  assert.equal(presentPayments(draft).balanceAmount,'237.00');assert.equal(presentPayments(draft).canRecord,true);assert.equal(presentPayments(draft).transferToFinal,undefined);
  const released={...draft,finalTransfer:{...transfer,finalInvoice:{...transfer.finalInvoice,status:'RELEASED' as const}}};
  assert.equal(presentPayments(released).balanceAmount,'237.00');assert.equal(presentPayments(released).canRecord,false);
  assert.equal(presentPayments(released).transferToFinal?.active,false);
  assert.throws(()=>presentPayments({...original,payments:[receipt({amount:'121.00'})]}),/order_advance_transfer_balance_changed/);
});
test('a booked partial correction changes the collectible amount and preserves the original gross and receipts',()=>{
  const partialCancellationBooking={bookingDate:day('2026-10-03'),grossAmount:'-0.10',approval:{number:'ST-TEIL-fixture'}};
  const original=invoice({partialCancellationBooking});
  assert.equal(presentPayments(original).grossAmount,'0.30');
  assert.equal(presentPayments(original).balanceAmount,'0.20');
  assert.equal(presentPayments(original).partialCorrection?.amount,'0.10');
  const full=receipt({amount:'0.20'});
  assert.equal(invoicePaymentBalance(original,[full]).balance.toFixed(2),'0.00');
  assert.equal(presentPayments({...original,status:'PAID',payments:[full]}).receivedAmount,'0.20');
  assert.equal(outstandingAmount({...original,payments:[full,receipt({...full,id:'undo',kind:'REVERSAL',reversalOfId:full.id,note:'Korrektur'})]}).toFixed(2),'0.20');
  assert.throws(()=>invoicePaymentBalance(original,[receipt({amount:'0.21'})]),/invoice_payment_ledger_invalid/);
  assert.throws(()=>presentPayments({...original,status:'PAID'}),/invoice_partial_booking_invalid/);
});
test('refunds require a confirmed actual payment, exact expected credit and reject spoofed or malformed fields',()=>{
  const value={...input,confirmation:'RECORD_MANUAL_REFUND',expectedOutstandingAmount:'0.30'};
  const now=day('2026-10-04');assert(parseRefund(value,false,now));
  for(const patch of [{expectedOutstandingAmount:undefined},{expectedOutstandingAmount:'-0.01'},{expectedOutstandingAmount:'0.001'},{confirmation:'RECORD_MANUAL_PAYMENT'},{organizationId:'foreign'},{amount:'0.00'},{paymentDate:'2026-10-05'}])assert.equal(parseRefund({...value,...patch},false,now),null);
  assert(parseRefund({reason:'Falsche Erfassung',confirmation:'REVERSE_MANUAL_REFUND',idempotencyKey:'refund-correction',expectedOutstandingAmount:'0.00'},true));
});
test('partial refunds and corrections change only remaining customer credit, never original receipts or billed amounts',()=>{
  const first=receipt({id:'refund-1',kind:'REFUND',amount:'0.10'});
  const source=invoice({status:'CANCELLED',payments:[receipt({amount:'0.30'})],cancellationBooking:{bookingDate:day('2026-10-03'),refundDueAmount:'0.30',refunds:[first]}});
  const before=JSON.stringify(source),summary=presentPayments(source,true);
  assert.equal(summary.refunds?.refundedAmount,'0.10');assert.equal(summary.refunds?.outstandingAmount,'0.20');assert.equal(summary.refunds?.canRecord,true);
  assert.equal(summary.receivedAmount,'0.30');assert.equal(summary.balanceAmount,'0.00');assert.equal(JSON.stringify(source),before);
  const corrected={...source.cancellationBooking,refunds:[first,receipt({id:'rev',kind:'REVERSAL',reversalOfId:'refund-1',note:'Falsche Erfassung',amount:'0.10'})]};
  assert.equal(refundBalance(corrected).outstandingAmount,'0.30');assert.equal(refundBalance(corrected).entries[0].reversed,true);
  const report=buildManagementReport({organizationId:'org-a',organizationName:'Test',year:2026,now:day('2026-10-04'),supplierInvoices:[],orders:[],invoices:[{...source,subtotalAmount:'0.25',cancellationBooking:{...source.cancellationBooking,netAmount:'-0.25',grossAmount:'-0.30'}}]});
  assert.deepEqual(report.customerCredits,{grossAmount:'0.20',count:1});assert.equal(report.yearTotals.billedNet,'0.00');
  for(const refunds of [[receipt({kind:'REFUND',amount:'0.31'})],[first,first],[receipt({kind:'REVERSAL',reversalOfId:'missing',note:'Ungültiger Bezug'})],[receipt({kind:'REFUND',paymentDate:day('2026-10-02')})]])assert.throws(()=>refundBalance({...source.cancellationBooking,refunds}));
  const fully=presentPayments({...source,cancellationBooking:{...source.cancellationBooking,refunds:[receipt({kind:'REFUND',amount:'0.30'})]}},true);
  assert.equal(fully.refunds?.outstandingAmount,'0.00');assert.equal(fully.refunds?.canRecord,false);
  assert.equal(presentPayments(source).refunds?.canRecord,false);
});
test('manual payment inputs require exact cents, real dates, explicit confirmation and no spoofed fields', () => {
  const now = new Date('2026-10-02T22:30:00Z');
  assert(parseReceipt(input, now)); assert(parseReceipt({ ...input, note: 'Zeile 1\nZeile 2' }, now));
  for (const patch of [{ amount: 0.1 }, { amount: '0.001' }, { amount: '-0.10' }, { amount: '0.00' }, { amount: '1e3' }, { amount: '01.00' }, { paymentDate: '2026-02-30' }, { paymentDate: '2026-10-04' }, { reference: 'ab' }, { confirmation: null }, { organizationId: 'org-b' }, { recordedBy: 'fake' }, { method: 'SEPA' }]) assert.equal(parseReceipt({ ...input, ...patch }, now), null);
});
test('payment date accepts Berlin today and rejects UTC future calendar dates', () => {
  assert(parseReceipt(input, new Date('2026-10-02T22:01:00Z')));
  assert.equal(parseReceipt(input, new Date('2026-10-02T21:59:00Z')), null);
});
test('receipt balance and reversal use exact decimal cents, never floats', () => {
  const payments = [receipt(), receipt({ id: 'p2', amount: '0.20' })];
  assert.equal(paymentBalance('0.30', payments).balance.toFixed(2), '0.00');
  payments.push(receipt({ id: 'p3', kind: 'REVERSAL', reversalOfId: 'p1', note: 'Doppelte Erfassung' }));
  const summary = presentPayments(invoice({ payments })); assert.equal(summary.receivedAmount, '0.20'); assert.equal(summary.balanceAmount, '0.10'); assert(summary.entries[0].reversed);
  assert.equal(paymentBalance('9999999999999999.99', [receipt()]).balance.toFixed(2), '9999999999999999.89');
});
test('corrupt, overpaid, missing or duplicate reversals fail closed', () => {
  for (const payments of [[receipt({ amount: '0.31' })], [receipt({ amount: '-0.10' })], [receipt({ kind: 'REVERSAL', reversalOfId: 'missing' })], [receipt(), receipt({ id: 'r1', kind: 'REVERSAL', reversalOfId: 'p1', amount: '0.11' })], [receipt(), receipt({ id: 'r1', kind: 'REVERSAL', reversalOfId: 'p1' }), receipt({ id: 'r2', kind: 'REVERSAL', reversalOfId: 'p1' })]]) assert.throws(() => paymentBalance('0.30', payments));
});
test('a booked cancellation retains fully reversed receipts and exposes a zero open balance',()=>{
  const payments=[receipt(),receipt({id:'reverse',kind:'REVERSAL',reversalOfId:'p1',note:'Doppelt erfasst'})];
  const source=invoice({status:'CANCELLED',payments,cancellationBooking:{bookingDate:day('2026-11-07')}});
  const before=JSON.stringify(source);
  const summary=presentPayments(source);
  assert.equal(summary.receivedAmount,'0.00');assert.equal(summary.balanceAmount,'0.00');
  assert.equal(summary.entries.length,2);assert.equal(summary.entries[0].reversed,true);assert.equal(summary.canRecord,false);
  assert.equal(outstandingAmount(source).toFixed(2),'0.00');
  assert.equal(JSON.stringify(source),before);
  for(const invalid of [{...source,cancellationBooking:null},{...source,payments:[receipt()]},{...source,status:'SENT'}]){
    assert.throws(()=>presentPayments(invalid),/invoice_payment_status_inconsistent/);
    assert.throws(()=>outstandingAmount(invalid),/invoice_payment_status_inconsistent/);
  }
});
test('legacy paid invoices invent no payment and unsupported invoice types stay locked', () => {
  const legacy = presentPayments(invoice({ status: 'PAID' })); assert.equal(legacy.receivedAmount, '0.00'); assert.equal(legacy.balanceAmount, '0.00'); assert(legacy.legacyPaid); assert(!legacy.canRecord);
  for (const patch of [{ status: 'DRAFT' }, { status: 'CANCELLED' }, { currency: 'USD' }, { totalAmount: '-0.30' }]) assert(!presentPayments(invoice(patch)).canRecord);
  assert.throws(() => presentPayments(invoice({ status: 'PAID', payments: [receipt()] })));
  assert.throws(() => outstandingAmount(invoice({ payments: [receipt({ amount: '0.30' })] })));
});
test('a paid cancellation keeps receipts intact and records the exact customer credit separately',()=>{
  const source=invoice({status:'CANCELLED',payments:[receipt()],cancellationBooking:{bookingDate:day('2026-10-03'),refundDueAmount:'0.10'}});
  const summary=presentPayments(source);
  assert.equal(summary.receivedAmount,'0.10');assert.equal(summary.refundDueAmount,'0.10');
  assert.equal(summary.balanceAmount,'0.00');assert.equal(summary.canRecord,false);assert.equal(summary.entries[0].reversed,false);
  assert.equal(outstandingAmount(source).toFixed(2),'0.00');
  for(const refundDueAmount of ['0.00','0.20']){
    assert.throws(()=>presentPayments({...source,cancellationBooking:{refundDueAmount}}),/inconsistent/);
  }
  const report=buildManagementReport({organizationId:'org-a',organizationName:'Test',year:2026,now:day('2026-10-04'),supplierInvoices:[],orders:[],
    invoices:[{...source,subtotalAmount:'0.25',cancellationBooking:{...source.cancellationBooking,netAmount:'-0.25',grossAmount:'-0.30'}}]});
  assert.equal(report.currentOpenItems.openReceivablesGross,'0.00');
  assert.deepEqual(report.customerCredits,{grossAmount:'0.10',count:1});
});
test('reversal is explicit, explained and immutable; request hash binds the invoice and operation', () => {
  const value = { reason: 'Falscher Belegbezug', confirmation: 'REVERSE_MANUAL_PAYMENT', idempotencyKey: 'correction-key' };
  assert(parseReversal(value)); assert.equal(parseReversal({ ...value, reason: 'kurz' }), null); assert.equal(parseReversal({ ...value, recordedBy: 'fake' }), null);
  assert.notEqual(paymentRequestHash('a', 'receipt', input), paymentRequestHash('b', 'receipt', input));
  assert.notEqual(paymentRequestHash('a', 'receipt', input), paymentRequestHash('a', 'reverse:p1', input));
});
test('partial and full receipts reduce open due buckets, never billed revenue', () => {
  const base = { organizationId: 'org-a', organizationName: 'Test', year: 2026, now: new Date('2026-10-03T12:00:00Z'), supplierInvoices: [], orders: [] };
  const row = { ...invoice(), subtotalAmount: '0.25' };
  const report = buildManagementReport({ ...base, invoices: [{ ...row, payments: [receipt()] }] });
  assert.equal(report.yearTotals.billedNet, '0.25'); assert.equal(report.currentOpenItems.openReceivablesGross, '0.20'); assert.equal(report.dueSchedule.find(row => row.key === 'next_7')?.receivablesGross, '0.20');
  const full = buildManagementReport({ ...base, invoices: [{ ...row, status: 'PAID', payments: [receipt({ amount: '0.30' })] }] });
  assert.equal(full.yearTotals.billedNet, '0.25'); assert.equal(full.currentOpenItems.openReceivablesCount, 0); assert.equal(full.currentOpenItems.openReceivablesGross, '0.00');
});
