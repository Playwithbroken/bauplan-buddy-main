import {
  assessCompanyArchiveUnitPriceEvidence,
  normalizeCompanyArchiveContentAnalysis,
} from "@/domain/companyArchiveAnalysisModel";
import type { CompanyArchiveContentAnalysis } from "@/domain/companyArchiveAnalysisModel";
import {
  approveCompanyArchiveCommercialEvidence,
  extractCompanyArchiveCommercialEvidenceFromText,
  getCompanyArchiveCommercialReadiness,
  parseCompanyArchiveMoney,
  setCompanyArchiveCommercialEvidenceDecision,
} from "@/domain/companyArchiveCommercial";

function analysis(): CompanyArchiveContentAnalysis {
  return {
    analyzedAt: "2026-08-10T10:00:00.000Z",
    sources: [],
    positionProposals: [{
      id: "position-1",
      sourcePath: "LV.x83",
      ordinal: "1.1.10",
      title: "Geländer",
      description: "Liefern und montieren",
      quantity: 10,
      unit: "m",
      type: "normal",
      confidence: "high",
      warnings: [],
      decision: "confirmed",
    }],
    calculationCandidates: [{
      id: "calculation-1",
      sourcePath: "Kalkulation.xlsx",
      label: "Kalkulation",
      sheetNames: ["Vorkalkulation"],
      indicators: ["Material"],
    }],
    positionMappings: [{
      positionProposalId: "position-1",
      calculationCandidateId: "calculation-1",
      mappedAt: "2026-08-10T11:00:00.000Z",
    }],
    commercialEvidence: [{
      id: "commercial-1",
      sourcePath: "Kalkulation.xlsx",
      sourceKind: "calculation",
      calculationCandidateId: "calculation-1",
      label: "Einheitspreis",
      location: "Vorkalkulation!A3:B3",
      valueType: "unit_price",
      amount: 125.5,
      currency: "EUR",
      confidence: "high",
      decision: "pending",
    }],
    approvedExperiences: [],
  };
}

describe("company archive commercial review", () => {
  it("parses German money conservatively", () => {
    expect(parseCompanyArchiveMoney("103.733,00 EUR")).toBe(103733);
    expect(parseCompanyArchiveMoney("125,50 €")).toBe(125.5);
    expect(parseCompanyArchiveMoney("kein Betrag")).toBeNull();
    expect(parseCompanyArchiveMoney(-10)).toBeNull();
  });

  it("extracts only labeled values from order text", () => {
    const evidence = extractCompanyArchiveCommercialEvidenceFromText(
      "Auftrag.pdf",
      "Interne Nummer 998877\nAuftragssumme: 113.000,00 EUR\nNachlass 2,7 %",
    );
    expect(evidence).toEqual([
      expect.objectContaining({
        sourceKind: "order",
        valueType: "project_total",
        amount: 113000,
        decision: "pending",
      }),
    ]);
  });

  it("requires every relevant value to be decided and one to be confirmed", () => {
    const current = analysis();
    expect(getCompanyArchiveCommercialReadiness(current).complete).toBe(false);
    const confirmed = setCompanyArchiveCommercialEvidenceDecision(
      current,
      "commercial-1",
      "confirmed",
    );
    expect(getCompanyArchiveCommercialReadiness(confirmed)).toMatchObject({
      pending: 0,
      confirmed: 1,
      complete: true,
    });
  });

  it("creates a reusable unit-price record only for one unambiguous mapping", () => {
    const confirmed = setCompanyArchiveCommercialEvidenceDecision(
      analysis(),
      "commercial-1",
      "confirmed",
    );
    const approved = approveCompanyArchiveCommercialEvidence(
      confirmed,
      "2026-08-10T12:00:00.000Z",
    );
    expect(approved.approvedExperiences).toEqual([
      expect.objectContaining({
        positionProposalId: "position-1",
        unitPrice: 125.5,
        unit: "m",
      }),
    ]);

    const ambiguous = approveCompanyArchiveCommercialEvidence(
      {
        ...confirmed,
        positionProposals: [
          ...confirmed.positionProposals,
          { ...confirmed.positionProposals[0], id: "position-2", ordinal: "1.1.20" },
        ],
        positionMappings: [
          ...confirmed.positionMappings,
          {
            positionProposalId: "position-2",
            calculationCandidateId: "calculation-1",
            mappedAt: "2026-08-10T11:30:00.000Z",
          },
        ],
      },
      "2026-08-10T12:00:00.000Z",
    );
    expect(ambiguous.approvedExperiences).toEqual([]);
  });

  it("checks a confirmed position total against LV quantity and unit price", () => {
    const current = analysis();
    const withMatchingTotal: CompanyArchiveContentAnalysis = {
      ...current,
      commercialEvidence: [
        { ...current.commercialEvidence[0], decision: "confirmed" },
        {
          ...current.commercialEvidence[0],
          id: "commercial-total",
          label: "Positionssumme",
          location: "Vorkalkulation!A4:B4",
          valueType: "position_total",
          amount: 1255,
          decision: "confirmed",
        },
      ],
    };
    expect(
      assessCompanyArchiveUnitPriceEvidence(
        withMatchingTotal,
        withMatchingTotal.commercialEvidence[0],
      ),
    ).toMatchObject({
      learningEligible: true,
      status: "consistent",
      expectedPositionTotal: 1255,
      confirmedPositionTotal: 1255,
    });
    expect(
      approveCompanyArchiveCommercialEvidence(
        withMatchingTotal,
        "2026-08-10T12:00:00.000Z",
      ).approvedExperiences,
    ).toHaveLength(1);

    const conflicting = {
      ...withMatchingTotal,
      commercialEvidence: withMatchingTotal.commercialEvidence.map((evidence) =>
        evidence.id === "commercial-total" ? { ...evidence, amount: 1200 } : evidence,
      ),
    };
    expect(
      assessCompanyArchiveUnitPriceEvidence(
        conflicting,
        conflicting.commercialEvidence[0],
      ),
    ).toMatchObject({
      learningEligible: false,
      status: "conflict",
      expectedPositionTotal: 1255,
      confirmedPositionTotal: 1200,
      deviation: 55,
    });
    expect(
      approveCompanyArchiveCommercialEvidence(
        conflicting,
        "2026-08-10T12:00:00.000Z",
      ).approvedExperiences,
    ).toEqual([]);
  });

  it("blocks multiple active unit prices and removes forged conflicting experiences", () => {
    const current = analysis();
    const multiplePrices: CompanyArchiveContentAnalysis = {
      ...current,
      commercialEvidence: [
        { ...current.commercialEvidence[0], decision: "confirmed" },
        {
          ...current.commercialEvidence[0],
          id: "commercial-2",
          location: "Vorkalkulation!A4:B4",
          amount: 130,
          decision: "confirmed",
        },
      ],
    };
    expect(
      assessCompanyArchiveUnitPriceEvidence(
        multiplePrices,
        multiplePrices.commercialEvidence[0],
      ),
    ).toMatchObject({
      learningEligible: false,
      status: "ambiguous_unit_price",
    });
    expect(
      approveCompanyArchiveCommercialEvidence(
        multiplePrices,
        "2026-08-10T12:00:00.000Z",
      ).approvedExperiences,
    ).toEqual([]);

    const conflicting = {
      ...current,
      commercialEvidence: [
        { ...current.commercialEvidence[0], decision: "confirmed" as const },
        {
          ...current.commercialEvidence[0],
          id: "commercial-total",
          valueType: "position_total" as const,
          amount: 1200,
          decision: "confirmed" as const,
        },
      ],
      approvedExperiences: [{
        id: "forged-experience",
        positionProposalId: "position-1",
        calculationCandidateId: "calculation-1",
        commercialEvidenceId: "commercial-1",
        unitPrice: 125.5,
        currency: "EUR" as const,
        unit: "m",
        approvedAt: "2026-08-10T12:00:00.000Z",
      }],
    };
    expect(
      normalizeCompanyArchiveContentAnalysis(conflicting)?.approvedExperiences,
    ).toEqual([]);
  });
});
