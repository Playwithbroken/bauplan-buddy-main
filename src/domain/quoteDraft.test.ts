import { quoteDecimalText, quoteDraftPositions, quoteDraftRowAmounts, quoteDraftCommercialTotals, type QuoteDraftRow } from './quoteDraft';

it('applies a document term once after position discounts with exact cent rounding', () => {
  const input: QuoteDraftRow = { key: '1', title: '', description: 'Montage', quantity: '2', unit: 'm', baseUnitPrice: '100', adjustmentType: 'discount', percent: '10', category: '' };
  const draft = { type: 'discount' as const, mode: 'percent' as const, value: '5,00', reason: 'Projekt-Nachlass' };
  const result = quoteDraftCommercialTotals([input], draft)!;
  expect(result.positions[0].unitPrice).toBe(90); expect(result.total).toBe(180); expect(result.totals.subtotalAmount).toBe('171.00'); expect(result.totals.documentAdjustment?.amount).toBe('9.00');
  expect(quoteDraftCommercialTotals([input], { ...draft, mode: 'fixed', value: '180.01' })).toBeNull();
  expect(quoteDraftCommercialTotals([input], { ...draft, value: '100.01' })).toBeNull();
  expect(quoteDraftCommercialTotals([input], { ...draft, value: '1e1' })).toBeNull();
  expect(quoteDraftCommercialTotals([input], { ...draft, type: 'surcharge', mode: 'fixed', value: '12,50' })?.totals.subtotalAmount).toBe('192.50');
});
const row: QuoteDraftRow = { key: '1', id: 'original', title: 'Geländer', description: 'Montage\ninklusive Schrauben.', quantity: '2', unit: 'm', baseUnitPrice: '100', adjustmentType: 'none', percent: '0', category: 'Stahl' };
it('computes percentages and rounded positions with decimal integers', () => {
  expect(quoteDraftRowAmounts({ ...row, adjustmentType: 'discount', percent: '10' })).toMatchObject({ unitPrice: 90, total: 180, priceAdjustment: { type: 'discount', baseUnitPrice: 100, percent: 10 } });
  expect(quoteDraftRowAmounts({ ...row, adjustmentType: 'surcharge', percent: '12,50' })).toMatchObject({ unitPrice: 112.5, total: 225 });
  expect(quoteDraftRowAmounts({ ...row, quantity: '1', baseUnitPrice: '1.005' })).toMatchObject({ unitPrice: 1.005, total: 1.01 });
  expect(quoteDraftRowAmounts({ ...row, quantity: '12.5', baseUnitPrice: '185.5678', adjustmentType: 'discount', percent: '3.25' })).toMatchObject({ unitPrice: 179.5368, total: 2244.21 });
  expect(quoteDraftRowAmounts({ ...row, adjustmentType: 'discount', percent: '100' })).toMatchObject({ unitPrice: 0, total: 0 });
});
it('sums cent-rounded positions and preserves source IDs without private metadata', () => {
  const prepared = quoteDraftPositions([{ ...row, quantity: '1', baseUnitPrice: '1.005' }, { ...row, id: 'second', key: '2', quantity: '1', baseUnitPrice: '1.005' }]);
  expect(prepared?.total).toBe(2.02);
  expect(prepared?.positions[0]).toMatchObject({ id: 'original', title: row.title, description: row.description, total: 1.01 });
  expect(prepared?.positions[0]).not.toHaveProperty('metadata');
});
it.each([{ quantity: '0' }, { quantity: '-1' }, { quantity: '1e3' }, { quantity: '0.000000001' }, { baseUnitPrice: 'NaN' }, { baseUnitPrice: '-1' }, { baseUnitPrice: '0.00001' }, { baseUnitPrice: '' }, { adjustmentType: 'discount', percent: '100.01' }, { adjustmentType: 'surcharge', percent: '1001' }, { adjustmentType: 'discount', percent: '1.001' }])('rejects invalid money input %o', patch => {
  expect(quoteDraftRowAmounts({ ...row, ...patch } as QuoteDraftRow)).toBeNull();
});
it('keeps plain decimal text and validates missing position content', () => {
  expect(quoteDecimalText(100, 4)).toBe('100'); expect(quoteDecimalText(0.00000001, 8)).toBe('0.00000001'); expect(quoteDecimalText(0, 4)).toBe('0');
  expect(quoteDraftPositions([])).toBeNull(); expect(quoteDraftPositions([{ ...row, description: ' ' }])).toBeNull();
});
it('never promises exact amounts when the numeric API would lose digits', () => {
  expect(quoteDraftRowAmounts({ ...row, quantity: '1', baseUnitPrice: '999999999999.9999' })).toBeNull();
  expect(quoteDraftRowAmounts({ ...row, quantity: '300000000.12345678', baseUnitPrice: '1' })).toBeNull();
  expect(quoteDraftRowAmounts({ ...row, quantity: '0.00000001', baseUnitPrice: '1' })).toMatchObject({ unitPrice: 1, total: 0 });
});
