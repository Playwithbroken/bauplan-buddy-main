import {
  compareQuotePipelineShadow,
  readQuotePipelineRolloutMode,
} from "@/domain/quotePipelineShadow";
import type {
  QuotePipelineRecord,
  QuotePipelineSettingsRecord,
} from "@/services/api/quotes.api";
import type { WorkspaceItem } from "@/domain/workspace";

const localQuote = (
  updates: Partial<WorkspaceItem> = {},
): WorkspaceItem => ({
  id: "ANG-001",
  title: "Eingangsanlage",
  status: "Gesendet",
  amount: 18_500,
  date: "2026-07-01",
  pipelineStatus: "Nachverhandlung",
  winProbability: 65,
  expectedDecisionDate: "2026-08-15",
  responsibleEstimator: "M. Höfelmeyer",
  competitionSituation: "Stark",
  constructionHours: 32,
  workshopHours: 180,
  assemblyHours: 64,
  ...updates,
});

const remoteQuote = (
  updates: Partial<QuotePipelineRecord> = {},
): QuotePipelineRecord => ({
  quoteId: "remote-1",
  quoteNumber: "ANG-2026-0042",
  customerId: "customer-1",
  quoteStatus: "SENT",
  totalAmount: 18_500,
  currency: "EUR",
  validUntil: null,
  pipelineStatus: "NEGOTIATION",
  winProbability: 65,
  expectedDecisionDate: "2026-08-15T00:00:00.000Z",
  lastCustomerContact: null,
  nextFollowUpDate: null,
  executionStart: null,
  executionEnd: null,
  responsibleEstimator: "M. Höfelmeyer",
  competitionSituation: "HIGH",
  rejectionReason: null,
  notes: null,
  capacity: {
    constructionHours: 32,
    workshopHours: 180,
    assemblyHours: 64,
  },
  createdAt: "2026-07-31T10:00:00.000Z",
  updatedAt: "2026-07-31T10:00:00.000Z",
  ...updates,
});

const settings: QuotePipelineSettingsRecord = {
  planningYear: 2026,
  targetUtilizationPercent: 85,
  constructionWeeklyHours: 80,
  workshopWeeklyHours: 400,
  assemblyWeeklyHours: 200,
  updatedAt: "2026-07-31T10:00:00.000Z",
};

const mapping = {
  localQuoteId: "ANG-001",
  remoteQuoteId: "remote-1",
  remoteQuoteNumber: "ANG-2026-0042",
  confirmedAt: "2026-07-31T10:00:00.000Z",
};

describe("quote pipeline shadow comparison", () => {
  it("accepts only the explicit rollout modes", () => {
    expect(readQuotePipelineRolloutMode("shadow")).toBe("shadow");
    expect(readQuotePipelineRolloutMode("server")).toBe("server");
    expect(readQuotePipelineRolloutMode("SERVER")).toBe("server");
    expect(readQuotePipelineRolloutMode("write")).toBe("local");
    expect(readQuotePipelineRolloutMode(undefined)).toBe("local");
  });

  it("recognizes matching mapped pipeline and settings data", () => {
    const result = compareQuotePipelineShadow(
      [localQuote()],
      settings,
      [mapping],
      [remoteQuote()],
      settings,
    );

    expect(result).toEqual({
      localQuotes: 1,
      mappedQuotes: 1,
      matchedQuotes: 1,
      differentQuotes: 0,
      missingServerQuotes: 0,
      unmappedLocalQuotes: 0,
      serverOnlyQuotes: 0,
      settingsMatch: true,
      differences: [],
    });
  });

  it("reports differences, missing mappings and server-only quotes without values", () => {
    const result = compareQuotePipelineShadow(
      [
        localQuote(),
        localQuote({ id: "ANG-002", title: "Geländer" }),
      ],
      settings,
      [mapping],
      [
        remoteQuote({
          winProbability: 75,
          capacity: {
            constructionHours: 32,
            workshopHours: 200,
            assemblyHours: 64,
          },
        }),
        remoteQuote({
          quoteId: "remote-only",
          quoteNumber: "ANG-2026-0099",
        }),
      ],
      { ...settings, planningYear: 2027 },
    );

    expect(result).toEqual(
      expect.objectContaining({
        mappedQuotes: 1,
        matchedQuotes: 0,
        differentQuotes: 1,
        unmappedLocalQuotes: 1,
        serverOnlyQuotes: 1,
        settingsMatch: false,
      }),
    );
    expect(result.differences[0]).toEqual({
      localQuoteId: "ANG-001",
      remoteQuoteId: "remote-1",
      remoteQuoteNumber: "ANG-2026-0042",
      fields: ["winProbability", "workshopHours"],
    });
  });
});
