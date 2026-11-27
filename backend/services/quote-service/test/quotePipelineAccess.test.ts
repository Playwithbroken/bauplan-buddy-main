import assert from 'node:assert/strict';
import test from 'node:test';
import type { Response } from 'express';
import {
  hasQuotePipelinePermission,
  normalizePlatformRole,
} from '../src/domain/quotePipelineAccess';
import { requireQuotePipelinePermission } from '../src/middleware/quotePipelineAccess';
import type { OrganizationRequest } from '../src/middleware/organization';

test('platform roles are normalized without accepting unknown roles', () => {
  assert.equal(normalizePlatformRole(' manager '), 'MANAGER');
  assert.equal(normalizePlatformRole('sales'), null);
  assert.equal(normalizePlatformRole(undefined), null);
});

test('admins and managers may update pipeline settings', () => {
  assert.equal(
    hasQuotePipelinePermission('ADMIN', 'SETTINGS_UPDATE'),
    true,
  );
  assert.equal(
    hasQuotePipelinePermission('manager', 'SETTINGS_UPDATE'),
    true,
  );
  assert.equal(
    hasQuotePipelinePermission('USER', 'SETTINGS_UPDATE'),
    false,
  );
  assert.equal(
    hasQuotePipelinePermission('ADMIN', 'PILOT_GOVERNANCE_UPDATE'),
    true,
  );
  assert.equal(
    hasQuotePipelinePermission('manager', 'PILOT_GOVERNANCE_UPDATE'),
    true,
  );
  assert.equal(
    hasQuotePipelinePermission('USER', 'PILOT_GOVERNANCE_UPDATE'),
    false,
  );
  assert.equal(
    hasQuotePipelinePermission('ADMIN', 'PILOT_ROLLOUT_AUTHORIZE'),
    true,
  );
  assert.equal(
    hasQuotePipelinePermission('MANAGER', 'PILOT_ROLLOUT_AUTHORIZE'),
    false,
  );
});

test('regular users may maintain pipeline data while guests stay read-only', () => {
  assert.equal(
    hasQuotePipelinePermission('USER', 'PIPELINE_UPDATE'),
    true,
  );
  assert.equal(
    hasQuotePipelinePermission('GUEST', 'PIPELINE_UPDATE'),
    false,
  );
  assert.equal(
    hasQuotePipelinePermission(undefined, 'PIPELINE_UPDATE'),
    false,
  );
});

test('quote email dispatch separates visibility from binding send authority', () => {
  assert.equal(hasQuotePipelinePermission('ADMIN', 'QUOTE_DISPATCH_SEND'), true);
  assert.equal(hasQuotePipelinePermission('MANAGER', 'QUOTE_DISPATCH_SEND'), true);
  assert.equal(hasQuotePipelinePermission('USER', 'QUOTE_DISPATCH_SEND'), false);
  assert.equal(hasQuotePipelinePermission('USER', 'QUOTE_DISPATCH_READ'), true);
  assert.equal(hasQuotePipelinePermission('GUEST', 'QUOTE_DISPATCH_READ'), false);
});

test('permission middleware blocks denied roles and calls next for allowed roles', () => {
  const run = (
    role: string | undefined,
    permission: 'PIPELINE_UPDATE' | 'SETTINGS_UPDATE',
  ) => {
    const request = {
      header: (name: string) =>
        name.toLowerCase() === 'x-role' ? role : undefined,
    } as OrganizationRequest;
    let statusCode = 200;
    let payload: unknown;
    let nextCalled = false;
    const response = {
      status: (code: number) => {
        statusCode = code;
        return response;
      },
      json: (value: unknown) => {
        payload = value;
        return response;
      },
    } as unknown as Response;

    requireQuotePipelinePermission(permission)(
      request,
      response,
      () => {
        nextCalled = true;
      },
    );
    return { statusCode, payload, nextCalled };
  };

  assert.deepEqual(run('USER', 'SETTINGS_UPDATE'), {
    statusCode: 403,
    payload: { error: 'Insufficient quote pipeline permission' },
    nextCalled: false,
  });
  assert.deepEqual(run('MANAGER', 'SETTINGS_UPDATE'), {
    statusCode: 200,
    payload: undefined,
    nextCalled: true,
  });
  assert.deepEqual(run('GUEST', 'PIPELINE_UPDATE'), {
    statusCode: 403,
    payload: { error: 'Insufficient quote pipeline permission' },
    nextCalled: false,
  });
});
