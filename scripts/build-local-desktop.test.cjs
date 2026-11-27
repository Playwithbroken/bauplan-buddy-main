const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createRequire } = require('node:module');
const { validateLocalEnvironment, rendererConfig, packagingConfig, localEnvironment } = require('./build-local-desktop.cjs');
const key = role => `header.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.signature`;
const env = () => ({ ...localEnvironment, BAUPLAN_BUILD_LOCK_HELD: '1', VITE_SUPABASE_ANON_KEY: key('anon') });

test('accepts only the locked local public-auth renderer configuration', () => {
  assert.doesNotThrow(() => validateLocalEnvironment(env()));
});
test('rejects hosted auth, privileged keys, inherited renderer settings and missing lock', () => {
  for (const changes of [
    { VITE_SUPABASE_URL: 'https://hosted.example.test' },
    { VITE_API_URL: 'https://hosted.example.test/api' },
    { VITE_SUPABASE_ANON_KEY: key('service_role') },
    { VITE_SUPABASE_ANON_KEY: 'invalid' },
    { VITE_STRIPE_PUBLISHABLE_KEY: 'test-inherited-setting' },
    { BAUPLAN_BUILD_LOCK_HELD: undefined },
  ]) assert.throws(() => validateLocalEnvironment({ ...env(), ...changes }));
});
test('builds outside normal dist with dotenv disabled and packaging mapped to dist', () => {
  const root = path.resolve(__dirname, '..');
  const base = require('../package.json').build;
  const before = structuredClone(base);
  assert.equal(rendererConfig(root).envFile, false);
  assert.equal(rendererConfig(root).build.outDir, path.join(root, 'tmp/local-auth-desktop/dist'));
  const config = packagingConfig(root, base);
  assert.equal(config.directories.output, path.join(root, 'release/local-auth-desktop'));
  assert.equal(config.publish, null);
  assert.deepEqual(config.files[0], { from: 'tmp/local-auth-desktop/dist', to: 'dist', filter: ['**/*'] });
  assert.deepEqual(config.win, { ...base.win, signExecutable: false });
  assert.deepEqual(config.extraMetadata, base.extraMetadata);
  assert.deepEqual(base, before);
});
test('failed build guard returns nonzero, never a successful artifact message', () => {
  const result = spawnSync(process.execPath, [path.join(__dirname, 'build-local-desktop.cjs')], {
    env: { ...process.env, BAUPLAN_BUILD_LOCK_HELD: '' }, encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /failed at local-build-guards/);
  assert.doesNotMatch(result.stdout, /LOCAL TEST ONLY/);
});
test('effective config copies the validator once, maps only the fresh renderer and never publishes', async () => {
  const root = path.resolve(__dirname, '..');
  const builderRequire = createRequire(require.resolve('electron-builder'));
  const { getConfig } = builderRequire('app-builder-lib/out/util/config/config');
  const config = await getConfig(root, path.join(__dirname, 'electron-builder-local-auth.cjs'), null);
  assert.equal(config.win.extraResources.length, 1);
  assert.deepEqual(config.win.extraResources, require('../package.json').build.win.extraResources);
  assert.deepEqual(config.files, [
    { from: 'tmp/local-auth-desktop/dist', to: 'dist', filter: ['**/*'] },
    { filter: ['electron/**', 'package.json'] },
  ]);
  assert.equal(config.publish, null);
  assert.equal(config.directories.output, path.join(root, 'release/local-auth-desktop'));
});
