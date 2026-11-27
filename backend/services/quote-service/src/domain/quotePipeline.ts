export type StoredQuotePipelineStatus =
  | 'CALCULATION_IN_PROGRESS'
  | 'OFFER_SUBMITTED'
  | 'OFFER_UNDER_REVIEW'
  | 'CUSTOMER_QUESTION'
  | 'NEGOTIATION'
  | 'DECISION_PENDING'
  | 'VERBALLY_ACCEPTED'
  | 'ORDER_RECEIVED'
  | 'POSTPONED'
  | 'CANCELLED'
  | 'LOST';

export type StoredCompetitionSituation =
  | 'UNKNOWN'
  | 'LOW'
  | 'NORMAL'
  | 'HIGH';

export type PipelineCapacityPatch = {
  constructionHours?: number;
  workshopHours?: number;
  assemblyHours?: number;
};

export type PipelinePatch = {
  expectedUpdatedAt: string | null;
  pipelineStatus?: StoredQuotePipelineStatus;
  winProbability?: number;
  expectedDecisionDate?: string | null;
  lastCustomerContact?: string | null;
  nextFollowUpDate?: string | null;
  executionStart?: string | null;
  executionEnd?: string | null;
  responsibleEstimator?: string | null;
  competitionSituation?: StoredCompetitionSituation;
  rejectionReason?: string | null;
  notes?: string | null;
  capacity?: PipelineCapacityPatch;
};

export type PipelineSettingsPatch = {
  expectedUpdatedAt: string | null;
  planningYear?: number;
  targetUtilizationPercent?: number;
  constructionWeeklyHours?: number;
  workshopWeeklyHours?: number;
  assemblyWeeklyHours?: number;
};

export type ParseResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: string[] };

export const pipelineStatuses: readonly StoredQuotePipelineStatus[] = [
  'CALCULATION_IN_PROGRESS',
  'OFFER_SUBMITTED',
  'OFFER_UNDER_REVIEW',
  'CUSTOMER_QUESTION',
  'NEGOTIATION',
  'DECISION_PENDING',
  'VERBALLY_ACCEPTED',
  'ORDER_RECEIVED',
  'POSTPONED',
  'CANCELLED',
  'LOST',
];

export const competitionSituations: readonly StoredCompetitionSituation[] = [
  'UNKNOWN',
  'LOW',
  'NORMAL',
  'HIGH',
];

export const defaultPipelineProbabilities: Record<
  StoredQuotePipelineStatus,
  number
> = {
  CALCULATION_IN_PROGRESS: 10,
  OFFER_SUBMITTED: 20,
  OFFER_UNDER_REVIEW: 30,
  CUSTOMER_QUESTION: 40,
  NEGOTIATION: 60,
  DECISION_PENDING: 30,
  VERBALLY_ACCEPTED: 80,
  ORDER_RECEIVED: 100,
  POSTPONED: 10,
  CANCELLED: 0,
  LOST: 0,
};

export const defaultPipelineSettings = {
  planningYear: 2026,
  targetUtilizationPercent: 85,
  constructionWeeklyHours: 80,
  workshopWeeklyHours: 400,
  assemblyWeeklyHours: 200,
};

const PIPELINE_PATCH_KEYS = new Set([
  'expectedUpdatedAt',
  'pipelineStatus',
  'winProbability',
  'expectedDecisionDate',
  'lastCustomerContact',
  'nextFollowUpDate',
  'executionStart',
  'executionEnd',
  'responsibleEstimator',
  'competitionSituation',
  'rejectionReason',
  'notes',
  'capacity',
]);

const CAPACITY_KEYS = new Set([
  'constructionHours',
  'workshopHours',
  'assemblyHours',
]);

const SETTINGS_KEYS = new Set([
  'expectedUpdatedAt',
  'planningYear',
  'targetUtilizationPercent',
  'constructionWeeklyHours',
  'workshopWeeklyHours',
  'assemblyWeeklyHours',
]);

const hasOwn = (value: object, key: string) =>
  Object.prototype.hasOwnProperty.call(value, key);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const parseDateOnly = (
  source: Record<string, unknown>,
  field: string,
  errors: string[],
) => {
  if (!hasOwn(source, field)) return undefined;
  const value = source[field];
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    errors.push(`${field} must be an ISO date or null`);
    return undefined;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    errors.push(`${field} must be a valid ISO date`);
    return undefined;
  }
  return value;
};

const parseExpectedRevision = (
  source: Record<string, unknown>,
  errors: string[],
) => {
  if (!hasOwn(source, 'expectedUpdatedAt')) {
    errors.push('expectedUpdatedAt is required');
    return undefined;
  }
  const value = source.expectedUpdatedAt;
  if (value === null) return null;
  if (typeof value !== 'string') {
    errors.push('expectedUpdatedAt must be an ISO timestamp or null');
    return undefined;
  }
  const date = new Date(value);
  if (
    Number.isNaN(date.getTime()) ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
    date.toISOString() !== value
  ) {
    errors.push('expectedUpdatedAt must be a valid UTC ISO timestamp or null');
    return undefined;
  }
  return value;
};

const parseOptionalText = (
  source: Record<string, unknown>,
  field: string,
  maximumLength: number,
  errors: string[],
) => {
  if (!hasOwn(source, field)) return undefined;
  const value = source[field];
  if (value === null || value === '') return null;
  if (typeof value !== 'string') {
    errors.push(`${field} must be text or null`);
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length > maximumLength) {
    errors.push(`${field} must not exceed ${maximumLength} characters`);
    return undefined;
  }
  return trimmed || null;
};

const parseNumber = (
  source: Record<string, unknown>,
  field: string,
  minimum: number,
  maximum: number,
  errors: string[],
  integer = false,
) => {
  if (!hasOwn(source, field)) return undefined;
  const value = source[field];
  if (
    typeof value !== 'number' ||
    !Number.isFinite(value) ||
    value < minimum ||
    value > maximum ||
    (integer && !Number.isInteger(value))
  ) {
    errors.push(
      `${field} must be ${integer ? 'an integer' : 'a number'} between ${minimum} and ${maximum}`,
    );
    return undefined;
  }
  return value;
};

export const resolveDefaultPipelineStatus = (
  quoteStatus: string,
): StoredQuotePipelineStatus => {
  if (quoteStatus === 'APPROVED' || quoteStatus === 'CONVERTED') {
    return 'ORDER_RECEIVED';
  }
  if (quoteStatus === 'SENT') return 'OFFER_SUBMITTED';
  if (quoteStatus === 'REJECTED') return 'CANCELLED';
  return 'CALCULATION_IN_PROGRESS';
};

export const parsePipelinePatch = (
  input: unknown,
): ParseResult<PipelinePatch> => {
  if (!isRecord(input)) {
    return { ok: false, errors: ['Request body must be an object'] };
  }

  const errors = Object.keys(input)
    .filter((key) => !PIPELINE_PATCH_KEYS.has(key))
    .map((key) => `Unknown field: ${key}`);
  const result = {} as PipelinePatch;
  const expectedUpdatedAt = parseExpectedRevision(input, errors);
  if (expectedUpdatedAt !== undefined) {
    result.expectedUpdatedAt = expectedUpdatedAt;
  }

  if (hasOwn(input, 'pipelineStatus')) {
    if (
      typeof input.pipelineStatus !== 'string' ||
      !pipelineStatuses.includes(
        input.pipelineStatus as StoredQuotePipelineStatus,
      )
    ) {
      errors.push('pipelineStatus is invalid');
    } else {
      result.pipelineStatus =
        input.pipelineStatus as StoredQuotePipelineStatus;
    }
  }

  const winProbability = parseNumber(
    input,
    'winProbability',
    0,
    100,
    errors,
  );
  if (winProbability !== undefined) {
    result.winProbability = winProbability;
  }
  for (const field of [
    'expectedDecisionDate',
    'lastCustomerContact',
    'nextFollowUpDate',
    'executionStart',
    'executionEnd',
  ] as const) {
    const value = parseDateOnly(input, field, errors);
    if (value !== undefined) result[field] = value;
  }
  for (const [field, maximumLength] of [
    ['responsibleEstimator', 160],
    ['rejectionReason', 1000],
    ['notes', 10_000],
  ] as const) {
    const value = parseOptionalText(input, field, maximumLength, errors);
    if (value !== undefined) result[field] = value;
  }

  if (hasOwn(input, 'competitionSituation')) {
    if (
      typeof input.competitionSituation !== 'string' ||
      !competitionSituations.includes(
        input.competitionSituation as StoredCompetitionSituation,
      )
    ) {
      errors.push('competitionSituation is invalid');
    } else {
      result.competitionSituation =
        input.competitionSituation as StoredCompetitionSituation;
    }
  }

  if (hasOwn(input, 'capacity')) {
    if (!isRecord(input.capacity)) {
      errors.push('capacity must be an object');
    } else {
      errors.push(
        ...Object.keys(input.capacity)
          .filter((key) => !CAPACITY_KEYS.has(key))
          .map((key) => `Unknown capacity field: ${key}`),
      );
      const capacity: PipelineCapacityPatch = {};
      for (const field of CAPACITY_KEYS) {
        const value = parseNumber(
          input.capacity,
          field,
          0,
          1_000_000,
          errors,
        );
        if (value !== undefined) {
          capacity[field as keyof PipelineCapacityPatch] = value;
        }
      }
      result.capacity = capacity;
    }
  }

  if (
    Object.keys(result).every((key) => key === 'expectedUpdatedAt') &&
    errors.length === 0
  ) {
    errors.push('At least one pipeline field must be provided');
  }

  return errors.length ? { ok: false, errors } : { ok: true, value: result };
};

export const parsePipelineSettingsPatch = (
  input: unknown,
): ParseResult<PipelineSettingsPatch> => {
  if (!isRecord(input)) {
    return { ok: false, errors: ['Request body must be an object'] };
  }
  const errors = Object.keys(input)
    .filter((key) => !SETTINGS_KEYS.has(key))
    .map((key) => `Unknown field: ${key}`);
  const value = {} as PipelineSettingsPatch;
  const expectedUpdatedAt = parseExpectedRevision(input, errors);
  if (expectedUpdatedAt !== undefined) {
    value.expectedUpdatedAt = expectedUpdatedAt;
  }

  const planningYear = parseNumber(
    input,
    'planningYear',
    2020,
    2100,
    errors,
    true,
  );
  if (planningYear !== undefined) value.planningYear = planningYear;
  const targetUtilizationPercent = parseNumber(
    input,
    'targetUtilizationPercent',
    1,
    100,
    errors,
  );
  if (targetUtilizationPercent !== undefined) {
    value.targetUtilizationPercent = targetUtilizationPercent;
  }
  for (const field of [
    'constructionWeeklyHours',
    'workshopWeeklyHours',
    'assemblyWeeklyHours',
  ] as const) {
    const fieldValue = parseNumber(input, field, 0, 1_000_000, errors);
    if (fieldValue !== undefined) value[field] = fieldValue;
  }

  if (
    Object.keys(value).every((key) => key === 'expectedUpdatedAt') &&
    errors.length === 0
  ) {
    errors.push('At least one settings field must be provided');
  }

  return errors.length ? { ok: false, errors } : { ok: true, value };
};

export const matchesExpectedRevision = (
  expectedUpdatedAt: string | null,
  actualUpdatedAt: Date | null | undefined,
) =>
  expectedUpdatedAt === (actualUpdatedAt?.toISOString() ?? null);

export const toDateOnly = (value: Date | null | undefined) =>
  value ? value.toISOString().slice(0, 10) : null;

export const isExecutionRangeValid = (
  executionStart: Date | null | undefined,
  executionEnd: Date | null | undefined,
) =>
  !executionStart ||
  !executionEnd ||
  executionStart.getTime() <= executionEnd.getTime();
