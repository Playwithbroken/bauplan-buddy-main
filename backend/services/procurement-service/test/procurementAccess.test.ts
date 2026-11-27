import assert from 'node:assert/strict';
import test from 'node:test';
import { hasProcurementPermission, normalizePlatformRole } from '../src/domain/procurementAccess';
import { procurementContext, requireProcurementPermission } from '../src/middleware/context';
import type { ProcurementRequest } from '../src/middleware/context';
import type { Response } from 'express';

test('roles are normalized fail-closed', () => {
  assert.equal(normalizePlatformRole(' manager '), 'MANAGER');
  assert.equal(normalizePlatformRole('accounting'), null);
  assert.equal(hasProcurementPermission(undefined, 'INVOICE_CREATE'), false);
});

test('payment and price overrides stay admin-only', () => {
  assert.equal(hasProcurementPermission('ADMIN', 'INVOICE_PAY'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'INVOICE_PAY'), false);
  assert.equal(hasProcurementPermission('MANAGER', 'INVOICE_APPROVE'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'ORDER_REJECT'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'ORDER_CANCEL'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'ORDER_RESCHEDULE'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'ORDER_AMEND'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'ORDER_FOLLOW_UP'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'ORDER_DISPATCH'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'ORDER_CONFIRMATION_RECORD'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'ORDER_HISTORY'), true);
  assert.equal(hasProcurementPermission('USER', 'ORDER_REJECT'), false);
  assert.equal(hasProcurementPermission('USER', 'ORDER_CANCEL'), false);
  assert.equal(hasProcurementPermission('USER', 'ORDER_RESCHEDULE'), false);
  assert.equal(hasProcurementPermission('USER', 'ORDER_AMEND'), false);
  assert.equal(hasProcurementPermission('USER', 'ORDER_FOLLOW_UP'), false);
  assert.equal(hasProcurementPermission('USER', 'ORDER_DISPATCH'), false);
  assert.equal(hasProcurementPermission('USER', 'ORDER_CONFIRMATION_RECORD'), false);
  assert.equal(hasProcurementPermission('USER', 'ORDER_HISTORY'), false);
  assert.equal(hasProcurementPermission('MANAGER', 'INVOICE_REJECT'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'INVOICE_HISTORY'), true);
  assert.equal(hasProcurementPermission('USER', 'INVOICE_REJECT'), false);
  assert.equal(hasProcurementPermission('USER', 'INVOICE_HISTORY'), false);
  assert.equal(hasProcurementPermission('USER', 'RECEIPT_CREATE'), true);
  assert.equal(hasProcurementPermission('GUEST', 'RECEIPT_CREATE'), false);
  assert.equal(hasProcurementPermission('ADMIN', 'MIGRATION_IMPORT'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'MIGRATION_IMPORT'), false);
  assert.equal(hasProcurementPermission('ADMIN', 'DOCUMENT_REPROCESS'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'DOCUMENT_REPROCESS'), true);
  assert.equal(hasProcurementPermission('USER', 'DOCUMENT_REPROCESS'), false);
});

test('procurement reads are available to staff but denied to guests', () => {
  assert.equal(hasProcurementPermission('ADMIN', 'PROCUREMENT_READ'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'PROCUREMENT_READ'), true);
  assert.equal(hasProcurementPermission('USER', 'PROCUREMENT_READ'), true);
  assert.equal(hasProcurementPermission('GUEST', 'PROCUREMENT_READ'), false);
});

test('project financial evidence is management-only even though staff can read purchasing operations', () => {
  assert.equal(hasProcurementPermission('ADMIN', 'PROJECT_COST_READ'), true);
  assert.equal(hasProcurementPermission('MANAGER', 'PROJECT_COST_READ'), true);
  assert.equal(hasProcurementPermission('USER', 'PROJECT_COST_READ'), false);
  assert.equal(hasProcurementPermission('GUEST', 'PROJECT_COST_READ'), false);
});

const invokeMiddleware = (
  headers: Record<string, string | undefined>,
  permission?: 'INVOICE_APPROVE' | 'INVOICE_PAY',
) => {
  const request = {
    header: (name: string) => headers[name.toLowerCase()],
  } as ProcurementRequest;
  let statusCode = 200;
  let payload: unknown;
  let nextCalled = false;
  const response = {
    status(code: number) {
      statusCode = code;
      return response;
    },
    json(value: unknown) {
      payload = value;
      return response;
    },
  } as unknown as Response;
  procurementContext(request, response, () => {
    if (!permission) {
      nextCalled = true;
      return;
    }
    requireProcurementPermission(permission)(request, response, () => {
      nextCalled = true;
    });
  });
  return { statusCode, payload, nextCalled, request };
};

test('request context requires tenant, user and a known role', () => {
  assert.equal(invokeMiddleware({ 'x-tenant-id': 'org-1' }).statusCode, 401);
  const accepted = invokeMiddleware({
    'x-tenant-id': 'org-1',
    'x-user-id': 'user-1',
    'x-role': 'manager',
  });
  assert.equal(accepted.nextCalled, true);
  assert.equal(accepted.request.tenantId, 'org-1');
  assert.equal(accepted.request.actorRole, 'MANAGER');
});

test('middleware enforces payment separately from invoice approval', () => {
  const headers = {
    'x-tenant-id': 'org-1',
    'x-user-id': 'user-1',
    'x-role': 'MANAGER',
  };
  assert.equal(invokeMiddleware(headers, 'INVOICE_APPROVE').nextCalled, true);
  assert.equal(invokeMiddleware(headers, 'INVOICE_PAY').statusCode, 403);
});
