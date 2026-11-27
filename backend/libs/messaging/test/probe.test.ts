import assert from 'node:assert/strict';
import test from 'node:test';
import { probeRabbitMq } from '../src';

test('RabbitMQ probe closes a successful test connection', async () => {
  let closed = false;
  let receivedTimeout: number | undefined;
  const ready = await probeRabbitMq('amqps://secret@mq.example.test', 1_250, async (_url, options) => {
    receivedTimeout = options?.timeout;
    return { close: async () => { closed = true; } };
  });

  assert.equal(ready, true);
  assert.equal(receivedTimeout, 1_250);
  assert.equal(closed, true);
});

test('RabbitMQ probe converts connection failures into a safe unavailable result', async () => {
  const ready = await probeRabbitMq('amqps://secret@mq.example.test', 100, async () => {
    throw new Error('connection refused');
  });
  assert.equal(ready, false);
});
