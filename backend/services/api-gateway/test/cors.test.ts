import assert from 'node:assert/strict';
import test from 'node:test';
import { allowedGatewayOrigins, gatewayCorsOrigin } from '../src/cors';

test('gateway permits web development and packaged desktop origins by default', () => {
  assert.deepEqual(allowedGatewayOrigins({}), [
    'http://localhost:5173',
    'http://127.0.0.1:43877',
  ]);
});

test('gateway uses an explicit comma-separated origin allowlist', () => {
  const origin = gatewayCorsOrigin({ CORS_ORIGINS: 'https://app.example.de, http://127.0.0.1:43877/' });
  origin('https://app.example.de', (error, allow) => {
    assert.equal(error, null);
    assert.equal(allow, true);
  });
  origin('https://attacker.example', (error, allow) => {
    assert.match(error?.message || '', /not allowed/);
    assert.equal(allow, undefined);
  });
});
