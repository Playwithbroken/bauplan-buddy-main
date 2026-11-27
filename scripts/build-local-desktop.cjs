// Dedicated local-auth acceptance artifact; never modifies dist/ or release/win-unpacked.
const assert = require('node:assert/strict');
const path = require('node:path');
let stage = 'local-build-guards';

const localEnvironment = {
  VITE_AUTH_MODE: 'supabase',
  VITE_USE_API: 'true',
  VITE_API_URL: '/api',
  VITE_SUPABASE_URL: 'http://127.0.0.1:43877/auth-provider',
  VITE_PROCUREMENT_MIGRATION_PILOT: 'true',
  VITE_PROCUREMENT_SERVER_REQUIRED: 'true',
};

function validateLocalEnvironment(env) {
  assert.equal(env.BAUPLAN_BUILD_LOCK_HELD, '1', 'Use the exclusive npm build command');
  for (const [key, value] of Object.entries(localEnvironment)) {
    assert.equal(env[key], value, `Invalid local acceptance setting: ${key}`);
  }
  const payload = JSON.parse(Buffer.from(String(env.VITE_SUPABASE_ANON_KEY).split('.')[1] || '', 'base64url').toString());
  assert.equal(payload.role, 'anon', 'Only the local public auth key may enter the renderer');
  const allowed = new Set([...Object.keys(localEnvironment), 'VITE_SUPABASE_ANON_KEY']);
  assert(Object.keys(env).every(key => !key.startsWith('VITE_') || allowed.has(key)), 'Unexpected renderer environment setting');
}

function rendererConfig(root) {
  return {
    root,
    envFile: false,
    build: { outDir: path.join(root, 'tmp/local-auth-desktop/dist') },
  };
}

function packagingConfig(root, base) {
  return {
    ...base,
    extends: null,
    directories: { ...base.directories, output: path.join(root, 'release/local-auth-desktop') },
    files: [
      { from: 'tmp/local-auth-desktop/dist', to: 'dist', filter: ['**/*'] },
      'electron/**',
      'package.json',
    ],
    publish: null,
    win: { ...base.win, signExecutable: false },
  };
}

async function main() {
  validateLocalEnvironment(process.env);
  const root = path.resolve(__dirname, '..');
  stage = 'local-toolchain-load';
  const { build: buildRenderer } = await import('vite');
  const { build: packageDesktop, Platform, Arch } = require('electron-builder');
  stage = 'isolated-renderer-build';
  await buildRenderer(rendererConfig(root));
  stage = 'isolated-windows-packaging';
  await packageDesktop({
    projectDir: root,
    targets: Platform.WINDOWS.createTarget('dir', Arch.x64),
    // A config file replaces package.json's build config; inline full configs merge
    // arrays and would copy extraResources twice, racing on the same Windows files.
    config: path.join(__dirname, 'electron-builder-local-auth.cjs'),
    publish: 'never',
  });
  console.log('LOCAL TEST ONLY: release/local-auth-desktop; no installer or publication created.');
}

module.exports = { validateLocalEnvironment, rendererConfig, packagingConfig, localEnvironment };
if (require.main === module) {
  main().catch(error => {
    const code = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? ` (${error.code})` : '';
    console.error(`Isolated local Desktop build failed at ${stage}${code}; credentials suppressed.`);
    if (typeof error.syscall === 'string' && /^[a-z]+$/.test(error.syscall)) console.error(`Build file operation: ${error.syscall}`);
    if (typeof error.path === 'string' && path.resolve(error.path).startsWith(path.resolve(__dirname, '../release/local-auth-desktop') + path.sep)) {
      console.error(`Build file: ${path.basename(error.path)}`);
    }
    const frames = String(error.stack).split('\n').slice(1, 5)
      .map(line => line.match(/node_modules[\\/][^()\r\n]+:\d+:\d+/)?.[0]).filter(Boolean);
    for (const frame of frames) console.error(`Build failure frame: ${frame}`);
    if (error instanceof TypeError && /^Cannot read properties of (?:undefined|null) \(reading '[a-zA-Z]+'\)$/.test(error.message)) {
      console.error(error.message);
    }
    // Builder cleanup can reset exitCode after a rejected API build: never report success.
    process.exit(1);
  });
}
