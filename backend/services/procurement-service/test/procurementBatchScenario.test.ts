import assert from 'node:assert/strict';
import test from 'node:test';
import { buildThreeWayMatch, validateGoodsReceipt } from '../src/domain/threeWayMatch';
import { allocateAncillaryCost } from '../src/domain/ancillaryCostAllocation';
import { ANCILLARY_COST_CONFIRMATION, confirmAncillaryCostSelections } from '../src/domain/ancillaryCostConfirmation';

test('shared coating delivery: partial receipts, one setup charge and project allocations remain separate', () => {
  const orders = [
    { id: 'order-a', number: 'BE-A', projectId: 'project-a', line: { id: 'line-a', quantity: 10, receivedQuantity: 0, unitPrice: 20 } },
    { id: 'order-b', number: 'BE-B', projectId: 'project-b', line: { id: 'line-b', quantity: 8, receivedQuantity: 0, unitPrice: 30 } },
  ];
  const quantities = [6, 8];
  const targets = orders.map((order, index) => {
    const receipt = validateGoodsReceipt([order.line], [{ purchaseOrderLineId: order.line.id, quantity: quantities[index] }])[0];
    const receivedLine = { ...order.line, receivedQuantity: receipt.nextReceivedQuantity };
    const invoiceLine = { purchaseOrderLineId: order.line.id, quantity: quantities[index], unitPrice: order.line.unitPrice };
    const match = buildThreeWayMatch([receivedLine], [], [invoiceLine]);
    assert.equal(match.status, 'MATCHED');
    // A second invoice cannot reuse the same delivered material.
    assert.equal(buildThreeWayMatch([receivedLine], [{ status: 'PENDING_REVIEW', lines: [invoiceLine] }], [invoiceLine]).status, 'BLOCKED');
    assert.equal(order.line.quantity - receivedLine.receivedQuantity, index === 0 ? 4 : 0);
    return { orderId: order.id, orderNumber: order.number, projectId: order.projectId, baseNetAmount: match.netAmount };
  });
  const allocations = allocateAncillaryCost(100.01, targets, 'EQUAL_ORDERS');
  const suggestions = [{ invoiceLineNumber: 3, description: 'Rüstkosten gemeinsame Beschichtung', costType: 'SETUP' as const,
    netAmount: 100.01, recommendedMethod: 'EQUAL_ORDERS' as const, options: [{ method: 'EQUAL_ORDERS' as const, allocations }] }];
  const selections = [{ invoiceLineNumber: 3, allocationMethod: 'EQUAL_ORDERS' }];
  assert.throws(() => confirmAncillaryCostSelections(suggestions, selections, undefined), /ancillary_cost_confirmation_required/);
  const confirmed = confirmAncillaryCostSelections(suggestions, selections, ANCILLARY_COST_CONFIRMATION);
  assert.deepEqual(confirmed[0].allocations.map((allocation) => [allocation.projectId, allocation.allocatedNetAmount]),
    [['project-a', 50.01], ['project-b', 50]]);
  const totalCents = targets.reduce((sum, target) => sum + Math.round(target.baseNetAmount * 100), 0)
    + confirmed[0].allocations.reduce((sum, allocation) => sum + Math.round(allocation.allocatedNetAmount * 100), 0);
  assert.equal(totalCents, 46001); // 120 + 240 + exactly one 100.01 setup charge.
});
