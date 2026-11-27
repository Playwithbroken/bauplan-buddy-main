import { apiClient } from '@/services/apiClient';
import { getInvoicePayments, parseReceiptAmount, recordInvoiceReceipt, reverseInvoiceReceipt, validateInvoicePayments, type InvoicePayments } from './invoicePaymentsApi';
jest.mock('@/services/apiClient', () => ({ apiClient: { get: jest.fn(), post: jest.fn() } }));
export const paymentFixture = (): InvoicePayments => ({ schemaVersion: 1, organizationId: 'org-a', invoiceId: 'r1', number: 'RE-1', currency: 'EUR', status: 'SENT', grossAmount: '119.00', receivedAmount: '19.00', balanceAmount: '100.00', legacyPaid: false, canRecord: true,
  entries: [{ id: 'p1', kind: 'RECEIPT', amount: '19.00', paymentDate: '2026-10-03', method: 'BANK_TRANSFER', reference: 'Kontoauszug 1', note: null, reversalOfId: null, recordedBy: 'manager', createdAt: '2026-10-03T12:00:00Z', reversed: false }] });
beforeEach(() => jest.clearAllMocks());
it('reconciles transferred receivables separately from genuine receipts and rejects invented transfers',()=>{
  const transferred={...paymentFixture(),balanceAmount:'0.00',canRecord:false,transferToFinal:{invoiceId:'final-1',number:'RE-FINAL-1',amount:'100.00',active:true}};
  expect(validateInvoicePayments(transferred,'org-a','r1').receivedAmount).toBe('19.00');
  const withoutReceipts={...transferred,entries:[],receivedAmount:'0.00',transferToFinal:{...transferred.transferToFinal,amount:'119.00'}};
  expect(validateInvoicePayments(withoutReceipts,'org-a','r1').legacyPaid).toBe(false);
  expect(validateInvoicePayments(withoutReceipts,'org-a','r1').receivedAmount).toBe('0.00');
  expect(validateInvoicePayments({...transferred,balanceAmount:'100.00',transferToFinal:{...transferred.transferToFinal,active:false}},'org-a','r1').canRecord).toBe(false);
  for(const patch of [{amount:'99.99'},{invoiceId:'r1'},{active:'true'},{number:''}])expect(()=>validateInvoicePayments({...transferred,transferToFinal:{...transferred.transferToFinal,...patch}},'org-a','r1')).toThrow();
  expect(()=>validateInvoicePayments({...transferred,canRecord:true},'org-a','r1')).toThrow();
});
it('checks refund arithmetic, reversal evidence, tenant scope and write availability independently of receipts',()=>{
  const value={...paymentFixture(),status:'CANCELLED',cancellationBooked:true,canRecord:false,balanceAmount:'0.00',refundDueAmount:'19.00',refunds:{originalAmount:'19.00',refundedAmount:'5.00',outstandingAmount:'14.00',enabled:true,canRecord:true,entries:[{...paymentFixture().entries[0],id:'ref1',kind:'REFUND',amount:'5.00'}]}};
  expect(validateInvoicePayments(value,'org-a','r1').refunds?.outstandingAmount).toBe('14.00');
  for(const patch of [{refundedAmount:'6.00'},{originalAmount:'20.00'},{outstandingAmount:'-1.00'},{enabled:false},{entries:[...value.refunds.entries,...value.refunds.entries]}])expect(()=>validateInvoicePayments({...value,refunds:{...value.refunds,...patch}},'org-a','r1')).toThrow();
  expect(validateInvoicePayments({...value,refunds:{...value.refunds,enabled:false,canRecord:false}},'org-a','r1').refunds?.canRecord).toBe(false);
  const reversed={...value,refunds:{...value.refunds,refundedAmount:'0.00',outstandingAmount:'19.00',entries:[{...value.refunds.entries[0],reversed:true},{...value.refunds.entries[0],id:'rev',kind:'REVERSAL',reversalOfId:'ref1',note:'Falsche Erfassung'}]}};
  expect(validateInvoicePayments(reversed,'org-a','r1').refunds?.refundedAmount).toBe('0.00');
  expect(()=>validateInvoicePayments({...reversed,refunds:{...reversed.refunds,entries:[reversed.refunds.entries[0],{...reversed.refunds.entries[1],note:'kurz'}]}},'org-a','r1')).toThrow();
});
it('normalizes German input without rounding, grouping confusion or floating point', () => {
  expect(parseReceiptAmount('123,4')).toBe('123.40'); expect(parseReceiptAmount(' 1 ')).toBe('1.00'); expect(parseReceiptAmount('9999999999999999,99')).toBe('9999999999999999.99');
  for (const value of ['0', '-1', '1.001', '1.000,00', '1,000.00', '1e3', 'NaN', '1.', '01', '']) expect(parseReceiptAmount(value)).toBeNull();
});
it('validates cent reconciliation and tenant identity, not just the response shape', () => {
  expect(validateInvoicePayments(paymentFixture(), 'org-a', 'r1').balanceAmount).toBe('100.00');
  for (const patch of [{ organizationId: 'org-b' }, { invoiceId: 'r2' }, { balanceAmount: '100.01' }, { receivedAmount: 19 }, { status: 'PAID' }, { canRecord: false }, { legacyPaid: true }, { entries: [...paymentFixture().entries, ...paymentFixture().entries] }]) expect(() => validateInvoicePayments({ ...paymentFixture(), ...patch }, 'org-a', 'r1')).toThrow();
});
it('subtracts a booked partial correction before reconciling receipts',()=>{
  const partialCorrection={number:'ST-TEIL-e4c9001c-21b6-4319-952a-c9cf73dbdb11',bookingDate:'2026-10-02',amount:'100.00'};
  const settled={...paymentFixture(),partialCorrection,status:'PAID',balanceAmount:'0.00',canRecord:false};
  expect(validateInvoicePayments(settled,'org-a','r1').grossAmount).toBe('119.00');
  expect(validateInvoicePayments(settled,'org-a','r1').partialCorrection).toEqual(partialCorrection);
  expect(()=>validateInvoicePayments({...settled,partialCorrection:{...partialCorrection,amount:'99.99'}},'org-a','r1')).toThrow();
  expect(()=>validateInvoicePayments({...settled,partialCorrection:{...partialCorrection,amount:'100.01'}},'org-a','r1')).toThrow();
});
it('validates corrections and legacy paid records without inventing money', () => {
  const value = paymentFixture(); value.entries[0].reversed = true;
  value.entries.push({ ...value.entries[0], id: 'r2', kind: 'REVERSAL', reversalOfId: 'p1', reversed: false, note: 'Doppelt erfasst' }); value.receivedAmount = '0.00'; value.balanceAmount = '119.00';
  expect(validateInvoicePayments(value, 'org-a', 'r1').entries).toHaveLength(2);
  value.entries[1].amount = '18.00'; expect(() => validateInvoicePayments(value, 'org-a', 'r1')).toThrow();
  expect(validateInvoicePayments({ ...paymentFixture(), entries: [], status: 'PAID', receivedAmount: '0.00', balanceAmount: '0.00', legacyPaid: true, canRecord: false }, 'org-a', 'r1').legacyPaid).toBe(true);
});
it('distinguishes a booked cancellation from payment or a legacy status',()=>{
  const booked={...paymentFixture(),status:'CANCELLED',cancellationBooked:true,entries:[],receivedAmount:'0.00',balanceAmount:'0.00',canRecord:false};
  expect(validateInvoicePayments(booked,'org-a','r1').balanceAmount).toBe('0.00');
  for(const patch of [{cancellationBooked:undefined},{status:'SENT'},{balanceAmount:'119.00'}]){
    expect(()=>validateInvoicePayments({...booked,...patch},'org-a','r1')).toThrow();
  }
});
it('keeps the exact receipt and reversal proof visible after booking a cancellation',()=>{
  const source=paymentFixture(),entry={...source.entries[0],reversed:true};
  const cancelled={...source,status:'CANCELLED',cancellationBooked:true,receivedAmount:'0.00',balanceAmount:'0.00',canRecord:false,
    entries:[entry,{...entry,id:'reversal',kind:'REVERSAL',reversalOfId:entry.id,reversed:false,note:'Doppelt erfasst'}]};
  expect(validateInvoicePayments(cancelled,'org-a','r1').entries).toHaveLength(2);
  for(const patch of [{cancellationBooked:undefined},{entries:[entry]},{receivedAmount:'19.00'},{status:'SENT'}]){
    expect(()=>validateInvoicePayments({...cancelled,...patch},'org-a','r1')).toThrow();
  }
});
it('requires a matching customer credit when a cancelled invoice retains real receipts',()=>{
  const source={...paymentFixture(),status:'CANCELLED',cancellationBooked:true,balanceAmount:'0.00',canRecord:false,refundDueAmount:'19.00'};
  expect(validateInvoicePayments(source,'org-a','r1').receivedAmount).toBe('19.00');
  for(const patch of [{refundDueAmount:undefined},{refundDueAmount:'18.00'},{refundDueAmount:'-19.00'},{cancellationBooked:undefined}]){
    expect(()=>validateInvoicePayments({...source,...patch},'org-a','r1')).toThrow();
  }
});
it('uses authenticated API paths with no automatic write retries and explicit confirmation', async () => {
  (apiClient.get as jest.Mock).mockResolvedValue({ data: paymentFixture() }); (apiClient.post as jest.Mock).mockResolvedValue({ data: paymentFixture() });
  await getInvoicePayments('org-a', 'r1');
  const input = { amount: '10.00', paymentDate: '2026-10-03', method: 'CASH' as const, reference: 'Quittung 1', idempotencyKey: 'stable-key', confirmation: 'RECORD_MANUAL_PAYMENT' as const };
  await recordInvoiceReceipt('org-a', 'r1', input); await reverseInvoiceReceipt('org-a', 'r1', 'p1', 'Falscher Bezug', 'reverse-key');
  expect(apiClient.get).toHaveBeenCalledWith('/invoices/r1/payments', { retries: 0 });
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/r1/payments', input, { retries: 0 });
  expect(apiClient.post).toHaveBeenCalledWith('/invoices/r1/payments/p1/reversals', { reason: 'Falscher Bezug', idempotencyKey: 'reverse-key', confirmation: 'REVERSE_MANUAL_PAYMENT' }, { retries: 0 });
});

it('checks that a collective correction points back to the same invoice refund allocation', () => {
  const allocation = { id: 'group-1', entryId: 'entry-1', bookingId: 'statement/15' };
  const original = { ...paymentFixture().entries[0], id: 'refund-1', kind: 'REFUND', reversed: true, allocation };
  const reversal = { ...original, id: 'correction-1', kind: 'REVERSAL', reversalOfId: original.id, reversed: false, note: 'Gemeinsam korrigiert' };
  const value = {
    ...paymentFixture(), status: 'CANCELLED', cancellationBooked: true, canRecord: false, balanceAmount: '0.00', refundDueAmount: '19.00',
    refunds: { originalAmount: '19.00', refundedAmount: '0.00', outstandingAmount: '19.00', enabled: true, canRecord: true, entries: [original, reversal] },
  };
  expect(validateInvoicePayments(value, 'org-a', 'r1').refunds?.entries[1].allocation).toEqual(allocation);
  for (const invalid of [undefined, null, { ...allocation, id: 'another-group' }, { ...allocation, entryId: '../other' }]) {
    expect(() => validateInvoicePayments({ ...value, refunds: { ...value.refunds, entries: [original, { ...reversal, allocation: invalid }] } }, 'org-a', 'r1')).toThrow();
  }
});
