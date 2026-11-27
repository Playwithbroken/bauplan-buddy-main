export const QUOTE_PIPELINE_REHEARSAL_SCHEMA_VERSION = 1 as const;
export const MAX_QUOTE_PIPELINE_REHEARSAL_RECORDS = 1_000;

const pipelineStatuses = new Set([
  'Kalkulation in Bearbeitung',
  'Angebot abgegeben',
  'Angebot wird geprüft',
  'Rückfrage vom Kunden',
  'Nachverhandlung',
  'Entscheidung offen',
  'Mündlich zugesagt',
  'Auftrag erhalten',
  'Zurückgestellt',
  'Abgesagt',
  'Verloren',
]);
const competitionSituations = new Set([
  'Unbekannt',
  'Gering',
  'Normal',
  'Stark',
]);
const rootKeys = new Set([
  'schemaVersion',
  'kind',
  'sourceRecordCount',
  'quotes',
  'settings',
]);
const quoteKeys = new Set([
  'localQuoteId',
  'title',
  'customerId',
  'totalAmount',
  'quoteDate',
  'validUntil',
  'pipelineStatus',
  'winProbability',
  'expectedDecisionDate',
  'lastCustomerContact',
  'nextFollowUpDate',
  'executionStart',
  'executionEnd',
  'responsibleEstimator',
  'competitionSituation',
  'rejectionReasonPresent',
  'notesPresent',
  'capacity',
  'confirmedMapping',
]);
const capacityKeys = new Set([
  'constructionHours',
  'workshopHours',
  'assemblyHours',
]);
const mappingKeys = new Set(['remoteQuoteId', 'remoteQuoteNumber']);
const settingsKeys = new Set([
  'planningYear',
  'targetUtilizationPercent',
  'constructionWeeklyHours',
  'workshopWeeklyHours',
  'assemblyWeeklyHours',
]);

export type QuotePipelineRehearsalQuote = {
  localQuoteId: string;
  title: string;
  customerId: string | null;
  totalAmount: number;
  quoteDate: string | null;
  validUntil: string | null;
  pipelineStatus: string;
  winProbability: number;
  expectedDecisionDate: string | null;
  lastCustomerContact: string | null;
  nextFollowUpDate: string | null;
  executionStart: string | null;
  executionEnd: string | null;
  responsibleEstimator: string | null;
  competitionSituation: string;
  rejectionReasonPresent: boolean;
  notesPresent: boolean;
  capacity: {
    constructionHours: number;
    workshopHours: number;
    assemblyHours: number;
  };
  confirmedMapping: {
    remoteQuoteId: string;
    remoteQuoteNumber: string;
  } | null;
};

export type QuotePipelineRehearsalFixture = {
  schemaVersion: typeof QUOTE_PIPELINE_REHEARSAL_SCHEMA_VERSION;
  kind: 'bauplan-quote-pipeline-rehearsal';
  sourceRecordCount: number;
  quotes: QuotePipelineRehearsalQuote[];
  settings: {
    planningYear: 2030;
    targetUtilizationPercent: number;
    constructionWeeklyHours: number;
    workshopWeeklyHours: number;
    assemblyWeeklyHours: number;
  };
};

type ParseResult =
  | { ok: true; value: QuotePipelineRehearsalFixture }
  | { ok: false; errors: string[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const rejectUnknownKeys = (
  value: Record<string, unknown>,
  allowed: Set<string>,
  field: string,
  errors: string[],
) => {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) errors.push(`Unknown field: ${field}${key}`);
  }
};

const isSafeNumber = (value: unknown, maximum = 1_000_000_000_000) =>
  typeof value === 'number' &&
  Number.isFinite(value) &&
  value >= 0 &&
  value <= maximum;

const isSyntheticDate = (value: unknown) => {
  if (value === null) return true;
  if (typeof value !== 'string' || !/^20[3-9]\d-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const parseQuotePipelineRehearsalFixture = (
  input: unknown,
): ParseResult => {
  if (!isRecord(input)) {
    return { ok: false, errors: ['Fixture must be an object'] };
  }
  const errors: string[] = [];
  rejectUnknownKeys(input, rootKeys, '', errors);
  if (input.schemaVersion !== QUOTE_PIPELINE_REHEARSAL_SCHEMA_VERSION) {
    errors.push('schemaVersion must be 1');
  }
  if (input.kind !== 'bauplan-quote-pipeline-rehearsal') {
    errors.push('kind must identify a quote pipeline rehearsal');
  }
  if (
    !Number.isInteger(input.sourceRecordCount) ||
    (input.sourceRecordCount as number) < 1 ||
    (input.sourceRecordCount as number) > MAX_QUOTE_PIPELINE_REHEARSAL_RECORDS
  ) {
    errors.push('sourceRecordCount must contain 1 to 1000 records');
  }
  if (
    !Array.isArray(input.quotes) ||
    input.quotes.length < 1 ||
    input.quotes.length > MAX_QUOTE_PIPELINE_REHEARSAL_RECORDS
  ) {
    errors.push('quotes must contain 1 to 1000 records');
    return { ok: false, errors };
  }
  if (input.sourceRecordCount !== input.quotes.length) {
    errors.push('sourceRecordCount must equal quotes.length');
  }

  const localIds = new Set<string>();
  const remoteIds = new Set<string>();
  input.quotes.forEach((rawQuote, index) => {
    const field = `quotes[${index}]`;
    if (!isRecord(rawQuote)) {
      errors.push(`${field} must be an object`);
      return;
    }
    rejectUnknownKeys(rawQuote, quoteKeys, `${field}.`, errors);
    const suffix = String(index + 1).padStart(4, '0');
    if (rawQuote.localQuoteId !== `LOCAL-${suffix}`) {
      errors.push(`${field}.localQuoteId must be a sequential synthetic ID`);
    } else if (localIds.has(rawQuote.localQuoteId)) {
      errors.push(`${field}.localQuoteId must be unique`);
    } else {
      localIds.add(rawQuote.localQuoteId);
    }
    if (rawQuote.title !== `Angebot ${suffix}`) {
      errors.push(`${field}.title must be synthetic`);
    }
    if (
      rawQuote.customerId !== null &&
      (typeof rawQuote.customerId !== 'string' ||
        !/^CUSTOMER-\d{3}$/.test(rawQuote.customerId))
    ) {
      errors.push(`${field}.customerId must be synthetic or null`);
    }
    if (!isSafeNumber(rawQuote.totalAmount)) {
      errors.push(`${field}.totalAmount must be a safe number`);
    }
    for (const dateField of [
      'quoteDate',
      'validUntil',
      'expectedDecisionDate',
      'lastCustomerContact',
      'nextFollowUpDate',
      'executionStart',
      'executionEnd',
    ]) {
      if (!isSyntheticDate(rawQuote[dateField])) {
        errors.push(`${field}.${dateField} must be a synthetic date or null`);
      }
    }
    if (!pipelineStatuses.has(String(rawQuote.pipelineStatus))) {
      errors.push(`${field}.pipelineStatus is invalid`);
    }
    if (!isSafeNumber(rawQuote.winProbability, 100)) {
      errors.push(`${field}.winProbability must be between 0 and 100`);
    }
    if (
      rawQuote.responsibleEstimator !== null &&
      (typeof rawQuote.responsibleEstimator !== 'string' ||
        !/^PERSON-\d{3}$/.test(rawQuote.responsibleEstimator))
    ) {
      errors.push(`${field}.responsibleEstimator must be synthetic or null`);
    }
    if (!competitionSituations.has(String(rawQuote.competitionSituation))) {
      errors.push(`${field}.competitionSituation is invalid`);
    }
    if (typeof rawQuote.rejectionReasonPresent !== 'boolean') {
      errors.push(`${field}.rejectionReasonPresent must be boolean`);
    }
    if (typeof rawQuote.notesPresent !== 'boolean') {
      errors.push(`${field}.notesPresent must be boolean`);
    }
    if (!isRecord(rawQuote.capacity)) {
      errors.push(`${field}.capacity must be an object`);
    } else {
      rejectUnknownKeys(rawQuote.capacity, capacityKeys, `${field}.capacity.`, errors);
      for (const key of capacityKeys) {
        if (!isSafeNumber(rawQuote.capacity[key], 1_000_000)) {
          errors.push(`${field}.capacity.${key} must be a safe number`);
        }
      }
    }
    if (rawQuote.confirmedMapping !== null) {
      if (!isRecord(rawQuote.confirmedMapping)) {
        errors.push(`${field}.confirmedMapping must be an object or null`);
      } else {
        rejectUnknownKeys(
          rawQuote.confirmedMapping,
          mappingKeys,
          `${field}.confirmedMapping.`,
          errors,
        );
        if (rawQuote.confirmedMapping.remoteQuoteId !== `REMOTE-${suffix}`) {
          errors.push(`${field}.confirmedMapping.remoteQuoteId must be synthetic`);
        } else if (remoteIds.has(rawQuote.confirmedMapping.remoteQuoteId)) {
          errors.push(`${field}.confirmedMapping.remoteQuoteId must be unique`);
        } else {
          remoteIds.add(rawQuote.confirmedMapping.remoteQuoteId);
        }
        if (
          rawQuote.confirmedMapping.remoteQuoteNumber !== `ANG-TEST-${suffix}`
        ) {
          errors.push(`${field}.confirmedMapping.remoteQuoteNumber must be synthetic`);
        }
      }
    }
  });

  if (!isRecord(input.settings)) {
    errors.push('settings must be an object');
  } else {
    rejectUnknownKeys(input.settings, settingsKeys, 'settings.', errors);
    if (input.settings.planningYear !== 2030) {
      errors.push('settings.planningYear must be 2030');
    }
    if (
      !isSafeNumber(input.settings.targetUtilizationPercent, 100) ||
      input.settings.targetUtilizationPercent < 1
    ) {
      errors.push('settings.targetUtilizationPercent must be between 1 and 100');
    }
    for (const key of [
      'constructionWeeklyHours',
      'workshopWeeklyHours',
      'assemblyWeeklyHours',
    ]) {
      if (!isSafeNumber(input.settings[key], 1_000_000)) {
        errors.push(`settings.${key} must be a safe number`);
      }
    }
  }

  return errors.length
    ? { ok: false, errors }
    : { ok: true, value: input as QuotePipelineRehearsalFixture };
};
