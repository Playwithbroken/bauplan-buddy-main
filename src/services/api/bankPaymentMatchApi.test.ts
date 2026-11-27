import {writeBankRefundAllocation,checkBankRefundAllocation,validateBankRefundAllocationReview,checkBankReceiptAllocation,validateBankReceiptAllocationReview,writeBankReceiptAllocation,getBankReceiptAllocationDraft,saveBankReceiptAllocationDraft} from './bankPaymentMatchApi';
import {bankRefundAllocationResultFixture,bankRefundAllocationFixture,bankReceiptAllocationFixture,bankReceiptAllocationResultFixture,bankPartialReceiptMatchesFixture} from './bankPaymentMatchApi.fixture';
import {validateBankRefundTarget,recordBankRefund} from './bankPaymentMatchApi';
import {bankRefundTargetFixture,bankRefundCreationResultFixture} from './bankPaymentMatchApi.fixture';
import {validateBankRefundMatches,writeBankRefundMatch} from './bankPaymentMatchApi';
import { apiClient } from '@/services/apiClient';
import { getBankPaymentMatches, getBankReceiptTarget, recordBankReceipt, validateBankReceiptTarget, validateBankPaymentMatches, writeBankPaymentMatch } from './bankPaymentMatchApi';
import { bankMatchFixture, bankReceiptResultFixture, bankReceiptTargetFixture, linkedMatchFixture, matchEventFixture, unlinkedMatchFixture } from './bankPaymentMatchApi.fixture';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn(), put: jest.fn() } }));
beforeEach(() => jest.clearAllMocks());
it('validates the remaining bank amount across multiple active groups and sends a dedicated partial confirmation', async () => {
  const initial = bankPartialReceiptMatchesFixture(), finished = bankPartialReceiptMatchesFixture(true), { entry } = initial;
  const groups = finished.receiptAllocations!;
  expect(validateBankPaymentMatches(initial, 'org-a', entry.id).receiptRemainingAmount).toBe('20.00');
  expect(() => validateBankPaymentMatches({ ...initial, receiptRemainingAmount: '19.99' }, 'org-a', entry.id)).toThrow();
  expect(() => validateBankPaymentMatches({ ...finished, receiptAllocations: [groups[0], { ...groups[1], rows: [{ ...groups[1].rows[0], invoiceId: groups[0].rows[0].invoiceId }] }] }, 'org-a', entry.id)).toThrow();
  const expected = { data: finished, allocationId: groups[1].id, replayed: false };
  (apiClient.post as jest.Mock).mockResolvedValue(expected);
  const { invoiceNumber, amount } = groups[1].rows[0];
  await expect(writeBankReceiptAllocation('org-a', entry, { kind: 'BOOK', partial: true, allocations: [{ invoiceNumber, amount }],
    expectedFingerprint: groups[1].fingerprint, reason: groups[1].reason, expectedSourceSha256: entry.sourceSha256, idempotencyKey: 'partial-key' })).resolves.toEqual(expected);
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/payment-matches/allocations', expect.objectContaining({ confirmation: 'BOOK_BANK_RECEIPT_PARTIAL_ALLOCATION' }), { retries: 0 });
});
it('round-trips a partial draft only against the same bank source and expected revision', async () => {
  const entry = bankMatchFixture().entry;
  const full = bankReceiptAllocationFixture();
  const partial = { ...full, rows: full.rows.slice(0,1), differenceAmount: '20.00', totalAllocatedAmount: '10.00', ready: false, blockedReason: 'amount_mismatch' as const, draftRevision: 1 };
  const allocations = [{ invoiceNumber: 'RE-1', amount: '10.00' }];
  expect(validateBankReceiptAllocationReview(partial, 'org-a', entry, allocations).bookAvailable).toBe(false);
  expect(() => validateBankReceiptAllocationReview({ ...partial, bookAvailable: true }, 'org-a', entry, allocations)).toThrow();
  const saved = { organizationId: 'org-a', entryId: entry.id, sourceSha256: entry.sourceSha256, updatedAt: full.checkedAt, revision: 2, allocations };
  (apiClient.get as jest.Mock).mockResolvedValueOnce({ data: null }).mockResolvedValueOnce({ data: { ...saved, entryId: 'foreign' } }).mockResolvedValueOnce({ data: saved });
  await expect(getBankReceiptAllocationDraft('org-a', entry)).resolves.toBeNull();
  await expect(getBankReceiptAllocationDraft('org-a', entry)).rejects.toThrow();
  await expect(getBankReceiptAllocationDraft('org-a', entry)).resolves.toEqual(saved);
  (apiClient.put as jest.Mock).mockResolvedValueOnce({ data: { ...saved, revision: 3 } }).mockResolvedValueOnce({ data: saved });
  await expect(saveBankReceiptAllocationDraft('org-a', entry, partial, null)).rejects.toThrow();
  await expect(saveBankReceiptAllocationDraft('org-a', entry, partial, 1)).rejects.toThrow();
  await expect(saveBankReceiptAllocationDraft('org-a', entry, partial, 1)).resolves.toEqual(saved);
  expect(apiClient.put).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/payment-matches/allocation-draft', expect.objectContaining({ expectedRevision: 1, allocations }), { retries: 0 });
});
it('checks a positive allocation against the exact source and requested cents, distinguishing a ready preview from a write', async () => {
  const entry = bankMatchFixture().entry;
  const review = bankReceiptAllocationFixture();
  const allocations = review.rows.map(({ invoiceNumber, amount }) => ({ invoiceNumber, amount }));
  (apiClient.post as jest.Mock).mockResolvedValue({ data: review });
  await expect(checkBankReceiptAllocation('org-a', entry, allocations)).resolves.toEqual(review);
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/bank-statement-entries/entry-1/payment-matches/allocation-review', { allocations, expectedSourceSha256: entry.sourceSha256, confirmation: 'CHECK_BANK_RECEIPT_ALLOCATION' }, { retries: 0 });
  expect(validateBankReceiptAllocationReview({ ...review, bookAvailable: true, bookingMode: 'FULL' }, 'org-a', entry, allocations).bookAvailable).toBe(true);
  for (const patch of [{ writesPerformed: true }, { sourceSha256: 'c'.repeat(64) }, { ready: false }, { differenceAmount: '0.01' }, { rows: [{ ...review.rows[0], outstandingAfterAmount: '108.99' }, review.rows[1]] }]) {
    expect(() => validateBankReceiptAllocationReview({ ...review, ...patch }, 'org-a', entry, allocations)).toThrow();
  }
});
it('validates collective receipt booking and reversal against the saved group, rejecting concurrent single availability', async () => {
  const booked = bankReceiptAllocationResultFixture();
  const { entry } = booked.data, group = booked.data.receiptAllocations![0];
  const common = { expectedFingerprint: group.fingerprint, reason: group.reason, idempotencyKey: 'bank-group-key' };
  const operation = { ...common, kind: 'BOOK' as const, expectedSourceSha256: entry.sourceSha256, allocations: group.rows.map(({ invoiceNumber, amount }) => ({ invoiceNumber, amount })) };
  (apiClient.post as jest.Mock).mockResolvedValueOnce({ ...booked, data: { ...booked.data, canCreateReceipt: true } }).mockResolvedValueOnce(booked);
  await expect(writeBankReceiptAllocation('org-a', entry, operation)).rejects.toThrow();
  await expect(writeBankReceiptAllocation('org-a', entry, operation)).resolves.toEqual(booked);
  const reversed = bankReceiptAllocationResultFixture(true);
  (apiClient.post as jest.Mock).mockResolvedValueOnce(reversed);
  await expect(writeBankReceiptAllocation('org-a', entry, { ...common, kind: 'REVERSAL', allocationId: group.id, reason: reversed.data.receiptAllocations![0].reversal!.reason })).resolves.toEqual(reversed);
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/payment-matches/allocations/receipt-group/reversals', expect.objectContaining({ confirmation: 'REVERSE_BANK_RECEIPT_ALLOCATION' }), { retries: 0 });
});
it('accepts nearby link candidates only for a filtered invoice and validates the reviewed date in the saved history', async () => {
  const fixture = bankMatchFixture();
  const reviewedPaymentDate = '2026-09-26';
  const candidate = { ...fixture.candidates[0], paymentDate: reviewedPaymentDate };
  const filtered = { ...fixture, nearDateEnabled: true, candidates: [candidate] };
  (apiClient.get as jest.Mock).mockResolvedValue({ data: filtered });
  expect((await getBankPaymentMatches('org-a', 'entry-1', candidate.invoiceNumber)).candidates).toEqual([candidate]);
  await expect(getBankPaymentMatches('org-a', 'entry-1')).rejects.toThrow();
  await expect(getBankPaymentMatches('org-a', 'entry-1', 'OTHER')).rejects.toThrow();
  expect(() => validateBankPaymentMatches({ ...filtered, nearDateEnabled: false }, 'org-a', 'entry-1')).toThrow();
  expect(() => validateBankPaymentMatches({ ...filtered, candidates: [{ ...candidate, paymentDate: '2026-09-25' }] }, 'org-a', 'entry-1')).toThrow();
  const saved = linkedMatchFixture();
  const operation = { kind: 'LINK' as const, invoiceId: candidate.invoiceId, paymentId: candidate.paymentId, reason: saved.events[0].reason, idempotencyKey: 'date-match-key', reviewedPaymentDate };
  (apiClient.post as jest.Mock).mockResolvedValueOnce({ data: saved, replayed: false });
  await expect(writeBankPaymentMatch('org-a', 'entry-1', operation)).rejects.toThrow();
  (apiClient.post as jest.Mock).mockResolvedValueOnce({ data: { ...saved, nearDateEnabled: false, events: [{ ...saved.events[0], reviewedPaymentDate }] }, replayed: true });
  await expect(writeBankPaymentMatch('org-a', 'entry-1', operation)).resolves.toMatchObject({ replayed: true });
});
it('requires exact source, organization, invoice and cent-accurate remainder for a new receipt target', async () => {
  const entry = bankMatchFixture().entry; const target = bankReceiptTargetFixture();
  expect(validateBankReceiptTarget(target, 'org-a', entry).balanceAfterAmount).toBe('89.00');
  for (const patch of [{ organizationId: 'org-b' }, { entryId: 'another-entry' }, { sourceSha256: 'b'.repeat(64) }, { bankAmount: '30.01' }, { paymentDate: '2026-10-02' }, { balanceAfterAmount: '89.01' }, { currency: 'USD' }, { existingReceiptCount: 1 }, { canRecord: false }, { blockedReason: 'made-up' }]) expect(() => validateBankReceiptTarget({ ...target, ...patch }, 'org-a', entry)).toThrow();
  expect(validateBankReceiptTarget({ ...target, canRecord: false, blockedReason: 'existing_receipt', existingReceiptCount: 1, balanceAfterAmount: null }, 'org-a', entry).canRecord).toBe(false);
  (apiClient.get as jest.Mock).mockResolvedValue({ data: target }); await getBankReceiptTarget('org-a', entry, 'RE-1');
  expect(apiClient.get).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/payment-matches/receipt-target', { params: { invoiceNumber: 'RE-1' }, retries: 0 });
  await expect(getBankReceiptTarget('org-a', entry, 'NOT-RE-1')).rejects.toThrow();
});
it('validates the fingerprint and rejects invalid dates and duplicate rows in a near-date review', () => {
  const entry = bankMatchFixture().entry;
  const receipt = { id: 'receipt-near', paymentDate: '2026-09-26', reference: 'Geprüfter Beleg' };
  const target = { ...bankReceiptTargetFixture(), nearDateReview: { fingerprint: 'c'.repeat(64), receipts: [receipt] } };
  expect(validateBankReceiptTarget(target, 'org-a', entry).nearDateReview).toEqual(target.nearDateReview);
  for (const patch of [{ fingerprint: 'bad' }, { receipts: [receipt, receipt] }, { receipts: [] }, { receipts: [{ ...receipt, paymentDate: entry.bookingDate }] }, { receipts: [{ ...receipt, paymentDate: '2026-09-25' }] }]) {
    expect(() => validateBankReceiptTarget({ ...target, nearDateReview: { ...target.nearDateReview, ...patch } }, 'org-a', entry)).toThrow();
  }
});
it('validates both payment ledger and immutable bank proof before confirming a new receipt', async () => {
  const entry = bankMatchFixture().entry; const operation = { invoiceId: 'invoice-1', reason: 'Neuen Eingang geprüft', idempotencyKey: 'receipt-key', expectedBalanceAmount: '119.00', expectedSourceSha256: entry.sourceSha256 };
  const result = bankReceiptResultFixture(); (apiClient.post as jest.Mock).mockResolvedValue(result);
  expect((await recordBankReceipt('org-a', entry, operation)).payment.balanceAmount).toBe('89.00');
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/payment-matches/receipts', { ...operation, confirmation: 'RECORD_AND_LINK_BANK_RECEIPT' }, { retries: 0 });
  for (const patch of [{ payment: null }, { entryId: 'not-the-receipt' }, { replayed: 'yes' }, { data: linkedMatchFixture() }, { payment: { ...result.payment, balanceAmount: '88.00' } }]) {
    (apiClient.post as jest.Mock).mockResolvedValue({ ...result, ...patch }); await expect(recordBankReceipt('org-a', entry, operation)).rejects.toThrow();
  }
  const undo = { ...result.data.events[0], id: 'undo-1', kind: 'UNLINK' as const, reversalOfId: result.data.events[0].id };
  (apiClient.post as jest.Mock).mockResolvedValue({ ...result, replayed: true, data: { ...result.data, canLink: true, activeMatchId: null, events: [...result.data.events, undo] } });
  const replay = await recordBankReceipt('org-a', entry, operation); expect(replay.replayed).toBe(true); expect(replay.data.activeMatchId).toBeNull(); expect(replay.data.canCreateReceipt).toBe(false);
});
it('retains the bank origin after unlinking and rejects pretending that the entry is available again', () => {
  const result = bankReceiptResultFixture(); const undo = { ...result.data.events[0], id: 'undo-1', kind: 'UNLINK' as const, reversalOfId: result.data.events[0].id };
  const data = { ...result.data, canLink: true, activeMatchId: null, events: [...result.data.events, undo] };
  expect(validateBankPaymentMatches(data, 'org-a', 'entry-1').canCreateReceipt).toBe(false);
  expect(() => validateBankPaymentMatches({ ...data, canCreateReceipt: true }, 'org-a', 'entry-1')).toThrow();
  expect(() => validateBankPaymentMatches({ ...data, candidates: bankMatchFixture().candidates }, 'org-a', 'entry-1')).toThrow();
});
it('validates organization, source evidence, exact amounts and dates before offering candidates', () => {
  expect(validateBankPaymentMatches(bankMatchFixture(), 'org-a', 'entry-1').candidates).toHaveLength(1);
  const base = bankMatchFixture();
  for (const patch of [{ organizationId: 'org-b' }, { entry: { ...base.entry, id: 'other' } }, { entry: { ...base.entry, amount: '30.001' } }, { entry: { ...base.entry, bookingDate: '2026-02-30' } }, { entry: { ...base.entry, sourceSha256: 'bad' } }, { candidates: [{ ...base.candidates[0], amount: '29.99' }] }, { candidates: [{ ...base.candidates[0], paymentDate: '2026-10-02' }] }, { candidates: [...base.candidates, ...base.candidates] }]) expect(() => validateBankPaymentMatches({ ...base, ...patch }, 'org-a', 'entry-1')).toThrow();
});
it('derives one active link from immutable corrections and refuses inconsistent history', () => {
  expect(validateBankPaymentMatches(linkedMatchFixture(), 'org-a', 'entry-1').activeMatchId).toBe('match-1');
  expect(validateBankPaymentMatches(unlinkedMatchFixture(), 'org-a', 'entry-1').canLink).toBe(true);
  for (const value of [{ ...linkedMatchFixture(), activeMatchId: null }, { ...linkedMatchFixture(), candidates: bankMatchFixture().candidates }, { ...unlinkedMatchFixture(), events: unlinkedMatchFixture().events.slice(1) }, { ...unlinkedMatchFixture(), events: [...unlinkedMatchFixture().events, { ...unlinkedMatchFixture().events[1], id: 'unlink-2' }] }, { ...linkedMatchFixture(), events: [matchEventFixture(), matchEventFixture('second-link')] }]) expect(() => validateBankPaymentMatches(value, 'org-a', 'entry-1')).toThrow();
});
it('reserves correction capacity and does not present limited candidates as complete', () => {
  const events = Array.from({ length: 100 }, (_, i) => [matchEventFixture(`link-${i}`), { ...matchEventFixture(`unlink-${i}`), kind: 'UNLINK' as const, reversalOfId: `link-${i}` }]).flat();
  expect(validateBankPaymentMatches({ ...bankMatchFixture(), events, canLink: false, canCreateReceipt: false, linkLimitReached: true, candidates: [] }, 'org-a', 'entry-1').events).toHaveLength(200);
  expect(() => validateBankPaymentMatches({ ...bankMatchFixture(), candidatesTruncated: true }, 'org-a', 'entry-1')).toThrow();
  expect(validateBankPaymentMatches({ ...bankMatchFixture(), entry: { ...bankMatchFixture().entry, amount: '-30.00' }, canLink: false, canCreateReceipt: false, candidates: [] }, 'org-a', 'entry-1').canLink).toBe(false);
});
it('sends only an explicit existing-receipt link or unlink with no automatic write retry', async () => {
  (apiClient.get as jest.Mock).mockResolvedValue({ data: bankMatchFixture() }); (apiClient.post as jest.Mock).mockResolvedValue({ data: linkedMatchFixture(), replayed: false });
  await getBankPaymentMatches('org-a', 'entry-1', 'RE-1');
  await writeBankPaymentMatch('org-a', 'entry-1', { kind: 'LINK', invoiceId: 'invoice-1', paymentId: 'payment-1', reason: 'Bankoriginal geprüft', idempotencyKey: 'stable-key' });
  expect(apiClient.get).toHaveBeenCalledWith('/invoices/bank-statement-entries/entry-1/payment-matches', { retries: 0, params: { invoiceNumber: 'RE-1' } });
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/payment-matches', { invoiceId: 'invoice-1', paymentId: 'payment-1', reason: 'Bankoriginal geprüft', idempotencyKey: 'stable-key', confirmation: 'LINK_EXISTING_BANK_RECEIPT' }, { retries: 0 });
  (apiClient.post as jest.Mock).mockResolvedValue({ data: unlinkedMatchFixture(), replayed: true });
  await writeBankPaymentMatch('org-a', 'entry-1', { kind: 'UNLINK', matchId: 'match-1', reason: 'Falsche Buchung ausgewählt', idempotencyKey: 'unlink-key' });
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/payment-matches/match-1/reversals', { reason: 'Falsche Buchung ausgewählt', idempotencyKey: 'unlink-key', confirmation: 'UNLINK_BANK_RECEIPT' }, { retries: 0 });
  (apiClient.post as jest.Mock).mockResolvedValue({ data: unlinkedMatchFixture(), replayed: 'yes' });
  await expect(writeBankPaymentMatch('org-a', 'entry-1', { kind: 'UNLINK', matchId: 'match-1', reason: 'Falsche Buchung ausgewählt', idempotencyKey: 'unlink-key' })).rejects.toThrow();
});

it('checks outgoing refund direction, positive candidate amounts, feature availability and a distinct write target',async()=>{
  const base=bankMatchFixture();const data={...base,matchKind:'REFUND',enabled:true,entry:{...base.entry,amount:'-30.00'},canCreateReceipt:false};
  expect(validateBankRefundMatches(data,'org-a','entry-1').candidates).toHaveLength(1);
  expect(()=>validateBankPaymentMatches(data,'org-a','entry-1')).toThrow();
  for(const patch of [{matchKind:undefined},{enabled:undefined},{canCreateReceipt:true},{entry:{...data.entry,amount:'30.00'}},{candidates:[{...data.candidates[0],amount:'-30.00'}]},{candidates:[{...data.candidates[0],paymentDate:'2026-10-04'}]}])expect(()=>validateBankRefundMatches({...data,...patch},'org-a','entry-1')).toThrow();
  expect(validateBankRefundMatches({...data,enabled:false,canLink:false,candidates:[]},'org-a','entry-1').enabled).toBe(false);
  expect(()=>validateBankRefundMatches({...data,enabled:false},'org-a','entry-1')).toThrow();
  const linked={...linkedMatchFixture(),matchKind:'REFUND',enabled:true,entry:data.entry};
  (apiClient.post as jest.Mock).mockResolvedValue({data:linked,replayed:false});
  await writeBankRefundMatch('org-a','entry-1',{kind:'LINK',invoiceId:'invoice-1',paymentId:'payment-1',reason:'Bankoriginal geprüft',idempotencyKey:'refund-match-key'});
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/refund-matches',{invoiceId:'invoice-1',refundId:'payment-1',reason:'Bankoriginal geprüft',idempotencyKey:'refund-match-key',confirmation:'LINK_EXISTING_BANK_REFUND'},{retries:0});
});

it('validates bank refund source, remaining credit and the matching proof before accepting a new record',async()=>{
  const result=bankRefundCreationResultFixture(),target=bankRefundTargetFixture(),entry=result.data.entry;
  expect(validateBankRefundTarget(target,'org-a',entry).outstandingAfterAmount).toBe('89.00');
  for(const patch of [{bankAmount:'30.00'},{sourceSha256:'b'.repeat(64)},{outstandingAfterAmount:'88.99'},{canRecord:false},{currency:'USD'},{outstandingAmount:'120.00'}])expect(()=>validateBankRefundTarget({...target,...patch},'org-a',entry)).toThrow();
  const operation={invoiceId:'invoice-1',reason:'Bankoriginal und Storno geprüft',idempotencyKey:'new-refund-key',expectedOutstandingAmount:'119.00',expectedSourceSha256:'a'.repeat(64)};
  (apiClient.post as jest.Mock).mockResolvedValue(result);
  expect((await recordBankRefund('org-a',entry,operation)).entryId).toBe('payment-new');
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/refund-matches/refunds',{...operation,confirmation:'RECORD_AND_LINK_BANK_REFUND'},{retries:0});
  await expect(recordBankRefund('org-a',entry,{...operation,expectedOutstandingAmount:'118.00'})).rejects.toThrow();
  const undo={...result.data.events[0],id:'undo',kind:'UNLINK' as const,reversalOfId:result.data.events[0].id};
  const unlinked={...result,replayed:true,data:{...result.data,canLink:true,activeMatchId:null,events:[...result.data.events,undo]}};
  (apiClient.post as jest.Mock).mockResolvedValue(unlinked);expect((await recordBankRefund('org-a',entry,operation)).data.originRefundId).toBe('payment-new');
  expect(()=>validateBankRefundMatches({...unlinked.data,canCreateRefund:true},'org-a',entry.id)).toThrow();
  expect(()=>validateBankRefundMatches({...unlinked.data,candidates:bankMatchFixture().candidates},'org-a',entry.id)).toThrow();
});

it('reconciles every allocation, the source, common customer and non-booking contract before showing a checked preview',async()=>{
  const result=bankRefundAllocationFixture(),entry={...bankMatchFixture().entry,amount:'-75.00'},rows=result.rows.map(row=>({invoiceNumber:row.invoiceNumber,amount:row.amount}));
  expect(validateBankRefundAllocationReview(result,'org-a',entry,rows).ready).toBe(true);
  expect(validateBankRefundAllocationReview({...result,bookAvailable:true},'org-a',entry,rows).writesPerformed).toBe(false);
  for(const patch of [{writesPerformed:true},{bookAvailable:'yes'},{organizationId:'other'},{totalAllocatedAmount:'74.99'},{differenceAmount:'0.01'},{ready:false},{rows:[...result.rows].reverse()},{rows:[result.rows[0],{...result.rows[1],customerId:'other'}]},{rows:[{...result.rows[0],outstandingAfterAmount:'69.01'},result.rows[1]]}])expect(()=>validateBankRefundAllocationReview({...result,...patch},'org-a',entry,rows)).toThrow();
  (apiClient.post as jest.Mock).mockResolvedValue({data:result});await checkBankRefundAllocation('org-a',entry,rows);
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/refund-matches/allocation-review',{allocations:rows,expectedSourceSha256:'a'.repeat(64),confirmation:'CHECK_BANK_REFUND_ALLOCATION'},{retries:0});
});
it('requires complete collective bank proof, refuses partial totals and confirms retries from the immutable group',async()=>{
  const result=bankRefundAllocationResultFixture(),entry=result.data.entry,group=result.data.allocations![0];
  const operation={kind:'BOOK' as const,allocations:group.rows.map(row=>({invoiceNumber:row.invoiceNumber,amount:row.amount})),expectedSourceSha256:entry.sourceSha256,expectedFingerprint:group.fingerprint,reason:group.reason,idempotencyKey:'batch-operation'};
  (apiClient.post as jest.Mock).mockResolvedValue(result);expect((await writeBankRefundAllocation('org-a',entry,operation)).allocationId).toBe(group.id);
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/refund-matches/allocations',{...operation,kind:undefined,confirmation:'BOOK_BANK_REFUND_ALLOCATION'},{retries:0});
  for(const patch of [{activeAllocationId:null},{canLink:true},{allocations:[{...group,rows:group.rows.slice(0,1)}]},{allocations:[{...group,rows:[group.rows[0],{...group.rows[1],amount:'24.99'}]}]},{allocations:[{...group,sourceSha256:'c'.repeat(64)}]},{allocations:[{...group,rows:[group.rows[0],{...group.rows[1],refundId:group.rows[0].refundId}]}]}])expect(()=>validateBankRefundMatches({...result.data,...patch},'org-a',entry.id)).toThrow();
  const reversal={id:'batch-undo',reason:'Gesamte Verteilung geprüft und korrigiert',recordedBy:'manager-id',createdAt:'2026-10-03T13:00:00Z'};
  const reversed={...result.data,activeAllocationId:null,canLink:true,canCreateRefund:true,canReviewAllocation:true,allocations:[{...group,reversed:true,reversal}]};
  (apiClient.post as jest.Mock).mockResolvedValue({...result,data:reversed,replayed:true});expect((await writeBankRefundAllocation('org-a',entry,operation)).replayed).toBe(true);
  (apiClient.post as jest.Mock).mockResolvedValue({data:reversed,allocationId:reversal.id,replayed:false});await writeBankRefundAllocation('org-a',entry,{kind:'REVERSAL',allocationId:group.id,expectedFingerprint:group.fingerprint,reason:reversal.reason,idempotencyKey:'undo-operation'});
  expect(apiClient.post).toHaveBeenLastCalledWith('/invoices/bank-statement-entries/entry-1/refund-matches/allocations/batch-1/reversals',{reason:reversal.reason,idempotencyKey:'undo-operation',expectedFingerprint:group.fingerprint,confirmation:'REVERSE_BANK_REFUND_ALLOCATION'},{retries:0});
});
