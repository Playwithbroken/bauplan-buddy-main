import { randomUUID } from 'node:crypto';

export interface OrganizationRegistrationInput {
  companyName: string;
  email: string;
  password: string;
  firstName: string;
  lastName: string;
}

export interface RegistrationProvisioning {
  createAuthUser(input: OrganizationRegistrationInput): Promise<{ id: string }>;
  setTrustedClaims(userId: string, organizationId: string): Promise<void>;
  createTenant(input: OrganizationRegistrationInput & { organizationId: string; authUserId: string; slug: string }): Promise<void>;
  deleteAuthUser(userId: string): Promise<void>;
  deleteTenant(organizationId: string): Promise<void>;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const parseOrganizationRegistration = (value: unknown): OrganizationRegistrationInput | null => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  const allowed = new Set(['companyName', 'email', 'password', 'firstName', 'lastName', 'acceptTerms', 'confirmation']);
  if (Object.keys(body).some((key) => !allowed.has(key))) return null;
  const companyName = typeof body.companyName === 'string' ? body.companyName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
  const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
  if (companyName.length < 2 || companyName.length > 160 || !emailPattern.test(email) || email.length > 254 || password.length < 12 || password.length > 128 || firstName.length > 100 || lastName.length > 100 || body.acceptTerms !== true || body.confirmation !== 'CREATE_ORGANIZATION_AND_ADMIN') return null;
  return { companyName, email, password, firstName, lastName };
};

export const organizationSlug = (companyName: string, organizationId: string) => {
  const base = companyName.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'firma';
  return `${base}-${organizationId.replace(/-/g, '').slice(0, 10)}`;
};

export const provisionOrganizationRegistration = async (input: OrganizationRegistrationInput, dependencies: RegistrationProvisioning) => {
  const organizationId = randomUUID();
  const authUser = await dependencies.createAuthUser(input);
  let tenantCreated = false;
  try {
    await dependencies.createTenant({ ...input, organizationId, authUserId: authUser.id, slug: organizationSlug(input.companyName, organizationId) });
    tenantCreated = true;
    await dependencies.setTrustedClaims(authUser.id, organizationId);
    return { organizationId, userId: authUser.id, role: 'ADMIN' as const };
  } catch (error) {
    if (tenantCreated) await dependencies.deleteTenant(organizationId).catch(() => undefined);
    await dependencies.deleteAuthUser(authUser.id).catch(() => undefined);
    throw error;
  }
};
