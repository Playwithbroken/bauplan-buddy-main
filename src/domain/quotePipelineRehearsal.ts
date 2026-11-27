import {
  getPipelineStatus,
  getWinProbability,
} from "@/domain/quotePipeline";
import type {
  QuotePipelineMigrationMapping,
  QuotePipelineSettings,
  WorkspaceItem,
} from "@/domain/workspace";

export const PIPELINE_REHEARSAL_SCHEMA_VERSION = 1 as const;

const pipelineDateFields = [
  "date",
  "quoteValidUntil",
  "expectedDecisionDate",
  "lastCustomerContact",
  "nextFollowUpDate",
  "executionStart",
  "executionEnd",
] as const;

const addUtcDays = (date: Date, days: number) => {
  const shifted = new Date(date);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
};

const buildDateTokens = (quotes: WorkspaceItem[]) => {
  const values = Array.from(
    new Set(
      quotes.flatMap((quote) =>
        pipelineDateFields
          .map((field) => quote[field])
          .filter((value): value is string => Boolean(value)),
      ),
    ),
  ).sort();
  const base = new Date("2030-01-01T00:00:00.000Z");
  return new Map(
    values.map((value, index) => [value, addUtcDays(base, index * 3)]),
  );
};

const buildNumberTokens = (
  values: Array<number | undefined>,
  start: number,
  step: number,
) => {
  const distinct = Array.from(
    new Set(
      values.filter(
        (value): value is number =>
          typeof value === "number" && Number.isFinite(value) && value > 0,
      ),
    ),
  ).sort((left, right) => left - right);
  return new Map(
    distinct.map((value, index) => [value, start + index * step]),
  );
};

const tokenizedNumber = (
  value: number | undefined,
  tokens: Map<number, number>,
) => (typeof value === "number" && value > 0 ? (tokens.get(value) ?? 0) : 0);

const tokenizedDate = (
  value: string | undefined,
  tokens: Map<string, string>,
) => (value ? (tokens.get(value) ?? null) : null);

export function buildAnonymizedPipelineRehearsalFixture(
  quotes: WorkspaceItem[],
  settings: QuotePipelineSettings,
  mappings: QuotePipelineMigrationMapping[],
) {
  const dateTokens = buildDateTokens(quotes);
  const amountTokens = buildNumberTokens(
    quotes.map((quote) => quote.amount),
    10_137,
    137,
  );
  const hourValues = [
    settings.constructionWeeklyHours,
    settings.workshopWeeklyHours,
    settings.assemblyWeeklyHours,
    ...quotes.flatMap((quote) => [
      quote.constructionHours,
      quote.workshopHours,
      quote.assemblyHours,
    ]),
  ];
  const hourTokens = buildNumberTokens(hourValues, 17, 7);
  const customerTokens = new Map<string, string>();
  const personTokens = new Map<string, string>();
  const mappingByLocalQuoteId = new Map(
    mappings.map((mapping) => [mapping.localQuoteId, mapping]),
  );

  const getRelationToken = (
    tokens: Map<string, string>,
    value: string | undefined,
    prefix: string,
  ) => {
    const normalized = value?.trim();
    if (!normalized) return null;
    const existing = tokens.get(normalized);
    if (existing) return existing;
    const token = `${prefix}-${String(tokens.size + 1).padStart(3, "0")}`;
    tokens.set(normalized, token);
    return token;
  };

  const anonymizedQuotes = quotes.map((quote, index) => {
    const localId = `LOCAL-${String(index + 1).padStart(4, "0")}`;
    const mapping = mappingByLocalQuoteId.get(quote.id);
    return {
      localQuoteId: localId,
      title: `Angebot ${String(index + 1).padStart(4, "0")}`,
      customerId: getRelationToken(
        customerTokens,
        quote.customerId,
        "CUSTOMER",
      ),
      totalAmount: tokenizedNumber(quote.amount, amountTokens),
      quoteDate: tokenizedDate(quote.date, dateTokens),
      validUntil: tokenizedDate(quote.quoteValidUntil, dateTokens),
      pipelineStatus: getPipelineStatus(quote),
      winProbability: getWinProbability(quote),
      expectedDecisionDate: tokenizedDate(
        quote.expectedDecisionDate,
        dateTokens,
      ),
      lastCustomerContact: tokenizedDate(
        quote.lastCustomerContact,
        dateTokens,
      ),
      nextFollowUpDate: tokenizedDate(quote.nextFollowUpDate, dateTokens),
      executionStart: tokenizedDate(quote.executionStart, dateTokens),
      executionEnd: tokenizedDate(quote.executionEnd, dateTokens),
      responsibleEstimator: getRelationToken(
        personTokens,
        quote.responsibleEstimator,
        "PERSON",
      ),
      competitionSituation: quote.competitionSituation ?? "Unbekannt",
      rejectionReasonPresent: Boolean(quote.rejectionReason?.trim()),
      notesPresent: Boolean(quote.pipelineNotes?.trim()),
      capacity: {
        constructionHours: tokenizedNumber(
          quote.constructionHours,
          hourTokens,
        ),
        workshopHours: tokenizedNumber(quote.workshopHours, hourTokens),
        assemblyHours: tokenizedNumber(quote.assemblyHours, hourTokens),
      },
      confirmedMapping: mapping
        ? {
            remoteQuoteId: `REMOTE-${String(index + 1).padStart(4, "0")}`,
            remoteQuoteNumber: `ANG-TEST-${String(index + 1).padStart(4, "0")}`,
          }
        : null,
    };
  });

  return {
    schemaVersion: PIPELINE_REHEARSAL_SCHEMA_VERSION,
    kind: "bauplan-quote-pipeline-rehearsal",
    sourceRecordCount: quotes.length,
    quotes: anonymizedQuotes,
    settings: {
      planningYear: 2030,
      targetUtilizationPercent: settings.targetUtilizationPercent,
      constructionWeeklyHours: tokenizedNumber(
        settings.constructionWeeklyHours,
        hourTokens,
      ),
      workshopWeeklyHours: tokenizedNumber(
        settings.workshopWeeklyHours,
        hourTokens,
      ),
      assemblyWeeklyHours: tokenizedNumber(
        settings.assemblyWeeklyHours,
        hourTokens,
      ),
    },
  };
}
