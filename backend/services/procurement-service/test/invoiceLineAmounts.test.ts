import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateInvoiceLineAmounts } from '../src/domain/invoiceLineAmounts';
import type { InvoiceExtraction } from '../src/domain/documentInboxExtraction';

const position: InvoiceExtraction['positions'][number] = { lineNumber: 1, description: 'Material', quantity: 2, unitPrice: 50 };
test('prepares base, allowance, charge and net separately without mutating source values', () => {
  const input = { ...position, adjustments: [{ kind: 'ALLOWANCE' as const, amount: 10, reason: 'Rabatt' }, { kind: 'CHARGE' as const, amount: 5 }] };
  const before = JSON.stringify(input);
  const result = calculateInvoiceLineAmounts(input);
  assert.deepEqual([result.baseNetAmount, result.allowanceNetAmount, result.chargeNetAmount, result.netAmount], [100, 10, 5, 95]);
  assert.equal(JSON.stringify(input), before);
  assert.notEqual(result.adjustments[0], input.adjustments[0]);
});
test('adds decimal adjustments in integer cents and rounds fractional base prices once', () => {
  const result = calculateInvoiceLineAmounts({ ...position, quantity: 3, unitPrice: 0.3333,
    adjustments: [{ kind: 'ALLOWANCE', amount: 0.1 }, { kind: 'ALLOWANCE', amount: 0.2 }, { kind: 'CHARGE', amount: 0.05 }] });
  assert.equal(result.netAmount, 0.75);
  assert.equal(result.allowanceNetAmount, 0.3);
});
test('rejects unsupported adjustments, fractions of cents and negative line totals', () => {
  for (const adjustment of [{ kind: 'UNKNOWN' as const, amount: 1 }, { kind: 'ALLOWANCE' as const, amount: 100.01 },
    { kind: 'CHARGE' as const, amount: 0.001 }, { kind: 'CHARGE' as const, amount: Number.NaN },
    { kind: 'ALLOWANCE' as const, amount: -1 }, { kind: 'CHARGE' as const }]) {
    assert.throws(() => calculateInvoiceLineAmounts({ ...position, adjustments: [adjustment] }), /invoice_line_/);
  }
});
