export type TrustedApplicationRole = 'ADMIN' | 'MANAGER' | 'USER' | 'GUEST';

export const resolveTrustedApplicationRole = (value: unknown): TrustedApplicationRole => {
  const role = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return role === 'ADMIN' || role === 'MANAGER' || role === 'USER' || role === 'GUEST'
    ? role
    : 'GUEST';
};

export const resolveTrustedOrganizationId = (metadata: Record<string, unknown> | null | undefined) => {
  const value = String(metadata?.organization_id ?? metadata?.tenant_id ?? '').trim();
  return /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value) ? value : undefined;
};

export const canUseOfflineAuthentication = (centralApiEnabled: boolean, production: boolean) =>
  !centralApiEnabled && !production;
