import type { QuotePipelineUpdate } from "@/domain/quotePipeline";
import type {
  QuoteCompetitionSituation,
  QuotePipelineMigrationMapping,
  QuotePipelineSettings,
  QuotePipelineStatus,
  WorkspaceItem,
} from "@/domain/workspace";
import type {
  ApiCompetitionSituation,
  ApiQuotePipelineStatus,
  QuotePipelineRecord,
  QuotePipelineSettingsRecord,
  UpdateQuotePipelineInput,
  UpdateQuotePipelineSettingsInput,
} from "@/services/api/quotes.api";

const localStatusByApi: Record<ApiQuotePipelineStatus, QuotePipelineStatus> = {
  CALCULATION_IN_PROGRESS: "Kalkulation in Bearbeitung",
  OFFER_SUBMITTED: "Angebot abgegeben",
  OFFER_UNDER_REVIEW: "Angebot wird geprüft",
  CUSTOMER_QUESTION: "Rückfrage vom Kunden",
  NEGOTIATION: "Nachverhandlung",
  DECISION_PENDING: "Entscheidung offen",
  VERBALLY_ACCEPTED: "Mündlich zugesagt",
  ORDER_RECEIVED: "Auftrag erhalten",
  POSTPONED: "Zurückgestellt",
  CANCELLED: "Abgesagt",
  LOST: "Verloren",
};

const apiStatusByLocal = Object.fromEntries(
  Object.entries(localStatusByApi).map(([api, local]) => [local, api]),
) as Record<QuotePipelineStatus, ApiQuotePipelineStatus>;

const localCompetitionByApi: Record<
  ApiCompetitionSituation,
  QuoteCompetitionSituation
> = {
  UNKNOWN: "Unbekannt",
  LOW: "Gering",
  NORMAL: "Normal",
  HIGH: "Stark",
};

const apiCompetitionByLocal = Object.fromEntries(
  Object.entries(localCompetitionByApi).map(([api, local]) => [local, api]),
) as Record<QuoteCompetitionSituation, ApiCompetitionSituation>;

const localDate = (value: string | null) => value?.slice(0, 10) || undefined;
const apiNullableText = (value: string | undefined) =>
  value?.trim() || null;
const apiNullableDate = (value: string | undefined) =>
  value?.trim() ? value.slice(0, 10) : null;

export interface QuotePipelineServerOverlay {
  quotes: WorkspaceItem[];
  unmappedLocalQuoteIds: string[];
  missingServerQuoteIds: string[];
}

export function overlayQuotePipelineServerData(
  localQuotes: WorkspaceItem[],
  remoteQuotes: QuotePipelineRecord[],
  mappings: QuotePipelineMigrationMapping[],
): QuotePipelineServerOverlay {
  const mappingByLocalId = new Map(
    mappings.map((mapping) => [mapping.localQuoteId, mapping]),
  );
  const remoteById = new Map(
    remoteQuotes.map((quote) => [quote.quoteId, quote]),
  );
  const unmappedLocalQuoteIds: string[] = [];
  const missingServerQuoteIds: string[] = [];

  const quotes = localQuotes.map((localQuote) => {
    const mapping = mappingByLocalId.get(localQuote.id);
    if (!mapping) {
      unmappedLocalQuoteIds.push(localQuote.id);
      return localQuote;
    }
    const remoteQuote = remoteById.get(mapping.remoteQuoteId);
    if (!remoteQuote) {
      missingServerQuoteIds.push(mapping.remoteQuoteId);
      return localQuote;
    }

    return {
      ...localQuote,
      pipelineStatus: localStatusByApi[remoteQuote.pipelineStatus],
      winProbability: remoteQuote.winProbability,
      expectedDecisionDate: localDate(remoteQuote.expectedDecisionDate),
      lastCustomerContact: localDate(remoteQuote.lastCustomerContact),
      nextFollowUpDate: localDate(remoteQuote.nextFollowUpDate),
      executionStart: localDate(remoteQuote.executionStart),
      executionEnd: localDate(remoteQuote.executionEnd),
      responsibleEstimator: remoteQuote.responsibleEstimator ?? undefined,
      competitionSituation:
        localCompetitionByApi[remoteQuote.competitionSituation],
      rejectionReason: remoteQuote.rejectionReason ?? undefined,
      pipelineNotes: remoteQuote.notes ?? undefined,
      constructionHours: remoteQuote.capacity.constructionHours,
      workshopHours: remoteQuote.capacity.workshopHours,
      assemblyHours: remoteQuote.capacity.assemblyHours,
    };
  });

  return {
    quotes,
    unmappedLocalQuoteIds,
    missingServerQuoteIds,
  };
}

export function buildQuotePipelineServerPatch(
  updates: Partial<QuotePipelineUpdate>,
  expectedUpdatedAt: string | null,
): UpdateQuotePipelineInput {
  const patch: UpdateQuotePipelineInput = { expectedUpdatedAt };

  if (updates.pipelineStatus !== undefined) {
    patch.pipelineStatus = apiStatusByLocal[updates.pipelineStatus];
  }
  if (updates.winProbability !== undefined) {
    patch.winProbability = updates.winProbability;
  }
  for (const field of [
    "expectedDecisionDate",
    "lastCustomerContact",
    "nextFollowUpDate",
    "executionStart",
    "executionEnd",
  ] as const) {
    if (updates[field] !== undefined) {
      patch[field] = apiNullableDate(updates[field]);
    }
  }
  if (updates.responsibleEstimator !== undefined) {
    patch.responsibleEstimator = apiNullableText(updates.responsibleEstimator);
  }
  if (updates.competitionSituation !== undefined) {
    patch.competitionSituation =
      apiCompetitionByLocal[updates.competitionSituation];
  }
  if (updates.rejectionReason !== undefined) {
    patch.rejectionReason = apiNullableText(updates.rejectionReason);
  }
  if (updates.pipelineNotes !== undefined) {
    patch.notes = apiNullableText(updates.pipelineNotes);
  }

  const capacity: NonNullable<UpdateQuotePipelineInput["capacity"]> = {};
  if (updates.constructionHours !== undefined) {
    capacity.constructionHours = updates.constructionHours;
  }
  if (updates.workshopHours !== undefined) {
    capacity.workshopHours = updates.workshopHours;
  }
  if (updates.assemblyHours !== undefined) {
    capacity.assemblyHours = updates.assemblyHours;
  }
  if (Object.keys(capacity).length) patch.capacity = capacity;

  return patch;
}

export function buildQuotePipelineSettingsServerPatch(
  updates: Partial<QuotePipelineSettings>,
  expectedUpdatedAt: string | null,
): UpdateQuotePipelineSettingsInput {
  return { expectedUpdatedAt, ...updates };
}

export function localQuotePipelineSettings(
  remote: QuotePipelineSettingsRecord,
): QuotePipelineSettings {
  return {
    planningYear: remote.planningYear,
    targetUtilizationPercent: remote.targetUtilizationPercent,
    constructionWeeklyHours: remote.constructionWeeklyHours,
    workshopWeeklyHours: remote.workshopWeeklyHours,
    assemblyWeeklyHours: remote.assemblyWeeklyHours,
  };
}
