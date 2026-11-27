// Builds a local-lab artifact. Never read app/hosted credentials or print keys.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const args = ['--yes', 'supabase@2.117.0', 'status', '--workdir', 'local-auth', '-o', 'json'];
try {
  const result = process.platform === 'win32'
    ? execFileSync('cmd.exe', ['/d', '/s', '/c', `npx ${args.join(' ')}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    : execFileSync('npx', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const config = JSON.parse(result);
  assert.equal(new URL(config.API_URL).origin, 'http://127.0.0.1:46321');
  assert(config.ANON_KEY);
  const inheritedEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('VITE_')));
  const env = { ...inheritedEnv, VITE_AUTH_MODE: 'supabase', VITE_USE_API: 'true', VITE_API_URL: '/api',
    VITE_SUPABASE_URL: 'http://127.0.0.1:43877/auth-provider', VITE_SUPABASE_ANON_KEY: config.ANON_KEY,
    VITE_PROCUREMENT_MIGRATION_PILOT: 'true', VITE_PROCUREMENT_SERVER_REQUIRED: 'true' };
  assert(!(process.argv.includes('--installer') && process.argv.includes('--isolated')), 'Use separate installer and unpacked builds');
  const script = process.argv.includes('--installer') ? 'build:desktop:win:local-auth-installer'
    : process.argv.includes('--isolated') ? 'build:desktop:win:local-auth' : 'build:desktop:win:unpacked';
  execFileSync('cmd.exe', ['/d', '/s', '/c', `npm run ${script}`], { cwd: resolve('..'), env, stdio: 'inherit', timeout: 900000 });
  console.log('Local-lab Desktop test artifact built; not a production release configuration.');
} catch { console.error('Local Desktop fixture build failed; credentials suppressed.'); process.exitCode = 1; }
