import assert from 'node:assert/strict';
import test from 'node:test';
import { allocateAncillaryCost, classifyAncillaryCost, recommendedAncillaryAllocationMethod } from '../src/domain/ancillaryCostAllocation';

const targets = [
  { orderId: 'o1', orderNumber: 'BE-1', projectId: 'p1', baseNetAmount: 100 },
  { orderId: 'o2', orderNumber: 'BE-2', projectId: 'p2', baseNetAmount: 300 },
];

test('classifies only explicit ancillary cost descriptions', () => {
  assert.equal(classifyAncillaryCost('Fracht und Verpackung'), 'FREIGHT');
  assert.equal(classifyAncillaryCost('Rüstkosten Lackieranlage'), 'SETUP');
  assert.equal(classifyAncillaryCost('Pulverbeschichtung'), 'COATING');
  assert.equal(classifyAncillaryCost('Legierungszuschlag'), 'MATERIAL_SURCHARGE');
  assert.equal(classifyAncillaryCost('Stahlblech 3 mm'), null);
});

test('allocates proportional costs in exact cents with deterministic remainder balancing', () => {
  const result = allocateAncillaryCost(10.01, targets, 'PROPORTIONAL_NET');
  assert.deepEqual(result.map((entry) => entry.allocatedNetAmount), [2.5, 7.51]);
  assert.equal(result.reduce((sum, entry) => sum + entry.allocatedNetAmount, 0), 10.01);
});

test('allocates batch costs equally and keeps project traceability', () => {
  const result = allocateAncillaryCost(10.01, targets, 'EQUAL_ORDERS');
  assert.deepEqual(result.map((entry) => [entry.orderId, entry.projectId, entry.allocatedNetAmount]), [['o1', 'p1', 5.01], ['o2', 'p2', 5]]);
  assert.equal(recommendedAncillaryAllocationMethod('SETUP', 2), 'EQUAL_ORDERS');
  assert.equal(recommendedAncillaryAllocationMethod('FREIGHT', 2), 'PROPORTIONAL_NET');
});

test('rejects ambiguous direct allocation, duplicate targets and invalid precision', () => {
  assert.throws(() => allocateAncillaryCost(10, targets, 'DIRECT'), /ancillary_cost_method_invalid/);
  assert.throws(() => allocateAncillaryCost(10, [targets[0], targets[0]], 'EQUAL_ORDERS'), /ancillary_cost_targets_invalid/);
  assert.throws(() => allocateAncillaryCost(10.001, targets, 'EQUAL_ORDERS'), /ancillary_cost_amount_precision_invalid/);
});

test('rejects allocations that would create zero-cent audit rows', () => {
  assert.throws(() => allocateAncillaryCost(0.01, targets, 'EQUAL_ORDERS'), /ancillary_cost_amount_too_small_for_targets/);
});
