import assert from 'node:assert/strict';
import test from 'node:test';
import { ANCILLARY_COST_CONFIRMATION, confirmAncillaryCostSelections, type AncillaryCostSuggestion } from '../src/domain/ancillaryCostConfirmation';

const suggestions: AncillaryCostSuggestion[] = [{
  invoiceLineNumber: 3, description: 'Fracht', costType: 'FREIGHT', netAmount: 12,
  recommendedMethod: 'PROPORTIONAL_NET',
  options: [
    { method: 'EQUAL_ORDERS', allocations: [{ orderId: 'a', orderNumber: 'BE-1', projectId: 'p1', baseNetAmount: 100, allocatedNetAmount: 6, sharePercent: 50 }, { orderId: 'b', orderNumber: 'BE-2', projectId: 'p2', baseNetAmount: 200, allocatedNetAmount: 6, sharePercent: 50 }] },
    { method: 'PROPORTIONAL_NET', allocations: [{ orderId: 'a', orderNumber: 'BE-1', projectId: 'p1', baseNetAmount: 100, allocatedNetAmount: 4, sharePercent: 33.3333 }, { orderId: 'b', orderNumber: 'BE-2', projectId: 'p2', baseNetAmount: 200, allocatedNetAmount: 8, sharePercent: 66.6667 }] },
  ],
}];

test('confirms only an option recalculated by the server', () => {
  const result = confirmAncillaryCostSelections(suggestions, [{ invoiceLineNumber: 3, allocationMethod: 'PROPORTIONAL_NET', allocatedNetAmount: 0.01 }], ANCILLARY_COST_CONFIRMATION);
  assert.equal(result[0].allocationMethod, 'PROPORTIONAL_NET');
  assert.deepEqual(result[0].allocations.map((allocation) => allocation.allocatedNetAmount), [4, 8]);
});

test('rejects missing confirmation, duplicate lines and unavailable methods', () => {
  assert.throws(() => confirmAncillaryCostSelections(suggestions, [{ invoiceLineNumber: 3, allocationMethod: 'PROPORTIONAL_NET' }], undefined), /ancillary_cost_confirmation_required/);
  assert.throws(() => confirmAncillaryCostSelections([...suggestions, { ...suggestions[0], invoiceLineNumber: 4 }], [{ invoiceLineNumber: 3, allocationMethod: 'PROPORTIONAL_NET' }, { invoiceLineNumber: 3, allocationMethod: 'EQUAL_ORDERS' }], ANCILLARY_COST_CONFIRMATION), /ancillary_cost_selection_invalid/);
  assert.throws(() => confirmAncillaryCostSelections(suggestions, [{ invoiceLineNumber: 3, allocationMethod: 'DIRECT' }], ANCILLARY_COST_CONFIRMATION), /ancillary_cost_selection_invalid/);
});

test('rejects ancillary selections when the server found no ancillary line', () => {
  assert.deepEqual(confirmAncillaryCostSelections([], undefined, undefined), []);
  assert.throws(() => confirmAncillaryCostSelections([], [{ invoiceLineNumber: 3, allocationMethod: 'DIRECT' }], ANCILLARY_COST_CONFIRMATION), /ancillary_cost_selection_unexpected/);
});
