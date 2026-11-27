export const PIPELINE_MIGRATION_SCHEMA_VERSION = 1 as const;
export const MAX_PIPELINE_MIGRATION_RECORDS = 1_000;

export type PipelineMigrationPreviewRecord = {
  localQuoteId: string;
  identifiers: string[];
  customerId: string | null;
  totalAmount: number;
  validUntil: string | null;
};

export type PipelineMigrationPreviewRequest = {
  schemaVersion: typeof PIPELINE_MIGRATION_SCHEMA_VERSION;
  records: PipelineMigrationPreviewRecord[];
};

export type PipelineMigrationCandidate = {
  quoteId: string;
  quoteNumber: string;
  customerId: string;
  totalAmount: number;
  validUntil: string | null;
  updatedAt: string | null;
};

export type PipelineMigrationRowStatus =
  | 'ready'
  | 'server_has_data'
  | 'review_required'
  | 'unmatched'
  | 'ambiguous';

export type PipelineMigrationPreviewRow = {
  localQuoteId: string;
  status: PipelineMigrationRowStatus;
  remoteQuoteId: string | null;
  remoteQuoteNumber: string | null;
};

type ParseResult =
  | { ok: true; value: PipelineMigrationPreviewRequest }
  | { ok: false; errors: string[] };

const REQUEST_KEYS = new Set(['schemaVersion', 'records']);
const RECORD_KEYS = new Set([
  'localQuoteId',
  'identifiers',
  'customerId',
  'totalAmount',
  'validUntil',
]);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const normalizeIdentity = (value: string) =>
  value.trim().toLocaleUpperCase('de-DE');

const parseText = (
  value: unknown,
  field: string,
  errors: string[],
  maximumLength = 160,
) => {
  if (typeof value !== 'string') {
    errors.push(`${field} must be text`);
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maximumLength) {
    errors.push(`${field} must contain 1 to ${maximumLength} characters`);
    return null;
  }
  return trimmed;
};

const parseDateOnly = (
  value: unknown,
  field: string,
  errors: string[],
) => {
  if (value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    errors.push(`${field} must be an ISO date or null`);
    return null;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    errors.push(`${field} must be a valid ISO date`);
    return null;
  }
  return value;
};

export const parsePipelineMigrationPreviewRequest = (
  input: unknown,
): ParseResult => {
  if (!isRecord(input)) {
    return { ok: false, errors: ['Request body must be an object'] };
  }

  const errors = Object.keys(input)
    .filter((key) => !REQUEST_KEYS.has(key))
    .map((key) => `Unknown field: ${key}`);
  if (input.schemaVersion !== PIPELINE_MIGRATION_SCHEMA_VERSION) {
    errors.push(
      `schemaVersion must be ${PIPELINE_MIGRATION_SCHEMA_VERSION}`,
    );
  }
  if (!Array.isArray(input.records)) {
    errors.push('records must be an array');
    return { ok: false, errors };
  }
  if (input.records.length > MAX_PIPELINE_MIGRATION_RECORDS) {
    errors.push(
      `records must not exceed ${MAX_PIPELINE_MIGRATION_RECORDS} entries`,
    );
  }

  const records: PipelineMigrationPreviewRecord[] = [];
  const localIds = new Set<string>();
  input.records.forEach((rawRecord, index) => {
    const field = `records[${index}]`;
    if (!isRecord(rawRecord)) {
      errors.push(`${field} must be an object`);
      return;
    }
    errors.push(
      ...Object.keys(rawRecord)
        .filter((key) => !RECORD_KEYS.has(key))
        .map((key) => `Unknown field: ${field}.${key}`),
    );

    const localQuoteId = parseText(
      rawRecord.localQuoteId,
      `${field}.localQuoteId`,
      errors,
    );
    if (localQuoteId) {
      const normalized = normalizeIdentity(localQuoteId);
      if (localIds.has(normalized)) {
        errors.push(`${field}.localQuoteId must be unique`);
      }
      localIds.add(normalized);
    }

    const identifiers: string[] = [];
    if (
      !Array.isArray(rawRecord.identifiers) ||
      rawRecord.identifiers.length === 0 ||
      rawRecord.identifiers.length > 2
    ) {
      errors.push(`${field}.identifiers must contain 1 or 2 values`);
    } else {
      const normalizedIdentifiers = new Set<string>();
      rawRecord.identifiers.forEach((identifier, identifierIndex) => {
        const parsed = parseText(
          identifier,
          `${field}.identifiers[${identifierIndex}]`,
          errors,
        );
        if (!parsed) return;
        const normalized = normalizeIdentity(parsed);
        if (!normalizedIdentifiers.has(normalized)) {
          normalizedIdentifiers.add(normalized);
          identifiers.push(parsed);
        }
      });
    }

    let customerId: string | null = null;
    if (rawRecord.customerId !== null && rawRecord.customerId !== '') {
      customerId = parseText(
        rawRecord.customerId,
        `${field}.customerId`,
        errors,
      );
    }

    const totalAmount = rawRecord.totalAmount;
    if (
      typeof totalAmount !== 'number' ||
      !Number.isFinite(totalAmount) ||
      totalAmount < 0 ||
      totalAmount > 1_000_000_000_000
    ) {
      errors.push(
        `${field}.totalAmount must be a number between 0 and 1000000000000`,
      );
    }
    const validUntil = parseDateOnly(
      rawRecord.validUntil,
      `${field}.validUntil`,
      errors,
    );

    if (
      localQuoteId &&
      identifiers.length > 0 &&
      typeof totalAmount === 'number' &&
      Number.isFinite(totalAmount)
    ) {
      records.push({
        localQuoteId,
        identifiers,
        customerId,
        totalAmount,
        validUntil,
      });
    }
  });

  return errors.length
    ? { ok: false, errors }
    : {
        ok: true,
        value: {
          schemaVersion: PIPELINE_MIGRATION_SCHEMA_VERSION,
          records,
        },
      };
};

const sameAmount = (left: number, right: number) =>
  Math.abs(left - right) < 0.01;

export const buildPipelineMigrationPreview = (
  records: PipelineMigrationPreviewRecord[],
  candidates: PipelineMigrationCandidate[],
): PipelineMigrationPreviewRow[] => {
  const rows = records.map((record): PipelineMigrationPreviewRow => {
    const identifiers = new Set(record.identifiers.map(normalizeIdentity));
    const exact = candidates.filter(
      (candidate) =>
        identifiers.has(normalizeIdentity(candidate.quoteId)) ||
        identifiers.has(normalizeIdentity(candidate.quoteNumber)),
    );
    if (exact.length > 1) {
      return {
        localQuoteId: record.localQuoteId,
        status: 'ambiguous',
        remoteQuoteId: null,
        remoteQuoteNumber: null,
      };
    }
    if (exact.length === 1) {
      const candidate = exact[0];
      return {
        localQuoteId: record.localQuoteId,
        status: candidate.updatedAt ? 'server_has_data' : 'ready',
        remoteQuoteId: candidate.quoteId,
        remoteQuoteNumber: candidate.quoteNumber,
      };
    }

    const fingerprint = candidates.filter(
      (candidate) =>
        Boolean(record.customerId) &&
        normalizeIdentity(candidate.customerId) ===
          normalizeIdentity(record.customerId!) &&
        sameAmount(record.totalAmount, candidate.totalAmount) &&
        record.validUntil === candidate.validUntil,
    );
    if (fingerprint.length === 1) {
      const candidate = fingerprint[0];
      return {
        localQuoteId: record.localQuoteId,
        status: candidate.updatedAt ? 'server_has_data' : 'review_required',
        remoteQuoteId: candidate.quoteId,
        remoteQuoteNumber: candidate.quoteNumber,
      };
    }
    return {
      localQuoteId: record.localQuoteId,
      status: fingerprint.length > 1 ? 'ambiguous' : 'unmatched',
      remoteQuoteId: null,
      remoteQuoteNumber: null,
    };
  });

  const assignmentCounts = new Map<string, number>();
  for (const row of rows) {
    if (!row.remoteQuoteId) continue;
    assignmentCounts.set(
      row.remoteQuoteId,
      (assignmentCounts.get(row.remoteQuoteId) ?? 0) + 1,
    );
  }
  return rows.map((row) =>
    row.remoteQuoteId &&
    (assignmentCounts.get(row.remoteQuoteId) ?? 0) > 1
      ? {
          ...row,
          status: 'ambiguous',
          remoteQuoteId: null,
          remoteQuoteNumber: null,
        }
      : row,
  );
};
