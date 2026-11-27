import assert from 'node:assert/strict';
import test from 'node:test';
import type { User } from '@supabase/supabase-js';
import { resolveGatewayIdentity } from '../src/middleware/auth';

const user = (appMetadata: Record<string, unknown>) => ({
  id: 'user-1',
  email: 'bauleitung@example.test',
  app_metadata: appMetadata,
  user_metadata: {},
  aud: 'authenticated',
  created_at: '2026-08-30T00:00:00.000Z',
} as User);

test('identity derives tenant and role only from authenticated app metadata', () => {
  assert.deepEqual(
    resolveGatewayIdentity(user({ organization_id: 'org-1', role: 'manager' })),
    {
      id: 'user-1',
      email: 'bauleitung@example.test',
      tenantId: 'org-1',
      role: 'MANAGER',
      emailVerified: false,
      plan: undefined,
      stripeCustomerId: undefined,
    },
  );
});

test('identity rejects missing tenant and unknown roles', () => {
  assert.equal(resolveGatewayIdentity(user({ role: 'ADMIN' })), null);
  assert.equal(resolveGatewayIdentity(user({ organization_id: 'org-1', role: 'OWNER' })), null);
});

test('identity exposes only the provider-confirmed email state', () => {
  const confirmed = {
    ...user({ organization_id: 'org-1', role: 'ADMIN' }),
    email_confirmed_at: '2026-09-14T17:00:00.000Z',
  } as User;
  assert.equal(resolveGatewayIdentity(confirmed)?.emailVerified, true);
});
