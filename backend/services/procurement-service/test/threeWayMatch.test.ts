import assert from 'node:assert/strict';
import test from 'node:test';
import { buildThreeWayMatch, buildInvoiceReview, validateGoodsReceipt } from '../src/domain/threeWayMatch';

const orderLines = [{ id: 'line-1', quantity: 10, receivedQuantity: 6, unitPrice: 100 }];
test('rejects repeated invoice positions before they can reuse the same receipt balance', () => {
  const line = { purchaseOrderLineId: 'line-1', quantity: 4, unitPrice: 100 };
  assert.throws(() => buildThreeWayMatch(orderLines, [], [line, line]), /duplicate_invoice_line/);
});

test('does not report an empty invoice as matched', () => {
  assert.throws(() => buildThreeWayMatch(orderLines, [], []), /invoice_lines_required/);
});

test('partial invoices reserve received quantities until rejected and allow later deliveries', () => {
  const billed = { purchaseOrderLineId: 'line-1', quantity: 6, unitPrice: 100 };
  const next = { ...billed, quantity: 4 };
  for (const status of ['PENDING_REVIEW', 'APPROVED', 'PAID'] as const) {
    const prior = [{ status, lines: [billed] }];
    assert.equal(buildThreeWayMatch(orderLines, prior, [next]).status, 'BLOCKED');
    const receipt = validateGoodsReceipt(orderLines, [{ purchaseOrderLineId: 'line-1', quantity: 4 }]);
    const fullyReceived = [{ ...orderLines[0], receivedQuantity: receipt[0].nextReceivedQuantity }];
    assert.equal(buildThreeWayMatch(fullyReceived, prior, [next]).status, 'MATCHED');
    assert.equal(buildThreeWayMatch(fullyReceived, prior, [{ ...next, quantity: 5 }]).status, 'BLOCKED');
  }
  assert.equal(buildThreeWayMatch(orderLines, [{ status: 'REJECTED', lines: [billed] }], [billed]).status, 'MATCHED');
});

test('review explains quantity and price deviations without mutating inputs', () => {
  const invoiceLines = [{ purchaseOrderLineId: 'line-1', quantity: 3, unitPrice: 104 }];
  const others = [{ status: 'APPROVED' as const, lines: [{ purchaseOrderLineId: 'line-1', quantity: 4, unitPrice: 100 }] }, { status: 'REJECTED' as const, lines: [{ purchaseOrderLineId: 'line-1', quantity: 10, unitPrice: 100 }] }];
  const before = JSON.stringify({ orderLines, others, invoiceLines });
  const review = buildInvoiceReview(orderLines, others, invoiceLines, true);
  assert.equal(review.currentMatchStatus, 'BLOCKED'); assert.equal(review.lines[0].otherInvoicedQuantity, 4);
  assert.equal(review.lines[0].availableQuantity, 2); assert.equal(review.lines[0].exceedsReceivedQuantity, true);
  assert.equal(review.lines[0].priceOutsideTolerance, true); assert.equal(review.lines[0].priceDeviationPercent, 4);
  assert.equal(JSON.stringify({ orderLines, others, invoiceLines }), before);
});
test('review refuses aggregate decisions for currency mismatch or duplicate positions', () => {
  const line = { purchaseOrderLineId: 'line-1', quantity: 1, unitPrice: 100 };
  const foreignCurrency = buildInvoiceReview(orderLines, [], [line], false);
  assert.equal(foreignCurrency.currentMatchStatus, null); assert.equal(foreignCurrency.lines[0].priceDeviationPercent, null);
  assert.deepEqual(foreignCurrency.warnings, ['CURRENCY_MISMATCH']);
  const duplicate = buildInvoiceReview(orderLines, [], [line, line], true);
  assert.equal(duplicate.currentMatchStatus, null); assert.deepEqual(duplicate.warnings, ['DUPLICATE_INVOICE_POSITION']);
});
test('review handles a zero base price without presenting a fictitious percentage', () => {
  const result = buildInvoiceReview([{ ...orderLines[0], unitPrice: 0 }], [], [{ purchaseOrderLineId: 'line-1', quantity: 1, unitPrice: 5 }], true);
  assert.equal(result.currentMatchStatus, 'REVIEW_REQUIRED'); assert.equal(result.lines[0].priceDeviationPercent, null); assert.equal(result.lines[0].priceOutsideTolerance, true);
});
test('review uses the same tolerance as the existing match and excludes no invoices itself', () => {
  const result = buildInvoiceReview(orderLines, [], [{ purchaseOrderLineId: 'line-1', quantity: 6, unitPrice: 102 }], true);
  assert.equal(result.currentMatchStatus, 'MATCHED'); assert.equal(result.priceTolerancePercent, 2); assert.equal(result.lines[0].otherInvoicedQuantity, 0);
});

test('matches received quantity and price inside tolerance', () => {
  const result = buildThreeWayMatch(orderLines, [], [
    { purchaseOrderLineId: 'line-1', quantity: 6, unitPrice: 101.5 },
  ]);
  assert.equal(result.status, 'MATCHED');
  assert.equal(result.netAmount, 609);
});

test('blocks cumulative invoices above received quantity', () => {
  const result = buildThreeWayMatch(
    orderLines,
    [{
      status: 'APPROVED',
      lines: [{ purchaseOrderLineId: 'line-1', quantity: 5, unitPrice: 100 }],
    }],
    [{ purchaseOrderLineId: 'line-1', quantity: 2, unitPrice: 100 }],
  );
  assert.equal(result.status, 'BLOCKED');
  assert.equal(result.lines[0].remainingReceivedQuantity, 1);
});

test('requires review for a price deviation above two percent', () => {
  const result = buildThreeWayMatch(orderLines, [], [
    { purchaseOrderLineId: 'line-1', quantity: 1, unitPrice: 103 },
  ]);
  assert.equal(result.status, 'REVIEW_REQUIRED');
  assert.equal(result.lines[0].priceDeviationPercent, 3);
});

test('goods receipt validation prevents over-receipt', () => {
  assert.throws(
    () => validateGoodsReceipt(orderLines, [{ purchaseOrderLineId: 'line-1', quantity: 5 }]),
    /receipt_exceeds_order_quantity/,
  );
  assert.deepEqual(
    validateGoodsReceipt(orderLines, [{ purchaseOrderLineId: 'line-1', quantity: 4 }]),
    [{ purchaseOrderLineId: 'line-1', quantity: 4, nextReceivedQuantity: 10 }],
  );
});
