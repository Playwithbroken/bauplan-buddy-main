import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.mjs';

function createEnv(overrides = {}) {
  return {
    GATE_PASSWORD: 'Test-Gate-Password-2026!',
    GATE_COOKIE_SECRET: 'test-cookie-secret-hmac-key',
    ASSETS: {
      fetch: async (request) => new Response(`ASSET:${new URL(request.url).pathname}`, { status: 200 }),
    },
    ...overrides,
  };
}

test('blocks unauthenticated HTML requests with German password gate (401)', async () => {
  const res = await worker.fetch(new Request('https://bauplanbuddy.com/', { headers: { Accept: 'text/html' } }), createEnv());
  assert.equal(res.status, 401);
  const html = await res.text();
  assert.match(html, /Zugangspasswort/);
  assert.equal(res.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
});

test('blocks unauthenticated static asset requests with 401', async () => {
  const res = await worker.fetch(new Request('https://bauplanbuddy.com/assets/index.js'), createEnv());
  assert.equal(res.status, 401);
  assert.equal(await res.text(), 'Unauthorized');
});

test('rejects wrong password and allows correct password with signed cookie', async () => {
  const env = createEnv();

  const wrongForm = new FormData();
  wrongForm.set('password', 'falsch');
  wrongForm.set('next', '/');
  const wrongRes = await worker.fetch(new Request('https://bauplanbuddy.com/__gate/login', { method: 'POST', body: wrongForm }), env);
  assert.equal(wrongRes.status, 401);
  assert.match(await wrongRes.text(), /nicht korrekt/);

  const okForm = new FormData();
  okForm.set('password', 'Test-Gate-Password-2026!');
  okForm.set('next', '/');
  const okRes = await worker.fetch(new Request('https://bauplanbuddy.com/__gate/login', { method: 'POST', body: okForm }), env);
  assert.equal(okRes.status, 303);
  const setCookie = okRes.headers.get('Set-Cookie');
  assert.ok(setCookie && setCookie.startsWith('__Host-bb_gate='));
  const cookieHeader = setCookie.split(';')[0];

  const assetRes = await worker.fetch(
    new Request('https://bauplanbuddy.com/index.html', { headers: { Cookie: cookieHeader } }),
    env,
  );
  assert.equal(assetRes.status, 200);
  assert.equal(await assetRes.text(), 'ASSET:/index.html');
});

test('fails closed with 503 if GATE_PASSWORD secret is missing', async () => {
  const res = await worker.fetch(new Request('https://bauplanbuddy.com/'), createEnv({ GATE_PASSWORD: '' }));
  assert.equal(res.status, 503);
});
