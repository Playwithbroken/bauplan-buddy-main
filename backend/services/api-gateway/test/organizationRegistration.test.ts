import assert from 'node:assert/strict';
import test from 'node:test';
import {
  organizationSlug,
  parseOrganizationRegistration,
  provisionOrganizationRegistration,
  type OrganizationRegistrationInput,
} from '../src/domain/organizationRegistration';

const validRequest = {
  companyName: '  Mustermann Bau GmbH  ',
  email: ' CHEF@EXAMPLE.DE ',
  password: 'eine-sehr-sichere-passphrase',
  firstName: 'Max',
  lastName: 'Mustermann',
  acceptTerms: true,
  confirmation: 'CREATE_ORGANIZATION_AND_ADMIN',
};

test('parses and normalizes a strict organization registration', () => {
  assert.deepEqual(parseOrganizationRegistration(validRequest), {
    companyName: 'Mustermann Bau GmbH',
    email: 'chef@example.de',
    password: validRequest.password,
    firstName: 'Max',
    lastName: 'Mustermann',
  });
});

test('rejects weak, unconfirmed, and overposted registrations', () => {
  assert.equal(parseOrganizationRegistration({ ...validRequest, password: 'short' }), null);
  assert.equal(parseOrganizationRegistration({ ...validRequest, acceptTerms: false }), null);
  assert.equal(parseOrganizationRegistration({ ...validRequest, role: 'ADMIN' }), null);
});

test('creates a URL-safe unique organization slug', () => {
  assert.equal(
    organizationSlug('Müller & Söhne GmbH', '12345678-abcd-4000-9000-000000000000'),
    'muller-sohne-gmbh-12345678ab',
  );
});

const registration: OrganizationRegistrationInput = {
  companyName: 'Mustermann Bau GmbH',
  email: 'chef@example.de',
  password: 'eine-sehr-sichere-passphrase',
  firstName: 'Max',
  lastName: 'Mustermann',
};

test('provisions auth, tenant, and trusted claims in that order', async () => {
  const calls: string[] = [];
  const result = await provisionOrganizationRegistration(registration, {
    createAuthUser: async () => { calls.push('auth'); return { id: 'auth-1' }; },
    createTenant: async () => { calls.push('tenant'); },
    setTrustedClaims: async () => { calls.push('claims'); },
    deleteAuthUser: async () => { calls.push('delete-auth'); },
    deleteTenant: async () => { calls.push('delete-tenant'); },
  });
  assert.equal(result.userId, 'auth-1');
  assert.equal(result.role, 'ADMIN');
  assert.deepEqual(calls, ['auth', 'tenant', 'claims']);
});

test('removes only the new auth identity when tenant creation fails', async () => {
  const calls: string[] = [];
  await assert.rejects(() => provisionOrganizationRegistration(registration, {
    createAuthUser: async () => ({ id: 'auth-2' }),
    createTenant: async () => { calls.push('tenant'); throw new Error('database unavailable'); },
    setTrustedClaims: async () => { calls.push('claims'); },
    deleteAuthUser: async () => { calls.push('delete-auth'); },
    deleteTenant: async () => { calls.push('delete-tenant'); },
  }), /database unavailable/);
  assert.deepEqual(calls, ['tenant', 'delete-auth']);
});

test('removes tenant then auth identity when trusted claims fail', async () => {
  const calls: string[] = [];
  await assert.rejects(() => provisionOrganizationRegistration(registration, {
    createAuthUser: async () => ({ id: 'auth-3' }),
    createTenant: async () => { calls.push('tenant'); },
    setTrustedClaims: async () => { calls.push('claims'); throw new Error('claims unavailable'); },
    deleteAuthUser: async () => { calls.push('delete-auth'); },
    deleteTenant: async () => { calls.push('delete-tenant'); },
  }), /claims unavailable/);
  assert.deepEqual(calls, ['tenant', 'claims', 'delete-tenant', 'delete-auth']);
});
