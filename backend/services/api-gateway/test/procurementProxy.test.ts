import assert from 'node:assert/strict';
import test from 'node:test';
import type { Server } from 'node:http';
import express from 'express';
import { createProcurementProxy } from '../src/procurementProxy';

const listen = (app: ReturnType<typeof express>) => new Promise<Server>(resolve => {
  const server = app.listen(0, '127.0.0.1', () => resolve(server));
});
const url = (server: Server) => {
  const address = server.address();
  assert(address && typeof address !== 'string');
  return `http://127.0.0.1:${address.port}`;
};
const close = async (server: Server) => {
  server.closeAllConnections();
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
};

test('procurement proxy preserves parsed JSON, raw uploads and trusted identity over HTTP', async t => {
  const upstream = express();
  upstream.use(express.raw({ type: '*/*' }));
  upstream.use((req, res) => res.json({ path: req.url, method: req.method, headers: req.headers,
    body: Buffer.isBuffer(req.body) ? req.body.toString('base64') : '' }));
  const target = await listen(upstream);
  t.after(() => close(target));
  const gateway = express();
  gateway.use(express.json());
  // This fixture supplies a verified identity; provider authentication is NOT tested here.
  gateway.use((req, _res, next) => {
    req.user = { id: 'verified-user', tenantId: 'verified-org', role: 'MANAGER',
      email: 'verified@example.test', emailVerified: true };
    next();
  });
  gateway.use('/api/procurement', createProcurementProxy(url(target)));
  const server = await listen(gateway);
  t.after(() => close(server));
  const send = async (path: string, body: string | Buffer, type: string) => {
    const response = await fetch(`${url(server)}/api/procurement${path}`, {
      method: 'POST', headers: { 'content-type': type, 'x-file-name': 'rechnung.xml',
        'x-user-id': 'spoofed-user', 'x-tenant-id': 'other-org', 'x-role': 'ADMIN',
        'x-user-email': 'spoofed@example.test', 'x-plan': 'spoofed-plan' },
      body, signal: AbortSignal.timeout(3000),
    });
    assert.equal(response.status, 200);
    return response.json() as Promise<{ path: string; method: string; headers: Record<string, string>; body: string }>;
  };
  await t.test('conversion JSON reaches the original route with the exact reviewed values', async () => {
    const input = { expectedOrderVersions: [{ orderId: 'order-1', version: 7 }],
      confirmation: 'CREATE_SUPPLIER_INVOICE_FROM_INBOX', taxEvidence: 'Prüfung – bestätigt' };
    const result = await send('/document-inbox/doc-1/convert-to-supplier-invoice', JSON.stringify(input, null, 2), 'application/json');
    assert.equal(result.path, '/procurement/document-inbox/doc-1/convert-to-supplier-invoice');
    assert.equal(result.method, 'POST');
    const body = Buffer.from(result.body, 'base64');
    assert.deepEqual(JSON.parse(body.toString()), input);
    assert.equal(Number(result.headers['content-length']), body.length);
    assert.equal(result.headers['x-user-id'], 'verified-user');
    assert.equal(result.headers['x-tenant-id'], 'verified-org');
    assert.equal(result.headers['x-role'], 'MANAGER');
    assert.equal(result.headers['x-user-email'], 'verified@example.test');
    assert.equal(result.headers['x-plan'], undefined);
  });
  for (const [type, body] of [
    ['application/xml', Buffer.from('<?xml version="1.0"?><Invoice>Prüfung</Invoice>')],
    ['application/pdf', Buffer.from([37, 80, 68, 70, 45, 0, 255, 13, 10])],
  ] as const) {
    await t.test(`${type} upload remains byte-identical`, async () => {
      const result = await send('/document-inbox', body, type);
      assert.equal(result.path, '/procurement/document-inbox');
      assert.equal(result.headers['content-type'], type);
      assert.equal(result.headers['x-file-name'], 'rechnung.xml');
      assert.deepEqual(Buffer.from(result.body, 'base64'), body);
    });
  }
});
