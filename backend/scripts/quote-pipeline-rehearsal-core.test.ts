import assert from 'node:assert/strict';
import test from 'node:test';
import { parseQuotePipelineRehearsalFixture } from './quote-pipeline-rehearsal-core';

const fixture = () => ({
  schemaVersion: 1,
  kind: 'bauplan-quote-pipeline-rehearsal',
  sourceRecordCount: 1,
  quotes: [
    {
      localQuoteId: 'LOCAL-0001',
      title: 'Angebot 0001',
      customerId: 'CUSTOMER-001',
      totalAmount: 10137,
      quoteDate: '2030-01-01',
      validUntil: '2030-01-04',
      pipelineStatus: 'Nachverhandlung',
      winProbability: 65,
      expectedDecisionDate: null,
      lastCustomerContact: null,
      nextFollowUpDate: null,
      executionStart: '2030-01-07',
      executionEnd: '2030-01-10',
      responsibleEstimator: 'PERSON-001',
      competitionSituation: 'Stark',
      rejectionReasonPresent: false,
      notesPresent: true,
      capacity: {
        constructionHours: 17,
        workshopHours: 24,
        assemblyHours: 17,
      },
      confirmedMapping: {
        remoteQuoteId: 'REMOTE-0001',
        remoteQuoteNumber: 'ANG-TEST-0001',
      },
    },
  ],
  settings: {
    planningYear: 2030,
    targetUtilizationPercent: 85,
    constructionWeeklyHours: 17,
    workshopWeeklyHours: 24,
    assemblyWeeklyHours: 31,
  },
});

test('accepts only the strict synthetic rehearsal contract', () => {
  const parsed = parseQuotePipelineRehearsalFixture(fixture());
  assert.equal(parsed.ok, true);
  if (parsed.ok) assert.equal(parsed.value.quotes.length, 1);
});

test('rejects raw identities, source dates and unknown free-text fields', () => {
  const input = fixture();
  Object.assign(input.quotes[0], {
    localQuoteId: 'ANG-FIRMA-2026-17',
    title: 'Goldbeck Halle',
    customerId: 'customer-real-id',
    quoteDate: '2026-07-01',
    subtitle: 'Vertraulicher Auftraggeber',
  });
  const parsed = parseQuotePipelineRehearsalFixture(input);
  assert.equal(parsed.ok, false);
  if (!parsed.ok) {
    assert.equal(parsed.errors.includes('Unknown field: quotes[0].subtitle'), true);
    assert.equal(
      parsed.errors.includes(
        'quotes[0].localQuoteId must be a sequential synthetic ID',
      ),
      true,
    );
    assert.equal(parsed.errors.includes('quotes[0].title must be synthetic'), true);
    assert.equal(
      parsed.errors.includes(
        'quotes[0].quoteDate must be a synthetic date or null',
      ),
      true,
    );
  }
});

test('rejects inconsistent counts and unsafe nested data', () => {
  const input = fixture();
  input.sourceRecordCount = 2;
  input.quotes[0].capacity.workshopHours = Number.POSITIVE_INFINITY;
  input.quotes[0].confirmedMapping!.remoteQuoteId = 'remote-real-id';
  input.settings.targetUtilizationPercent = 0;
  const parsed = parseQuotePipelineRehearsalFixture(input);
  assert.equal(parsed.ok, false);
  if (!parsed.ok) {
    assert.equal(
      parsed.errors.includes('sourceRecordCount must equal quotes.length'),
      true,
    );
    assert.equal(
      parsed.errors.includes(
        'quotes[0].capacity.workshopHours must be a safe number',
      ),
      true,
    );
    assert.equal(
      parsed.errors.includes(
        'settings.targetUtilizationPercent must be between 1 and 100',
      ),
      true,
    );
  }
});
