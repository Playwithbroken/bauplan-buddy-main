const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
let stage = 'local-status';

// Intentionally do not load .env: hosted credentials must never enter this test.
async function main() {
  const cwd = path.resolve(__dirname, '..');
  const command = 'npx --yes supabase@2.117.0 status --workdir backend/local-auth -o json';
  const output = process.platform === 'win32'
    ? execFileSync('cmd.exe', ['/d', '/s', '/c', command], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    : execFileSync('npx', ['--yes', 'supabase@2.117.0', 'status', '--workdir', 'backend/local-auth', '-o', 'json'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const config = JSON.parse(output);
  const base = new URL(config.API_URL);
  assert.equal(base.hostname, '127.0.0.1', 'Only isolated loopback auth is allowed');
  assert.equal(base.port, '46321', 'Unexpected local auth project');
  assert(config.ANON_KEY && config.SERVICE_ROLE_KEY, 'Local CLI keys missing');
  const created = [];
  const request = async (route, key, token, body, method = 'POST') => {
    const response = await fetch(new URL(`/auth/v1${route}`, base), {
      method, headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
    });
    const data = await response.json().catch(() => ({}));
    return { status: response.status, data };
  };
  try {
    const suffix = randomUUID();
    const password = `Local-Test-${randomUUID()}!`;
    const email = `auth-${suffix}@example.test`;
    stage = 'create-confirmed-user';
    const result = await request('/admin/users', config.SERVICE_ROLE_KEY, config.SERVICE_ROLE_KEY, {
      email, password, email_confirm: true,
      app_metadata: { organization_id: `test-${suffix}`, role: 'MANAGER' },
    });
    assert.equal(result.status, 200, 'Local synthetic user creation failed');
    created.push(result.data.id);
    stage = 'password-login';
    const login = await request('/token?grant_type=password', config.ANON_KEY, config.ANON_KEY, { email, password });
    assert.equal(login.status, 200, 'Real local password login failed');
    assert(login.data.access_token && login.data.refresh_token);
    stage = 'verify-token-and-claims';
    const verified = await request('/user', config.ANON_KEY, login.data.access_token, undefined, 'GET');
    assert.equal(verified.status, 200);
    assert.equal(verified.data.id, result.data.id);
    assert.equal(verified.data.app_metadata.role, 'MANAGER');
    assert.equal(verified.data.app_metadata.organization_id, `test-${suffix}`);
    assert(verified.data.email_confirmed_at);
    stage = 'reject-wrong-password';
    const wrong = await request('/token?grant_type=password', config.ANON_KEY, config.ANON_KEY, { email, password: 'Definitely-wrong-password!' });
    assert.equal(wrong.status, 400, 'Wrong password must be rejected');
    stage = 'reject-invalid-token';
    const invalid = await request('/user', config.ANON_KEY, 'invalid-test-token', undefined, 'GET');
    assert([401, 403].includes(invalid.status), 'Invalid token must be rejected by Kong or Auth');
    stage = 'refresh-token';
    const refreshed = await request('/token?grant_type=refresh_token', config.ANON_KEY, config.ANON_KEY, { refresh_token: login.data.refresh_token });
    assert.equal(refreshed.status, 200);
    assert.equal(refreshed.data.user.id, result.data.id);
    stage = 'reject-unconfirmed-email';
    const pendingEmail = `pending-${suffix}@example.test`;
    const pending = await request('/admin/users', config.SERVICE_ROLE_KEY, config.SERVICE_ROLE_KEY, { email: pendingEmail, password, email_confirm: false });
    assert.equal(pending.status, 200);
    created.push(pending.data.id);
    const blocked = await request('/token?grant_type=password', config.ANON_KEY, config.ANON_KEY, { email: pendingEmail, password });
    assert.equal(blocked.status, 400);
    assert.equal(blocked.data.error_code, 'email_not_confirmed');
    console.log('PASS: real local password login, trusted claims, token verification/refresh, invalid credentials and unconfirmed email rejection.');
  } finally {
    for (const id of created) {
      assert.equal(typeof id, 'string');
      const removed = await request(`/admin/users/${encodeURIComponent(id)}`, config.SERVICE_ROLE_KEY, config.SERVICE_ROLE_KEY, undefined, 'DELETE');
      assert.equal(removed.status, 200, 'Synthetic test user cleanup failed');
    }
    console.log(`Removed ${created.length} synthetic users created by this test; no existing users touched.`);
  }
}
main().catch(error => {
  const statuses = Number.isInteger(error.actual) && Number.isInteger(error.expected)
    ? ` (actual ${error.actual}, expected ${error.expected})` : '';
  console.error(`Local auth smoke test failed at ${stage}${statuses}. No tokens or provider responses are printed.`);
  process.exitCode = 1;
});
