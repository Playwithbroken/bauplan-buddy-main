import assert from 'node:assert/strict';
import test from 'node:test';
import { allocateAdvanceReceipt } from '@bauplan/common';
import { Prisma } from '@bauplan/database';
import { loadOrderAdvancePayments, previewOrderAdvanceReceipts, receivedFinalAdvancePaymentBasis, readFinalAdvancePaymentBasis, currentFinalAdvancePayments } from '../src/domain/orderAdvancePayments';

test('an issued unpaid advance transfers its whole claim without inventing receipts or prepaid tax',async()=>{
  const invoice={id:'unpaid-a',number:'INV-UNPAID',currency:'EUR',taxTreatment:'STANDARD',status:'SENT',issueDate:new Date('2026-10-01'),
    subtotalAmount:new Prisma.Decimal(300),taxAmount:new Prisma.Decimal(57),totalAmount:new Prisma.Decimal(357),items:[{taxRate:new Prisma.Decimal(19)}],payments:[],cancellationBooking:null,partialCancellationBooking:null};
  const db={customerOrderBillingInvoice:{findMany:async()=>[{invoice}]}} as unknown as Parameters<typeof loadOrderAdvancePayments>[0];
  const rows=await loadOrderAdvancePayments(db,'company-a','order-a',false);
  const basis=receivedFinalAdvancePaymentBasis(rows,'2026-10-20')!;
  assert.deepEqual(basis.advances,[]);assert.equal(basis.sameDay,undefined);
  assert.deepEqual(basis.unpaidAdvances,[{invoiceId:'unpaid-a',number:'INV-UNPAID',issuedOn:'2026-10-01',netAmount:'300.00',taxAmount:'57.00',grossAmount:'357.00'}]);
  assert.deepEqual(basis.transfers,[{invoiceId:'unpaid-a',net:'300.00',tax:'57.00',gross:'357.00'}]);
  assert.deepEqual(readFinalAdvancePaymentBasis(basis),basis);
  assert.equal(await currentFinalAdvancePayments(db,'company-a','order-a',basis),true);
  assert.equal(readFinalAdvancePaymentBasis({...basis,unpaidAdvances:[]}),null);
  assert.equal(readFinalAdvancePaymentBasis({...basis,transfers:[]}),null);
  assert.equal(readFinalAdvancePaymentBasis({...basis,transfers:[{...basis.transfers![0],net:'299.00',tax:'58.00'}]}),null);
  assert.equal(readFinalAdvancePaymentBasis({...basis,unpaidAdvances:[basis.unpaidAdvances![0],basis.unpaidAdvances![0]]}),null);
  invoice.status='DRAFT';
  const draft=await loadOrderAdvancePayments(db,'company-a','order-a',false);
  assert.throws(()=>receivedFinalAdvancePaymentBasis(draft,'2026-10-20'),/order_billing_advance_unissued/);
  assert.equal(previewOrderAdvanceReceipts({currency:'EUR',taxTreatment:'STANDARD',taxRate:'19.00',subtotalAmount:'1000.00',taxAmount:'190.00',totalAmount:'1190.00'},draft,'2026-10-20').state,'REVIEW');
  invoice.status='SENT';invoice.issueDate=new Date('2026-10-21');
  assert.throws(()=>receivedFinalAdvancePaymentBasis([{...rows[0],issuedOn:'2026-10-21'}],'2026-10-20'),/order_billing_advance_payment_date/);
});

test('received-advance settlement freezes real receipt identities and the exact unpaid VAT balance',async()=>{
  const invoice={id:'advance-a',number:'INV-A',currency:'EUR',taxTreatment:'STANDARD',status:'SENT',issueDate:new Date('2026-10-01'),
    subtotalAmount:new Prisma.Decimal(300),taxAmount:new Prisma.Decimal(57),totalAmount:new Prisma.Decimal(357),items:[{taxRate:new Prisma.Decimal(19)}],
    payments:[{id:'receipt-a',kind:'RECEIPT',amount:new Prisma.Decimal(120),paymentDate:new Date('2026-10-10'),method:'CASH',reference:'Test',reversalOfId:null}],cancellationBooking:null,partialCancellationBooking:null};
  const db={customerOrderBillingInvoice:{findMany:async()=>[{invoice}]}} as unknown as Parameters<typeof loadOrderAdvancePayments>[0];
  const rows=await loadOrderAdvancePayments(db,'company-a','order-a',false);
  const basis=receivedFinalAdvancePaymentBasis(rows,'2026-10-20')!;
  assert.equal(basis.advances[0].grossAmount,'120.00');assert.equal(basis.advances[0].netAmount,'100.84');assert.equal(basis.advances[0].taxAmount,'19.16');
  assert.deepEqual(basis.transfers,[{invoiceId:'advance-a',net:'199.16',tax:'37.84',gross:'237.00'}]);
  assert.deepEqual(readFinalAdvancePaymentBasis(basis),basis);
  assert.equal(await currentFinalAdvancePayments(db,'company-a','order-a',basis),true);
  invoice.payments[0].id='replacement-same-amount';
  assert.equal(await currentFinalAdvancePayments(db,'company-a','order-a',basis),false);
  assert.equal(readFinalAdvancePaymentBasis({...basis,transfers:[{...basis.transfers![0],gross:'237.01'}]}),null);
  invoice.payments[0].paymentDate=new Date('2026-10-20');
  const sameDay=await loadOrderAdvancePayments(db,'company-a','order-a',false);
  assert.throws(()=>receivedFinalAdvancePaymentBasis(sameDay,'2026-10-20'),/order_billing_same_day_evidence_required/);
  const verified=receivedFinalAdvancePaymentBasis(sameDay,'2026-10-20',{latestReceiptTime:'09:00',completionTime:'10:00',reference:'Fiktiver Kontoauszug und Abnahme'});
  assert.deepEqual(verified?.sameDay?.receiptIds,['replacement-same-amount']);
  invoice.payments[0].paymentDate=new Date('2026-10-21');
  const later=await loadOrderAdvancePayments(db,'company-a','order-a',false);
  const afterService = receivedFinalAdvancePaymentBasis(later,'2026-10-20')!;
  assert.deepEqual(afterService.advances[0].afterService, {
    grossAmount:'120.00',netAmount:'100.84',taxAmount:'19.16',sameDayReceiptIds:[],
    receipts:[{id:'replacement-same-amount',date:'2026-10-21',amount:'120.00'}],
  });
  assert.deepEqual(readFinalAdvancePaymentBasis(afterService),afterService);
  assert.equal(await currentFinalAdvancePayments(db,'company-a','order-a',afterService),true);

  invoice.payments.push({ ...invoice.payments[0], id:'same-day-earlier', amount:new Prisma.Decimal(20), paymentDate:new Date('2026-10-20') });
  const mixed = await loadOrderAdvancePayments(db,'company-a','order-a',false);
  assert.throws(()=>receivedFinalAdvancePaymentBasis(mixed,'2026-10-20'),/order_billing_same_day_evidence_required/);
  const mixedProof = receivedFinalAdvancePaymentBasis(mixed,'2026-10-20',{latestReceiptTime:'09:00',completionTime:'10:00',reference:'Fiktiver Kontoauszug und Abnahme'})!;
  assert.deepEqual(mixedProof.sameDay?.receiptIds,['same-day-earlier']);
  assert.deepEqual(readFinalAdvancePaymentBasis(mixedProof),mixedProof);
  assert.equal(await currentFinalAdvancePayments(db,'company-a','order-a',mixedProof),true);
  invoice.payments[1].id='changed-same-day-receipt';
  assert.equal(await currentFinalAdvancePayments(db,'company-a','order-a',mixedProof),false);
});

test('partial gross payments contain their exact VAT and leave a reconciled unpaid invoice balance', () => {
  assert.deepEqual(allocateAdvanceReceipt({ net: '300.00', tax: '57.00', gross: '357.00' }, '19.00', '120.00'), {
    received: { net: '100.84', tax: '19.16', gross: '120.00' }, unpaid: { net: '199.16', tax: '37.84', gross: '237.00' },
  });
  assert.deepEqual(allocateAdvanceReceipt({ net: '100.00', tax: '7.00', gross: '107.00' }, '7.00', '10.00')?.received,
    { net: '9.35', tax: '0.65', gross: '10.00' });
  assert.deepEqual(allocateAdvanceReceipt({ net: '100.00', tax: '0.00', gross: '100.00' }, '0.00', '12.34')?.received,
    { net: '12.34', tax: '0.00', gross: '12.34' });
});

test('partial splits add back to the invoice in cents, including the last cent and zero receipts', () => {
  const invoice = { net: '3.00', tax: '0.57', gross: '3.57' };
  for (let cents = 0; cents <= 357; cents++) {
    const amount = `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
    const allocation = allocateAdvanceReceipt(invoice, '19.00', amount);
    assert(allocation);
    for (const key of ['net','tax','gross'] as const) assert(new Prisma.Decimal(allocation.received[key]).plus(allocation.unpaid[key]).eq(invoice[key]));
    assert(new Prisma.Decimal(allocation.received.net).plus(allocation.received.tax).eq(amount));
  }
  const legacy = { net: '0.06', tax: '0.02', gross: '0.08' };
  assert.deepEqual(allocateAdvanceReceipt(legacy, '19.00', '0.08')?.received, legacy);
  assert.equal(allocateAdvanceReceipt(invoice, '19.00', '3.58'), null);
  assert.equal(allocateAdvanceReceipt({ ...invoice, gross: '4.00' }, '19.00', '1.00'), null);
});

test('receipt preview distinguishes dates and removes reversed receipts before allocating tax', async () => {
  const receipt = { id:'receipt-a', kind:'RECEIPT', amount:new Prisma.Decimal('120.00'), paymentDate:new Date('2026-10-10'), method:'CASH', reference:'Test', reversalOfId:null };
  const reversed = { ...receipt, id:'receipt-cancelled', amount:new Prisma.Decimal('30.00') };
  const invoice = { id:'advance-a', number:'INV-A', currency:'EUR', taxTreatment:'STANDARD', status:'SENT', issueDate:new Date('2026-10-01'),
    subtotalAmount:new Prisma.Decimal('300.00'), taxAmount:new Prisma.Decimal('57.00'), totalAmount:new Prisma.Decimal('357.00'), items:[{taxRate:new Prisma.Decimal(19)}],
    payments:[receipt, { ...receipt, id:'same-day', amount:new Prisma.Decimal('20.00'), paymentDate:new Date('2026-10-20') },
      { ...receipt, id:'later', amount:new Prisma.Decimal('10.00'), paymentDate:new Date('2026-10-21') }, reversed,
      { ...reversed, id:'reverse-cancelled', kind:'REVERSAL', reversalOfId:reversed.id }], cancellationBooking:null, partialCancellationBooking:null };
  const db = { customerOrderBillingInvoice:{findMany:async()=>[{invoice}]} } as unknown as Parameters<typeof loadOrderAdvancePayments>[0];
  const rows = await loadOrderAdvancePayments(db,'company-a','order-a',false);
  assert.equal(rows[0].state,'PARTIAL');
  const order = { currency:'EUR', taxTreatment:'STANDARD', taxRate:'19.00', subtotalAmount:'1000.00', taxAmount:'190.00', totalAmount:'1190.00' };
  const preview = previewOrderAdvanceReceipts(order,rows,'2026-10-20');
  assert.equal(preview.state,'SAME_DAY_REVIEW');
  assert.deepEqual(preview.deducted,{net:'100.84',tax:'19.16',gross:'120.00'});
  assert.deepEqual(preview.payable,{net:'899.16',tax:'170.84',gross:'1070.00'});
  assert.equal(preview.advances[0].receivedGross,'150.00');
  assert.equal(preview.advances[0].outstandingGross,'207.00');
  assert.equal(preview.advances[0].onServiceDayGross,'20.00');
  assert.equal(preview.advances[0].afterServiceGross,'10.00');
  invoice.taxTreatment='REVERSE_CHARGE_13B';
  assert.equal(previewOrderAdvanceReceipts(order,await loadOrderAdvancePayments(db,'company-a','order-a',false),'2026-10-20').state,'REVIEW');
});
