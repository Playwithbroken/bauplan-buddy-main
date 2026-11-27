import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, writeFile, mkdtemp, rm, realpath } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { wranglerArguments } from './wrangler-command.mjs';
import {
  ISOLATED_DATA_ACK, validateStagingSettings, isPublicSupabaseKey, labSettings,
  frontendEnvironment, isolatedBuildEnvironment, prepareHtml, securityHeaders,
  buildOptions, assertOwnedBuildPath, artifactFingerprint, infrastructureDirectory, workspaceDirectory,
} from './staging.mjs';

const validSettings = () => ({
  appUrl: 'https://app.staging-unit.dev', apiUrl: 'https://api.staging-unit.dev/api',
  supabaseUrl: 'https://auth.staging-unit.dev', supabaseAnonKey: `sb_publishable_${'a'.repeat(32)}`,
  isolatedDataAcknowledgement: ISOLATED_DATA_ACK,
});
const jwt = role => `${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.signature`;

test('accepts a fully declared separate staging configuration', () => {
  assert.deepEqual(validateStagingSettings(validSettings()), []);
});
test('beta settings accept provider HTTPS addresses without owning a custom domain', () => {
  const settings = {
    ...validSettings(),
    // Synthetic configuration-only fixtures; do not visit or provision these hosts.
    appUrl: 'https://bauplan-beta-fixture.fixture-account.workers.dev',
    apiUrl: 'https://bauplan-api-fixture.onrender.com/api',
    supabaseUrl: 'https://fixtureauthref.supabase.co',
  };
  assert.deepEqual(validateStagingSettings(settings), []);
  const environment = frontendEnvironment(settings, 'staging');
  assert.equal(environment.VITE_APP_URL, settings.appUrl);
  assert.equal(environment.VITE_API_URL, settings.apiUrl);
  assert.equal(environment.VITE_SUPABASE_URL, settings.supabaseUrl);
});
for (const value of [null, [], '', 42]) {
  test(`rejects configuration type ${JSON.stringify(value)}`, () => assert.ok(validateStagingSettings(value).length));
}
for (const field of ['appUrl', 'apiUrl', 'supabaseUrl', 'supabaseAnonKey', 'isolatedDataAcknowledgement']) {
  test(`requires ${field}`, () => {
    const settings = validSettings(); delete settings[field];
    assert.ok(validateStagingSettings(settings).some(error => error.startsWith(field)));
  });
}
for (const value of [
  'https://api.bauplanbuddy.de/api', 'https://app.bauplanbuddy.de/api',
  'https://api.bauplanbuddy.de./api', ' https://api.staging-unit.dev/api ',
  'http://api.staging-unit.dev/api', 'https://127.0.0.1/api', 'https://[::1]/api',
  'https://192.168.1.1/api', 'https://localhost/api', 'https://backend.local/api',
  'https://api.example.invalid/api', 'https://api.example.com/api',
  'https://api.staging-unit.dev:4000/api', 'https://user:private@api.staging-unit.dev/api',
  'https://api.staging-unit.dev/api?key=private', 'https://api.staging-unit.dev/api#private',
  '/api', 'https://api.staging-unit.dev/v1',
]) {
  test(`blocks unsafe API destination ${value}`, () => {
    const errors = validateStagingSettings({ ...validSettings(), apiUrl: value });
    assert.ok(errors.some(error => error.startsWith('apiUrl')));
    assert.ok(!errors.join('\n').includes('private'));
  });
}
test('blocks unknown fields, including private backend credentials', () => {
  const errors = validateStagingSettings({ ...validSettings(), SUPABASE_SERVICE_ROLE_KEY: 'private-value' });
  assert.ok(errors.length); assert.ok(!errors.join('\n').includes('private-value'));
});
test('blocks reused origins', () => {
  assert.ok(validateStagingSettings({ ...validSettings(), appUrl: 'https://api.staging-unit.dev' }).length);
});
for (const role of ['service_role', 'authenticated', 'ADMIN', undefined]) {
  test(`blocks non-public JWT role ${role}`, () => assert.equal(isPublicSupabaseKey(jwt(role)), false));
}
test('accepts public legacy anon JWT, rejects secrets and malformed payloads', () => {
  assert.equal(isPublicSupabaseKey(jwt('anon')), true);
  for (const value of ['sb_secret_private', 'private', 'a.b.c', '', null]) assert.equal(isPublicSupabaseKey(value), false);
});
test('lab configuration never targets a real API or auth provider', () => {
  const settings = labSettings();
  assert.ok(new URL(settings.apiUrl).hostname.endsWith('.invalid'));
  assert.ok(new URL(settings.supabaseUrl).hostname.endsWith('.invalid'));
  assert.ok(validateStagingSettings(settings).length);
});
test('public build environment enforces central authenticated mode without local migration writes', () => {
  const environment = frontendEnvironment(validSettings(), 'staging');
  assert.equal(environment.VITE_USE_API, 'true');
  assert.equal(environment.VITE_AUTH_MODE, 'supabase');
  assert.equal(environment.VITE_USE_MOCK_BACKEND, 'false');
  assert.equal(environment.VITE_PROCUREMENT_SERVER_REQUIRED, 'true');
  assert.equal(environment.VITE_PROCUREMENT_MIGRATION_PILOT, 'false');
  assert.equal(environment.VITE_QUOTE_PIPELINE_ROLLOUT_MODE, 'server');
  assert.equal(environment.VITE_QUOTE_PIPELINE_SERVER_PILOT_IDS, undefined);
  assert.ok(!Object.keys(environment).some(key => /SERVICE_ROLE|DATABASE|TOKEN|PASSWORD|SECRET/.test(key)));
});
test('removes all inherited VITE variables, including service bypasses and accidentally prefixed secrets', () => {
  const settings = validSettings();
  const environment = isolatedBuildEnvironment({
    PATH: 'preserved', VITE_API_URL: 'https://api.bauplanbuddy.de/api', VITE_USE_API: 'false',
    VITE_QUOTE_SERVICE_URL: 'https://prod-service.dev', VITE_SUPABASE_SERVICE_ROLE_KEY: 'private',
    VITE_STRIPE_PUBLISHABLE_KEY: 'live-payment-key', vite_private: 'private',
  }, settings, 'staging');
  assert.equal(environment.PATH, 'preserved');
  assert.equal(environment.VITE_API_URL, settings.apiUrl);
  assert.equal(environment.VITE_USE_API, 'true');
  for (const key of ['VITE_QUOTE_SERVICE_URL', 'VITE_SUPABASE_SERVICE_ROLE_KEY', 'VITE_STRIPE_PUBLISHABLE_KEY', 'vite_private']) {
    assert.equal(environment[key], undefined);
  }
});
test('separate build directories never empty the desktop dist and never load root .env files', () => {
  for (const target of ['lab', 'staging']) {
    const options = buildOptions(validSettings(), target);
    assert.equal(options.envDir, false);
    assert.equal(options.publicDir, false);
    assert.equal(options.base, '/');
    assert.equal(options.build.sourcemap, false);
    assert.equal(options.build.outDir, path.join(infrastructureDirectory, '.build', target));
    assert.notEqual(options.build.outDir, path.join(workspaceDirectory, 'dist'));
  }
  assert.throws(() => buildOptions(validSettings(), 'production'));
});
test('refuses arbitrary paths and production targets before cleanup', async () => {
  await assert.rejects(assertOwnedBuildPath('../dist'));
  await assert.rejects(assertOwnedBuildPath('production'));
  await assertOwnedBuildPath('lab');
});
test('only hosting HTML loses the desktop CSP and receives a visible test title', () => {
  const original = '<head><title>App</title><meta http-equiv="Content-Security-Policy" content="unsafe"></head><script>ready()</script>';
  const html = prepareHtml(original, 'staging');
  assert.ok(html.includes('Staging'));
  assert.ok(!html.includes('http-equiv="Content-Security-Policy"'));
  assert.ok(original.includes('Content-Security-Policy'));
});
test('CSP allows exact API/auth origins and hashes inline scripts without unsafe script evaluation', () => {
  const body = '\n ready();\n';
  const html = `<script>${body}</script><script src="/assets/app.js"></script>`;
  const headers = securityHeaders(validSettings(), html);
  assert.ok(headers.includes(`'sha256-${createHash('sha256').update(body).digest('base64')}'`));
  assert.ok(headers.includes('https://api.staging-unit.dev https://auth.staging-unit.dev wss://auth.staging-unit.dev'));
  assert.ok(headers.includes("object-src 'none'"));
  assert.ok(headers.includes("frame-ancestors 'none'"));
  const scriptDirective = headers.match(/script-src ([^;]+)/)[1];
  assert.ok(!scriptDirective.includes("'unsafe-inline'"));
  assert.ok(!scriptDirective.includes("'unsafe-eval'"));
  assert.ok(!headers.includes('file:'));
  assert.ok(!headers.includes('connect-src https:'));
  assert.ok(headers.includes('noindex, nofollow, noarchive'));
  assert.ok(headers.includes('Cache-Control: no-store'));
  assert.ok(headers.includes('camera=(self)'));
});
test('both Wrangler targets disable public URLs and bindings; unknown requests do not become index.html', async () => {
  for (const file of ['wrangler.jsonc', 'wrangler.lab.jsonc']) {
    const config = JSON.parse(await readFile(path.join(infrastructureDirectory, file), 'utf8'));
    assert.equal(config.workers_dev, false); assert.equal(config.preview_urls, false);
    assert.deepEqual(config.routes, []);
    assert.equal(config.compatibility_date, '2026-10-04');
    assert.equal(config.assets.not_found_handling, 'none');
    assert.equal(config.assets.html_handling, 'auto-trailing-slash');
    assert.equal(config.observability.enabled, true);
    assert.equal(config.observability.traces.enabled, true);
    for (const binding of ['main', 'd1_databases', 'r2_buckets', 'kv_namespaces', 'services', 'vars', 'account_id', 'env']) {
      assert.equal(config[binding], undefined);
    }
  }
});
test('CSP hashes Windows CRLF and lone CR exactly as the browser HTML parser does', () => {
  const normalized = '\n ready();\n done();\n';
  const windows = '\r\n ready();\r done();\r\n';
  const expected = createHash('sha256').update(normalized).digest('base64');
  const raw = createHash('sha256').update(windows).digest('base64');
  const headers = securityHeaders(validSettings(), `<script>${windows}</script>`);
  assert.ok(headers.includes(`'sha256-${expected}'`));
  assert.ok(!headers.includes(`'sha256-${raw}'`));
});
test('staging service worker has no data cache, request interception or background write queue', async () => {
  const listeners = new Map(); const actions = [];
  const self = {
    addEventListener: (name, handler) => listeners.set(name, handler),
    skipWaiting: async () => { actions.push('skipWaiting'); },
    clients: { claim: async () => { actions.push('claim'); } },
  };
  vm.runInNewContext(await readFile(path.join(infrastructureDirectory, 'staging-sw.js'), 'utf8'), { self });
  assert.deepEqual([...listeners.keys()].sort(), ['activate', 'install', 'message']);
  for (const name of ['install', 'activate']) {
    const pending = []; listeners.get(name)({ waitUntil: promise => pending.push(promise) });
    await Promise.all(pending);
  }
  assert.deepEqual(actions, ['skipWaiting', 'claim']);
});
test('artifact fingerprints detect edits and refuse confidential files', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'bauplan-cf-artifact-test-'));
  const ownedDirectory = await realpath(directory);
  try {
    await writeFile(path.join(directory, 'index.html'), '<html>first</html>');
    const first = await artifactFingerprint(directory);
    assert.equal(first.files, 1);
    assert.deepEqual(await artifactFingerprint(directory), first);
    await writeFile(path.join(directory, 'index.html'), '<html>changed</html>');
    assert.notEqual((await artifactFingerprint(directory)).sha256, first.sha256);
    await writeFile(path.join(directory, '.env'), 'private');
    await assert.rejects(artifactFingerprint(directory), /Nichtöffentliche Datei/);
  } finally {
    assert.equal(await realpath(directory), ownedDirectory);
    assert.ok(path.basename(directory).startsWith('bauplan-cf-artifact-test-'));
    await rm(directory, { recursive: true });
  }
});
test('CLI entry points always dry-run deploy, bind development to loopback, and reject live targets/overrides', () => {
  for (const target of ['lab', 'staging']) {
    const args = wranglerArguments('dry-run', target);
    assert.equal(args[0], 'deploy');
    assert.ok(args.includes('--dry-run'));
    assert.throws(() => wranglerArguments('dry-run', target, ['--route', 'app.bauplanbuddy.de']));
  }
  const args = wranglerArguments('dev', 'lab');
  assert.ok(args.includes('--local'));
  assert.ok(args.includes('127.0.0.1'));
  for (const [command, target] of [['deploy', 'staging'], ['dry-run', 'production'], ['dev', 'staging'], ['secret', 'lab']]) {
    assert.throws(() => wranglerArguments(command, target));
  }
});
