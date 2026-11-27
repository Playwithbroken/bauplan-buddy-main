import {
  canUseOfflineAuthentication,
  resolveTrustedApplicationRole,
  resolveTrustedOrganizationId,
} from './authSecurity';

describe('central authentication safety', () => {
  it('never permits an offline identity in central or production mode', () => {
    expect(canUseOfflineAuthentication(true, false)).toBe(false);
    expect(canUseOfflineAuthentication(false, true)).toBe(false);
    expect(canUseOfflineAuthentication(true, true)).toBe(false);
    expect(canUseOfflineAuthentication(false, false)).toBe(true);
  });

  it('accepts only known roles and falls back to the least privileged role', () => {
    expect(resolveTrustedApplicationRole('ADMIN')).toBe('ADMIN');
    expect(resolveTrustedApplicationRole('owner')).toBe('GUEST');
    expect(resolveTrustedApplicationRole(undefined)).toBe('GUEST');
  });

  it('accepts only safe organization claims', () => {
    expect(resolveTrustedOrganizationId({ organization_id: 'firma-1' })).toBe('firma-1');
    expect(resolveTrustedOrganizationId({ tenant_id: 'tenant:west' })).toBe('tenant:west');
    expect(resolveTrustedOrganizationId({ organization_id: '../fremd' })).toBeUndefined();
  });
});
