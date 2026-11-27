import assert from 'node:assert/strict';
import test from 'node:test';
import type { Server } from 'node:http';
import express from 'express';
import { createServiceProxy, serviceProxyRoutes } from '../src/serviceProxy';

const listen = (app: ReturnType<typeof express>) => new Promise<Server>(resolve => {
  const server = app.listen(0, '127.0.0.1', () => resolve(server));
});
const origin = (server: Server) => {
  const address = server.address();
  assert(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}`;
};
const close = async (server: Server) => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
};

test('all production service proxy routes preserve JSON and verified context', async t => {
  const receiver = express();
  receiver.use(express.raw({ type: '*/*' }));
  receiver.use((req, res) => res.json({ path: req.originalUrl, method: req.method, headers: req.headers,
    body: Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '' }));
  const upstream = await listen(receiver);
  t.after(() => close(upstream));
  const app = express();
  app.use(express.json());
  // Deliberately synthetic identity: these tests do not claim provider authentication.
  app.use((req, _res, next) => {
    req.user = { id: 'verified-user', email: 'test@example.test', tenantId: 'verified-tenant',
      role: 'USER', emailVerified: true };
    next();
  });
  for (const route of serviceProxyRoutes) {
    app.use(route.publicPath, createServiceProxy(origin(upstream), route.publicPath, route.upstreamPath));
  }
  const gateway = await listen(app);
  t.after(() => close(gateway));
  for (const route of serviceProxyRoutes) {
    for (const method of ['POST', 'PATCH', 'GET']) {
      await t.test(`${route.service}: ${method} preserves body, path and query`, async () => {
        const suffix = method === 'POST' ? '?preview=true' : '/record-1?revision=7';
        const payload = { title: 'Prüfung – Straße', revision: 7, lines: [{ quantity: 2, netAmount: 99 }] };
        const response = await fetch(`${origin(gateway)}${route.publicPath}${suffix}`, {
          method, headers: { 'content-type': 'application/json', 'x-role': 'ADMIN',
            'x-user-id': 'spoofed', 'x-tenant-id': 'another-company', 'x-plan': 'spoofed',
            'x-user-email': 'spoofed@example.test' },
          body: method === 'GET' ? undefined : JSON.stringify(payload, null, 2),
          signal: AbortSignal.timeout(3000),
        });
        assert.equal(response.status, 200);
        const result = await response.json() as { path: string; method: string; body: string; headers: Record<string, string> };
        assert.equal(result.path, route.upstreamPath + suffix);
        assert.equal(result.method, method);
        if (method === 'GET') assert.equal(result.body, '');
        else {
          assert.deepEqual(JSON.parse(result.body), payload);
          assert.equal(Number(result.headers['content-length']), Buffer.byteLength(result.body));
        }
        assert.equal(result.headers['x-role'], 'USER');
        assert.equal(result.headers['x-user-id'], 'verified-user');
        assert.equal(result.headers['x-tenant-id'], 'verified-tenant');
        assert.equal(result.headers['x-user-email'], 'test@example.test');
        assert.equal(result.headers['x-plan'], undefined);
      });
    }
  }
});

test('quote archive requests above the ordinary JSON limit reach the quote service intact', async t => {
  const contentType = 'application/vnd.bauplan.quote-with-tender+json';
  const receiver = express();
  receiver.use(express.raw({ type: contentType, limit: '4mb' }));
  receiver.post('/quotes', (req, res) => res.json({ bytes: req.body.length, lastByte: req.body.at(-1), type: req.header('Content-Type') }));
  const upstream = await listen(receiver);
  t.after(() => close(upstream));
  const gateway = express();
  gateway.use(express.json({ limit: '2mb' }));
  gateway.use('/api/quotes', createServiceProxy(origin(upstream), '/api/quotes', '/quotes'));
  const server = await listen(gateway);
  t.after(() => close(server));
  const body = JSON.stringify({ fixture: 'a'.repeat(2_150_000) });
  const response = await fetch(`${origin(server)}/api/quotes`, { method: 'POST', headers: { 'content-type': contentType }, body, signal: AbortSignal.timeout(8000) });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { bytes: Buffer.byteLength(body), lastByte: 125, type: contentType });
});
