import { companyDetailsForm, companyDetailsInput, parseCompanyDetailsUpdate, readCompanyLogo, validCompanyDetailsForm } from './companyProfileDetails';
import type { OrganizationProfile } from '@/services/api/organizationProfile.api';
const profile = { name: 'Werkstatt', legalName: null, street: 'Altstraße 1', postalCode: '12345', city: 'Berlin', countryCode: 'DE', email: null, logoUrl: null } as OrganizationProfile;
const valid = () => ({ changes: { street: ' Neu 2 ' }, expectedValues: { street: 'Altstraße 1' } });
it('sends changed fields only and retains original null values for comparison', () => {
  const initial = companyDetailsForm(profile);
  expect(companyDetailsInput(initial, initial, profile)).toBeNull();
  expect(companyDetailsInput({ ...initial, legalName: 'Werkstatt GmbH', email: 'info@example.test' }, initial, profile)).toEqual({ changes: { legalName: 'Werkstatt GmbH', email: 'info@example.test' }, expectedValues: { legalName: null, email: null } });
  expect(validCompanyDetailsForm(initial)).toBe(true); expect(companyDetailsInput({ ...initial, street: ' Neu 2 ' }, initial, profile)).toEqual({ changes: { street: 'Neu 2' }, expectedValues: { street: 'Altstraße 1' } });
});
it('accepts explicit logo removal without changing colors, tax or onboarding', () => {
  expect(parseCompanyDetailsUpdate({ changes: { logoUrl: '' }, expectedValues: { logoUrl: 'data:image/png;base64,AAAA' } })).toEqual({ changes: { logoUrl: '' }, expectedValues: { logoUrl: 'data:image/png;base64,AAAA' } });
});
it('rejects overposting, missing comparisons, coercion and invalid address/logo data', () => {
  for (const value of [null, [], {}, { ...valid(), organizationId: 'other' }, { changes: { primaryColor: '#FFFFFF' }, expectedValues: { primaryColor: '#000000' } }, { changes: { street: 'New' }, expectedValues: {} }, { ...valid(), expectedValues: { street: 'Old', city: 'Other' } }, { changes: { street: 2 }, expectedValues: { street: 'Old' } }, { changes: { name: 'New' }, expectedValues: { name: null } }, { changes: { street: '' }, expectedValues: { street: 'Old' } }, { changes: { countryCode: 'Germany' }, expectedValues: { countryCode: 'DE' } }, { changes: { logoUrl: 'https://example.test/logo.png' }, expectedValues: { logoUrl: null } }, { changes: { email: 'bad' }, expectedValues: { email: null } }, { changes: { documentFooter: 'x'.repeat(1001) }, expectedValues: { documentFooter: null } }]) expect(parseCompanyDetailsUpdate(value)).toBeNull();
  expect(parseCompanyDetailsUpdate(valid())).toEqual({ changes: { street: 'Neu 2' }, expectedValues: { street: 'Altstraße 1' } });
});
it.each([new File([], 'empty.png', { type: 'image/png' }), new File(['text'], 'logo.svg', { type: 'image/svg+xml' }), new File([new Uint8Array(1_000_001)], 'large.png', { type: 'image/png' })])('rejects disallowed logo files before decoding: $name', async file => {
  await expect(readCompanyLogo(file)).rejects.toThrow('1 MB');
});
