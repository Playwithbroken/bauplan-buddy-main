import {parseBankRefundAllocationReview,reviewBankRefundAllocation,parseBankRefundAllocationBooking,bankRefundAllocationRequestHash} from '../src/domain/bankReceiptCreation';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bankReceiptEligibility, bankReceiptRequestHash, parseBankReceiptInput, parseBankReceiptAllocationBooking, parseBankReceiptAllocationDraft, parseBankReceiptAllocationReview, reviewBankReceiptAllocation, reviewNearDateReceipts } from '../src/domain/bankReceiptCreation';
import { presentPayments } from '../src/domain/invoicePayments';
import {parseBankRefundCreationInput,bankRefundCreationRequestHash,bankRefundCreationEligibility} from '../src/domain/bankReceiptCreation';
const invoice = () => ({ id: 'invoice-1', organizationId: 'org-a', number: 'RE-1', status: 'SENT', currency: 'EUR', totalAmount: '119.00', issueDate: new Date('2026-10-03'), dueDate: new Date('2026-10-04'), payments: [] });
const input = { invoiceId: 'invoice-1', reason: 'Original geprüft', idempotencyKey: 'stable-key', expectedBalanceAmount: '119.00', expectedSourceSha256: 'a'.repeat(64), confirmation: 'RECORD_AND_LINK_BANK_RECEIPT' };
test('a new bank refund requires its own confirmation and reviewed credit, without client-controlled date or amount',()=>{
  const {expectedBalanceAmount,...rest}=input;const value={...rest,expectedOutstandingAmount:expectedBalanceAmount,confirmation:'RECORD_AND_LINK_BANK_REFUND'};
  const parsed=parseBankRefundCreationInput(value);assert.equal(parsed.expectedOutstandingAmount,'119.00');
  for(const patch of [{expectedBalanceAmount:'119.00'},{expectedOutstandingAmount:'0.00'},{expectedOutstandingAmount:'1.001'},{confirmation:'RECORD_AND_LINK_BANK_RECEIPT'},{amount:'50.00'},{paymentDate:'2026-11-08'},{recordedBy:'forged'}])assert.throws(()=>parseBankRefundCreationInput({...value,...patch}));
  assert.notEqual(bankRefundCreationRequestHash('entry-1',parsed),bankReceiptRequestHash('entry-1',parseBankReceiptInput(input)));
});
test('bank refunds calculate remaining credit and block existing payments, excess, invalid dates and unavailable bank evidence',()=>{
  const receipt={id:'receipt',kind:'RECEIPT',amount:'119.00',paymentDate:new Date('2026-10-03'),method:'BANK_TRANSFER',reference:'Auszug 1',note:null,reversalOfId:null,recordedBy:'manager',createdAt:new Date()};
  const source={...invoice(),status:'CANCELLED',payments:[receipt],cancellationBooking:{bookingDate:new Date('2026-10-03'),refundDueAmount:'119.00',refunds:[] as typeof receipt[]}};
  const entry={amount:'-30.00',bookingDate:'2026-10-03'},summary=presentPayments(source,true);
  assert.equal(bankRefundCreationEligibility(summary,'2026-10-03',entry,true).outstandingAfterAmount,'89.00');
  assert.equal(bankRefundCreationEligibility(summary,'2026-10-03',{...entry,amount:'-119.00'},true).outstandingAfterAmount,'0.00');
  assert.equal(bankRefundCreationEligibility(summary,'2026-10-03',{...entry,amount:'-119.01'},true).blockedReason,'exceeds_credit');
  assert.equal(bankRefundCreationEligibility(summary,'2026-10-04',entry,true).blockedReason,'date_before_cancellation');
  assert.equal(bankRefundCreationEligibility(summary,'2026-10-03',entry,false).blockedReason,'bank_unavailable');
  assert.equal(bankRefundCreationEligibility(summary,'2026-10-03',{...entry,amount:'30.00'},true).blockedReason,'bank_unavailable');
  const refund={...receipt,id:'refund',kind:'REFUND',amount:'30.00'};source.cancellationBooking.refunds=[refund];
  const duplicate=presentPayments(source,true);assert.equal(bankRefundCreationEligibility(duplicate,'2026-10-03',entry,true).blockedReason,'existing_refund');
  source.cancellationBooking.refunds.push({...refund,id:'undo',kind:'REVERSAL',reversalOfId:refund.id,note:'Falsche Erfassung'});
  assert.equal(bankRefundCreationEligibility(presentPayments(source,true),'2026-10-03',entry,true).canRecord,true);
});
test('bank receipt input requires hash-bound source, reviewed balance, exact confirmation and no client-controlled money/date/actor', () => {
  const parsed = parseBankReceiptInput(input); assert.equal(parsed.expectedBalanceAmount, '119.00');
  for (const patch of [{ amount: '30.00' }, { paymentDate: '2026-10-03' }, { method: 'CASH' }, { recordedBy: 'forged' }, { organizationId: 'other' }, { sourceBankEntryId: 'other' }, { expectedBalanceAmount: 119 }, { expectedBalanceAmount: '119.001' }, { expectedBalanceAmount: '0.00' }, { expectedSourceSha256: 'bad' }, { confirmation: 'LINK_EXISTING_BANK_RECEIPT' }, { reason: 'abcd' }]) assert.throws(() => parseBankReceiptInput({ ...input, ...patch }));
  assert.notEqual(bankReceiptRequestHash('entry-1', parsed), bankReceiptRequestHash('entry-2', parsed));
  assert.notEqual(bankReceiptRequestHash('entry-1', parsed), bankReceiptRequestHash('entry-1', { ...parsed, expectedBalanceAmount: '118.00' }));
  const reviewed = parseBankReceiptInput({ ...input, reviewedNearDateFingerprint: 'b'.repeat(64) });
  assert.notEqual(bankReceiptRequestHash('entry-1', parsed), bankReceiptRequestHash('entry-1', reviewed));
  assert.throws(() => parseBankReceiptInput({ ...input, reviewedNearDateFingerprint: 'bad' }));
});
test('near-date review spans seven calendar days across months and excludes exact, corrected and non-transfer receipts', () => {
  const receipt = (id: string, date: string, patch = {}) => ({ id, kind: 'RECEIPT', amount: '5.00', paymentDate: new Date(date), method: 'BANK_TRANSFER', reference: 'Bezug ' + id, note: null, reversalOfId: null, recordedBy: 'manager', createdAt: new Date(), ...patch });
  const receipts = [receipt('before', '2026-09-26'), receipt('after', '2026-10-10'), receipt('outside', '2026-10-11'), receipt('exact', '2026-10-03'),
    receipt('cash', '2026-10-02', { method: 'CASH' }), receipt('other-amount', '2026-10-02', { amount: '4.99' }), receipt('corrected', '2026-10-02'),
    receipt('undo', '2026-10-02', { kind: 'REVERSAL', reversalOfId: 'corrected', reference: 'Bezug corrected', note: 'Korrigiert' })];
  const entry = { id: 'bank-a', sourceSha256: 'a'.repeat(64), amount: '5.00', bookingDate: '2026-10-03' };
  const summary = presentPayments({ ...invoice(), issueDate: new Date('2026-09-01'), payments: receipts });
  const review = reviewNearDateReceipts(summary, entry)!;
  assert.deepEqual(review.receipts.map(row => row.id), ['before', 'after']);
  assert.notEqual(reviewNearDateReceipts(summary, { ...entry, id: 'bank-b' })?.fingerprint, review.fingerprint);
  assert.notEqual(reviewNearDateReceipts({ ...summary, entries: summary.entries.filter(row => row.id !== 'after') }, entry)?.fingerprint, review.fingerprint);
  assert.equal(reviewNearDateReceipts(presentPayments(invoice()), entry), null);
});
test('bank receipt eligibility computes exact partial/full balances and refuses excess, unavailable bank, draft and advances', () => {
  const summary = presentPayments(invoice()); const entry = { amount: '30.00', bookingDate: '2026-10-03' };
  assert.equal(bankReceiptEligibility(summary, '2026-10-03', entry, true).balanceAfterAmount, '89.00');
  assert.equal(bankReceiptEligibility(summary, '2026-10-03', { ...entry, amount: '119.00' }, true).balanceAfterAmount, '0.00');
  assert.equal(bankReceiptEligibility(summary, '2026-10-03', { ...entry, amount: '119.01' }, true).blockedReason, 'exceeds_balance');
  assert.equal(bankReceiptEligibility(summary, '2026-10-04', entry, true).blockedReason, 'date_before_invoice');
  assert.equal(bankReceiptEligibility(summary, '2026-10-03', entry, false).blockedReason, 'bank_unavailable');
  assert.equal(bankReceiptEligibility(presentPayments({ ...invoice(), status: 'DRAFT' }), '2026-10-03', entry, true).blockedReason, 'invoice_not_recordable');
});
test('an existing receipt blocks new bank capture even with another reference or an existing match; reversal frees the correction path', () => {
  const original = { id: 'receipt-1', kind: 'RECEIPT', amount: '30.00', paymentDate: new Date('2026-10-03'), method: 'BANK_TRANSFER', reference: 'Different manual reference', note: null, reversalOfId: null, recordedBy: 'manager', createdAt: new Date() };
  const summary = presentPayments({ ...invoice(), payments: [original] }); const entry = { amount: '30.00', bookingDate: '2026-10-03' };
  assert.equal(bankReceiptEligibility(summary, '2026-10-03', entry, true).blockedReason, 'existing_receipt');
  const reversed = presentPayments({ ...invoice(), payments: [original, { ...original, id: 'undo-1', kind: 'REVERSAL', reversalOfId: original.id, note: 'Correction reason' }] });
  assert.equal(bankReceiptEligibility(reversed, '2026-10-03', entry, true).canRecord, true);
});

test('receipt allocation has a dedicated confirmation and refuses duplicate invoice numbers and client-supplied totals', () => {
  const input = { allocations: [{ invoiceNumber: ' RE-1 ', amount: '30.00' }, { invoiceNumber: 'RE-2', amount: '80.00' }], expectedSourceSha256: 'a'.repeat(64), confirmation: 'CHECK_BANK_RECEIPT_ALLOCATION' };
  assert.equal(parseBankReceiptAllocationReview(input).allocations[0].invoiceNumber, 'RE-1');
  assert.throws(() => parseBankRefundAllocationReview(input));
  for (const patch of [{ bankAmount: '110.00' }, { allocations: [input.allocations[0], { invoiceNumber: 're-1', amount: '80.00' }] }, { allocations: [] }]) {
    assert.throws(() => parseBankReceiptAllocationReview({ ...input, ...patch }));
  }
  const one = { allocations: [input.allocations[0]], expectedSourceSha256: input.expectedSourceSha256 };
  assert.equal(parseBankReceiptAllocationReview({ ...one, confirmation: input.confirmation }).allocations.length, 1);
  assert.throws(() => parseBankReceiptAllocationBooking({ ...one, confirmation: 'BOOK_BANK_RECEIPT_ALLOCATION', reason: 'Original geprüft', expectedFingerprint: 'c'.repeat(64), idempotencyKey: 'unique-key' }));
  const draft = { ...one, confirmation: 'SAVE_BANK_RECEIPT_ALLOCATION_DRAFT', expectedRevision: null, expectedFingerprint: 'c'.repeat(64) };
  assert.equal(parseBankReceiptAllocationDraft(draft).expectedRevision, null);
  assert.equal(parseBankReceiptAllocationDraft({ ...draft, expectedRevision: 1 }).expectedRevision, 1);
  for (const expectedRevision of [undefined, 0, '1', 1.5, 2_147_483_647]) assert.throws(() => parseBankReceiptAllocationDraft({ ...draft, expectedRevision }));
});

test('receipt allocation previews exact cents, current balances and duplicate risks without booking', () => {
  const first = { summary: presentPayments(invoice()), customerId: 'one', customerName: 'Labor', issueDate: '2026-10-03', amount: '30.00', ledgerHash: 'a'.repeat(64) };
  const second = { ...first, summary: presentPayments({ ...invoice(), id: 'invoice-2', number: 'RE-2' }), amount: '80.00' };
  const input = { organizationId: 'org-a', entryId: 'bank-entry', sourceSha256: 'b'.repeat(64), bankHistoryHash: 'c'.repeat(64), bankAmount: '110.00', paymentDate: '2026-10-04', checkedAt: new Date('2026-10-04'), rows: [first, second] };
  const result = reviewBankReceiptAllocation(input);
  assert.equal(result.ready, true); assert.equal(result.writesPerformed, false); assert.equal(result.bookAvailable, false);
  const partial = reviewBankReceiptAllocation({ ...input, rows: [first] }, true);
  assert.equal(partial.canSaveDraft, true); assert.equal(partial.differenceAmount, '80.00'); assert.equal(partial.bookAvailable, false);
  const single = reviewBankReceiptAllocation({ ...input, bankAmount: '30.00', rows: [first] }, true);
  assert.equal(single.canSaveDraft, false); assert.equal(single.blockedReason, 'single_invoice'); assert.equal(single.bookAvailable, false);
  const firstPart = reviewBankReceiptAllocation({ ...input, rows: [first] }, true, true);
  assert.equal(firstPart.bookingMode, 'PARTIAL'); assert.equal(firstPart.ready, false); assert.equal(firstPart.bookAvailable, true);
  const activeRows = [{ customerId: first.customerId, invoiceId: first.summary.invoiceId }];
  const rest = { ...input, bankRemainingAmount: '80.00', activeRows, rows: [second] };
  const finalPart = reviewBankReceiptAllocation(rest, true, true);
  assert.equal(finalPart.ready, true); assert.equal(finalPart.bookingMode, 'PARTIAL'); assert.equal(finalPart.differenceAmount, '0.00');
  assert.equal(reviewBankReceiptAllocation({ ...rest, rows: [first] }, true, true).rows[0].blockedReason, 'invoice_already_allocated');
  assert.equal(reviewBankReceiptAllocation({ ...rest, rows: [{ ...second, customerId: 'foreign' }] }, true, true).blockedReason, 'different_customers');
  assert.deepEqual(result.rows.map(row => row.outstandingAfterAmount), ['89.00', '39.00']);
  assert.equal(reviewBankReceiptAllocation({ ...input, bankAmount: '110.01' }).differenceAmount, '0.01');
  assert.equal(reviewBankReceiptAllocation({ ...input, rows: [first, { ...second, customerId: 'two' }] }).blockedReason, 'different_customers');
  assert.equal(reviewBankReceiptAllocation({ ...input, paymentDate: '2026-10-02' }).rows[0].blockedReason, 'date_before_invoice');
  assert.equal(reviewBankReceiptAllocation({ ...input, bankAmount: '210.00', rows: [first, { ...second, amount: '180.00' }] }).rows[1].blockedReason, 'exceeds_balance');
  const receipt = { id: 'near', kind: 'RECEIPT', amount: '30.00', paymentDate: new Date('2026-10-03'), method: 'BANK_TRANSFER', reference: 'Beleg A', note: null, reversalOfId: null, recordedBy: 'manager', createdAt: new Date() };
  const updated = reviewBankReceiptAllocation({ ...input, rows: [{ ...first, summary: presentPayments({ ...invoice(), payments: [receipt] }), ledgerHash: 'd'.repeat(64) }, second] });
  assert.equal(updated.rows[0].blockedReason, 'near_date_receipt'); assert.equal(updated.rows[0].outstandingAfterAmount, null); assert.notEqual(updated.fingerprint, result.fingerprint);
  assert.equal(updated.canSaveDraft, false);
});

const allocationFixture=()=>{
  const receipt={id:'paid',kind:'RECEIPT',amount:'119.00',paymentDate:new Date('2026-10-03'),method:'BANK_TRANSFER',reference:'Original geprüft',note:null,reversalOfId:null,recordedBy:'manager',createdAt:new Date('2026-10-03')};
  const summary=presentPayments({...invoice(),status:'CANCELLED',payments:[receipt],cancellationBooking:{bookingDate:new Date('2026-10-03'),refundDueAmount:'119.00',refunds:[]}},true);
  const first={invoiceId:'one',invoiceNumber:'RE-1',customerId:'customer',customerName:'Labor',status:'CANCELLED',currency:'EUR',bookingDate:'2026-10-03',amount:'50.00',summary,ledgerHash:'a'.repeat(64)};
  return {organizationId:'org-a',entryId:'entry',sourceSha256:'b'.repeat(64),bankHistoryHash:'c'.repeat(64),bankAmount:'-75.00',paymentDate:'2026-10-03',checkedAt:new Date('2026-10-03T12:00:00Z'),rows:[first,{...first,invoiceId:'two',invoiceNumber:'RE-2',amount:'25.00'}]};
};
test('allocation review requires 2-20 distinct original invoice numbers and exact positive cents without spoofed fields',()=>{
  const input={allocations:[{invoiceNumber:'RE-1',amount:'50.00'},{invoiceNumber:'RE-2',amount:'25.00'}],expectedSourceSha256:'a'.repeat(64),confirmation:'CHECK_BANK_REFUND_ALLOCATION'};
  assert.equal(parseBankRefundAllocationReview(input).allocations.length,2);
  for(const patch of [{organizationId:'other'},{confirmation:'BOOK_BANK_REFUND_ALLOCATION'},{expectedSourceSha256:'bad'},{allocations:input.allocations.slice(0,1)},{allocations:[input.allocations[0],{invoiceNumber:' re-1 ',amount:'1.00'}]},{allocations:[input.allocations[0],{invoiceNumber:'RE-2',amount:'0.001'}]},{allocations:Array.from({length:21},(_,i)=>({invoiceNumber:'RE-'+i,amount:'1.00'}))}])assert.throws(()=>parseBankRefundAllocationReview({...input,...patch}));
});
test('a fully checked allocation is read-only, uses exact totals and binds the review to both bank and invoice histories',()=>{
  const fixture=allocationFixture(),original=JSON.stringify(fixture),review=reviewBankRefundAllocation(fixture);
  assert.equal(review.ready,true);assert.equal(review.bookAvailable,false);assert.equal(review.writesPerformed,false);assert.equal(review.differenceAmount,'0.00');assert.deepEqual(review.rows.map(row=>row.outstandingAfterAmount),['69.00','94.00']);assert.equal(JSON.stringify(fixture),original);
  assert.equal(review.fingerprint,reviewBankRefundAllocation({...fixture,checkedAt:new Date('2026-10-03T13:00:00Z')}).fingerprint);
  assert.notEqual(review.fingerprint,reviewBankRefundAllocation({...fixture,bankHistoryHash:'d'.repeat(64)}).fingerprint);
  assert.notEqual(review.fingerprint,reviewBankRefundAllocation({...fixture,rows:fixture.rows.map((row,i)=>i?{...row,ledgerHash:'e'.repeat(64)}:row)}).fingerprint);
});
test('review reports missing/excess cents, mixed customers, excessive claims and invalid dates without booking anything',()=>{
  const fixture=allocationFixture();
  assert.equal(reviewBankRefundAllocation({...fixture,bankAmount:'-75.01'}).differenceAmount,'0.01');
  assert.equal(reviewBankRefundAllocation({...fixture,bankAmount:'-74.99'}).differenceAmount,'-0.01');
  assert.equal(reviewBankRefundAllocation({...fixture,rows:fixture.rows.map((row,i)=>i?{...row,customerId:'other'}:row)}).blockedReason,'different_customers');
  assert.equal(reviewBankRefundAllocation({...fixture,paymentDate:'2026-10-02'}).rows[0].blockedReason,'date_before_cancellation');
  assert.equal(reviewBankRefundAllocation({...fixture,bankAmount:'-145.00',rows:[{...fixture.rows[0],amount:'120.00'},fixture.rows[1]]}).rows[0].blockedReason,'exceeds_credit');
  assert.throws(()=>reviewBankRefundAllocation({...fixture,rows:[fixture.rows[0],fixture.rows[0]]}));
});
test('collective writes bind source, reviewed histories, reason and action; corrections accept no replacement rows or client actor',()=>{
  const fixture=allocationFixture(),review=reviewBankRefundAllocation(fixture,true);
  assert.equal(review.bookAvailable,true);assert.equal(review.writesPerformed,false);
  assert.equal(reviewBankRefundAllocation({...fixture,bankAmount:'-75.01'},true).bookAvailable,false);
  const input={allocations:fixture.rows.map(row=>({invoiceNumber:row.invoiceNumber,amount:row.amount})),expectedSourceSha256:fixture.sourceSha256,expectedFingerprint:review.fingerprint,reason:'Bankoriginal und Zahlungsavis geprüft',idempotencyKey:'allocation-key',confirmation:'BOOK_BANK_REFUND_ALLOCATION'};
  const parsed=parseBankRefundAllocationBooking(input);assert.equal(parsed.allocations.length,2);
  for(const patch of [{organizationId:'other'},{recordedBy:'forged'},{expectedFingerprint:'bad'},{reason:'kurz'},{confirmation:'CHECK_BANK_REFUND_ALLOCATION'},{amount:'75.00'},{idempotencyKey:'x'}])assert.throws(()=>parseBankRefundAllocationBooking({...input,...patch}));
  const reversal={reason:input.reason,idempotencyKey:'reverse-key',expectedFingerprint:review.fingerprint,confirmation:'REVERSE_BANK_REFUND_ALLOCATION'};
  assert.equal(parseBankRefundAllocationBooking(reversal,true).allocations.length,0);
  assert.throws(()=>parseBankRefundAllocationBooking({...reversal,allocations:input.allocations},true));
  assert.notEqual(bankRefundAllocationRequestHash('entry',null,parsed),bankRefundAllocationRequestHash('other',null,parsed));
  assert.notEqual(bankRefundAllocationRequestHash('entry',null,parsed),bankRefundAllocationRequestHash('entry','batch',parsed));
});
