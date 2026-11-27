import assert from 'node:assert/strict';
import test from 'node:test';
import { buildDocumentInboxMatchProposal } from '../src/domain/documentInboxMatch';
import type { InvoiceExtraction } from '../src/domain/documentInboxExtraction';

const checks = (positions: InvoiceExtraction['positions'], netAmount = 200) => buildDocumentInboxMatchProposal({
  format: 'PDF_TEXT', orderReferences: [], missingFields: [], confidence: 1,
  netAmount, taxAmount: 38, grossAmount: netAmount + 38, positions,
}, []).documentChecks;
const position = (lineNumber: number, netAmount = 100) => ({ lineNumber, description: 'Material', quantity: 2, unitPrice: 50, netAmount });

test('offsetting line errors cannot hide behind a correct invoice total', () => {
  const result = checks([position(1, 90), position(2, 110)]);
  assert.equal(result.filter((check) => check.code.startsWith('POSITION_ARITHMETIC_MISMATCH_')).length, 2);
  assert.ok(result.filter((check) => check.code.startsWith('POSITION_ARITHMETIC_MISMATCH_')).every((check) => check.severity === 'REVIEW_REQUIRED'));
});

test('line sum differences require review of document-level discounts or charges', () => {
  assert.equal(checks([position(1), position(2)], 190).find((check) => check.code === 'POSITION_SUM_MISMATCH')?.severity, 'REVIEW_REQUIRED');
});

test('missing or non-finite values never yield a complete arithmetic check', () => {
  for (const change of [{ netAmount: undefined }, { netAmount: Number.NaN }, { quantity: undefined }, { unitPrice: Number.POSITIVE_INFINITY }]) {
    assert.equal(checks([{ ...position(1), ...change }], 100).find((check) => check.code === 'POSITION_ARITHMETIC_INCOMPLETE_1')?.severity, 'REVIEW_REQUIRED');
  }
});

test('correct lines and cent-rounded fractional prices need no arithmetic review', () => {
  const result = checks([{ ...position(1), quantity: 3, unitPrice: 0.3333, netAmount: 1 }], 1);
  assert.equal(result.some((check) => check.code.startsWith('POSITION_')), false);
});
