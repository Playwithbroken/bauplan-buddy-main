import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPipelineMigrationPreview,
  parsePipelineMigrationPreviewRequest,
  type PipelineMigrationCandidate,
} from '../src/domain/quotePipelineMigration';

const requestRecord = (updates: Record<string, unknown> = {}) => ({
  localQuoteId: 'ANG-2026-0001',
  identifiers: ['ANG-2026-0001'],
  customerId: 'customer-1',
  totalAmount: 12_500,
  validUntil: '2026-08-31',
  ...updates,
});

const candidate = (
  updates: Partial<PipelineMigrationCandidate> = {},
): PipelineMigrationCandidate => ({
  quoteId: 'server-quote-1',
  quoteNumber: 'ANG-2026-0001',
  customerId: 'customer-1',
  totalAmount: 12_500,
  validUntil: '2026-08-31',
  updatedAt: null,
  ...updates,
});

test('migration preview request accepts only the versioned contract', () => {
  const parsed = parsePipelineMigrationPreviewRequest({
    schemaVersion: 1,
    records: [requestRecord()],
  });
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.value.schemaVersion, 1);
    assert.equal(parsed.value.records.length, 1);
  }
});

test('migration preview request rejects overposting and duplicate local ids', () => {
  const parsed = parsePipelineMigrationPreviewRequest({
    schemaVersion: 1,
    organizationId: 'other-tenant',
    records: [
      requestRecord({ quoteId: 'server-quote-1' }),
      requestRecord({ localQuoteId: ' ang-2026-0001 ' }),
    ],
  });
  assert.equal(parsed.ok, false);
  if (!parsed.ok) {
    assert.equal(parsed.errors.includes('Unknown field: organizationId'), true);
    assert.equal(
      parsed.errors.includes('Unknown field: records[0].quoteId'),
      true,
    );
    assert.equal(
      parsed.errors.includes('records[1].localQuoteId must be unique'),
      true,
    );
  }
});

test('migration preview request rejects unsupported versions and invalid values', () => {
  const parsed = parsePipelineMigrationPreviewRequest({
    schemaVersion: 2,
    records: [
      requestRecord({
        totalAmount: -1,
        validUntil: '2026-02-31',
        identifiers: [],
      }),
    ],
  });
  assert.equal(parsed.ok, false);
  if (!parsed.ok) {
    assert.equal(parsed.errors.includes('schemaVersion must be 1'), true);
    assert.equal(
      parsed.errors.includes(
        'records[0].identifiers must contain 1 or 2 values',
      ),
      true,
    );
  }
});

test('exact matches are ready only when no server pipeline exists', () => {
  const records = [requestRecord()];
  assert.equal(
    buildPipelineMigrationPreview(records, [candidate()])[0].status,
    'ready',
  );
  assert.equal(
    buildPipelineMigrationPreview(records, [
      candidate({ updatedAt: '2026-07-30T10:00:00.000Z' }),
    ])[0].status,
    'server_has_data',
  );
});

test('fingerprints are suggestions and never safe automatic matches', () => {
  const rows = buildPipelineMigrationPreview(
    [requestRecord({ identifiers: ['LOCAL-ONLY'] })],
    [candidate()],
  );
  assert.deepEqual(rows[0], {
    localQuoteId: 'ANG-2026-0001',
    status: 'review_required',
    remoteQuoteId: 'server-quote-1',
    remoteQuoteNumber: 'ANG-2026-0001',
  });
});

test('fingerprint suggestions with server pipeline data remain protected', () => {
  const rows = buildPipelineMigrationPreview(
    [requestRecord({ identifiers: ['LOCAL-ONLY'] })],
    [candidate({ updatedAt: '2026-07-30T10:00:00.000Z' })],
  );
  assert.deepEqual(rows[0], {
    localQuoteId: 'ANG-2026-0001',
    status: 'server_has_data',
    remoteQuoteId: 'server-quote-1',
    remoteQuoteNumber: 'ANG-2026-0001',
  });
});

test('duplicate remote assignments and multiple fingerprints are ambiguous', () => {
  const duplicateAssignments = buildPipelineMigrationPreview(
    [
      requestRecord(),
      requestRecord({
        localQuoteId: 'LOCAL-2',
        identifiers: ['server-quote-1'],
      }),
    ],
    [candidate()],
  );
  assert.deepEqual(
    duplicateAssignments.map((row) => row.status),
    ['ambiguous', 'ambiguous'],
  );

  const ambiguousFingerprint = buildPipelineMigrationPreview(
    [requestRecord({ identifiers: ['LOCAL-ONLY'] })],
    [
      candidate(),
      candidate({
        quoteId: 'server-quote-2',
        quoteNumber: 'ANG-2026-0002',
      }),
    ],
  );
  assert.equal(ambiguousFingerprint[0].status, 'ambiguous');
});
