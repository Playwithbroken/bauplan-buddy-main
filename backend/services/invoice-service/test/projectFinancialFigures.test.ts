import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chainHash } from '../src/domain/customerOrderConfirmation';
import { projectOrderFigures } from '../src/domain/projectFinancialFigures';

function order(quoteId: string, currency: string, subtotalAmount: string) {
  const snapshot = { schemaVersion: 1, quote: { id: quoteId }, customer: { id: 'customer-a' }, currency, subtotalAmount };
  return { quoteId, customerId: 'customer-a', confirmedAt: new Date('2026-03-01'), snapshot, snapshotHash: chainHash(snapshot) };
}

test('sums only verified euro orders exactly and preserves the difference between absent and explicit zero', () => {
  assert.deepEqual(projectOrderFigures([]), { net: null, count: 0, foreignCount: 0 });
  assert.deepEqual(projectOrderFigures([order('q1', 'EUR', '0.00')]), { net: '0.00', count: 1, foreignCount: 0 });
  assert.deepEqual(projectOrderFigures([order('q1', 'EUR', '0.13'), order('q2', 'EUR', '19.99'), order('q3', 'CHF', '1000.00')]),
    { net: '20.12', count: 2, foreignCount: 1 });
});

test('refuses incorrect scope, unconfirmed orders and tampered values', () => {
  const base = order('q1', 'EUR', '120.00');
  assert.throws(() => projectOrderFigures([{ ...base, confirmedAt: null }]), /project_order_figures_invalid/);
  assert.throws(() => projectOrderFigures([{ ...base, quoteId: 'q2' }]), /project_order_figures_invalid/);
  assert.throws(() => projectOrderFigures([{ ...base, snapshot: { ...base.snapshot, subtotalAmount: '10.99' } }]), /order_confirmation_snapshot_invalid/);
});
