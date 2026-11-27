import assert from 'node:assert/strict';
import test from 'node:test';
import { formatProjectDeliveryAddress } from '../src/domain/businessPartnerAddress';

test('project orders prefer the delivery address over the billing address', () => {
  assert.equal(formatProjectDeliveryAddress({ addresses: [
    { type: 'BILLING', street: 'Bürostraße 1', postalCode: '10115', city: 'Berlin', countryCode: 'DE', isDefault: true },
    { type: 'DELIVERY', street: 'Montageweg 9', additionalLine: 'Tor 2', postalCode: '14467', city: 'Potsdam', countryCode: 'DE' },
  ] }), 'Montageweg 9, Tor 2, 14467 Potsdam, DE');
});

test('project orders keep legacy customers usable when no structured address exists', () => {
  assert.equal(formatProjectDeliveryAddress({ legacyAddress: 'Altbestand 4, 12345 Ort' }), 'Altbestand 4, 12345 Ort');
});
