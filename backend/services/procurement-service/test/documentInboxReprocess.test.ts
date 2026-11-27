import assert from 'node:assert/strict';
import test from 'node:test';
import { canReprocessDocument, parseDocumentReprocessInput } from '../src/domain/documentInboxReprocess';

test('requires an explicit confirmation, reason and captured document revision', () => {
  const parsed = parseDocumentReprocessInput({
    expectedUpdatedAt: '2026-09-21T10:00:00.000Z',
    reason: '  OCR war unvollständig  ',
    confirmation: 'REPROCESS_DOCUMENT_INBOX_ITEM',
  });
  assert.equal(parsed.reason, 'OCR war unvollständig');
  assert.equal(parsed.expectedUpdatedAt.toISOString(), '2026-09-21T10:00:00.000Z');
  assert.throws(() => parseDocumentReprocessInput({ expectedUpdatedAt: 'invalid', reason: 'OCR', confirmation: 'REPROCESS_DOCUMENT_INBOX_ITEM' }), /document_reprocess_input_invalid/);
  assert.throws(() => parseDocumentReprocessInput({ expectedUpdatedAt: '2026-09-21T10:00:00.000Z', reason: 'OCR', confirmation: 'yes' }), /document_reprocess_input_invalid/);
});

test('allows only unlinked reviewable PDF or image extraction results', () => {
  assert.equal(canReprocessDocument({ status: 'REVIEW_REQUIRED', mimeType: 'application/pdf', documentType: 'EXTRACTION_FAILED', linkedEntityId: null }), true);
  assert.equal(canReprocessDocument({ status: 'REVIEW_REQUIRED', mimeType: 'image/jpeg', documentType: 'SUPPLIER_INVOICE', linkedEntityId: null }), true);
  assert.equal(canReprocessDocument({ status: 'PROCESSING', mimeType: 'application/pdf', documentType: 'EXTRACTION_FAILED', linkedEntityId: null }), false);
  assert.equal(canReprocessDocument({ status: 'REVIEW_REQUIRED', mimeType: 'application/xml', documentType: 'SUPPLIER_INVOICE', linkedEntityId: null }), true);
  assert.equal(canReprocessDocument({ status: 'REVIEW_REQUIRED', mimeType: 'application/pdf', documentType: 'EXTRACTION_FAILED', linkedEntityId: 'invoice-1' }), false);
});
