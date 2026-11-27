import assert from 'node:assert/strict';
import test from 'node:test';
import { buildThreeWayMatch, buildInvoiceReview } from '../src/domain/threeWayMatch';
import { buildDocumentInboxMatchProposal } from '../src/domain/documentInboxMatch';

const order = { id: 'l', quantity: 2, receivedQuantity: 2, unitPrice: 50 };
test('creation and later review compare adjusted prices and retain separate amounts', () => {
  const line = { purchaseOrderLineId: 'l', quantity: 2, unitPrice: 50, adjustments: [{ kind: 'ALLOWANCE' as const, amount: 1 }] };
  const match = buildThreeWayMatch([order], [], [line]);
  assert.equal(match.status, 'MATCHED');
  assert.equal(match.netAmount, 99);
  assert.equal(match.lines[0].netAmount, 99);
  const review = buildInvoiceReview([order], [], [line], true);
  assert.equal(review.lines[0].effectiveUnitPrice, 49.5);
  assert.equal(review.lines[0].allowanceNetAmount, 1);
  assert.equal(review.lines[0].priceDeviationPercent, -1);
});
test('a surcharge above tolerance is reviewed in both inbox and stored invoice', () => {
  const adjustments = [{ kind: 'CHARGE' as const, amount: 5 }];
  const line = { purchaseOrderLineId: 'l', quantity: 2, unitPrice: 50, adjustments };
  assert.equal(buildThreeWayMatch([order], [], [line]).status, 'REVIEW_REQUIRED');
  assert.equal(buildInvoiceReview([order], [], [line], true).lines[0].priceOutsideTolerance, true);
  const proposal = buildDocumentInboxMatchProposal({ format: 'PDF_TEXT', supplierName: 'Firma', currency: 'EUR', orderReferences: ['BE'], missingFields: [], confidence: 1,
    positions: [{ lineNumber: 1, description: 'Profil', quantity: 2, unit: 'C62', unitPrice: 50, netAmount: 105, adjustments }] },
  [{ id: 'o', number: 'BE', version: 1, supplierName: 'Firma', currency: 'EUR', totalAmount: 100, deliveryNoteNumbers: [], lines: [{ ...order, description: 'Profil', unit: 'C62', alreadyInvoicedQuantity: 0 }] }]);
  assert.equal(proposal.lineComparisons[0].status, 'REVIEW_REQUIRED');
});
test('adjustments do not allow reuse of invoiced delivery quantities', () => {
  const line = { purchaseOrderLineId: 'l', quantity: 2, unitPrice: 50, adjustments: [{ kind: 'ALLOWANCE' as const, amount: 1 }] };
  assert.equal(buildThreeWayMatch([order], [{ status: 'APPROVED', lines: [line] }], [line]).status, 'BLOCKED');
});
