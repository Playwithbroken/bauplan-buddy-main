import { createHash } from 'node:crypto';

export type PilotDecision = 'GO' | 'OBSERVE' | 'NO_GO';
export type PilotAssessmentStatus =
  | 'INSUFFICIENT_DATA'
  | 'GO'
  | 'OBSERVE'
  | 'NO_GO';

export const pilotAssessmentReasons = [
  'minimum_load_sample_missing',
  'minimum_write_sample_missing',
  'load_failure_rate_elevated',
  'load_failure_rate_critical',
  'write_failure_rate_elevated',
  'write_failure_rate_critical',
  'conflict_rate_elevated',
  'conflict_rate_critical',
  'load_duration_elevated',
  'load_duration_critical',
  'mapping_block_observed',
] as const;

export type PilotAssessmentReason =
  (typeof pilotAssessmentReasons)[number];

export interface PilotPeriodPatch {
  expectedRevision: number;
  startDate: string;
  endDate: string;
}

export interface PilotDecisionInput {
  expectedRevision: number;
  decision: PilotDecision;
  decidedBy: string;
  assessment: {
    status: PilotAssessmentStatus;
    reasons: PilotAssessmentReason[];
    loadAttempts: number;
    writeAttempts: number;
  };
}

export interface PilotRolloutActionInput {
  expectedRevision: number;
  confirmation:
    | 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT'
    | 'REVOKE_PIPELINE_SERVER_ROLLOUT';
}

export interface PilotProtocolImportInput {
  expectedServerRevision: 0;
  confirmation?: 'IMPORT_LOCAL_PILOT_PROTOCOL';
  source: {
    schemaVersion: 1;
    revision: number;
    createdAt: string;
    updatedAt: string;
    period: {
      startDate: string;
      endDate: string;
      revision: number;
    };
    decisions: Array<{
      version: number;
      protocolRevision: number;
      periodRevision: number;
      decidedAt: string;
      decidedBy: string;
      decision: PilotDecision;
      assessedStatus: PilotAssessmentStatus;
      reasons: PilotAssessmentReason[];
      sample: { loadAttempts: number; writeAttempts: number };
    }>;
  };
}

export const pilotProtocolImportHashAlgorithm = 'sha256' as const;
export const pilotProtocolImportCanonicalization =
  'bauplan-pilot-protocol-source-v1' as const;

const canonicalJson = (value: unknown): string => {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJson(entry)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
    .join(',')}}`;
};

export const createPilotProtocolImportSourceHash = (
  source: PilotProtocolImportInput['source'],
) =>
  createHash(pilotProtocolImportHashAlgorithm)
    .update(canonicalJson(source), 'utf8')
    .digest('hex');

type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timestampPattern =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const decisions = new Set<PilotDecision>(['GO', 'OBSERVE', 'NO_GO']);
const assessmentStatuses = new Set<PilotAssessmentStatus>([
  'INSUFFICIENT_DATA',
  'GO',
  'OBSERVE',
  'NO_GO',
]);
const assessmentReasons = new Set<string>(pilotAssessmentReasons);

const isObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const isNonNegativeInteger = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isSafeInteger(value) &&
  value >= 0 &&
  value <= 2_147_483_647;

const isValidDate = (value: unknown): value is string => {
  if (typeof value !== 'string' || !datePattern.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
};

const isValidTimestamp = (value: unknown): value is string =>
  typeof value === 'string' &&
  timestampPattern.test(value) &&
  Number.isFinite(Date.parse(value));

const isPositiveInteger = (value: unknown): value is number =>
  isNonNegativeInteger(value) && value > 0;

const unknownFields = (
  source: Record<string, unknown>,
  allowed: readonly string[],
) => Object.keys(source).filter((field) => !allowed.includes(field));

export function parsePilotRolloutAction(
  value: unknown,
  action: 'activate' | 'revoke',
): ParseResult<PilotRolloutActionInput> {
  if (!isObject(value)) return { ok: false, errors: ['Body must be an object'] };
  const errors = unknownFields(value, ['expectedRevision', 'confirmation']).map(
    (field) => `Unknown field: ${field}`,
  );
  if (!isPositiveInteger(value.expectedRevision)) {
    errors.push('expectedRevision must be a positive integer');
  }
  const confirmation =
    action === 'activate'
      ? 'AUTHORIZE_PIPELINE_SERVER_ROLLOUT'
      : 'REVOKE_PIPELINE_SERVER_ROLLOUT';
  if (value.confirmation !== confirmation) {
    errors.push(`confirmation must be ${confirmation}`);
  }
  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    value: {
      expectedRevision: value.expectedRevision as number,
      confirmation,
    },
  };
}

export function parsePilotPeriodPatch(
  value: unknown,
): ParseResult<PilotPeriodPatch> {
  if (!isObject(value)) return { ok: false, errors: ['Body must be an object'] };
  const errors = unknownFields(value, [
    'expectedRevision',
    'startDate',
    'endDate',
  ]).map((field) => `Unknown field: ${field}`);
  if (!isNonNegativeInteger(value.expectedRevision)) {
    errors.push('expectedRevision must be a non-negative integer');
  }
  if (!isValidDate(value.startDate)) errors.push('startDate must be a valid ISO date');
  if (!isValidDate(value.endDate)) errors.push('endDate must be a valid ISO date');
  if (
    isValidDate(value.startDate) &&
    isValidDate(value.endDate) &&
    value.endDate < value.startDate
  ) {
    errors.push('endDate must not be before startDate');
  }
  return errors.length
    ? { ok: false, errors }
    : {
        ok: true,
        value: {
          expectedRevision: value.expectedRevision as number,
          startDate: value.startDate as string,
          endDate: value.endDate as string,
        },
      };
}

export function parsePilotDecisionInput(
  value: unknown,
): ParseResult<PilotDecisionInput> {
  if (!isObject(value)) return { ok: false, errors: ['Body must be an object'] };
  const errors = unknownFields(value, [
    'expectedRevision',
    'decision',
    'decidedBy',
    'assessment',
  ]).map((field) => `Unknown field: ${field}`);
  if (!isNonNegativeInteger(value.expectedRevision)) {
    errors.push('expectedRevision must be a non-negative integer');
  }
  if (!decisions.has(value.decision as PilotDecision)) {
    errors.push('decision is invalid');
  }
  const decidedBy =
    typeof value.decidedBy === 'string'
      ? value.decidedBy.trim().replace(/\s+/g, ' ')
      : '';
  if (!decidedBy || decidedBy.length > 120) {
    errors.push('decidedBy must contain 1 to 120 characters');
  }
  const assessment = value.assessment;
  if (!isObject(assessment)) {
    errors.push('assessment must be an object');
  } else {
    errors.push(
      ...unknownFields(assessment, [
        'status',
        'reasons',
        'loadAttempts',
        'writeAttempts',
      ]).map((field) => `Unknown assessment field: ${field}`),
    );
    if (!assessmentStatuses.has(assessment.status as PilotAssessmentStatus)) {
      errors.push('assessment.status is invalid');
    }
    if (
      !Array.isArray(assessment.reasons) ||
      assessment.reasons.some(
        (reason) => typeof reason !== 'string' || !assessmentReasons.has(reason),
      )
    ) {
      errors.push('assessment.reasons contains an invalid value');
    }
    if (!isNonNegativeInteger(assessment.loadAttempts)) {
      errors.push('assessment.loadAttempts must be a non-negative integer');
    }
    if (!isNonNegativeInteger(assessment.writeAttempts)) {
      errors.push('assessment.writeAttempts must be a non-negative integer');
    }
  }
  if (errors.length || !isObject(assessment)) return { ok: false, errors };
  return {
    ok: true,
    value: {
      expectedRevision: value.expectedRevision as number,
      decision: value.decision as PilotDecision,
      decidedBy,
      assessment: {
        status: assessment.status as PilotAssessmentStatus,
        reasons: [
          ...new Set(assessment.reasons as PilotAssessmentReason[]),
        ],
        loadAttempts: assessment.loadAttempts as number,
        writeAttempts: assessment.writeAttempts as number,
      },
    },
  };
}

export function parsePilotProtocolImport(
  value: unknown,
  requireConfirmation = false,
): ParseResult<PilotProtocolImportInput> {
  if (!isObject(value)) return { ok: false, errors: ['Body must be an object'] };
  const errors = unknownFields(value, [
    'expectedServerRevision',
    'confirmation',
    'source',
  ]).map((field) => `Unknown field: ${field}`);
  if (value.expectedServerRevision !== 0) {
    errors.push('expectedServerRevision must be 0');
  }
  if (
    requireConfirmation &&
    value.confirmation !== 'IMPORT_LOCAL_PILOT_PROTOCOL'
  ) {
    errors.push('confirmation is required');
  }
  const source = value.source;
  if (!isObject(source)) {
    errors.push('source must be an object');
    return { ok: false, errors };
  }
  errors.push(
    ...unknownFields(source, [
      'schemaVersion',
      'revision',
      'createdAt',
      'updatedAt',
      'period',
      'decisions',
    ]).map((field) => `Unknown source field: ${field}`),
  );
  if (source.schemaVersion !== 1) errors.push('source.schemaVersion must be 1');
  if (!isPositiveInteger(source.revision)) {
    errors.push('source.revision must be a positive integer');
  }
  if (!isValidTimestamp(source.createdAt)) {
    errors.push('source.createdAt must be an ISO timestamp');
  }
  if (!isValidTimestamp(source.updatedAt)) {
    errors.push('source.updatedAt must be an ISO timestamp');
  }
  const period = source.period;
  if (!isObject(period)) {
    errors.push('source.period must be an object');
  } else {
    errors.push(
      ...unknownFields(period, ['startDate', 'endDate', 'revision']).map(
        (field) => `Unknown period field: ${field}`,
      ),
    );
    if (!isValidDate(period.startDate)) {
      errors.push('source.period.startDate must be a valid ISO date');
    }
    if (!isValidDate(period.endDate)) {
      errors.push('source.period.endDate must be a valid ISO date');
    }
    if (
      isValidDate(period.startDate) &&
      isValidDate(period.endDate) &&
      period.endDate < period.startDate
    ) {
      errors.push('source.period.endDate must not be before startDate');
    }
    if (!isPositiveInteger(period.revision)) {
      errors.push('source.period.revision must be a positive integer');
    }
  }
  if (!Array.isArray(source.decisions) || source.decisions.length > 50) {
    errors.push('source.decisions must contain at most 50 records');
  }
  const normalizedRecords: PilotProtocolImportInput['source']['decisions'] = [];
  if (Array.isArray(source.decisions) && source.decisions.length <= 50) {
    let previousVersion = 0;
    source.decisions.forEach((candidate, index) => {
      const prefix = `source.decisions[${index}]`;
      if (!isObject(candidate)) {
        errors.push(`${prefix} must be an object`);
        return;
      }
      errors.push(
        ...unknownFields(candidate, [
          'version',
          'protocolRevision',
          'periodRevision',
          'decidedAt',
          'decidedBy',
          'decision',
          'assessedStatus',
          'reasons',
          'sample',
        ]).map((field) => `Unknown ${prefix} field: ${field}`),
      );
      if (!isPositiveInteger(candidate.version) || candidate.version <= previousVersion) {
        errors.push(`${prefix}.version must be strictly increasing`);
      } else {
        previousVersion = candidate.version;
      }
      if (
        !isPositiveInteger(candidate.protocolRevision) ||
        (isPositiveInteger(source.revision) &&
          candidate.protocolRevision > source.revision)
      ) {
        errors.push(`${prefix}.protocolRevision is invalid`);
      }
      if (
        !isPositiveInteger(candidate.periodRevision) ||
        (isObject(period) &&
          isPositiveInteger(period.revision) &&
          candidate.periodRevision > period.revision)
      ) {
        errors.push(`${prefix}.periodRevision is invalid`);
      }
      if (!isValidTimestamp(candidate.decidedAt)) {
        errors.push(`${prefix}.decidedAt must be an ISO timestamp`);
      }
      const decidedBy =
        typeof candidate.decidedBy === 'string'
          ? candidate.decidedBy.trim().replace(/\s+/g, ' ')
          : '';
      if (!decidedBy || decidedBy.length > 120) {
        errors.push(`${prefix}.decidedBy must contain 1 to 120 characters`);
      }
      if (!decisions.has(candidate.decision as PilotDecision)) {
        errors.push(`${prefix}.decision is invalid`);
      }
      if (!assessmentStatuses.has(candidate.assessedStatus as PilotAssessmentStatus)) {
        errors.push(`${prefix}.assessedStatus is invalid`);
      }
      if (
        !Array.isArray(candidate.reasons) ||
        candidate.reasons.some(
          (reason) => typeof reason !== 'string' || !assessmentReasons.has(reason),
        )
      ) {
        errors.push(`${prefix}.reasons contains an invalid value`);
      }
      const sample = candidate.sample;
      if (
        !isObject(sample) ||
        unknownFields(sample, ['loadAttempts', 'writeAttempts']).length > 0 ||
        !isNonNegativeInteger(sample.loadAttempts) ||
        !isNonNegativeInteger(sample.writeAttempts)
      ) {
        errors.push(`${prefix}.sample is invalid`);
      }
      if (
        isPositiveInteger(candidate.version) &&
        isPositiveInteger(candidate.protocolRevision) &&
        isPositiveInteger(candidate.periodRevision) &&
        isValidTimestamp(candidate.decidedAt) &&
        decidedBy &&
        decisions.has(candidate.decision as PilotDecision) &&
        assessmentStatuses.has(candidate.assessedStatus as PilotAssessmentStatus) &&
        Array.isArray(candidate.reasons) &&
        candidate.reasons.every(
          (reason) => typeof reason === 'string' && assessmentReasons.has(reason),
        ) &&
        isObject(sample) &&
        isNonNegativeInteger(sample.loadAttempts) &&
        isNonNegativeInteger(sample.writeAttempts)
      ) {
        normalizedRecords.push({
          version: candidate.version,
          protocolRevision: candidate.protocolRevision,
          periodRevision: candidate.periodRevision,
          decidedAt: candidate.decidedAt,
          decidedBy,
          decision: candidate.decision as PilotDecision,
          assessedStatus: candidate.assessedStatus as PilotAssessmentStatus,
          reasons: [...new Set(candidate.reasons as PilotAssessmentReason[])],
          sample: {
            loadAttempts: sample.loadAttempts,
            writeAttempts: sample.writeAttempts,
          },
        });
      }
    });
  }
  if (errors.length || !isObject(period)) return { ok: false, errors };
  return {
    ok: true,
    value: {
      expectedServerRevision: 0,
      ...(requireConfirmation
        ? { confirmation: 'IMPORT_LOCAL_PILOT_PROTOCOL' as const }
        : {}),
      source: {
        schemaVersion: 1,
        revision: source.revision as number,
        createdAt: source.createdAt as string,
        updatedAt: source.updatedAt as string,
        period: {
          startDate: period.startDate as string,
          endDate: period.endDate as string,
          revision: period.revision as number,
        },
        decisions: normalizedRecords,
      },
    },
  };
}
