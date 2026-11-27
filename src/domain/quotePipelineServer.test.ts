import {
  buildQuotePipelineServerPatch,
  buildQuotePipelineSettingsServerPatch,
  localQuotePipelineSettings,
  overlayQuotePipelineServerData,
} from "@/domain/quotePipelineServer";
import type { QuotePipelineRecord } from "@/services/api/quotes.api";
import type { WorkspaceItem } from "@/domain/workspace";

const localQuote: WorkspaceItem = {
  id: "ANG-001",
  title: "Geländer",
  subtitle: "Altbestand",
  status: "Gesendet",
  amount: 12_500,
  date: "2026-07-01",
};

const remoteQuote: QuotePipelineRecord = {
  quoteId: "remote-1",
  quoteNumber: "ANG-2026-42",
  customerId: "customer-1",
  quoteStatus: "SENT",
  totalAmount: 12_500,
  currency: "EUR",
  validUntil: null,
  pipelineStatus: "NEGOTIATION",
  winProbability: 65,
  expectedDecisionDate: "2026-08-15T00:00:00.000Z",
  lastCustomerContact: null,
  nextFollowUpDate: "2026-08-05T00:00:00.000Z",
  executionStart: null,
  executionEnd: null,
  responsibleEstimator: "M. Höfelmeyer",
  competitionSituation: "HIGH",
  rejectionReason: null,
  notes: "Preisgespräch",
  capacity: {
    constructionHours: 20,
    workshopHours: 80,
    assemblyHours: 30,
  },
  createdAt: "2026-07-31T10:00:00.000Z",
  updatedAt: "2026-07-31T10:00:00.000Z",
};

const mapping = {
  localQuoteId: "ANG-001",
  remoteQuoteId: "remote-1",
  remoteQuoteNumber: "ANG-2026-42",
  confirmedAt: "2026-07-31T10:00:00.000Z",
};

describe("quote pipeline server adapter", () => {
  it("overlays only mapped pipeline fields while preserving local identity", () => {
    const result = overlayQuotePipelineServerData(
      [localQuote],
      [remoteQuote],
      [mapping],
    );

    expect(result.quotes[0]).toEqual(
      expect.objectContaining({
        id: "ANG-001",
        title: "Geländer",
        amount: 12_500,
        pipelineStatus: "Nachverhandlung",
        winProbability: 65,
        expectedDecisionDate: "2026-08-15",
        nextFollowUpDate: "2026-08-05",
        responsibleEstimator: "M. Höfelmeyer",
        competitionSituation: "Stark",
        pipelineNotes: "Preisgespräch",
        workshopHours: 80,
      }),
    );
    expect(result.unmappedLocalQuoteIds).toEqual([]);
    expect(result.missingServerQuoteIds).toEqual([]);
  });

  it("reports unsafe mappings and leaves their local values untouched", () => {
    const result = overlayQuotePipelineServerData(
      [localQuote, { ...localQuote, id: "ANG-002" }],
      [],
      [mapping],
    );

    expect(result.quotes).toEqual([
      localQuote,
      { ...localQuote, id: "ANG-002" },
    ]);
    expect(result.unmappedLocalQuoteIds).toEqual(["ANG-002"]);
    expect(result.missingServerQuoteIds).toEqual(["remote-1"]);
  });

  it("builds a partial revision-protected API patch", () => {
    expect(
      buildQuotePipelineServerPatch(
        {
          pipelineStatus: "Auftrag erhalten",
          winProbability: 100,
          expectedDecisionDate: "",
          responsibleEstimator: "Max",
          competitionSituation: "Gering",
          workshopHours: 42.5,
          pipelineNotes: "  ",
        },
        "revision-1",
      ),
    ).toEqual({
      expectedUpdatedAt: "revision-1",
      pipelineStatus: "ORDER_RECEIVED",
      winProbability: 100,
      expectedDecisionDate: null,
      responsibleEstimator: "Max",
      competitionSituation: "LOW",
      notes: null,
      capacity: { workshopHours: 42.5 },
    });
  });

  it("maps settings without leaking their server revision into local state", () => {
    const remote = {
      planningYear: 2027,
      targetUtilizationPercent: 90,
      constructionWeeklyHours: 75,
      workshopWeeklyHours: 350,
      assemblyWeeklyHours: 180,
      updatedAt: "revision-2",
    };
    expect(localQuotePipelineSettings(remote)).toEqual({
      planningYear: 2027,
      targetUtilizationPercent: 90,
      constructionWeeklyHours: 75,
      workshopWeeklyHours: 350,
      assemblyWeeklyHours: 180,
    });
    expect(
      buildQuotePipelineSettingsServerPatch(
        { planningYear: 2028 },
        "revision-2",
      ),
    ).toEqual({ expectedUpdatedAt: "revision-2", planningYear: 2028 });
  });
});
