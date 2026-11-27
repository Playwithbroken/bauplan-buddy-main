import {
  getPipelineStatus,
  getWinProbability,
} from "@/domain/quotePipeline";
import type {
  QuoteCompetitionSituation,
  QuotePipelineMigrationMapping,
  QuotePipelineSettings,
  QuotePipelineStatus,
  WorkspaceItem,
} from "@/domain/workspace";

export const PIPELINE_MIGRATION_SCHEMA_VERSION = 1 as const;

export type PipelineMigrationPreviewRequest = {
  schemaVersion: typeof PIPELINE_MIGRATION_SCHEMA_VERSION;
  records: Array<{
    localQuoteId: string;
    identifiers: string[];
    customerId: string | null;
    totalAmount: number;
    validUntil: string | null;
  }>;
};

export type PipelineMigrationRow = {
  localQuoteId: string;
  localTitle: string;
  status:
    | "ready"
    | "server_has_data"
    | "review_required"
    | "unmatched"
    | "ambiguous";
  remoteQuoteId: string | null;
  remoteQuoteNumber: string | null;
};

export function buildPipelineMigrationPreviewRequest(
  quotes: WorkspaceItem[],
  mappings: QuotePipelineMigrationMapping[] = [],
): PipelineMigrationPreviewRequest {
  const mappingByLocalQuoteId = new Map(
    mappings.map((mapping) => [mapping.localQuoteId, mapping]),
  );
  return {
    schemaVersion: PIPELINE_MIGRATION_SCHEMA_VERSION,
    records: quotes.map((quote) => ({
      localQuoteId: quote.id,
      identifiers: Array.from(
        new Set(
          (mappingByLocalQuoteId.has(quote.id)
            ? [
                mappingByLocalQuoteId.get(quote.id)?.remoteQuoteId,
                quote.id,
              ]
            : [quote.quoteId, quote.id])
            .map((value) => value?.trim())
            .filter((value): value is string => Boolean(value)),
        ),
      ),
      customerId: quote.customerId?.trim() || null,
      totalAmount:
        typeof quote.amount === "number" && Number.isFinite(quote.amount)
          ? Math.max(0, quote.amount)
          : 0,
      validUntil: quote.quoteValidUntil ?? null,
    })),
  };
}

export function confirmPipelineMigrationMapping(
  mappings: QuotePipelineMigrationMapping[],
  mapping: QuotePipelineMigrationMapping,
) {
  const duplicate = mappings.find(
    (current) =>
      current.remoteQuoteId === mapping.remoteQuoteId &&
      current.localQuoteId !== mapping.localQuoteId,
  );
  if (duplicate) {
    throw new Error(
      `Serverangebot ${mapping.remoteQuoteNumber} ist bereits ${duplicate.localQuoteId} zugeordnet.`,
    );
  }
  return [
    mapping,
    ...mappings.filter(
      (current) => current.localQuoteId !== mapping.localQuoteId,
    ),
  ].slice(0, 1_000);
}

export function removePipelineMigrationMapping(
  mappings: QuotePipelineMigrationMapping[],
  localQuoteId: string,
) {
  return mappings.filter(
    (mapping) => mapping.localQuoteId !== localQuoteId,
  );
}

const statusMap = {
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
} as const satisfies Record<QuotePipelineStatus, string>;

const competitionMap = {
  Unbekannt: "UNKNOWN",
  Gering: "LOW",
  Normal: "NORMAL",
  Stark: "HIGH",
} as const satisfies Record<QuoteCompetitionSituation, string>;

export function buildPipelineMigrationPatch(quote: WorkspaceItem) {
  return {
    expectedUpdatedAt: null,
    pipelineStatus: statusMap[getPipelineStatus(quote)],
    winProbability: getWinProbability(quote),
    expectedDecisionDate: quote.expectedDecisionDate ?? null,
    lastCustomerContact: quote.lastCustomerContact ?? null,
    nextFollowUpDate: quote.nextFollowUpDate ?? null,
    executionStart: quote.executionStart ?? null,
    executionEnd: quote.executionEnd ?? null,
    responsibleEstimator: quote.responsibleEstimator ?? null,
    competitionSituation:
      competitionMap[quote.competitionSituation ?? "Unbekannt"],
    rejectionReason: quote.rejectionReason ?? null,
    notes: quote.pipelineNotes ?? null,
    capacity: {
      constructionHours: quote.constructionHours ?? 0,
      workshopHours: quote.workshopHours ?? 0,
      assemblyHours: quote.assemblyHours ?? 0,
    },
  };
}

export function buildSettingsMigrationPatch(
  settings: QuotePipelineSettings,
) {
  return {
    expectedUpdatedAt: null,
    ...settings,
  };
}
