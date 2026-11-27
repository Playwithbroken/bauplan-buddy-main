import { legacyInvoiceCreationTotals as invoiceCreationTotals, invoiceCreationTotals as v1Totals, calculateInvoiceV1 } from './invoiceCreationTotals';
const line = (quantity: number, unitPrice: number, taxRate = 19) => ({ quantity, unitPrice, taxRate });
it('matches the central raw-line calculation instead of rounding the price/position before tax', () => {
  expect(invoiceCreationTotals([line(2, 185.5678)])).toEqual({ subtotal: 371.14, taxAmount: 70.52, total: 441.65, taxBreakdown: [{ rate: 19, amount: 70.52 }] });
});
it.each([[1.005, 1.01], [1.015, 1.02], [2.675, 2.68], [0.0049, 0], [0.005, 0.01], [0.00000001, 0], [1e-20, 0]])('rounds displayed %s halfway up without binary floating-point ties', (value, expected) => {
  expect(invoiceCreationTotals([line(1, value, 0)])?.total).toBe(expected);
});
it('sums exact decimals before displaying a cent result', () => {
  expect(invoiceCreationTotals([line(1, 0.005, 0), line(1, 0.005, 0)])?.total).toBe(0.01);
  expect(invoiceCreationTotals([line(0.1, 0.2, 0), line(0.2, 0.1, 0)])?.total).toBe(0.04);
});
it('does not depend on cached row totals, ordering or splitting a raw amount', () => {
  const rows = [{ ...line(2, 185.5678), total: 999999 }, { ...line(1, 20, 7), total: 0 }];
  expect(invoiceCreationTotals(rows)).toEqual(invoiceCreationTotals([...rows].reverse()));
  expect(invoiceCreationTotals([line(2, 185.5678)])).toEqual(invoiceCreationTotals([line(1, 185.5678), line(1, 185.5678)]));
});
it('handles mixed tax rates, zero-rated lines and eight/four decimal inputs without mutation', () => {
  const rows = [line(1, 100, 19), line(1, 100, 7), line(1, 100, 0)]; const before = JSON.stringify(rows);
  expect(invoiceCreationTotals(rows)).toEqual({ subtotal: 300, taxAmount: 26, total: 326, taxBreakdown: [{ rate: 0, amount: 0 }, { rate: 7, amount: 7 }, { rate: 19, amount: 19 }] });
  expect(invoiceCreationTotals([line(1.23456789, 0.0001, 0)])?.total).toBe(0); expect(JSON.stringify(rows)).toBe(before);
});
it('handles zero prices and all permitted rows without an artificial minimum charge', () => {
  expect(invoiceCreationTotals([line(1, 0)])?.total).toBe(0); expect(invoiceCreationTotals([])?.total).toBe(0);
  expect(invoiceCreationTotals(Array.from({ length: 500 }, () => line(1, 0.005, 0)))?.total).toBe(2.5);
});
it.each([line(0, 1), line(-1, 1), line(1, -1), line(Infinity, 1), line(1, NaN), line(1, 1, -1), line(1, 1, 101), line(1_000_000_001, 1), line(1, 1_000_000_000_001)])('rejects invalid or out-of-scope invoice values %j', position => {
  expect(invoiceCreationTotals([position])).toBeNull();
});
it('rejects a 501st row instead of truncating or inventing a result', () => {
  expect(invoiceCreationTotals(Array.from({ length: 501 }, () => line(1, 1)))).toBeNull();
});

it('V1 keeps the legacy counterexample explicit but new net + VAT equals gross', () => {
  expect(v1Totals([line(2, 185.5678)])).toEqual({ subtotal: 371.14, taxAmount: 70.52, total: 441.66, taxBreakdown: [{ rate: 19, amount: 70.52 }] });
  expect(invoiceCreationTotals([line(2, 185.5678)])?.total).toBe(441.65);
});
it('V1 rounds net per position and VAT once per rate group, never per tax line', () => {
  expect(v1Totals([line(1, 0.005, 0), line(1, 0.005, 0)])?.total).toBe(0.02);
  expect(v1Totals([line(1, 0.03), line(1, 0.03)])).toEqual({ subtotal: 0.06, taxAmount: 0.01, total: 0.07, taxBreakdown: [{ rate: 19, amount: 0.01 }] });
  expect(v1Totals(Array.from({ length: 500 }, () => line(1, 0.005, 0)))?.total).toBe(5);
});
it('V1 retains precise unit prices, separate rates and exact decimal-string authority', () => {
  const result = calculateInvoiceV1([line(2, 185.5678), line(1, 100, 7), line(1, 20, 0)])!;
  expect(result.lines[0]).toEqual({ quantity: '2', unitPrice: '185.5678', taxRate: '19.00', netAmount: '371.14' });
  expect(result.taxBreakdown).toEqual([{ rate: '0.00', taxableAmount: '20.00', taxAmount: '0.00' }, { rate: '7.00', taxableAmount: '100.00', taxAmount: '7.00' }, { rate: '19.00', taxableAmount: '371.14', taxAmount: '70.52' }]);
  expect(result.totalAmount).toBe('568.66');
});
it.each([line(1.000000001, 1), line(1, 1.00001), line(1, 1, 19.001), line(1e-9, 1), line(1, 1e-8), line(1e9, 1e12)])('V1 rejects excessive precision or document bounds instead of rounding input %j', row => {
  expect(v1Totals([row])).toBeNull();
});
it('V1 handles empty preview, zero price and scientific quantities within its precision limit', () => {
  expect(v1Totals([])?.total).toBe(0); expect(v1Totals([line(1, 0)])?.total).toBe(0);
  expect(calculateInvoiceV1([line(1e-8, 1000000, 0)])?.totalAmount).toBe('0.01');
  expect(calculateInvoiceV1([line(1, 1)], 'JPY')).toBeNull();
});
