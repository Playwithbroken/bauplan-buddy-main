import assert from 'node:assert/strict';
import test from 'node:test';
import { selectBillingAddress } from '../src/domain/businessPartnerAddress';

test('invoice address selection never falls back to a delivery-only address', () => {
  const delivery = { id: 'delivery', type: 'DELIVERY', isDefault: true };
  const billing = { id: 'billing', type: 'BILLING', isDefault: false };
  assert.equal(selectBillingAddress([delivery, billing])?.id, 'billing');
  assert.equal(selectBillingAddress([delivery]), undefined);
});

test('registered address is the safe billing fallback for legacy customers', () => {
  const delivery = { id: 'delivery', type: 'DELIVERY', isDefault: true };
  const registered = { id: 'registered', type: 'REGISTERED', isDefault: false };
  assert.equal(selectBillingAddress([delivery, registered])?.id, 'registered');
});
