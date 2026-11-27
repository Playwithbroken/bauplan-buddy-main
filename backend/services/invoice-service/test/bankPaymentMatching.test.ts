import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bankMatchRequestHash, inspectBankMatches, parseBankMatchInput, type MatchEvent } from '../src/domain/bankPaymentMatching';
import {parseBankRefundMatchInput,bankRefundMatchRequestHash} from '../src/domain/bankPaymentMatching';
const link = (id = 'link-1'): MatchEvent => ({ id, kind: 'LINK', entryId: 'bank-1', invoiceId: 'invoice-1', paymentId: 'receipt-1', invoiceNumber: 'RE-1', customerName: 'Labor', paymentReference: 'Reference 1', reason: 'Original geprüft', reversalOfId: null, recordedBy: 'manager', createdAt: new Date('2026-10-03T12:00:00Z') });
const input = { invoiceId: 'invoice-1', paymentId: 'receipt-1', reason: ' Original geprüft ', idempotencyKey: 'stable-key', confirmation: 'LINK_EXISTING_BANK_RECEIPT' };
test('refund matching has its own explicit confirmation, refund identity and hash namespace',()=>{
  const {paymentId,...rest}=input;
  const refund={...rest,refundId:paymentId,confirmation:'LINK_EXISTING_BANK_REFUND'};
  const parsed=parseBankRefundMatchInput(refund,false);assert.equal(parsed.paymentId,paymentId);
  for(const patch of [{confirmation:'LINK_EXISTING_BANK_RECEIPT'},{paymentId},{refundId:null},{organizationId:'foreign'},{reason:'abcd'},{amount:'30.00'},{reviewedPaymentDate:'2026-10-02'}])assert.throws(()=>parseBankRefundMatchInput({...refund,...patch},false));
  assert.notEqual(bankRefundMatchRequestHash('bank-1',null,parsed),bankMatchRequestHash('bank-1',null,parsed));
  const unlink={reason:'Falsche Zuordnung',idempotencyKey:'refund-unlink',confirmation:'UNLINK_BANK_REFUND'};
  assert.equal(parseBankRefundMatchInput(unlink,true).paymentId,null);
  assert.throws(()=>parseBankRefundMatchInput({...unlink,refundId:paymentId},true));
});
test('existing receipt matching requires explicit scoped input and stable hash-bound confirmation', () => {
  const parsed = parseBankMatchInput(input, false); assert.equal(parsed.reason, 'Original geprüft');
  for (const patch of [{ confirmation: null }, { organizationId: 'other' }, { recordedBy: 'forged' }, { amount: '30.00' }, { invoiceId: '../other' }, { paymentId: null }, { reason: 'abcd' }, { reason: 'bad\nreason' }, { idempotencyKey: 'short' }]) assert.throws(() => parseBankMatchInput({ ...input, ...patch }, false));
  assert.notEqual(bankMatchRequestHash('bank-1', null, parsed), bankMatchRequestHash('bank-2', null, parsed));
  assert.notEqual(bankMatchRequestHash('bank-1', null, parsed), bankMatchRequestHash('bank-1', null, { ...parsed, reason: 'Other reason' }));
  assert.notEqual(bankMatchRequestHash('bank-1', null, parsed), bankMatchRequestHash('bank-1', null, parseBankMatchInput({ ...input, reviewedPaymentDate: '2026-10-02' }, false)));
  assert.throws(() => parseBankMatchInput({ ...input, reviewedPaymentDate: '2026-02-31' }, false));
  assert.throws(() => parseBankMatchInput({ ...input, confirmation: 'UNLINK_BANK_RECEIPT' }, true));
  assert.equal(parseBankMatchInput({ reason: 'Wrong entry', confirmation: 'UNLINK_BANK_RECEIPT', idempotencyKey: 'unlink-key' }, true).paymentId, null);
});
test('append-only match corrections preserve history and allow only one active match', () => {
  const original = link(); const undo = { ...original, id: 'unlink-1', kind: 'UNLINK', reversalOfId: original.id, reason: 'Wrong entry' };
  assert.equal(inspectBankMatches([original]).active?.id, original.id);
  assert.equal(inspectBankMatches([original, undo]).active, null);
  assert.equal(inspectBankMatches([original, undo, link('link-2')]).active?.id, 'link-2');
  for (const rows of [[original, link('second-active')], [undo], [original, undo, { ...undo, id: 'unlink-2' }], [original, { ...undo, invoiceId: 'foreign' }], [original, { ...undo, customerName: 'Changed' }], [original, { ...undo, paymentReference: 'Changed' }], [{ ...original, kind: 'unknown' }]]) assert.throws(() => inspectBankMatches(rows));
});
test('the full 100-link limit reserves room for the final unlink instead of trapping an active match', () => {
  const events = Array.from({ length: 99 }, (_, i) => { const original = link(`link-${i}`); return [original, { ...original, id: `unlink-${i}`, kind: 'UNLINK', reversalOfId: original.id }]; }).flat();
  const last = link('link-last'); events.push(last);
  const capped = inspectBankMatches(events); assert.equal(capped.canAdd, false); assert.equal(capped.active?.id, last.id);
  events.push({ ...last, id: 'unlink-last', kind: 'UNLINK', reversalOfId: last.id }); assert.equal(inspectBankMatches(events).active, null);
  assert.throws(() => inspectBankMatches([...events, link('overflow')]));
});
