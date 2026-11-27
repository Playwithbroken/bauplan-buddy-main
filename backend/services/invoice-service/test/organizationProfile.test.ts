import assert from 'node:assert/strict';
import test from 'node:test';
import { parseOrganizationProfilePatch } from '../src/domain/organizationProfile';

test('organization profile accepts controlled CI, issuer and document-default fields', () => {
  assert.deepEqual(parseOrganizationProfilePatch({ name: 'Muster GmbH', primaryColor: '#0F766E', defaultTaxRate: 19, defaultPaymentTermsDays: 14, defaultDocumentOrientation: 'landscape', onboardingCompletedAt: '2026-09-14T12:00:00.000Z' }), { name: 'Muster GmbH', primaryColor: '#0F766E', defaultTaxRate: 19, defaultPaymentTermsDays: 14, defaultDocumentOrientation: 'landscape', onboardingCompletedAt: '2026-09-14T12:00:00.000Z' });
});

test('organization profile rejects overposting, invalid colors and remote logos', () => {
  assert.equal(parseOrganizationProfilePatch({ organizationId: 'other' }), null);
  assert.equal(parseOrganizationProfilePatch({ primaryColor: 'red' }), null);
  assert.equal(parseOrganizationProfilePatch({ logoUrl: 'https://example.com/tracker.png' }), null);
  assert.equal(parseOrganizationProfilePatch({ defaultDocumentOrientation: 'automatic' }), null);
  assert.equal(parseOrganizationProfilePatch({ onboardingCompletedAt: 'irgendwann' }), null);
});

test('accepts embedded company logos larger than a short text field', () => {
  const logoUrl = `data:image/png;base64,${Buffer.alloc(900).toString('base64')}`;
  assert.ok(logoUrl.length > 254);
  assert.deepEqual(parseOrganizationProfilePatch({ logoUrl }), { logoUrl });
});

test('keeps embedded logo limits and ordinary text limits separate', () => {
  assert.equal(parseOrganizationProfilePatch({ logoUrl: `data:image/png;base64,${'A'.repeat(1_400_000)}` }), null);
  assert.equal(parseOrganizationProfilePatch({ logoUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }), null);
  assert.equal(parseOrganizationProfilePatch({ name: 'x'.repeat(255) }), null);
  assert.deepEqual(parseOrganizationProfilePatch({ logoUrl: '' }), { logoUrl: '' });
});
