import assert from 'node:assert/strict';
import test from 'node:test';
import { projectSupplierInvoiceHistory } from '../src/domain/supplierInvoiceHistory';

test('projects an invoice rejection without leaking raw payload fields', () => {
  const projected = projectSupplierInvoiceHistory({
    id: 'event-1', action: 'SUPPLIER_INVOICE_REJECTED', actorId: 'manager-1', actorRole: 'MANAGER', occurredAt: new Date('2026-09-04T10:00:00Z'),
    payload: { previousVersion: 4, version: 5, previousStatus: 'PENDING_REVIEW', status: 'REJECTED', matchStatus: 'BLOCKED', reason: 'Duplicate', privateToken: 'MUST_NOT_LEAK' },
  });
  assert.deepEqual(projected, {
    id: 'event-1', action: 'SUPPLIER_INVOICE_REJECTED', actorId: 'manager-1', actorRole: 'MANAGER', occurredAt: '2026-09-04T10:00:00.000Z',
    fromStatus: 'PENDING_REVIEW', toStatus: 'REJECTED', previousVersion: 4, version: 5,
    savedMatchStatus: 'BLOCKED', currentMatchStatus: 'BLOCKED', reason: 'Duplicate', orderVersion: null, priceDeviationOverride: null,
  });
  assert(!JSON.stringify(projected).includes('MUST_NOT_LEAK'));
  assert(!('payload' in projected));
});

test('projects approval governance and infers only action-defined statuses', () => {
  const projected = projectSupplierInvoiceHistory({
    id: 'event-2', action: 'SUPPLIER_INVOICE_APPROVED', actorId: 'admin-1', actorRole: 'ADMIN', occurredAt: new Date('2026-09-04T11:00:00Z'),
    payload: { previousVersion: 2, version: 3, previousMatchStatus: 'BLOCKED', currentMatchStatus: 'REVIEW_REQUIRED', orderVersion: 8, priceDeviationOverride: true },
  });
  assert.equal(projected.fromStatus, 'PENDING_REVIEW');
  assert.equal(projected.toStatus, 'APPROVED');
  assert.equal(projected.savedMatchStatus, 'BLOCKED');
  assert.equal(projected.currentMatchStatus, 'REVIEW_REQUIRED');
  assert.equal(projected.orderVersion, 8);
  assert.equal(projected.priceDeviationOverride, true);
});

test('keeps undocumented creation details null', () => {
  const projected = projectSupplierInvoiceHistory({
    id: 'event-3', action: 'SUPPLIER_INVOICE_CREATED', actorId: 'user-1', actorRole: 'USER', occurredAt: new Date('2026-09-04T12:00:00Z'), payload: { matchStatus: 'MATCHED', netAmount: 100 },
  });
  assert.equal(projected.fromStatus, null);
  assert.equal(projected.toStatus, null);
  assert.equal(projected.previousVersion, null);
  assert.equal(projected.version, null);
  assert.equal(projected.currentMatchStatus, 'MATCHED');
});

test('shows only allowlisted project details and reason when a direct invoice is reassigned', () => {
  const previousProject = { id: 'p1', number: 'BV-1', name: 'Werkstatt' };
  const nextProject = { id: 'p2', number: 'BV-2', name: 'Montage' };
  const event = projectSupplierInvoiceHistory({
    id: 'event-project', action: 'SUPPLIER_INVOICE_DIRECT_PROJECT_CHANGED', actorId: 'manager-1', actorRole: 'MANAGER',
    occurredAt: new Date('2026-09-04T12:00:00Z'),
    payload: { reason: 'Einsatzort bestätigt', previousVersion: 1, version: 2, previousStatus: 'PENDING_REVIEW', status: 'PENDING_REVIEW',
      previousProject: { ...previousProject, internalData: 'MUST_NOT_LEAK' }, project: nextProject },
  });
  assert.deepEqual(event.previousProject, previousProject);
  assert.deepEqual(event.project, nextProject);
  assert.equal(event.reason, 'Einsatzort bestätigt');
  assert.equal(event.toStatus, 'PENDING_REVIEW');
});

test('rejects unrelated audit actions', () => {
  assert.throws(() => projectSupplierInvoiceHistory({ id: 'x', action: 'INVOICE_PAID', actorId: 'x', actorRole: 'ADMIN', occurredAt: new Date(), payload: {} }), /supplier_invoice_history_action_invalid/);
});

test('projects only safe immutable-original evidence', () => {
  const projected = projectSupplierInvoiceHistory({
    id: 'event-4', action: 'SUPPLIER_INVOICE_ORIGINAL_STORED', actorId: 'user-1', actorRole: 'USER', occurredAt: new Date('2026-09-09T10:00:00Z'),
    payload: { fileName: 'rechnung.pdf', mimeType: 'application/pdf', byteSize: 1234, sha256: 'a'.repeat(64), content: 'MUST_NOT_LEAK' },
  });
  assert.equal(projected.originalFileName, 'rechnung.pdf');
  assert.equal(projected.originalByteSize, 1234);
  assert.equal(projected.originalSha256, 'a'.repeat(64));
  assert(!JSON.stringify(projected).includes('MUST_NOT_LEAK'));
});
