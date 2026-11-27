import {
  calculateServiceRecipe,
  calculateWageGroupRates,
  validateValidityWindow,
} from '../../backend/common/src/calculationRecipes';

describe('calculationRecipes domain (@bauplan/common)', () => {
  it('computes effective hourly cost rate and margin separately from sales rate', () => {
    const res = calculateWageGroupRates({
      hourlyCostRate: '34.50',
      overheadPercent: '22.50',
      hourlySellRate: '68.00',
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.effectiveHourlyCostRate).toBe('42.26');
    expect(res.value.marginPerHour).toBe('25.74');
    expect(res.value.marginPercent).toBe('37.85');
  });

  it('scales unit components by targetQuantity while keeping setup/freight one-time', () => {
    const res = calculateServiceRecipe({
      targetQuantity: '10',
      taxRate: '19',
      components: [
        {
          position: 1,
          kind: 'LABOR',
          description: 'Montage',
          unit: 'Std.',
          quantity: '0.5',
          costUnitPrice: '40.00',
          sellUnitPrice: '65.00',
        },
        {
          position: 2,
          kind: 'SETUP_FREIGHT',
          description: 'Rüstkosten',
          unit: 'Pausch.',
          quantity: '1',
          costUnitPrice: '80.00',
          sellUnitPrice: '120.00',
          isOneTimeSetup: true,
        },
      ],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.unitCostTotal).toBe('20.00');
    expect(res.value.unitSellTotal).toBe('32.50');
    expect(res.value.setupCostTotal).toBe('80.00');
    expect(res.value.setupSellTotal).toBe('120.00');
    expect(res.value.totalCostAmount).toBe('280.00');
    expect(res.value.totalSellAmount).toBe('445.00');
    expect(res.value.taxAmount).toBe('84.55');
    expect(res.value.grossAmount).toBe('529.55');
  });

  it('rejects inverted validity windows', () => {
    expect(validateValidityWindow('2026-12-01', '2026-11-01')).toEqual({
      ok: false,
      code: 'calculation_invalid_validity_window',
    });
  });
});
