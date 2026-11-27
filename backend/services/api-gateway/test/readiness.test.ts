import assert from 'node:assert/strict';
import test from 'node:test';
import { EXPECTED_DATABASE_MIGRATION, gatewayReadinessConfig, probeAuthentication, probeCoreServices, probeDatabaseMigration, probeMessaging } from '../src/readiness';

test('pilot readiness requires configured authentication and consistent service defaults', () => {
  const missing = gatewayReadinessConfig({});
  assert.equal(missing.authConfigured, false);
  assert.deepEqual(missing.registration, { enabled: false, configured: false, missing: ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'APP_URL', 'TERMS_VERSION', 'PRIVACY_VERSION', 'TERMS_URL', 'PRIVACY_URL'] });
  assert.deepEqual(missing.services.map((entry) => entry.url), ['http://localhost:4001', 'http://localhost:4002', 'http://localhost:4003', 'http://localhost:4004', 'http://localhost:4005']);
  assert.equal(gatewayReadinessConfig({ SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'secret' }).authConfigured, true);
});

test('public registration is ready only with authentication and versioned legal documents', () => {
  const registrationEnvironment = {
    REGISTRATION_ENABLED: 'true', SUPABASE_URL: 'https://example.supabase.co', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service', APP_URL: 'https://app.example.test',
    TERMS_VERSION: '2026-09', PRIVACY_VERSION: '2026-09', TERMS_URL: 'https://example.test/agb', PRIVACY_URL: 'https://example.test/datenschutz',
  };
  const ready = gatewayReadinessConfig(registrationEnvironment);
  assert.deepEqual(ready.registration, { enabled: true, configured: true, missing: [] });
  assert.equal(gatewayReadinessConfig({ ...registrationEnvironment, TERMS_URL: 'javascript:alert(1)' }).registration.configured, false);
});

test('runtime readiness fails closed for incomplete or insecure production deployment settings', () => {
  const incomplete = gatewayReadinessConfig({ NODE_ENV: 'production', SUPABASE_URL: 'http://auth.internal', SUPABASE_KEY: 'anon' });
  assert.equal(incomplete.deployment.configured, false);
  assert.deepEqual(incomplete.deployment.missing, ['DATABASE_URL', 'RABBITMQ_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'APP_URL', 'GATEWAY_URL', 'CORS_ORIGINS', 'TRUST_PROXY_HOPS']);
  assert.deepEqual(incomplete.deployment.invalid, ['SUPABASE_URL']);

  const complete = gatewayReadinessConfig({
    NODE_ENV: 'production', DATABASE_URL: 'postgresql://db.example.test/bauplan', RABBITMQ_URL: 'amqps://mq.example.test',
    SUPABASE_URL: 'https://auth.example.test', SUPABASE_SERVICE_ROLE_KEY: 'private', APP_URL: 'https://app.example.test',
    GATEWAY_URL: 'https://api.example.test', CORS_ORIGINS: 'https://app.example.test,https://desktop.example.test', TRUST_PROXY_HOPS: '1',
  });
  assert.deepEqual(complete.deployment, { production: true, configured: true, missing: [], invalid: [] });
});

test('pilot readiness reports every unavailable downstream service without throwing', async () => {
  const services = gatewayReadinessConfig({}).services.slice(0, 2);
  const results = await probeCoreServices(services, (async (input: string | URL | Request) => {
    if (String(input).includes(':4001')) return new Response('{}', { status: 200 });
    throw new Error('offline');
  }) as typeof fetch);
  assert.deepEqual(results, [
    { service: 'quote', ready: true, status: 200 },
    { service: 'project', ready: false, status: null },
  ]);
});

test('database readiness requires the latest migration to be successfully applied', async () => {
  const applied = await probeDatabaseMigration({
    $queryRawUnsafe: async () => [{ finished_at: new Date(), rolled_back_at: null }],
  });
  assert.deepEqual(applied, { ready: true, expected: EXPECTED_DATABASE_MIGRATION, applied: true });

  const missing = await probeDatabaseMigration({ $queryRawUnsafe: async () => [] });
  assert.deepEqual(missing, { ready: false, expected: EXPECTED_DATABASE_MIGRATION, applied: false });

  const failed = await probeDatabaseMigration({ $queryRawUnsafe: async () => { throw new Error('offline'); } });
  assert.deepEqual(failed, { ready: false, expected: EXPECTED_DATABASE_MIGRATION, applied: false });
});

test('messaging readiness verifies a real broker connection without exposing its URL', async () => {
  assert.deepEqual(await probeMessaging(undefined), { ready: false, configured: false });
  assert.deepEqual(await probeMessaging('amqps://secret@mq.example.test', async () => true), { ready: true, configured: true });
  assert.deepEqual(await probeMessaging('amqps://secret@mq.example.test', async () => false), { ready: false, configured: true });
});

test('authentication readiness verifies the private provider key without returning credentials', async () => {
  assert.deepEqual(await probeAuthentication(undefined, undefined), { ready: false, configured: false });
  let requestedUrl = '';
  let authorization = '';
  const ready = await probeAuthentication('https://auth.example.test/', 'private-secret', (async (input: string | URL | Request, init?: RequestInit) => {
    requestedUrl = String(input);
    authorization = new Headers(init?.headers).get('Authorization') ?? '';
    return new Response('{}', { status: 200 });
  }) as typeof fetch);
  assert.deepEqual(ready, { ready: true, configured: true });
  assert.equal(requestedUrl, 'https://auth.example.test/auth/v1/admin/users?page=1&per_page=1');
  assert.equal(authorization, 'Bearer private-secret');
  assert.equal(JSON.stringify(ready).includes('private-secret'), false);

  const rejected = await probeAuthentication('https://auth.example.test', 'invalid', (async () => new Response('{}', { status: 401 })) as typeof fetch);
  assert.deepEqual(rejected, { ready: false, configured: true });
});
