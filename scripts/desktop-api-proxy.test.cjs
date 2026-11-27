const { test } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const { createDesktopApiProxy, resolveApiOrigin } = require("../electron/api-proxy.cjs");
const { createRendererContentSecurityPolicy } = require('../electron/security.cjs');

const listen = server => new Promise(resolve => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${server.address().port}`)));
const close = server => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); });

test('only the bundled OCR worker may compile WebAssembly under the desktop policy', () => {
  const nonce = 'synthetic-nonce-for-testing';
  const scriptsFor = path => createRendererContentSecurityPolicy(nonce, path).split('; ').find(directive => directive.startsWith('script-src ')).split(' ');
  assert(scriptsFor('/ocr/worker.min.js').includes("'wasm-unsafe-eval'"));
  assert(!scriptsFor('/ocr/worker.min.js').includes("'unsafe-eval'"));
  for (const resource of ['/', '/assets/index.js', '/ocr/other.js']) {
    assert(!scriptsFor(resource).includes("'wasm-unsafe-eval'"));
  }
});

test("configured target accepts HTTPS and loopback, rejects unsafe targets", () => {
  assert.equal(resolveApiOrigin(undefined), null);
  assert.equal(resolveApiOrigin("https://api.example.test"), "https://api.example.test");
  assert.equal(resolveApiOrigin("http://127.0.0.1:1234"), "http://127.0.0.1:1234");
  for (const url of ["http://api.example.test", "https://user:secret@api.example.test", "https://api.example.test/path", "https://api.example.test?token=x", "file:///tmp/test"]) {
    assert.throws(() => resolveApiOrigin(url));
  }
});

test("actual HTTP forwarding preserves body/token and strips forged membership and cookies", async () => {
  let captured;
  const upstream = http.createServer((req, res) => {
    let body = ""; req.on("data", chunk => body += chunk); req.on("end", () => {
      captured = { headers: req.headers, path: req.url, body };
      res.setHeader("Content-Type", "application/json"); res.setHeader("Set-Cookie", "unsafe=1");
      res.end('{"ok":true}');
    });
  });
  const target = await listen(upstream);
  const proxy = createDesktopApiProxy(target);
  let origin;
  const renderer = http.createServer((req, res) => proxy(req, res, origin)); origin = await listen(renderer);
  try {
    const result = await fetch(`${origin}/api/procurement/test?limit=2`, { method: "POST", headers: {
      Origin: origin, Authorization: "Bearer synthetic", "Content-Type": "application/json", "x-role": "ADMIN", "x-tenant-id": "forged", Cookie: "secret=1",
    }, body: '{"quantity":2.5}' });
    assert.equal(result.status, 200); assert.deepEqual(await result.json(), { ok: true });
    assert.equal(captured.body, '{"quantity":2.5}'); assert.equal(captured.path, "/api/procurement/test?limit=2");
    assert.equal(captured.headers.authorization, "Bearer synthetic");
    assert.equal(captured.headers["content-length"], String(Buffer.byteLength(captured.body)));
    assert.equal(captured.headers["transfer-encoding"], undefined);
    assert.equal(captured.headers["x-role"], undefined); assert.equal(captured.headers["x-tenant-id"], undefined);
    assert.equal(captured.headers.cookie, undefined); assert.equal(result.headers.get("set-cookie"), null);
  } finally { await close(renderer); await close(upstream); }
});

test("document uploads preserve encoded filename, MIME type and exact binary bytes", async () => {
  const bytes = Buffer.from([137, 80, 78, 71, 0, 255, 13, 10]);
  let captured;
  const upstream = http.createServer((req, res) => {
    const chunks = []; req.on("data", chunk => chunks.push(chunk)); req.on("end", () => {
      captured = { headers: req.headers, body: Buffer.concat(chunks) };
      res.writeHead(201); res.end('{}');
    });
  });
  const target = await listen(upstream);
  const proxy = createDesktopApiProxy(target);
  let origin; const renderer = http.createServer((req, res) => proxy(req, res, origin)); origin = await listen(renderer);
  try {
    const filename = encodeURIComponent('Lieferschein Müller.png');
    const result = await fetch(`${origin}/api/procurement/document-inbox`, { method: 'POST', headers: {
      'Content-Type': 'image/png', 'X-File-Name': filename,
    }, body: bytes });
    assert.equal(result.status, 201);
    assert.deepEqual(captured.body, bytes);
    assert.equal(captured.headers['x-file-name'], filename);
    assert.equal(captured.headers['content-type'], 'image/png');
    assert.equal(captured.headers['content-length'], String(bytes.length));
  } finally { await close(renderer); await close(upstream); }
});

test("rejects cross-origin, disallowed methods, oversize body and redirects", async () => {
  let calls = 0;
  const upstream = http.createServer((req, res) => { calls++; res.writeHead(302, { Location: "https://external.example.test" }); res.end(); });
  const target = await listen(upstream);
  const proxy = createDesktopApiProxy(target, { maximumBytes: 4 });
  let origin; const renderer = http.createServer((req, res) => proxy(req, res, origin)); origin = await listen(renderer);
  try {
    assert.equal((await fetch(`${origin}/api/test`, { method: "POST", headers: { Origin: "https://external.example.test" } })).status, 403);
    assert.equal((await fetch(`${origin}/api/test`, { method: "OPTIONS" })).status, 405);
    assert.equal((await fetch(`${origin}/api/test`, { method: "POST", body: "12345" })).status, 413);
    assert.equal(calls, 0);
    assert.equal((await fetch(`${origin}/api/test`)).status, 502); assert.equal(calls, 1);
  } finally { await close(renderer); await close(upstream); }
});

test("missing configuration and stalled upstream fail closed", async () => {
  let origin; let proxy = createDesktopApiProxy(undefined);
  const renderer = http.createServer((req, res) => proxy(req, res, origin)); origin = await listen(renderer);
  const upstream = http.createServer(() => {}); const target = await listen(upstream);
  try {
    assert.equal((await fetch(`${origin}/api/auth/session`)).status, 503);
    proxy = createDesktopApiProxy(target, { timeoutMs: 20 });
    assert.equal((await fetch(`${origin}/api/auth/session`)).status, 504);
  } finally { await close(renderer); await close(upstream); }
});

test("auth provider strips only its fixed prefix and forwards the public API key", async () => {
  let captured;
  const upstream = http.createServer((req, res) => { captured = { path: req.url, key: req.headers.apikey }; req.resume(); res.end('{}'); });
  const target = await listen(upstream);
  const proxy = createDesktopApiProxy(target, { routePrefix: '/auth-provider/', stripPrefix: true, allowApiKey: true });
  let origin; const renderer = http.createServer((req, res) => proxy(req, res, origin)); origin = await listen(renderer);
  try {
    assert.equal((await fetch(`${origin}/auth-provider/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: 'synthetic-public-key' }, body: '{}' })).status, 200);
    assert.deepEqual(captured, { path: '/auth/v1/token?grant_type=password', key: 'synthetic-public-key' });
    assert.equal((await fetch(`${origin}/api/auth/session`)).status, 400);
    assert.equal((await fetch(`${origin}/auth-provider//external.example.test/auth/v1/token`)).status, 400);
  } finally { await close(renderer); await close(upstream); }
});
