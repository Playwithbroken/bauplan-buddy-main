import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNextQuoteNumber,
  buildNextProjectNumber,
  createWithQuoteNumberRetry,
  isConversionJobOwnedByTenant,
  isProjectQuoteCollision,
  isQuoteNumberCollision,
  normalizeTenantId,
  resolveQuotePatchStatus,
  isTerminalConversionJobExpired,
} from '../src/domain/quoteSafety';

test('PATCH without status preserves the current quote status', () => {
  assert.deepEqual(resolveQuotePatchStatus(undefined, 'SENT'), {
    ok: true,
    status: 'SENT',
  });
  assert.deepEqual(resolveQuotePatchStatus(undefined, 'CONVERTED'), {
    ok: true,
    status: 'CONVERTED',
  });
});

test('PATCH accepts known statuses and rejects unknown values', () => {
  assert.deepEqual(resolveQuotePatchStatus('accepted', 'DRAFT'), {
    ok: true,
    status: 'APPROVED',
  });
  assert.deepEqual(resolveQuotePatchStatus('invalid', 'SENT'), { ok: false });
  assert.deepEqual(resolveQuotePatchStatus(null, 'SENT'), { ok: false });
});

test('quote numbering uses the highest yearly sequence instead of count', () => {
  assert.equal(
    buildNextQuoteNumber(
      ['ANG-2026-0001', 'ANG-2026-0042', 'ANG-2025-9999', 'invalid'],
      2026,
    ),
    'ANG-2026-0043',
  );
});

test('project numbering uses the highest yearly sequence instead of count', () => {
  assert.equal(
    buildNextProjectNumber(
      ['PRJ-2026-0002', 'PRJ-2026-0011', 'PRJ-2025-9999'],
      2026,
    ),
    'PRJ-2026-0012',
  );
});

test('only quote number uniqueness conflicts are retried', () => {
  assert.equal(
    isQuoteNumberCollision({
      code: 'P2002',
      meta: { target: ['organizationId', 'number'] },
    }),
    true,
  );
  assert.equal(
    isQuoteNumberCollision({ code: 'P2002', meta: { target: ['number'] } }),
    false,
  );
  assert.equal(
    isQuoteNumberCollision({ code: 'P2002', meta: { target: ['customerId'] } }),
    false,
  );
  assert.equal(isQuoteNumberCollision({ code: 'P2025' }), false);
});

test('project conversion recognizes only its composite tenant constraint', () => {
  assert.equal(
    isProjectQuoteCollision({
      code: 'P2002',
      meta: { target: ['organizationId', 'quoteId'] },
    }),
    true,
  );
  assert.equal(
    isProjectQuoteCollision({
      code: 'P2002',
      meta: { target: ['number'] },
    }),
    false,
  );
});

test('quote creation retries a number collision and returns the successful result', async () => {
  let attempts = 0;
  const result = await createWithQuoteNumberRetry(async () => {
    attempts += 1;
    if (attempts < 3) {
      throw {
        code: 'P2002',
        meta: { target: ['organizationId', 'number'] },
      };
    }
    return 'created';
  });

  assert.equal(result, 'created');
  assert.equal(attempts, 3);
});

test('quote creation does not retry unrelated database errors', async () => {
  let attempts = 0;
  await assert.rejects(
    createWithQuoteNumberRetry(async () => {
      attempts += 1;
      throw { code: 'P2025' };
    }),
  );
  assert.equal(attempts, 1);
});

test('tenant identifiers are normalized and validated', () => {
  assert.equal(normalizeTenantId(' tenant-123 '), 'tenant-123');
  assert.equal(normalizeTenantId('tenant/../../other'), null);
  assert.equal(normalizeTenantId(''), null);
  assert.equal(normalizeTenantId(undefined), null);
});

test('only old terminal conversion jobs expire', () => {
  const now = Date.parse('2026-07-24T12:00:00.000Z');
  const retention = 60_000;

  assert.equal(
    isTerminalConversionJobExpired(
      'completed',
      '2026-07-24T11:58:00.000Z',
      now,
      retention,
    ),
    true,
  );
  assert.equal(
    isTerminalConversionJobExpired(
      'running',
      '2026-07-24T11:58:00.000Z',
      now,
      retention,
    ),
    false,
  );
  assert.equal(
    isTerminalConversionJobExpired(
      'failed',
      '2026-07-24T11:59:30.000Z',
      now,
      retention,
    ),
    false,
  );
});

test('conversion jobs are visible only to their tenant', () => {
  assert.equal(isConversionJobOwnedByTenant('tenant-a', 'tenant-a'), true);
  assert.equal(isConversionJobOwnedByTenant('tenant-a', 'tenant-b'), false);
  assert.equal(isConversionJobOwnedByTenant('tenant-a', undefined), false);
});
