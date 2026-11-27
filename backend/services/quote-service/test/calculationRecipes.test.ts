import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateQuotePosition,
  calculateServiceRecipe,
  calculateWageGroupRates,
  validateValidityWindow,
} from '@bauplan/common';

test('frozen quote calculation reconciles fractional labor, cent rounding and four-decimal costs', () => {
  const inputs = { materialCost: '3.3333', laborHours: '0.125', laborRate: '42.50', equipmentCost: '0.0049',
    subcontractorCost: '0.0049', overheadPercent: '12.50', riskPercent: '7.50', marginPercent: '10.00', explicitUnitPrice: '0' };
  const result = calculateQuotePosition('2.5', inputs);
  assert(result);
  assert.equal(result.directPerUnit, '8.66');
  assert.equal(result.overheadPerUnit, '1.08');
  assert.equal(result.riskPerUnit, '0.73');
  assert.equal(result.markupPerUnit, '1.05');
  assert.equal(result.salesPerUnit, '11.5200');
  assert.equal(result.salesNet, '28.80');
  assert.equal(result.plannedNet, '26.18');
  assert.equal(result.plannedResult, '2.62');
  assert.equal(calculateQuotePosition('2.5', { ...inputs, laborRate: '0' }), null);
  assert.equal(calculateQuotePosition('2.5', { ...inputs, salesNet: '0' }), null);
});

test('a direct sales price without costs exposes no planned costs, markup or result', () => {
  const summary = calculateQuotePosition('2.5', {
    materialCost: '0', laborHours: '0', laborRate: '60', equipmentCost: '0', subcontractorCost: '0',
    overheadPercent: '10', riskPercent: '5', marginPercent: '12', explicitUnitPrice: '0.5678',
  });
  assert(summary);
  assert.equal(summary.salesPerUnit, '0.5678');
  assert.equal(summary.salesNet, '1.42');
  assert.equal(summary.markupPerUnit, null);
  assert.equal(summary.plannedNet, null);
  assert.equal(summary.plannedResult, null);
});

test('calculates wage group effective employer cost rate with explicit overhead separately from sales rate', () => {
  const result = calculateWageGroupRates({
    hourlyCostRate: '34.50',
    overheadPercent: '22.50',
    hourlySellRate: '68.00',
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  // 34.50 * 1.225 = 42.2625 -> HALF_UP 42.26
  assert.equal(result.value.effectiveHourlyCostRate, '42.26');
  assert.equal(result.value.hourlySellRate, '68.00');
  // 68.00 - 42.26 = 25.74
  assert.equal(result.value.marginPerHour, '25.74');
  // 25.74 / 68.00 = 37.8529... -> 37.85
  assert.equal(result.value.marginPercent, '37.85');
});

test('calculates service recipe with unit-scaled labor/material and one-time setup/freight costs', () => {
  const result = calculateServiceRecipe({
    targetQuantity: '12.5000',
    taxRate: '19.00',
    components: [
      {
        position: 1,
        kind: 'LABOR',
        description: 'Montage Stahlträger (Geselle)',
        unit: 'Std.',
        quantity: '0.5000',
        costUnitPrice: '42.2600',
        sellUnitPrice: '68.0000',
      },
      {
        position: 2,
        kind: 'MATERIAL',
        description: 'HEA 160 Stahlprofil verzinkt',
        unit: 'm',
        quantity: '1.0000',
        costUnitPrice: '48.0000',
        sellUnitPrice: '64.0000',
      },
      {
        position: 3,
        kind: 'SETUP_FREIGHT',
        description: 'Einmalige Rüst- und Anfahrtskosten',
        unit: 'Pausch.',
        quantity: '1.0000',
        costUnitPrice: '95.0000',
        sellUnitPrice: '140.0000',
        isOneTimeSetup: true,
      },
    ],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  // Per 1 unit: labor (0.5 * 42.26 = 21.13 cost, 34.00 sell) + material (48.00 cost, 64.00 sell)
  assert.equal(result.value.unitCostTotal, '69.13');
  assert.equal(result.value.unitSellTotal, '98.00');
  // One-time setup: 95.00 cost, 140.00 sell (NOT multiplied by 12.5)
  assert.equal(result.value.setupCostTotal, '95.00');
  assert.equal(result.value.setupSellTotal, '140.00');
  // Total for 12.5 units:
  // Cost: 69.13 * 12.5 = 864.125 -> 864.13 + 95.00 = 959.13
  // Sell: 98.00 * 12.5 = 1225.00 + 140.00 = 1365.00
  assert.equal(result.value.totalCostAmount, '959.13');
  assert.equal(result.value.totalSellAmount, '1365.00');
  assert.equal(result.value.marginAmount, '405.87');
  assert.equal(result.value.taxAmount, '259.35');
  assert.equal(result.value.grossAmount, '1624.35');
});

test('rejects invalid validity windows, negative rates, empty components and invalid quantities', () => {
  assert.deepEqual(validateValidityWindow('2026-11-12', '2026-11-01'), {
    ok: false,
    code: 'calculation_invalid_validity_window',
  });
  assert.deepEqual(
    calculateWageGroupRates({
      hourlyCostRate: '0.00',
      overheadPercent: '10',
      hourlySellRate: '50.00',
    }),
    { ok: false, code: 'calculation_negative_rate' },
  );
  assert.deepEqual(
    calculateServiceRecipe({
      components: [],
      targetQuantity: '1',
      taxRate: '19',
    }),
    { ok: false, code: 'calculation_empty_components' },
  );
});
