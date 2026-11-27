import assert from 'node:assert/strict';
import test from 'node:test';
import type { Response } from 'express';
import {
  isExecutionRangeValid,
  matchesExpectedRevision,
  parsePipelinePatch,
  parsePipelineSettingsPatch,
  resolveDefaultPipelineStatus,
} from '../src/domain/quotePipeline';
import {
  createPilotProtocolImportSourceHash,
  parsePilotDecisionInput,
  parsePilotPeriodPatch,
  parsePilotProtocolImport,
  parsePilotRolloutAction,
} from '../src/domain/quotePipelinePilotProtocol';
import {
  organizationContext,
  type OrganizationRequest,
} from '../src/middleware/organization';

test('pipeline patch accepts controlled forecast and capacity fields', () => {
  assert.deepEqual(
    parsePipelinePatch({
      expectedUpdatedAt: null,
      pipelineStatus: 'NEGOTIATION',
      winProbability: 65,
      executionStart: '2026-09-01',
      responsibleEstimator: '  Max Mustermann  ',
      capacity: {
        constructionHours: 20,
        workshopHours: 180.5,
        assemblyHours: 60,
      },
    }),
    {
      ok: true,
      value: {
        expectedUpdatedAt: null,
        pipelineStatus: 'NEGOTIATION',
        winProbability: 65,
        executionStart: '2026-09-01',
        responsibleEstimator: 'Max Mustermann',
        capacity: {
          constructionHours: 20,
          workshopHours: 180.5,
          assemblyHours: 60,
        },
      },
    },
  );
});

test('pipeline patch rejects overposting and invalid business values', () => {
  const result = parsePipelinePatch({
    expectedUpdatedAt: null,
    organizationId: 'another-tenant',
    pipelineStatus: 'INVALID',
    winProbability: 101,
    executionEnd: '2026-02-31',
    capacity: { workshopHours: -1 },
  });

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(result.errors.includes('Unknown field: organizationId'), true);
    assert.equal(result.errors.includes('pipelineStatus is invalid'), true);
    assert.equal(result.errors.includes('executionEnd must be a valid ISO date'), true);
  }
});

test('pipeline patch requires a revision and rejects revision-only updates', () => {
  assert.equal(parsePipelinePatch({ pipelineStatus: 'NEGOTIATION' }).ok, false);
  assert.equal(parsePipelinePatch({ expectedUpdatedAt: null }).ok, false);
  assert.equal(
    parsePipelinePatch({
      expectedUpdatedAt: '2026-07-30T12:34:56.789Z',
      notes: 'Reviewed',
    }).ok,
    true,
  );
  assert.equal(
    parsePipelinePatch({
      expectedUpdatedAt: '2026-07-30T12:34:56Z',
      notes: 'Reviewed',
    }).ok,
    false,
  );
});

test('pipeline settings enforce supported years and capacities', () => {
  assert.deepEqual(
    parsePipelineSettingsPatch({
      expectedUpdatedAt: null,
      planningYear: 2027,
      targetUtilizationPercent: 82.5,
      workshopWeeklyHours: 420,
    }),
    {
      ok: true,
      value: {
        expectedUpdatedAt: null,
        planningYear: 2027,
        targetUtilizationPercent: 82.5,
        workshopWeeklyHours: 420,
      },
    },
  );
  assert.equal(
    parsePipelineSettingsPatch({
      expectedUpdatedAt: null,
      planningYear: 2026.5,
    }).ok,
    false,
  );
  assert.equal(
    parsePipelineSettingsPatch({ expectedUpdatedAt: null }).ok,
    false,
  );
});

test('expected revisions distinguish current, initial and stale data', () => {
  const current = new Date('2026-07-30T12:34:56.789Z');
  assert.equal(
    matchesExpectedRevision('2026-07-30T12:34:56.789Z', current),
    true,
  );
  assert.equal(
    matchesExpectedRevision('2026-07-30T12:34:56.788Z', current),
    false,
  );
  assert.equal(matchesExpectedRevision(null, null), true);
  assert.equal(matchesExpectedRevision(null, current), false);
});

test('quote status provides a safe initial pipeline status', () => {
  assert.equal(resolveDefaultPipelineStatus('DRAFT'), 'CALCULATION_IN_PROGRESS');
  assert.equal(resolveDefaultPipelineStatus('SENT'), 'OFFER_SUBMITTED');
  assert.equal(resolveDefaultPipelineStatus('CONVERTED'), 'ORDER_RECEIVED');
  assert.equal(resolveDefaultPipelineStatus('REJECTED'), 'CANCELLED');
});

test('execution ranges must be chronologically valid', () => {
  assert.equal(
    isExecutionRangeValid(new Date('2026-08-01'), new Date('2026-08-01')),
    true,
  );
  assert.equal(isExecutionRangeValid(null, new Date('2026-08-01')), true);
  assert.equal(
    isExecutionRangeValid(new Date('2026-08-02'), new Date('2026-08-01')),
    false,
  );
});

test('organization context blocks missing tenants and normalizes valid tenants', () => {
  const run = (tenantHeader?: string) => {
    const request = {
      header: (name: string) =>
        name.toLowerCase() === 'x-tenant-id' ? tenantHeader : undefined,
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

    organizationContext(request, response, () => {
      nextCalled = true;
    });
    return { request, statusCode, payload, nextCalled };
  };

  const missing = run();
  assert.equal(missing.statusCode, 401);
  assert.deepEqual(missing.payload, { error: 'Tenant context is required' });
  assert.equal(missing.nextCalled, false);
  const invalid = run('../other-tenant');
  assert.equal(invalid.statusCode, 400);
  assert.equal(invalid.nextCalled, false);

  const valid = run('  tenant-123  ');
  assert.equal(valid.statusCode, 200);
  assert.equal(valid.nextCalled, true);
  assert.equal(valid.request.tenantId, 'tenant-123');
});

test('pilot period parser enforces revision, controlled dates and ordering', () => {
  assert.deepEqual(
    parsePilotPeriodPatch({
      expectedRevision: 2,
      startDate: '2026-08-03',
      endDate: '2026-08-17',
    }),
    {
      ok: true,
      value: {
        expectedRevision: 2,
        startDate: '2026-08-03',
        endDate: '2026-08-17',
      },
    },
  );
  assert.equal(
    parsePilotPeriodPatch({
      expectedRevision: 0,
      startDate: '2026-08-17',
      endDate: '2026-08-03',
    }).ok,
    false,
  );
  assert.equal(
    parsePilotPeriodPatch({
      expectedRevision: 0,
      startDate: '2026-08-03',
      endDate: '2026-08-17',
      organizationId: 'another-tenant',
    }).ok,
    false,
  );
});

test('pilot decision parser accepts only the closed assessment snapshot', () => {
  assert.deepEqual(
    parsePilotDecisionInput({
      expectedRevision: 3,
      decision: 'GO',
      decidedBy: '  Max Mustermann  ',
      assessment: {
        status: 'GO',
        reasons: [],
        loadAttempts: 5,
        writeAttempts: 10,
      },
    }),
    {
      ok: true,
      value: {
        expectedRevision: 3,
        decision: 'GO',
        decidedBy: 'Max Mustermann',
        assessment: {
          status: 'GO',
          reasons: [],
          loadAttempts: 5,
          writeAttempts: 10,
        },
      },
    },
  );
  assert.equal(
    parsePilotDecisionInput({
      expectedRevision: 3,
      decision: 'GO',
      decidedBy: 'Max Mustermann',
      assessment: {
        status: 'GO',
        reasons: ['customer-secret'],
        loadAttempts: 5,
        writeAttempts: 10,
      },
    }).ok,
    false,
  );
});

const validPilotImport = {
  expectedServerRevision: 0,
  source: {
    schemaVersion: 1,
    revision: 3,
    createdAt: '2026-08-01T08:00:00.000Z',
    updatedAt: '2026-08-03T08:00:00.000Z',
    period: {
      startDate: '2026-08-03',
      endDate: '2026-08-17',
      revision: 1,
    },
    decisions: [
      {
        version: 1,
        protocolRevision: 2,
        periodRevision: 1,
        decidedAt: '2026-08-02T08:00:00.000Z',
        decidedBy: '  Max Mustermann  ',
        decision: 'OBSERVE',
        assessedStatus: 'INSUFFICIENT_DATA',
        reasons: ['minimum_write_sample_missing'],
        sample: { loadAttempts: 5, writeAttempts: 2 },
      },
      {
        version: 2,
        protocolRevision: 3,
        periodRevision: 1,
        decidedAt: '2026-08-03T08:00:00.000Z',
        decidedBy: 'Max Mustermann',
        decision: 'GO',
        assessedStatus: 'GO',
        reasons: [],
        sample: { loadAttempts: 7, writeAttempts: 12 },
      },
    ],
  },
};

test('pilot import parser preserves controlled source versions for preview', () => {
  const parsed = parsePilotProtocolImport(validPilotImport);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.value.source.revision, 3);
    assert.equal(parsed.value.source.decisions.length, 2);
    assert.equal(parsed.value.source.decisions[0].decidedBy, 'Max Mustermann');
  }
});

test('pilot import source hash is reproducible and detects content changes', () => {
  const first = parsePilotProtocolImport(validPilotImport);
  const second = parsePilotProtocolImport({
    source: validPilotImport.source,
    expectedServerRevision: 0,
  });
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  if (!first.ok || !second.ok) return;
  const firstHash = createPilotProtocolImportSourceHash(first.value.source);
  const secondHash = createPilotProtocolImportSourceHash(second.value.source);
  assert.match(firstHash, /^[a-f0-9]{64}$/);
  assert.equal(firstHash, secondHash);

  const changed = structuredClone(second.value.source);
  changed.decisions[1].sample.writeAttempts += 1;
  assert.notEqual(createPilotProtocolImportSourceHash(changed), firstHash);
});

test('confirmed pilot import requires the exact explicit confirmation', () => {
  assert.equal(parsePilotProtocolImport(validPilotImport, true).ok, false);
  assert.equal(
    parsePilotProtocolImport(
      {
        ...validPilotImport,
        confirmation: 'IMPORT_LOCAL_PILOT_PROTOCOL',
      },
      true,
    ).ok,
    true,
  );
});

test('pilot rollout actions require a revision and exact explicit confirmation', () => {
  assert.equal(
    parsePilotRolloutAction(
      {
        expectedRevision: 3,
        confirmation: 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT',
      },
      'activate',
    ).ok,
    true,
  );
  assert.equal(
    parsePilotRolloutAction(
      {
        expectedRevision: 3,
        confirmation: 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT',
        organizationId: 'another-tenant',
      },
      'activate',
    ).ok,
    false,
  );
  assert.equal(
    parsePilotRolloutAction(
      { expectedRevision: 3, confirmation: 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT' },
      'revoke',
    ).ok,
    false,
  );
});

test('pilot import rejects manipulated fields and inconsistent histories', () => {
  const result = parsePilotProtocolImport({
    ...validPilotImport,
    source: {
      ...validPilotImport.source,
      organizationId: 'another-tenant',
      decisions: [
        validPilotImport.source.decisions[1],
        {
          ...validPilotImport.source.decisions[0],
          reasons: ['customer-secret'],
        },
      ],
    },
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.equal(
      result.errors.some((error) => error.includes('organizationId')),
      true,
    );
    assert.equal(
      result.errors.some((error) => error.includes('strictly increasing')),
      true,
    );
    assert.equal(
      result.errors.some((error) => error.includes('invalid value')),
      true,
    );
  }
});
