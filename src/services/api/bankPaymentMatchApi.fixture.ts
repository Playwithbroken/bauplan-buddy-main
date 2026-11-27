import type { BankMatchEvent, BankPaymentMatches, BankReceiptTarget, BankReceiptResult } from './bankPaymentMatchApi';
export const bankMatchFixture = (): BankPaymentMatches => ({ schemaVersion: 1, organizationId: 'org-a', entry: { id: 'entry-1', accountIban: 'DE89370400440532013000', bookingId: 'TX1', bookingDate: '2026-10-03', name: 'Laborkunde', purpose: 'RE-1', amount: '30.00', currency: 'EUR', sourceImportId: 'import-1', sourceFileName: 'labor.csv', sourceSha256: 'a'.repeat(64) }, canLink: true, canCreateReceipt: true, originReceiptId: null, activeMatchId: null, linkLimitReached: false, candidatesTruncated: false, candidates: [{ invoiceId: 'invoice-1', paymentId: 'payment-1', invoiceNumber: 'RE-1', customerName: 'Laborkunde', paymentReference: 'Kontoauszug 1', paymentDate: '2026-10-03', amount: '30.00' }], events: [] });
export const matchEventFixture = (id = 'match-1'): BankMatchEvent => ({ id, kind: 'LINK', invoiceId: 'invoice-1', paymentId: 'payment-1', invoiceNumber: 'RE-1', customerName: 'Laborkunde', paymentReference: 'Kontoauszug 1', reason: 'Bankoriginal geprüft', reversalOfId: null, recordedBy: 'manager-id', createdAt: '2026-10-03T12:00:00Z' });
export const linkedMatchFixture = (): BankPaymentMatches => ({ ...bankMatchFixture(), canLink: false, canCreateReceipt: false, activeMatchId: 'match-1', candidates: [], events: [matchEventFixture()] });
export const unlinkedMatchFixture = (): BankPaymentMatches => ({ ...bankMatchFixture(), events: [matchEventFixture(), { ...matchEventFixture('unlink-1'), kind: 'UNLINK', reversalOfId: 'match-1', reason: 'Falsche Buchung ausgewählt' }] });
export const bankReceiptTargetFixture = (): BankReceiptTarget => ({ schemaVersion: 1, organizationId: 'org-a', entryId: 'entry-1', sourceSha256: 'a'.repeat(64), bankAmount: '30.00', paymentDate: '2026-10-03', invoiceId: 'invoice-1', invoiceNumber: 'RE-1', customerName: 'Laborkunde', currency: 'EUR', grossAmount: '119.00', balanceAmount: '119.00', balanceAfterAmount: '89.00', existingReceiptCount: 0, canRecord: true, blockedReason: null });
export const bankReceiptResultFixture = (): BankReceiptResult => ({ entryId: 'payment-new', replayed: false, data: { ...linkedMatchFixture(), originReceiptId: 'payment-new', events: [{ ...matchEventFixture(), paymentId: 'payment-new', paymentReference: 'Bankimport TX1' }] }, payment: { schemaVersion: 1, organizationId: 'org-a', invoiceId: 'invoice-1', number: 'RE-1', currency: 'EUR', status: 'SENT', grossAmount: '119.00', receivedAmount: '30.00', balanceAmount: '89.00', legacyPaid: false, canRecord: true, entries: [{ id: 'payment-new', kind: 'RECEIPT', amount: '30.00', paymentDate: '2026-10-03', method: 'BANK_TRANSFER', reference: 'Bankimport TX1', note: 'Original geprüft', reversalOfId: null, recordedBy: 'manager-id', createdAt: '2026-10-03T12:00:00Z', reversed: false }] } });

export const bankRefundTargetFixture=():import('./bankPaymentMatchApi').BankRefundTarget=>({schemaVersion:1,organizationId:'org-a',entryId:'entry-1',sourceSha256:'a'.repeat(64),bankAmount:'-30.00',paymentDate:'2026-10-03',invoiceId:'invoice-1',invoiceNumber:'RE-1',customerName:'Laborkunde',currency:'EUR',originalAmount:'119.00',outstandingAmount:'119.00',outstandingAfterAmount:'89.00',existingRefundCount:0,blockedReason:null,canRecord:true});
export const bankRefundCreationResultFixture=():BankReceiptResult=>{
  const result=bankReceiptResultFixture();const entry={...result.payment.entries[0]};
  return {...result,data:{...result.data,matchKind:'REFUND',enabled:true,entry:{...result.data.entry,amount:'-30.00'},originReceiptId:null,originRefundId:entry.id,creationEnabled:true,canCreateRefund:false},payment:{...result.payment,status:'CANCELLED',cancellationBooked:true,refundDueAmount:'119.00',receivedAmount:'119.00',balanceAmount:'0.00',canRecord:false,entries:[{...entry,id:'original-receipt',reference:'Auszug Original',amount:'119.00'}],refunds:{originalAmount:'119.00',refundedAmount:'30.00',outstandingAmount:'89.00',enabled:true,canRecord:true,entries:[{...entry,kind:'REFUND'}]}}};
};

export const bankRefundAllocationFixture=():import('./bankPaymentMatchApi').BankRefundAllocationReview=>{
  const row={invoiceId:'invoice-1',invoiceNumber:'RE-1',customerId:'customer-1',customerName:'Labor',status:'CANCELLED',currency:'EUR',bookingDate:'2026-10-03',amount:'50.00',originalAmount:'119.00',outstandingAmount:'119.00',existingRefundCount:0,blockedReason:null,canRecord:true,outstandingAfterAmount:'69.00'};
  return {schemaVersion:1,organizationId:'org-a',entryId:'entry-1',sourceSha256:'a'.repeat(64),bankAmount:'-75.00',paymentDate:'2026-10-03',checkedAt:'2026-10-03T12:00:00Z',fingerprint:'b'.repeat(64),writesPerformed:false,bookAvailable:false,totalAllocatedAmount:'75.00',differenceAmount:'0.00',ready:true,blockedReason:null,rows:[row,{...row,invoiceId:'invoice-2',invoiceNumber:'RE-2',amount:'25.00',outstandingAfterAmount:'94.00'}]};
};
export const bankReceiptAllocationFixture = (): import('./bankPaymentMatchApi').BankReceiptAllocationReview => {
  const bank = bankMatchFixture();
  const row = { invoiceId: 'invoice-1', invoiceNumber: 'RE-1', customerId: 'customer-1', customerName: 'Laborkunde', currency: 'EUR', amount: '10.00', outstandingAmount: '119.00', outstandingAfterAmount: '109.00', blockedReason: null, canRecord: true };
  return { schemaVersion: 1, kind: 'RECEIPT_ALLOCATION', organizationId: bank.organizationId, entryId: bank.entry.id, sourceSha256: bank.entry.sourceSha256, bankAmount: bank.entry.amount, bankRemainingAmount: bank.entry.amount, activeCustomerId: null, bookingMode: null, paymentDate: bank.entry.bookingDate,
    checkedAt: '2026-10-03T12:00:00Z', fingerprint: 'b'.repeat(64), writesPerformed: false, bookAvailable: false, canSaveDraft: true, draftRevision: null, totalAllocatedAmount: '30.00', differenceAmount: '0.00', ready: true, blockedReason: null,
    rows: [row, { ...row, invoiceId: 'invoice-2', invoiceNumber: 'RE-2', amount: '20.00', outstandingAfterAmount: '99.00' }] };
};
export const bankReceiptAllocationResultFixture = (reversed = false): import('./bankPaymentMatchApi').BankRefundAllocationResult => {
  const bank = bankMatchFixture(), preview = bankReceiptAllocationFixture();
  const group = { id: 'receipt-group', fingerprint: preview.fingerprint, sourceSha256: bank.entry.sourceSha256, reason: 'Original und Verteilung geprüft', recordedBy: 'manager-id',
    createdAt: preview.checkedAt, totalAmount: bank.entry.amount, reversed,
    reversal: reversed ? { id: 'receipt-undo', reason: 'Sammelzahlung begründet aufheben', recordedBy: 'manager-id', createdAt: preview.checkedAt } : null,
    rows: preview.rows.map((row, index) => ({ invoiceId: row.invoiceId, invoiceNumber: row.invoiceNumber, customerId: row.customerId, customerName: row.customerName, amount: row.amount, paymentId: `split-${index}` })) };
  return { allocationId: group.reversal?.id ?? group.id, replayed: false, data: { ...bank, receiptAllocations: [group], activeReceiptAllocationId: reversed ? null : group.id,
    canLink: reversed, canCreateReceipt: reversed, candidates: [] } };
};
export const bankPartialReceiptMatchesFixture = (completed = false): BankPaymentMatches => {
  const base = bankReceiptAllocationResultFixture().data;
  const full = base.receiptAllocations![0];
  const receiptAllocations = full.rows.slice(0, completed ? 2 : 1).map((row, index) => ({ ...full, id: `receipt-part-${index + 1}`, totalAmount: row.amount, rows: [row] }));
  return { ...base, receiptAllocations, activeReceiptAllocationId: receiptAllocations[0].id, receiptRemainingAmount: completed ? '0.00' : '20.00', canReviewReceiptAllocation: !completed };
};
export const bankRefundAllocationResultFixture=():import('./bankPaymentMatchApi').BankRefundAllocationResult=>{
  const preview=bankRefundAllocationFixture();
  const group:import('./bankPaymentMatchApi').BankRefundAllocation={id:'batch-1',fingerprint:preview.fingerprint,sourceSha256:preview.sourceSha256,reason:'Bankoriginal und Zahlungsavis geprüft',recordedBy:'manager-id',createdAt:preview.checkedAt,totalAmount:'75.00',reversed:false,reversal:null,rows:preview.rows.map((row,index)=>({invoiceId:row.invoiceId,invoiceNumber:row.invoiceNumber,customerName:row.customerName,refundId:'batch-refund-'+index,amount:row.amount}))};
  return {allocationId:group.id,replayed:false,data:{...bankMatchFixture(),matchKind:'REFUND',enabled:true,entry:{...bankMatchFixture().entry,amount:'-75.00'},canLink:false,canCreateReceipt:false,candidates:[],originRefundId:null,creationEnabled:true,canCreateRefund:false,allocationReviewEnabled:true,canReviewAllocation:false,allocations:[group],activeAllocationId:group.id}};
};
