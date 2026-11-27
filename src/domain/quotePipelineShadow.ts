import {
  getPipelineStatus,
  getWinProbability,
} from "@/domain/quotePipeline";
import type {
  QuotePipelineMigrationMapping,
  QuotePipelineSettings,
  WorkspaceItem,
} from "@/domain/workspace";
import type {
  ApiCompetitionSituation,
  ApiQuotePipelineStatus,
  QuotePipelineRecord,
  QuotePipelineSettingsRecord,
} from "@/services/api/quotes.api";

export type QuotePipelineRolloutMode = "local" | "shadow" | "server";

export type QuotePipelineShadowField =
  | "pipelineStatus"
  | "winProbability"
  | "expectedDecisionDate"
  | "lastCustomerContact"
  | "nextFollowUpDate"
  | "executionStart"
  | "executionEnd"
  | "responsibleEstimator"
  | "competitionSituation"
  | "rejectionReason"
  | "notes"
  | "constructionHours"
  | "workshopHours"
  | "assemblyHours";

export interface QuotePipelineShadowDifference {
  localQuoteId: string;
  remoteQuoteId: string;
  remoteQuoteNumber: string;
  fields: QuotePipelineShadowField[];
}

export interface QuotePipelineShadowResult {
  localQuotes: number;
  mappedQuotes: number;
  matchedQuotes: number;
  differentQuotes: number;
  missingServerQuotes: number;
  unmappedLocalQuotes: number;
  serverOnlyQuotes: number;
  settingsMatch: boolean;
  differences: QuotePipelineShadowDifference[];
}

const pipelineStatusMap: Record<string, ApiQuotePipelineStatus> = {
  "Kalkulation in Bearbeitung": "CALCULATION_IN_PROGRESS",
  "Angebot abgegeben": "OFFER_SUBMITTED",
  "Angebot wird geprüft": "OFFER_UNDER_REVIEW",
  "Rückfrage vom Kunden": "CUSTOMER_QUESTION",
  Nachverhandlung: "NEGOTIATION",
  "Entscheidung offen": "DECISION_PENDING",
  "Mündlich zugesagt": "VERBALLY_ACCEPTED",
  "Auftrag erhalten": "ORDER_RECEIVED",
  Zurückgestellt: "POSTPONED",
  Abgesagt: "CANCELLED",
  Verloren: "LOST",
};

const competitionMap: Record<string, ApiCompetitionSituation> = {
  Unbekannt: "UNKNOWN",
  Gering: "LOW",
  Normal: "NORMAL",
  Stark: "HIGH",
};

const normalizedText = (value: string | null | undefined) =>
  value?.trim() || null;

const normalizedDate = (value: string | null | undefined) =>
  normalizedText(value)?.slice(0, 10) ?? null;

const numbersEqual = (
  left: number | null | undefined,
  right: number | null | undefined,
) => Math.abs((left ?? 0) - (right ?? 0)) < 0.001;

export const readQuotePipelineRolloutMode = (
  value: string | null | undefined,
): QuotePipelineRolloutMode => {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "shadow" || normalized === "server") return normalized;
  return "local";
};

const differingFields = (
  localQuote: WorkspaceItem,
  remoteQuote: QuotePipelineRecord,
) => {
  const fields: QuotePipelineShadowField[] = [];
  const compare = (
    field: QuotePipelineShadowField,
    matches: boolean,
  ) => {
    if (!matches) fields.push(field);
  };

  compare(
    "pipelineStatus",
    pipelineStatusMap[getPipelineStatus(localQuote)] ===
      remoteQuote.pipelineStatus,
  );
  compare(
    "winProbability",
    numbersEqual(getWinProbability(localQuote), remoteQuote.winProbability),
  );
  compare(
    "expectedDecisionDate",
    normalizedDate(localQuote.expectedDecisionDate) ===
      normalizedDate(remoteQuote.expectedDecisionDate),
  );
  compare(
    "lastCustomerContact",
    normalizedDate(localQuote.lastCustomerContact) ===
      normalizedDate(remoteQuote.lastCustomerContact),
  );
  compare(
    "nextFollowUpDate",
    normalizedDate(localQuote.nextFollowUpDate) ===
      normalizedDate(remoteQuote.nextFollowUpDate),
  );
  compare(
    "executionStart",
    normalizedDate(localQuote.executionStart) ===
      normalizedDate(remoteQuote.executionStart),
  );
  compare(
    "executionEnd",
    normalizedDate(localQuote.executionEnd) ===
      normalizedDate(remoteQuote.executionEnd),
  );
  compare(
    "responsibleEstimator",
    normalizedText(localQuote.responsibleEstimator) ===
      normalizedText(remoteQuote.responsibleEstimator),
  );
  compare(
    "competitionSituation",
    competitionMap[localQuote.competitionSituation ?? "Unbekannt"] ===
      remoteQuote.competitionSituation,
  );
  compare(
    "rejectionReason",
    normalizedText(localQuote.rejectionReason) ===
      normalizedText(remoteQuote.rejectionReason),
  );
  compare(
    "notes",
    normalizedText(localQuote.pipelineNotes) ===
      normalizedText(remoteQuote.notes),
  );
  compare(
    "constructionHours",
    numbersEqual(
      localQuote.constructionHours,
      remoteQuote.capacity.constructionHours,
    ),
  );
  compare(
    "workshopHours",
    numbersEqual(
      localQuote.workshopHours,
      remoteQuote.capacity.workshopHours,
    ),
  );
  compare(
    "assemblyHours",
    numbersEqual(
      localQuote.assemblyHours,
      remoteQuote.capacity.assemblyHours,
    ),
  );

  return fields;
};

const settingsEqual = (
  localSettings: QuotePipelineSettings,
  remoteSettings: QuotePipelineSettingsRecord,
) =>
  localSettings.planningYear === remoteSettings.planningYear &&
  numbersEqual(
    localSettings.targetUtilizationPercent,
    remoteSettings.targetUtilizationPercent,
  ) &&
  numbersEqual(
    localSettings.constructionWeeklyHours,
    remoteSettings.constructionWeeklyHours,
  ) &&
  numbersEqual(
    localSettings.workshopWeeklyHours,
    remoteSettings.workshopWeeklyHours,
  ) &&
  numbersEqual(
    localSettings.assemblyWeeklyHours,
    remoteSettings.assemblyWeeklyHours,
  );

export function compareQuotePipelineShadow(
  localQuotes: WorkspaceItem[],
  localSettings: QuotePipelineSettings,
  mappings: QuotePipelineMigrationMapping[],
  remoteQuotes: QuotePipelineRecord[],
  remoteSettings: QuotePipelineSettingsRecord,
): QuotePipelineShadowResult {
  const mappingByLocalId = new Map(
    mappings.map((mapping) => [mapping.localQuoteId, mapping]),
  );
  const remoteById = new Map(
    remoteQuotes.map((quote) => [quote.quoteId, quote]),
  );
  const mappedRemoteIds = new Set(
    mappings.map((mapping) => mapping.remoteQuoteId),
  );
  const differences: QuotePipelineShadowDifference[] = [];
  let missingServerQuotes = 0;
  let matchedQuotes = 0;
  let mappedQuotes = 0;

  for (const localQuote of localQuotes) {
    const mapping = mappingByLocalId.get(localQuote.id);
    if (!mapping) continue;
    mappedQuotes += 1;
    const remoteQuote = remoteById.get(mapping.remoteQuoteId);
    if (!remoteQuote) {
      missingServerQuotes += 1;
      continue;
    }
    const fields = differingFields(localQuote, remoteQuote);
    if (fields.length === 0) {
      matchedQuotes += 1;
    } else {
      differences.push({
        localQuoteId: localQuote.id,
        remoteQuoteId: remoteQuote.quoteId,
        remoteQuoteNumber: remoteQuote.quoteNumber,
        fields,
      });
    }
  }

  return {
    localQuotes: localQuotes.length,
    mappedQuotes,
    matchedQuotes,
    differentQuotes: differences.length,
    missingServerQuotes,
    unmappedLocalQuotes: localQuotes.length - mappedQuotes,
    serverOnlyQuotes: remoteQuotes.filter(
      (quote) => !mappedRemoteIds.has(quote.quoteId),
    ).length,
    settingsMatch: settingsEqual(localSettings, remoteSettings),
    differences,
  };
}
