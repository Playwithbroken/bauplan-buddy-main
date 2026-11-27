import assert from 'node:assert/strict';
import test from 'node:test';
import { readSupplierInvoicePriceHistory } from '../src/domain/supplierInvoicePriceHistory';

const currentLine = { id: 'current-line', purchaseOrderLineId: 'current-order-line', unit: 'C62', quantity: '5', unitPrice: '5.6', netAmount: '28', adjustments: [] };
const invoice = { id: 'current', organizationId: 'tenant', supplierId: 'supplier', currency: 'EUR', invoiceDate: new Date('2026-11-26T14:00:00Z'), lines: [currentLine] };
const order = { supplierId: 'supplier', currency: 'EUR', lines: [{ id: 'current-order-line', inventoryItemId: 'item' }] };
const sourceFile = { sha256: 'a'.repeat(64), fileName: 'previous.pdf', mimeType: 'application/pdf', byteSize: 128 };
const original = { invoiceId: 'earlier-invoice', ...sourceFile };
const source = { ...currentLine, adjustments: [] as Array<{ kind: string; netAmount: string }>, id: 'earlier-line', purchaseOrderLineId: 'earlier-order-line', unit: 'Stück', quantity: '10', unitPrice: '5', netAmount: '50',
  purchaseOrderLine: { inventoryItemId: 'item' }, supplierInvoice: { id: 'earlier-invoice', invoiceNumber: 'RE-201', invoiceDate: new Date('2026-10-01'), originalDocument: sourceFile } };

type HistoryRead = Parameters<typeof readSupplierInvoicePriceHistory>[0];
function historicalRows(rows: Array<typeof source>, check?: (query: Parameters<HistoryRead['supplierInvoiceLine']['findMany']>[0]) => void) {
  return { supplierInvoiceLine: { findMany: async (query: Parameters<HistoryRead['supplierInvoiceLine']['findMany']>[0]) => {
    check?.(query);
    return rows;
  } } } as unknown as HistoryRead;
}

test('compares dated, approved price evidence within 56 days of the invoice in the same organization, supplier and currency', async () => {
  const { references } = await readSupplierInvoicePriceHistory(historicalRows([source], query => {
    assert.deepEqual(query?.where?.supplierInvoice, {
      id: { not: 'current' }, organizationId: 'tenant', supplierId: 'supplier', currency: 'EUR',
      invoiceDate: { gte: new Date('2026-10-01'), lt: new Date('2026-11-26') }, status: { in: ['APPROVED', 'PAID'] },
      approvedAt: { not: null }, approvedBy: { not: null }, matchStatus: { not: 'BLOCKED' }, originalDocument: { is: { organizationId: 'tenant' } },
    });
    assert.deepEqual(query?.where?.purchaseOrderLine, {
      inventoryItemId: { in: ['item'] }, inventoryItem: { organizationId: 'tenant' }, purchaseOrder: { organizationId: 'tenant', supplierId: 'supplier', currency: 'EUR' },
    });
  }), invoice, [order]);
  assert.deepEqual(references.get(currentLine.id), { state: 'compared', invoiceNumber: 'RE-201', invoiceDate: '2026-10-01', original,
    previousUnitNet: '5.0000', currentUnitNet: '5.6000', previousQuantity: '10', quantityDiffers: true, direction: 'increased', changePercent: 12, netImpact: '3.00' });
});

test('excludes different products, units and sources without a valid original; leaves equally recent conflicting prices for review', async () => {
  const rows = [
    { ...source, unit: 'kg' },
    { ...source, purchaseOrderLine: { inventoryItemId: 'other' } },
    { ...source, supplierInvoice: { ...source.supplierInvoice, originalDocument: { ...sourceFile, sha256: '' } } },
    { ...source, netAmount: '100' },
  ];
  assert.equal((await readSupplierInvoicePriceHistory(historicalRows(rows), invoice, [order])).references.size, 0);
  rows.push(source, { ...source, id: 'other-line', unitPrice: '6', netAmount: '60' });
  const ambiguous = await readSupplierInvoicePriceHistory(historicalRows(rows), invoice, [order]);
  assert.deepEqual(ambiguous.references.get(currentLine.id), { state: 'ambiguous' });
  assert.equal(ambiguous.impact, undefined);
  for (const mismatch of [{ ...order, currency: 'USD' }, { ...order, supplierId: 'other' }]) {
    const tx = historicalRows([], () => assert.fail('history must not be read for the wrong supplier or currency'));
    assert.equal((await readSupplierInvoicePriceHistory(tx, invoice, [mismatch])).references.size, 0);
  }
});

test('uses the billed unit price for unadjusted fractional quantities and includes actual position discounts', async () => {
  const fractional = { ...currentLine, quantity: '0.5', unitPrice: '5.01', netAmount: '2.51' };
  const earlier = { ...source, quantity: '1', unitPrice: '5.01', netAmount: '5.01' };
  const result = await readSupplierInvoicePriceHistory(historicalRows([earlier]), { ...invoice, lines: [fractional] }, [order]);
  assert.equal(result.references.get(currentLine.id)?.state, 'compared');
  assert.deepEqual(result.references.get(currentLine.id), { state: 'compared', invoiceNumber: 'RE-201', invoiceDate: '2026-10-01', original,
    previousUnitNet: '5.0100', currentUnitNet: '5.0100', previousQuantity: '1', quantityDiffers: true, direction: 'unchanged', changePercent: 0, netImpact: '0.00' });
  const discounted = { ...currentLine, adjustments: [{ kind: 'ALLOWANCE', netAmount: '6' }], netAmount: '22' };
  const discountedResult = await readSupplierInvoicePriceHistory(historicalRows([source]), { ...invoice, lines: [discounted] }, [order]);
  assert.deepEqual(discountedResult.references.get(currentLine.id), { state: 'compared', invoiceNumber: 'RE-201', invoiceDate: '2026-10-01', original,
    previousUnitNet: '5.0000', currentUnitNet: '4.4000', previousQuantity: '10', quantityDiffers: true, direction: 'decreased', changePercent: -12, netImpact: '-3.00' });
});

test('totals the impact at current quantities, keeping savings separate and leaving unmatched positions out', async () => {
  const lines = [currentLine,
    { ...currentLine, id: 'discounted', purchaseOrderLineId: 'ol-discounted', netAmount: '22', adjustments: [{ kind: 'ALLOWANCE', netAmount: '6' }] },
    { ...currentLine, id: 'sub-cent', purchaseOrderLineId: 'ol-sub-cent', quantity: '1', unitPrice: '4.995', netAmount: '5.00' },
    { ...currentLine, id: 'unmatched', purchaseOrderLineId: 'ol-unmatched', unit: 'kg' },
  ];
  const history = await readSupplierInvoicePriceHistory(historicalRows([source]), { ...invoice, lines }, [{
    ...order, lines: lines.map(line => ({ id: line.purchaseOrderLineId, inventoryItemId: 'item' })),
  }]);
  assert.deepEqual(history.impact, { comparedPositions: 3, extraNet: '3.00', savingsNet: '3.00' });
  const roundedLine = history.references.get('sub-cent');
  assert(roundedLine?.state === 'compared');
  assert.equal(roundedLine.direction, 'decreased');
  assert.equal(roundedLine.netImpact, '0.00');
  assert.equal(history.references.has('unmatched'), false);
});

test('prorates the actual historical net total for discounted quantities without rounding the unit rate early', async () => {
  const adjustments = [{ kind: 'ALLOWANCE', netAmount: '800.00' }];
  const earlier = { ...source, quantity: '18000', unitPrice: '0.60', netAmount: '10000.00', adjustments };
  const current = { ...currentLine, quantity: '18000', unitPrice: '0.61', netAmount: '10180.00', adjustments };
  const history = await readSupplierInvoicePriceHistory(historicalRows([earlier]), { ...invoice, lines: [current] }, [order]);
  const reference = history.references.get(current.id);
  assert(reference?.state === 'compared');
  assert.equal(reference.previousUnitNet, '0.5556');
  assert.equal(reference.netImpact, '180.00');
});
