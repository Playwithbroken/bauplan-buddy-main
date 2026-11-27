import type { CompanyArchiveContentAnalysis } from "@/domain/companyArchiveAnalysisModel";
import {
  getCompanyArchiveMappingReadiness,
  getCompanyArchiveSourceReviewReadiness,
  setCompanyArchivePositionMapping,
} from "@/domain/companyArchivePositionMapping";

const analysis: CompanyArchiveContentAnalysis = {
  analyzedAt: "2026-08-10T10:00:00.000Z",
  sources: [],
  positionProposals: [
    {
      id: "position-1",
      sourcePath: "LV.x83",
      ordinal: "1.1.1",
      title: "Geländer",
      description: "",
      quantity: 1,
      unit: "m",
      type: "normal",
      confidence: "high",
      warnings: [],
      decision: "confirmed",
    },
    {
      id: "position-2",
      sourcePath: "LV.x83",
      ordinal: "1.1.2",
      title: "Treppen",
      description: "",
      quantity: 1,
      unit: "St",
      type: "normal",
      confidence: "high",
      warnings: [],
      decision: "rejected",
    },
  ],
  calculationCandidates: [
    {
      id: "calculation-1",
      sourcePath: "Kalkulationen/Pos 1.xlsx",
      label: "Pos 1",
      sheetNames: ["Kalkulation"],
      indicators: ["Material"],
    },
  ],
  positionMappings: [],
  commercialEvidence: [],
  approvedExperiences: [],
};

describe("company archive position mapping", () => {
  it("requires at least one confirmed position for a complete source review", () => {
    expect(getCompanyArchiveSourceReviewReadiness(analysis)).toMatchObject({
      confirmedPositions: 1,
      pendingPositions: 0,
      complete: true,
    });
    expect(
      getCompanyArchiveSourceReviewReadiness({
        ...analysis,
        positionProposals: analysis.positionProposals.map((proposal) => ({
          ...proposal,
          decision: "rejected" as const,
        })),
      }).complete,
    ).toBe(false);
  });

  it("requires every confirmed LV position to have a valid mapping", () => {
    expect(getCompanyArchiveMappingReadiness(analysis)).toMatchObject({
      confirmedPositions: 1,
      mappedPositions: 0,
      complete: false,
    });
    const mapped = setCompanyArchivePositionMapping(
      analysis,
      "position-1",
      "calculation-1",
      "2026-08-10T11:00:00.000Z",
    );
    expect(getCompanyArchiveMappingReadiness(mapped)).toMatchObject({
      mappedPositions: 1,
      complete: true,
    });
  });

  it("rejects unconfirmed positions and unknown calculation sources", () => {
    expect(() =>
      setCompanyArchivePositionMapping(
        analysis,
        "position-2",
        "calculation-1",
        "2026-08-10T11:00:00.000Z",
      ),
    ).toThrow("Nur bestätigte");
    expect(() =>
      setCompanyArchivePositionMapping(
        analysis,
        "position-1",
        "missing",
        "2026-08-10T11:00:00.000Z",
      ),
    ).toThrow("nicht mehr verfügbar");
  });

  it("removes one mapping without changing source analysis", () => {
    const mapped = setCompanyArchivePositionMapping(
      analysis,
      "position-1",
      "calculation-1",
      "2026-08-10T11:00:00.000Z",
    );
    const cleared = setCompanyArchivePositionMapping(
      mapped,
      "position-1",
      null,
      "2026-08-10T12:00:00.000Z",
    );
    expect(cleared.positionMappings).toEqual([]);
    expect(cleared.positionProposals).toBe(analysis.positionProposals);
  });
});
